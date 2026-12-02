'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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

const PrivateBookingView = () => {
  const router = useRouter();

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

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

  // Navigasi menggunakan booking_code, bukan ID database.
  const openDetail = (bookingCode: string) => {
    if (!bookingCode || !bookingCode.trim()) {
      setError('Kode booking tidak tersedia.');
      return;
    }

    router.push(
      `/private-trip/bookings/${encodeURIComponent(bookingCode.trim())}`
    );
  };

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
                            onClick={() => openDetail(item.booking_code)}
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
    </div>
  );
};

export default PrivateBookingView;