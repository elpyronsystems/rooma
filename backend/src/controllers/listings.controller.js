const prisma = require("../config/prisma");
const { studentOnlyFilter, canAccessListing } = require("../utils/studentAccess");
const { alertSavedSearches } = require("../utils/searchAlerts");
const { attachSignedUrlsToListing, attachSignedUrlsToListings } = require("../utils/mediaUrls");
const { recordAudit } = require("../utils/audit");
const { applyBadges, BADGE_INCLUDE, BADGE_OWNER_FIELDS } = require("../utils/badges");

// Public contact fields to show on a listing so seekers can reach the
// provider, excludes passwordHash and anything else sensitive.
const OWNER_SELECT = {
  select: {
    id: true,
    fullName: true,
    phoneNumber: true,
    email: true,
    businessName: true,
    contactPhone: true,
    contactEmail: true,
    contactWhatsapp: true,
  },
};


// Same public fields, plus what the badges are computed from (removed before responding).
const OWNER_SELECT_WITH_BADGE_FIELDS = { select: { ...OWNER_SELECT.select, ...BADGE_OWNER_FIELDS } };

const EARTH_RADIUS_KM = 6371;

function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

/** Admins are always approved; providers need an admin's approval first. */
async function isApprovedProvider(user) {
  if (user.role === "admin") return true;
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { providerApprovedAt: true } });
  return Boolean(row?.providerApprovedAt);
}

/**
 * POST /api/listings
 * Creates a listing for the authenticated user (landlord/agent/hotel_manager).
 * Vertical-specific fields (hostelDetails, hotelDetails, etc.) are optional
 * and created alongside the base listing depending on `type`.
 */
