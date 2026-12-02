'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, AlertTriangle, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';

const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:5001/api';
const API_URL = (() => {
  const cleaned = RAW_API_URL.replace(/\/+$/, '');
  return /\/api$/i.test(cleaned) ? cleaned : `${cleaned}/api`;
})();

type ScheduleStatus = 'scheduled' | 'boarding' | 'departed' | 'completed' | 'cancelled';

interface RouteOption {
  id: number;
  route_code: string;
  origin_city: string;
  destination_city: string;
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
  transportId: string;
  hargaTiket: string;
  kuota: string;
  status: ScheduleStatus;
}

const formatRupiah = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val);

const formatDateTime = (val: string) => {
  const [datePart = '', timePart = ''] = val.replace('T', ' ').split(' ');
  return { tanggal: datePart.slice(0, 10), jam: timePart.slice(0, 5) };
};

const resolveUnitCapacity = (vehicleName: string, rawCapacity?: number, fallbackQuota?: number): number => {
  const cap = Number(rawCapacity || 0);
  if (cap > 0) return cap;
  if (/hiace/i.test(vehicleName || '')) return 11;
  const q = Number(fallbackQuota || 0);
  return q > 0 ? q : 11;
};

const normalizeDateTimeMinuteKey = (rawVal: unknown): string => {
  const str = String(rawVal || '').trim();
  if (!str) return '';
  const cleaned = str.replace('T', ' ').replace('Z', '');
  const parts = cleaned.split(/\s+/);
  const datePart = (parts[0] || '').slice(0, 10);
  const timeRaw = parts[1] || '';
  const hm = timeRaw.split(':');
  const timePart = hm.length >= 2 ? `${hm[0].padStart(2, '0')}:${hm[1].slice(0, 2)}` : '';
  return datePart && timePart ? `${datePart} ${timePart}` : datePart;
};

const extractSeatNumbersFromBookingNode = (node: unknown, out: Set<string>) => {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      extractSeatNumbersFromBookingNode(item, out);
    }
    return;
  }
  if (typeof node === 'number') {
    if (node > 0) out.add(String(Math.round(node)));
    return;
  }
  if (typeof node === 'string') {
    const matches = node.match(/\d+/g);
    if (matches) {
      for (const m of matches) {
        const num = Number(m);
        if (num > 0) out.add(String(num));
      }
    }
    return;
  }
  if (typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    for (const k of ['booked_seats', 'occupied_seats', 'seats', 'seat_numbers', 'selected_seats', 'kursi']) {
      if (k in rec && rec[k] !== undefined && rec[k] !== null) {
        extractSeatNumbersFromBookingNode(rec[k], out);
      }
    }
    for (const k of ['seat_number', 'seat', 'nomor_kursi', 'no_kursi']) {
      if (k in rec && rec[k] !== undefined && rec[k] !== null) {
        extractSeatNumbersFromBookingNode(rec[k], out);
      }
    }
  }
};

const getStatusLabel = (st: ScheduleStatus) =>
  ({
    scheduled: 'Dijadwalkan',
    boarding: 'Boarding',
    departed: 'Berangkat',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
  }[st] || st);

const getStatusBadge = (st: ScheduleStatus) =>
  ({
    scheduled: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    boarding: 'bg-amber-100 text-amber-700 border-amber-200',
    departed: 'bg-blue-100 text-blue-700 border-blue-200',
    completed: 'bg-gray-100 text-gray-700 border-gray-200',
    cancelled: 'bg-red-100 text-red-700 border-red-200',
  }[st] || 'bg-gray-100 text-gray-700 border-gray-200');

