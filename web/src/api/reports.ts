import { apiClient } from "./client";

export const REPORT_REASONS = [
  { value: "scam_or_fake", label: "Looks like a scam or fake" },
  { value: "wrong_info", label: "Wrong price, photos or details" },
  { value: "not_available", label: "No longer available" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Something else" },
] as const;

export async function reportListing(listingId: string, reason: string, details?: string): Promise<{ message: string }> {
  return apiClient.post(`/listings/${listingId}/report`, { reason, details: details || undefined });
}

export interface AdminReport {
  id: string;
  reason: string;
  details?: string | null;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
  reporter: string;
  listing?: { id: string; title: string; status: string; owner?: string };
}

export async function getAdminReports(): Promise<AdminReport[]> {
  return apiClient.get<AdminReport[]>("/admin/reports");
}

export async function reviewReport(id: string, status: "resolved" | "dismissed", takeDown = false): Promise<void> {
  await apiClient.patch(`/admin/reports/${id}`, { status, takeDown });
}