async function createListing(req, res, next) {
  try {
    const {
      type, title, description, price, currency,
      priceNegotiable, address, latitude, longitude, cancellationPolicy, studentsOnly,
      hostelDetails, hotelDetails, rentalDetails, saleDetails, tourismDetails,
    } = req.body;

    if (!type || !title || price === undefined) {
      return res.status(400).json({ error: "type, title, and price are required" });
    }

    // A provider an admin hasn't approved yet can prepare listings, but they
    // stay out of public view (pending_review) until approval.
    const approved = await isApprovedProvider(req.user);

    // Tourism is its own line of business: only tourism operators (and admins)
    // post it, and tourism operators post nothing else.
    if (type === "tourism" ? !["tourism_operator", "admin"].includes(req.user.role) : req.user.role === "tourism_operator") {
      return res.status(403).json({ error: type === "tourism" ? "Only tourism operators can add tourism listings." : "Tourism operators can only add tourism listings." });
    }

    if (studentsOnly && !(type === "hostel" && ["institution", "admin"].includes(req.user.role))) {
      return res.status(403).json({ error: "Only institutions can limit a hostel to verified students." });
    }

    const listing = await prisma.listing.create({
      data: {
        ownerId: req.user.id,
        type,
        title,
        description,
        price,
        currency: currency || "GHS",
        priceNegotiable: !!priceNegotiable,
        ...(cancellationPolicy && { cancellationPolicy }),
        ...(studentsOnly && { studentsOnly: true }),
        address,
        latitude,
        longitude,
        // Listings go live immediately for now, there's no admin
        // moderation workflow yet, so gating on "pending_review" (which
        // nothing ever promotes to "active") made every new listing
        // invisible on Home/Hotels/Properties/Hostels/Explore. Revisit
        // this once an admin review flow exists.
        status: approved ? "active" : "pending_review",
        ...(type === "hostel" && hostelDetails
          ? { hostelDetails: { create: hostelDetails } }
          : {}),
        ...(type === "hotel" && hotelDetails
          ? { hotelDetails: { create: hotelDetails } }
          : {}),
        ...(type === "rental" && rentalDetails
          ? { rentalDetails: { create: rentalDetails } }
          : {}),
        ...(type === "sale" && saleDetails
          ? { saleDetails: { create: saleDetails } }
          : {}),
        ...(type === "tourism"
          ? { tourismDetails: { create: tourismDetails || {} } }
          : {}),
      },
      include: { hostelDetails: true, hotelDetails: true, rentalDetails: true, saleDetails: true, tourismDetails: true, owner: OWNER_SELECT },
    });

    alertSavedSearches(listing);
    res.status(201).json(listing);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/listings
 * Search & filter, supports the roadmap's "advanced filtering"
 * (type, price range, location, university).
 * Query params: type, minPrice, maxPrice, universityId, lat, lng, radiusKm
 */
async function searchListings(req, res, next) {
  try {
    // req.query has already been validated and type-coerced by the
    // searchListingsSchema middleware (e.g. minPrice is a real number, not a string).
    const { type, minPrice, maxPrice, universityId, search, lat, lng, minRating, bedrooms, furnished, sort, region, category } = req.query;
    const amenityList = String(req.query.amenities || "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 15);
    const nearMe = lat !== undefined && lng !== undefined;
    const radiusKm = req.query.radiusKm ?? 25;

    const hideStudentOnly = await studentOnlyFilter(req.user);
    const where = {
      status: "active",
      ...(hideStudentOnly.OR ? { AND: [hideStudentOnly] } : {}),
      ...(type ? { type } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? {
            price: {
              ...(minPrice !== undefined ? { gte: minPrice } : {}),
              ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
            },
          }
        : {}),
      ...(search ? { title: { contains: search, mode: "insensitive" } } : {}),
      ...(universityId ? { hostelDetails: { universityId } } : {}),
      ...(region || category ? { tourismDetails: { ...(region ? { region } : {}), ...(category ? { category } : {}) } } : {}),
      ...(minRating ? { averageRating: { gte: minRating } } : {}),
      ...(amenityList.length ? { hotelDetails: { amenities: { hasEvery: amenityList } } } : {}),
      ...(bedrooms !== undefined || furnished
        ? {
            OR: [
              { rentalDetails: { ...(bedrooms !== undefined ? { bedrooms: { gte: bedrooms } } : {}), ...(furnished ? { furnished: furnished === "true" } : {}) } },
              ...(furnished ? [] : [{ saleDetails: { bedrooms: { gte: bedrooms } } }]),
            ],
          }
        : {}),
      ...(nearMe
        ? {
            // Cheap bounding box first so the database does the narrowing;
            // the exact distance is worked out below.
            latitude: { gte: lat - radiusKm / 111, lte: lat + radiusKm / 111 },
            longitude: {
              gte: lng - radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01)),
              lte: lng + radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01)),
            },
          }
        : {}),
    };

    const listings = await prisma.listing.findMany({
      where,
      include: { media: { orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }] }, hostelDetails: true, hotelDetails: true, rentalDetails: true, saleDetails: true, tourismDetails: true, owner: OWNER_SELECT_WITH_BADGE_FIELDS, ...BADGE_INCLUDE },
      orderBy:
        sort === "price_asc" ? { price: "asc" }
        : sort === "price_desc" ? { price: "desc" }
        : sort === "rating" ? [{ averageRating: "desc" }, { ratingCount: "desc" }]
        : { createdAt: "desc" },
      take: nearMe ? 300 : 50,
    });

    let results = listings;
    if (nearMe) {
      results = listings
        .map((l) => ({
          ...l,
          distanceKm: Math.round(haversineKm(lat, lng, Number(l.latitude), Number(l.longitude)) * 10) / 10,
        }))
        .filter((l) => l.distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 50);
    }

    // Media URLs are stored as bare S3 keys (see controllers/media.controller.js) -
    // sign them into temporary, directly-usable URLs before responding.
    await attachSignedUrlsToListings(results);
    results.forEach(applyBadges);

    res.json(results);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/listings/:id
 */
async function getListing(req, res, next) {
  try {
    const listing = await prisma.listing.findUnique({
      where: { id: req.params.id },
      include: {
        media: { orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }] },
        hostelDetails: true,
        hotelDetails: { include: { listing: false } },
        roomTypes: true,
        rentalDetails: true,
        saleDetails: true,
        tourismDetails: true,
        owner: OWNER_SELECT_WITH_BADGE_FIELDS,
        ...BADGE_INCLUDE,
      },
    });

    // Only live listings are public. Inactive, draft or archived ones are
    // visible to their owner and admins only (anyone else sees "not found").
    const canSeeHidden = req.user && (req.user.role === "admin" || req.user.id === listing?.ownerId);
    if (!listing || (listing.status !== "active" && !canSeeHidden)) {
      return res.status(404).json({ error: "Listing not found" });
    }
    // Student-only hostels look like they don't exist to everyone else.
    if (!(await canAccessListing(listing, req.user))) {
      return res.status(404).json({ error: "Listing not found" });
    }

    // Count a view for the provider's dashboard (not their own, not hidden ones).
    if (listing.status === "active" && req.user?.id !== listing.ownerId) {
      Promise.resolve(prisma.listing.update({ where: { id: listing.id }, data: { viewCount: { increment: 1 } } })).catch(() => {});
    }

    await attachSignedUrlsToListing(listing);
    applyBadges(listing);

    res.json(listing);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/listings/mine
 * Returns every listing owned by the authenticated user, including
 * inactive ones, so an owner can manage their full portfolio, not just
 * what's publicly visible.
 */
