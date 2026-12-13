const { sendEmail, sendOtpEmail } = require("../src/utils/email");

describe("email (Resend)", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; global.fetch = undefined; jest.restoreAllMocks(); });

  it("skips when not configured", async () => {
    delete process.env.RESEND_API_KEY; delete process.env.MAIL_FROM;
    jest.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sendEmail({ to: "a@b.com", subject: "s", html: "h" })).toEqual({ sent: false, reason: "not_configured" });
  });

  it("posts to Resend and escapes the name", async () => {
    process.env.RESEND_API_KEY = "re_test"; process.env.MAIL_FROM = "Rooma <noreply@mail.elpi.dev>";
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "abc" }) });
    const r = await sendOtpEmail("a@b.com", "<b>x</b>", "123456");
    expect(r).toEqual({ sent: true, id: "abc" });
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(opts.headers.Authorization).toBe("Bearer re_test");
    expect(JSON.parse(opts.body).html).toContain("&lt;b&gt;");
  });

  it("returns failure without throwing", async () => {
    process.env.RESEND_API_KEY = "re_test"; process.env.MAIL_FROM = "x@y.z";
    jest.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ message: "domain not verified" }) });
    expect(await sendEmail({ to: "a@b.com", subject: "s", html: "h" })).toEqual({ sent: false, reason: "domain not verified" });
  });
});
