'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { FileDown, ChevronLeft, ChevronRight, RotateCcw, Eye, ExternalLink, Loader2, X } from 'lucide-react';

type Dict = Record<string, unknown>;

interface ReportRow {
  id?: number | string;
  booking_code: string;
  isPrivate: boolean;
  customerName: string;
  routeText: string;
  createdAt: string;
  totalAmount: number;
  refundAmount: number;
  bookingStatus: string;
  paymentStatus: string;
}

interface UnifiedDetail {
  bookingCode: string;
  isPrivate: boolean;
  customerFields: [string, string, boolean?][];
  summaryFields: [string, string][];
  totalAmount: number;
  tripFields: [string, string, boolean?][];
  destinations: string[];
  pickupAddress: string;
  mapFields: [string, string][];
}

const API_BASE = (() => {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || '';
  if (!raw) return 'http://localhost:5001/api';
  const cleaned = raw.replace(/\/+$/, '').replace('localhost:3000', 'localhost:5001');
  return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
})();

const asDict = (v: unknown): Dict => (typeof v === 'object' && v !== null ? (v as Dict) : {});

const pickStr = (obj: Dict, keys: string[], fallback = '-'): string => {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return fallback;
};

const pickNum = (obj: Dict, keys: string[], fallback = 0): number => {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim()) {
      const n = Number(v.replace(/[^\d.-]/g, ''));
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
};

const formatRupiah = (n: number) => `Rp ${(Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('id-ID')}`;

const formatCompactIDR = (v: number) =>
  v >= 1e9 ? `${(v / 1e9).toFixed(1).replace(/\.0$/, '')}M` : v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}jt` : v >= 1e3 ? `${Math.round(v / 1e3)}rb` : String(v);

const formatDateId = (raw?: string, withTime = false) => {
  if (!raw || raw === '-') return '-';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
      });
};

const normalizeUrl = (raw?: string) => {
  const t = (raw || '').trim();
  if (!t || t === '-') return null;
  if (/^https?:\/\//i.test(t)) return t;
  return /^(www\.|maps\.|goo\.gl\/|maps\.app\.goo\.gl\/)/i.test(t) ? `https://${t}` : null;
};

