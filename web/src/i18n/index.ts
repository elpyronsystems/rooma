import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import ar from "./locales/ar.json";
import zh from "./locales/zh.json";
import ha from "./locales/ha.json";
import tw from "./locales/tw.json";
import gaa from "./locales/gaa.json";
import dag from "./locales/dag.json";

export interface Language { code: string; name: string; native: string; rtl?: boolean; /** Still needs a native speaker's review. */ beta?: boolean; hidden?: boolean }

// Ga and Dagbani files are written but stay hidden until a native speaker has
// corrected them. Set VITE_SHOW_UNREVIEWED_LANGUAGES=true at build time to show them.
const showUnreviewed = import.meta.env.VITE_SHOW_UNREVIEWED_LANGUAGES === "true";

const ALL: Language[] = [
  { code: "en", name: "English", native: "English" },
  { code: "tw", name: "Twi", native: "Twi", beta: true },
  { code: "gaa", name: "Ga", native: "Ga", beta: true, hidden: !showUnreviewed },
  { code: "dag", name: "Dagbani", native: "Dagbani", beta: true, hidden: !showUnreviewed },
  { code: "ha", name: "Hausa", native: "Hausa" },
  { code: "fr", name: "French", native: "Français" },
  { code: "ar", name: "Arabic", native: "العربية", rtl: true },
  { code: "zh", name: "Chinese", native: "中文" },
];
export const LANGUAGES = ALL.filter((l) => !l.hidden);
const STORE = "rooma.lang";

function initial(): string {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch { /* storage can be blocked */ }
  const nav = (typeof navigator !== "undefined" ? navigator.language : "en").toLowerCase().slice(0, 2);
  return LANGUAGES.some((l) => l.code === nav) ? nav : "en";
}

export function applyDocumentLanguage(code: string) {
  const lang = ALL.find((l) => l.code === code);
  document.documentElement.lang = code;
  document.documentElement.dir = lang?.rtl ? "rtl" : "ltr";
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en }, fr: { translation: fr }, ar: { translation: ar }, zh: { translation: zh },
    ha: { translation: ha }, tw: { translation: tw }, gaa: { translation: gaa }, dag: { translation: dag },
  },
  lng: initial(),
  fallbackLng: "en",
  interpolation: { escapeValue: false }, // React already escapes
  returnNull: false,
});
if (typeof document !== "undefined") applyDocumentLanguage(i18n.language);

export function setLanguage(code: string) {
  i18n.changeLanguage(code);
  applyDocumentLanguage(code);
  try { localStorage.setItem(STORE, code); } catch { /* ignore */ }
}

export function isBeta(code: string): boolean {
  return Boolean(ALL.find((l) => l.code === code)?.beta);
}

export default i18n;
