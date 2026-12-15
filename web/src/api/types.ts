export type UserRole = "seeker" | "landlord" | "agent" | "hotel_manager" | "institution" | "real_estate" | "tourism_operator" | "admin";

export interface User {
  id: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  role: UserRole;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  /** Landlords, agents and hotel managers need an admin's approval before their listings go public. */
  providerApproved?: boolean;
}

export interface ApiIssue {
  field: string;
  message: string;
}

export interface ListingMedia {
  id: string;
  mediaType: "image" | "video";
  url: string;
  displayOrder?: number;
  isCover?: boolean;
}

export interface HotelDetails {
  starRating?: number;
  amenities?: string[];
}

export interface RentalDetails {
  bedrooms?: number;
  bathrooms?: number;
  leaseTerm?: string;
  furnished?: boolean;
}

export type ListingKind = "hostel" | "hotel" | "rental" | "sale" | "tourism";
export type TourismRegion = "accra" | "ghana" | "africa" | "beyond";
export type TourismCategory = "attraction" | "tour" | "park" | "beach" | "heritage" | "culture" | "adventure" | "lodge" | "food";
export interface TourismDetails {
  category: TourismCategory;
  region: TourismRegion;
  country: string;
  city?: string | null;
  durationText?: string | null;
  maxGuests?: number | null;
}

export interface SaleDetails {
  bedrooms?: number;
  bathrooms?: number;
  landSizeSqm?: string;
  ownershipVerified?: boolean;
}

export interface HostelDetails {
  roomType?: string;
  capacity?: number;
  distanceToCampusKm?: string;
}

export interface RoomType {
  id: string;
  name: string;
  pricePerNight: string;
  capacity: number;
  quantityAvailable: number;
}

export interface OwnerContact {
  id: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  businessName?: string;
  contactPhone?: string;
  contactEmail?: string;
  contactWhatsapp?: string;
}

export type CancellationPolicy = "flexible" | "moderate" | "strict";

export type BadgeKey = "verified_provider" | "documents_verified" | "institution" | "top_rated";

export interface Listing {
  badges?: BadgeKey[];
  cancellationPolicy?: CancellationPolicy;
  studentsOnly?: boolean;
  id: string;
  type: ListingKind;
  title: string;
  description?: string;
  price: string;
  currency: string;
  priceNegotiable: boolean;
  status: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  /** Only present on "near me" results. */
  distanceKm?: number;
  averageRating: string;
  ratingCount: number;
  createdAt?: string;
  media: ListingMedia[];
  hotelDetails?: HotelDetails | null;
  rentalDetails?: RentalDetails | null;
  saleDetails?: SaleDetails | null;
  tourismDetails?: TourismDetails | null;
  hostelDetails?: HostelDetails | null;
  roomTypes?: RoomType[];
  owner?: OwnerContact;
}

export interface Rating {
  id: string;
  rating: number;
  comment?: string;
  createdAt: string;
  /** Every public review comes from a confirmed booking. */
  verifiedStay?: boolean;
  user?: { fullName: string };
}

export interface Booking {
  id: string;
  listingId: string;
  roomTypeId?: string;
  status: "pending" | "confirmed" | "rejected" | "cancelled" | "completed";
  checkIn?: string;
  checkOut?: string;
  totalAmount: string;
  currency: string;
  createdAt?: string;
  refundAmount?: string | null;
  refundStatus?: "pending" | "processed" | "none" | null;
  listing?: { id: string; title: string; address?: string; type: string; currency: string; cancellationPolicy?: CancellationPolicy };
  roomType?: { id: string; name: string };
  user?: { id: string; fullName: string; phoneNumber?: string };
}
