import { CategoryListingsPage } from "./CategoryListingsPage";

// General search across everything Rooma lists. Tourism has its own page at /tourism.
export function ExplorePage() {
  return (
    <CategoryListingsPage
      heroTitle="Explore Rooma"
      heroSubtitle="Search across hostels, hotels, rentals, homes for sale and tourism, all in one place."
    />
  );
}
