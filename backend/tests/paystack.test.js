const adapter = require("../src/payments/adapters/paystackAdapter");
const { getAdapter } = require("../src/payments/adapters");

describe("paystack adapter", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; global.fetch = undefined; });

  it("is registered", () => { expect(getAdapter("paystack")).toBe(adapter); });

  it("throws PROVIDER_NOT_CONFIGURED without a key", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    await expect(adapter.initiatePayment({ amount: 10, email: "a@b.c", reference: "r" })).rejects.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED" });
  });

  it("initializes in pesewas and returns the checkout url", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: true, data: { authorization_url: "https://checkout.paystack.com/abc", reference: "r1" } }) });
    const r = await adapter.initiatePayment({ amount: 120.5, currency: "GHS", reference: "r1", email: "a@b.c", callbackUrl: "https://x/payments" });
    expect(r.authorizationUrl).toBe("https://checkout.paystack.com/abc");
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).amount).toBe(12050);
  });

  it("only counts success when amount and currency match", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
    const ok = { status: "success", amount: 10000, currency: "GHS", paid_at: "2026-12-13T00:00:00Z" };
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: true, data: ok }) });
    expect((await adapter.verifyPayment("r", { amount: 100, currency: "GHS" })).success).toBe(true);
    expect((await adapter.verifyPayment("r", { amount: 150, currency: "GHS" })).failed).toBe(true);
  });

  it("treats abandoned as pending", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: true, data: { status: "abandoned" } }) });
    expect(await adapter.verifyPayment("r")).toMatchObject({ success: false, failed: false, pending: true });
  });
});
