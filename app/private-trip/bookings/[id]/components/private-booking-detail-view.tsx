'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft, ExternalLink, Loader2, Send } from 'lucide-react';

interface PrivateBookingDetailProps {
  id?: string;
}

interface BookingDetailData {
  id: number;
  booking_code: string;
  booking_status: string;
  booking_datetime: string;
  passenger_count: number;
  total_amount: number;
  // BARU: rincian promo (opsional agar data lama tetap aman)
  subtotal?: number;
  discount_amount?: number;
  promo_code?: string | null;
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
  payment_code?: string | null;
  payment_method?: string | null;
  notes: string | null;
  pickup_maps_link: string | null;
  transport_id: number;
}

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'
)
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

const formatRupiah = (value: number): string => {
  const num = Number(value || 0);
  return `Rp ${(Number.isFinite(num) ? Math.round(num) : 0).toLocaleString('id-ID')}`;
};

const formatDateId = (raw: string): string => {
  if (!raw || raw === '-') return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;

  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const formatDateTimeId = (raw: string): string => {
  if (!raw || raw === '-') return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;

  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatStatusLabel = (rawStatus: string | null | undefined): string => {
  const s = (rawStatus || '').trim().toLowerCase();
  if (!s) return 'Menunggu';
  if (
    ['verified', 'disetujui', 'approved', 'paid', 'lunas', 'confirmed', 'success', 'selesai'].includes(s)
  ) {
    return 'Disetujui';
  }
  if (['pending', 'menunggu'].includes(s)) {
    return 'Menunggu';
  }
  if (['rejected', 'ditolak', 'cancelled', 'canceled', 'failed', 'dibatalkan'].includes(s)) {
    return 'Ditolak';
  }
  return rawStatus || 'Menunggu';
};

const normalizeHttpUrl = (raw: string | null | undefined): string | null => {
  const t = (raw || '').trim();
  if (!t || t === '-') return null;
  if (/^https?:\/\//i.test(t)) return t;
  if (/^(www\.|maps\.|goo\.gl\/|maps\.app\.goo\.gl\/)/i.test(t)) return `https://${t}`;
  return null;
};

const getAuthToken = (): string => {
  if (typeof window === 'undefined') return '';
  const primary = window.localStorage.getItem('admin_token');
  if (primary?.trim()) return primary.trim().replace(/^Bearer\s+/i, '');

  for (const k of ['token', 'accessToken', 'access_token', 'auth_token', 'jwt']) {
    const val = window.localStorage.getItem(k) || window.sessionStorage.getItem(k);
    if (val?.trim()) return val.trim().replace(/^Bearer\s+/i, '');
  }
  return '';
};

const buildDriverWaUrl = (phoneRaw: string, detail: BookingDetailData): string | null => {
  let digits = phoneRaw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;

  const contactName = detail.contact_name || detail.customer_name || '-';
  const contactPhone = detail.contact_phone || detail.customer_phone || '-';
  const pickupSchedule = [
    formatDateId(detail.pickup_date),
    detail.pickup_time || '',
  ]
    .filter((v) => v && v !== '-')
    .join(', ');

  const message = [
    '*INFO BOOKING PRIVATE TRIP MARLIBU TRAVEL*',
    `Kode: *${detail.booking_code}*`,
    `Pemesan / Kontak: ${contactName} (${contactPhone})`,
    `Kota Tujuan: ${detail.city_name || '-'}`,
    `Destinasi: ${detail.destinations || '-'}`,
    `Jadwal Jemput: ${pickupSchedule || '-'}`,
    `Armada: ${detail.vehicle_name || '-'} (${detail.plate_number || '-'}) | ${detail.passenger_count || 1} Penumpang`,
    `Alamat Jemput: ${detail.pickup_address || '-'}`,
    `Maps Jemput: ${detail.pickup_maps_link || '-'}`,
    ...(detail.notes ? [`Catatan: ${detail.notes}`] : []),
  ].join('\n');

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
};

const renderMapField = (label: string, rawValue: string | null | undefined) => {
  const displayValue = (rawValue || '').trim() || '-';
  const href = normalizeHttpUrl(rawValue);

  return (
    <div className="sm:col-span-2">
      <p className="text-slate-400 font-medium">{label}</p>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[#0A64BC] hover:underline mt-1 break-all"
        >
          <span>{displayValue}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      ) : (
        <p className="font-semibold text-slate-800 mt-1 break-all">{displayValue}</p>
      )}
    </div>
  );
};

export default function PrivateBookingDetailView({ id }: PrivateBookingDetailProps) {
  const params = useParams();
  const routeId =
    id ??
    (typeof params?.id === 'string'
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : '');

  const [detail, setDetail] = useState<BookingDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [driverPhone, setDriverPhone] = useState('');
  const [waError, setWaError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    const cleanCode = decodeURIComponent(String(routeId ?? '')).trim();
    if (!cleanCode) {
      setErrorMsg('Kode booking tidak valid.');
      setLoading(false);
      return;
    }

    try {
      const token = getAuthToken();
      if (!token) {
        throw new Error('Token admin tidak ditemukan. Silakan login kembali.');
      }

      const encodedCode = encodeURIComponent(cleanCode);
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

      if (response.status === 404) {
        throw new Error(`Data booking "${cleanCode}" tidak ditemukan di server.`);
      }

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

      setDetail(result.data as BookingDetailData);
    } catch (err) {
      setDetail(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengambil detail booking.'
      );
    } finally {
      setLoading(false);
    }
  }, [routeId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleSendToDriver = () => {
    if (!detail) return;
    const waUrl = buildDriverWaUrl(driverPhone, detail);
    if (!waUrl) {
      setWaError('Masukkan nomor WhatsApp driver terlebih dahulu.');
      return;
    }
    setWaError(null);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const destinations = String(detail?.destinations || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const rawPaymentStatus = detail?.payment_status || 'pending';
  const paymentStatusLabel = formatStatusLabel(rawPaymentStatus);
  const bookingStatusLabel = formatStatusLabel(detail?.booking_status);

  const isPaid = /disetujui|verified|lunas|paid|confirmed|dikonfirmasi|settlement|completed|success/i.test(
    `${rawPaymentStatus} ${paymentStatusLabel}`
  );
  const isRejected = /ditolak|rejected|cancelled|canceled|failed|dibatalkan/i.test(
    `${rawPaymentStatus} ${paymentStatusLabel}`
  );

  const pickupScheduleText = detail
    ? [formatDateId(detail.pickup_date), detail.pickup_time || '']
        .filter((v) => v && v !== '-')
        .join(', ') || '-'
    : '-';

  // BARU: rincian promo
  const discountAmount = Number(detail?.discount_amount ?? 0);
  const subtotalAmount = Number(
    detail?.subtotal ?? Number(detail?.total_amount ?? 0) + discountAmount
  );

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-[#F8FAFC] min-h-screen">
      {/* Header Halaman */}
      <div className="w-full space-y-0.5">
        <div className="flex items-center gap-2">
          <Link
            href="/private-trip/bookings"
            className="p-1.5 -ml-1.5 text-slate-600 hover:text-[#0A64BC] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
            title="Kembali ke Data Booking Private Trip"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">
            Detail Booking ({detail?.booking_code || decodeURIComponent(String(routeId || ''))})
          </h1>
        </div>
        <p className="text-xs text-slate-500 pl-8">
          Rincian lengkap transaksi pemesanan private trip.
        </p>
      </div>

      {loading && (
        <div className="w-full flex items-center justify-center py-20 text-slate-500 gap-2 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-[#0A64BC]" />
          <span>Memuat data booking dari server...</span>
        </div>
      )}

      {!loading && errorMsg && (
        <div className="w-full bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-xs space-y-2">
          <p className="font-bold">Gagal mengambil data booking</p>
          <p>{errorMsg}</p>
          <button
            type="button"
            onClick={fetchDetail}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold transition cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!loading && !errorMsg && detail && (
        <div className="w-full space-y-6">
          {/* Baris Atas: Informasi Pemesan & Kontak Perjalanan + Ringkasan Pembayaran */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 lg:items-stretch gap-6">
            <div className="w-full lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4 h-full">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Informasi Pemesan &amp; Kontak Perjalanan
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
                <div>
                  <p className="text-slate-400 font-medium">Nama Pelanggan (Akun)</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.customer_name || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">Kode Pelanggan</p>
                  <p className="font-semibold text-slate-800 mt-1 font-mono">
                    {detail.customer_code || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">Nama Kontak Perjalanan</p>
                  <p className="font-bold text-[#0A64BC] mt-1">
                    {detail.contact_name || detail.customer_name || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">No. HP Kontak Perjalanan</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.contact_phone || detail.customer_phone || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">No. Telepon Akun</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.customer_phone || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">Tanggal Transaksi</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {formatDateTimeId(detail.booking_datetime)}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-slate-400 font-medium">Catatan Booking</p>
                  <p className="font-semibold text-slate-800 mt-1 whitespace-pre-wrap">
                    {detail.notes || 'Tidak ada catatan untuk pesanan ini.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="w-full lg:col-span-4 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4 h-full flex flex-col justify-between">
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Ringkasan Pembayaran
                </h2>

                <div className="space-y-3 text-xs">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">Kode Booking</span>
                    <span className="font-semibold text-slate-800 text-right">
                      {detail.booking_code}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">Status Booking</span>
                    <span className="font-semibold text-slate-800">
                      {bookingStatusLabel}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">Paket Tujuan</span>
                    <span className="font-semibold text-slate-800">
                      {detail.city_name || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">Jumlah Penumpang</span>
                    <span className="font-semibold text-slate-800">
                      {detail.passenger_count || 1} Orang
                    </span>
                  </div>

                  {/* BARU: rincian promo, hanya tampil kalau ada diskon */}
                  {discountAmount > 0 && (
                    <>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-slate-500 font-medium">Subtotal</span>
                        <span className="font-semibold text-slate-800">
                          {formatRupiah(subtotalAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-slate-500 font-medium">
                          Diskon{detail.promo_code ? ` (${detail.promo_code})` : ''}
                        </span>
                        <span className="font-semibold text-emerald-600">
                          - {formatRupiah(discountAmount)}
                        </span>
                      </div>
                    </>
                  )}

                  <div className="border-t border-slate-100 pt-3 flex justify-between items-center text-sm font-bold">
                    <span className="text-slate-900">Total Pembayaran</span>
                    <span className="text-[#0A64BC] font-bold">
                      {formatRupiah(detail.total_amount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <span
                  className={`w-full py-2 rounded-lg text-xs font-semibold border block text-center ${
                    isPaid
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isRejected
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  Pembayaran: {paymentStatusLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Baris Bawah: Detail Perjalanan & Penjemputan + Kirim ke Driver */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 lg:items-stretch gap-6">
            <div className="w-full lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4 h-full">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Detail Perjalanan &amp; Penjemputan
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
                <div>
                  <p className="text-slate-400 font-medium">Kota Tujuan</p>
                  <p className="font-bold text-[#0A64BC] mt-1">
                    {detail.city_name || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">Tanggal &amp; Jam Penjemputan</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {pickupScheduleText}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">Armada / Kendaraan</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.vehicle_name || '-'}
                    {detail.vehicle_type ? ` (${detail.vehicle_type})` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-medium">Nomor Polisi &amp; Kapasitas</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.plate_number || '-'} • {detail.capacity ?? '-'} Orang
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-slate-400 font-medium">Destinasi Wisata</p>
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
                    <p className="font-semibold text-slate-800 mt-1">-</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <p className="text-slate-400 font-medium">Alamat Penjemputan</p>
                  <p className="font-semibold text-slate-800 mt-1 leading-relaxed">
                    {detail.pickup_address || '-'}
                  </p>
                </div>

                {renderMapField('Titik Penjemputan (Google Maps)', detail.pickup_maps_link)}
              </div>
            </div>

            <div className="w-full lg:col-span-4 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-3.5 h-full flex flex-col justify-between">
              <div className="space-y-3.5">
                <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Kirim ke Driver
                </h2>

                <div className="space-y-2 text-xs">
                  <label className="text-slate-500 font-medium block">
                    Nomor WhatsApp Driver
                  </label>
                  <input
                    type="tel"
                    value={driverPhone}
                    onChange={(e) => {
                      setDriverPhone(e.target.value);
                      if (waError) setWaError(null);
                    }}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-800 focus:outline-none focus:border-[#0A64BC]"
                  />
                  {waError && <p className="text-red-600 text-[11px]">{waError}</p>}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSendToDriver}
                className="w-full py-2.5 px-4 mt-4 rounded-lg bg-[#0A64BC] hover:bg-[#085198] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kirim ke WA Driver</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}