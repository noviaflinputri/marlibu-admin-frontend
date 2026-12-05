'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, ChevronLeft, ChevronRight, Search, RotateCcw } from 'lucide-react';

export interface BookingItem {
  no: number;
  kodeBooking: string;
  namaPelanggan: string;
  rute: string;
  tanggalBerangkat: string;
  rawDate: string;
  status:
    | 'Disetujui'
    | 'Menunggu'
    | 'Dalam Perjalanan'
    | 'Selesai'
    | 'Dibatalkan'
    | 'Dikembalikan';
  jumlahKursi?: number;
  totalHarga?: string;
}

interface BookingApi {
  id: number;
  booking_code: string;
  booking_datetime: string;
  passenger_count: number;
  total_amount: number | string;
  booking_status: string;
  payment_status?: string | null;
  customer_name: string | null;
  origin_city: string | null;
  destination_city: string | null;
  departure_datetime: string | null;
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001').replace(/\/$/, '');

const mapBookingStatus = (
  status?: string | null,
  paymentStatus?: string | null
): BookingItem['status'] => {
  const pay = String(paymentStatus || '').trim().toLowerCase();
  if (['verified', 'disetujui', 'approved', 'paid', 'lunas'].includes(pay)) {
    return 'Disetujui';
  }

  switch (String(status || '').trim().toLowerCase()) {
    case 'verified':
    case 'disetujui':
    case 'approved':
    case 'confirmed':
      return 'Disetujui';
    case 'pending':
    case 'menunggu':
      return 'Menunggu';
    case 'on_trip':
    case 'in_progress':
    case 'dalam perjalanan':
      return 'Dalam Perjalanan';
    case 'cancelled':
    case 'canceled':
    case 'dibatalkan':
      return 'Dibatalkan';
    case 'completed':
    case 'selesai':
      return 'Selesai';
    case 'refunded':
    case 'dikembalikan':
      return 'Dikembalikan';
    default:
      return 'Menunggu';
  }
};

const formatRupiah = (value: number | string) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatTanggal = (raw: string | null) => {
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const cleanRouteText = (origin: string | null, destination: string | null) => {
  const o = (origin || '').trim();
  const d = (destination || '').trim();
  if (!o || !d || o === '-' || d === '-' || /^https?:\/\//i.test(o) || /^https?:\/\//i.test(d)) {
    return '-';
  }
  return `${o} - ${d}`;
};

const mapBookingData = (booking: BookingApi, index: number): BookingItem => ({
  no: index + 1,
  kodeBooking: booking.booking_code,
  namaPelanggan: booking.customer_name || '-',
  rute: cleanRouteText(booking.origin_city, booking.destination_city),
  tanggalBerangkat: formatTanggal(booking.departure_datetime),
  rawDate: booking.departure_datetime ? String(booking.departure_datetime).slice(0, 10) : '',
  status: mapBookingStatus(booking.booking_status, booking.payment_status),
  jumlahKursi: booking.passenger_count,
  totalHarga: formatRupiah(booking.total_amount),
});

export default function BookingView() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRute, setSelectedRute] = useState('Semua Rute');
  const [selectedStatus, setSelectedStatus] = useState('Semua Status');
  const [filterDate, setFilterDate] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        setIsLoading(true);
        setErrorMessage('');

        const token = localStorage.getItem('admin_token');
        if (!token) {
          throw new Error('Token login tidak ditemukan. Silakan login kembali.');
        }