const statusMap: Record<string, { label: string; badge: string }> = {
  confirmed: { label: 'Dikonfirmasi', badge: 'bg-blue-100 text-[#0A64BC] border-blue-200' },
  completed: { label: 'Selesai', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  approved: { label: 'Disetujui', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  verified: { label: 'Disetujui', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  paid: { label: 'Disetujui', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  pending: { label: 'Menunggu', badge: 'bg-amber-100 text-amber-700 border-amber-200' },
  ongoing: { label: 'Dalam Perjalanan', badge: 'bg-sky-100 text-sky-700 border-sky-200' },
  cancelled: { label: 'Dibatalkan', badge: 'bg-red-100 text-red-700 border-red-200' },
  rejected: { label: 'Ditolak', badge: 'bg-red-100 text-red-700 border-red-200' },
};

const getBadge = (raw?: string) =>
  statusMap[String(raw || 'pending').trim().toLowerCase()] || { label: raw || 'Menunggu', badge: 'bg-gray-100 text-gray-600 border-gray-200' };

const getToken = () => {
  if (typeof window === 'undefined') return '';
  for (const k of ['admin_token', 'token', 'accessToken', 'access_token', 'auth_token', 'jwt']) {
    const val = localStorage.getItem(k) || sessionStorage.getItem(k);
    if (val?.trim()) return val.trim().replace(/^Bearer\s+/i, '');
  }
  return '';
};

function mapDetail(payload: unknown, row: ReportRow): UnifiedDetail {
  const root = asDict(payload);
  const data = asDict(root.data ?? root);
  const b = asDict(data.booking ?? data);
  const sch = asDict(b.schedule ?? data.schedule);
  const usr = asDict(b.user ?? b.customer ?? data.customer);
  const veh = asDict(sch.vehicle ?? b.vehicle);
  const pay = asDict(b.payment ?? data.payment);
  const pool: Dict = { ...sch, ...b, ...data };
  const custPool: Dict = { ...usr, ...b, ...data };
  const payPool: Dict = { ...pay, ...b };

  const notesObj: Record<string, string> = {};
  if (typeof b.notes === 'string') {
    for (const seg of b.notes.split('|')) {
      const idx = seg.indexOf(':');
      if (idx > -1) notesObj[seg.slice(0, idx).trim().toLowerCase()] = seg.slice(idx + 1).trim();
    }
  }

  const bookingCode = pickStr(pool, ['booking_code', 'bookingCode'], row.booking_code);
  const customerName = pickStr(custPool, ['customer_name', 'customerName', 'nama_pelanggan', 'name', 'full_name'], row.customerName);
  const customerPhone = pickStr(custPool, ['customer_phone', 'customerPhone', 'phone', 'no_hp', 'telepon'], '-');
  const txDate = formatDateId(pickStr(pool, ['booking_datetime', 'created_at'], row.createdAt), true);
  const statusLabel = getBadge(pickStr(pool, ['booking_status'], row.bookingStatus)).label;
  const passengerCount = Math.max(1, pickNum(pool, ['passenger_count', 'passengerCount', 'quantity'], 1));
  const totalAmount = pickNum(payPool, ['payment_amount', 'total_amount', 'amount', 'total_price'], row.totalAmount);

  if (row.isPrivate) {
    const city = pickStr(pool, ['city_name', 'cityName'], '-');
    const destStr = pickStr(pool, ['destinations', 'destination'], '');
    const sched = [formatDateId(pickStr(pool, ['pickup_date', 'pickupDate'], '')), pickStr(pool, ['pickup_time', 'pickupTime'], '')].filter((v) => v && v !== '-').join(', ') || '-';
    const vName = pickStr({ ...veh, ...pool }, ['vehicle_name', 'vehicleName', 'name'], '-');
    const vType = pickStr({ ...veh, ...pool }, ['vehicle_type', 'vehicleType'], '');

    return {
      bookingCode,
      isPrivate: true,
      customerFields: [
        ['Nama Pelanggan (Akun)', customerName],
        ['Kode Pelanggan', pickStr(custPool, ['customer_code', 'customerCode'], '-')],
        ['Nama Kontak Perjalanan', pickStr(pool, ['contact_name', 'contactName'], customerName), true],
        ['No. HP Kontak Perjalanan', pickStr(pool, ['contact_phone', 'contactPhone'], customerPhone)],
        ['No. Telepon Akun', customerPhone],
        ['Tanggal Transaksi', txDate],
        ['Catatan Booking', pickStr(pool, ['notes'], 'Tidak ada catatan untuk pesanan ini.')],
      ],
      summaryFields: [
        ['Kode Booking', bookingCode],
        ['Status Booking', statusLabel],
        ['Paket Tujuan', city],
        ['Jumlah Penumpang', `${passengerCount} Orang`],
      ],
      totalAmount,
      tripFields: [
        ['Kota Tujuan', city, true],
        ['Tanggal & Jam Penjemputan', sched],
        ['Armada / Kendaraan', `${vName}${vType ? ` (${vType})` : ''}`],
        ['Nomor Polisi & Kapasitas', `${pickStr({ ...veh, ...pool }, ['plate_number', 'plateNumber'], '-')} • ${pickStr({ ...veh, ...pool }, ['capacity'], '-')} Orang`],
      ],
      destinations: destStr ? destStr.split(',').map((s) => s.trim()).filter(Boolean) : [],
      pickupAddress: pickStr(pool, ['pickup_address', 'pickupAddress'], '-'),
      mapFields: [['Titik Penjemputan (Google Maps)', pickStr(pool, ['pickup_maps_link', 'pickup_location'], '-')]],
    };
  }

  const origin = pickStr(pool, ['origin_city', 'origin', 'asal', 'departure_city'], '-');
  const dest = pickStr(pool, ['destination_city', 'destination', 'tujuan', 'arrival_city'], '-');
  const routeTitle = origin !== '-' && dest !== '-' ? `${origin} - ${dest}` : row.routeText;
  const rawDep = [pickStr(pool, ['departure_date', 'departureDate', 'date'], ''), pickStr(pool, ['departure_time', 'departureTime', 'time'], '')].filter(Boolean).join(', ') || pickStr(pool, ['departure_datetime'], '-');
  const rawSeats = b.seats ?? b.seat_numbers ?? b.selected_seats ?? b.seat_number ?? b.kursi;
  const seatStr = Array.isArray(rawSeats)
    ? rawSeats.map((s) => (typeof s === 'object' && s ? pickStr(asDict(s), ['seat_number', 'seat'], '') : String(s))).filter(Boolean).join(', ')
    : typeof rawSeats === 'string' ? rawSeats.trim() : notesObj.kursi || '';

  return {
    bookingCode,
    isPrivate: false,
    customerFields: [
      ['Nama Pelanggan (Akun)', customerName],
      ['Alamat Email', pickStr(custPool, ['customer_email', 'customerEmail', 'email'], '-')],
      ['Nama Penumpang', pickStr(pool, ['passenger_name', 'passengerName'], notesObj.penumpang || customerName), true],
      ['No. Telepon Penumpang', pickStr(pool, ['passenger_phone', 'passengerPhone'], notesObj.hp || customerPhone)],
      ['No. Telepon Akun', customerPhone],
      ['Tanggal Transaksi', txDate],
    ],
    summaryFields: [
      ['Kode Booking', bookingCode],
      ['Status Booking', statusLabel],
      ['Rute Perjalanan', routeTitle],
      ['Jumlah Penumpang', `${seatStr ? seatStr.split(',').length : passengerCount} Orang`],
    ],
    totalAmount,
    tripFields: [
      ['Rute Perjalanan', routeTitle, true],
      ['Jadwal Keberangkatan', formatDateId(rawDep, true)],
      ['Armada / Kendaraan', pickStr({ ...veh, ...pool }, ['vehicle_name', 'vehicleName', 'armada', 'name', 'plate_number'], '-')],
      ['Nomor Kursi', seatStr ? (seatStr.toLowerCase().includes('kursi') ? seatStr : `Kursi ${seatStr}`) : '-'],
    ],
    destinations: [],
    pickupAddress: '',
    mapFields: [
      ['Titik Penjemputan (Google Maps)', pickStr(pool, ['pickup_location', 'pickupLocation', 'pickup_maps_url'], notesObj.jemput || '-')],
      ['Titik Pengantaran (Google Maps)', pickStr(pool, ['dropoff_location', 'dropoffLocation', 'dropoff_maps_url'], notesObj.antar || '-')],
    ],
  };
}

export default function ReportView() {
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [appliedRange, setAppliedRange] = useState({ start: '', end: '' });
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [verifiedPayments, setVerifiedPayments] = useState<{ amount: number; createdAt: string }[]>([]);
  const [refundItems, setRefundItems] = useState<{ amount: number; createdAt: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ row: ReportRow | null; data: UnifiedDetail | null; loading: boolean; error: string | null }>({
    row: null,
    data: null,
    loading: false,
    error: null,
  });

  const perPage = 10;

  useEffect(() => {
    let active = true;
    const token = getToken();
    const headers: Record<string, string> = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const toList = (res: unknown): Dict[] => {
      if (Array.isArray(res)) return res as Dict[];
      const r = asDict(res);
      if (Array.isArray(r.data)) return r.data as Dict[];
      const dataObj = asDict(r.data);
      if (Array.isArray(dataObj.transactions)) return dataObj.transactions as Dict[];
      if (Array.isArray(dataObj.refunds)) return dataObj.refunds as Dict[];
      if (Array.isArray(dataObj.payments)) return dataObj.payments as Dict[];
      if (Array.isArray(dataObj.rows)) return dataObj.rows as Dict[];
      return [];
    };

    Promise.all(
      ['/reports', '/bookings', '/private-trips/bookings', '/refunds', '/payments'].map((ep) =>
        fetch(`${API_BASE}${ep}`, { headers, cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      )
    )
      .then(([repRes, regRes, prvRes, refRes, payRes]) => {
        if (!active) return;
        const lookup = new Map<string, { name: string; route: string }>();

        for (const item of toList(regRes)) {
          const code = pickStr(item, ['booking_code', 'bookingCode', 'code'], '');
          if (!code) continue;
          const sch = asDict(item.schedule);
          const usr = asDict(item.user ?? item.customer);
          const o = pickStr({ ...sch, ...item }, ['origin_city', 'origin', 'asal'], '');
          const d = pickStr({ ...sch, ...item }, ['destination_city', 'destination', 'tujuan'], '');
          lookup.set(code, { name: pickStr({ ...usr, ...item }, ['customer_name', 'passenger_name', 'name'], ''), route: o && d ? `${o} - ${d}` : '' });
        }

        for (const item of toList(prvRes)) {
          const code = pickStr(item, ['booking_code', 'bookingCode', 'code'], '');
          if (!code) continue;
          const city = pickStr(item, ['city_name', 'cityName'], '');
          lookup.set(code, { name: pickStr(item, ['contact_name', 'customer_name', 'name'], ''), route: city ? `Paket Wisata ${city}` : '' });
        }

        const verifiedByCode = new Map<string, number>();
        const parsedVerified: { amount: number; createdAt: string }[] = [];
        for (const item of toList(payRes)) {
          const pStatus = pickStr(item, ['status', 'payment_status'], '').toLowerCase();
          if (pStatus === 'verified') {
            const amt = pickNum(item, ['amount', 'payment_amount', 'total_amount'], 0);
            const code = pickStr(item, ['booking_code', 'bookingCode'], '');
            const createdAt = pickStr(item, ['created_at', 'updated_at', 'payment_date'], '');
            if (code) {
              verifiedByCode.set(code, (verifiedByCode.get(code) || 0) + amt);
            }
            parsedVerified.push({ amount: amt, createdAt });
          }
        }
        setVerifiedPayments(parsedVerified);

        const refundByCode = new Map<string, number>();
        const parsedRefunds: { amount: number; createdAt: string }[] = [];
        for (const item of toList(refRes)) {
          const amt = pickNum(item, ['refund_amount', 'amount', 'nominal', 'total_refund'], 0);
          const code = pickStr(item, ['booking_code', 'bookingCode'], '');
          const createdAt = pickStr(item, ['created_at', 'updated_at', 'refund_date'], '');
          if (code) {
            refundByCode.set(code, (refundByCode.get(code) || 0) + amt);
          }
          parsedRefunds.push({ amount: amt, createdAt });
        }
        setRefundItems(parsedRefunds);

        const repList = toList(repRes);
        const sourceList = repList.length > 0 ? repList : [...toList(regRes), ...toList(prvRes)];

        setRows(
          sourceList.map((item, idx) => {
            const code = pickStr(item, ['booking_code', 'bookingCode'], `#${item.id ?? idx + 1}`);
            const isPrivate = code.toUpperCase().startsWith('PRV') || String(item.booking_type || '').toLowerCase().includes('private');
            const extra = lookup.get(code);
            const o = pickStr(item, ['origin_city', 'origin', 'asal'], '');
            const d = pickStr(item, ['destination_city', 'destination', 'tujuan'], '');
            const city = pickStr(item, ['city_name', 'cityName'], '');
            const directRoute = pickStr(item, ['route_name'], '') || (city ? `Paket Wisata ${city}` : '') || (o && d ? `${o} - ${d}` : '');
            const rowRefund = pickNum(item, ['refund_amount', 'refund'], 0) || refundByCode.get(code) || 0;
            const pStatus = pickStr(item, ['payment_status', 'status'], '').toLowerCase();
            const verifiedAmt = verifiedByCode.get(code) || (pStatus === 'verified' ? pickNum(item, ['amount', 'payment_amount', 'total_amount'], 0) : 0);

            return {
              id: (item.id as number | string) ?? idx,
              booking_code: code,
              isPrivate,
              customerName: pickStr(item, ['customer_name', 'passenger_name', 'contact_name'], '') || extra?.name || 'Pelanggan',
              routeText: directRoute || extra?.route || (isPrivate ? 'Private Trip' : 'Regular Booking'),
              createdAt: pickStr(item, ['created_at', 'booking_datetime'], ''),
              totalAmount: pickNum(item, ['total_amount', 'amount'], 0),
              refundAmount: rowRefund,
              bookingStatus: pickStr(item, ['booking_status', 'status'], 'pending'),
              paymentStatus: verifiedAmt > 0 ? 'verified' : pStatus,
            };
          })
        );
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const openDetail = async (row: ReportRow) => {
    setModal({ row, data: null, loading: true, error: null });
    try {
      const token = getToken();
      const ep = row.isPrivate ? `/private-trips/bookings/${encodeURIComponent(row.booking_code)}` : `/bookings/${encodeURIComponent(row.booking_code)}`;
      const res = await fetch(`${API_BASE}${ep}`, { headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, cache: 'no-store' });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.message || `Gagal memuat detail (${res.status}).`);
      setModal({ row, data: mapDetail(payload, row), loading: false, error: null });
    } catch (err) {
      setModal({ row, data: null, loading: false, error: err instanceof Error ? err.message : 'Gagal mengambil detail booking.' });
    }
  };

  const filteredRows = useMemo(() => {
    const { start, end } = appliedRange;
    if (!start && !end) return rows;
    return rows.filter((r) => {
      if (!r.createdAt) return false;
      const d = new Date(r.createdAt).toISOString().slice(0, 10);
      return (!start || d >= start) && (!end || d <= end);
    });
  }, [rows, appliedRange]);

  useEffect(() => setPage(1), [appliedRange]);

  const totalPages = Math.ceil(filteredRows.length / perPage) || 1;
  const firstIdx = (page - 1) * perPage;
  const currentRows = filteredRows.slice(firstIdx, firstIdx + perPage);

  const summary = useMemo(() => {
    let rowVerifiedGross = 0, rowRefund = 0, confirmed = 0, cancelled = 0;
    const counts: Record<string, number> = {};
    const daily = new Map<string, { key: string; date: string; amount: number }>();

    for (const r of filteredRows) {
      const st = r.bookingStatus.toLowerCase();
      const isVerified = r.paymentStatus === 'verified' || ['confirmed', 'completed', 'approved', 'verified', 'paid'].includes(st);
      const grp = ['completed', 'approved', 'verified', 'paid'].includes(st) ? 'confirmed' : st;
      if (isVerified) {
        rowVerifiedGross += r.totalAmount;
      }
      rowRefund += r.refundAmount;
      if (grp === 'confirmed') confirmed++;
      if (st === 'cancelled' || st === 'rejected') cancelled++;
      counts[grp] = (counts[grp] || 0) + 1;

      if (r.createdAt) {
        const d = new Date(r.createdAt);
        if (!Number.isNaN(d.getTime())) {
          const key = d.toISOString().slice(0, 10);
          daily.set(key, { key, date: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), amount: (daily.get(key)?.amount || 0) + (isVerified ? r.totalAmount : 0) });
        }
      }
    }

    const filteredVerifiedSum = verifiedPayments
      .filter((item) => {
        if (!appliedRange.start && !appliedRange.end) return true;
        if (!item.createdAt) return false;
        const d = new Date(item.createdAt).toISOString().slice(0, 10);
        return (!appliedRange.start || d >= appliedRange.start) && (!appliedRange.end || d <= appliedRange.end);
      })
      .reduce((acc, cur) => acc + cur.amount, 0);

    const gross = filteredVerifiedSum > 0 ? filteredVerifiedSum : rowVerifiedGross;

    const filteredRefundSum = refundItems
      .filter((item) => {
        if (!appliedRange.start && !appliedRange.end) return true;
        if (!item.createdAt) return false;
        const d = new Date(item.createdAt).toISOString().slice(0, 10);
        return (!appliedRange.start || d >= appliedRange.start) && (!appliedRange.end || d <= appliedRange.end);
      })
      .reduce((acc, cur) => acc + cur.amount, 0);

    const totalRefund = filteredRefundSum > 0 ? filteredRefundSum : rowRefund;
    const net = Math.max(0, gross - totalRefund);

    const total = filteredRows.length;
    let offset = 0;
    const statuses = [
      { label: 'Dikonfirmasi / Selesai', count: counts.confirmed || 0, color: 'bg-[#0A64BC]', stroke: '#0A64BC' },
      { label: 'Menunggu Konfirmasi', count: counts.pending || 0, color: 'bg-[#FF6B00]', stroke: '#FF6B00' },
      { label: 'Dalam Perjalanan', count: counts.ongoing || 0, color: 'bg-sky-500', stroke: '#0ea5e9' },
      { label: 'Dibatalkan', count: counts.cancelled || 0, color: 'bg-red-500', stroke: '#ef4444' },
    ].map((s) => {
      const pct = total > 0 ? (s.count / total) * 100 : 0;
      const item = { ...s, pct, displayPct: `${Math.round(pct)}%`, offset };
      offset += pct;
      return item;
    });

    const chart = Array.from(daily.values()).sort((a, b) => a.key.localeCompare(b.key));
    return {
      cards: [
        { title: 'Total Booking', value: loading ? '...' : total.toLocaleString('id-ID'), sub: `${confirmed} terkonfirmasi / selesai` },
        { title: 'Pendapatan Kotor (Gross)', value: loading ? '...' : formatRupiah(gross), sub: 'Akumulasi nilai transaksi' },
        { title: 'Total Refund', value: loading ? '...' : formatRupiah(totalRefund), sub: `${cancelled} transaksi dibatalkan` },
        { title: 'Pendapatan Bersih (Net)', value: loading ? '...' : formatRupiah(net), sub: 'Setelah dikurangi refund', highlight: true },
      ],
      statuses,
      chart,
      maxAmount: Math.max(...chart.map((c) => c.amount), 1),
    };
  }, [filteredRows, verifiedPayments, refundItems, appliedRange, loading]);

  const periodLabel = appliedRange.start || appliedRange.end ? `${appliedRange.start || 'Awal'} s/d ${appliedRange.end || 'Sekarang'}` : 'Semua Periode';

  const renderRows = (list: ReportRow[], isPrint = false) =>
    list.map((item, idx) => {
      const num = isPrint ? idx + 1 : firstIdx + idx + 1;
      const badge = getBadge(item.bookingStatus);
      return (
        <tr key={`${isPrint ? 'p' : 's'}-${item.booking_code}-${idx}`} className={isPrint ? '' : 'hover:bg-gray-50/60 transition'}>
          <td className="py-3.5 px-2.5 sm:px-3 text-center text-gray-400 font-medium">{num}</td>
          <td className="py-3.5 px-2.5 sm:px-3 font-bold text-[#0A64BC]">{item.booking_code}</td>
          <td className="py-3.5 px-2.5 sm:px-3 text-gray-700 font-medium">{formatDateId(item.createdAt)}</td>
          <td className="py-3.5 px-2.5 sm:px-3">
            <span className="block font-semibold text-gray-800">{item.customerName}</span>
            <span className="text-[10px] text-gray-400">{item.routeText}</span>
          </td>
          <td className="py-3.5 px-2.5 sm:px-3 font-bold text-gray-800">{formatRupiah(item.totalAmount)}</td>
          <td className="py-3.5 px-2.5 sm:px-3 text-center">
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border inline-block ${badge.badge}`}>{badge.label}</span>
          </td>
          {!isPrint && (
            <td className="no-print py-3.5 px-2.5 sm:px-3 text-center">
              <button
                type="button"
                onClick={() => openDetail(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-[#0A64BC] text-[#0A64BC] hover:text-white rounded-lg font-semibold text-[11px] transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Detail</span>
              </button>
            </td>
          )}
        </tr>
      );
    });

  const closeModal = () => setModal({ row: null, data: null, loading: false, error: null });

  return (
    <>
      <style jsx global>{`
        @media print {
          body * { visibility: hidden; }
          #printable-report-area, #printable-report-area * { visibility: visible; }
          #printable-report-area { position: absolute; inset: 0 auto auto 0; width: 100%; padding: 16px !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .no-print, .screen-rows { display: none !important; }
          .print-rows { display: table-row-group !important; }
        }
      `}</style>

      <div id="printable-report-area" className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
        <div className="hidden print:flex items-center justify-between border-b-2 border-[#0A64BC] pb-4 mb-4">
          <div>
            <h1 className="text-xl font-bold text-[#0A64BC]">MARLIBU TOUR & TRAVEL</h1>
            <p className="text-xs text-gray-500">Laporan Pendapatan & Rekapitulasi Transaksi</p>
          </div>
          <div className="text-right text-xs text-gray-500">
            <p>Periode: {periodLabel}</p>
            <p>Dicetak: {formatDateId(new Date().toISOString())}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Reports</h1>
            <p className="text-xs text-gray-500 mt-1">Pantau performa pendapatan kotor, bersih, dan rincian transaksi perjalanan.</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading}
            className="no-print px-4 py-2.5 bg-[#0A64BC] hover:bg-[#08529B] disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" />
            Export PDF
          </button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); setAppliedRange(dateRange); }} className="no-print flex flex-wrap items-center gap-2.5">
          {(['start', 'end'] as const).map((key, i) => (
            <React.Fragment key={key}>
              {i === 1 && <span className="text-xs text-gray-400 font-medium">s/d</span>}
              <input
                type="date"
                value={dateRange[key]}
                onChange={(e) => setDateRange((p) => ({ ...p, [key]: e.target.value }))}
                aria-label={key === 'start' ? 'Tanggal Mulai' : 'Tanggal Akhir'}
                className="h-[42px] text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC] text-gray-700 cursor-pointer"
              />
            </React.Fragment>
          ))}
          <button type="submit" className="h-[42px] px-4 bg-[#0A64BC] hover:bg-[#08529B] text-white font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer">
            Tampilkan
          </button>
          {(appliedRange.start || appliedRange.end || dateRange.start || dateRange.end) && (
            <button
              type="button"
              onClick={() => { setDateRange({ start: '', end: '' }); setAppliedRange({ start: '', end: '' }); }}
              className="h-[42px] px-3.5 border border-gray-200 text-gray-600 hover:bg-gray-50 rounded-xl font-semibold text-xs transition cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {summary.cards.map((c) => (
            <div key={c.title} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-1.5">
              <p className="text-xs font-medium text-gray-500">{c.title}</p>
              <h3 className={`text-xl sm:text-2xl font-bold tracking-tight ${c.highlight ? 'text-[#0A64BC]' : 'text-gray-800'}`}>{c.value}</h3>
              <p className="text-[11px] text-gray-400">{c.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-gray-800">Grafik Pendapatan Harian</h2>
                <p className="text-[11px] text-gray-400 mt-0.5">Total nilai transaksi per tanggal pemesanan</p>
              </div>
              <span className="text-[11px] text-gray-500 bg-gray-50 border border-gray-100 px-3 py-1 rounded-full font-medium">{periodLabel}</span>
            </div>

            {summary.chart.length > 0 ? (
              <div className="flex gap-3 pt-2">
                <div className="h-44 flex flex-col justify-between text-[10px] text-gray-400 font-medium pb-6 select-none text-right">
                  <span>Rp {formatCompactIDR(summary.maxAmount)}</span>
                  <span>Rp {formatCompactIDR(Math.round(summary.maxAmount / 2))}</span>
                  <span>Rp 0</span>
                </div>
                <div className="flex-1 relative h-44 flex items-end justify-around gap-3 border-b border-gray-100 pb-1">
                  <div className="absolute inset-x-0 top-0 border-t border-dashed border-gray-100 pointer-events-none" />
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-gray-100 pointer-events-none" />
                  {summary.chart.map((bar) => (
                    <div key={bar.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end z-10">
                      <div className="w-full flex flex-col items-center justify-end h-full">
                        <span className="text-[10px] font-semibold text-gray-500 mb-1 hidden sm:block">{formatCompactIDR(bar.amount)}</span>
                        <div style={{ height: `${Math.max(Math.round((bar.amount / summary.maxAmount) * 100), 8)}%` }} className="w-full max-w-[36px] bg-[#0A64BC] rounded-t-lg hover:bg-[#08529B] transition-all cursor-pointer relative group">
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 hidden group-hover:block bg-gray-800 text-white text-[10px] py-1 px-2 rounded-lg shadow-sm whitespace-nowrap z-20">
                            {formatRupiah(bar.amount)}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-gray-500 whitespace-nowrap">{bar.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">
                {loading ? 'Memuat data grafik...' : 'Tidak ada data transaksi pada periode ini.'}
              </div>
            )}
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold text-gray-800">Status Booking</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">Distribusi status dari {filteredRows.length} pesanan</p>
            </div>
            <div className="flex flex-col items-center gap-5 my-3">
              <div className="relative w-32 h-32 shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#f1f5f9" strokeWidth="3.8" />
                  {summary.statuses.map((s) => s.pct > 0 && <circle key={s.label} cx="18" cy="18" r="15.9155" fill="none" stroke={s.stroke} strokeWidth="3.8" strokeDasharray={`${s.pct} ${100 - s.pct}`} strokeDashoffset={-s.offset} />)}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold text-gray-800">{loading ? '...' : filteredRows.length}</span>
                  <span className="text-[10px] text-gray-400 font-medium">Transaksi</span>
                </div>
              </div>
              <div className="w-full space-y-2 text-xs">
                {summary.statuses.map((st) => (
                  <div key={st.label} className="flex items-center justify-between text-gray-600">
                    <div className="flex items-center gap-2"><span className={`w-2.5 h-2.5 rounded-full ${st.color}`} /><span>{st.label}</span></div>
                    <div className="flex items-center gap-2"><span className="text-[11px] text-gray-400">({st.count})</span><span className="font-bold text-gray-800 w-9 text-right">{st.displayPct}</span></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                {['NO', 'KODE BOOKING', 'TANGGAL', 'PELANGGAN / RUTE', 'NOMINAL', 'STATUS', 'AKSI'].map((h, i) => (
                  <th key={h} className={`py-3.5 px-2.5 sm:px-3 text-gray-900 font-bold uppercase ${i === 0 ? 'w-10 text-center' : i === 5 ? 'text-center' : i === 6 ? 'no-print text-center w-20' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="screen-rows divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr><td colSpan={7} className="py-10 text-center text-gray-400">Memuat rincian transaksi...</td></tr>
              ) : currentRows.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-gray-400">Tidak ada data transaksi pada periode yang dipilih.</td></tr>
              ) : renderRows(currentRows)}
            </tbody>
            <tbody className="print-rows hidden divide-y divide-gray-100 text-gray-700 bg-white">{renderRows(filteredRows, true)}</tbody>
          </table>

          {!loading && filteredRows.length > 0 && (
            <div className="no-print flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-gray-100 gap-3 text-xs text-gray-500">
              <div>
                Menampilkan <span className="font-semibold text-gray-800">{firstIdx + 1}</span> sampai <span className="font-semibold text-gray-800">{Math.min(firstIdx + perPage, filteredRows.length)}</span> dari <span className="font-semibold text-gray-800">{filteredRows.length}</span> transaksi
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setPage((p) => Math.max(p - 1, 1))} disabled={page === 1} className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer">
                  <ChevronLeft className="w-4 h-4" />Sebelumnya
                </button>
                <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">{page} / {totalPages}</div>
                <button type="button" onClick={() => setPage((p) => Math.min(p + 1, totalPages))} disabled={page === totalPages} className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer">
                  Selanjutnya<ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {modal.row && (
        <div
          onClick={closeModal}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-gray-100 shadow-xl w-full max-w-2xl max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-800">
                  Detail Transaksi • {modal.row.booking_code}
                </h3>
                <p className="text-[11px] text-gray-400">
                  {modal.row.isPrivate ? 'Private Trip Booking' : 'Regular Booking'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal.loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-gray-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memuat detail booking...</span>
              </div>
            ) : modal.error ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">
                {modal.error}
              </div>
            ) : modal.data ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50/70 p-4 rounded-xl border border-gray-100">
                  {modal.data.summaryFields.map(([k, v]) => (
                    <div key={k}>
                      <p className="text-[11px] text-gray-400">{k}</p>
                      <p className="font-semibold text-gray-800 mt-0.5">{v}</p>
                    </div>
                  ))}
                  <div className="sm:col-span-2 pt-2 border-t border-gray-200/70 flex items-center justify-between">
                    <span className="font-medium text-gray-600">Total Pembayaran</span>
                    <span className="text-sm font-bold text-[#0A64BC]">
                      {formatRupiah(modal.data.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-gray-800">Informasi Pelanggan</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {modal.data.customerFields.map(([label, val, bold]) => (
                      <div key={label} className="p-2.5 rounded-xl border border-gray-100">
                        <p className="text-[10px] text-gray-400">{label}</p>
                        <p className={`mt-0.5 ${bold ? 'font-bold text-gray-900' : 'font-medium text-gray-700'}`}>{val}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-gray-800">Informasi Perjalanan</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {modal.data.tripFields.map(([label, val, bold]) => (
                      <div key={label} className="p-2.5 rounded-xl border border-gray-100">
                        <p className="text-[10px] text-gray-400">{label}</p>
                        <p className={`mt-0.5 ${bold ? 'font-bold text-gray-900' : 'font-medium text-gray-700'}`}>{val}</p>
                      </div>
                    ))}
                  </div>
                  {modal.data.destinations.length > 0 && (
                    <div className="p-2.5 rounded-xl border border-gray-100">
                      <p className="text-[10px] text-gray-400">Destinasi Wisata</p>
                      <p className="font-medium text-gray-700 mt-0.5">{modal.data.destinations.join(', ')}</p>
                    </div>
                  )}
                  {modal.data.pickupAddress && modal.data.pickupAddress !== '-' && (
                    <div className="p-2.5 rounded-xl border border-gray-100">
                      <p className="text-[10px] text-gray-400">Alamat Penjemputan</p>
                      <p className="font-medium text-gray-700 mt-0.5">{modal.data.pickupAddress}</p>
                    </div>
                  )}
                </div>

                {modal.data.mapFields.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-bold text-gray-800">Lokasi & Peta</h4>
                    <div className="space-y-2">
                      {modal.data.mapFields.map(([label, rawVal]) => {
                        const url = normalizeUrl(rawVal);
                        return (
                          <div key={label} className="p-2.5 rounded-xl border border-gray-100 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[10px] text-gray-400">{label}</p>
                              <p className="font-medium text-gray-700 truncate mt-0.5">{rawVal}</p>
                            </div>
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[#0A64BC] font-semibold text-[11px] hover:bg-[#0A64BC] hover:text-white transition"
                              >
                                <span>Buka</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}