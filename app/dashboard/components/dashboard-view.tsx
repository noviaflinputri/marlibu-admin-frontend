'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  Users,
  Wallet,
  Clock,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  FileText,
  ExternalLink,
  Loader2,
  X,
} from 'lucide-react';

type Dict = Record<string, unknown>;

interface BookingItem {
  id: number | string;
  bookingCode: string;
  isPrivate: boolean;
  customerName: string;
  customerEmail: string;
  bookingDate: string;
  passengerCount: number;
  totalAmount: number;
  bookingStatus: string;
  raw?: Dict;
}

interface DetailView {
  code: string;
  isPrivate: boolean;
  customer: [string, string, boolean?][];
  summary: [string, string][];
  total: number;
  trip: [string, string, boolean?][];
  destinations: string[];
  pickupAddress: string;
  maps: [string, string][];
}

const API_BASE = (() => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_DASHBOARD_API_URL || '').trim();
  if (!raw) return 'http://localhost:5001/api';
  const base = raw.replace(/\/+$/, '').replace(/\/dashboard$/, '').replace('localhost:3000', 'localhost:5001');
  return base.endsWith('/api') ? base : `${base}/api`;
})();

const obj = (v: unknown): Dict => (typeof v === 'object' && v !== null ? (v as Dict) : {});