        const response = await fetch(`${API_URL}/api/bookings`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        });

        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Gagal mengambil data booking.');
        }

        const rawList: BookingApi[] = result.data || [];
        // Filter agar data Private Trip (PRV-...) tidak tercampur ke tabel Regular Bookings
        const regularOnly = rawList.filter(
          (item) => !String(item.booking_code || '').toUpperCase().startsWith('PRV')
        );

        setBookings(regularOnly.map(mapBookingData));
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Terjadi kesalahan saat mengambil data booking.'
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchBookings();
  }, []);

  const ruteOptions = Array.from(
    new Set(bookings.map((item) => item.rute).filter((r) => r && r !== '-'))
  );

  const filteredBookings = bookings.filter((item) => {
    const q = searchQuery.toLowerCase();
    const matchQuery =
      item.kodeBooking.toLowerCase().includes(q) ||
      item.namaPelanggan.toLowerCase().includes(q) ||
      item.rute.toLowerCase().includes(q);
    const matchRute = selectedRute === 'Semua Rute' || item.rute === selectedRute;
    const matchStatus = selectedStatus === 'Semua Status' || item.status === selectedStatus;
    const matchDate = !filterDate || item.rawDate === filterDate;

    return matchQuery && matchRute && matchStatus && matchDate;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedRute, selectedStatus, filterDate]);

  const totalPages = Math.ceil(filteredBookings.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentBookings = filteredBookings.slice(indexOfFirstItem, indexOfLastItem);

  const getStatusBadge = (status: BookingItem['status']) => {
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

  const hasActiveFilter =
    searchQuery ||
    selectedRute !== 'Semua Rute' ||
    selectedStatus !== 'Semua Status' ||
    filterDate;

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">
          Regular Bookings
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Kelola dan pantau semua pesanan travel regular.
        </p>
      </div>

      {/* Filter & Search Bar (Satu Baris Rapi) */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="h-[40px] text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] text-gray-700 cursor-pointer"
          />

          <select
            value={selectedRute}
            onChange={(e) => setSelectedRute(e.target.value)}
            className="h-[40px] max-w-[210px] truncate text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] text-gray-700 cursor-pointer"
          >
            <option value="Semua Rute">Semua Rute</option>
            {ruteOptions.map((rute) => (
              <option key={rute} value={rute}>
                {rute}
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
                setSelectedRute('Semua Rute');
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
            placeholder="Cari kode booking, nama, rute..."
            className="h-[40px] w-full text-xs pl-9 pr-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] focus:ring-2 focus:ring-blue-100 text-gray-700 transition"
          />
        </div>
      </div>

      {/* Tabel Data Booking */}
      <div className="w-full bg-white border border-gray-100 shadow-sm rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
            <thead className="border-b border-gray-100 text-xs font-bold text-gray-900 bg-white uppercase">
              <tr>
                <th className="py-3.5 px-4 text-center w-14">NO</th>
                <th className="py-3.5 px-4">KODE BOOKING</th>
                <th className="py-3.5 px-4">NAMA PELANGGAN</th>
                <th className="py-3.5 px-4">RUTE</th>
                <th className="py-3.5 px-4">TANGGAL BERANGKAT</th>
                <th className="py-3.5 px-4 text-center">STATUS</th>
                <th className="py-3.5 px-4 text-center w-24">DETAIL</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 text-xs text-gray-700 bg-white">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    Sedang mengambil data booking...
                  </td>
                </tr>
              ) : errorMessage ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-red-500">
                    {errorMessage}
                  </td>
                </tr>
              ) : currentBookings.length > 0 ? (
                currentBookings.map((item, index) => (
                  <tr key={item.kodeBooking} className="hover:bg-gray-50/60 transition">
                    <td className="px-4 py-3.5 text-center text-gray-400 font-medium">
                      {indexOfFirstItem + index + 1}
                    </td>

                    <td className="px-4 py-3.5 font-bold text-[#0A64BC]">
                      {item.kodeBooking}
                    </td>

                    <td className="px-4 py-3.5 font-semibold text-gray-800">
                      {item.namaPelanggan}
                    </td>

                    <td className="px-4 py-3.5 text-gray-700 font-medium">
                      {item.rute}
                    </td>

                    <td className="px-4 py-3.5 text-gray-600">
                      {item.tanggalBerangkat}
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold border ${getStatusBadge(
                          item.status
                        )}`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <Link
                        href={`/booking/${item.kodeBooking}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-blue-50 hover:bg-[#0A64BC] text-[#0A64BC] hover:text-white transition"
                        title="Lihat Detail Booking"
                      >
                        <FileText className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400 font-medium">
                    {bookings.length === 0
                      ? 'Belum ada data regular booking.'
                      : 'Tidak ada data booking yang sesuai dengan filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        {!isLoading && !errorMessage && filteredBookings.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-5 py-3.5 border-t border-gray-100 gap-3 text-xs text-gray-500 bg-white">
            <div>
              Menampilkan{' '}
              <span className="font-semibold text-gray-800">{indexOfFirstItem + 1}</span> sampai{' '}
              <span className="font-semibold text-gray-800">
                {Math.min(indexOfLastItem, filteredBookings.length)}
              </span>{' '}
              dari <span className="font-semibold text-gray-800">{filteredBookings.length}</span> data booking
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1 font-semibold"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelumnya
              </button>

              <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">
                {currentPage} / {totalPages}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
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
}