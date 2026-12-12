
// Menambahkan token admin ke semua request yang menuju backend.
const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

if (typeof window !== 'undefined') {
  const w = window as Window & { __authFetch?: boolean };

  if (!w.__authFetch) {
    w.__authFetch = true;

    const originalFetch = window.fetch.bind(window);
    const apiOrigin = new URL(API_URL, window.location.origin).origin;

    // Login email/password menggunakan token dari localStorage.
    // Login Google menggunakan token dari session NextAuth.
    const getToken = async (): Promise<string> => {
      const saved = localStorage.getItem('admin_token');

      if (saved) return saved;

      try {
        const res = await originalFetch('/api/auth/session');
        if (!res.ok) return '';

        const session = await res.json();
        return session?.backendToken || '';
      } catch {
        return '';
      }
    };

    window.fetch = async (input, init) => {
      const url =
        input instanceof Request ? input.url : String(input);

      if (
        new URL(url, window.location.origin).origin !== apiOrigin
      ) {
        return originalFetch(input, init);
      }

      const headers = new Headers(
        init?.headers ??
          (input instanceof Request ? input.headers : undefined)
      );

      const current = headers.get('Authorization');

      if (
        !current ||
        /^Bearer\s*(null|undefined)?$/i.test(current)
      ) {
        const token = await getToken();

        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
      }

      return originalFetch(input, { ...init, headers });
    };
  }
}

// Sinkronisasi token Google dari session NextAuth ke localStorage.
// Beberapa halaman admin membaca admin_token secara langsung.
export async function syncAdminToken(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    const res = await fetch('/api/auth/session');

    if (!res.ok) return;

    const session = await res.json();
    const backendToken = session?.backendToken;

    if (backendToken) {
      localStorage.setItem('admin_token', backendToken);
    }
  } catch (error) {
    console.error('Gagal menyinkronkan token admin:', error);
  }
}
