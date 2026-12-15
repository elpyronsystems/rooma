import { apiClient, setAccessToken, refreshSession, serverLogout, type SessionPayload } from "./client";
import type { User, UserRole } from "./types";
import { isMfaChallenge, type MfaChallenge } from "./mfa";

interface SignupResponse {
  message: string;
  userId: string;
}

export interface ActiveSession {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

export async function signup(params: {
  fullName: string;
  phoneNumber: string;
  password: string;
  email: string;
  role: UserRole;
}): Promise<string> {
  const response = await apiClient.post<SignupResponse>("/auth/signup", params, false);
  return response.userId;
}

export async function adminSignup(params: {
  fullName: string;
  phoneNumber: string;
  password: string;
  email: string;
  gateToken: string;
}): Promise<string> {
  const response = await apiClient.post<SignupResponse>("/auth/admin-signup", params, false);
  return response.userId;
}

export async function verifyOtp(userId: string, code: string): Promise<void> {
  await apiClient.post("/auth/verify-otp", { userId, code }, false);
}

export async function resendCode(userId: string): Promise<void> {
  await apiClient.post("/auth/resend-code", { userId }, false);
}

/** First gate for the admin area: trade the access code for a 15-minute pass. */
export async function checkAdminInvite(token: string): Promise<{ fullName: string; email: string }> {
  return apiClient.post<{ fullName: string; email: string }>("/auth/admin-invite/check", { token }, false);
}

export async function acceptAdminInvite(params: { token: string; accessCode: string; password: string }): Promise<string> {
  const response = await apiClient.post<{ message: string }>("/auth/admin-invite/accept", params, false);
  return response.message;
}

export async function adminGate(accessCode: string): Promise<string> {
  const response = await apiClient.post<{ gateToken: string }>("/auth/admin-gate", { accessCode }, false);
  return response.gateToken;
}

export async function login(identifier: string, password: string, gateToken?: string): Promise<User | MfaChallenge> {
  const response = gateToken
    ? await apiClient.post<SessionPayload<User> | MfaChallenge>("/auth/admin-login", { identifier, password, gateToken }, false)
    : await apiClient.post<SessionPayload<User> | MfaChallenge>("/auth/login", { identifier, password }, false);
  // A second step is still needed: no session exists yet.
  if (isMfaChallenge(response)) return response;
  setAccessToken(response.accessToken);
  return response.user;
}

export async function oauthLogin(provider: "google" | "microsoft", idToken: string): Promise<User> {
  const response = await apiClient.post<SessionPayload<User>>("/auth/oauth", { provider, idToken }, false);
  setAccessToken(response.accessToken);
  return response.user;
}

/** Restores the signed-in user after a page reload, using the refresh cookie. */
export async function restoreSession(): Promise<User | null> {
  const session = await refreshSession<User>();
  return session?.user ?? null;
}

export function logout(): Promise<void> {
  return serverLogout();
}

export async function logoutEverywhere(): Promise<void> {
  await apiClient.post("/auth/logout-all");
  setAccessToken(null);
}

export function listSessions(): Promise<ActiveSession[]> {
  return apiClient.get<ActiveSession[]>("/auth/sessions");
}

export async function revokeSession(id: string): Promise<void> {
  await apiClient.delete(`/auth/sessions/${id}`);
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<string> {
  const res = await apiClient.post<{ message: string }>("/auth/change-password", { currentPassword, newPassword });
  return res.message;
}

export async function forgotPassword(email: string): Promise<string> {
  const res = await apiClient.post<{ message: string }>("/auth/forgot-password", { email }, false);
  return res.message;
}

export async function resetPassword(token: string, newPassword: string): Promise<string> {
  const res = await apiClient.post<{ message: string }>("/auth/reset-password", { token, newPassword }, false);
  return res.message;
}

export function getMe(): Promise<User & { hasPassword: boolean }> {
  return apiClient.get<User & { hasPassword: boolean }>("/auth/me");
}
