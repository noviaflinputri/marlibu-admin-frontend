'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  Search,
  ChevronLeft,
  ChevronRight,
  Calendar,
  MapPin,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  Users,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';

// Disamakan dengan konfigurasi API pada PrivatTripView.
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'
)
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

interface BookingItem {
  id: number;
  booking_code: string;
  booking_status: string;
  booking_datetime: string;
  passenger_count: number;
  total_amount: number;
  customer_code: string;
  customer_name: string;
  customer_phone: string;
  contact_name: string;
  contact_phone: string;
  pickup_address: string;
  pickup_date: string;
  pickup_time: string;
  city_id: number;
  city_name: string;
  destinations: string;
  vehicle_name: string;
  vehicle_type: string;
  plate_number: string;
  capacity: number;
  payment_status: string | null;
}

interface BookingDetail extends BookingItem {
  notes: string | null;
  pickup_maps_link: string | null;
  transport_id: number;
}

const formatRupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const formatDate = (value: string) => {
  if (!value) return '-';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const getStatusBadge = (status: string) => {
  const normalized = status?.toLowerCase();

  if (['confirmed', 'success', 'paid', 'selesai'].includes(normalized)) {
    return {
      className: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      icon: <CheckCircle2 className="w-3 h-3 inline mr-1" />,
    };
  }

  if (['cancelled', 'canceled', 'failed', 'dibatalkan'].includes(normalized)) {
    return {
      className: 'bg-red-50 text-red-600 border-red-200',
      icon: <AlertTriangle className="w-3 h-3 inline mr-1" />,
    };
  }

  return {
    className: 'bg-amber-50 text-amber-600 border-amber-200',
    icon: <Clock className="w-3 h-3 inline mr-1" />,
  };
};

const InfoBlock = ({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) => (
  <div>
    <p className="text-[11px] text-gray-400">{label}</p>
    <div className="text-xs font-semibold text-gray-800 mt-0.5 break-words">
      {value || '-'}
    </div>
  </div>
);

const PrivateBookingView = () => {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // State khusus untuk Modal Detail Booking
  const [selectedBookingCode, setSelectedBookingCode] = useState<string | null>(
    null
  );
  const [bookingDetail, setBookingDetail] = useState<BookingDetail | null>(
    null
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const itemsPerPage = 8;

  // Mengambil daftar booking Private Trip.
  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('admin_token');

      if (!token) {
        throw new Error(
          'Token admin tidak ditemukan. Silakan login kembali.'
        );
      }

      const response = await fetch(
        `${API_URL}/api/private-trips/bookings`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok || result?.success !== true) {
        throw new Error(
          result?.message ||
            `Gagal mengambil data booking Private Trip (HTTP ${response.status}).`
        );
      }

      if (!Array.isArray(result.data)) {
        throw new Error(
          'Format data booking dari server tidak sesuai.'
        );
      }

      setBookings(result.data);
    } catch (err) {
      setBookings([]);

      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengambil data booking.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // Mengambil detail booking berdasarkan booking_code untuk ditampilkan di popup.
  const fetchBookingDetail = useCallback(async (bookingCode: string) => {
    setDetailLoading(true);
    setDetailError('');
    setBookingDetail(null);

    try {
      const token = localStorage.getItem('admin_token');

      if (!token) {
        throw new Error(
          'Token admin tidak ditemukan. Silakan login kembali.'
        );
      }

      const encodedCode = encodeURIComponent(bookingCode.trim());

      const response = await fetch(
        `${API_URL}/api/private-trips/bookings/${encodedCode}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok || result?.success !== true) {
        throw new Error(
          result?.message ||
            `Gagal mengambil detail booking Private Trip (HTTP ${response.status}).`
        );
      }

      if (
        !result.data ||
        typeof result.data !== 'object' ||
        Array.isArray(result.data)
      ) {
        throw new Error('Data detail booking tidak ditemukan.');
      }

      setBookingDetail(result.data as BookingDetail);
    } catch (err) {
      setDetailError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengambil detail booking.'
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openDetailModal = (bookingCode: string) => {
    if (!bookingCode || !bookingCode.trim()) {
      setError('Kode booking tidak tersedia.');
      return;
    }

    const cleanCode = bookingCode.trim();
    setSelectedBookingCode(cleanCode);
    fetchBookingDetail(cleanCode);
  };

  const closeDetailModal = () => {
    setSelectedBookingCode(null);
    setBookingDetail(null);
    setDetailError('');
  };

  const filteredBookings = bookings.filter((item) => {
    const keyword = search.toLowerCase();

    return (
      String(item.booking_code || '').toLowerCase().includes(keyword) ||
      String(item.customer_name || '').toLowerCase().includes(keyword) ||
      String(item.customer_phone || '').toLowerCase().includes(keyword) ||
      String(item.city_name || '').toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filteredBookings.length / itemsPerPage)
  );

  const safePage = Math.min(currentPage, totalPages);

  const displayedBookings = filteredBookings.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const destinations = String(bookingDetail?.destinations || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">
            Booking Private Trip
          </h1>

          <p className="text-xs text-gray-500 mt-1">
            Kelola seluruh pesanan dan jadwal perjalanan Private Trip.
          </p>
        </div>
      </div>

      {/* SEARCH */}
      <div className="flex justify-start">
        <div className="relative w-full max-w-[400px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />

          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari kode booking, pelanggan, telepon, atau kota..."
            className="w-full h-[42px] bg-white text-xs border border-gray-300 rounded-xl pl-10 pr-4 text-gray-700 shadow-sm outline-none focus:border-[#0A64BC] focus:ring-2 focus:ring-blue-100 transition"
          />
        </div>
      </div>

      {/* TABEL BOOKING PRIVATE TRIP */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className="py-3.5 px-3 w-12 text-center text-gray-900 font-bold uppercase">
                  NO
                </th>

                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase whitespace-nowrap">
                  KODE BOOKING
                </th>

                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  PELANGGAN
                </th>

                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  TUJUAN
                </th>

                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  PENJEMPUTAN
                </th>

                <th className="py-3.5 px-3 text-gray-900 font-bold uppercase">
                  TOTAL
                </th>

                <th className="py-3.5 px-3 text-center text-gray-900 font-bold uppercase">
                  STATUS
                </th>

                <th className="py-3.5 px-3 text-center w-16 text-gray-900 font-bold uppercase">
                  DETAIL
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400">
                    Memuat data booking Private Trip...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-red-500">
                    {error}
                  </td>
                </tr>
              ) : displayedBookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400">
                    {bookings.length === 0
                      ? 'Belum ada data booking Private Trip.'
                      : 'Tidak ada data booking yang ditemukan.'}
                  </td>
                </tr>
              ) : (
                displayedBookings.map((item, index) => {
                  const statusBadge = getStatusBadge(item.booking_status);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-gray-50/60 transition"
                    >
                      <td className="py-3.5 px-3 text-center text-gray-400 font-medium">
                        {(safePage - 1) * itemsPerPage + index + 1}
                      </td>

                      <td className="py-3.5 px-3 font-bold text-[#0A64BC] whitespace-nowrap">
                        {item.booking_code}
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-bold text-gray-800">
                          {item.customer_name || item.contact_name || '-'}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {item.customer_phone || item.contact_phone || '-'}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 text-gray-700">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#0A64BC] shrink-0" />
                          <span>{item.city_name || '-'}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5 text-gray-700 font-medium whitespace-nowrap">
                          <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>{formatDate(item.pickup_date)}</span>
                        </div>
                        <p className="text-[11px] text-gray-400 mt-0.5 pl-5">
                          {item.pickup_time || '-'}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 font-bold text-gray-800 whitespace-nowrap">
                        {formatRupiah(item.total_amount)}
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border inline-flex items-center ${statusBadge.className}`}
                        >
                          {statusBadge.icon}
                          {item.booking_status || 'Pending'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            title="Lihat Detail Booking"
                            onClick={() => openDetailModal(item.booking_code)}
                            className="p-1.5 text-gray-400 hover:text-[#0A64BC] hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER PAGINATION */}
        {!loading && !error && filteredBookings.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-gray-100 gap-3 text-xs text-gray-500">
            <div>
              Menampilkan{' '}
              <span className="font-semibold text-gray-800">
                {(safePage - 1) * itemsPerPage + 1}
              </span>{' '}
              sampai{' '}
              <span className="font-semibold text-gray-800">
                {Math.min(safePage * itemsPerPage, filteredBookings.length)}
              </span>{' '}
              dari{' '}
              <span className="font-semibold text-gray-800">
                {filteredBookings.length}
              </span>{' '}
              data booking
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer transition"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelumnya
              </button>

              <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">
                {safePage} / {totalPages}
              </div>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer transition"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL POPUP DETAIL BOOKING */}
      {selectedBookingCode && (
        <div
          onClick={closeDetailModal}
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl text-xs max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* HEADER MODAL */}
            <div className="flex justify-between items-center px-6 sm:px-7 pt-6 pb-3 border-b border-gray-100 shrink-0">
              <div>
                <h3 className="text-base font-bold text-gray-800">
                  Detail Booking Private Trip
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Informasi lengkap pesanan, perjalanan, dan armada.
                </p>
              </div>

              <button
                type="button"
                onClick={closeDetailModal}
                className="p-2 hover:bg-gray-100 rounded-lg cursor-pointer text-gray-400 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* BODY MODAL (SCROLLABLE DI BAGIAN DALAM) */}
            <div className="px-6 sm:px-7 py-4 overflow-y-auto space-y-4 flex-1">
              {detailLoading ? (
                <div className="py-12 text-center space-y-2.5">
                  <RefreshCw className="w-6 h-6 text-[#0A64BC] animate-spin mx-auto" />
                  <p className="text-gray-400">
                    Memuat detail booking {selectedBookingCode}...
                  </p>
                </div>
              ) : detailError || !bookingDetail ? (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
                  <AlertTriangle className="w-7 h-7 text-red-500 mx-auto" />
                  <div className="space-y-1">
                    <p className="font-bold text-red-700">
                      Gagal Memuat Detail Booking
                    </p>
                    <p className="text-red-600">
                      {detailError || 'Data booking tidak ditemukan.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchBookingDetail(selectedBookingCode)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold cursor-pointer transition"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : (
                <>
                  {/* 1. KODE BOOKING & STATUS PEMBAYARAN */}
                  <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                        KODE BOOKING
                      </p>
                      <p className="text-sm font-bold text-[#0A64BC] mt-0.5">
                        {bookingDetail.booking_code}
                      </p>
                    </div>

                    {(() => {
                      const paymentBadge = getStatusBadge(
                        bookingDetail.payment_status || 'pending'
                      );

                      return (
                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold border inline-flex items-center self-start sm:self-auto ${paymentBadge.className}`}
                        >
                          {paymentBadge.icon}
                          Pembayaran: {bookingDetail.payment_status || 'pending'}
                        </span>
                      );
                    })()}
                  </div>

                  {/* 2. DETAIL PERJALANAN & PENJEMPUTAN */}
                  <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl space-y-3.5">
                    <p className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                      DETAIL PERJALANAN & PENJEMPUTAN
                    </p>

                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <InfoBlock
                        label="Kota Tujuan"
                        value={bookingDetail.city_name}
                      />
                      <InfoBlock
                        label="Jumlah Penumpang"
                        value={
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#0A64BC]" />
                            {bookingDetail.passenger_count} Orang
                          </span>
                        }
                      />
                      <InfoBlock
                        label="Tanggal Penjemputan"
                        value={formatDate(bookingDetail.pickup_date)}
                      />
                      <InfoBlock
                        label="Waktu Penjemputan"
                        value={bookingDetail.pickup_time}
                      />
                    </div>

                    <div className="pt-3 border-t border-gray-200/70 space-y-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-gray-400">
                            Alamat Penjemputan
                          </span>
                          {bookingDetail.pickup_maps_link && (
                            <a
                              href={bookingDetail.pickup_maps_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A64BC] hover:underline"
                            >
                              Lihat Lokasi
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-gray-800 mt-0.5 leading-relaxed">
                          {bookingDetail.pickup_address || '-'}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-gray-400">
                          Destinasi Wisata
                        </p>
                        {destinations.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {destinations.map((dest, idx) => (
                              <span
                                key={`${dest}-${idx}`}
                                className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0A64BC] text-[11px] font-semibold"
                              >
                                {dest}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs font-semibold text-gray-800 mt-0.5">
                            -
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3. INFORMASI PELANGGAN & KENDARAAN */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl space-y-3">
                      <p className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                        INFORMASI PELANGGAN
                      </p>

                      <div className="space-y-2.5">
                        <InfoBlock
                          label="Nama Pelanggan"
                          value={bookingDetail.customer_name}
                        />
                        <InfoBlock
                          label="No. Telepon"
                          value={bookingDetail.customer_phone}
                        />
                        <InfoBlock
                          label="Kontak Perjalanan"
                          value={
                            bookingDetail.contact_name
                              ? `${bookingDetail.contact_name} (${bookingDetail.contact_phone || '-'})`
                              : '-'
                          }
                        />
                        <InfoBlock
                          label="Kode Pelanggan"
                          value={
                            <span className="font-mono text-[11px] text-gray-600">
                              {bookingDetail.customer_code}
                            </span>
                          }
                        />
                      </div>
                    </div>

                    <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl space-y-3">
                      <p className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                        INFORMASI KENDARAAN
                      </p>

                      <div className="space-y-2.5">
                        <InfoBlock
                          label="Nama Kendaraan"
                          value={bookingDetail.vehicle_name}
                        />
                        <InfoBlock
                          label="Jenis Kendaraan"
                          value={bookingDetail.vehicle_type}
                        />
                        <InfoBlock
                          label="Nomor Polisi"
                          value={
                            <span className="inline-block px-2 py-0.5 bg-white border border-gray-200 rounded font-mono text-[11px] text-gray-800">
                              {bookingDetail.plate_number}
                            </span>
                          }
                        />
                        <InfoBlock
                          label="Kapasitas"
                          value={`${bookingDetail.capacity ?? '-'} Orang`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4. CATATAN BOOKING */}
                  <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl space-y-1">
                    <p className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                      CATATAN BOOKING
                    </p>
                    <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                      {bookingDetail.notes ||
                        'Tidak ada catatan untuk pesanan ini.'}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* FOOTER MODAL */}
            <div className="flex items-center justify-between gap-4 px-6 sm:px-7 pb-6 pt-3 border-t border-gray-100 shrink-0">
              {!detailLoading && !detailError && bookingDetail ? (
                <div>
                  <p className="text-[11px] text-gray-400">Total Pembayaran</p>
                  <p className="text-base font-bold text-[#0A64BC]">
                    {formatRupiah(bookingDetail.total_amount)}
                  </p>
                </div>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={closeDetailModal}
                className="px-5 py-2.5 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-xl font-semibold cursor-pointer transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrivateBookingView;