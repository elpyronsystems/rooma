import { apiClient } from "./client";

// Viewings
export interface Viewing {
  id: string; preferredDate: string; note?: string | null; status: "pending" | "confirmed" | "declined"; createdAt: string;
  listing: { id: string; title: string; address?: string; type: string };
  user?: { fullName: string; phoneNumber?: string };
}
export const requestViewing = (listingId: string, preferredDate: string, note?: string) =>
  apiClient.post<Viewing>(`/listings/${listingId}/viewings`, { preferredDate, note: note || undefined });
export const getMyViewings = () => apiClient.get<Viewing[]>("/viewings/mine");
export const getOwnerViewings = () => apiClient.get<Viewing[]>("/viewings/owner");
export const answerViewing = (id: string, status: "confirmed" | "declined") => apiClient.patch<{ id: string; status: string }>(`/viewings/${id}`, { status });

// Messages
export interface ConversationSummary { id: string; listing?: { id: string; title: string }; other: string; lastMessageAt: string; lastMessage: string; unread: number }
export interface ChatMessage { id: string; body: string; createdAt: string; mine: boolean }
export const startConversation = (listingId: string, body: string) => apiClient.post<{ id: string }>(`/listings/${listingId}/conversations`, { body });
export const getConversations = () => apiClient.get<ConversationSummary[]>("/conversations");
export const getMessages = (id: string) => apiClient.get<{ listing?: { id: string; title: string }; messages: ChatMessage[] }>(`/conversations/${id}/messages`);
export const sendMessage = (id: string, body: string) => apiClient.post<ChatMessage>(`/conversations/${id}/messages`, { body });

// Provider dashboard
export interface OwnerStats {
  totals: { listings: number; views: number; bookings: number; confirmed: number; pendingRequests: number; pendingViewings?: number; earned: number };
  listings: { id: string; title: string; type: string; status: string; views: number; rating: number; reviews: number; pending: number; confirmed: number; cancelled: number; earned: number }[];
}
export const getOwnerStats = () => apiClient.get<OwnerStats>("/owner/stats");

// Admin refunds
export interface AdminRefund { id: string; refundAmount: string; refundStatus: "pending" | "processed"; currency: string; cancelledAt?: string; listing?: { title: string }; user?: { fullName: string; phoneNumber?: string } }
export const getAdminRefunds = () => apiClient.get<AdminRefund[]>("/admin/refunds");
export const markRefundProcessed = (bookingId: string) => apiClient.patch(`/admin/bookings/${bookingId}/refund`);
