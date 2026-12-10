// Menambahkan token admin ke semua request yang menuju backend.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

if (typeof window !== 'undefined') {
  const w = window as Window & { __authFetch?: boolean };

  if (!w.__authFetch) {
    w.__authFetch = true;

    const originalFetch = window.fetch.bind(window);
    const apiOrigin = new URL(API_URL, window.location.origin).origin;

    // Login email/password: token ada di localStorage.
    // Login Google: token ada di session NextAuth.
    const getToken = async (): Promise<string> => {
      const saved = localStorage.getItem('admin_token');
      if (saved) return saved;

      try {
        const res = await originalFetch('/api/auth/session');
        const session = await res.json();
        return session?.backendToken || '';
      } catch {
        return '';
      }
    };

    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);

      if (new URL(url, window.location.origin).origin !== apiOrigin) {
        return originalFetch(input, init);
      }

      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined)
      );
      const current = headers.get('Authorization');

      if (!current || /^Bearer\s*(null|undefined)?$/i.test(current)) {
        const token = await getToken();
        if (token) headers.set('Authorization', `Bearer ${token}`);
      }

      return originalFetch(input, { ...init, headers });
    };
  }
}