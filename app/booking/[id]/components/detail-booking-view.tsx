
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ExternalLink, Loader2, Send } from 'lucide-react';

interface DetailBookingProps {
  id: string;
}

interface BookingDetailData {
  bookingCode: string;
  passengerName: string;
  passengerPhone: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  transactionDate: string;
  origin: string;
  destination: string;
  departureSchedule: string;
  vehicleName: string;
  seatsText: string;
  seatCount: number;
  pickupAddress: string;
  pickupUrl: string;
  dropoffUrl: string;
  ticketPrice: number;
  serviceFee: number;
  totalPrice: number;
  paymentCode: string;
  paymentMethod: string;
  paymentStatus: string;
}

type Dict = Record<string, unknown>;

const API_BASE_URL = (() => {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || '';

  if (!raw) return 'http://localhost:5001/api';

  const cleaned = raw
    .replace(/\/+$/, '')
    .replace('localhost:3000', 'localhost:5001');

  return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
})();

const asDict = (v: unknown): Dict =>
  typeof v === 'object' && v !== null ? (v as Dict) : {};

const formatRupiah = (n: number): string =>
  `Rp ${(Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('id-ID')}`;

const formatDateTimeId = (raw: string): string => {
  if (!raw || raw === '-') return '-';

  const d = new Date(raw);

  return Number.isNaN(d.getTime())
    ? raw
    : d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const formatPaymentStatusLabel = (rawStatus: string): string => {
  const s = (rawStatus || '').trim().toLowerCase();

  if (!s) return 'Menunggu';

  if (
    s === 'verified' ||
    s === 'disetujui' ||
    s === 'approved' ||
    s === 'paid' ||
    s === 'lunas' ||
    s === 'confirmed'
  ) {
    return 'Disetujui';
  }

  if (s === 'pending' || s === 'menunggu') return 'Menunggu';

  if (s === 'rejected' || s === 'ditolak') return 'Ditolak';

  return rawStatus;
};

const normalizeHttpUrl = (raw: string): string | null => {
  const t = raw.trim();

  if (!t || t === '-') return null;

  if (/^https?:\/\//i.test(t)) return t;

  if (/^(www\.|maps\.|goo\.gl\/|maps\.app\.goo\.gl\/)/i.test(t)) {
    return `https://${t}`;
  }

  return null;
};

// Membaca notes dan menormalkan nama field.
const parseNotes = (notesRaw: unknown): Record<string, string> => {
  const out: Record<string, string> = {};

  if (typeof notesRaw !== 'string') return out;

  for (const seg of notesRaw.split('|')) {
    const i = seg.indexOf(':');

    if (i > -1) {
      const key = seg
        .slice(0, i)
        .trim()
        .toLowerCase()
        .replace(/[_\s]+/g, ' ');

      const value = seg.slice(i + 1).trim();

      if (key && value) {
        out[key] = value;
      }
    }
  }

  return out;
};

const pickStr = (
  obj: Dict,
  keys: string[],
  fallback = '-'
): string => {
  for (const k of keys) {
    const v = obj[k];

    if (typeof v === 'string' && v.trim()) return v.trim();

    if (typeof v === 'number' && Number.isFinite(v)) {
      return String(v);
    }
  }

  return fallback;
};

// Mengambil alamat hanya jika bukan URL Google Maps.
const pickAddress = (
  obj: Dict,
  keys: string[],
  notes: Record<string, string>
): string => {
  for (const key of keys) {
    const value = obj[key];

    if (typeof value !== 'string' || !value.trim()) continue;

    const cleaned = value.trim();

    // Jangan pernah menggunakan URL sebagai alamat penjemputan.
    if (normalizeHttpUrl(cleaned)) continue;

    return cleaned;
  }

  const noteKeys = [
    'alamat jemput',
    'alamat penjemputan',
    'pickup address',
    'pickup address mobile',
    'alamat',
  ];

  for (const key of noteKeys) {
    const value = notes[key];

    if (value && !normalizeHttpUrl(value)) {
      return value;
    }
  }

  return '-';
};

const pickNum = (
  obj: Dict,
  keys: string[],
  fallback = 0
): number => {
  for (const k of keys) {
    const v = obj[k];

    if (typeof v === 'number' && Number.isFinite(v)) return v;

    if (typeof v === 'string' && v.trim()) {
      const num = Number(v.replace(/[^\d.-]/g, ''));

      if (Number.isFinite(num)) return num;
    }
  }

  return fallback;
};

const formatSeats = (
  rawSeats: unknown,
  fallbackText?: string
): { text: string; count: number } => {
  if (Array.isArray(rawSeats) && rawSeats.length > 0) {
    const list = rawSeats
      .map((s) =>
        typeof s === 'object' && s !== null
          ? pickStr(
              asDict(s),
              ['seat_number', 'seat', 'nomor_kursi'],
              ''
            )
          : String(s).trim()
      )
      .filter(Boolean);

    if (list.length > 0) {
      return {
        text: `Kursi ${list.join(', ')}`,
        count: list.length,
      };
    }
  }

  const textSrc =
    typeof rawSeats === 'string' && rawSeats.trim()
      ? rawSeats.trim()
      : fallbackText?.trim() || '';

  if (!textSrc) return { text: '-', count: 1 };

  const count =
    textSrc.split(',').map((s) => s.trim()).filter(Boolean).length || 1;

  return {
    text: textSrc.toLowerCase().includes('kursi')
      ? textSrc
      : `Kursi ${textSrc}`,
    count,
  };
};

const getAuthToken = (): string => {
  if (typeof window === 'undefined') return '';

  for (const k of [
    'token',
    'accessToken',
    'access_token',
    'auth_token',
    'admin_token',
    'jwt',
  ]) {
    const val =
      window.localStorage.getItem(k) ||
      window.sessionStorage.getItem(k);

    if (val?.trim()) {
      return val.trim().replace(/^Bearer\s+/i, '');
    }
  }

  const cookieMatch = document.cookie.match(
    /(?:^|;\s*)(?:token|accessToken|access_token|admin_token)=([^;]+)/
  );

  return cookieMatch
    ? decodeURIComponent(cookieMatch[1]).trim().replace(/^Bearer\s+/i, '')
    : '';
};

const buildDriverWaUrl = (
  phoneRaw: string,
  detail: BookingDetailData
): string | null => {
  let digits = phoneRaw.replace(/\D/g, '');

  if (!digits) return null;

  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  }

  const message = [
    '*INFO BOOKING MARLIBU TRAVEL*',
    `Kode: *${detail.bookingCode}*`,
    `Penumpang: ${detail.passengerName} (${detail.passengerPhone})`,
    `Rute: ${detail.origin} - ${detail.destination}`,
    `Jadwal: ${detail.departureSchedule}`,
    `Armada: ${detail.vehicleName} | ${detail.seatsText}`,
    `Alamat Jemput: ${detail.pickupAddress}`,
    `Link Maps Jemput: ${detail.pickupUrl}`,
    `Link Maps Antar: ${detail.dropoffUrl}`,
  ].join('\n');

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
};

// Memetakan respons backend ke tampilan Admin.
function mapBookingResponse(
  rawPayload: unknown,
  routeId: string
): BookingDetailData {
  const root = asDict(rawPayload);
  const data = asDict(root.data ?? root);
  const booking = asDict(data.booking ?? data);

  const schedule = asDict(booking.schedule ?? data.schedule);

  const user = asDict(
    booking.user ?? booking.customer ?? data.customer
  );

  const vehicle = asDict(schedule.vehicle ?? booking.vehicle);

  const payment = asDict(booking.payment ?? data.payment);

  const notes = parseNotes(booking.notes ?? data.notes);

  const locPool: Dict = {
    ...schedule,
    ...booking,
  };

  const paymentPool: Dict = {
    ...payment,
    ...booking,
  };

  const customerPool: Dict = {
    ...user,
    ...booking,
    ...data,
  };

  const datePart = pickStr(
    locPool,
    ['departure_date', 'departureDate', 'tanggal_berangkat', 'date'],
    ''
  );

  const timePart = pickStr(
    locPool,
    ['departure_time', 'departureTime', 'jam_berangkat', 'time'],
    ''
  );

  const rawDeparture =
    [datePart, timePart].filter(Boolean).join(', ') ||
    pickStr(locPool, ['departure_datetime'], '-');

  const seatsInfo = formatSeats(
    booking.seats ??
      booking.seat_numbers ??
      booking.selected_seats ??
      booking.seat_number ??
      booking.kursi,
    notes.kursi
  );

  const seatCount = Math.max(
    1,
    pickNum(
      booking,
      ['passenger_count', 'jumlah_penumpang', 'quantity'],
      seatsInfo.count
    )
  );

  const unitPrice = pickNum(
    locPool,
    [
      'ticket_price',
      'price_per_seat',
      'harga_per_kursi',
      'price',
      'harga',
    ],
    0
  );

  const ticketPrice =
    pickNum(
      booking,
      ['subtotal', 'ticket_total', 'total_tiket'],
      0
    ) || unitPrice * seatCount;

  const serviceFee = pickNum(
    booking,
    ['service_fee', 'serviceFee', 'biaya_layanan', 'admin_fee'],
    0
  );

  const totalPrice =
    pickNum(
      paymentPool,
      [
        'payment_amount',
        'amount',
        'total_amount',
        'total_price',
        'totalPrice',
        'total',
      ],
      0
    ) || ticketPrice + serviceFee;

  const customerName = pickStr(
    customerPool,
    [
      'customer_name',
      'customerName',
      'nama_pelanggan',
      'name',
      'full_name',
    ],
    '-'
  );

  const customerPhone = pickStr(
    customerPool,
    [
      'customer_phone',
      'customerPhone',
      'phone',
      'no_hp',
      'whatsapp',
      'telepon',
    ],
    '-'
  );

  const passengerName = pickStr(
    booking,
    ['passenger_name', 'passengerName', 'nama_penumpang'],
    notes.penumpang || customerName
  );

  const passengerPhone = pickStr(
    booking,
    ['passenger_phone', 'passengerPhone', 'no_hp_penumpang'],
    notes.hp || customerPhone
  );

  // FIX 1:
  // Alamat penjemputan tidak lagi mengambil field "address"
  // karena field tersebut bisa berisi URL Google Maps.
  const pickupAddress = pickAddress(
    booking,
    [
      'pickup_address',
      'pickupAddress',
      'alamat_penjemputan',
      'alamatPenjemputan',
    ],
    notes
  );

  // FIX 2:
  // Link Google Maps dipisahkan dari alamat penjemputan.
  const pickupUrl = pickStr(
    booking,
    [
      'pickup_location',
      'pickupLocation',
      'titik_keberangkatan',
      'titikKeberangkatan',
      'pickup_maps_url',
      'pickup_url',
    ],
    notes.jemput ||
      notes['titik keberangkatan'] ||
      notes['link maps jemput'] ||
      '-'
  );

  const dropoffUrl = pickStr(
    booking,
    [
      'dropoff_location',
      'dropoffLocation',
      'titik_kedatangan',
      'titikKedatangan',
      'dropoff_maps_url',
      'dropoff_url',
    ],
    notes.antar ||
      notes['titik kedatangan'] ||
      notes['link maps antar'] ||
      '-'
  );

  return {
    bookingCode: pickStr(
      booking,
      ['booking_code', 'bookingCode', 'code', 'invoice_code', 'id'],
      routeId
    ),

    passengerName,
    passengerPhone,
    customerName,
    customerPhone,

    customerEmail: pickStr(
      customerPool,
      ['customer_email', 'customerEmail', 'email'],
      '-'
    ),

    transactionDate: formatDateTimeId(
      pickStr(
        booking,
        [
          'booking_datetime',
          'created_at',
          'createdAt',
          'transaction_date',
          'tanggal_transaksi',
        ],
        '-'
      )
    ),

    origin: pickStr(
      locPool,
      [
        'origin_city',
        'origin',
        'asal',
        'departure_city',
        'kota_asal',
      ],
      '-'
    ),

    destination: pickStr(
      locPool,
      [
        'destination_city',
        'destination',
        'tujuan',
        'arrival_city',
        'kota_tujuan',
      ],
      '-'
    ),

    departureSchedule: formatDateTimeId(rawDeparture),

    vehicleName: pickStr(
      { ...vehicle, ...locPool },
      ['vehicle_name', 'vehicleName', 'armada', 'name', 'plate_number'],
      '-'
    ),

    seatsText: seatsInfo.text,
    seatCount,

    pickupAddress,
    pickupUrl,
    dropoffUrl,

    ticketPrice,
    serviceFee,
    totalPrice,

    paymentCode: pickStr(
      paymentPool,
      ['payment_code', 'paymentCode'],
      '-'
    ),

    paymentMethod: pickStr(
      paymentPool,
      ['payment_method', 'paymentMethod'],
      '-'
    ),

    paymentStatus: pickStr(
      paymentPool,
      [
        'payment_status',
        'paymentStatus',
        'status',
        'booking_status',
      ],
      'MENUNGGU KONFIRMASI'
    ),
  };
}

const renderMapField = (label: string, rawValue: string) => {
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
          <span>{rawValue}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      ) : (
        <p className="font-semibold text-slate-800 mt-1 break-all">
          {rawValue}
        </p>
      )}
    </div>
  );
};

