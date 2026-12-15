import { apiClient } from "./client";

export interface PublicTestimonial {
  id: string;
  quote: string;
  rating: number;
  author: string;
  role: string;
}

export interface AdminTestimonial {
  id: string;
  quote: string;
  rating: number;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  user: { fullName: string; role: string; email?: string | null };
}

export function getPublicTestimonials(): Promise<PublicTestimonial[]> {
  return apiClient.get<PublicTestimonial[]>("/testimonials", false);
}

export async function isTestimonialDue(): Promise<boolean> {
  const res = await apiClient.get<{ due: boolean }>("/testimonials/prompt");
  return res.due;
}

export function submitTestimonial(params: { quote: string; rating: number }): Promise<{ message: string }> {
  return apiClient.post<{ message: string }>("/testimonials", params);
}

export async function snoozeTestimonial(): Promise<void> {
  await apiClient.post<unknown>("/testimonials/snooze", {});
}

export function getAdminTestimonials(status?: string): Promise<AdminTestimonial[]> {
  return apiClient.get<AdminTestimonial[]>(`/admin/testimonials${status ? `?status=${status}` : ""}`);
}

export function reviewTestimonial(id: string, status: "approved" | "rejected" | "pending"): Promise<AdminTestimonial> {
  return apiClient.patch<AdminTestimonial>(`/admin/testimonials/${id}`, { status });
}