export default function ScheduleTable() {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [transports, setTransports] = useState<TransportOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [optionsLoaded, setOptionsLoaded] = useState(false);

  // State Rute Kustom
  const [isCustomRoute, setIsCustomRoute] = useState(false);
  const [customOrigin, setCustomOrigin] = useState('');
  const [customDestination, setCustomDestination] = useState('');

  // State Validasi Error Harga Tiket
  const [hargaError, setHargaError] = useState('');

  // Pagination State (10 data per halaman)
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Modal Konfirmasi Hapus
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: number | null; rute: string }>({
    isOpen: false,
    id: null,
    rute: '',
  });

  // Modal Notifikasi Berhasil Modern UI (Pengganti alert localhost)
  const [successModal, setSuccessModal] = useState<{ isOpen: boolean; title: string; message: string }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const [formData, setFormData] = useState<FormData>({
    routeId: '',
    tanggal: '',
    jam: '08:00',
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
    return json;
  };

  const fetchBookedSeatsBySchedule = useCallback(async (sData: any[], tData: TransportOption[]) => {
    const bookedMap = new Map<number, number>();
    let bookingsList: any[] | null = null;

    try {
      const bRes = await apiRequest<any[]>('/bookings');
      if (Array.isArray(bRes.data)) {
        bookingsList = bRes.data;
      } else if (Array.isArray(bRes.data?.bookings)) {
        bookingsList = bRes.data.bookings;
      }
    } catch (_) {
      bookingsList = null;
    }

    for (const item of sData) {
      const scheduleId = Number(item.id);
      const transport = tData.find((t) => t.id === Number(item.transport_id));
      const unitName = String(item.vehicle_name || transport?.vehicle_name || '').trim().toLowerCase();
      const transportId = Number(item.transport_id);
      const scheduleDtKey = normalizeDateTimeMinuteKey(item.departure_datetime);

      const seatsSet = new Set<string>();

      if (bookingsList) {
        for (const bk of bookingsList) {
          const st = String(bk?.booking_status || bk?.payment_status || bk?.status || '').toLowerCase();
          if (['cancelled', 'canceled', 'rejected', 'ditolak', 'dibatalkan', 'refunded'].includes(st)) {
            continue;
          }

          const bkScheduleId = Number(bk?.schedule_id || bk?.schedule?.id || 0);
          const bkTransportId = Number(bk?.transport_id || bk?.vehicle_id || bk?.schedule?.transport_id || 0);
          const bkUnitName = String(bk?.vehicle_name || bk?.armada || bk?.schedule?.vehicle_name || '')
            .trim()
            .toLowerCase();
          const bkDtKey = normalizeDateTimeMinuteKey(
            bk?.departure_datetime || bk?.schedule?.departure_datetime || bk?.tanggal_berangkat
          );

          const sameSchedule = bkScheduleId > 0 && bkScheduleId === scheduleId;
          const sameUnit =
            (transportId > 0 && bkTransportId > 0 && transportId === bkTransportId) ||
            (unitName && bkUnitName && unitName === bkUnitName);
          const sameDateTime = Boolean(scheduleDtKey && bkDtKey && scheduleDtKey === bkDtKey);

          if (sameSchedule || (sameUnit && sameDateTime)) {
            extractSeatNumbersFromBookingNode(bk, seatsSet);
            if (seatsSet.size === 0) {
              const pax = Number(bk?.passenger_count || bk?.jumlah_penumpang || bk?.quantity || 0);
              if (pax > 0) {
                for (let i = 1; i <= pax; i++) seatsSet.add(`pax-${seatsSet.size + i}`);
              }
            }
          }
        }
      }

      if (seatsSet.size === 0 && scheduleId > 0) {
        try {
          const seatRes = await fetch(`${API_URL}/schedules/${scheduleId}/seats`, {
            headers: { Accept: 'application/json' },
          });
          if (seatRes.ok) {
            const seatJson = await seatRes.json();
            const payload = seatJson?.data ?? seatJson;
            extractSeatNumbersFromBookingNode(payload, seatsSet);
          }
        } catch (_) {}
      }

      const backendBooked = Number(
        item.booked_seats_count ?? item.booked_count ?? item.occupied_seats_count ?? item.kuota_terisi ?? 0
      );
      const finalTerisi = seatsSet.size > 0 ? seatsSet.size : backendBooked > 0 ? backendBooked : 0;
      bookedMap.set(scheduleId, finalTerisi);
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
      const bookedMap = await fetchBookedSeatsBySchedule(sData, tData);

      setSchedules(
        sData.map((item: any) => {
          const dt = formatDateTime(item.departure_datetime);
          const route = rData.find((r: RouteOption) => r.id === Number(item.route_id));
          const transport = tData.find((t: TransportOption) => t.id === Number(item.transport_id));
          const unitName = item.vehicle_name || transport?.vehicle_name || `Kendaraan #${item.transport_id}`;
          const kuotaTotal = resolveUnitCapacity(unitName, transport?.capacity, Number(item.quota));
          const kuotaTerisi = Math.min(kuotaTotal, bookedMap.get(Number(item.id)) ?? 0);

          return {
            id: Number(item.id),
            scheduleCode: item.schedule_code,
            routeId: Number(item.route_id),
            transportId: Number(item.transport_id),
            rute:
              item.origin_city && item.destination_city
                ? `${item.origin_city} - ${item.destination_city}`
                : route
                ? `${route.origin_city} - ${route.destination_city}`
                : `Rute #${item.route_id}`,
            tanggalWaktu: dt.tanggal,
            jam: `${dt.jam} WIB`,
            unitKendaraan: unitName,
            hargaTiket: Number(item.price),
            kuotaTerisi,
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
  }, [fetchBookedSeatsBySchedule]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Logika Pagination Data
  const totalPages = Math.ceil(schedules.length / itemsPerPage) || 1;
  const currentSchedules = schedules.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const resetForm = () => {
    const firstTransport = transports[0];
    setFormData({
      routeId: routes[0] ? String(routes[0].id) : '',
      tanggal: new Date().toLocaleDateString('en-CA'),
      jam: '08:00',
      transportId: firstTransport ? String(firstTransport.id) : '',
      hargaTiket: '150000',
      kuota: firstTransport ? String(resolveUnitCapacity(firstTransport.vehicle_name, firstTransport.capacity)) : '11',
      status: 'scheduled',
    });
    setIsCustomRoute(false);
    setCustomOrigin('');
    setCustomDestination('');
    setHargaError('');
  };

  // Handler Input Harga Tiket (Hanya Angka + Error Message jika ketik abjad)
  const handleHargaChange = (val: string) => {
    const hasNonDigit = /[^0-9]/g.test(val);
    const cleanNumber = val.replace(/\D/g, '');
    setFormData((p) => ({ ...p, hargaTiket: cleanNumber }));

    if (hasNonDigit) {
      setHargaError('Harga tiket hanya boleh diisi angka (tidak boleh huruf/simbol)!');
    } else {
      setHargaError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!isCustomRoute && !formData.routeId) || !formData.transportId || !formData.tanggal || !formData.jam) {
      setError('Mohon lengkapi seluruh field wajib.');
      return;
    }
    if (!formData.hargaTiket || Number(formData.hargaTiket) <= 0) {
      setHargaError('Harga tiket wajib diisi dengan angka yang valid.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      let finalRouteId = Number(formData.routeId);

      // Simpan rute baru terlebih dahulu jika memilih "+ Tambah Rute Baru..."
      if (isCustomRoute) {
        const originClean = customOrigin.trim();
        const destClean = customDestination.trim();
        if (!originClean || !destClean) {
          setError('Kota asal dan kota tujuan wajib diisi.');
          setSaving(false);
          return;
        }

        const existingRoute = routes.find(
          (r) =>
            r.origin_city.toLowerCase() === originClean.toLowerCase() &&
            r.destination_city.toLowerCase() === destClean.toLowerCase()
        );

        if (existingRoute) {
          finalRouteId = existingRoute.id;
        } else {
          const routeRes = await apiRequest('/routes', {
            method: 'POST',
            body: JSON.stringify({
              route_code: `RT-${Date.now().toString().slice(-5)}`,
              origin_city: originClean,
              destination_city: destClean,
            }),
          });
          finalRouteId = Number(routeRes.data?.id || routeRes.id);
        }
      }

      const selectedTransport = transports.find((x) => x.id === Number(formData.transportId));
      const resolvedQuota =
        Number(formData.kuota) > 0
          ? Number(formData.kuota)
          : resolveUnitCapacity(selectedTransport?.vehicle_name || '', selectedTransport?.capacity);

      const payload = {
        schedule_code: editingItem?.scheduleCode || `SCH-${Date.now().toString().slice(-4)}`,
        route_id: finalRouteId,
        transport_id: Number(formData.transportId),
        departure_datetime: `${formData.tanggal} ${formData.jam}:00`,
        price: Number(formData.hargaTiket),
        quota: resolvedQuota,
        status: formData.status,
      };

      const isEditMode = Boolean(editingItem);

      if (editingItem) {
        await apiRequest(`/schedules/${editingItem.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiRequest('/schedules', { method: 'POST', body: JSON.stringify(payload) });
      }

      setIsAdding(false);
      setEditingItem(null);
      resetForm();
      await fetchData();

      setSuccessModal({
        isOpen: true,
        title: isEditMode ? 'Jadwal Diperbarui!' : 'Jadwal Ditambahkan!',
        message: isEditMode
          ? 'Perubahan data jadwal perjalanan telah berhasil disimpan.'
          : 'Data jadwal perjalanan baru telah berhasil ditambahkan ke sistem.',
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

      setSuccessModal({
        isOpen: true,
        title: 'Jadwal Dihapus!',
        message: 'Data jadwal perjalanan telah berhasil dihapus secara permanen.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus jadwal.');
    } finally {
      setSaving(false);
    }
  };

  // Modal Form Melengkung (rounded-3xl) Tanpa Scrollbar
  const renderFormModal = (title: string) => (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white p-6 rounded-3xl w-full max-w-lg space-y-3.5 shadow-xl border border-gray-100 text-xs">
        <h3 className="text-base font-bold text-gray-800">{title}</h3>
        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* Rute Perjalanan */}
          <div>
            <label className="block text-gray-600 font-semibold mb-1">Rute Perjalanan</label>
            <select
              value={isCustomRoute ? 'NEW_ROUTE' : formData.routeId}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'NEW_ROUTE') {
                  setIsCustomRoute(true);
                } else {
                  setIsCustomRoute(false);
                  setFormData((p) => ({ ...p, routeId: val }));
                }
              }}
              required={!isCustomRoute}
              className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
            >
              <option value="">Pilih Rute</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.origin_city} - {r.destination_city}
                </option>
              ))}
              <option value="NEW_ROUTE" className="font-semibold text-[#0A64BC]">
                + Tambah Rute Baru...
              </option>
            </select>

            {isCustomRoute && (
              <div className="grid grid-cols-2 gap-2 mt-2 p-2.5 bg-blue-50/50 border border-blue-100 rounded-2xl">
                <div>
                  <label className="block text-[10px] font-semibold text-gray-600 mb-1">Kota Asal</label>
                  <input
                    type="text"
                    value={customOrigin}
                    onChange={(e) => setCustomOrigin(e.target.value)}
                    placeholder="Misal: Malang"
                    required
                    className="w-full px-3 py-1.5 bg-white border border-[#0A64BC] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-gray-600 mb-1">Kota Tujuan</label>
                  <input
                    type="text"
                    value={customDestination}
                    onChange={(e) => setCustomDestination(e.target.value)}
                    placeholder="Misal: Yogyakarta"
                    required
                    className="w-full px-3 py-1.5 bg-white border border-[#0A64BC] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Tanggal & Jam */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 font-semibold mb-1">Tanggal</label>
              <input
                type="date"
                value={formData.tanggal}
                onChange={(e) => setFormData((p) => ({ ...p, tanggal: e.target.value }))}
                required
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
              />
            </div>
            <div>
              <label className="block text-gray-600 font-semibold mb-1">Jam</label>
              <input
                type="time"
                value={formData.jam}
                onChange={(e) => setFormData((p) => ({ ...p, jam: e.target.value }))}
                required
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
              />
            </div>
          </div>

          {/* Unit Kendaraan */}
          <div>
            <label className="block text-gray-600 font-semibold mb-1">Unit Kendaraan</label>
            <select
              value={formData.transportId}
              onChange={(e) => {
                const t = transports.find((x) => x.id === Number(e.target.value));
                setFormData((p) => ({
                  ...p,
                  transportId: e.target.value,
                  kuota: t ? String(resolveUnitCapacity(t.vehicle_name, t.capacity)) : p.kuota,
                }));
              }}
              required
              className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
            >
              <option value="">Pilih Kendaraan</option>
              {transports.map((t) => {
                const cap = resolveUnitCapacity(t.vehicle_name, t.capacity);
                return (
                  <option key={t.id} value={t.id}>
                    {t.vehicle_name}{' '}
                    {t.plate_number ? `(${t.plate_number})` : t.transport_code ? `(${t.transport_code})` : ''} — Kapasitas:{' '}
                    {cap} Kursi
                  </option>
                );
              })}
            </select>
          </div>

          {/* Harga Tiket & Kuota Kursi Sejajar (2 Kolom agar ringkas & tanpa scroll) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 font-semibold mb-1">Harga Tiket</label>
              <input
                type="text"
                inputMode="numeric"
                value={formData.hargaTiket}
                onChange={(e) => handleHargaChange(e.target.value)}
                placeholder="Contoh: 150000"
                required
                className={`w-full px-3.5 py-2 bg-white border rounded-xl focus:outline-none focus:ring-1 ${
                  hargaError ? 'border-red-500 focus:ring-red-500' : 'border-gray-200 focus:ring-[#0A64BC]'
                }`}
              />
              {hargaError ? (
                <p className="text-red-500 text-[10px] mt-1 font-medium leading-tight">{hargaError}</p>
              ) : (
                <p className="text-gray-400 text-[10px] mt-1">
                  {formData.hargaTiket ? formatRupiah(Number(formData.hargaTiket)) : 'Rp 0'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-gray-600 font-semibold mb-1">Kuota Kursi</label>
              <input
                type="number"
                min="1"
                value={formData.kuota}
                onChange={(e) => setFormData((p) => ({ ...p, kuota: e.target.value }))}
                required
                className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
              />
            </div>
          </div>

          {/* Status Jadwal */}
          <div>
            <label className="block text-gray-600 font-semibold mb-1">Status Jadwal</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value as ScheduleStatus }))}
              className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]"
            >
              <option value="scheduled">Dijadwalkan</option>
              <option value="boarding">Boarding</option>
              <option value="departed">Berangkat</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
          </div>

          {/* Tombol Aksi */}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setIsAdding(false);
                setEditingItem(null);
                resetForm();
              }}
              className="px-5 py-2 border border-gray-200 text-gray-600 rounded-full font-semibold hover:bg-gray-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-full font-semibold shadow-xs cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Jadwal & Rute Travel</h1>
          <p className="text-xs text-gray-500 mt-1">Kelola jam keberangkatan, rute, ketersediaan kursi, dan armada travel.</p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setIsAdding(true);
          }}
          disabled={!optionsLoaded}
          className="px-4 py-2.5 bg-[#0A64BC] hover:bg-[#08529B] text-white font-semibold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
        >
          + Tambah Jadwal
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError('')} className="font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="w-full">
          <table className="w-full text-left text-xs">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className="py-3.5 px-2.5 lg:px-3 text-gray-900 font-bold uppercase">ID JADWAL</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-gray-900 font-bold uppercase">RUTE PERJALANAN</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-gray-900 font-bold uppercase">TANGGAL & WAKTU</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-gray-900 font-bold uppercase">UNIT KENDARAAN</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-gray-900 font-bold uppercase">HARGA TIKET</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-center text-gray-900 font-bold uppercase">KUOTA KURSI</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-center text-gray-900 font-bold uppercase">STATUS</th>
                <th className="py-3.5 px-2.5 lg:px-3 text-center w-20 text-gray-900 font-bold uppercase">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400">
                    Memuat data jadwal...
                  </td>
                </tr>
              ) : currentSchedules.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400">
                    Belum ada data jadwal perjalanan.
                  </td>
                </tr>
              ) : (
                currentSchedules.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition">
                    <td className="py-3.5 px-2.5 lg:px-3 font-bold text-gray-800 whitespace-nowrap">{item.scheduleCode}</td>
                    <td className="py-3.5 px-2.5 lg:px-3 font-semibold text-[#0A64BC]">{item.rute}</td>
                    <td className="py-3.5 px-2.5 lg:px-3 text-gray-600 whitespace-nowrap">
                      <div className="font-medium text-gray-800">{item.tanggalWaktu}</div>
                      <div className="text-[10px] text-gray-400">Jam: {item.jam}</div>
                    </td>
                    <td className="py-3.5 px-2.5 lg:px-3 text-gray-800 font-medium">{item.unitKendaraan}</td>
                    <td className="py-3.5 px-2.5 lg:px-3 font-bold text-gray-800 whitespace-nowrap">{formatRupiah(item.hargaTiket)}</td>
                    <td className="py-3.5 px-2.5 lg:px-3 text-center font-semibold whitespace-nowrap">
                      <span className="text-gray-900 font-bold">{item.kuotaTerisi}</span>
                      <span className="text-gray-400 font-normal"> / {item.kuotaTotal}</span>
                    </td>
                    <td className="py-3.5 px-2.5 lg:px-3 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${getStatusBadge(item.status)}`}>
                        {getStatusLabel(item.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5 lg:px-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => {
                            setIsCustomRoute(false);
                            setHargaError('');
                            setEditingItem(item);
                            setFormData({
                              routeId: String(item.routeId),
                              tanggal: item.tanggalWaktu,
                              jam: item.jam.replace(' WIB', ''),
                              transportId: String(item.transportId),
                              hargaTiket: String(item.hargaTiket),
                              kuota: String(item.kuotaTotal),
                              status: item.status,
                            });
                          }}
                          className="p-1.5 text-gray-400 hover:text-[#0A64BC] hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteModal({ isOpen: true, id: item.id, rute: item.rute })}
                          className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        {!loading && schedules.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-gray-100 gap-3 text-xs text-gray-500">
            <div>
              Menampilkan <span className="font-semibold text-gray-800">{(currentPage - 1) * itemsPerPage + 1}</span> sampai{' '}
              <span className="font-semibold text-gray-800">{Math.min(currentPage * itemsPerPage, schedules.length)}</span> dari{' '}
              <span className="font-semibold text-gray-800">{schedules.length}</span> data jadwal
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Sebelumnya
              </button>
              <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">
                {currentPage} / {totalPages}
              </div>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer"
              >
                Selanjutnya <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {isAdding && renderFormModal('Tambah Jadwal Baru')}
      {editingItem && renderFormModal(`Edit Jadwal (${editingItem.scheduleCode})`)}

      {/* Modal Konfirmasi Hapus UI Modern */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 sm:p-8 rounded-3xl w-full max-w-sm text-center space-y-4 shadow-xl border border-gray-100">
            <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto text-red-500">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-gray-800">Hapus Jadwal Travel?</h3>
              <p className="text-xs text-gray-500">
                Apakah Anda yakin ingin menghapus jadwal <strong>"{deleteModal.id}"</strong> ({deleteModal.rute})? Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteModal({ isOpen: false, id: null, rute: '' })}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-full font-semibold text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmDelete}
                className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full font-semibold text-xs shadow-xs cursor-pointer"
              >
                {saving ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Notifikasi Berhasil Modern UI (Pengganti alert localhost) */}
      {successModal.isOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 sm:p-8 rounded-3xl w-full max-w-sm text-center space-y-4 shadow-xl border border-gray-100">
            <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center mx-auto text-emerald-600">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-gray-800">{successModal.title}</h3>
              <p className="text-xs text-gray-500">{successModal.message}</p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSuccessModal({ isOpen: false, title: '', message: '' })}
                className="w-full py-2.5 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-full font-semibold text-xs shadow-xs cursor-pointer transition"
              >
                Oke
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}