export default function DetailBookingView({
  id,
}: DetailBookingProps) {
  const [detail, setDetail] = useState<BookingDetailData | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [driverPhone, setDriverPhone] = useState('');
  const [waError, setWaError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchDetail() {
      setLoading(true);
      setErrorMsg(null);

      const cleanId = decodeURIComponent(String(id ?? '')).trim();

      if (!cleanId) {
        if (active) {
          setErrorMsg('Kode booking tidak valid.');
          setLoading(false);
        }
        return;
      }

      const token = getAuthToken();

      try {
        const res = await fetch(
          `${API_BASE_URL}/bookings/${encodeURIComponent(cleanId)}`,
          {
            headers: {
              Accept: 'application/json',
              ...(token
                ? { Authorization: `Bearer ${token}` }
                : {}),
            },
            cache: 'no-store',
          }
        );

        if (res.status === 404) {
          if (active) {
            setErrorMsg(
              `Data booking "${cleanId}" tidak ditemukan di server.`
            );
            setLoading(false);
          }
          return;
        }

        if (!res.ok) {
          throw new Error(
            `Gagal memuat detail booking (HTTP ${res.status})`
          );
        }

        const json = await res.json();

        if (!active) return;

        setDetail(mapBookingResponse(json, cleanId));
        setLoading(false);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Tidak dapat terhubung ke server backend'
          );
          setLoading(false);
        }
      }
    }

    fetchDetail();

    return () => {
      active = false;
    };
  }, [id]);

  const handleSendToDriver = () => {
    if (!detail) return;

    const waUrl = buildDriverWaUrl(driverPhone, detail);

    if (!waUrl) {
      setWaError(
        'Masukkan nomor WhatsApp driver terlebih dahulu.'
      );
      return;
    }

    setWaError(null);

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const statusLabel = formatPaymentStatusLabel(
    detail?.paymentStatus || ''
  );

  const isPaid =
    /disetujui|verified|lunas|paid|confirmed|dikonfirmasi|settlement|completed/i.test(
      `${detail?.paymentStatus || ''} ${statusLabel}`
    );

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-[#F8FAFC] min-h-screen">

      {/* Header Halaman */}
      <div className="w-full space-y-0.5">
        <div className="flex items-center gap-2">
          <Link
            href="/booking"
            className="p-1.5 -ml-1.5 text-slate-600 hover:text-[#0A64BC] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
            title="Kembali ke Data Booking"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
          </Link>

          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">
            Detail Booking ({detail?.bookingCode || id})
          </h1>
        </div>

        <p className="text-xs text-slate-500 pl-8">
          Rincian lengkap transaksi pemesanan travel.
        </p>
      </div>

      {loading && (
        <div className="w-full flex items-center justify-center py-20 text-slate-500 gap-2 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-[#0A64BC]" />
          <span>Memuat data booking dari server...</span>
        </div>
      )}

      {!loading && errorMsg && (
        <div className="w-full bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-xs space-y-1">
          <p className="font-bold">Gagal mengambil data booking</p>
          <p>{errorMsg}</p>
        </div>
      )}

      {!loading && !errorMsg && detail && (
        <div className="w-full space-y-6">

          {/* Informasi Pemesan dan Pembayaran */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 lg:items-stretch gap-6">

            <div className="w-full lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4 h-full">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Informasi Pemesan &amp; Penumpang
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
                <div>
                  <p className="text-slate-400 font-medium">
                    Nama Pelanggan (Akun)
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.customerName}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400 font-medium">Email</p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.customerEmail}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400 font-medium">
                    Nama Penumpang
                  </p>
                  <p className="font-bold text-[#0A64BC] mt-1">
                    {detail.passengerName}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400 font-medium">
                    No. HP Penumpang
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.passengerPhone}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-slate-400 font-medium">
                    Tanggal Transaksi
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.transactionDate}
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
                    <span className="text-slate-500 font-medium">
                      Kode Pembayaran
                    </span>
                    <span className="font-semibold text-slate-800 text-right">
                      {detail.paymentCode}
                    </span>
                  </div>

                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">
                      Metode Pembayaran
                    </span>
                    <span className="font-semibold text-slate-800">
                      {detail.paymentMethod}
                    </span>
                  </div>

                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">
                      Tiket Travel ({detail.seatCount}x)
                    </span>
                    <span className="font-semibold text-slate-800">
                      {formatRupiah(detail.ticketPrice)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500 font-medium">
                      Biaya Layanan
                    </span>
                    <span className="font-semibold text-slate-800">
                      {formatRupiah(detail.serviceFee)}
                    </span>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex justify-between items-center text-sm font-bold">
                    <span className="text-slate-900">
                      Total Pembayaran
                    </span>
                    <span className="text-[#0A64BC] font-bold">
                      {formatRupiah(detail.totalPrice)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <span
                  className={`w-full py-2 rounded-lg text-xs font-semibold border block text-center ${
                    isPaid
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Detail Perjalanan dan Driver */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 lg:items-stretch gap-6">

            <div className="w-full lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4 h-full">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Detail Perjalanan
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">

                <div>
                  <p className="text-slate-400 font-medium">Rute</p>
                  <p className="font-bold text-[#0A64BC] mt-1">
                    {detail.origin} - {detail.destination}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400 font-medium">
                    Tanggal &amp; Jam Berangkat
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.departureSchedule}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400 font-medium">
                    Armada / Bus
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.vehicleName}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400 font-medium">
                    Nomor Kursi
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    {detail.seatsText}
                  </p>
                </div>

                {/* Alamat Penjemputan */}
                <div className="sm:col-span-2">
                  <p className="text-slate-400 font-medium">
                    Alamat Penjemputan
                  </p>

                  <p className="font-semibold text-slate-800 mt-1 break-words">
                    {detail.pickupAddress}
                  </p>
                </div>

                {/* Link Google Maps Keberangkatan */}
                {renderMapField(
                  'Titik Keberangkatan (Google Maps)',
                  detail.pickupUrl
                )}

                {/* Link Google Maps Kedatangan */}
                {renderMapField(
                  'Titik Kedatangan (Google Maps)',
                  detail.dropoffUrl
                )}

              </div>
            </div>

            {/* Kirim ke Driver */}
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

                  {waError && (
                    <p className="text-red-600 text-[11px]">
                      {waError}
                    </p>
                  )}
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
