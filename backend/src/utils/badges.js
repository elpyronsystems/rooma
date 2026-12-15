// Trust badges shown on listing cards and pages. They are worked out from
// facts in the database, a provider can't give themselves one.
const TOP_RATED_MIN_REVIEWS = 3;
const TOP_RATED_MIN_AVERAGE = 4.5;

// Extra fields needed to compute badges. Stripped again before responding.
const BADGE_INCLUDE = {
  documents: { select: { verified: true } },
};
const BADGE_OWNER_FIELDS = { role: true, providerApprovedAt: true };

function computeBadges(listing) {
  const owner = listing.owner || {};
  const badges = [];
  const approved = Boolean(owner.providerApprovedAt);
  if (approved) badges.push("verified_provider");
  if ((listing.documents || []).some((d) => d.verified)) badges.push("documents_verified");
  if (approved && owner.role === "institution") badges.push("institution");
  if (Number(listing.ratingCount) >= TOP_RATED_MIN_REVIEWS && Number(listing.averageRating) >= TOP_RATED_MIN_AVERAGE) {
    badges.push("top_rated");
  }
  return badges;
}

/** Adds `badges` and removes the internal fields used to compute them. */
function applyBadges(listing) {
  if (!listing) return listing;
  listing.badges = computeBadges(listing);
  delete listing.documents;
  // The private calendar feed token must never appear in public responses.
  delete listing.calendarToken;
  if (listing.owner) {
    delete listing.owner.role;
    delete listing.owner.providerApprovedAt;
  }
  return listing;
}

module.exports = { computeBadges, applyBadges, BADGE_INCLUDE, BADGE_OWNER_FIELDS, TOP_RATED_MIN_REVIEWS, TOP_RATED_MIN_AVERAGE };
