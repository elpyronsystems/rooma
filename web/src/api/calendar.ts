import { apiClient } from "./client";
import type { CancellationPolicy } from "./types";

export interface UnavailableRange { from: string; to: string; kind: "closed" | "booked" }
export interface Availability { cancellationPolicy: CancellationPolicy; unavailable: UnavailableRange[] }
export interface ListingBlock { id: string; startDate: string; endDate: string; note?: string | null }

export const getAvailability = (listingId: string) => apiClient.get<Availability>(`/listings/${listingId}/availability`, false);
export const getBlocks = (listingId: string) => apiClient.get<{ blocks: ListingBlock[]; calendarToken: string | null }>(`/listings/${listingId}/blocks`);
export const addBlock = (listingId: string, startDate: string, endDate: string, note?: string) =>
  apiClient.post<ListingBlock>(`/listings/${listingId}/blocks`, { startDate, endDate, note: note || undefined });
export const removeBlock = (listingId: string, blockId: string) => apiClient.delete(`/listings/${listingId}/blocks/${blockId}`);
export const newCalendarToken = (listingId: string) => apiClient.post<{ calendarToken: string }>(`/listings/${listingId}/calendar-token`, {});
