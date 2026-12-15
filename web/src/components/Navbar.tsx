import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { isBeta } from "../i18n";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { NotificationBell } from "./NotificationBell";
import roomaLogo from "../assets/rooma-logo.png";
import "./Navbar.css";

const NAV_LINKS = [
  { label: "nav.home", to: "/" },
  { label: "nav.explore", to: "/explore" },
  { label: "nav.nearMe", to: "/near-me" },
  { label: "nav.tourism", to: "/tourism" },
  { label: "nav.properties", to: "/properties" },
  { label: "nav.hotels", to: "/hotels" },
  { label: "nav.hostels", to: "/hostels" },
  { label: "nav.institutions", to: "/institutions" },
  { label: "nav.csuite", to: "/c-suite" },
  { label: "nav.about", to: "/about" },
];

const OWNER_ROLES = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"];

export function Navbar() {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate("/");
  }

  function goTo(path: string) {
    setMenuOpen(false);
    setMobileNavOpen(false);
    navigate(path);
  }

  return (
    <>
    <header className="navbar">
      <button
        className="navbar__hamburger"
        type="button"
        aria-label={mobileNavOpen ? "Close menu" : "Open menu"}
        onClick={() => setMobileNavOpen((open) => !open)}
      >
        {mobileNavOpen ? (
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>
        )}
      </button>

      <Link to="/" className="navbar__brand" onClick={() => setMobileNavOpen(false)}>
        <img src={roomaLogo} alt="Rooma" className="navbar__logo-img" />
      </Link>

      <nav className="navbar__links">
        {NAV_LINKS.map((link) => (
          <Link key={link.to} to={link.to} className="navbar__link">
            {t(link.label)}
          </Link>
        ))}
      </nav>

      <div className="navbar__actions">
        <Link to="/support" className="navbar__icon-btn" aria-label={t("nav.support")}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
            <rect x="2" y="13" width="4" height="6" rx="2" />
            <rect x="18" y="13" width="4" height="6" rx="2" />
            <path d="M18 19v1a3 3 0 0 1-3 3h-2" />
          </svg>
        </Link>
        <LanguageSwitcher />

        {user ? (
          <>
            {user.role !== "admin" && <NotificationBell />}
            {user.role !== "admin" && (
            <Link to="/saved" className="navbar__icon-btn" aria-label="Saved listings">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 21s-7.5-4.6-10-9.1C.6 8.4 2.4 5 6 5c2 0 3.6 1.1 4.5 2.4C11.4 6.1 13 5 15 5c3.6 0 5.4 3.4 4 6.9C19.5 16.4 12 21 12 21Z" />
              </svg>
            </Link>
            )}

            <div className="navbar__user-wrap">
              <button
                className="navbar__user"
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <div className="navbar__avatar">{user.fullName.charAt(0).toUpperCase()}</div>
                <span>Hello, {user.fullName.split(" ")[0]}</span>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {menuOpen && (
                <div className="navbar__dropdown">
                  {user.role === "admin" ? (
                    <button type="button" onClick={() => goTo("/admin")}>
                      {t("nav.adminPanel")}
                    </button>
                  ) : (
                  <>
                  <button type="button" onClick={() => goTo("/bookings")}>
                    {t("nav.myBookings")}
                  </button>
                  <button type="button" onClick={() => goTo("/messages")}>
                    {t("nav.messages")}
                  </button>
                  <button type="button" onClick={() => goTo("/saved-searches")}>
                    {t("nav.savedSearches")}
                  </button>
                  {!OWNER_ROLES.includes(user.role) && (
                    <button type="button" onClick={() => goTo("/student-verification")}>
                      {t("nav.studentVerification")}
                    </button>
                  )}
                  <button type="button" onClick={() => goTo("/viewings")}>
                    {t("nav.viewings")}
                  </button>

                  {OWNER_ROLES.includes(user.role) ? (
                    <>
                      <button type="button" onClick={() => goTo("/saved")}>
                        {t("nav.savedListings")}
                      </button>
                      <button type="button" onClick={() => goTo("/owner/bookings")}>
                        {t("nav.bookingRequests")}
                      </button>
                      <button type="button" onClick={() => goTo("/owner/payments")}>
                        {t("nav.confirmedPayments")}
                      </button>
                      <button type="button" onClick={() => goTo("/listings/mine")}>
                        {t("nav.myListings")}
                      </button>
                      <button type="button" onClick={() => goTo("/listings/new")}>
                        {t("nav.createListing")}
                      </button>
                      <button type="button" onClick={() => goTo("/owner/dashboard")}>
                        {t("nav.dashboard")}
                      </button>
                      {user.role === "institution" && (
                        <button type="button" onClick={() => goTo("/owner/bulk-upload")}>
                          {t("nav.bulkUpload")}
                        </button>
                      )}
                      <button type="button" onClick={() => goTo("/owner/contact")}>
                        {t("nav.contactUs")}
                      </button>
                      <button type="button" onClick={() => goTo("/owner/payout-settings")}>
                        {t("nav.payoutSettings")}
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => goTo("/payments")}>
                      {t("nav.payments")}
                    </button>
                  )}
                  </>
                  )}

                  <button type="button" onClick={() => goTo("/account/security")}>
                    {t("nav.accountSecurity")}
                  </button>

                  <button type="button" className="navbar__dropdown-logout" onClick={handleLogout}>
                    {t("nav.logout")}
                  </button>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      {!user && (
        <div className="navbar__auth-buttons">
          <Link to="/login" className="btn-outline btn-outline--nav">
            {t("nav.login")}
          </Link>
          <Link to="/signup" className="btn-primary--nav">
            {t("nav.signup")}
          </Link>
        </div>
      )}

      {mobileNavOpen && (
        <nav className="navbar__mobile-panel">
          {NAV_LINKS.map((link) => (
            <Link key={link.to} to={link.to} onClick={() => setMobileNavOpen(false)}>
              {t(link.label)}
            </Link>
          ))}
        </nav>
      )}
    </header>
    {isBeta(i18n.language) && <div className="beta-note" role="note">{t("common.beta")}</div>}
    </>
  );
}
