'use client';

import React, { useState, useEffect } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  X,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Wallet,
  RotateCcw,
  Mail,
  Phone,
  Calendar,
  ShieldCheck,
} from 'lucide-react';

interface RefundItem {
  id: string;
  idBooking: string;
  nama: string;
  bank: string;
  rekening: string;
  email: string;
  telepon: string;
  tglPengajuan: string;
  alasan: string;
  catatan: string;
  hargaAsli: number;
  potongan: number;
  nominalRefund: number;
  status: 'Proses' | 'Selesai' | 'Ditolak';
}

export default function RefundView() {
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Semua Status');
  const [selectedRefund, setSelectedRefund] = useState<RefundItem | null>(null);
  const [copied, setCopied] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const fetchRefunds = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/refunds`);
      const result = await res.json();

      if (result.success && Array.isArray(result.data)) {
        setRefunds(
          result.data.map((item: any) => ({
            id: item.id.toString(),
            idBooking: item.booking_code || `TRV00${item.booking_id || '1'}`,
            nama: item.bank_account_name || 'Tanpa Nama',
            bank: item.bank_name || '-',
            rekening: item.bank_account_number || '-',
            email: item.email || 'penumpang@email.com',
            telepon: item.telepon || '08123456789',
            tglPengajuan: item.created_at
              ? new Date(item.created_at).toLocaleString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Baru saja',
            alasan: item.reason || '-',
            catatan: item.admin_note || 'Tidak ada catatan khusus.',
            hargaAsli: Number(item.requested_amount) || 0,
            potongan: Number(item.deduction_amount) || 0,
            nominalRefund: Number(item.refund_amount) || 0,
            status:
              item.status === 'pending'
                ? 'Proses'
                : item.status === 'approved'
                  ? 'Selesai'
                  : 'Ditolak',
          }))
        );
      }
    } catch (err) {
      console.error('Gagal mengambil data refund:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRefunds();
  }, []);

  const filteredRefunds = refunds.filter((item) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      item.idBooking.toLowerCase().includes(q) ||
      item.nama.toLowerCase().includes(q) ||
      item.bank.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'Semua Status' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  const totalPages = Math.ceil(filteredRefunds.length / itemsPerPage) || 1;
  const startIdx = (currentPage - 1) * itemsPerPage;
  const currentRefunds = filteredRefunds.slice(startIdx, startIdx + itemsPerPage);

  const handleCopyRekening = (rekening: string) => {
    navigator.clipboard.writeText(rekening);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleUpdateStatus = async (id: string, newStatus: 'Selesai' | 'Ditolak') => {
    const backendStatus = newStatus === 'Selesai' ? 'approved' : 'rejected';
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/refunds/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: backendStatus }),
      });
      const result = await res.json();
      if (res.ok && result.success) {
        setRefunds(refunds.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));
        setSelectedRefund(null);
      } else {
        alert('Gagal memperbarui status: ' + (result.message || 'Kesalahan pada server'));
      }
    } catch (err) {
      console.error('Error:', err);
      alert('Terjadi kesalahan koneksi ke server.');
    }
  };

  const pendingCount = refunds.filter((i) => i.status === 'Proses').length;
  const completedCount = refunds.filter((i) => i.status === 'Selesai').length;
  const totalRefundNominal = refunds.reduce((acc, curr) => acc + curr.nominalRefund, 0);
  const hasFilter = searchTerm !== '' || statusFilter !== 'Semua Status';

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Refunds</h1>
          <p className="text-xs text-gray-500 mt-1">
            Kelola pengajuan pengembalian dana tiket penumpang (potongan kebijakan 25%).
          </p>
        </div>

        <div className="inline-flex items-center gap-2.5 bg-blue-50/70 border border-blue-100 px-3.5 py-2 rounded-xl self-start sm:self-auto">
          <ShieldCheck className="w-4 h-4 text-[#0A64BC] shrink-0" />
          <div className="text-xs">
            <span className="text-gray-500">Kebijakan Refund: </span>
            <span className="font-bold text-[#0A64BC]">Hak Penumpang 75%</span>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-500">Total Pengajuan</p>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800">{refunds.length}</h2>
            <p className="text-[11px] text-gray-400">Pengajuan tercatat</p>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50 text-[#0A64BC]">
            <FileText className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-500">Perlu Diproses</p>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800">{pendingCount}</h2>
            <p className="text-[11px] text-gray-400">Menunggu respon admin</p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-gray-500">Total Nominal Refund</p>
            <h2 className="text-lg sm:text-xl font-bold text-[#0A64BC] whitespace-nowrap">
              Rp {totalRefundNominal.toLocaleString('id-ID')}
            </h2>
            <p className="text-[11px] text-gray-400">Hak refund keseluruhan (75%)</p>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-500">Selesai Transaksi</p>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800">{completedCount}</h2>
            <p className="text-[11px] text-gray-400">Dana telah dikirimkan</p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-[40px] text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] text-gray-700 cursor-pointer"
          >
            <option value="Semua Status">Semua Status</option>
            <option value="Proses">Proses</option>
            <option value="Selesai">Selesai</option>
            <option value="Ditolak">Ditolak</option>
          </select>

          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('Semua Status');
              }}
              className="h-[40px] px-3 text-xs text-red-600 hover:bg-red-50 rounded-xl font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="Cari kode booking, nama, bank..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-[40px] w-full text-xs pl-9 pr-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#0A64BC] focus:ring-2 focus:ring-blue-100 text-gray-700 transition"
          />
        </div>
      </div>

      {/* Tabel Data Refund */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className="py-3.5 px-4 w-14 text-center text-gray-900 font-bold uppercase">NO</th>
                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">KODE BOOKING</th>
                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">NAMA PENUMPANG</th>
                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">NOMINAL REFUND (75%)</th>
                <th className="py-3.5 px-4 text-center text-gray-900 font-bold uppercase">STATUS</th>
                <th className="py-3.5 px-4 text-center w-24 text-gray-900 font-bold uppercase">DETAIL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    Memuat data pengajuan refund...
                  </td>
                </tr>
              ) : currentRefunds.length > 0 ? (
                currentRefunds.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition">
                    <td className="py-3.5 px-4 text-center text-gray-400 font-medium">
                      {startIdx + idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#0A64BC]">{item.idBooking}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-gray-800">{item.nama}</p>
                      <p className="text-[11px] text-gray-400">{item.bank}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-gray-800">
                        Rp {item.nominalRefund.toLocaleString('id-ID')}
                      </p>
                      <p className="text-[11px] text-gray-400 line-through">
                        Rp {item.hargaAsli.toLocaleString('id-ID')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold border ${
                          item.status === 'Proses'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : item.status === 'Selesai'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {item.status === 'Proses' && <Clock className="w-3 h-3" />}
                        {item.status === 'Selesai' && <CheckCircle2 className="w-3 h-3" />}
                        {item.status === 'Ditolak' && <XCircle className="w-3 h-3" />}
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedRefund(item)}
                        title="Lihat Detail Refund"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-blue-50 hover:bg-[#0A64BC] text-[#0A64BC] hover:text-white transition cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    {refunds.length === 0
                      ? 'Belum ada data pengajuan refund.'
                      : 'Tidak ada data refund yang sesuai dengan filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        {!loading && filteredRefunds.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-5 py-3.5 border-t border-gray-100 gap-3 text-xs text-gray-500">
            <div>
              Menampilkan <span className="font-semibold text-gray-800">{startIdx + 1}</span> sampai{' '}
              <span className="font-semibold text-gray-800">
                {Math.min(startIdx + itemsPerPage, filteredRefunds.length)}
              </span>{' '}
              dari <span className="font-semibold text-gray-800">{filteredRefunds.length}</span> data refund
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-semibold cursor-pointer transition"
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
                className="px-3 py-1.5 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-semibold cursor-pointer transition"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Detail Refund */}
      {selectedRefund && (
        <div
          onClick={() => setSelectedRefund(null)}
          className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#F8FAFC] rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="bg-white border-b border-slate-200/80 px-6 py-4 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-[#0A64BC] tracking-tight">
                  Detail Rincian Refund ({selectedRefund.idBooking})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verifikasi pengajuan pengembalian dana penumpang.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRefund(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto text-xs">
              {/* Info Penumpang */}
              <div className="bg-white border border-slate-200/80 p-4 rounded-xl shadow-2xs space-y-2.5">
                <div className="flex justify-between items-center gap-2">
                  <p className="text-[11px] font-semibold text-slate-400">Informasi Penumpang</p>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      selectedRefund.status === 'Proses'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : selectedRefund.status === 'Selesai'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {selectedRefund.status === 'Proses' ? 'Menunggu Proses' : selectedRefund.status}
                  </span>
                </div>

                <h3 className="font-bold text-slate-900 text-sm">{selectedRefund.nama}</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-500 pt-1">
                  <p className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{selectedRefund.email}</span>
                  </p>
                  <p className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{selectedRefund.telepon}</span>
                  </p>
                  <p className="sm:col-span-2 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Diajukan pada {selectedRefund.tglPengajuan}</span>
                  </p>
                </div>
              </div>

              {/* Alasan & Catatan */}
              <div className="bg-white border border-slate-200/80 p-4 rounded-xl shadow-2xs space-y-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-slate-400">Alasan Pengajuan</p>
                  <div className="bg-amber-50/70 border border-amber-100 text-amber-900 px-3.5 py-2.5 rounded-xl font-medium">
                    {selectedRefund.alasan}
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-slate-400">Catatan Tambahan</p>
                  <div className="bg-slate-50 border border-slate-200/80 text-slate-600 px-3.5 py-2.5 rounded-xl">
                    {selectedRefund.catatan}
                  </div>
                </div>
              </div>

              {/* Rincian Pembatalan */}
              <div className="bg-white border border-slate-200/80 p-4 rounded-xl shadow-2xs space-y-2.5">
                <p className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-2">
                  Rincian Perhitungan Dana
                </p>
                <div className="flex justify-between text-slate-600">
                  <span>Total Harga Tiket (100%)</span>
                  <span className="font-semibold text-slate-800">
                    Rp {selectedRefund.hargaAsli.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between text-red-600">
                  <span>Potongan Kebijakan (25%)</span>
                  <span className="font-semibold">
                    - Rp {selectedRefund.potongan.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="border-t border-slate-100 pt-2.5 flex justify-between font-bold text-sm text-[#0A64BC]">
                  <span>Total Hak Refund (75%)</span>
                  <span>Rp {selectedRefund.nominalRefund.toLocaleString('id-ID')}</span>
                </div>
              </div>

              {/* Rekening Tujuan */}
              <div className="bg-emerald-50/50 border border-emerald-200/80 p-4 rounded-xl flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-700">
                    Rekening Tujuan Pengembalian
                  </p>
                  <p className="font-bold text-slate-900 text-sm mt-0.5 truncate">
                    {selectedRefund.bank} - {selectedRefund.rekening}
                  </p>
                  <p className="text-xs text-slate-500">a.n {selectedRefund.nama}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyRekening(selectedRefund.rekening)}
                  className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'Tersalin' : 'Salin No. Rek'}</span>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-white px-6 py-3.5 border-t border-slate-200/80 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setSelectedRefund(null)}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Tutup
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedRefund.id, 'Ditolak')}
                  className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedRefund.id, 'Selesai')}
                  className="px-4 py-2 bg-[#0A64BC] hover:bg-[#08529B] text-white rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Setujui &amp; Transfer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}