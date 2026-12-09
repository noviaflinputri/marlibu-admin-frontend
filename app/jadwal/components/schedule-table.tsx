'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, AlertTriangle, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';

const RAW_API = process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:5001/api';
const API_URL = /\/api$/i.test(RAW_API.replace(/\/+$/, ''))
  ? RAW_API.replace(/\/+$/, '')
  : `${RAW_API.replace(/\/+$/, '')}/api`;

type ScheduleStatus = 'scheduled' | 'boarding' | 'departed' | 'completed' | 'cancelled';

interface RouteOption {
  id: number;
  route_code: string;
  origin_city: string;
  destination_city: string;
  estimated_duration?: number;
  duration_minutes?: number;
}

interface TransportOption {
  id: number;
  transport_code: string;
  vehicle_name: string;
  plate_number?: string;
  capacity: number;
  status: string;
}

interface ScheduleItem {
  id: number;
  scheduleCode: string;
  routeId: number;
  transportId: number;
  rute: string;
  tanggalWaktu: string;
  jam: string;
  estimasiMenit: number;
  unitKendaraan: string;
  hargaTiket: number;
  kuotaTerisi: number;
  kuotaTotal: number;
  status: ScheduleStatus;
}

interface FormData {
  routeId: string;
  tanggal: string;
  jam: string;
  estimasiMenit: string;
  transportId: string;
  hargaTiket: string;
  kuota: string;
  status: ScheduleStatus;
}

const ITEMS_PER_PAGE = 10;
const CANCELLED = ['cancelled', 'canceled', 'rejected', 'ditolak', 'dibatalkan', 'refunded'];
const SEAT_KEYS = ['booked_seats', 'occupied_seats', 'seats', 'seat_numbers', 'selected_seats', 'kursi', 'seat_number', 'seat', 'nomor_kursi', 'no_kursi'];

