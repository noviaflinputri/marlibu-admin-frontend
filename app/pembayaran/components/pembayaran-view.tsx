'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  AlertCircle,
} from 'lucide-react';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001').replace(/\/$/, '');

interface PaymentItem {
  id: number;
  payment_code: string;
  booking_id: number;
  payment_method: string;
  amount: number | string;
  payment_date: string | null;
  proof_url: string | null;
  status: 'pending' | 'verified' | 'rejected' | 'expired' | 'refunded';
  booking_code?: string | null;
  booking_type?: 'regular' | 'private';
  booking_status?: string;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  booking_datetime?: string | null;
  departure_datetime?: string | null;
  arrival_datetime?: string | null;
  origin_city?: string | null;
  destination_city?: string | null;
  pickup_date?: string | null;
  pickup_time?: string | null;
  pickup_address?: string | null;
  city_name?: string | null;
  destinations?: string | null;
  vehicle_name?: string | null;
  vehicle_type?: string | null;
  plate_number?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  transaction_reference?: string | null;
  admin_note?: string | null;
  verified_at?: string | null;
  passenger_count?: number;
  total_amount?: number | string;
  route?: string | null;
  departure_time?: string | null;
}

type TabStatus = 'Semua' | 'Menunggu' | 'Disetujui' | 'Ditolak';
type TripCategory = 'regular' | 'private';

const statusMap: Record<string, string> = {
  pending: 'Menunggu',
  verified: 'Disetujui',
  rejected: 'Ditolak',
  expired: 'Kedaluwarsa',
  refunded: 'Dikembalikan',
};

const isPrivateTrip = (item: PaymentItem) =>
  item.booking_type === 'private' ||
  Boolean(item.city_name) ||
  String(item.payment_code || '').includes('-PRV-') ||
  String(item.booking_code || '').startsWith('PRV-');

const formatRupiah = (value: number | string) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatDate = (date?: string | null) => {
  if (!date) return '-';
  const parsed = new Date(date.includes('T') ? date : date.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime())
    ? '-'
    : parsed.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
};

const formatTime = (time?: string | null) => (time ? time.substring(0, 5) : '-');

const getToken = () =>
  typeof window === 'undefined' ? '' : localStorage.getItem('admin_token') || '';

// DIPERBAIKI: bukti pembayaran Regular Trip disimpan sebagai data URL base64
// ("data:image/png;base64,..."). Nilai seperti itu (juga blob: dan http/https)
// harus dipakai apa adanya, tidak boleh ditambah API_URL di depannya.
// Hanya path file (mis. "/uploads/xxx.png") dari Private Trip yang diberi API_URL.
const getProofUrl = (url?: string | null) => {
  if (!url) return '';

  if (
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('http://') ||
    url.startsWith('https://')
  ) {
    return url;
  }

  return `${API_URL}${url.startsWith('/') ? url : `/${url}`}`;
};

const getRouteLabel = (item: PaymentItem) => {
  if (isPrivateTrip(item)) {
    return (
      item.city_name?.trim() ||
      item.destination_city?.trim() ||
      item.destinations?.trim() ||
      item.route?.trim() ||
      '-'
    );
  }
  if (item.origin_city && item.destination_city) {
    return `${item.origin_city} - ${item.destination_city}`;
  }
  if (item.route?.trim()) return item.route;
  return `Booking ${item.booking_code || item.booking_id}`;
};

const getVehicleLabel = (item: PaymentItem) => {
  const vehicle = item.vehicle_name?.trim() || item.vehicle_type?.trim();
  if (!vehicle) return 'Armada belum ditentukan';
  return item.plate_number?.trim() ? `${vehicle} (${item.plate_number.trim()})` : vehicle;
};

const getScheduleDate = (item: PaymentItem) =>
  isPrivateTrip(item)
    ? item.pickup_date || item.booking_datetime || item.payment_date
    : item.departure_datetime || item.booking_datetime || item.payment_date;

