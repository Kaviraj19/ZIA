import { API_BASE_URL } from "@/lib/config";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { ApiErrorBody, TokenResponse } from "@/lib/types";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  // Skip the Authorization header + 401-refresh dance (used for auth endpoints).
  skipAuth?: boolean;
}

// Single-flight refresh: concurrent 401s share one refresh round-trip.
let refreshPromise: Promise<string | null> | null = null;

async function rawRefresh(): Promise<string | null> {
  const { getRefreshToken, setSession, clearSession } = useAuthStore.getState();
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearSession();
    return null;
  }

  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });

  if (!res.ok) {
    clearSession();
    return null;
  }

  const data = (await res.json()) as TokenResponse;
  setSession({
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
  });
  return data.access_token;
}

function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = rawRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function parseError(res: Response): Promise<ApiError> {
  let code = "http_error";
  let message = res.statusText || "Request failed";
  let details: unknown;
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>;
    if (body?.error) {
      code = body.error.code ?? code;
      message = body.error.message ?? message;
      details = body.error.details;
    }
  } catch {
    // Non-JSON error body; keep defaults.
  }
  return new ApiError(res.status, code, message, details);
}

async function doFetch(path: string, opts: RequestOptions): Promise<Response> {
  const { body, skipAuth, headers, ...rest } = opts;
  const finalHeaders = new Headers(headers);

  if (body !== undefined && !finalHeaders.has("Content-Type")) {
    finalHeaders.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const token = useAuthStore.getState().accessToken;
    if (token) finalHeaders.set("Authorization", `Bearer ${token}`);
  }

  return fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

/**
 * Core API request. Attaches the bearer token, and on a 401 transparently
 * refreshes the access token (once) and retries the original request.
 */
export async function apiFetch<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  let res = await doFetch(path, opts);

  if (res.status === 401 && !opts.skipAuth) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await doFetch(path, opts);
    }
  }

  if (!res.ok) {
    throw await parseError(res);
  }

  // 204 No Content.
  if (res.status === 204) return undefined as T;

  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
