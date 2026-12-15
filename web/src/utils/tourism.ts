import type { TourismCategory, TourismRegion } from "../api/types";

export const TOURISM_REGIONS: { key: TourismRegion; label: string; blurb: string }[] = [
  { key: "accra", label: "Accra", blurb: "Beaches, museums, markets, food and nightlife in the capital" },
  { key: "ghana", label: "Ghana", blurb: "Waterfalls, castles, parks and culture across the country" },
  { key: "africa", label: "Africa", blurb: "Safaris, coasts and heritage beyond Ghana's borders" },
  { key: "beyond", label: "Beyond", blurb: "Trips and experiences anywhere else in the world" },
];

export const TOURISM_CATEGORIES: { key: TourismCategory; label: string }[] = [
  { key: "attraction", label: "Attractions" },
  { key: "tour", label: "Tours" },
  { key: "park", label: "Parks and nature" },
  { key: "beach", label: "Beaches" },
  { key: "heritage", label: "Heritage" },
  { key: "culture", label: "Culture" },
  { key: "adventure", label: "Adventure" },
  { key: "lodge", label: "Lodges and stays" },
  { key: "food", label: "Food and drink" },
];

export const regionLabel = (k?: string | null) => TOURISM_REGIONS.find((r) => r.key === k)?.label ?? "";
export const categoryLabel = (k?: string | null) => TOURISM_CATEGORIES.find((c) => c.key === k)?.label ?? "";