const getStatusConfig = (status: string) => {
  const configs: Record<string, { badge: string; dot: string }> = {
    verified: {
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dot: 'bg-emerald-500',
    },
    rejected: {
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
      dot: 'bg-rose-500',
    },
    pending: {
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
      dot: 'bg-amber-500',
    },
  };
  return (
    configs[status] || {
      badge: 'bg-gray-100 text-gray-600 border-gray-200',
      dot: 'bg-gray-400',
    }
  );
};

const readResponse = async (res: Response) => {
  const json = await res
    .text()
    .then((t) => (t ? JSON.parse(t) : {}))
    .catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.message || `Terjadi kesalahan server (${res.status}).`);
  }
  return json;
};

const DetailRow = ({ label, value }: { label: string; value?: string | number | null }) => (
  <div className="flex flex-col gap-0.5 py-2 border-b border-gray-100 last:border-b-0">
    <span className="text-[11px] font-medium text-gray-400">{label}</span>
    <span className="text-xs font-semibold text-gray-800 break-words">{value || '-'}</span>
  </div>
);

export default function PembayaranView() {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<TripCategory>('regular');
  const [activeTab, setActiveTab] = useState<TabStatus>('Semua');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PaymentItem | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    type: 'ACC' | 'Tolak';
    payment: PaymentItem | null;
  }>({ isOpen: false, type: 'ACC', payment: null });
  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 10;

  // Auto-dismiss toast setelah 3.5 detik
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchPayments = useCallback(async () => {
    setLoading(true);

    try {
      const token = getToken();
      if (!token) throw new Error('Sesi admin tidak ditemukan. Silakan login kembali.');

      const res = await fetch(`${API_URL}/api/payments`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      });

      const json = await readResponse(res);
      setPayments(Array.isArray(json.data) ? json.data : []);
    } catch (error) {
      console.error('Fetch payments error:', error);
      setToast({
        type: 'error',
        title: 'Gagal Memuat Data',
        message: error instanceof Error ? error.message : 'Gagal mengambil data pembayaran.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const categoryStats = useMemo(() => {
    const regular = payments.filter((item) => !isPrivateTrip(item));
    const priv = payments.filter((item) => isPrivateTrip(item));
    return {
      regular: regular.length,
      regularPending: regular.filter((i) => i.status === 'pending').length,
      private: priv.length,
      privatePending: priv.filter((i) => i.status === 'pending').length,
    };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    return payments.filter((item) => {
      const matchCategory =
        activeCategory === 'private' ? isPrivateTrip(item) : !isPrivateTrip(item);

      const matchStatus =
        activeTab === 'Semua' ||
        (activeTab === 'Menunggu' && item.status === 'pending') ||
        (activeTab === 'Disetujui' && item.status === 'verified') ||
        (activeTab === 'Ditolak' && item.status === 'rejected');

      return matchCategory && matchStatus;
    });
  }, [payments, activeCategory, activeTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, activeCategory]);

  const totalPages = Math.ceil(filteredPayments.length / itemsPerPage) || 1;
  const indexOfFirst = (currentPage - 1) * itemsPerPage;
  const currentPayments = filteredPayments.slice(indexOfFirst, indexOfFirst + itemsPerPage);

  const handleExecuteStatusChange = async () => {
    const payment = confirmModal.payment;
    if (!payment || updating) return;

    setUpdating(true);

    try {
      const token = getToken();
      if (!token) throw new Error('Sesi admin tidak ditemukan. Silakan login kembali.');

      const newStatus = confirmModal.type === 'ACC' ? 'verified' : 'rejected';

      const res = await fetch(`${API_URL}/api/payments/${payment.id}/status`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: newStatus,
          adminNote:
            newStatus === 'rejected'
              ? 'Pembayaran ditolak oleh admin.'
              : 'Pembayaran telah diverifikasi oleh admin.',
        }),
      });

      await readResponse(res);

      setToast({
        type: 'success',
        title: newStatus === 'verified' ? 'Pembayaran Disetujui' : 'Pembayaran Ditolak',
        message:
          newStatus === 'verified'
            ? `Transaksi ${payment.payment_code} berhasil diverifikasi.`
            : `Transaksi ${payment.payment_code} telah ditolak.`,
      });

      setConfirmModal({ isOpen: false, type: 'ACC', payment: null });
      setSelectedDetail(null);
      await fetchPayments();
    } catch (error) {
      console.error('Update payment error:', error);
      setToast({
        type: 'error',
        title: 'Gagal Memperbarui Status',
        message: error instanceof Error ? error.message : 'Gagal memperbarui status pembayaran.',
      });
    } finally {
      setUpdating(false);
    }
  };

  const openConfirm = (type: 'ACC' | 'Tolak', payment: PaymentItem) =>
    setConfirmModal({ isOpen: true, type, payment });

  const closeConfirm = () =>
    setConfirmModal({ isOpen: false, type: 'ACC', payment: null });

  return (
    <div className="relative w-full space-y-5 p-4 font-sans sm:p-6 md:p-8 bg-white min-h-screen">
      {/* FLOATING TOAST NOTIFICATION */}
      {toast && (
        <div
          role="alert"
          className={`fixed top-5 right-5 z-[70] flex w-full max-w-sm items-start gap-3 rounded-2xl border p-4 shadow-xl backdrop-blur-xs transition-all ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-white text-gray-800'
              : 'border-rose-200 bg-white text-gray-800'
          }`}
        >
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <AlertCircle className="h-5 w-5" />
            )}
          </div>

          <div className="flex-1">
            <p className="text-xs font-bold text-gray-900">{toast.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500">{toast.message}</p>
          </div>

          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded-lg p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* HEADER */}
      <div>
        <h1 className="text-lg font-bold tracking-tight text-[#0A64BC] sm:text-2xl">
          Payments
        </h1>
        <p className="mt-1 text-[11px] text-gray-500 sm:text-xs">
          Kelola konfirmasi transaksi dan riwayat pembayaran Regular Trip maupun Private Trip.
        </p>
      </div>

      {/* PANEL FILTER (KATEGORI + STATUS) */}
      <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-3.5 shadow-xs">
        {/* TAB KATEGORI TRIP */}
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-1.5">
          <button
            type="button"
            onClick={() => setActiveCategory('regular')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeCategory === 'regular'
                ? 'bg-[#0A64BC] text-white shadow-xs'
                : 'text-gray-600 hover:bg-white/70 hover:text-[#0A64BC]'
            }`}
          >
            <Car className="hidden h-4 w-4 sm:block" />
            <span>Regular Trips</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeCategory === 'regular'
                  ? 'bg-white/20 text-white'
                  : 'border border-blue-100 bg-white text-[#0A64BC]'
              }`}
            >
              {categoryStats.regular}
            </span>
            {categoryStats.regularPending > 0 && (
              <span
                title={`${categoryStats.regularPending} pending`}
                className="h-2 w-2 rounded-full bg-amber-400"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveCategory('private')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeCategory === 'private'
                ? 'bg-[#0A64BC] text-white shadow-xs'
                : 'text-gray-600 hover:bg-white/70 hover:text-[#0A64BC]'
            }`}
          >
            <Car className="hidden h-4 w-4 sm:block" />
            <span>Private Trips</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeCategory === 'private'
                  ? 'bg-white/20 text-white'
                  : 'border border-blue-100 bg-white text-[#0A64BC]'
              }`}
            >
              {categoryStats.private}
            </span>
            {categoryStats.privatePending > 0 && (
              <span
                title={`${categoryStats.privatePending} pending`}
                className="h-2 w-2 rounded-full bg-amber-400"
              />
            )}
          </button>
        </div>

        {/* FILTER STATUS */}
        <div className="flex items-center gap-2 overflow-x-auto pt-0.5">
          {(['Semua', 'Menunggu', 'Disetujui', 'Ditolak'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab
                  ? 'bg-[#FF6B00] text-white shadow-xs'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* TABEL PEMBAYARAN */}
      <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto md:overflow-x-visible">
          <table className="w-full table-auto text-left text-xs">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className="py-3.5 px-2.5 w-10 text-center text-gray-900 font-bold uppercase">
                  NO
                </th>
                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  PELANGGAN &amp; KODE
                </th>
                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  {activeCategory === 'private' ? 'KOTA & ARMADA' : 'RUTE / KOTA'}
                </th>
                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  JADWAL
                </th>
                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  TOTAL &amp; METODE
                </th>
                <th className="py-3.5 px-3 w-32 text-center text-gray-900 font-bold uppercase">
                  STATUS
                </th>
                <th className="py-3.5 px-3 w-44 text-center text-gray-900 font-bold uppercase">
                  AKSI
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin text-[#0A64BC]" />
                      <span>Mengambil data pembayaran...</span>
                    </div>
                  </td>
                </tr>
              ) : currentPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    {payments.length === 0
                      ? 'Belum ada data pembayaran dari database.'
                      : `Tidak ada transaksi ${
                          activeCategory === 'regular' ? 'Regular Trips' : 'Private Trips'
                        } dengan status "${activeTab}".`}
                  </td>
                </tr>
              ) : (
                currentPayments.map((item, index) => {
                  const privateTrip = isPrivateTrip(item);
                  const statusStyle = getStatusConfig(item.status);

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/60 transition">
                      <td className="py-3.5 px-2.5 text-center text-gray-400 font-medium">
                        {indexOfFirst + index + 1}
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-bold text-gray-800 leading-snug">
                          {item.customer_name || 'Pelanggan'}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-[#0A64BC]">
                          {item.payment_code}
                        </p>
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-gray-800 leading-snug">
                          {getRouteLabel(item)}
                        </p>
                        {privateTrip && (
                          <p className="mt-0.5 text-[10px] text-gray-400">
                            {getVehicleLabel(item)}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-medium text-gray-700 leading-snug">
                          {formatDate(getScheduleDate(item))}
                        </p>
                        {privateTrip && item.pickup_time && (
                          <p className="mt-0.5 flex items-center gap-1 text-[10px] text-gray-400">
                            <Clock className="h-3 w-3 shrink-0 text-[#0A64BC]" />
                            <span>Jemput {formatTime(item.pickup_time)}</span>
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-bold text-gray-900 whitespace-nowrap">
                          {formatRupiah(item.amount)}
                        </p>
                        <span className="mt-0.5 inline-block rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                          {item.payment_method}
                        </span>
                      </td>

                      {/* KOLOM STATUS */}
                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold ${statusStyle.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                          {statusMap[item.status] || item.status}
                        </span>
                      </td>

                      {/* KOLOM AKSI */}
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedDetail(item)}
                          className={`inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[11px] font-semibold transition cursor-pointer ${
                            item.status === 'pending'
                              ? 'bg-[#0A64BC] text-white shadow-2xs hover:bg-[#08529B]'
                              : 'border border-blue-200 bg-blue-50/70 text-[#0A64BC] hover:bg-[#0A64BC] hover:text-white'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Detail Pembayaran</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        {!loading && filteredPayments.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-xs text-gray-500 sm:flex-row">
            <div>
              Menampilkan <b className="text-gray-800">{indexOfFirst + 1}</b> sampai{' '}
              <b className="text-gray-800">
                {Math.min(indexOfFirst + itemsPerPage, filteredPayments.length)}
              </b>{' '}
              dari <b className="text-gray-800">{filteredPayments.length}</b> data pembayaran
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>

              <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 font-bold text-gray-700">
                {currentPage} / {totalPages}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Selanjutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL DETAIL PEMBAYARAN (TERMASUK AKSI ACC / TOLAK) */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            {/* HEADER MODAL */}
            <div className="flex shrink-0 items-center justify-between bg-[#0A64BC] px-6 py-4 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">Detail Pembayaran</h3>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold">
                    {statusMap[selectedDetail.status] || selectedDetail.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] opacity-80">{selectedDetail.payment_code}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg p-1 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* BODY MODAL */}
            <div className="grid flex-1 grid-cols-1 items-start gap-6 overflow-y-auto p-6 md:grid-cols-2">
              <div className="rounded-2xl border border-gray-100 bg-gray-50/50 px-4 py-1">
                <DetailRow label="Kode Pembayaran" value={selectedDetail.payment_code} />
                <DetailRow
                  label="Jenis Booking"
                  value={isPrivateTrip(selectedDetail) ? 'Private Trips' : 'Regular Trips'}
                />
                <DetailRow label="Nama Pelanggan" value={selectedDetail.customer_name} />
                <DetailRow
                  label="Kode Booking"
                  value={selectedDetail.booking_code || selectedDetail.booking_id}
                />
                <DetailRow
                  label={isPrivateTrip(selectedDetail) ? 'Kota Tujuan' : 'Rute / Kota'}
                  value={getRouteLabel(selectedDetail)}
                />
                <DetailRow label="Tanggal" value={formatDate(getScheduleDate(selectedDetail))} />

                {isPrivateTrip(selectedDetail) && (
                  <>
                    <DetailRow
                      label="Jam Penjemputan"
                      value={formatTime(selectedDetail.pickup_time)}
                    />
                    <DetailRow
                      label="Alamat Penjemputan"
                      value={selectedDetail.pickup_address}
                    />
                    <DetailRow label="Kendaraan" value={selectedDetail.vehicle_name} />
                    <DetailRow label="Nomor Kendaraan" value={selectedDetail.plate_number} />
                    <DetailRow label="Kontak" value={selectedDetail.contact_name} />
                    <DetailRow label="Nomor Kontak" value={selectedDetail.contact_phone} />
                  </>
                )}

                <DetailRow label="Total Pembayaran" value={formatRupiah(selectedDetail.amount)} />
                <DetailRow label="Metode Pembayaran" value={selectedDetail.payment_method} />
                <DetailRow
                  label="Tanggal Pembayaran"
                  value={formatDate(selectedDetail.payment_date)}
                />
                <DetailRow
                  label="Status"
                  value={statusMap[selectedDetail.status] || selectedDetail.status}
                />
                <DetailRow label="Catatan Admin" value={selectedDetail.admin_note} />
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-gray-800">Bukti Transfer</p>
                <div className="flex items-center justify-center rounded-2xl border border-gray-100 bg-gray-50 p-3">
                  {selectedDetail.proof_url ? (
                    <img
                      src={getProofUrl(selectedDetail.proof_url)}
                      alt="Bukti pembayaran"
                      className="h-72 w-full rounded-xl object-contain"
                    />
                  ) : (
                    <p className="py-20 text-xs text-gray-400">Bukti belum tersedia.</p>
                  )}
                </div>
              </div>
            </div>

            {/* FOOTER AKSI DI DALAM POPUP DETAIL */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-100 cursor-pointer"
              >
                Tutup
              </button>

              {selectedDetail.status === 'pending' && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openConfirm('Tolak', selectedDetail)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Tolak Pembayaran</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openConfirm('ACC', selectedDetail)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>ACC Pembayaran</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI */}
      {confirmModal.isOpen && confirmModal.payment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 text-center shadow-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-[#0A64BC]">
              {confirmModal.type === 'ACC' ? (
                <CheckCircle2 className="h-7 w-7 text-emerald-600" />
              ) : (
                <XCircle className="h-7 w-7 text-rose-600" />
              )}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-gray-800">
                Konfirmasi {confirmModal.type === 'ACC' ? 'Persetujuan' : 'Penolakan'}
              </h3>

              <p className="text-xs leading-relaxed text-gray-500">
                Apakah kamu yakin ingin {confirmModal.type === 'ACC' ? 'menyetujui' : 'menolak'}{' '}
                pembayaran dari{' '}
                <span className="font-semibold text-gray-800">
                  {confirmModal.payment.customer_name || confirmModal.payment.payment_code}
                </span>
                ?
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={updating}
                onClick={closeConfirm}
                className="w-1/2 rounded-xl bg-gray-100 py-2.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-200 disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={updating}
                onClick={handleExecuteStatusChange}
                className={`flex w-1/2 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer ${
                  confirmModal.type === 'ACC'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {updating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memproses...
                  </>
                ) : confirmModal.type === 'ACC' ? (
                  'Ya, Setujui'
                ) : (
                  'Ya, Tolak'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}