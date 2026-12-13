const prisma = require("../config/prisma");
const { recordAudit } = require("../utils/audit");
const { sendSecurityNotice } = require("../utils/securityEmails");

const PAYOUT_SELECT = {
  payoutMethod: true,
  payoutMomoNumber: true,
  payoutBankName: true,
  payoutBankAccountNumber: true,
  payoutBankAccountName: true,
};

/**
 * GET /api/payout/me
 * The authenticated user's own payout destination — where their 95%
 * share of a booking payment gets sent.
 */
async function getMyPayoutSettings(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: PAYOUT_SELECT });
    res.json(user);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/payout/me
 */
async function updateMyPayoutSettings(req, res, next) {
  try {
    const { payoutMethod, payoutMomoNumber, payoutBankName, payoutBankAccountNumber, payoutBankAccountName } =
      req.body;

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        payoutMethod: payoutMethod ?? null,
        payoutMomoNumber: payoutMomoNumber ?? null,
        payoutBankName: payoutBankName ?? null,
        payoutBankAccountNumber: payoutBankAccountNumber ?? null,
        payoutBankAccountName: payoutBankAccountName ?? null,
      },
      select: PAYOUT_SELECT,
    });

    // Where money goes is a prime target for a hijacked session: record
    // every change and tell the owner by email.
    await recordAudit({
      actorId: req.user.id,
      action: "payout.settings_changed",
      entityType: "user",
      entityId: req.user.id,
      metadata: { ip: req.ip, payoutMethod: updated.payoutMethod },
    });
    const owner = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (owner) {
      sendSecurityNotice(
        owner,
        "Payout details changed",
        "The account your Rooma booking payouts are sent to was just changed."
      ).catch(() => {});
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/payout-settings
 * Where Rooma's own 5% commission gets sent — a single platform-wide
 * setting, not per-user.
 */
async function getPlatformPayoutSettings(req, res, next) {
  try {
    const settings = await prisma.platformPayoutSettings.findUnique({ where: { id: "singleton" } });
    res.json(
      settings || {
        payoutMethod: null,
        payoutMomoNumber: null,
        payoutBankName: null,
        payoutBankAccountNumber: null,
        payoutBankAccountName: null,
      }
    );
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/payout-settings
 */
async function updatePlatformPayoutSettings(req, res, next) {
  try {
    const { payoutMethod, payoutMomoNumber, payoutBankName, payoutBankAccountNumber, payoutBankAccountName } =
      req.body;

    const updated = await prisma.platformPayoutSettings.upsert({
      where: { id: "singleton" },
      create: {
        id: "singleton",
        payoutMethod: payoutMethod ?? null,
        payoutMomoNumber: payoutMomoNumber ?? null,
        payoutBankName: payoutBankName ?? null,
        payoutBankAccountNumber: payoutBankAccountNumber ?? null,
        payoutBankAccountName: payoutBankAccountName ?? null,
      },
      update: {
        payoutMethod: payoutMethod ?? null,
        payoutMomoNumber: payoutMomoNumber ?? null,
        payoutBankName: payoutBankName ?? null,
        payoutBankAccountNumber: payoutBankAccountNumber ?? null,
        payoutBankAccountName: payoutBankAccountName ?? null,
      },
    });

    await recordAudit({
      actorId: req.user.id,
      action: "payout.platform_settings_changed",
      entityType: "platform_payout_settings",
      entityId: "singleton",
      metadata: { ip: req.ip, payoutMethod: updated.payoutMethod },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getMyPayoutSettings,
  updateMyPayoutSettings,
  getPlatformPayoutSettings,
  updatePlatformPayoutSettings,
};
