import { ApiError } from "./apiError";

// TODO: swap this for your deployed backend URL once Eliakim provisions
// hosting (e.g. https://api.rooma.elpi.dev). Reads from an environment
// variable so the same build can point at different backends without
// code changes — set VITE_API_BASE_URL in a .env file for local overrides,
// or as a build-time environment variable in production.
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api";

// Security model:
// - The access token (valid 15 minutes) lives only in memory, never in
//   localStorage, so an injected script can't lift it from storage.
// - The refresh token is an httpOnly cookie set by the API. Page scripts
//   can't read it at all; the browser just sends it to /api/auth/*.
// - After a page reload the app asks /auth/refresh for a new access token.
let accessToken: string | null = null;

// Remove tokens left in storage by older versions of the site.
try {
  localStorage.removeItem("rooma_access_token");
  localStorage.removeItem("rooma_refresh_token");
} catch {
  // Storage blocked: nothing to clean up.
}

// Sent on every request: the API requires it on cookie-authenticated
// endpoints as a cross-site request forgery guard.
const CSRF_HEADER = { "X-Requested-With": "rooma" };

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function clearTokens() {
  accessToken = null;
}

export interface SessionPayload<U> {
  accessToken: string;
  user: U;
}

// If several requests hit a 401 around the same time, they all wait on a
// single in-flight refresh.
let refreshPromise: Promise<SessionPayload<unknown> | null> | null = null;

/**
 * Gets a fresh access token using the refresh cookie. Resolves with the
 * session (token + user) or null when the user isn't signed in.
 */
export function refreshSession<U>(): Promise<SessionPayload<U> | null> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: CSRF_HEADER,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        if (!data?.accessToken) return null;
        accessToken = data.accessToken;
        return data as SessionPayload<unknown>;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise as Promise<SessionPayload<U> | null>;
}

/** Ends this device's session on the server and forgets the token. */
export async function serverLogout(): Promise<void> {
  const token = accessToken;
  accessToken = null;
  await fetch(`${BASE_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: { ...CSRF_HEADER, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  }).catch(() => undefined);
}

/** Headers for hand-built fetches (file uploads). */
export function authHeaders(): Record<string, string> {
  return { ...CSRF_HEADER, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) };
}

/**
 * fetch() for hand-built requests (file uploads) with the same auth and
 * one silent retry after refreshing an expired access token.
 */
export async function authedFetch(path: string, init: RequestInit): Promise<Response> {
  const send = () => fetch(`${BASE_URL}${path}`, { ...init, headers: authHeaders(), credentials: "include" });
  let response = await send();
  if (response.status === 401 && (await refreshSession())) {
    response = await send();
  }
  return response;
}

export { BASE_URL };

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  withAuth?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, withAuth = true } = options;

  async function doFetch(): Promise<Response> {
    const headers: Record<string, string> = { "Content-Type": "application/json", ...CSRF_HEADER };
    if (withAuth && accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }
    return fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  let response = await doFetch();

  // A 401 on an authenticated request usually means the access token
  // expired — try a silent refresh once and replay the request, rather
  // than immediately forcing the user back to the login page.
  if (response.status === 401 && withAuth) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await doFetch();
    } else {
      clearTokens();
      window.dispatchEvent(new Event("rooma:auth-expired"));
    }
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${response.status}`;
    const issues =
      data && typeof data === "object" && Array.isArray((data as { issues?: unknown }).issues)
        ? (data as { issues: ApiError["issues"] }).issues
        : undefined;
    const extra = data && typeof data === "object" ? (data as Record<string, unknown>) : undefined;
    throw new ApiError(response.status, message, issues, extra);
  }

  return data as T;
}

export const apiClient = {
  get: <T>(path: string, withAuth = true) => request<T>(path, { method: "GET", withAuth }),
  post: <T>(path: string, body?: unknown, withAuth = true) =>
    request<T>(path, { method: "POST", body, withAuth }),
  patch: <T>(path: string, body?: unknown, withAuth = true) =>
    request<T>(path, { method: "PATCH", body, withAuth }),
  delete: <T>(path: string, withAuth = true) => request<T>(path, { method: "DELETE", withAuth }),
};
