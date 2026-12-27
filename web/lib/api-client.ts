export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export const AUTH_NOTICE_KEY = 'authNotice';

// Token hết hạn / tài khoản bị khóa giữa phiên: xóa phiên, báo lý do và về trang đăng nhập
function endSession(message: string) {
  if (typeof window === 'undefined' || !localStorage.getItem('accessToken')) return;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('passwordResetRequired');
  sessionStorage.setItem(AUTH_NOTICE_KEY, message);
  window.dispatchEvent(new Event('auth-changed'));
  if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
}

interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: object | FormData;
  token?: string | null;
}

export async function apiRequest<T>(
  endpoint: string,
  { method = 'GET', body, token }: ApiRequestOptions = {},
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers: {
      ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined
      ? undefined
      : isFormData
        ? body
        : JSON.stringify(body),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.message;
    const text = Array.isArray(message)
      ? message.join(', ')
      : message || `Yêu cầu thất bại (${res.status})`;
    if (res.status === 401 && token) endSession(text);
    throw new Error(text);
  }

  return data as T;
}

export async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...headers,
      ...options?.headers,
    },
  });

  if (!res.ok) {
    if (res.status === 401 && headers['Authorization']) {
      const data = await res.json().catch(() => null);
      endSession(data?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    throw new Error(`API Error: ${res.status} ${res.statusText}`);
  }

  return res.json();
}
