'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, ChevronLeft, ChevronRight, Search, RotateCcw } from 'lucide-react';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

type BookingStatusLabel =
  | 'Disetujui'
  | 'Menunggu'
  | 'Dalam Perjalanan'
  | 'Selesai'
  | 'Dibatalkan'
  | 'Dikembalikan';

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

const formatRupiah = (value: number | string) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatDate = (value: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const toIsoDateLocal = (value: string): string => {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const mapBookingStatus = (
  status?: string | null,
  paymentStatus?: string | null
): BookingStatusLabel => {
  const pay = String(paymentStatus || '').trim().toLowerCase();
  if (['verified', 'disetujui', 'approved', 'paid', 'lunas', 'success'].includes(pay)) {
    return 'Disetujui';
  }

  switch (String(status || '').trim().toLowerCase()) {
    case 'verified':
    case 'disetujui':
    case 'approved':
    case 'confirmed':
    case 'paid':
    case 'lunas':
    case 'success':
      return 'Disetujui';
    case 'pending':
    case 'menunggu':
      return 'Menunggu';
    case 'on_trip':
    case 'in_progress':
    case 'dalam perjalanan':
      return 'Dalam Perjalanan';
    case 'completed':
    case 'selesai':
      return 'Selesai';
    case 'cancelled':
    case 'canceled':
    case 'failed':
    case 'dibatalkan':
      return 'Dibatalkan';
    case 'refunded':
    case 'dikembalikan':
      return 'Dikembalikan';
    default:
      return 'Menunggu';
  }
};

const getStatusBadge = (status: BookingStatusLabel) => {
  switch (status) {
    case 'Disetujui':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Menunggu':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Dalam Perjalanan':
      return 'bg-blue-50 text-[#0A64BC] border-blue-200';
    case 'Selesai':
      return 'bg-gray-100 text-gray-700 border-gray-200';
    case 'Dibatalkan':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'Dikembalikan':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
};

const PrivateBookingView = () => {
  const router = useRouter();

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('Semua Tujuan');
  const [selectedStatus, setSelectedStatus] = useState('Semua Status');
  const [filterDate, setFilterDate] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('admin_token');

      if (!token) {
        throw new Error('Token admin tidak ditemukan. Silakan login kembali.');
      }

      const response = await fetch(`${API_URL}/api/private-trips/bookings`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || result?.success !== true) {
        throw new Error(
          result?.message ||
            `Gagal mengambil data booking Private Trip (HTTP ${response.status}).`
        );
      }

      if (!Array.isArray(result.data)) {
        throw new Error('Format data booking dari server tidak sesuai.');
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

  const cityOptions = Array.from(
    new Set(
      bookings
        .map((item) => item.city_name)
        .filter((city): city is string => Boolean(city && city.trim()))
    )
  );

  const filteredBookings = bookings.filter((item) => {
    const keyword = searchQuery.toLowerCase();
    const mappedStatus = mapBookingStatus(item.booking_status, item.payment_status);

    const matchQuery =
      String(item.booking_code || '').toLowerCase().includes(keyword) ||
      String(item.customer_name || '').toLowerCase().includes(keyword) ||
      String(item.customer_phone || '').toLowerCase().includes(keyword) ||
      String(item.contact_name || '').toLowerCase().includes(keyword) ||
      String(item.contact_phone || '').toLowerCase().includes(keyword) ||
      String(item.city_name || '').toLowerCase().includes(keyword);

    const matchCity =
      selectedCity === 'Semua Tujuan' || item.city_name === selectedCity;

    const matchStatus =
      selectedStatus === 'Semua Status' || mappedStatus === selectedStatus;

    const matchDate =
      !filterDate || toIsoDateLocal(item.pickup_date) === filterDate;

    return matchQuery && matchCity && matchStatus && matchDate;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCity, selectedStatus, filterDate]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const indexOfLastItem = safePage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const displayedBookings = filteredBookings.slice(indexOfFirstItem, indexOfLastItem);

  const openDetail = (bookingCode: string) => {
    if (!bookingCode || !bookingCode.trim()) {
      setError('Kode booking tidak tersedia.');
      return;
    }

    router.push(`/private-trip/bookings/${encodeURIComponent(bookingCode.trim())}`);
  };

  const hasActiveFilter =
    searchQuery ||
    selectedCity !== 'Semua Tujuan' ||
    selectedStatus !== 'Semua Status' ||
    filterDate;

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">
          Private Trip Bookings
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Kelola seluruh pesanan dan jadwal perjalanan Private Trip.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="h-[40px] text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] text-gray-700 cursor-pointer"
          />

          <select
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="h-[40px] max-w-[210px] truncate text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] text-gray-700 cursor-pointer"
          >
            <option value="Semua Tujuan">Semua Tujuan</option>
            {cityOptions.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-[40px] text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] text-gray-700 cursor-pointer"
          >
            <option value="Semua Status">Semua Status</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Menunggu">Menunggu</option>
            <option value="Dalam Perjalanan">Dalam Perjalanan</option>
            <option value="Selesai">Selesai</option>
            <option value="Dibatalkan">Dibatalkan</option>
            <option value="Dikembalikan">Dikembalikan</option>
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCity('Semua Tujuan');
                setSelectedStatus('Semua Status');
                setFilterDate('');
              }}
              className="h-[40px] px-3 text-xs text-red-600 hover:bg-red-50 rounded-xl font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode booking, pelanggan, kota..."
            className="h-[40px] w-full text-xs pl-9 pr-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] focus:ring-2 focus:ring-blue-100 text-gray-700 transition"
          />
        </div>
      </div>

      {/* Tabel Data Booking Private Trip (10 data per halaman) */}
      <div className="w-full bg-white border border-gray-100 shadow-sm rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
            <thead className="border-b border-gray-100 text-xs font-bold text-gray-900 bg-white uppercase">
              <tr>
                <th className="py-3.5 px-4 text-center w-14">NO</th>
                <th className="py-3.5 px-4">KODE BOOKING</th>
                <th className="py-3.5 px-4">PELANGGAN</th>
                <th className="py-3.5 px-4">TUJUAN</th>
                <th className="py-3.5 px-4">PENJEMPUTAN</th>
                <th className="py-3.5 px-4">TOTAL</th>
                <th className="py-3.5 px-4 text-center">STATUS</th>
                <th className="py-3.5 px-4 text-center w-24">DETAIL</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 text-xs text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    Memuat data booking Private Trip...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-red-500">
                    {error}
                  </td>
                </tr>
              ) : displayedBookings.length > 0 ? (
                displayedBookings.map((item, index) => {
                  const statusLabel = mapBookingStatus(
                    item.booking_status,
                    item.payment_status
                  );

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/60 transition">
                      <td className="px-4 py-3.5 text-center text-gray-400 font-medium">
                        {indexOfFirstItem + index + 1}
                      </td>

                      <td className="px-4 py-3.5 font-bold text-[#0A64BC]">
                        {item.booking_code}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-gray-800">
                          {item.customer_name || item.contact_name || '-'}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {item.customer_phone || item.contact_phone || '-'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-gray-700 font-medium">
                        {item.city_name || '-'}
                      </td>

                      <td className="px-4 py-3.5 text-gray-600">
                        <p className="font-medium text-gray-700">
                          {formatDate(item.pickup_date)}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {item.pickup_time || '-'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 font-bold text-gray-800">
                        {formatRupiah(item.total_amount)}
                      </td>

                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold border ${getStatusBadge(
                            statusLabel
                          )}`}
                        >
                          {statusLabel}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          title="Lihat Detail Booking"
                          onClick={() => openDetail(item.booking_code)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-blue-50 hover:bg-[#0A64BC] text-[#0A64BC] hover:text-white transition cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400 font-medium">
                    {bookings.length === 0
                      ? 'Belum ada data booking Private Trip.'
                      : 'Tidak ada data booking yang sesuai dengan filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination (10 data per halaman) */}
        {!loading && !error && filteredBookings.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-5 py-3.5 border-t border-gray-100 gap-3 text-xs text-gray-500 bg-white">
            <div>
              Menampilkan{' '}
              <span className="font-semibold text-gray-800">{indexOfFirstItem + 1}</span>{' '}
              sampai{' '}
              <span className="font-semibold text-gray-800">
                {Math.min(indexOfLastItem, filteredBookings.length)}
              </span>{' '}
              dari{' '}
              <span className="font-semibold text-gray-800">{filteredBookings.length}</span>{' '}
              data booking
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={safePage === 1}
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1 font-semibold"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelumnya
              </button>

              <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">
                {safePage} / {totalPages}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={safePage === totalPages}
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1 font-semibold"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PrivateBookingView;