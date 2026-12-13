// Paystack: aggregator for cards and mobile money (MTN, Telecel, AirtelTigo)
// through one hosted checkout page. Used alongside the direct per-network
// adapters. Flow: initiatePayment returns an authorizationUrl, the seeker
// pays on Paystack's page, Paystack redirects back to the callback URL,
// and the frontend calls GET /payments/verify/:reference, which lands in
// verifyPayment below. Payouts to owners do not go through Paystack; they
// use the owner's own payout method (MTN / Telecel / bank).
const BASE_URL = "https://api.paystack.co";

function isConfigured() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}

function isDisbursementConfigured() {
  return false;
}

function notConfiguredError() {
  const err = new Error("Paystack isn't configured yet.");
  err.code = "PROVIDER_NOT_CONFIGURED";
  return err;
}

async function paystackFetch(path, options = {}) {
  if (!isConfigured()) throw notConfiguredError();
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.status === false) {
    const err = new Error(data.message || `Paystack request failed (${response.status})`);
    err.code = "PROVIDER_ERROR";
    throw err;
  }
  return data.data;
}

/**
 * Paystack amounts are in the currency's smallest unit (pesewas for GHS).
 */
async function initiatePayment({ amount, currency, reference, email, callbackUrl, note }) {
  if (!email) {
    const err = new Error("An email address is required for Paystack payments.");
    err.code = "PROVIDER_ERROR";
    throw err;
  }
  const data = await paystackFetch("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email,
      amount: Math.round(amount * 100),
      currency: currency || "GHS",
      reference,
      callback_url: callbackUrl,
      metadata: { note },
    }),
  });
  return { reference: data.reference || reference, authorizationUrl: data.authorization_url };
}

/**
 * expected = { amount, currency } from our own payment record. A success
 * only counts if Paystack reports the same amount and currency.
 */
async function verifyPayment(reference, expected) {
  let data;
  try {
    data = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`);
  } catch (err) {
    // Paystack answers "Transaction reference not found" until the seeker
    // actually reaches checkout; treat that as still pending.
    if (err.code === "PROVIDER_ERROR" && /not found/i.test(err.message)) {
      return { success: false, failed: false, pending: true };
    }
    throw err;
  }

  if (data.status === "success") {
    if (expected) {
      const paid = data.amount;
      const due = Math.round(expected.amount * 100);
      const sameCurrency = !expected.currency || data.currency === expected.currency;
      if (paid < due || !sameCurrency) {
        return { success: false, failed: true, pending: false };
      }
    }
    return { success: true, failed: false, paidAt: data.paid_at ? new Date(data.paid_at) : new Date() };
  }
  if (data.status === "failed" || data.status === "reversed") {
    return { success: false, failed: true, pending: false };
  }
  // abandoned / ongoing / pending / processing / queued: leave pending so
  // the seeker can still finish; they can start a new payment to retry.
  return { success: false, failed: false, pending: true };
}

async function disburse() {
  const err = new Error("Paystack isn't used for owner payouts.");
  err.code = "PROVIDER_NOT_CONFIGURED";
  throw err;
}

async function verifyDisbursement() {
  return { success: false, failed: false };
}

module.exports = { isConfigured, isDisbursementConfigured, initiatePayment, verifyPayment, disburse, verifyDisbursement };
