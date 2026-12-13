import { apiClient } from "./client";

export interface PayoutSettings {
  payoutMethod?: "mtn_momo" | "telecel_cash" | "bank" | "";
  payoutMomoNumber?: string;
  payoutBankName?: string;
  payoutBankAccountNumber?: string;
  payoutBankAccountName?: string;
}

export async function getMyPayoutSettings(): Promise<PayoutSettings> {
  return apiClient.get<PayoutSettings>("/payout/me");
}

// currentPassword: the server asks for it again before changing where money
// is paid out, so a stolen session can't redirect payouts.
export async function updateMyPayoutSettings(
  params: PayoutSettings & { currentPassword?: string }
): Promise<PayoutSettings> {
  return apiClient.patch<PayoutSettings>("/payout/me", params);
}

export async function getPlatformPayoutSettings(): Promise<PayoutSettings> {
  return apiClient.get<PayoutSettings>("/admin/payout-settings");
}

export async function updatePlatformPayoutSettings(
  params: PayoutSettings & { currentPassword?: string }
): Promise<PayoutSettings> {
  return apiClient.patch<PayoutSettings>("/admin/payout-settings", params);
}
