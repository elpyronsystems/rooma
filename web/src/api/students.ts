import type { ListingKind } from "./types";
import { apiClient } from "./client";

export const getStudentStatus = () => apiClient.get<{ verified: boolean; schoolEmail: string | null }>("/students/status");
export const startStudentVerification = (schoolEmail: string) => apiClient.post<{ message: string }>("/students/verify/start", { schoolEmail });
export const confirmStudentVerification = (code: string) => apiClient.post<{ verified: boolean }>("/students/verify/confirm", { code });

export interface SavedSearchFilters {
  type?: ListingKind;
  minPrice?: number; maxPrice?: number; search?: string; bedrooms?: number; furnished?: "true" | "false";
  universityId?: string; amenities?: string; lat?: number; lng?: number; radiusKm?: number;
}
export interface SavedSearch { id: string; name: string; filters: SavedSearchFilters; alertsOn: boolean; createdAt: string }
export const getSavedSearches = () => apiClient.get<SavedSearch[]>("/saved-searches");
export const createSavedSearch = (name: string, filters: SavedSearchFilters, alertsOn = true) => apiClient.post<SavedSearch>("/saved-searches", { name, filters, alertsOn });
export const setSavedSearchAlerts = (id: string, alertsOn: boolean) => apiClient.patch(`/saved-searches/${id}`, { alertsOn });
export const deleteSavedSearch = (id: string) => apiClient.delete(`/saved-searches/${id}`);
