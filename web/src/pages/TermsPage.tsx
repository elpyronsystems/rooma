import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import "./PrivacyPolicyPage.css";

const SECTIONS = [
  { id: "using-rooma", title: "1. Using Rooma" },
  { id: "providers", title: "2. Providers and Listings" },
  { id: "bookings", title: "3. Bookings and Payments" },
  { id: "cancellations", title: "4. Cancellations and Refunds" },
  { id: "reviews", title: "5. Reviews and Reports" },
  { id: "conduct", title: "6. What You Must Not Do" },
  { id: "liability", title: "7. Our Responsibility" },
  { id: "law", title: "8. Governing Law and Changes" },
  { id: "contact", title: "9. Contact Us" },
];

export function TermsPage() {
  return (
    <div className="privacy-page">
      <Navbar />

      <section className="privacy-hero">
        <h1>Terms of Service</h1>
        <p>The rules for using Rooma, in plain language.</p>
        <div className="privacy-hero__dates">
          <span>Last Updated: December 15, 2026</span>
        </div>
      </section>

      <div className="privacy-body">
        <aside className="privacy-toc">
          <p className="privacy-toc__title">On this page</p>
          <nav>
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`}>{s.title}</a>
            ))}
          </nav>
        </aside>

        <div className="privacy-content">
          <section id="using-rooma" className="privacy-section">
            <h2>1. Using Rooma</h2>
            <p>
              Rooma is an online marketplace where providers (landlords, agents, hotel managers, institutions and real estate companies) list hostels, hotels, rentals and properties for sale, and seekers search, save, book and contact them. By creating an account or using Rooma you agree to these Terms and to our Privacy Policy.
            </p>
            <p>
              You must give accurate details, keep your password and second sign-in step private, and be old enough to make a binding agreement in Ghana. You are responsible for what happens under your account.
            </p>
          </section>

          <section id="providers" className="privacy-section">
            <h2>2. Providers and Listings</h2>
            <p>
              Provider accounts are reviewed by our team before their listings go public. Providers must only list places they own or are authorised to offer, and must keep prices, photos, availability and contact details accurate and up to date.
            </p>
            <p>
              Rooma may show badges such as Verified provider or Documents verified. These mean our team checked the information provided. They are not a guarantee about the property itself, so please still inspect a place before paying large sums.
            </p>
            <p>
              We may remove or hide a listing, or suspend an account, that breaks these Terms, is reported and found misleading, or puts others at risk.
            </p>
          </section>

          <section id="bookings" className="privacy-section">
            <h2>3. Bookings and Payments</h2>
            <p>
              A booking request is not confirmed until the provider confirms it. Payments are processed by our payment partners (such as Paystack and mobile money services). Rooma does not store your card or mobile money PIN.
            </p>
            <p>
              Rooma may charge the provider a commission on completed bookings. Prices shown include any fees we tell you about before you pay.
            </p>
          </section>

          <section id="cancellations" className="privacy-section">
            <h2>4. Cancellations and Refunds</h2>
            <p>
              Cancellation and refund rules are set out on each listing or agreed with the provider at booking time. Where a payment was taken and the provider cannot honour a confirmed booking, contact Rooma support and we will help you get a refund through the original payment method.
            </p>
          </section>

          <section id="reviews" className="privacy-section">
            <h2>5. Reviews and Reports</h2>
            <p>
              Only guests with a confirmed booking can review a place. Reviews must be honest, based on your own stay, and free of abuse, hate or personal data. We may remove reviews that break these rules.
            </p>
            <p>
              If you see a listing that looks fake, wrong or unsafe, use Report this listing on its page. Our team reviews every report.
            </p>
          </section>

          <section id="conduct" className="privacy-section">
            <h2>6. What You Must Not Do</h2>
            <p>
              Do not post false or misleading listings, ask guests to pay outside Rooma to avoid checks, harass others, scrape or copy the platform, try to break its security, or use Rooma for anything illegal.
            </p>
          </section>

          <section id="liability" className="privacy-section">
            <h2>7. Our Responsibility</h2>
            <p>
              Rooma connects seekers and providers; the stay or sale itself is between you and the provider. We work hard to keep the platform accurate and available, but we cannot promise it will always be error-free or uninterrupted, and we are not liable for losses caused by a provider or other user, to the extent the law of Ghana allows.
            </p>
          </section>

          <section id="law" className="privacy-section">
            <h2>8. Governing Law and Changes</h2>
            <p>
              These Terms are governed by the laws of the Republic of Ghana. We may update them from time to time; when we do, we will change the date below, and for major changes we will tell you in the app or by email. Continuing to use Rooma after a change means you accept it.
            </p>
          </section>

          <section id="contact" className="privacy-section">
            <h2>9. Contact Us</h2>
            <p>Questions about these Terms? Email <a href="mailto:support@rooma.elpi.dev">support@rooma.elpi.dev</a>. Rooma is a product of eLPi.dev, Elpyron Ltd.</p>
          </section>

        </div>
      </div>
      <Footer />
    </div>
  );
}
