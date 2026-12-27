import { API_URL } from './apiConfig';

const originalFetch = window.fetch.bind(window);
let refreshPromise: Promise<'ok' | 'unauthorized' | 'error'> | null = null;

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/signup', '/auth/refresh', '/auth/logout', '/auth/verify-signup-otp'];

const refreshSession = async (): Promise<'ok' | 'unauthorized' | 'error'> => {
  if (!refreshPromise) {
    refreshPromise = originalFetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    })
      .then((res) => {
        if (res.ok) return 'ok' as const;
        if (res.status === 401) return 'unauthorized' as const;
        return 'error' as const;
      })
      .catch(() => 'error' as const)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const response = await originalFetch(input, init);

  if (
    response.status === 401 &&
    url.startsWith(API_URL) &&
    !SKIP_REFRESH_PATHS.some((path) => url.includes(path))
  ) {
    const refreshStatus = await refreshSession();
    if (refreshStatus === 'ok') {
      return originalFetch(input, init);
    }
    if (refreshStatus === 'unauthorized') {
      window.dispatchEvent(new Event('voicespend:session-expired'));
    }
  }

  return response;
};
