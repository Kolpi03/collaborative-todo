import type { PaginationMeta } from '@/types';

export const API_BASE = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface FieldError {
  field: string;
  message: string;
}

/** Errors thrown by the client carry the status and any per-field messages. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Maps validation errors onto react-hook-form field names. */
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries(this.errors.map((error) => [error.field, error.message]));
  }
}

const ACCESS_TOKEN_KEY = 'collabtodo.accessToken';
const REFRESH_TOKEN_KEY = 'collabtodo.refreshToken';

export const tokenStore = {
  get access(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  get refresh(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  set(accessToken: string, refreshToken?: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

/**
 * Shared promise for an in-flight refresh.
 *
 * Several queries usually fail with 401 at the same moment when the access
 * token expires. Without this, each one would trigger its own refresh and all
 * but the first would fail, because refresh tokens are single use on the server.
 */
let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = tokenStore.refresh;
  if (!refreshToken) return null;

  try {
    const response = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) {
      tokenStore.clear();
      return null;
    }

    const body = (await response.json()) as ApiEnvelope<{
      accessToken: string;
      refreshToken: string;
    }>;
    tokenStore.set(body.data.accessToken, body.data.refreshToken);
    return body.data.accessToken;
  } catch {
    tokenStore.clear();
    return null;
  }
}

function ensureRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Set for multipart uploads so the browser can add the boundary itself. */
  formData?: FormData;
  signal?: AbortSignal;
  /** Internal: prevents an infinite refresh loop. */
  retrying?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const headers: Record<string, string> = {};
  const token = tokenStore.access;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${API_BASE}/api${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    signal: options.signal,
    body: options.formData ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
  });

  // One transparent retry after refreshing an expired access token.
  if (response.status === 401 && !options.retrying && tokenStore.refresh) {
    const refreshed = await ensureRefresh();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, retrying: true });
    }
  }

  if (response.status === 204) {
    return { success: true, message: 'OK', data: null as T };
  }

  let payload: ApiEnvelope<T> & { errors?: FieldError[] };
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(response.status, 'The server returned an unreadable response');
  }

  if (!response.ok) {
    throw new ApiError(response.status, payload.message ?? 'Request failed', payload.errors ?? []);
  }

  return payload;
}

/** Convenience wrapper for the common case of only needing `data`. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await apiRequest<T>(path, options)).data;
}

export function downloadUrl(attachmentId: string): string {
  return `${API_BASE}/api/attachments/${attachmentId}/download`;
}

/**
 * Downloads a file with the auth header attached, then hands it to the browser
 * as a blob. A plain anchor href cannot carry the bearer token.
 */
export async function downloadAttachment(attachmentId: string, filename: string): Promise<void> {
  const response = await fetch(downloadUrl(attachmentId), {
    headers: tokenStore.access ? { Authorization: `Bearer ${tokenStore.access}` } : {},
    credentials: 'include',
  });

  if (!response.ok) {
    throw new ApiError(response.status, 'Could not download this file');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
