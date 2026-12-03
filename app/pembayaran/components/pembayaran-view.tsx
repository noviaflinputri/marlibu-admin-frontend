'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Car, Calendar, CreditCard, CheckCircle2, XCircle, X,
  Loader2, ChevronLeft, ChevronRight, MapPin, Clock,
  Phone, User, Layers,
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
  vehicle_name?: string | null;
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
type TripCategory = 'all' | 'regular' | 'private';

const statusMap: Record<string, string> = {
  pending: 'Menunggu',
  verified: 'Disetujui',
  rejected: 'Ditolak',
  expired: 'Kedaluwarsa',
  refunded: 'Dikembalikan',
};

const isPrivateTrip = (item: PaymentItem) =>
  item.booking_type === 'private' || Boolean(item.city_name);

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

const formatTime = (time?: string | null) =>
  time ? time.substring(0, 5) : '-';

const getToken = () =>
  typeof window === 'undefined' ? '' : localStorage.getItem('admin_token') || '';

const getProofUrl = (url?: string | null) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${API_URL}${url.startsWith('/') ? url : `/${url}`}`;
};

const getRouteLabel = (item: PaymentItem) => {
  if (item.origin_city && item.destination_city)
    return `${item.origin_city} - ${item.destination_city}`;
  if (item.route?.trim()) return item.route;
  if (isPrivateTrip(item))
    return `Private Trip - ${item.city_name || 'Lokasi penjemputan'}`;
  return `Booking ${item.booking_code || item.booking_id}`;
};

const getScheduleDate = (item: PaymentItem) =>
  isPrivateTrip(item)
    ? item.pickup_date || item.booking_datetime || item.payment_date
    : item.departure_datetime || item.booking_datetime || item.payment_date;

const getStatusStyle = (status: string) => {
  const styles: Record<string, string> = {
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    rejected: 'bg-rose-50 text-rose-700 border-rose-100',
    pending: 'bg-amber-50 text-amber-700 border-amber-100',
  };
  return styles[status] || 'bg-gray-100 text-gray-600 border-gray-200';
};

const readResponse = async (res: Response) => {
  const json = await res.text().then(t => (t ? JSON.parse(t) : {})).catch(() => ({}));
  if (!res.ok || !json.success)
    throw new Error(json.message || `Terjadi kesalahan server (${res.status}).`);
  return json;
};

const Info = ({ label, value }: { label: string; value?: string | number | null }) => (
  <p><b>{label}:</b><br />{value || '-'}</p>
);

export default function PembayaranView() {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<TripCategory>('all');
  const [activeTab, setActiveTab] = useState<TabStatus>('Semua');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [selectedProofOnly, setSelectedProofOnly] = useState<PaymentItem | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PaymentItem | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    type: 'ACC' | 'Tolak';
    payment: PaymentItem | null;
  }>({ isOpen: false, type: 'ACC', payment: null });
  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 10;

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');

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
      setErrorMsg(error instanceof Error ? error.message : 'Gagal mengambil data pembayaran.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const categoryStats = useMemo(() => {
    const regular = payments.filter(item => !isPrivateTrip(item));
    const priv = payments.filter(item => isPrivateTrip(item));
    return {
      all: payments.length,
      regular: regular.length,
      regularPending: regular.filter(i => i.status === 'pending').length,
      private: priv.length,
      privatePending: priv.filter(i => i.status === 'pending').length,
    };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    return payments.filter(item => {
      const matchCategory =
        activeCategory === 'all' ||
        (activeCategory === 'private' && isPrivateTrip(item)) ||
        (activeCategory === 'regular' && !isPrivateTrip(item));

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

  const currentPayments = filteredPayments.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const groupedCurrentPayments = useMemo(() => ({
    regular: currentPayments.filter(item => !isPrivateTrip(item)),
    private: currentPayments.filter(item => isPrivateTrip(item)),
  }), [currentPayments]);

  const handleExecuteStatusChange = async () => {
    const payment = confirmModal.payment;
    if (!payment || updating) return;

    setUpdating(true);
    setErrorMsg('');
    setSuccessMsg('');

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
          adminNote: newStatus === 'rejected'
            ? 'Pembayaran ditolak oleh admin.'
            : 'Pembayaran telah diverifikasi oleh admin.',
        }),
      });

      await readResponse(res);

      setSuccessMsg(
        newStatus === 'verified'
          ? 'Pembayaran berhasil disetujui.'
          : 'Pembayaran berhasil ditolak.'
      );

      setConfirmModal({ isOpen: false, type: 'ACC', payment: null });
      await fetchPayments();
    } catch (error) {
      console.error('Update payment error:', error);
      setErrorMsg(error instanceof Error ? error.message : 'Gagal memperbarui status pembayaran.');
    } finally {
      setUpdating(false);
    }
  };

  const openConfirm = (type: 'ACC' | 'Tolak', payment: PaymentItem) =>
    setConfirmModal({ isOpen: true, type, payment });

  const closeConfirm = () =>
    setConfirmModal({ isOpen: false, type: 'ACC', payment: null });

  const renderPrivateInfo = (item: PaymentItem) => (
    <>
      {item.pickup_time && (
        <div className="flex items-center gap-2.5">
          <Clock className="h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span>Jam penjemputan: {formatTime(item.pickup_time)}</span>
        </div>
      )}

      {item.pickup_address && (
        <div className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span>{item.pickup_address}</span>
        </div>
      )}

      {item.vehicle_name && (
        <div className="flex items-center gap-2.5">
          <Car className="h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span>
            Kendaraan: {item.vehicle_name}
            {item.plate_number ? ` (${item.plate_number})` : ''}
          </span>
        </div>
      )}

      {item.contact_name && (
        <div className="flex items-center gap-2.5">
          <User className="h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span>Kontak: {item.contact_name}</span>
        </div>
      )}

      {item.contact_phone && (
        <div className="flex items-center gap-2.5">
          <Phone className="h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span>{item.contact_phone}</span>
        </div>
      )}
    </>
  );

  const renderPaymentCard = (item: PaymentItem) => (
    <div
      key={item.id}
      className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-all hover:shadow-md"
    >
      {/* IDENTITAS */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-gray-800">
            {item.customer_name || 'Pelanggan'}
          </h3>

          <p className="mt-0.5 text-[10px] text-gray-400">
            {item.payment_code}
          </p>

          <p className="mt-1 text-[10px] font-semibold text-[#0A64BC]">
            {isPrivateTrip(item) ? 'PRIVATE TRIP' : 'REGULAR TRIP'}
          </p>
        </div>

        <span
          className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${getStatusStyle(item.status)}`}
        >
          {statusMap[item.status] || item.status}
        </span>
      </div>

      {/* INFORMASI BOOKING */}
      <div className="space-y-2.5 text-xs text-gray-700">
        <div className="flex items-center gap-2.5">
          <Car className="h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span className="font-semibold text-gray-800">
            {getRouteLabel(item)}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 shrink-0 text-[#0A64BC]" />
          <span className="font-semibold text-gray-800">
            {formatDate(getScheduleDate(item))}
          </span>
        </div>

        {isPrivateTrip(item) && renderPrivateInfo(item)}

        <div className="flex items-center gap-2.5">
          <CreditCard className="h-4 w-4 shrink-0 text-[#0A64BC]" />

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-gray-800">
              {formatRupiah(item.amount)}
            </span>

            <span className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
              {item.payment_method}
            </span>
          </div>
        </div>

        <p className="text-[10px] text-gray-400">
          Kode Booking: {item.booking_code || item.booking_id}
        </p>
      </div>

      {/* AKSI */}
      <div className="pt-1">
        {item.status === 'pending' ? (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSelectedProofOnly(item)}
              disabled={!item.proof_url}
              className="rounded-xl bg-[#FF6B00] py-2.5 text-xs font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Lihat Bukti
            </button>

            <button
              type="button"
              onClick={() => openConfirm('ACC', item)}
              className="rounded-xl bg-[#FF6B00] py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
            >
              ACC
            </button>

            <button
              type="button"
              onClick={() => openConfirm('Tolak', item)}
              className="rounded-xl bg-[#FF6B00] py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
            >
              Tolak
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSelectedDetail(item)}
            className="w-full rounded-xl bg-[#0A64BC] py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Lihat Detail
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative w-full space-y-4 p-4 font-sans sm:space-y-6 sm:p-6 md:p-8">

      {/* HEADER */}
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#0A64BC] sm:text-2xl">
            Data Pembayaran
          </h1>
          <p className="mt-1 text-[11px] text-gray-500 sm:text-xs">
            Kelola konfirmasi transaksi dan riwayat pembayaran Regular Trip maupun Private Trip.
          </p>
        </div>
      </div>

      {/* NOTIFIKASI */}
      {errorMsg && (
        <div className="rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-600">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-green-100 bg-green-50 p-3 text-xs text-green-700">
          {successMsg}
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="float-right cursor-pointer font-bold"
          >
            Tutup
          </button>
        </div>
      )}

      {/* TAB KATEGORI TRIP */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-gray-100 bg-gray-50 p-1.5">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
            activeCategory === 'all'
              ? 'bg-white text-[#0A64BC] shadow-sm'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          <Layers className="hidden h-4 w-4 sm:block" />
          <span>Semua</span>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
            {categoryStats.all}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory('regular')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
            activeCategory === 'regular'
              ? 'bg-[#0A64BC] text-white shadow-sm'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          <Car className="hidden h-4 w-4 sm:block" />
          <span>Regular Trip</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              activeCategory === 'regular'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            {categoryStats.regular}
          </span>
          {categoryStats.regularPending > 0 && (
            <span
              title={`${categoryStats.regularPending} menunggu`}
              className="h-2 w-2 rounded-full bg-amber-400"
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory('private')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
            activeCategory === 'private'
              ? 'bg-[#0A64BC] text-white shadow-sm'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          <Car className="hidden h-4 w-4 sm:block" />
          <span>Private Trip</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              activeCategory === 'private'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            {categoryStats.private}
          </span>
          {categoryStats.privatePending > 0 && (
            <span
              title={`${categoryStats.privatePending} menunggu`}
              className="h-2 w-2 rounded-full bg-amber-400"
            />
          )}
        </button>
      </div>

      {/* FILTER STATUS */}
      <div className="flex items-center gap-1.5 overflow-x-auto">
        {(['Semua', 'Menunggu', 'Disetujui', 'Ditolak'] as const).map(tab => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
              activeTab === tab
                ? 'bg-[#FF6B00] text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* DAFTAR PEMBAYARAN */}
      {loading ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-100 bg-white p-10">
          <Loader2 className="h-6 w-6 animate-spin text-[#0A64BC]" />
          <p className="text-xs text-gray-500">Mengambil data pembayaran...</p>
        </div>
      ) : currentPayments.length > 0 ? (
        activeCategory === 'all' ? (
          <div className="space-y-6">
            {groupedCurrentPayments.regular.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-white px-4 py-2.5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-[#0A64BC]" />
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#0A64BC]">
                      Regular Trip
                    </h2>
                  </div>
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-600">
                    {groupedCurrentPayments.regular.length} transaksi
                  </span>
                </div>

                <div className="space-y-3">
                  {groupedCurrentPayments.regular.map(renderPaymentCard)}
                </div>
              </section>
            )}

            {groupedCurrentPayments.private.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-white px-4 py-2.5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-[#0A64BC]" />
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#0A64BC]">
                      Private Trip
                    </h2>
                  </div>
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-600">
                    {groupedCurrentPayments.private.length} transaksi
                  </span>
                </div>

                <div className="space-y-3">
                  {groupedCurrentPayments.private.map(renderPaymentCard)}
                </div>
              </section>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {currentPayments.map(renderPaymentCard)}
          </div>
        )
      ) : (
        <div className="rounded-xl border border-gray-100 bg-white p-8 text-center text-xs text-gray-400 shadow-sm">
          {payments.length === 0
            ? 'Belum ada data pembayaran dari database.'
            : `Tidak ada transaksi ${
                activeCategory === 'regular'
                  ? 'Regular Trip '
                  : activeCategory === 'private'
                  ? 'Private Trip '
                  : ''
              }dengan status "${activeTab}".`}
        </div>
      )}

      {/* PAGINATION */}
      {!loading && filteredPayments.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-4 text-xs text-gray-500 shadow-sm sm:flex-row">
          <div>
            Menampilkan{' '}
            <b className="text-gray-800">{(currentPage - 1) * itemsPerPage + 1}</b>
            {' '}sampai{' '}
            <b className="text-gray-800">
              {Math.min(currentPage * itemsPerPage, filteredPayments.length)}
            </b>
            {' '}dari{' '}
            <b className="text-gray-800">{filteredPayments.length}</b>
            {' '}data pembayaran
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Sebelumnya
            </button>

            <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 font-bold text-gray-700">
              {currentPage} / {totalPages}
            </div>

            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Selanjutnya
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* MODAL BUKTI */}
      {selectedProofOnly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0A64BC] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-bold">Bukti Pembayaran</h3>
                <p className="mt-0.5 text-[10px] opacity-80">
                  {selectedProofOnly.payment_code}
                </p>
              </div>

              <button type="button" onClick={() => setSelectedProofOnly(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-center p-5">
              {selectedProofOnly.proof_url ? (
                <img
                  src={getProofUrl(selectedProofOnly.proof_url)}
                  alt="Bukti pembayaran"
                  className="h-80 w-full object-contain"
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <p className="text-xs text-gray-400">
                  Bukti pembayaran belum tersedia.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETAIL */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0A64BC] px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">Detail Pembayaran</h3>
              <button type="button" onClick={() => setSelectedDetail(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 items-start gap-6 p-6 md:grid-cols-2">
              <div className="space-y-3.5 text-xs text-gray-700">
                <Info label="Kode Pembayaran" value={selectedDetail.payment_code} />
                <Info
                  label="Jenis Booking"
                  value={isPrivateTrip(selectedDetail) ? 'Private Trip' : 'Regular Trip'}
                />
                <Info label="Nama Pelanggan" value={selectedDetail.customer_name} />
                <Info
                  label="Kode Booking"
                  value={selectedDetail.booking_code || selectedDetail.booking_id}
                />
                <Info label="Rute / Kota" value={getRouteLabel(selectedDetail)} />
                <Info label="Tanggal" value={formatDate(getScheduleDate(selectedDetail))} />

                {isPrivateTrip(selectedDetail) && (
                  <>
                    <Info label="Jam Penjemputan" value={formatTime(selectedDetail.pickup_time)} />
                    <Info label="Alamat Penjemputan" value={selectedDetail.pickup_address} />
                    <Info label="Kendaraan" value={selectedDetail.vehicle_name} />
                    <Info label="Nomor Kendaraan" value={selectedDetail.plate_number} />
                    <Info label="Kontak" value={selectedDetail.contact_name} />
                    <Info label="Nomor Kontak" value={selectedDetail.contact_phone} />
                  </>
                )}

                <Info label="Total Pembayaran" value={formatRupiah(selectedDetail.amount)} />
                <Info label="Metode Pembayaran" value={selectedDetail.payment_method} />
                <Info label="Tanggal Pembayaran" value={formatDate(selectedDetail.payment_date)} />
                <Info
                  label="Status"
                  value={statusMap[selectedDetail.status] || selectedDetail.status}
                />
                <Info label="Catatan Admin" value={selectedDetail.admin_note} />
              </div>

              <div className="space-y-2 text-center">
                <p className="text-xs font-bold text-gray-800">Bukti Transfer</p>
                {selectedDetail.proof_url ? (
                  <img
                    src={getProofUrl(selectedDetail.proof_url)}
                    alt="Bukti pembayaran"
                    className="h-60 w-full rounded-xl border border-gray-100 object-contain"
                  />
                ) : (
                  <p className="text-xs text-gray-400">Bukti belum tersedia.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI */}
      {confirmModal.isOpen && confirmModal.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 text-center shadow-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-[#0A64BC]">
              {confirmModal.type === 'ACC'
                ? <CheckCircle2 className="h-7 w-7" />
                : <XCircle className="h-7 w-7" />}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-gray-800">
                Konfirmasi {confirmModal.type === 'ACC' ? 'Persetujuan' : 'Penolakan'}
              </h3>

              <p className="text-xs leading-relaxed text-gray-500">
                Apakah kamu yakin ingin{' '}
                {confirmModal.type === 'ACC' ? 'menyetujui' : 'menolak'}{' '}
                pembayaran dari{' '}
                <span className="font-semibold text-gray-800">
                  {confirmModal.payment.customer_name || confirmModal.payment.payment_code}
                </span>?
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={updating}
                onClick={closeConfirm}
                className="w-1/2 rounded-xl bg-gray-100 py-2.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-200 disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={updating}
                onClick={handleExecuteStatusChange}
                className="flex w-1/2 items-center justify-center gap-2 rounded-xl bg-[#0A64BC] py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {updating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memproses...
                  </>
                ) : confirmModal.type === 'ACC' ? 'Ya, Setujui' : 'Ya, Tolak'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}