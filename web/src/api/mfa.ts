import { apiClient, setAccessToken, type SessionPayload } from "./client";
import type { User } from "./types";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";

/** Returned by login when the account has a second step turned on. */
export interface MfaChallenge {
  mfaRequired: true;
  mfaToken: string;
  methods: { passkey: boolean; authenticatorApp: boolean };
}

export function isMfaChallenge(value: unknown): value is MfaChallenge {
  return typeof value === "object" && value !== null && (value as MfaChallenge).mfaRequired === true;
}

export interface PasskeyInfo {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface MfaStatus {
  available: boolean;
  /** Admin accounts: fingerprint / face ID only. */
  passkeyOnly?: boolean;
  authenticatorApp: boolean;
  passkeys: PasskeyInfo[];
  recoveryCodesLeft: number;
}

// ---- finishing a login

export async function loginWithCode(mfaToken: string, code: string): Promise<User> {
  const res = await apiClient.post<SessionPayload<User>>("/auth/mfa/login/code", { mfaToken, code }, false);
  setAccessToken(res.accessToken);
  return res.user;
}

export function loginPasskeyOptions(mfaToken: string) {
  return apiClient.post<{ options: PublicKeyCredentialRequestOptionsJSON; challengeToken: string }>(
    "/auth/mfa/login/passkey/options", { mfaToken }, false
  );
}

export async function loginWithPasskey(mfaToken: string, challengeToken: string, response: unknown): Promise<User> {
  const res = await apiClient.post<SessionPayload<User>>("/auth/mfa/login/passkey", { mfaToken, challengeToken, response }, false);
  setAccessToken(res.accessToken);
  return res.user;
}

// ---- managing it (signed in)

export const getMfaStatus = () => apiClient.get<MfaStatus>("/auth/mfa");

export function passkeyRegisterOptions(password?: string) {
  return apiClient.post<{ options: PublicKeyCredentialCreationOptionsJSON; challengeToken: string }>(
    "/auth/mfa/passkey/options", { password }
  );
}

export function passkeyRegister(challengeToken: string, response: unknown, deviceName: string) {
  return apiClient.post<{ id: string; recoveryCodes: string[] | null }>(
    "/auth/mfa/passkey/register", { challengeToken, response, deviceName }
  );
}

export const removePasskey = (id: string, password?: string) =>
  apiClient.post<{ message: string }>(`/auth/mfa/passkey/${id}/remove`, { password });

export const totpSetup = (password?: string) =>
  apiClient.post<{ secret: string; otpauthUrl: string }>("/auth/mfa/totp/setup", { password });

export const totpEnable = (code: string) =>
  apiClient.post<{ message: string; recoveryCodes: string[] | null }>("/auth/mfa/totp/enable", { code });

export const totpDisable = (password?: string) =>
  apiClient.post<{ message: string }>("/auth/mfa/totp/disable", { password });

export const regenerateRecoveryCodes = (password?: string) =>
  apiClient.post<{ recoveryCodes: string[] }>("/auth/mfa/recovery", { password });
