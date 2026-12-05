'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  FileText,
  Trash2,
  X,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Users,
  UserCheck,
  Ticket,
  Mail,
  Phone,
} from 'lucide-react';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001').replace(/\/+$/, '');

interface BookingHistory {
  idBooking: string;
  rute: string;
  tanggal: string;
  totalHarga: number;
  status: 'Selesai' | 'Proses' | 'Dibatalkan';
}

interface CustomerItem {
  id: string;
  nama: string;
  email: string;
  telepon: string;
  totalBooking: number;
  riwayatBooking: BookingHistory[];
}

async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}/api${endpoint}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Request gagal. HTTP ${response.status}`);
  }
  return result.data;
}

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0 || name === '-') return 'PL';
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function CustomerTable() {
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [bookingFilter, setBookingFilter] = useState<'all' | 'active' | 'none'>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerItem | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<CustomerItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 10;

  const fetchCustomers = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage('');
      const data = await apiRequest<any[]>('/customers');

      setCustomers(
        data.map((c: any) => ({
          id: String(c.id),
          nama: c.nama || '-',
          email: c.email || '-',
          telepon: c.telepon || '-',
          totalBooking: Number(c.totalBooking ?? 0),
          riwayatBooking: Array.isArray(c.riwayatBooking)
            ? c.riwayatBooking.map((b: any) => ({
                idBooking: b.idBooking,
                rute: b.rute || '-',
                tanggal: b.tanggal || '-',
                totalHarga: Number(b.totalHarga || 0),
                status: b.status || 'Proses',
              }))
            : [],
        }))
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal mengambil data pelanggan');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const stats = useMemo(() => {
    const active = customers.filter((c) => c.totalBooking > 0).length;
    const totalTickets = customers.reduce((sum, c) => sum + c.totalBooking, 0);
    return { total: customers.length, active, totalTickets };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const keyword = searchTerm.toLowerCase();
    return customers.filter((item) => {
      const matchSearch =
        item.nama.toLowerCase().includes(keyword) ||
        item.email.toLowerCase().includes(keyword) ||
        item.telepon.toLowerCase().includes(keyword);

      if (!matchSearch) return false;
      if (bookingFilter === 'active') return item.totalBooking > 0;
      if (bookingFilter === 'none') return item.totalBooking === 0;
      return true;
    });
  }, [customers, searchTerm, bookingFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, bookingFilter]);

  const totalPages = Math.ceil(filteredCustomers.length / itemsPerPage) || 1;
  const startIdx = (currentPage - 1) * itemsPerPage;
  const currentCustomers = filteredCustomers.slice(startIdx, startIdx + itemsPerPage);

  const handleDeleteConfirmed = async () => {
    if (!customerToDelete) return;
    try {
      setSaving(true);
      setErrorMessage('');
      await apiRequest(`/customers/${customerToDelete.id}`, { method: 'DELETE' });
      setCustomerToDelete(null);
      setSelectedCustomer(null);
      await fetchCustomers();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menghapus pelanggan');
    } finally {
      setSaving(false);
    }
  };

  const bookingStatusBadge = (status: string) => {
    if (status === 'Selesai') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Proses') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-red-50 text-red-700 border-red-200';
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      {/* HEADER */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Customers</h1>
        <p className="text-xs text-gray-500 mt-1">
          Kelola data akun pelanggan dan pantau riwayat pemesanan perjalanan.
        </p>
      </div>

      {/* KPI RINGKASAN */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-500">Total Pelanggan</p>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800">
              {loading ? '...' : stats.total.toLocaleString('id-ID')}
            </h2>
            <p className="text-[11px] text-gray-400">Akun terdaftar di sistem</p>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50 text-[#0A64BC]">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-500">Pelanggan Aktif</p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0A64BC]">
              {loading ? '...' : stats.active.toLocaleString('id-ID')}
            </h2>
            <p className="text-[11px] text-gray-400">Memiliki riwayat pemesanan</p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <UserCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-500">Total Transaksi</p>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800">
              {loading ? '...' : `${stats.totalTickets.toLocaleString('id-ID')} Booking`}
            </h2>
            <p className="text-[11px] text-gray-400">Akumulasi pemesanan seluruh akun</p>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
            <Ticket className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* SEARCH & FILTER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-[360px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Cari nama, email, atau nomor telepon..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-[42px] bg-white text-xs border border-gray-200 rounded-xl pl-10 pr-4 text-gray-700 outline-none focus:border-[#0A64BC] focus:ring-2 focus:ring-blue-100 transition"
          />
        </div>

        <div className="inline-flex items-center bg-gray-50 p-1 rounded-xl border border-gray-100 self-start sm:self-auto">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'active', label: 'Pernah Booking' },
            { key: 'none', label: 'Belum Booking' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setBookingFilter(tab.key as 'all' | 'active' | 'none')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                bookingFilter === tab.key
                  ? 'bg-white text-[#0A64BC] shadow-2xs'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TABEL PELANGGAN */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs whitespace-nowrap">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className="py-3.5 px-4 w-14 text-center text-gray-900 font-bold uppercase">NO</th>
                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">PELANGGAN</th>
                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">KONTAK</th>
                <th className="py-3.5 px-4 text-center text-gray-900 font-bold uppercase">TOTAL BOOKING</th>
                <th className="py-3.5 px-4 text-center w-28 text-gray-900 font-bold uppercase">AKSI</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-400">
                    Memuat data pelanggan...
                  </td>
                </tr>
              ) : errorMessage ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-red-500">
                    {errorMessage}
                  </td>
                </tr>
              ) : currentCustomers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-400">
                    {customers.length === 0
                      ? 'Belum ada data pelanggan.'
                      : 'Tidak ada data pelanggan yang sesuai filter.'}
                  </td>
                </tr>
              ) : (
                currentCustomers.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition">
                    <td className="py-3.5 px-4 text-center text-gray-400 font-medium">
                      {startIdx + idx + 1}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-blue-50 text-[#0A64BC] font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(item.nama)}
                        </div>
                        <div>
                          <p className="font-bold text-gray-800">{item.nama}</p>
                          <p className="text-[11px] text-gray-400">{item.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-gray-700 font-medium">
                      {item.telepon !== '-' ? (
                        item.telepon
                      ) : (
                        <span className="text-gray-400 italic font-normal">Belum diisi</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          item.totalBooking > 0
                            ? 'bg-blue-50 text-[#0A64BC] border-blue-100'
                            : 'bg-gray-50 text-gray-500 border-gray-200'
                        }`}
                      >
                        {item.totalBooking} Booking
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomer(item)}
                          title="Detail Pelanggan"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-blue-50 hover:bg-[#0A64BC] text-[#0A64BC] hover:text-white transition cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setCustomerToDelete(item)}
                          title="Hapus Pelanggan"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-red-50 hover:bg-red-600 text-red-500 hover:text-white transition cursor-pointer"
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

        {/* FOOTER PAGINATION */}
        {!loading && !errorMessage && filteredCustomers.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-gray-100 gap-3 text-xs text-gray-500">
            <div>
              Menampilkan <span className="font-semibold text-gray-800">{startIdx + 1}</span> sampai{' '}
              <span className="font-semibold text-gray-800">
                {Math.min(startIdx + itemsPerPage, filteredCustomers.length)}
              </span>{' '}
              dari <span className="font-semibold text-gray-800">{filteredCustomers.length}</span> pelanggan
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelumnya
              </button>

              <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">
                {currentPage} / {totalPages}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL DETAIL PELANGGAN */}
      {selectedCustomer && (
        <div
          onClick={() => setSelectedCustomer(null)}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#F8FAFC] rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 bg-white border-b border-slate-200/80 flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#0A64BC] tracking-tight">
                  Detail Pelanggan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Informasi profil akun dan riwayat pemesanan perjalanan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-2 hover:bg-slate-100 rounded-xl cursor-pointer text-slate-400 hover:text-slate-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs">
              {/* KARTU PROFIL */}
              <div className="bg-white border border-slate-200/80 p-5 rounded-xl shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-blue-50 text-[#0A64BC] font-bold text-sm flex items-center justify-center shrink-0">
                    {getInitials(selectedCustomer.nama)}
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-slate-900 text-sm">{selectedCustomer.nama}</h4>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        {selectedCustomer.email}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {selectedCustomer.telepon}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-blue-50/70 border border-blue-100 px-3.5 py-2 rounded-xl text-left sm:text-right shrink-0">
                  <p className="text-[10px] font-medium text-slate-500">Total Pemesanan</p>
                  <p className="text-sm font-bold text-[#0A64BC]">
                    {selectedCustomer.totalBooking} Tiket
                  </p>
                </div>
              </div>

              {/* RIWAYAT BOOKING */}
              <div className="bg-white border border-slate-200/80 p-5 rounded-xl shadow-2xs space-y-3">
                <h4 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Riwayat Booking Tiket
                </h4>

                {selectedCustomer.riwayatBooking.length > 0 ? (
                  <div className="space-y-2.5">
                    {selectedCustomer.riwayatBooking.map((booking) => (
                      <div
                        key={booking.idBooking}
                        className="border border-slate-200/80 bg-slate-50/50 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[#0A64BC]">{booking.idBooking}</span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${bookingStatusBadge(
                                booking.status
                              )}`}
                            >
                              {booking.status === 'Selesai' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : booking.status === 'Proses' ? (
                                <Clock className="w-3 h-3" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              {booking.status}
                            </span>
                          </div>

                          <p className="font-bold text-slate-800">{booking.rute}</p>
                          <p className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Tanggal: {booking.tanggal}
                          </p>
                        </div>

                        <div className="text-right flex sm:flex-col justify-between items-center sm:items-end w-full sm:w-auto border-t sm:border-0 pt-2 sm:pt-0">
                          <span className="text-[11px] text-slate-400">Total Harga</span>
                          <span className="font-bold text-slate-800">
                            Rp {Number(booking.totalHarga || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 bg-slate-50 rounded-xl text-slate-400 border border-dashed border-slate-200">
                    Pelanggan ini belum memiliki riwayat booking.
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-white border-t border-slate-200/80 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="px-5 py-2 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-xl font-semibold text-xs cursor-pointer transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS */}
      {customerToDelete && (
        <div
          onClick={() => !saving && setCustomerToDelete(null)}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white p-6 sm:p-7 rounded-2xl w-full max-w-sm text-center space-y-4 shadow-2xl border border-slate-100"
          >
            <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto text-red-500">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-gray-800">Hapus Data Pelanggan?</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                Apakah Anda yakin ingin menghapus pelanggan{' '}
                <strong className="text-gray-800">{customerToDelete.nama}</strong> dari daftar pelanggan?
              </p>
            </div>

            {errorMessage && <p className="text-xs text-red-500">{errorMessage}</p>}

            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setCustomerToDelete(null);
                  setErrorMessage('');
                }}
                className="w-full py-2.5 border border-gray-200 text-gray-600 rounded-xl text-xs font-semibold cursor-pointer hover:bg-gray-50 disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteConfirmed}
                className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}