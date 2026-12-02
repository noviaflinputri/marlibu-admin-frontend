
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pencil,
  Trash2,
  AlertTriangle,
  X,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ImagePlus,
  Upload,
} from 'lucide-react';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

interface DestinationItem {
  id?: number;
  destination_name: string;
  description?: string | null;
}

interface CityItem {
  id: number;
  city_name: string;
  description: string | null;
  image_url: string | null;
  price: number;
  duration_days: number;
  facilities: string | null;
  status: 'active' | 'inactive';
  destinations: DestinationItem[];
}

interface DestinationForm {
  name: string;
  description: string;
}

interface CityForm {
  city_name: string;
  description: string;
  price: string;
  duration_days: string;
  facilities: string;
  status: 'active' | 'inactive';
  destinations: DestinationForm[];
}

const emptyForm: CityForm = {
  city_name: '',
  description: '',
  price: '',
  duration_days: '1',
  facilities: 'Transportasi, Driver, BBM, Parkir',
  status: 'active',
  destinations: [{ name: '', description: '' }],
};

const inputClass =
  'w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC]';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

// Request API biasa (GET dan DELETE)
async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window === 'undefined'
      ? ''
      : localStorage.getItem('admin_token') || '';

  if (!token) {
    throw new Error('Token login tidak ditemukan. Silakan login kembali.');
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...((options.headers as Record<string, string> | undefined) ?? {}),
    },
    cache: 'no-store',
  });

  const json = await res.json().catch(() => null);

  if (!res.ok || !json?.success) {
    throw new Error(
      json?.message || `Permintaan gagal (HTTP ${res.status}).`
    );
  }

  return json.data as T;
}

// Request upload gambar menggunakan FormData
async function apiUploadRequest<T>(
  path: string,
  formData: FormData,
  method: 'POST' | 'PUT'
): Promise<T> {
  const token =
    typeof window === 'undefined'
      ? ''
      : localStorage.getItem('admin_token') || '';

  if (!token) {
    throw new Error('Token login tidak ditemukan. Silakan login kembali.');
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      // Jangan mengatur Content-Type secara manual.
      // Browser akan membuat multipart/form-data boundary otomatis.
    },
    body: formData,
    cache: 'no-store',
  });

  const json = await res.json().catch(() => null);

  if (!res.ok || !json?.success) {
    throw new Error(
      json?.message || `Upload gagal (HTTP ${res.status}).`
    );
  }

  return json.data as T;
}

const formatRupiah = (value: number | string) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const durasiLabel = (days: number) =>
  days > 1 ? `${days} Hari ${days - 1} Malam` : '1 Hari';

const validateForm = (form: CityForm): string => {
  if (!form.city_name.trim()) {
    return 'Nama kota wajib diisi.';
  }

  if (
    form.price.trim() === '' ||
    !Number.isFinite(Number(form.price)) ||
    Number(form.price) < 0
  ) {
    return 'Harga paket harus berupa angka 0 atau lebih.';
  }

  const days = Number(form.duration_days);

  if (!Number.isInteger(days) || days < 1 || days > 30) {
    return 'Durasi harus berupa angka bulat 1 sampai 30 hari.';
  }

  if (form.destinations.every((d) => !d.name.trim())) {
    return 'Isi minimal satu destinasi wisata.';
  }

  return '';
};

