import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LANGUAGES, setLanguage } from "../i18n";
import "./LanguageSwitcher.css";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div className="langsw" ref={box}>
      <button className="navbar__lang" type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={t("nav.language")} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
        </svg>
        {current.code.toUpperCase()}
      </button>
      {open && (
        <ul className="langsw__menu" role="listbox" aria-label={t("nav.language")}>
          {LANGUAGES.map((l) => (
            <li key={l.code} role="option" aria-selected={l.code === current.code}>
              <button type="button" className={l.code === current.code ? "langsw__item langsw__item--on" : "langsw__item"} lang={l.code} onClick={() => { setLanguage(l.code); setOpen(false); }}>
                <span>{l.native}</span>
                {l.beta && <small>beta</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
