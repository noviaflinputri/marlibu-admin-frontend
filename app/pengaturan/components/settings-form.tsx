'use client';

import React, { useState, useEffect } from 'react';

interface BankAccountItem {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

interface EwalletItem {
  id: string;
  provider: string;
  accountNumber: string;
  accountHolder: string;
}

interface PaymentSettingsData {
  bankAccounts: BankAccountItem[];
  ewallets: EwalletItem[];
  qrisUrl: string;
}

const createUniqueId = (): string =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const createEmptyAccount = (): BankAccountItem => ({
  id: createUniqueId(),
  bankName: '',
  accountNumber: '',
  accountHolder: '',
});

const createEmptyEwallet = (provider = 'DANA'): EwalletItem => ({
  id: createUniqueId(),
  provider,
  accountNumber: '',
  accountHolder: '',
});

const parseListField = <T,>(
  raw: unknown,
  mapper: (item: any, idx: number) => T
): T[] => {
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => mapper(item, idx));
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => mapper(item, idx));
      }
    } catch (_) {}
  }
  return [];
};

export default function SettingsForm() {
  const [adminProfile, setAdminProfile] = useState({
    id: 1,
    name: 'Admin Marlibu',
    email: 'admin@marlibu.com',
    phone: '081234567890',
    role: 'Administrator Utama',
  });

  const [paymentSettings, setPaymentSettings] = useState<PaymentSettingsData>({
    bankAccounts: [createEmptyAccount()],
    ewallets: [createEmptyEwallet('DANA')],
    qrisUrl: '',
  });

  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [profileSaved, setProfileSaved] = useState(false);
  const [paymentSaved, setPaymentSaved] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/settings`)
      .then((res) => res.json())
      .then((response) => {
        if (response.success && response.data) {
          const d = response.data;
          setAdminProfile({
            id: d.id || 1,
            name: d.company_name || 'Admin Marlibu',
            email: d.email || 'admin@marlibu.com',
            phone: d.phone || '081234567890',
            role: 'Administrator Utama',
          });

          let parsedAccounts: BankAccountItem[] = parseListField(
            d.bank_accounts,
            (item, idx) => ({
              id: String(item.id ?? idx + 1),
              bankName: String(item.bank_name ?? item.bankName ?? ''),
              accountNumber: String(item.account_number ?? item.accountNumber ?? ''),
              accountHolder: String(item.account_holder ?? item.accountHolder ?? ''),
            })
          );

          if (
            parsedAccounts.length === 0 &&
            (d.bank_name || d.account_number || d.account_holder)
          ) {
            parsedAccounts = [
              {
                id: '1',
                bankName: String(d.bank_name ?? ''),
                accountNumber: String(d.account_number ?? ''),
                accountHolder: String(d.account_holder ?? ''),
              },
            ];
          }

          let parsedEwallets: EwalletItem[] = parseListField(
            d.ewallets ?? d.e_wallets,
            (item, idx) => ({
              id: String(item.id ?? idx + 1),
              provider: String(
                item.provider ?? item.wallet_name ?? item.walletName ?? 'DANA'
              ),
              accountNumber: String(
                item.account_number ?? item.accountNumber ?? item.phone ?? ''
              ),
              accountHolder: String(
                item.account_holder ?? item.accountHolder ?? ''
              ),
            })
          );

          if (
            parsedEwallets.length === 0 &&
            (d.dana_number || d.dana_holder)
          ) {
            parsedEwallets = [
              {
                id: 'dana-1',
                provider: 'DANA',
                accountNumber: String(d.dana_number ?? ''),
                accountHolder: String(d.dana_holder ?? ''),
              },
            ];
          }

          setPaymentSettings({
            bankAccounts:
              parsedAccounts.length > 0 ? parsedAccounts : [createEmptyAccount()],
            ewallets:
              parsedEwallets.length > 0
                ? parsedEwallets
                : [createEmptyEwallet('DANA')],
            qrisUrl: d.qris_url || '',
          });
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('Gagal memuat pengaturan:', err);
        setLoading(false);
      });
  }, []);

  const passwordRequirements = [
    { label: 'Minimal 8 karakter', valid: passwordForm.newPassword.length >= 8 },
    { label: 'Minimal 1 huruf kapital (A-Z)', valid: /[A-Z]/.test(passwordForm.newPassword) },
    { label: 'Minimal 1 huruf kecil (a-z)', valid: /[a-z]/.test(passwordForm.newPassword) },
    { label: 'Minimal 1 angka (0-9)', valid: /[0-9]/.test(passwordForm.newPassword) },
    { label: 'Minimal 1 karakter spesial (!@#$%^&* dll)', valid: /[^A-Za-z0-9]/.test(passwordForm.newPassword) },
  ];

  const isPasswordValid = passwordRequirements.every((req) => req.valid);

  const buildPaymentPayload = (
    accounts: BankAccountItem[],
    wallets: EwalletItem[]
  ) => {
    const cleaned = accounts.map((acc) => ({
      bank_name: acc.bankName.trim(),
      account_number: acc.accountNumber.trim(),
      account_holder: acc.accountHolder.trim(),
    }));
    const primary = cleaned[0] || { bank_name: '', account_number: '', account_holder: '' };

    const cleanedWallets = wallets
      .map((w) => ({
        id: w.id,
        provider: (w.provider || 'DANA').trim().toUpperCase(),
        account_number: w.accountNumber.trim(),
        account_holder: w.accountHolder.trim(),
      }))
      .filter((w) => w.account_number || w.account_holder);

    const primaryDana =
      cleanedWallets.find((w) => w.provider === 'DANA') ||
      cleanedWallets[0] || {
        provider: 'DANA',
        account_number: '',
        account_holder: '',
      };

    return {
      bank_name: primary.bank_name,
      account_number: primary.account_number,
      account_holder: primary.account_holder,
      bank_accounts: cleaned,
      ewallets: cleanedWallets,
      dana_number: primaryDana.account_number,
      dana_holder: primaryDana.account_holder,
      qris_url: paymentSettings.qrisUrl.trim(),
    };
  };

  const saveSettingsPayload = async (extraPayload: Record<string, unknown>) => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/settings/${adminProfile.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        company_name: adminProfile.name,
        email: adminProfile.email,
        phone: adminProfile.phone,
        ...buildPaymentPayload(paymentSettings.bankAccounts, paymentSettings.ewallets),
        ...extraPayload,
      }),
    });

    return await response.json();
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await saveSettingsPayload({
        company_name: adminProfile.name,
        email: adminProfile.email,
        phone: adminProfile.phone,
      });

      if (result.success) {
        setProfileSaved(true);
        setTimeout(() => setProfileSaved(false), 3000);
      } else {
        alert('Gagal menyimpan profil: ' + result.message);
      }
    } catch (error) {
      console.error('Error saat menyimpan profil:', error);
      alert('Terjadi kesalahan koneksi ke server backend.');
    }
  };

  const handleAddAccount = () => {
    setPaymentSettings((prev) => ({
      ...prev,
      bankAccounts: [...prev.bankAccounts, createEmptyAccount()],
    }));
  };

  const handleRemoveAccount = (id: string) => {
    setPaymentSettings((prev) => {
      const filtered = prev.bankAccounts.filter((item) => item.id !== id);
      return {
        ...prev,
        bankAccounts: filtered.length > 0 ? filtered : [createEmptyAccount()],
      };
    });
  };

  const handleAccountChange = (
    id: string,
    field: keyof Omit<BankAccountItem, 'id'>,
    value: string
  ) => {
    setPaymentSettings((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleAddEwallet = () => {
    setPaymentSettings((prev) => ({
      ...prev,
      ewallets: [...prev.ewallets, createEmptyEwallet('DANA')],
    }));
  };

  const handleRemoveEwallet = (id: string) => {
    setPaymentSettings((prev) => {
      const filtered = prev.ewallets.filter((item) => item.id !== id);
      return {
        ...prev,
        ewallets: filtered.length > 0 ? filtered : [createEmptyEwallet('DANA')],
      };
    });
  };

  const handleEwalletChange = (
    id: string,
    field: keyof Omit<EwalletItem, 'id'>,
    value: string
  ) => {
    setPaymentSettings((prev) => ({
      ...prev,
      ewallets: prev.ewallets.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleQrisFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPaymentError('');

    if (file.size > 2 * 1024 * 1024) {
      setPaymentError('Ukuran gambar QRIS maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPaymentSettings((prev) => ({ ...prev, qrisUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');

    try {
      const result = await saveSettingsPayload(
        buildPaymentPayload(paymentSettings.bankAccounts, paymentSettings.ewallets)
      );

      if (result.success) {
        setPaymentSaved(true);
        setTimeout(() => setPaymentSaved(false), 3000);
      } else {
        setPaymentError(result.message || 'Gagal menyimpan pengaturan rekening & QRIS.');
      }
    } catch (error) {
      console.error('Error saat menyimpan rekening & QRIS:', error);
      setPaymentError('Terjadi kesalahan koneksi ke server backend.');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');

    if (!isPasswordValid) {
      setPasswordError('Kata sandi baru belum memenuhi semua persyaratan!');
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('Konfirmasi kata sandi baru tidak cocok!');
      return;
    }

    try {
      const token = localStorage.getItem('admin_token');

      if (!token) {
        setPasswordError('Sesi habis atau token tidak ditemukan. Silakan login ulang.');
        return;
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/change-password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          oldPassword: passwordForm.oldPassword,
          newPassword: passwordForm.newPassword,
        }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        setPasswordSaved(true);
        setPasswordForm({
          oldPassword: '',
          newPassword: '',
          confirmPassword: '',
        });
        setTimeout(() => setPasswordSaved(false), 3000);
      } else {
        setPasswordError(result.message || 'Gagal mengubah kata sandi.');
      }
    } catch (error) {
      console.error('Error saat mengubah password:', error);
      setPasswordError('Terjadi kesalahan koneksi ke server backend.');
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 w-full font-sans bg-gray-50 min-h-screen">
      {/* Header Halaman */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC] tracking-tight">Settings</h1>
        <p className="text-xs text-gray-500 mt-1">
          Kelola profil pengelola, rekening pembayaran, QRIS, dan keamanan kata sandi admin Marlibu Tour & Travel. {loading && '(Memuat data...)'}
        </p>
      </div>

      {/* Grid seimbang dengan items-stretch */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Kolom Kiri: Profil Admin */}
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
              <h2 className="text-sm font-bold text-gray-800">Profil Admin</h2>
              {profileSaved && (
                <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">
                  ✓ Profil tersimpan di database
                </span>
              )}
            </div>

            <form onSubmit={handleProfileSubmit} id="profile-form" className="space-y-3.5 text-xs">
              <div>
                <label className="block text-gray-700 font-medium mb-1">Nama Lengkap / Travel</label>
                <input
                  type="text"
                  required
                  value={adminProfile.name}
                  onChange={(e) => setAdminProfile({ ...adminProfile, name: e.target.value })}
                  className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-medium mb-1">Alamat Email</label>
                <input
                  type="email"
                  required
                  value={adminProfile.email}
                  onChange={(e) => setAdminProfile({ ...adminProfile, email: e.target.value })}
                  className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-medium mb-1">No. WhatsApp / Telepon</label>
                <input
                  type="text"
                  required
                  value={adminProfile.phone}
                  onChange={(e) => setAdminProfile({ ...adminProfile, phone: e.target.value })}
                  className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-medium mb-1">Peran Akses</label>
                <input
                  type="text"
                  disabled
                  value={adminProfile.role}
                  className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-500 cursor-not-allowed font-medium"
                />
              </div>
            </form>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              form="profile-form"
              className="px-4 py-2 bg-[#0A64BC] text-white font-semibold rounded-xl hover:bg-blue-700 transition shadow-xs cursor-pointer text-xs"
            >
              Simpan Perubahan Profil
            </button>
          </div>
        </div>

        {/* Kolom Kanan: Ubah Kata Sandi Manual */}
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
              <h2 className="text-sm font-bold text-gray-800">Ubah Kata Sandi Manual</h2>
              {passwordSaved && (
                <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">
                  ✓ Sandi diperbarui di Database
                </span>
              )}
            </div>

            {passwordError && (
              <div className="text-[11px] text-rose-600 bg-rose-50 p-2.5 rounded-xl border border-rose-100 mb-3">
                ⚠️ {passwordError}
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} id="password-form" className="space-y-3.5 text-xs">
              {/* Kata Sandi Saat Ini */}
              <div>
                <label className="block text-gray-700 font-medium mb-1">Kata Sandi Saat Ini</label>
                <div className="relative">
                  <input
                    type={showOldPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Masukkan kata sandi lama"
                    value={passwordForm.oldPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                    className="w-full px-3.5 py-2 pr-10 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPassword(!showOldPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                  >
                    {showOldPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" /></svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Kata Sandi Baru */}
              <div>
                <label className="block text-gray-700 font-medium mb-1">Kata Sandi Baru</label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Masukkan kata sandi baru"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className="w-full px-3.5 py-2 pr-10 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                  >
                    {showNewPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" /></svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    )}
                  </button>
                </div>

                {/* Pesan Instruksi / Indikator Syarat Tanpa Kotak */}
                <div className="mt-2 text-[11px]">
                  {passwordForm.newPassword.length === 0 ? (
                    <p className="text-gray-400 italic">
                      Kata sandi minimal 8 karakter, mengandung huruf besar, huruf kecil, angka, dan karakter khusus.
                    </p>
                  ) : (
                    <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-100 space-y-1">
                      <p className="font-semibold text-gray-600 mb-1">Syarat Kata Sandi Baru:</p>
                      {passwordRequirements.map((req, idx) => (
                        <div key={idx} className={`flex items-center gap-1.5 ${req.valid ? 'text-emerald-600 font-medium' : 'text-gray-400'}`}>
                          <span>{req.valid ? '✓' : '○'}</span>
                          <span>{req.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Konfirmasi Kata Sandi Baru */}
              <div>
                <label className="block text-gray-700 font-medium mb-1">Konfirmasi Kata Sandi Baru</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Ulangi kata sandi baru"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="w-full px-3.5 py-2 pr-10 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" /></svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              form="password-form"
              disabled={!isPasswordValid}
              className={`px-4 py-2 font-semibold rounded-xl transition shadow-xs cursor-pointer text-xs ${
                isPasswordValid
                  ? 'bg-[#0A64BC] text-white hover:bg-blue-700'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
            >
              Ubah Kata Sandi
            </button>
          </div>
        </div>
      </div>

      {/* Bagian Bawah: Pengaturan Rekening, QRIS & E-Wallet Pembayaran */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
          <h2 className="text-sm font-bold text-gray-800">Rekening, E-Wallet & QRIS Pembayaran</h2>
          {paymentSaved && (
            <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">
              ✓ Rekening, E-Wallet & QRIS tersimpan di database
            </span>
          )}
        </div>

        {paymentError && (
          <div className="text-[11px] text-rose-600 bg-rose-50 p-2.5 rounded-xl border border-rose-100 mb-3">
            ⚠️ {paymentError}
          </div>
        )}

        <form onSubmit={handlePaymentSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* Kiri: Daftar Rekening Bank */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-700">Daftar Rekening Bank</span>
              <button
                type="button"
                onClick={handleAddAccount}
                className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#0A64BC] hover:bg-blue-100 font-semibold transition cursor-pointer"
              >
                + Tambah Rekening
              </button>
            </div>

            {paymentSettings.bankAccounts.map((acc, index) => (
              <div
                key={acc.id}
                className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-700">
                    {paymentSettings.bankAccounts.length > 1
                      ? `Rekening ${index + 1}`
                      : 'Data Rekening'}
                  </span>
                  {paymentSettings.bankAccounts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAccount(acc.id)}
                      className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-gray-700 font-medium mb-1">Nama Bank</label>
                  <input
                    type="text"
                    placeholder="Contoh: BRI / BCA / Mandiri"
                    value={acc.bankName}
                    onChange={(e) => handleAccountChange(acc.id, 'bankName', e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-medium mb-1">Nomor Rekening</label>
                  <input
                    type="text"
                    placeholder="Contoh: 1234567890"
                    value={acc.accountNumber}
                    onChange={(e) => handleAccountChange(acc.id, 'accountNumber', e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-medium mb-1">Atas Nama Rekening</label>
                  <input
                    type="text"
                    placeholder="Contoh: PT Marlibu Tour & Travel"
                    value={acc.accountHolder}
                    onChange={(e) => handleAccountChange(acc.id, 'accountHolder', e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Kanan: Upload & Preview Gambar QRIS lalu Daftar E-Wallet */}
          <div className="space-y-6">
            <div className="space-y-3.5">
              <div>
                <label className="block text-gray-700 font-medium mb-1">Upload Gambar QRIS (PNG/JPG/WEBP)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrisFileChange}
                  className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-[#0A64BC] hover:file:bg-blue-100 cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-4">
                {paymentSettings.qrisUrl ? (
                  <img
                    src={paymentSettings.qrisUrl}
                    alt="Preview QRIS Pembayaran"
                    className="w-36 h-36 object-contain bg-white border border-gray-200 rounded-xl p-2"
                  />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-center text-[11px] text-gray-400 bg-gray-50 border border-dashed border-gray-200 rounded-xl p-3">
                    Belum ada gambar QRIS diunggah
                  </div>
                )}

                {paymentSettings.qrisUrl && (
                  <button
                    type="button"
                    onClick={() => setPaymentSettings({ ...paymentSettings, qrisUrl: '' })}
                    className="px-3 py-1.5 text-[11px] font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer"
                  >
                    Hapus QRIS
                  </button>
                )}
              </div>
            </div>

            {/* Daftar E-Wallet di bawah QRIS */}
            <div className="space-y-4 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-700">Daftar E-Wallet</span>
                <button
                  type="button"
                  onClick={handleAddEwallet}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#0A64BC] hover:bg-blue-100 font-semibold transition cursor-pointer"
                >
                  + Tambah E-Wallet
                </button>
              </div>

              {paymentSettings.ewallets.map((wallet, index) => (
                <div
                  key={wallet.id}
                  className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-700">
                      {paymentSettings.ewallets.length > 1
                        ? `E-Wallet ${index + 1}`
                        : 'Data E-Wallet'}
                    </span>
                    {paymentSettings.ewallets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveEwallet(wallet.id)}
                        className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-gray-700 font-medium mb-1">Jenis E-Wallet</label>
                    <input
                      type="text"
                      list="ewallet-provider-options"
                      placeholder="Contoh: DANA / OVO / GoPay"
                      value={wallet.provider}
                      onChange={(e) => handleEwalletChange(wallet.id, 'provider', e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 font-medium mb-1">Nomor E-Wallet / HP</label>
                    <input
                      type="text"
                      placeholder="Contoh: 081123456789"
                      value={wallet.accountNumber}
                      onChange={(e) => handleEwalletChange(wallet.id, 'accountNumber', e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 font-medium mb-1">Atas Nama E-Wallet</label>
                    <input
                      type="text"
                      placeholder="Contoh: PT Marlibu Tour & Travel"
                      value={wallet.accountHolder}
                      onChange={(e) => handleEwalletChange(wallet.id, 'accountHolder', e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0A64BC] text-gray-700 transition"
                    />
                  </div>
                </div>
              ))}

              <datalist id="ewallet-provider-options">
                <option value="DANA" />
                <option value="OVO" />
                <option value="GoPay" />
                <option value="ShopeePay" />
              </datalist>
            </div>
          </div>

          <div className="lg:col-span-2 pt-2">
            <button
              type="submit"
              className="px-4 py-2 bg-[#0A64BC] text-white font-semibold rounded-xl hover:bg-blue-700 transition shadow-xs cursor-pointer text-xs"
            >
              Simpan Rekening, E-Wallet & QRIS
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}