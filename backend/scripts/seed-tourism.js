// Adds sample tourism places (mostly Ghana) so the Tourism page is not empty.
// Safe to run more than once: it only adds places that are not there yet.
//   DATABASE_URL=... node scripts/seed-tourism.js
//   DATABASE_URL=... node scripts/seed-tourism.js --remove     (deletes the samples)
// The places belong to an account nobody can sign in to, they are marked as
// samples in the description, and they cannot be booked.
const { PrismaClient } = require("@prisma/client");
const { SAMPLE_OWNER_EMAIL } = require("../src/utils/sample");

const NOTE = "Sample listing: the details and price are examples until a tourism operator adds this place.";

const PLACES = [
  { title: "Kakum canopy walk", price: 120, category: "park", region: "ghana", city: "Cape Coast", duration: "3 hours", max: 20, lat: 5.3506, lng: -1.3836,
    about: "Walk along rope bridges high above the rainforest in Kakum National Park, with a guide." },
  { title: "Cape Coast Castle tour", price: 80, category: "heritage", region: "ghana", city: "Cape Coast", duration: "2 hours", max: 30, lat: 5.1053, lng: -1.2466,
    about: "A guided visit to the castle and its museum, one of the most important heritage sites on the Gold Coast." },
  { title: "Elmina Castle and fishing harbour", price: 90, category: "heritage", region: "ghana", city: "Elmina", duration: "Half day", max: 25, lat: 5.0840, lng: -1.3500,
    about: "See the old castle, then the busy colourful fishing harbour below it." },
  { title: "Mole National Park safari", price: 350, category: "park", region: "ghana", city: "Larabanga", duration: "2 days", max: 12, lat: 9.2556, lng: -1.8540,
    about: "Walking and vehicle safaris to see elephants, antelope and birds in Ghana's biggest wildlife park." },
  { title: "Wli Waterfalls hike", price: 100, category: "adventure", region: "ghana", city: "Hohoe", duration: "Full day", max: 15, lat: 7.1333, lng: 0.6167,
    about: "Hike through the forest to the tallest waterfall in West Africa, with a swim at the bottom." },
  { title: "Labadi Beach day", price: 60, category: "beach", region: "accra", city: "Accra", duration: "All day", max: 40, lat: 5.5600, lng: -0.1450,
    about: "Sand, drumming, horse rides and fresh seafood on Accra's best known beach." },
  { title: "Kwame Nkrumah Memorial Park and museum", price: 50, category: "heritage", region: "accra", city: "Accra", duration: "2 hours", max: 30, lat: 5.5405, lng: -0.2075,
    about: "The mausoleum and museum of Ghana's first president, in the heart of Accra." },
  { title: "Accra street food and market walk", price: 150, category: "food", region: "accra", city: "Accra", duration: "4 hours", max: 10, lat: 5.5480, lng: -0.2050,
    about: "Taste kenkey, waakye, kelewele and more with a local guide, and see how the markets work." },
  { title: "Lake Bosumtwi day trip", price: 130, category: "adventure", region: "ghana", city: "Kumasi", duration: "Full day", max: 20, lat: 6.5000, lng: -1.4167,
    about: "Ghana's only natural lake: kayak, swim and eat tilapia on the shore." },
  { title: "Nzulezu stilt village by canoe", price: 140, category: "culture", region: "ghana", city: "Beyin", duration: "Half day", max: 12, lat: 5.0167, lng: -2.6500,
    about: "Paddle through the wetlands to a village built entirely on stilts over the water." },
  { title: "Boti Falls and Umbrella Rock", price: 70, category: "attraction", region: "ghana", city: "Koforidua", duration: "Half day", max: 25, lat: 6.2167, lng: -0.1500,
    about: "Twin waterfalls and a rock that looks like an umbrella, close to Accra." },
  { title: "Larabanga Mosque and village visit", price: 60, category: "culture", region: "ghana", city: "Larabanga", duration: "2 hours", max: 20, lat: 9.2111, lng: -1.8517,
    about: "Visit one of the oldest mosques in West Africa, in the Sudanese mud-brick style." },
  { title: "Pyramids of Giza day tour", price: 900, category: "heritage", region: "africa", country: "Egypt", city: "Cairo", duration: "Full day", max: 15, lat: 29.9792, lng: 31.1342,
    about: "The pyramids and the Sphinx with a guide, including pick up from Cairo." },
  { title: "Santorini sunset sailing", price: 1800, category: "tour", region: "beyond", country: "Greece", city: "Santorini", duration: "5 hours", max: 12, lat: 36.3932, lng: 25.4615,
    about: "Sail around the volcanic island and watch the sun go down from the water." },
];

