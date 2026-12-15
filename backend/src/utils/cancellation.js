// Cancellation policies. The share of the paid amount a guest gets back
// depends on how far ahead of check-in they cancel.
const DAY_MS = 24 * 60 * 60 * 1000;
const POLICIES = ["flexible", "moderate", "strict"];

const POLICY_TEXT = {
  flexible: "Full refund if you cancel at least 1 day before check-in. No refund after that.",
  moderate: "Full refund at least 5 days before check-in, half refund at least 1 day before, none after that.",
  strict: "Half refund if you cancel at least 7 days before check-in. No refund after that.",
};

/** Fraction (0 to 1) refunded for a cancellation made `now` for a stay starting `checkIn`. */
function refundFraction(policy, checkIn, now = new Date()) {
  if (!checkIn) return 1; // no dates (e.g. an enquiry): nothing has been used up
  const daysAhead = (new Date(checkIn).getTime() - now.getTime()) / DAY_MS;
  switch (policy) {
    case "flexible": return daysAhead >= 1 ? 1 : 0;
    case "strict": return daysAhead >= 7 ? 0.5 : 0;
    case "moderate":
    default:
      if (daysAhead >= 5) return 1;
      if (daysAhead >= 1) return 0.5;
      return 0;
  }
}

/** Refund amount in cents-safe form (2 decimals). */
function refundAmount(policy, checkIn, paidAmount, now = new Date()) {
  const amount = Math.round(Number(paidAmount) * refundFraction(policy, checkIn, now) * 100) / 100;
  return amount;
}

module.exports = { POLICIES, POLICY_TEXT, refundFraction, refundAmount };
