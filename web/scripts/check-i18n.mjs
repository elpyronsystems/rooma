// Fails if any language is missing a key, has a stray key, or contains an em dash.
import { readdirSync, readFileSync } from "node:fs";
const dir = new URL("../src/i18n/locales/", import.meta.url);
const base = JSON.parse(readFileSync(new URL("en.json", dir), "utf8"));
let bad = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
  const raw = readFileSync(new URL(f, dir), "utf8");
  const j = JSON.parse(raw);
  const missing = Object.keys(base).filter((k) => !(k in j) || !String(j[k]).trim());
  const extra = Object.keys(j).filter((k) => !(k in base));
  if (raw.includes("—")) { console.error(`${f}: contains an em dash`); bad++; }
  if (missing.length || extra.length) { console.error(`${f}: missing ${missing.join(", ") || "none"}; extra ${extra.join(", ") || "none"}`); bad++; }
}
if (bad) process.exit(1);
console.log(`i18n ok: ${readdirSync(dir).filter((n) => n.endsWith(".json")).length} languages, ${Object.keys(base).length} keys each`);