const str = (source: Dict, keys: string[], fallback = '-'): string => {
  for (const k of keys) {
    const v = source[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return fallback;
};

const num = (source: Dict, keys: string[], fallback = 0): number => {
  for (const k of keys) {
    const v = source[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim()) {
      const parsed = Number(v.replace(/[^\d.-]/g, ''));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
};

const rupiah = (n: number) => `Rp ${(Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('id-ID')}`;

const fmtDate = (val?: string, time = false) => {
  if (!val || val === '-') return '-';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? val
    : d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
      });
};

const toLink = (val?: string) => {
  const t = (val || '').trim();
  if (!t || t === '-') return null;
  if (/^https?:\/\//i.test(t)) return t;
  return /^(www\.|maps\.|goo\.gl\/|maps\.app\.goo\.gl\/)/i.test(t) ? `https://${t}` : null;
};

const getToken = () => {
  if (typeof window === 'undefined') return '';
  for (const k of ['admin_token', 'token', 'accessToken', 'access_token', 'auth_token', 'jwt']) {
    const t = localStorage.getItem(k) || sessionStorage.getItem(k);
    if (t?.trim()) return t.trim().replace(/^Bearer\s+/i, '');
  }
  return '';
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Menunggu',
  confirmed: 'Dikonfirmasi',
  completed: 'Selesai',
  approved: 'Disetujui',
  paid: 'Disetujui',
  ongoing: 'Dalam Perjalanan',
  cancelled: 'Dibatalkan',
  rejected: 'Ditolak',
};

const statusText = (s?: string) => STATUS_LABEL[String(s || 'pending').trim().toLowerCase()] || s || 'Menunggu';

function buildDetail(payload: unknown, row: BookingItem): DetailView {
  const root = obj(payload);
  const data = obj(root.data ?? root);
  const b = obj(data.booking ?? data);
  const sch = obj(b.schedule ?? data.schedule);
  const usr = obj(b.user ?? b.customer ?? data.customer);
  const veh = obj(sch.vehicle ?? b.vehicle);
  const pay = obj(b.payment ?? data.payment);
  const pool = { ...sch, ...b, ...data };
  const cust = { ...usr, ...b, ...data };

  const notes: Record<string, string> = {};
  if (typeof b.notes === 'string') {
    for (const part of b.notes.split('|')) {
      const i = part.indexOf(':');
      if (i > -1) notes[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
    }
  }

  const code = str(pool, ['booking_code', 'bookingCode'], row.bookingCode);
  const name = str(cust, ['customer_name', 'customerName', 'nama_pelanggan', 'name', 'full_name'], row.customerName);
  const phone = str(cust, ['customer_phone', 'customerPhone', 'phone', 'no_hp', 'telepon'], '-');
  const txDate = fmtDate(str(pool, ['booking_datetime', 'created_at', 'bookingDate'], row.bookingDate), true);
  const status = statusText(str(pool, ['booking_status', 'bookingStatus'], row.bookingStatus));
  const pax = Math.max(1, num(pool, ['passenger_count', 'passengerCount', 'quantity'], row.passengerCount));
  const total = num({ ...pay, ...b }, ['payment_amount', 'total_amount', 'totalAmount', 'amount', 'total_price'], row.totalAmount);

  if (row.isPrivate) {
    const city = str(pool, ['city_name', 'cityName'], '-');
    const destRaw = str(pool, ['destinations', 'destination'], '');
    const sched = [fmtDate(str(pool, ['pickup_date', 'pickupDate'], '')), str(pool, ['pickup_time', 'pickupTime'], '')]
      .filter((x) => x && x !== '-')
      .join(', ') || '-';
    const vName = str({ ...veh, ...pool }, ['vehicle_name', 'vehicleName', 'name'], '-');
    const vType = str({ ...veh, ...pool }, ['vehicle_type', 'vehicleType'], '');

    return {
      code,
      isPrivate: true,
      customer: [
        ['Nama Pelanggan (Akun)', name],
        ['Kode Pelanggan', str(cust, ['customer_code', 'customerCode'], '-')],
        ['Nama Kontak Perjalanan', str(pool, ['contact_name', 'contactName'], name), true],
        ['No. HP Kontak Perjalanan', str(pool, ['contact_phone', 'contactPhone'], phone)],
        ['No. Telepon Akun', phone],
        ['Tanggal Transaksi', txDate],
        ['Catatan Booking', str(pool, ['notes'], 'Tidak ada catatan untuk pesanan ini.')],
      ],
      summary: [
        ['Kode Booking', code],
        ['Status Booking', status],
        ['Paket Tujuan', city],
        ['Jumlah Penumpang', `${pax} Orang`],
      ],
      total,
      trip: [
        ['Kota Tujuan', city, true],
        ['Tanggal & Jam Penjemputan', sched],
        ['Armada / Kendaraan', `${vName}${vType ? ` (${vType})` : ''}`],
        ['Nomor Polisi & Kapasitas', `${str({ ...veh, ...pool }, ['plate_number', 'plateNumber'], '-')} • ${str({ ...veh, ...pool }, ['capacity'], '-')} Orang`],
      ],
      destinations: destRaw ? destRaw.split(',').map((s) => s.trim()).filter(Boolean) : [],
      pickupAddress: str(pool, ['pickup_address', 'pickupAddress'], '-'),
      maps: [['Titik Penjemputan (Google Maps)', str(pool, ['pickup_maps_link', 'pickup_location'], '-')]],
    };
  }

  const origin = str(pool, ['origin_city', 'origin', 'asal', 'departure_city'], '-');
  const dest = str(pool, ['destination_city', 'destination', 'tujuan', 'arrival_city'], '-');
  const route = origin !== '-' && dest !== '-' ? `${origin} - ${dest}` : '-';
  const dep = [str(pool, ['departure_date', 'departureDate', 'date'], ''), str(pool, ['departure_time', 'departureTime', 'time'], '')]
    .filter(Boolean)
    .join(', ') || str(pool, ['departure_datetime'], '-');
  const rawSeats = b.seats ?? b.seat_numbers ?? b.selected_seats ?? b.seat_number ?? b.kursi;
  const seats = Array.isArray(rawSeats)
    ? rawSeats.map((s) => (typeof s === 'object' && s ? str(obj(s), ['seat_number', 'seat'], '') : String(s))).filter(Boolean).join(', ')
    : typeof rawSeats === 'string'
      ? rawSeats.trim()
      : notes.kursi || '';

  return {
    code,
    isPrivate: false,
    customer: [
      ['Nama Pelanggan (Akun)', name],
      ['Alamat Email', str(cust, ['customer_email', 'customerEmail', 'email'], row.customerEmail)],
      ['Nama Penumpang', str(pool, ['passenger_name', 'passengerName'], notes.penumpang || name), true],
      ['No. Telepon Penumpang', str(pool, ['passenger_phone', 'passengerPhone'], notes.hp || phone)],
      ['No. Telepon Akun', phone],
      ['Tanggal Transaksi', txDate],
    ],
    summary: [
      ['Kode Booking', code],
      ['Status Booking', status],
      ['Rute Perjalanan', route],
      ['Jumlah Penumpang', `${seats ? seats.split(',').length : pax} Orang`],
    ],
    total,
    trip: [
      ['Rute Perjalanan', route, true],
      ['Jadwal Keberangkatan', fmtDate(dep, true)],
      ['Armada / Kendaraan', str({ ...veh, ...pool }, ['vehicle_name', 'vehicleName', 'armada', 'name', 'plate_number'], '-')],
      ['Nomor Kursi', seats ? (seats.toLowerCase().includes('kursi') ? seats : `Kursi ${seats}`) : '-'],
    ],
    destinations: [],
    pickupAddress: '',
    maps: [
      ['Titik Penjemputan (Google Maps)', str(pool, ['pickup_location', 'pickupLocation', 'pickup_maps_url'], notes.jemput || '-')],
      ['Titik Pengantaran (Google Maps)', str(pool, ['dropoff_location', 'dropoffLocation', 'dropoff_maps_url'], notes.antar || '-')],
    ],
  };
}

export default function DashboardView() {
  const [stats, setStats] = useState({ total: 0, customers: 0, revenue: 0, pending: 0, confirmed: 0 });
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [trends, setTrends] = useState<{ key: string; label: string; count: number }[]>([]);
  const [routes, setRoutes] = useState<{ name: string; type: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ row: BookingItem | null; detail: DetailView | null; loading: boolean; error: string }>({
    row: null,
    detail: null,
    loading: false,
    error: '',
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const token = getToken();
      const headers: Record<string, string> = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
      const getJson = (path: string) =>
        fetch(`${API_BASE}${path}`, { headers, credentials: 'include', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

      const [dash, reg, prv] = await Promise.all([
        fetch(`${API_BASE}/dashboard`, { headers, credentials: 'include', cache: 'no-store' }).then(async (r) => {
          if (!r.ok) throw new Error(`Gagal memuat ringkasan dashboard (${r.status})`);
          const j = await r.json();
          if (!j.success) throw new Error(j.message || 'Gagal memuat data dashboard');
          return j.data || {};
        }),
        getJson('/bookings'),
        getJson('/private-trips/bookings'),
      ]);

      const toList = (res: unknown): Dict[] => {
        const r = obj(res);
        return Array.isArray(r.data) ? (r.data as Dict[]) : Array.isArray(res) ? (res as Dict[]) : [];
      };

      const regList = toList(reg);
      const prvList = toList(prv);
      const all = [...regList, ...prvList];

      const rawMap = new Map<string, Dict>();
      all.forEach((item) => {
        const c = str(item, ['booking_code', 'bookingCode', 'code'], '');
        if (c) rawMap.set(c, item);
      });

      const trendMap = new Map<string, { key: string; label: string; count: number }>();
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        trendMap.set(key, { key, label: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }), count: 0 });
      }

      const routeMap = new Map<string, { name: string; type: string; count: number }>();
      regList.forEach((item) => {
        const merged = { ...obj(item.schedule), ...item };
        const o = str(merged, ['origin_city', 'origin', 'asal', 'departure_city'], '');
        const d = str(merged, ['destination_city', 'destination', 'tujuan', 'arrival_city'], '');
        if (o && d) {
          const name = `${o} - ${d}`;
          routeMap.set(name, { name, type: 'Regular', count: (routeMap.get(name)?.count || 0) + 1 });
        }
      });

      prvList.forEach((item) => {
        const city = str(item, ['city_name', 'cityName'], '');
        if (city) {
          const key = `prv-${city}`;
          routeMap.set(key, { name: city, type: 'Private Trip', count: (routeMap.get(key)?.count || 0) + 1 });
        }
      });

      all.forEach((item) => {
        const dt = new Date(str(item, ['booking_datetime', 'bookingDate', 'created_at', 'createdAt'], ''));
        if (!Number.isNaN(dt.getTime())) {
          const entry = trendMap.get(dt.toISOString().slice(0, 10));
          if (entry) entry.count += 1;
        }
      });

      setStats({
        total: Number(dash.totalBookings ?? 0),
        customers: Number(dash.totalCustomers ?? 0),
        revenue: Number(dash.totalRevenue ?? 0),
        pending: Number(dash.pendingBookings ?? 0),
        confirmed: Number(dash.confirmedBookings ?? 0),
      });

      // Batasi maksimal 10 pemesanan terakhir
      setBookings(
        Array.isArray(dash.latestBookings)
          ? dash.latestBookings.slice(0, 10).map((b: Dict, idx: number) => {
              const code = str(b, ['bookingCode', 'booking_code'], '-');
              return {
                id: (b.id as number | string) ?? idx,
                bookingCode: code,
                isPrivate: code.toUpperCase().startsWith('PRV'),
                customerName: str(b, ['customerName', 'customer_name'], 'Pelanggan'),
                customerEmail: str(b, ['customerEmail', 'customer_email'], '-'),
                bookingDate: str(b, ['bookingDate', 'booking_date', 'created_at'], '-'),
                passengerCount: Math.max(1, num(b, ['passengerCount', 'passenger_count'], 1)),
                totalAmount: num(b, ['totalAmount', 'total_amount'], 0),
                bookingStatus: str(b, ['bookingStatus', 'booking_status'], 'pending'),
                raw: rawMap.get(code) ?? b,
              };
            })
          : []
      );

      setTrends(Array.from(trendMap.values()));
      setRoutes(Array.from(routeMap.values()).sort((a, b) => b.count - a.count).slice(0, 5));
      setPage(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Terjadi kesalahan saat memuat dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (row: BookingItem) => {
    setModal({ row, detail: null, loading: true, error: '' });
    try {
      const token = getToken();
      const headers = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
      const prefix = row.isPrivate ? '/private-trips/bookings' : '/bookings';
      const keys = [row.raw?.id ?? row.raw?.booking_id, row.bookingCode].filter((v) => v !== undefined && v !== null && String(v).trim() !== '' && v !== '-');

      let payload: unknown = null;
      for (const k of keys) {
        const res = await fetch(`${API_BASE}${prefix}/${encodeURIComponent(String(k))}`, { headers, cache: 'no-store' });
        if (res.ok) {
          payload = await res.json().catch(() => null);
          break;
        }
      }

      const source = payload ?? row.raw;
      if (!source) throw new Error('Data detail booking tidak ditemukan.');
      setModal({ row, detail: buildDetail(source, row), loading: false, error: '' });
    } catch (e) {
      setModal({ row, detail: null, loading: false, error: e instanceof Error ? e.message : 'Gagal mengambil detail booking.' });
    }
  };

  const other = Math.max(0, stats.total - stats.confirmed - stats.pending);
  let offset = 0;
  const donut = [
    { label: 'Dikonfirmasi / Selesai', count: stats.confirmed, dot: 'bg-[#0A64BC]', stroke: '#0A64BC' },
    { label: 'Menunggu Konfirmasi', count: stats.pending, dot: 'bg-[#FF6B00]', stroke: '#FF6B00' },
    { label: 'Status Lainnya', count: other, dot: 'bg-slate-400', stroke: '#94a3b8' },
  ].map((s) => {
    const pct = stats.total > 0 ? (s.count / stats.total) * 100 : 0;
    const item = { ...s, pct, text: `${Math.round(pct)}%`, offset };
    offset += pct;
    return item;
  });

  const cards = [
    { title: 'Total Booking', value: loading ? '...' : stats.total.toLocaleString('id-ID'), sub: 'Seluruh transaksi masuk', Icon: CalendarCheck, badge: 'bg-blue-50 text-[#0A64BC]' },
    { title: 'Total Pelanggan', value: loading ? '...' : stats.customers.toLocaleString('id-ID'), sub: 'Akun pelanggan terdaftar', Icon: Users, badge: 'bg-sky-50 text-sky-600' },
    { title: 'Total Pendapatan', value: loading ? '...' : rupiah(stats.revenue), sub: 'Pembayaran terverifikasi', Icon: Wallet, badge: 'bg-emerald-50 text-emerald-600', accent: true },
    { title: 'Menunggu Konfirmasi', value: loading ? '...' : stats.pending.toLocaleString('id-ID'), sub: 'Perlu tindak lanjut admin', Icon: Clock, badge: 'bg-amber-50 text-amber-600' },
  ];

  const maxTrend = Math.max(...trends.map((t) => t.count), 1);
  const maxRoute = Math.max(...routes.map((r) => r.count), 1);
  const perPage = 5;
  const totalPages = Math.ceil(bookings.length / perPage) || 1;
  const startIdx = (page - 1) * perPage;
  const pageRows = bookings.slice(startIdx, startIdx + perPage);
  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });
  const closeModal = () => setModal({ row: null, detail: null, loading: false, error: '' });

  return (
    <>
      <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Halo, Admin!</h1>
            <p className="text-xs text-gray-500 mt-1">Ringkasan operasional, pemesanan, dan pendapatan Marlibu Tour &amp; Travel.</p>
          </div>
          <span className="text-xs font-bold text-gray-700 self-start sm:self-auto">{today}</span>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold">Gagal memuat data dashboard</p>
              <p className="mt-0.5">{error}</p>
            </div>
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold transition cursor-pointer self-start sm:self-auto">
              <RotateCcw className="w-3.5 h-3.5" />
              Muat Ulang
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map(({ title, value, sub, Icon, badge, accent }) => (
            <div key={title} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-gray-500">{title}</p>
                <h2 className={`text-lg sm:text-xl xl:text-2xl font-bold tracking-tight whitespace-nowrap ${accent ? 'text-[#0A64BC]' : 'text-gray-800'}`}>{value}</h2>
                <p className="text-[11px] text-gray-400">{sub}</p>
              </div>
              <div className={`p-2.5 rounded-xl shrink-0 ${badge}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-gray-800">Tren Booking</h3>
                <p className="text-[11px] text-gray-400 mt-0.5">Jumlah pemesanan masuk dalam 7 hari terakhir</p>
              </div>
              <span className="text-[11px] text-gray-500 bg-gray-50 border border-gray-100 px-3 py-1 rounded-full font-medium">7 Hari Terakhir</span>
            </div>

            {trends.some((t) => t.count > 0) ? (
              <div className="flex gap-3 pt-2">
                <div className="h-44 flex flex-col justify-between text-[10px] text-gray-400 font-medium pb-6 select-none text-right">
                  <span>{maxTrend}</span>
                  <span>{Math.ceil(maxTrend / 2)}</span>
                  <span>0</span>
                </div>
                <div className="flex-1 relative h-44 flex items-end justify-around gap-3 border-b border-gray-100 pb-1">
                  <div className="absolute inset-x-0 top-0 border-t border-dashed border-gray-100 pointer-events-none" />
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-gray-100 pointer-events-none" />
                  {trends.map((bar) => (
                    <div key={bar.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end z-10">
                      <div className="w-full flex flex-col items-center justify-end h-full">
                        {bar.count > 0 && <span className="text-[10px] font-semibold text-gray-500 mb-1">{bar.count}</span>}
                        <div
                          style={{ height: `${bar.count > 0 ? Math.max(Math.round((bar.count / maxTrend) * 100), 10) : 4}%` }}
                          className={`w-full max-w-[34px] rounded-t-lg transition-all relative group ${bar.count > 0 ? 'bg-[#0A64BC] hover:bg-[#08529B]' : 'bg-gray-100'}`}
                        >
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 hidden group-hover:block bg-gray-800 text-white text-[10px] py-1 px-2 rounded-lg shadow-sm whitespace-nowrap z-20">
                            {bar.count} booking
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-gray-500 whitespace-nowrap">{bar.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">
                {loading ? 'Memuat grafik tren booking...' : 'Belum ada transaksi masuk dalam 7 hari terakhir.'}
              </div>
            )}
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-gray-800">Status Booking</h3>
              <p className="text-[11px] text-gray-400 mt-0.5">Distribusi dari {stats.total} total pesanan</p>
            </div>
            <div className="flex flex-col items-center gap-5 my-3">
              <div className="relative w-32 h-32 shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#f1f5f9" strokeWidth="3.8" />
                  {donut.map((s) => s.pct > 0 && <circle key={s.label} cx="18" cy="18" r="15.9155" fill="none" stroke={s.stroke} strokeWidth="3.8" strokeDasharray={`${s.pct} ${100 - s.pct}`} strokeDashoffset={-s.offset} />)}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold text-gray-800">{loading ? '...' : stats.total}</span>
                  <span className="text-[10px] text-gray-400 font-medium">Total</span>
                </div>
              </div>
              <div className="w-full space-y-2 text-xs">
                {donut.map((s) => (
                  <div key={s.label} className="flex items-center justify-between text-gray-600">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />
                      <span>{s.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-gray-400">({s.count})</span>
                      <span className="font-bold text-gray-800 w-9 text-right">{loading ? '...' : s.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-5 pt-5 pb-3.5">
                <h3 className="text-sm font-bold text-gray-800">Booking Terbaru</h3>
                <p className="text-[11px] text-gray-400 mt-0.5">Daftar 10 pemesanan terakhir yang masuk ke sistem</p>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-white border-y border-gray-100">
                  <tr>
                    <th className="py-3 px-3 sm:px-4 text-gray-900 font-bold uppercase">Kode Booking</th>
                    <th className="py-3 px-3 sm:px-4 text-gray-900 font-bold uppercase">Pelanggan</th>
                    <th className="py-3 px-3 sm:px-4 text-gray-900 font-bold uppercase hidden sm:table-cell">Tanggal</th>
                    <th className="py-3 px-3 sm:px-4 text-gray-900 font-bold uppercase">Total</th>
                    <th className="py-3 px-3 sm:px-4 text-center text-gray-900 font-bold uppercase w-20">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {loading ? (
                    <tr><td colSpan={5} className="py-10 text-center text-gray-400">Memuat data booking terbaru...</td></tr>
                  ) : pageRows.length > 0 ? (
                    pageRows.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50/60 transition">
                        <td className="py-3.5 px-3 sm:px-4 font-bold text-[#0A64BC]">{item.bookingCode}</td>
                        <td className="py-3.5 px-3 sm:px-4">
                          <span className="block font-semibold text-gray-800 truncate max-w-[140px] sm:max-w-[180px]">{item.customerName}</span>
                          <span className="text-[10px] text-gray-400">{item.passengerCount} orang • {fmtDate(item.bookingDate)}</span>
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 text-gray-600 font-medium hidden sm:table-cell">{fmtDate(item.bookingDate)}</td>
                        <td className="py-3.5 px-3 sm:px-4 font-bold text-gray-800 whitespace-nowrap">{rupiah(item.totalAmount)}</td>
                        <td className="py-3.5 px-3 sm:px-4 text-center">
                          <button type="button" onClick={() => openDetail(item)} title="Lihat detail pemesanan" aria-label="Lihat detail pemesanan" className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-blue-50 hover:bg-[#0A64BC] text-[#0A64BC] hover:text-white transition cursor-pointer">
                            <FileText className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={5} className="py-10 text-center text-gray-400">Belum ada transaksi booking.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {!loading && bookings.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-gray-100 gap-2 text-xs text-gray-500">
                <div>
                  Menampilkan <span className="font-semibold text-gray-800">{startIdx + 1}</span> - <span className="font-semibold text-gray-800">{Math.min(startIdx + perPage, bookings.length)}</span> dari <span className="font-semibold text-gray-800">{bookings.length}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => setPage((p) => Math.max(p - 1, 1))} disabled={page === 1} className="px-2.5 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer">
                    <ChevronLeft className="w-3.5 h-3.5" />Sebelumnya
                  </button>
                  <div className="px-2.5 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">{page} / {totalPages}</div>
                  <button type="button" onClick={() => setPage((p) => Math.min(p + 1, totalPages))} disabled={page === totalPages} className="px-2.5 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer">
                    Selanjutnya<ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-gray-800">Rute &amp; Tujuan Populer</h3>
              <p className="text-[11px] text-gray-400 mt-0.5">Peringkat berdasarkan frekuensi pemesanan tertinggi</p>
            </div>
            {routes.length > 0 ? (
              <div className="divide-y divide-gray-100 mt-3">
                {routes.map((r, i) => (
                  <div key={`${r.type}-${r.name}`} className="py-3 first:pt-1 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${i === 0 ? 'bg-[#0A64BC] text-white' : 'bg-blue-50 text-[#0A64BC]'}`}>{i + 1}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-800 truncate">{r.name}</p>
                          <p className="text-[10px] text-gray-400">{r.type}</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-gray-700 bg-gray-50 border border-gray-100 px-2.5 py-0.5 rounded-lg shrink-0">{r.count} pesanan</span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div style={{ width: `${Math.max(Math.round((r.count / maxRoute) * 100), 12)}%` }} className="h-full bg-[#0A64BC] rounded-full transition-all" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl mt-4">
                {loading ? 'Memuat data rute...' : 'Belum ada data rute yang dipesan.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {modal.row && (
        <div onClick={closeModal} className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div onClick={(e) => e.stopPropagation()} className="bg-[#F8FAFC] rounded-2xl w-full max-w-4xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0A64BC] tracking-tight">Detail Booking ({modal.detail?.code || modal.row.bookingCode})</h2>
                <p className="text-xs text-slate-500 mt-0.5">{modal.row.isPrivate ? 'Rincian lengkap transaksi pemesanan private trip.' : 'Rincian lengkap transaksi pemesanan dan pembayaran pelanggan.'}</p>
              </div>
              <button type="button" onClick={closeModal} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
              {modal.loading && (
                <div className="flex items-center justify-center py-16 text-slate-500 gap-2 text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0A64BC]" />
                  <span>Memuat data booking dari server...</span>
                </div>
              )}

              {!modal.loading && modal.error && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-xs space-y-2">
                  <p className="font-bold">Gagal mengambil data booking</p>
                  <p>{modal.error}</p>
                  <button type="button" onClick={() => modal.row && openDetail(modal.row)} className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold transition cursor-pointer">Coba Lagi</button>
                </div>
              )}

              {!modal.loading && !modal.error && modal.detail && (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-stretch gap-5">
                    <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
                      <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">{modal.detail.isPrivate ? 'Informasi Pemesan & Kontak Perjalanan' : 'Informasi Pelanggan'}</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-5 text-xs">
                        {modal.detail.customer.map(([label, val, accent], i) => (
                          <div key={label} className={i === 6 ? 'sm:col-span-2' : ''}>
                            <p className="text-slate-400 font-medium">{label}</p>
                            <p className={`mt-1 whitespace-pre-wrap ${accent ? 'font-bold text-[#0A64BC]' : 'font-semibold text-slate-800'}`}>{val}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
                      <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">Ringkasan Pembayaran</h3>
                      <div className="space-y-3 text-xs">
                        {modal.detail.summary.map(([label, val]) => (
                          <div key={label} className="flex justify-between items-center gap-2">
                            <span className="text-slate-500 font-medium">{label}</span>
                            <span className="font-semibold text-slate-800 text-right">{val}</span>
                          </div>
                        ))}
                        <div className="border-t border-slate-100 pt-3 flex justify-between items-center text-sm font-bold">
                          <span className="text-slate-900">Total Pembayaran</span>
                          <span className="text-[#0A64BC] font-bold">{rupiah(modal.detail.total)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">Detail Perjalanan &amp; Penjemputan</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
                      {modal.detail.trip.map(([label, val, accent]) => (
                        <div key={label}>
                          <p className="text-slate-400 font-medium">{label}</p>
                          <p className={`mt-1 ${accent ? 'font-bold text-[#0A64BC]' : 'font-semibold text-slate-800'}`}>{val}</p>
                        </div>
                      ))}

                      {modal.detail.destinations.length > 0 && (
                        <div className="sm:col-span-2">
                          <p className="text-slate-400 font-medium">Destinasi Wisata</p>
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {modal.detail.destinations.map((d, i) => (
                              <span key={`${d}-${i}`} className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0A64BC] text-[11px] font-semibold">{d}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      {modal.detail.pickupAddress && (
                        <div className="sm:col-span-2">
                          <p className="text-slate-400 font-medium">Alamat Penjemputan</p>
                          <p className="font-semibold text-slate-800 mt-1 leading-relaxed">{modal.detail.pickupAddress}</p>
                        </div>
                      )}

                      {modal.detail.maps.map(([label, val]) => {
                        const href = toLink(val);
                        return (
                          <div key={label} className="sm:col-span-2">
                            <p className="text-slate-400 font-medium">{label}</p>
                            {href ? (
                              <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#0A64BC] hover:underline mt-1 break-all">
                                <span>{val}</span><ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              </a>
                            ) : (
                              <p className="font-semibold text-slate-800 mt-1 break-all">{val}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-3.5 bg-white border-t border-slate-200/80 flex justify-end shrink-0">
              <button type="button" onClick={closeModal} className="px-5 py-2 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-xl font-semibold text-xs transition cursor-pointer">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}