'use client';

import { useRouter } from 'next/navigation';
import { Unplug, ArrowLeft } from 'lucide-react';
import { useIsLoggedIn } from '@/components/client-layout-wrapper';

export default function NotFound() {
  const router = useRouter();
  const isLoggedIn = useIsLoggedIn();

  const handleBack = () => {
    const isSameOriginReferrer =
      typeof document !== 'undefined' &&
      document.referrer !== '' &&
      document.referrer.startsWith(window.location.origin);

    if (isSameOriginReferrer && window.history.length > 1) {
      router.back();
    } else {
      router.replace(isLoggedIn ? '/dashboard' : '/login');
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 w-full min-h-[85vh] flex items-center justify-center font-sans">
      <div className="text-center space-y-4 max-w-md">
        <div className="flex justify-center">
          <Unplug className="w-11 h-11 text-[#0A64BC]" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A64BC]">
            404 Not Found
          </h1>

          <p className="text-xs sm:text-sm text-gray-500">
            Halaman tidak ditemukan atau alamat URL yang Anda masukkan salah.
          </p>
        </div>

        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0A64BC] text-xs font-medium text-white hover:bg-[#08529b] active:scale-[0.98] transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali
          </button>
        </div>
      </div>
    </div>
  );
}
