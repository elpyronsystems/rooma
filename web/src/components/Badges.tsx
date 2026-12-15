import type { BadgeKey } from "../api/types";
import "./Badges.css";

const BADGES: Record<BadgeKey, { label: string; hint: string; icon: string }> = {
  verified_provider: { label: "Verified provider", hint: "The Rooma team has approved this provider.", icon: "M5 13l4 4L19 7" },
  documents_verified: { label: "Documents verified", hint: "Ownership or business papers were checked by the Rooma team.", icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
  institution: { label: "Institution", hint: "A verified school, university or institution.", icon: "M3 10l9-6 9 6M5 10v9M9 10v9M15 10v9M19 10v9M3 21h18" },
  top_rated: { label: "Top rated", hint: "Guests with confirmed stays rate this place 4.5 or higher.", icon: "M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7L5.8 21l1.6-7L2 9.2l7.1-.6L12 2Z" },
};

interface BadgesProps {
  badges?: BadgeKey[];
  /** Compact chips for cards; full chips for the detail page. */
  size?: "sm" | "md";
}

export function Badges({ badges, size = "sm" }: BadgesProps) {
  if (!badges || badges.length === 0) return null;
  return (
    <ul className={`trust-badges trust-badges--${size}`} aria-label="Trust badges">
      {badges.map((key) => {
        const b = BADGES[key];
        if (!b) return null;
        return (
          <li key={key} className={`trust-badge trust-badge--${key}`} title={b.hint}>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={b.icon} />
            </svg>
            {b.label}
          </li>
        );
      })}
    </ul>
  );
}