async function getMyListings(req, res, next) {
  try {
    const listings = await prisma.listing.findMany({
      where: { ownerId: req.user.id },
      include: { media: { orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }] }, hostelDetails: true, hotelDetails: true, rentalDetails: true, saleDetails: true },
      orderBy: { createdAt: "desc" },
    });

    await attachSignedUrlsToListings(listings);

    res.json(listings);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/listings/:id
 * Updates a listing's own fields and/or its vertical-specific detail
 * record. Only the listing's owner or an admin may update it. Every
 * field is optional, send only what's changing.
 */
async function updateListing(req, res, next) {
  try {
    const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
    if (!listing) {
      return res.status(404).json({ error: "Listing not found" });
    }

    const isOwner = listing.ownerId === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: "Only the listing owner can update this listing" });
    }

    const {
      title, description, price, currency, priceNegotiable, address, latitude, longitude, status, cancellationPolicy, studentsOnly,
      hostelDetails, hotelDetails, rentalDetails, saleDetails, tourismDetails,
    } = req.body;

    if (studentsOnly === true && !(listing.type === "hostel" && ["institution", "admin"].includes(req.user.role))) {
      return res.status(403).json({ error: "Only institutions can limit a hostel to verified students." });
    }

    const approved = isAdmin || (await isApprovedProvider(req.user));

    const baseData = {
      ...(title !== undefined && { title }),
      ...(cancellationPolicy !== undefined && { cancellationPolicy }),
      ...(studentsOnly !== undefined && { studentsOnly }),
      ...(description !== undefined && { description }),
      ...(price !== undefined && { price }),
      ...(currency !== undefined && { currency }),
      ...(priceNegotiable !== undefined && { priceNegotiable }),
      ...(address !== undefined && { address }),
      ...(latitude !== undefined && { latitude }),
      ...(longitude !== undefined && { longitude }),
      // Owners can only toggle between active/inactive themselves, the
      // other statuses (draft, pending_review, archived) are reserved
      // for the admin moderation flow, so we ignore anything else here
      // unless the requester is an admin.
      // An owner also can't bring back a listing that moderation has taken
      // down (archived / pending review / draft): only admins can.
      ...(status !== undefined &&
        (isAdmin ||
          (["active", "inactive"].includes(status) &&
            ["active", "inactive"].includes(listing.status) &&
            (status === "inactive" || approved))) && { status }),
    };

    const detailUpdate = {};
    if (listing.type === "hostel" && hostelDetails) {
      detailUpdate.hostelDetails = { update: hostelDetails };
    }
    if (listing.type === "hotel" && hotelDetails) {
      detailUpdate.hotelDetails = { update: hotelDetails };
    }
    if (listing.type === "rental" && rentalDetails) {
      detailUpdate.rentalDetails = { update: rentalDetails };
    }
    if (listing.type === "tourism" && tourismDetails) {
      detailUpdate.tourismDetails = { upsert: { create: tourismDetails, update: tourismDetails } };
    }
    if (listing.type === "sale" && saleDetails) {
      detailUpdate.saleDetails = { update: saleDetails };
    }

    const updated = await prisma.listing.update({
      where: { id: listing.id },
      data: { ...baseData, ...detailUpdate },
      include: { media: { orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }] }, hostelDetails: true, hotelDetails: true, rentalDetails: true, saleDetails: true },
    });

    await attachSignedUrlsToListing(updated);

    await recordAudit({
      actorId: req.user.id,
      action: "listing.updated",
      entityType: "listing",
      entityId: listing.id,
      metadata: { changedFields: Object.keys(baseData), statusChanged: status !== undefined },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

module.exports = { createListing, searchListings, getListing, getMyListings, updateListing };