const STATUS_META: Record<ScheduleStatus, { label: string; badge: string }> = {
  scheduled: { label: 'Dijadwalkan', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  boarding: { label: 'Boarding', badge: 'bg-amber-100 text-amber-700 border-amber-200' },
  departed: { label: 'Berangkat', badge: 'bg-blue-100 text-blue-700 border-blue-200' },
  completed: { label: 'Selesai', badge: 'bg-gray-100 text-gray-700 border-gray-200' },
  cancelled: { label: 'Dibatalkan', badge: 'bg-red-100 text-red-700 border-red-200' },
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const parseDate = (raw: unknown): Date | null => {
  if (!raw) return null;
  const d = new Date(String(raw).trim().replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
};
const toSqlDateTime = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
const formatRupiah = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val);

const formatDateTime = (val: string) => {
  const raw = String(val || '').trim();
  if (!raw) return { tanggal: '', jam: '00:00' };
  const direct = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/.exec(raw);
  if (direct && !raw.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(raw)) {
    return { tanggal: direct[1], jam: direct[2] };
  }
  const parsed = parseDate(raw);
  if (parsed) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const map = Object.fromEntries(parts.filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
    if (map.year && map.month && map.day) {
      const hh = map.hour === '24' ? '00' : (map.hour || '00').padStart(2, '0');
      return { tanggal: `${map.year}-${map.month}-${map.day}`, jam: `${hh}:${(map.minute || '00').padStart(2, '0')}` };
    }
  }
  const [dPart = '', tPart = ''] = raw.replace('T', ' ').split(' ');
  return { tanggal: dPart.slice(0, 10), jam: tPart.slice(0, 5) || '00:00' };
};

const formatDuration = (minutes: number) => {
  const m = Number(minutes || 0);
  if (m <= 0) return '-';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 && rem > 0 ? `${h} jam ${rem} mnt` : h > 0 ? `${h} jam` : `${rem} mnt`;
};

const calcArrivalLabel = (jamRaw: string, minutes: number) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(jamRaw.replace(' WIB', '').trim());
  const m = Number(minutes || 0);
  if (!match || m <= 0) return '';
  const wrapped = (((Number(match[1]) * 60 + Number(match[2]) + m) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)} WIB`;
};

const calcArrivalSql = (tanggal: string, jam: string, minutes: number): string | null => {
  const m = Number(minutes || 0);
  if (!tanggal || !jam || m <= 0) return null;
  const base = parseDate(`${tanggal}T${jam.length === 5 ? `${jam}:00` : jam}`);
  return base ? toSqlDateTime(new Date(base.getTime() + m * 60000)) : null;
};

const getDiffMinutes = (depRaw: unknown, arrRaw: unknown): number => {
  const dep = parseDate(depRaw);
  const arr = parseDate(arrRaw);
  if (!dep || !arr) return 0;
  const diff = Math.round((arr.getTime() - dep.getTime()) / 60000);
  return diff > 0 ? diff : 0;
};

const resolveCapacity = (vehicleName: string, rawCapacity?: number, fallbackQuota?: number): number => {
  const cap = Number(rawCapacity || 0);
  if (cap > 0) return cap;
  if (/hiace/i.test(vehicleName || '')) return 11;
  return Number(fallbackQuota || 0) > 0 ? Number(fallbackQuota) : 11;
};

const toMinuteKey = (rawVal: unknown): string => {
  const str = String(rawVal || '').trim();
  if (!str) return '';
  const [dRaw = '', tRaw = ''] = str.replace('T', ' ').replace('Z', '').split(/\s+/);
  const hm = tRaw.split(':');
  const tPart = hm.length >= 2 ? `${hm[0].padStart(2, '0')}:${hm[1].slice(0, 2)}` : '';
  return dRaw.slice(0, 10) && tPart ? `${dRaw.slice(0, 10)} ${tPart}` : dRaw.slice(0, 10);
};

const collectSeats = (node: unknown, out: Set<string>) => {
  if (!node) return;
  if (Array.isArray(node)) return node.forEach((x) => collectSeats(x, out));
  if (typeof node === 'number' && node > 0) out.add(String(Math.round(node)));
  else if (typeof node === 'string') {
    (node.match(/\d+/g) || []).forEach((m) => Number(m) > 0 && out.add(String(Number(m))));
  } else if (typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    SEAT_KEYS.forEach((k) => rec[k] !== undefined && rec[k] !== null && collectSeats(rec[k], out));
  }
};

export default function ScheduleTable() {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [transports, setTransports] = useState<TransportOption[]>([]);
  const [durationMap, setDurationMap] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [isCustomRoute, setIsCustomRoute] = useState(false);
  const [customOrigin, setCustomOrigin] = useState('');
  const [customDestination, setCustomDestination] = useState('');
  const [hargaError, setHargaError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: number | null; rute: string }>({ isOpen: false, id: null, rute: '' });
  const [successModal, setSuccessModal] = useState<{ isOpen: boolean; title: string; message: string }>({ isOpen: false, title: '', message: '' });
  const [formData, setFormData] = useState<FormData>({
    routeId: '',
    tanggal: '',
    jam: '08:00',
    estimasiMenit: '120',
    transportId: '',
    hargaTiket: '150000',
    kuota: '',
    status: 'scheduled',
  });

  const apiRequest = async <T,>(endpoint: string, options: RequestInit = {}) => {
    const res = await fetch(`${API_URL}/${endpoint.replace(/^\/+/, '')}`, {
      ...options,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...options.headers },
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok || json.success === false) throw new Error(json.message || `Request gagal. HTTP ${res.status}`);
    return json as { data?: T; id?: number; success?: boolean; message?: string };
  };

  const fetchBookedSeats = useCallback(async (sData: any[], tData: TransportOption[]) => {
    const bookedMap = new Map<number, number>();
    let bookingsList: any[] | null = null;
    try {
      const bRes = await apiRequest<any>('/bookings');
      bookingsList = Array.isArray(bRes.data) ? bRes.data : Array.isArray(bRes.data?.bookings) ? bRes.data.bookings : null;
    } catch (_) {
      bookingsList = null;
    }

    for (const item of sData) {
      const scheduleId = Number(item.id);
      const transport = tData.find((t) => t.id === Number(item.transport_id));
      const unitName = String(item.vehicle_name || transport?.vehicle_name || '').trim().toLowerCase();
      const transportId = Number(item.transport_id);
      const scheduleDtKey = toMinuteKey(item.departure_datetime);
      const seatsSet = new Set<string>();

      if (bookingsList) {
        for (const bk of bookingsList) {
          const st = String(bk?.booking_status || bk?.payment_status || bk?.status || '').toLowerCase();
          if (CANCELLED.includes(st)) continue;
          const bkScheduleId = Number(bk?.schedule_id || bk?.schedule?.id || 0);
          const bkTransportId = Number(bk?.transport_id || bk?.vehicle_id || bk?.schedule?.transport_id || 0);
          const bkUnitName = String(bk?.vehicle_name || bk?.armada || bk?.schedule?.vehicle_name || '').trim().toLowerCase();
          const bkDtKey = toMinuteKey(bk?.departure_datetime || bk?.schedule?.departure_datetime || bk?.tanggal_berangkat);
          const sameSchedule = bkScheduleId > 0 && bkScheduleId === scheduleId;
          const sameUnit = (transportId > 0 && bkTransportId > 0 && transportId === bkTransportId) || Boolean(unitName && bkUnitName && unitName === bkUnitName);

          if (sameSchedule || (sameUnit && Boolean(scheduleDtKey && bkDtKey && scheduleDtKey === bkDtKey))) {
            collectSeats(bk, seatsSet);
            if (seatsSet.size === 0) {
              const pax = Number(bk?.passenger_count || bk?.jumlah_penumpang || bk?.quantity || 0);
              for (let i = 1; i <= pax; i++) seatsSet.add(`pax-${seatsSet.size + i}`);
            }
          }
        }
      }

      if (seatsSet.size === 0 && scheduleId > 0) {
        try {
          const seatRes = await fetch(`${API_URL}/schedules/${scheduleId}/seats`, { headers: { Accept: 'application/json' } });
          if (seatRes.ok) collectSeats((await seatRes.json())?.data ?? {}, seatsSet);
        } catch (_) {}
      }

      const backendBooked = Number(item.booked_seats_count ?? item.booked_count ?? item.occupied_seats_count ?? item.kuota_terisi ?? 0);
      bookedMap.set(scheduleId, seatsSet.size > 0 ? seatsSet.size : Math.max(0, backendBooked));
    }
    return bookedMap;
  }, []);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [rRes, tRes, sRes] = await Promise.all([
        apiRequest<RouteOption[]>('/routes'),
        apiRequest<TransportOption[]>('/transports'),
        apiRequest<any[]>('/schedules'),
      ]);
      const rData = Array.isArray(rRes.data) ? rRes.data : [];
      const tData = Array.isArray(tRes.data) ? tRes.data : [];
      setRoutes(rData);
      setTransports(tData);
      setOptionsLoaded(true);

      const sData = Array.isArray(sRes.data) ? sRes.data : [];
      const bookedMap = await fetchBookedSeats(sData, tData);

      setSchedules(
        sData.map((item: any) => {
          const scheduleId = Number(item.id);
          const dt = formatDateTime(item.departure_datetime);
          const route = rData.find((r) => r.id === Number(item.route_id));
          const transport = tData.find((t) => t.id === Number(item.transport_id));
          const unitName = item.vehicle_name || transport?.vehicle_name || `Kendaraan #${item.transport_id}`;
          const kuotaTotal = resolveCapacity(unitName, transport?.capacity, Number(item.quota));
          const rawDur = Number(item.duration_minutes ?? item.estimated_duration ?? item.estimasi_menit ?? 0);
          const diffDur = getDiffMinutes(item.departure_datetime, item.arrival_datetime);
          const estimasiMenit = rawDur > 0 || diffDur > 0 ? (rawDur > 0 ? rawDur : diffDur) : Number(durationMap[scheduleId] || route?.estimated_duration || route?.duration_minutes || 120);

          return {
            id: scheduleId,
            scheduleCode: item.schedule_code,
            routeId: Number(item.route_id),
            transportId: Number(item.transport_id),
            rute: item.origin_city && item.destination_city ? `${item.origin_city} - ${item.destination_city}` : route ? `${route.origin_city} - ${route.destination_city}` : `Rute #${item.route_id}`,
            tanggalWaktu: dt.tanggal,
            jam: `${dt.jam} WIB`,
            estimasiMenit: estimasiMenit > 0 ? estimasiMenit : 120,
            unitKendaraan: unitName,
            hargaTiket: Number(item.price),
            kuotaTerisi: Math.min(kuotaTotal, bookedMap.get(scheduleId) ?? 0),
            kuotaTotal,
            status: item.status,
          };
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dari server.');
    } finally {
      setLoading(false);
    }
  }, [durationMap, fetchBookedSeats]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const totalPages = Math.ceil(schedules.length / ITEMS_PER_PAGE) || 1;
  const currentSchedules = schedules.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const resetModalState = (item?: ScheduleItem) => {
    const firstT = transports[0];
    const firstR = routes[0];
    const defDur = Number(firstR?.estimated_duration ?? firstR?.duration_minutes ?? 120) || 120;
    setIsAdding(false);
    setEditingItem(item ?? null);
    setIsCustomRoute(false);
    setCustomOrigin('');
    setCustomDestination('');
    setHargaError('');
    setFormData(
      item
        ? {
            routeId: String(item.routeId),
            tanggal: item.tanggalWaktu || new Date().toLocaleDateString('en-CA'),
            jam: item.jam.replace(' WIB', '').trim() || '08:00',
            estimasiMenit: String(item.estimasiMenit > 0 ? item.estimasiMenit : 120),
            transportId: String(item.transportId),
            hargaTiket: String(item.hargaTiket || 0),
            kuota: String(item.kuotaTotal || 11),
            status: item.status,
          }
        : {
            routeId: firstR ? String(firstR.id) : '',
            tanggal: new Date().toLocaleDateString('en-CA'),
            jam: '08:00',
            estimasiMenit: String(defDur),
            transportId: firstT ? String(firstT.id) : '',
            hargaTiket: '150000',
            kuota: firstT ? String(resolveCapacity(firstT.vehicle_name, firstT.capacity)) : '11',
            status: 'scheduled',
          }
    );
  };

  const handleHargaChange = (val: string) => {
    setFormData((p) => ({ ...p, hargaTiket: val.replace(/\D/g, '') }));
    setHargaError(/[^0-9]/g.test(val) ? 'Harga tiket hanya boleh diisi angka (tidak boleh huruf/simbol)!' : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!isCustomRoute && !formData.routeId) || !formData.transportId || !formData.tanggal || !formData.jam) {
      return setError('Mohon lengkapi seluruh field wajib.');
    }
    if (!formData.hargaTiket || Number(formData.hargaTiket) <= 0) {
      return setHargaError('Harga tiket wajib diisi dengan angka yang valid.');
    }
    if (!formData.estimasiMenit || Number(formData.estimasiMenit) <= 0) {
      return setError('Estimasi perjalanan wajib diisi lebih dari 0 menit.');
    }

    setSaving(true);
    setError('');
    try {
      let finalRouteId = Number(formData.routeId);
      const parsedDuration = Number(formData.estimasiMenit);

      if (isCustomRoute) {
        const originClean = customOrigin.trim();
        const destClean = customDestination.trim();
        if (!originClean || !destClean) {
          setError('Kota asal dan kota tujuan wajib diisi.');
          return setSaving(false);
        }
        const existingRoute = routes.find(
          (r) => r.origin_city.toLowerCase() === originClean.toLowerCase() && r.destination_city.toLowerCase() === destClean.toLowerCase()
        );
        if (existingRoute) finalRouteId = existingRoute.id;
        else {
          const routeRes = await apiRequest<any>('/routes', {
            method: 'POST',
            body: JSON.stringify({
              route_code: `RT-${Date.now().toString().slice(-5)}`,
              origin_city: originClean,
              destination_city: destClean,
              estimated_duration: parsedDuration,
              duration_minutes: parsedDuration,
            }),
          });
          finalRouteId = Number(routeRes.data?.id || routeRes.id);
        }
      }

      const selectedTransport = transports.find((x) => x.id === Number(formData.transportId));
      const resolvedQuota = Number(formData.kuota) > 0 ? Number(formData.kuota) : resolveCapacity(selectedTransport?.vehicle_name || '', selectedTransport?.capacity);
      const normalizedJam = formData.jam.length === 5 ? `${formData.jam}:00` : formData.jam;
      const computedArrival = calcArrivalSql(formData.tanggal, formData.jam, parsedDuration);

      const payload = {
        schedule_code: editingItem?.scheduleCode || `SCH-${Date.now().toString().slice(-4)}`,
        route_id: finalRouteId,
        transport_id: Number(formData.transportId),
        departure_datetime: `${formData.tanggal} ${normalizedJam}`,
        ...(computedArrival ? { arrival_datetime: computedArrival } : {}),
        duration_minutes: parsedDuration,
        estimated_duration: parsedDuration,
        price: Number(formData.hargaTiket),
        quota: resolvedQuota,
        status: formData.status,
      };

      const isEditMode = Boolean(editingItem);
      if (editingItem) {
        await apiRequest(`/schedules/${editingItem.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        setDurationMap((prev) => ({ ...prev, [editingItem.id]: parsedDuration }));
      } else {
        const createdRes = await apiRequest<any>('/schedules', { method: 'POST', body: JSON.stringify(payload) });
        const createdId = Number(createdRes?.data?.id || createdRes?.id || 0);
        if (createdId > 0) setDurationMap((prev) => ({ ...prev, [createdId]: parsedDuration }));
      }

      resetModalState();
      await fetchData();
      setSuccessModal({
        isOpen: true,
        title: isEditMode ? 'Jadwal Diperbarui!' : 'Jadwal Ditambahkan!',
        message: isEditMode ? 'Perubahan data jadwal perjalanan telah berhasil disimpan.' : 'Data jadwal perjalanan baru telah berhasil ditambahkan ke sistem.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteModal.id === null) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/schedules/${deleteModal.id}`, { method: 'DELETE' });
      setDeleteModal({ isOpen: false, id: null, rute: '' });
      await fetchData();
      setSuccessModal({ isOpen: true, title: 'Jadwal Dihapus!', message: 'Data jadwal perjalanan telah berhasil dihapus secara permanen.' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus jadwal.');
    } finally {
      setSaving(false);
    }
  };

  const renderFormModal = (title: string) => {
    const arrivalPreview = calcArrivalLabel(formData.jam, Number(formData.estimasiMenit));
    const inputClass = 'w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]';

    return (
      <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
        <div className="bg-white p-6 rounded-3xl w-full max-w-lg space-y-3.5 shadow-xl border border-gray-100 text-xs">
          <h3 className="text-base font-bold text-gray-800">{title}</h3>
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div>
              <label className="block text-gray-600 font-semibold mb-1">Rute Perjalanan</label>
              <select
                value={isCustomRoute ? 'NEW_ROUTE' : formData.routeId}
                onChange={(e) => {
                  if (e.target.value === 'NEW_ROUTE') return setIsCustomRoute(true);
                  setIsCustomRoute(false);
                  const foundRoute = routes.find((r) => r.id === Number(e.target.value));
                  const routeDur = Number(foundRoute?.estimated_duration ?? foundRoute?.duration_minutes ?? 0);
                  setFormData((p) => ({ ...p, routeId: e.target.value, ...(routeDur > 0 && !editingItem ? { estimasiMenit: String(routeDur) } : {}) }));
                }}
                required={!isCustomRoute}
                className={inputClass}
              >
                <option value="">Pilih Rute</option>
                {routes.map((r) => <option key={r.id} value={r.id}>{r.origin_city} - {r.destination_city}</option>)}
                <option value="NEW_ROUTE" className="font-semibold text-[#0A64BC]">+ Tambah Rute Baru...</option>
              </select>
              {isCustomRoute && (
                <div className="grid grid-cols-2 gap-2 mt-2 p-2.5 bg-blue-50/50 border border-blue-100 rounded-2xl">
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 mb-1">Kota Asal</label>
                    <input type="text" value={customOrigin} onChange={(e) => setCustomOrigin(e.target.value)} placeholder="Misal: Malang" required className="w-full px-3 py-1.5 bg-white border border-[#0A64BC] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 mb-1">Kota Tujuan</label>
                    <input type="text" value={customDestination} onChange={(e) => setCustomDestination(e.target.value)} placeholder="Misal: Yogyakarta" required className="w-full px-3 py-1.5 bg-white border border-[#0A64BC] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]" />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-600 font-semibold mb-1">Tanggal</label>
                <input type="date" value={formData.tanggal} onChange={(e) => setFormData((p) => ({ ...p, tanggal: e.target.value }))} required className={inputClass} />
              </div>
              <div>
                <label className="block text-gray-600 font-semibold mb-1">Jam</label>
                <input type="time" value={formData.jam} onChange={(e) => setFormData((p) => ({ ...p, jam: e.target.value }))} required className={inputClass} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-600 font-semibold mb-1">Estimasi Perjalanan (Menit)</label>
                <input type="number" min="1" value={formData.estimasiMenit} onChange={(e) => setFormData((p) => ({ ...p, estimasiMenit: e.target.value.replace(/\D/g, '') }))} placeholder="Contoh: 120" required className={inputClass} />
                <p className="text-gray-400 text-[10px] mt-1">
                  {Number(formData.estimasiMenit) > 0 ? `${formatDuration(Number(formData.estimasiMenit))}${arrivalPreview ? ` • Tiba ~${arrivalPreview}` : ''}` : 'Masukkan durasi tempuh'}
                </p>
              </div>
              <div>
                <label className="block text-gray-600 font-semibold mb-1">Unit Kendaraan</label>
                <select
                  value={formData.transportId}
                  onChange={(e) => {
                    const t = transports.find((x) => x.id === Number(e.target.value));
                    setFormData((p) => ({ ...p, transportId: e.target.value, kuota: t ? String(resolveCapacity(t.vehicle_name, t.capacity)) : p.kuota }));
                  }}
                  required
                  className={inputClass}
                >
                  <option value="">Pilih Kendaraan</option>
                  {transports.map((t) => {
                    const cap = resolveCapacity(t.vehicle_name, t.capacity);
                    const tag = t.plate_number || t.transport_code;
                    return <option key={t.id} value={t.id}>{t.vehicle_name} {tag ? `(${tag})` : ''} — Kapasitas: {cap} Kursi</option>;
                  })}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-600 font-semibold mb-1">Harga Tiket</label>
                <input type="text" inputMode="numeric" value={formData.hargaTiket} onChange={(e) => handleHargaChange(e.target.value)} placeholder="Contoh: 150000" required className={`w-full px-3.5 py-2 bg-white border rounded-xl focus:outline-none focus:ring-1 ${hargaError ? 'border-red-500 focus:ring-red-500' : 'border-gray-200 focus:ring-[#0A64BC]'}`} />
                {hargaError ? <p className="text-red-500 text-[10px] mt-1 font-medium leading-tight">{hargaError}</p> : <p className="text-gray-400 text-[10px] mt-1">{formData.hargaTiket ? formatRupiah(Number(formData.hargaTiket)) : 'Rp 0'}</p>}
              </div>
              <div>
                <label className="block text-gray-600 font-semibold mb-1">Kuota Kursi</label>
                <input type="number" min="1" value={formData.kuota} onChange={(e) => setFormData((p) => ({ ...p, kuota: e.target.value }))} required className={inputClass} />
              </div>
            </div>

            <div>
              <label className="block text-gray-600 font-semibold mb-1">Status Jadwal</label>
              <select value={formData.status} onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value as ScheduleStatus }))} className={inputClass}>
                {(Object.keys(STATUS_META) as ScheduleStatus[]).map((st) => <option key={st} value={st}>{STATUS_META[st].label}</option>)}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={saving} onClick={() => resetModalState()} className="px-5 py-2 border border-gray-200 text-gray-600 rounded-full font-semibold hover:bg-gray-50 cursor-pointer">Batal</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-full font-semibold shadow-xs cursor-pointer">{saving ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Schedules & Routes</h1>
          <p className="text-xs text-gray-500 mt-1">Kelola jam keberangkatan, rute, ketersediaan kursi, dan armada travel.</p>
        </div>
        <button onClick={() => { resetModalState(); setIsAdding(true); }} disabled={!optionsLoaded} className="px-4 py-2.5 bg-[#0A64BC] hover:bg-[#08529B] text-white font-semibold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50">
          + Tambah Jadwal
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-800 font-bold ml-4 cursor-pointer">✕</button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-[11px] font-bold text-gray-800 uppercase tracking-wider bg-gray-50/40">
                <th className="py-3.5 px-4">ID Jadwal</th>
                <th className="py-3.5 px-4">Rute Perjalanan</th>
                <th className="py-3.5 px-4">Tanggal & Waktu</th>
                <th className="py-3.5 px-4">Estimasi</th>
                <th className="py-3.5 px-4">Unit Kendaraan</th>
                <th className="py-3.5 px-4">Harga Tiket</th>
                <th className="py-3.5 px-4">Kuota Kursi</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
              {loading ? (
                <tr><td colSpan={9} className="py-8 text-center text-gray-400">Memuat data jadwal...</td></tr>
              ) : currentSchedules.length === 0 ? (
                <tr><td colSpan={9} className="py-8 text-center text-gray-400">Belum ada data jadwal tersedia.</td></tr>
              ) : (
                currentSchedules.map((item) => {
                  const arrivalLabel = calcArrivalLabel(item.jam, item.estimasiMenit);
                  const statusMeta = STATUS_META[item.status] || { label: item.status, badge: 'bg-gray-100 text-gray-700 border-gray-200' };
                  return (
                    <tr key={item.id} className="hover:bg-blue-50/30 transition">
                      <td className="py-3.5 px-4 font-semibold text-gray-800 whitespace-nowrap">{item.scheduleCode}</td>
                      <td className="py-3.5 px-4 font-medium text-gray-700">{item.rute}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-gray-800">{item.tanggalWaktu}</div>
                        <div className="text-[11px] text-gray-400">Jam: {item.jam}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-gray-800">{formatDuration(item.estimasiMenit)}</div>
                        {arrivalLabel && <div className="text-[11px] text-gray-400">Tiba ~{arrivalLabel}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-gray-700 whitespace-nowrap">{item.unitKendaraan}</td>
                      <td className="py-3.5 px-4 font-semibold text-gray-800 whitespace-nowrap">{formatRupiah(item.hargaTiket)}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-semibold text-[#0A64BC]">{item.kuotaTerisi}</span>
                        <span className="text-gray-400"> / {item.kuotaTotal}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusMeta.badge}`}>{statusMeta.label}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button type="button" onClick={() => resetModalState(item)} className="p-1.5 text-gray-500 hover:text-[#0A64BC] hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Edit Jadwal"><Pencil className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setDeleteModal({ isOpen: true, id: item.id, rute: item.rute })} className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer" title="Hapus Jadwal"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-gray-100 text-xs text-gray-500 bg-gray-50/30">
          <div>
            Menampilkan <span className="font-semibold text-gray-700">{schedules.length === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1}</span> sampai <span className="font-semibold text-gray-700">{Math.min(currentPage * ITEMS_PER_PAGE, schedules.length)}</span> dari <span className="font-semibold text-gray-700">{schedules.length}</span> jadwal
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" />Sebelumnya</button>
            <span className="px-2 font-semibold text-gray-700">{currentPage} / {totalPages}</span>
            <button type="button" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 cursor-pointer">Selanjutnya<ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>

      {isAdding && renderFormModal('Tambah Jadwal Perjalanan')}
      {editingItem && renderFormModal('Edit Jadwal Perjalanan')}

      {deleteModal.isOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-3xl w-full max-w-sm space-y-4 shadow-xl border border-gray-100 text-xs">
            <div className="flex items-center gap-3 text-red-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-gray-800">Konfirmasi Hapus</h3>
            </div>
            <p className="text-gray-600 leading-relaxed">Apakah kamu yakin ingin menghapus jadwal rute <span className="font-semibold text-gray-800">{deleteModal.rute}</span>?</p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={saving} onClick={() => setDeleteModal({ isOpen: false, id: null, rute: '' })} className="px-4 py-2 border border-gray-200 text-gray-600 rounded-full font-semibold hover:bg-gray-50 cursor-pointer">Batal</button>
              <button type="button" disabled={saving} onClick={confirmDelete} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-full font-semibold cursor-pointer">{saving ? 'Menghapus...' : 'Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {successModal.isOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-3xl w-full max-w-sm space-y-4 shadow-xl border border-gray-100 text-xs text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-gray-800">{successModal.title}</h3>
              <p className="text-gray-600">{successModal.message}</p>
            </div>
            <button type="button" onClick={() => setSuccessModal({ isOpen: false, title: '', message: '' })} className="w-full py-2 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-full font-semibold cursor-pointer">Oke</button>
          </div>
        </div>
      )}
    </div>
  );
}