// Free photos from Wikimedia Commons (credited in each description). They are
// stored as full links; the API returns links outside our own bucket as they are.
const PHOTOS = {
  "Kakum canopy walk": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Canopy_walkway_in_Kakum_National_Park_6.jpg/960px-Canopy_walkway_in_Kakum_National_Park_6.jpg", by: "Ibnali1", licence: "CC BY-SA 4.0" },
  "Cape Coast Castle tour": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/Castle%2C_Cape_Coast_%28P1100223%29.jpg/960px-Castle%2C_Cape_Coast_%28P1100223%29.jpg", by: "Matti Blume", licence: "CC BY-SA 4.0" },
  "Elmina Castle and fishing harbour": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Elmina_Castle_-_Ghana.jpg/960px-Elmina_Castle_-_Ghana.jpg", by: "Damien Halleux Radermecker", licence: "CC BY-SA 2.0" },
  "Mole National Park safari": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Mole_National_Park%2C_West_Gonja_%28P1100448%29.jpg/960px-Mole_National_Park%2C_West_Gonja_%28P1100448%29.jpg", by: "Matti Blume", licence: "CC BY-SA 4.0" },
  "Wli Waterfalls hike": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Wli_waterfalls_peak.jpg/960px-Wli_waterfalls_peak.jpg", by: "AbbeythanAnai", licence: "CC BY-SA 4.0" },
  "Labadi Beach day": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Labadi_beach_3.jpg/960px-Labadi_beach_3.jpg", by: "Cca Raheem", licence: "CC BY 4.0" },
  "Kwame Nkrumah Memorial Park and museum": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Kwame_Nkrumah_artworks_at_Kwame_Nkrumah_Mausoleum.jpg/960px-Kwame_Nkrumah_artworks_at_Kwame_Nkrumah_Mausoleum.jpg", by: "Maame1Yaa", licence: "CC BY 4.0" },
  "Accra street food and market walk": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Tomato_sellers_9_-_Ghana.jpeg/960px-Tomato_sellers_9_-_Ghana.jpeg", by: "Runjiv", licence: "CC BY-SA 4.0" },
  "Lake Bosumtwi day trip": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Lake_Bosomtwe_view.jpg/960px-Lake_Bosomtwe_view.jpg", by: "Samuel Adu Amankwaah", licence: "CC BY-SA 4.0" },
  "Nzulezu stilt village by canoe": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Nzulezu_stilt_village.jpg/960px-Nzulezu_stilt_village.jpg", by: "Luke Bosman", licence: "CC BY-SA 1.0" },
  "Boti Falls and Umbrella Rock": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Boti_Falls_Ghana_%283%29.jpg/960px-Boti_Falls_Ghana_%283%29.jpg", by: "Lauren Gardenbelle Fritts", licence: "CC BY-SA 2.0" },
  "Larabanga Mosque and village visit": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Larabanga_Mosque_Ghana.jpg/960px-Larabanga_Mosque_Ghana.jpg", by: "Sathyan Velumani", licence: "CC BY-SA 3.0" },
  "Pyramids of Giza day tour": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Great_Sphinx_of_Giza_%28%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D9%87%D9%88%D9%84%29.jpg/960px-Great_Sphinx_of_Giza_%28%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D9%87%D9%88%D9%84%29.jpg", by: "Petar Milosevic", licence: "CC BY-SA 4.0" },
  "Santorini sunset sailing": { url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Oia_-_Santorini_2019.jpg/960px-Oia_-_Santorini_2019.jpg", by: "Anna Tsolidou", licence: "CC BY-SA 4.0" },
};

async function main() {
  const prisma = new PrismaClient();
  try {
    const owner = await prisma.user.findUnique({ where: { email: SAMPLE_OWNER_EMAIL } });
    if (process.argv.includes("--remove")) {
      if (owner) {
        await prisma.listing.deleteMany({ where: { ownerId: owner.id } });
        await prisma.user.delete({ where: { id: owner.id } });
      }
      console.log("Sample tourism places removed.");
      return;
    }
    const ownerId = owner
      ? owner.id
      : (await prisma.user.create({
          data: {
            fullName: "Rooma sample places",
            email: SAMPLE_OWNER_EMAIL,
            role: "tourism_operator",
            providerApprovedAt: new Date(),
            emailVerifiedAt: new Date(),
            // No password and no phone number: nobody can sign in to this account.
          },
        })).id;
    let added = 0;
    let photosAdded = 0;
    for (const p of PLACES) {
      const photo = PHOTOS[p.title];
      const credit = photo ? `\nPhoto: ${photo.by}, ${photo.licence}, via Wikimedia Commons.` : "";
      const exists = await prisma.listing.findFirst({ where: { ownerId, title: p.title }, include: { media: true } });
      if (exists) {
        // Places added earlier get their photo now.
        if (photo && exists.media.length === 0) {
          await prisma.listing.update({
            where: { id: exists.id },
            data: {
              description: `${p.about}\n\n${NOTE}${credit}`,
              media: { create: { mediaType: "image", url: photo.url, displayOrder: 0, isCover: true } },
            },
          });
          photosAdded += 1;
        }
        continue;
      }
      await prisma.listing.create({
        data: {
          ownerId, type: "tourism", title: p.title, description: `${p.about}\n\n${NOTE}${credit}`,
          ...(photo ? { media: { create: { mediaType: "image", url: photo.url, displayOrder: 0, isCover: true } } } : {}),
          price: p.price, currency: "GHS", status: "active", address: `${p.city}, ${p.country || "Ghana"}`,
          latitude: p.lat, longitude: p.lng,
          tourismDetails: { create: { category: p.category, region: p.region, country: p.country || "Ghana", city: p.city, durationText: p.duration, maxGuests: p.max } },
        },
      });
      added += 1;
    }
    console.log(`Added ${added} sample tourism places (${PLACES.length - added} were already there). Photos added to ${photosAdded} older places.`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
