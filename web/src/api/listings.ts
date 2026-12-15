import { apiClient } from "./client";
import type { Listing, ListingKind, TourismCategory, TourismRegion } from "./types";

export interface SearchListingsParams {
  type?: ListingKind;
  minPrice?: number;
  maxPrice?: number;
  universityId?: string;
  search?: string;
  /** Both together: results come back nearest first with distanceKm. */
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "rating";
  minRating?: number;
  region?: TourismRegion;
  category?: TourismCategory;
}

export async function searchListings(params: SearchListingsParams = {}): Promise<Listing[]> {
  const query = new URLSearchParams();
  if (params.type) query.set("type", params.type);
  if (params.minPrice !== undefined) query.set("minPrice", String(params.minPrice));
  if (params.maxPrice !== undefined) query.set("maxPrice", String(params.maxPrice));
  if (params.universityId) query.set("universityId", params.universityId);
  if (params.search) query.set("search", params.search);
  if (params.lat !== undefined && params.lng !== undefined) {
    query.set("lat", params.lat.toFixed(5));
    query.set("lng", params.lng.toFixed(5));
    if (params.radiusKm) query.set("radiusKm", String(params.radiusKm));
  }

  if (params.sort) query.set("sort", params.sort);
  if (params.minRating) query.set("minRating", String(params.minRating));
  if (params.region) query.set("region", params.region);
  if (params.category) query.set("category", params.category);

  const queryString = query.toString();
  return apiClient.get<Listing[]>(`/listings${queryString ? `?${queryString}` : ""}`);
}

export interface CreateListingParams {
  type: ListingKind;
  title: string;
  description?: string;
  price: number;
  currency?: string;
  priceNegotiable?: boolean;
  cancellationPolicy?: "flexible" | "moderate" | "strict";
  studentsOnly?: boolean;
  address?: string;
  latitude?: number;
  longitude?: number;
  hostelDetails?: { roomType?: string; capacity?: number; distanceToCampusKm?: number };
  hotelDetails?: { starRating?: number; amenities?: string[] };
  rentalDetails?: { bedrooms?: number; bathrooms?: number; leaseTerm?: string; furnished?: boolean };
  saleDetails?: { bedrooms?: number; bathrooms?: number; landSizeSqm?: number };
  tourismDetails?: { category?: TourismCategory; region?: TourismRegion; country?: string; city?: string; durationText?: string; maxGuests?: number };
}

export async function createListing(params: CreateListingParams): Promise<Listing> {
  return apiClient.post<Listing>("/listings", params);
}

export async function getListing(id: string): Promise<Listing> {
  return apiClient.get<Listing>(`/listings/${id}`);
}

export async function getMyListings(): Promise<Listing[]> {
  return apiClient.get<Listing[]>("/listings/mine");
}

export interface UpdateListingParams {
  title?: string;
  description?: string;
  price?: number;
  currency?: string;
  priceNegotiable?: boolean;
  cancellationPolicy?: "flexible" | "moderate" | "strict";
  studentsOnly?: boolean;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  status?: "draft" | "pending_review" | "active" | "inactive" | "archived";
  hostelDetails?: { roomType?: string; capacity?: number; distanceToCampusKm?: number };
  hotelDetails?: { starRating?: number; amenities?: string[] };
  rentalDetails?: { bedrooms?: number; bathrooms?: number; leaseTerm?: string; furnished?: boolean };
  saleDetails?: { bedrooms?: number; bathrooms?: number; landSizeSqm?: number };
}

export async function updateListing(id: string, params: UpdateListingParams): Promise<Listing> {
  return apiClient.patch<Listing>(`/listings/${id}`, params);
}