export default function PrivatTripView() {
  const [cities, setCities] = useState<CityItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<CityItem | null>(null);

  const [form, setForm] = useState<CityForm>(emptyForm);

  const [deleteTarget, setDeleteTarget] = useState<CityItem | null>(null);

  // State upload gambar
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 10;

  // Menghapus object URL preview agar tidak terjadi memory leak
  useEffect(() => {
    return () => {
      if (imagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // Mengambil data kota
  const fetchCities = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const data = await apiRequest<CityItem[]>(
        '/private-trips/cities'
      );

      setCities(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data kota privat trip.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCities();
  }, [fetchCities]);

  // Pesan sukses hilang otomatis
  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => setNotice(''), 3500);

    return () => clearTimeout(timer);
  }, [notice]);

  // Filter kota
  const filteredCities = cities.filter((city) =>
    city.city_name
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const totalPages =
    Math.ceil(filteredCities.length / itemsPerPage) || 1;

  const indexOfFirst = (currentPage - 1) * itemsPerPage;

  const currentCities = filteredCities.slice(
    indexOfFirst,
    indexOfFirst + itemsPerPage
  );

  // Reset gambar
  const resetImage = () => {
    setImageFile(null);
    setImagePreview(null);

    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  // Buka modal tambah
  const openAdd = () => {
    setEditingCity(null);
    setForm({ ...emptyForm, destinations: [{ name: '', description: '' }] });
    resetImage();
    setFormError('');
    setIsModalOpen(true);
  };

  // Buka modal edit
  const openEdit = (city: CityItem) => {
    setEditingCity(city);

    setForm({
      city_name: city.city_name,
      description: city.description ?? '',
      price: String(city.price),
      duration_days: String(city.duration_days),
      facilities: city.facilities ?? '',
      status: city.status,

      destinations:
        city.destinations.length > 0
          ? city.destinations.map((d) => ({
              name: d.destination_name,
              description: d.description ?? '',
            }))
          : [{ name: '', description: '' }],
    });

    setImageFile(null);
    setImagePreview(city.image_url || null);

    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }

    setFormError('');
    setIsModalOpen(true);
  };

  // Tutup modal
  const closeModal = () => {
    if (saving) return;

    setIsModalOpen(false);
    setEditingCity(null);
    setFormError('');
    resetImage();
  };

  // Pilih gambar
  const handleImageChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setFormError('');

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFormError('Format gambar harus JPG, JPEG, PNG, atau WEBP.');

      e.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setFormError('Ukuran gambar maksimal 5 MB.');

      e.target.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);

    setImageFile(file);
    setImagePreview(previewUrl);
  };

  // Hapus gambar yang dipilih / gambar lama
  const handleRemoveImage = () => {
    resetImage();
  };

  // Update destinasi
  const updateDestination = (
    index: number,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      destinations: prev.destinations.map((d, i) =>
        i === index ? { ...d, name: value } : d
      ),
    }));
  };

  // Tambah destinasi
  const addDestination = () => {
    setForm((prev) => ({
      ...prev,
      destinations: [
        ...prev.destinations,
        { name: '', description: '' },
      ],
    }));
  };

  // Hapus destinasi
  const removeDestination = (index: number) => {
    setForm((prev) => ({
      ...prev,
      destinations:
        prev.destinations.length > 1
          ? prev.destinations.filter((_, i) => i !== index)
          : prev.destinations,
    }));
  };

  // Simpan kota
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const message = validateForm(form);

    if (message) {
      setFormError(message);
      return;
    }

    const isEdit = editingCity !== null;

    // Menggunakan FormData karena backend menggunakan Multer
    const formData = new FormData();

    formData.append('city_name', form.city_name.trim());

    formData.append(
      'description',
      form.description.trim()
    );

    formData.append('price', String(Number(form.price)));

    formData.append(
      'duration_days',
      String(Number(form.duration_days))
    );

    formData.append(
      'facilities',
      form.facilities.trim()
    );

    formData.append('status', form.status);

    // Backend memproses destinations dari JSON string
    formData.append(
      'destinations',
      JSON.stringify(
        form.destinations
          .filter((d) => d.name.trim())
          .map((d) => ({
            destination_name: d.name.trim(),
            description: d.description.trim() || null,
          }))
      )
    );

    // Jika memilih gambar baru, kirim file dengan field "image"
    if (imageFile) {
      formData.append('image', imageFile);
    }

    // Jika edit tanpa mengganti gambar, pertahankan gambar lama.
    // Jika gambar dihapus, kirim string kosong agar database menjadi null.
    if (editingCity) {
      formData.append(
        'existing_image_url',
        imagePreview && !imageFile ? imagePreview : ''
      );
    }

    try {
      setSaving(true);
      setFormError('');

      if (editingCity) {
        await apiUploadRequest(
          `/private-trips/cities/${editingCity.id}`,
          formData,
          'PUT'
        );
      } else {
        await apiUploadRequest(
          '/private-trips/cities',
          formData,
          'POST'
        );
      }

      setIsModalOpen(false);
      setEditingCity(null);
      resetImage();

      setNotice(
        isEdit
          ? 'Kota privat trip berhasil diperbarui.'
          : 'Kota privat trip berhasil ditambahkan.'
      );

      await fetchCities();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan kota privat trip.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Konfirmasi hapus kota
  const confirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      setSaving(true);
      setError('');

      await apiRequest(
        `/private-trips/cities/${deleteTarget.id}`,
        { method: 'DELETE' }
      );

      setDeleteTarget(null);

      setNotice('Kota privat trip berhasil dihapus.');

      await fetchCities();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus kota privat trip.'
      );

      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-white min-h-screen">

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">
            Private Trip
          </h1>

          <p className="text-xs text-gray-500 mt-1">
            Kelola paket kota, destinasi wisata, durasi, dan harga
            paket private trip.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="px-4 py-2.5 bg-[#0A64BC] hover:bg-[#08529B] text-white font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Tambah Paket Kota
        </button>
      </div>

      {/* SEARCH */}
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Cari nama kota..."
        className="h-[42px] text-xs px-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0A64BC] w-full sm:w-64 text-gray-700"
      />

      {/* NOTIFICATION */}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs">
          {error}
        </div>
      )}

      {/* TABLE */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-white border-b border-gray-100">
              <tr>
                <th className="py-3.5 px-4 w-12 text-center text-gray-900 font-bold uppercase">
                  NO
                </th>

                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">
                  KOTA
                </th>

                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">
                  DESTINASI
                </th>

                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">
                  DURASI
                </th>

                <th className="py-3.5 px-4 text-gray-900 font-bold uppercase">
                  HARGA PAKET
                </th>

                <th className="py-3.5 px-4 text-center text-gray-900 font-bold uppercase">
                  STATUS
                </th>

                <th className="py-3.5 px-4 text-center w-28 text-gray-900 font-bold uppercase">
                  AKSI
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    Memuat data kota private trip...
                  </td>
                </tr>
              ) : currentCities.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    {cities.length === 0
                      ? 'Belum ada kota private trip. Klik "Tambah Paket Kota" untuk membuat.'
                      : 'Kota tidak ditemukan.'}
                  </td>
                </tr>
              ) : (
                currentCities.map((city, index) => (
                  <tr
                    key={city.id}
                    className="hover:bg-gray-50/60 transition"
                  >
                    <td className="py-3.5 px-4 text-center text-gray-400 font-medium">
                      {indexOfFirst + index + 1}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {city.image_url ? (
                          <img
                            src={city.image_url}
                            alt={city.city_name}
                            className="w-12 h-9 rounded-lg object-cover border border-gray-100"
                          />
                        ) : (
                          <div className="w-12 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center">
                            <ImagePlus className="w-4 h-4 text-blue-300" />
                          </div>
                        )}

                        <span className="font-bold text-[#0A64BC]">
                          {city.city_name}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-gray-600 max-w-[260px]">
                      <span
                        className="block truncate"
                        title={city.destinations
                          .map((d) => d.destination_name)
                          .join(', ')}
                      >
                        {city.destinations.length > 0
                          ? city.destinations
                              .map((d) => d.destination_name)
                              .join(', ')
                          : '-'}
                      </span>

                      <span className="text-[10px] text-gray-400">
                        {city.destinations.length} destinasi
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-gray-700 font-medium">
                      {durasiLabel(city.duration_days)}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-gray-800">
                      {formatRupiah(city.price)}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-bold border ${
                          city.status === 'active'
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}
                      >
                        {city.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(city)}
                          title="Edit"
                          className="p-1.5 text-gray-400 hover:text-[#0A64BC] hover:bg-blue-50 rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(city)}
                          title="Hapus"
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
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

        {/* PAGINATION */}
        {!loading && filteredCities.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-gray-100 gap-3 text-xs text-gray-500">
            <div>
              Menampilkan{' '}
              <span className="font-semibold text-gray-800">
                {indexOfFirst + 1}
              </span>{' '}
              sampai{' '}
              <span className="font-semibold text-gray-800">
                {Math.min(
                  indexOfFirst + itemsPerPage,
                  filteredCities.length
                )}
              </span>{' '}
              dari{' '}
              <span className="font-semibold text-gray-800">
                {filteredCities.length}
              </span>{' '}
              kota
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((p) => Math.max(p - 1, 1))
                }
                disabled={currentPage === 1}
                className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelumnya
              </button>

              <div className="px-3 py-1.5 font-bold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl">
                {currentPage} / {totalPages}
              </div>

              <button
                type="button"
                onClick={() =>
                  setCurrentPage((p) =>
                    Math.min(p + 1, totalPages)
                  )
                }
                disabled={currentPage === totalPages}
                className="p-2 border border-gray-200 rounded-xl bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-1 font-semibold cursor-pointer"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL TAMBAH / EDIT */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 sm:p-10">
          <div className="bg-white p-6 sm:p-8 rounded-3xl w-full max-w-xl space-y-4 shadow-2xl text-xs max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-800">
                {editingCity
                  ? `Edit Kota: ${editingCity.city_name}`
                  : 'Tambah Paket Kota'}
              </h3>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="p-2 hover:bg-gray-100 rounded-lg cursor-pointer text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">

              {/* NAMA KOTA */}
              <div>
                <label className="block text-gray-600 font-semibold mb-1">
                  Nama Kota
                </label>

                <input
                  type="text"
                  value={form.city_name}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      city_name: e.target.value,
                    })
                  }
                  placeholder="Contoh: Yogyakarta"
                  className={inputClass}
                />
              </div>

              {/* DESKRIPSI */}
              <div>
                <label className="block text-gray-600 font-semibold mb-1">
                  Deskripsi Singkat
                </label>

                <textarea
                  value={form.description}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      description: e.target.value,
                    })
                  }
                  rows={2}
                  placeholder="Contoh: Wisata budaya dan sejarah kota gudeg."
                  className={inputClass}
                />
              </div>

              {/* UPLOAD GAMBAR */}
              <div>
                <label className="block text-gray-600 font-semibold mb-2">
                  Foto Kota
                </label>

                <div className="border border-dashed border-gray-300 rounded-2xl p-4 bg-gray-50/60">

                  {imagePreview ? (
                    <div className="space-y-3">
                      <div className="relative">
                        <img
                          src={imagePreview}
                          alt="Preview foto kota"
                          className="w-full h-44 object-cover rounded-xl border border-gray-200"
                        />

                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          title="Hapus foto"
                          className="absolute top-2 right-2 p-2 bg-white/95 text-red-600 hover:bg-red-50 rounded-full shadow-md cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-[10px] text-gray-500">
                        {imageFile
                          ? `Foto baru: ${imageFile.name}`
                          : 'Foto kota saat ini.'}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-5 text-center">
                      <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center mb-3">
                        <ImagePlus className="w-6 h-6 text-[#0A64BC]" />
                      </div>

                      <p className="font-semibold text-gray-700">
                        Belum ada foto kota
                      </p>

                      <p className="text-[10px] text-gray-400 mt-1">
                        Pilih gambar dari komputer kamu.
                      </p>
                    </div>
                  )}

                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageChange}
                    className="hidden"
                    id="private-trip-image"
                  />

                  <div className="flex justify-center mt-3">
                    <label
                      htmlFor="private-trip-image"
                      className="px-4 py-2.5 bg-[#0A64BC] hover:bg-[#08529B] text-white font-semibold rounded-xl cursor-pointer flex items-center gap-2 transition"
                    >
                      <Upload className="w-4 h-4" />

                      {imagePreview
                        ? 'Ganti Foto'
                        : 'Pilih Foto'}
                    </label>
                  </div>
                </div>

                <p className="text-[10px] text-gray-400 mt-2">
                  Format JPG, JPEG, PNG, atau WEBP. Maksimal 5 MB.
                </p>
              </div>

              {/* HARGA DAN DURASI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-600 font-semibold mb-1">
                    Harga Paket (Rp)
                  </label>

                  <input
                    type="number"
                    min={0}
                    value={form.price}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        price: e.target.value,
                      })
                    }
                    placeholder="1200000"
                    className={inputClass}
                  />

                  <p className="text-[10px] text-gray-400 mt-1">
                    Harga flat per rombongan, bukan per orang.
                  </p>
                </div>

                <div>
                  <label className="block text-gray-600 font-semibold mb-1">
                    Estimasi Durasi (hari)
                  </label>

                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={form.duration_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        duration_days: e.target.value,
                      })
                    }
                    className={inputClass}
                  />

                  <p className="text-[10px] text-gray-400 mt-1">
                    {Number(form.duration_days) > 1
                      ? `Tampil "${durasiLabel(
                          Number(form.duration_days)
                        )}".`
                      : 'Tampil "1 Hari".'}
                  </p>
                </div>
              </div>

              {/* FASILITAS */}
              <div>
                <label className="block text-gray-600 font-semibold mb-1">
                  Fasilitas (Sudah Termasuk)
                </label>

                <input
                  type="text"
                  value={form.facilities}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      facilities: e.target.value,
                    })
                  }
                  placeholder="Transportasi, Driver, BBM, Parkir"
                  className={inputClass}
                />

                <p className="text-[10px] text-gray-400 mt-1">
                  Pisahkan dengan koma.
                </p>
              </div>

              {/* DESTINASI */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-gray-600 font-semibold">
                    Destinasi Wisata
                  </label>

                  <button
                    type="button"
                    onClick={addDestination}
                    className="text-[#0A64BC] font-semibold hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Destinasi
                  </button>
                </div>

                <div className="space-y-2">
                  {form.destinations.map((dest, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-2"
                    >
                      <span className="w-5 text-center text-gray-400 font-semibold">
                        {index + 1}
                      </span>

                      <input
                        type="text"
                        value={dest.name}
                        onChange={(e) =>
                          updateDestination(index, e.target.value)
                        }
                        placeholder="Contoh: Candi Borobudur"
                        className={inputClass}
                      />

                      <button
                        type="button"
                        onClick={() => removeDestination(index)}
                        disabled={form.destinations.length === 1}
                        title="Hapus destinasi"
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <p className="text-[10px] text-gray-400 mt-2">
                  Pelanggan hanya melihat daftar destinasi ini di aplikasi.
                </p>
              </div>

              {/* STATUS */}
              <div>
                <label className="block text-gray-600 font-semibold mb-1">
                  Status
                </label>

                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status:
                        e.target.value === 'inactive'
                          ? 'inactive'
                          : 'active',
                    })
                  }
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value="active">
                    Aktif (tampil di aplikasi)
                  </option>

                  <option value="inactive">
                    Nonaktif (disembunyikan)
                  </option>
                </select>
              </div>

              {/* ERROR FORM */}
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600">
                  {formError}
                </div>
              )}

              {/* BUTTON */}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="px-5 py-2.5 border border-gray-200 text-gray-600 rounded-xl font-semibold cursor-pointer hover:bg-gray-50 disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#0A64BC] text-white rounded-xl font-semibold cursor-pointer hover:bg-[#08529B] shadow-sm disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editingCity
                      ? 'Simpan Perubahan'
                      : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL HAPUS */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 sm:p-8 rounded-3xl w-full max-w-sm text-center space-y-4 shadow-xl border border-gray-100">

            <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto text-red-500">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-gray-800">
              Hapus Kota Private Trip?
            </h3>

            <p className="text-xs text-gray-500">
              Apakah Anda yakin ingin menghapus{' '}
              <strong>&quot;{deleteTarget.city_name}&quot;</strong>{' '}
              beserta destinasinya? Kota yang sudah dipakai booking
              tidak bisa dihapus, nonaktifkan saja.
            </p>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
                className="w-full py-2.5 bg-gray-100 text-gray-700 rounded-xl font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={confirmDelete}
                className="w-full py-2.5 bg-red-600 text-white rounded-xl font-semibold text-xs cursor-pointer disabled:opacity-60"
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
