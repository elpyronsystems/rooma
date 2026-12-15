import { useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { createListing } from "../api/listings";
import { ApiError } from "../api/apiError";
import "./Engage.css";

const MAX_ROWS = 50;
const SAMPLE = `title,price,address,roomType,capacity,distanceToCampusKm
Block A Single Room,1800,Near Gate 2 Kumasi,single,1,0.5
Block A Double Room,1200,Near Gate 2 Kumasi,double,2,0.5`;

/** Splits one CSV line, honouring double quotes. */
function splitLine(line: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === "," && !q) { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

interface Row { line: number; title: string; price: number; address?: string; roomType?: string; capacity?: number; distanceToCampusKm?: number; error?: string }

export function parseCsv(text: string): Row[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const head = splitLine(lines[0]).map((h) => h.toLowerCase());
  const col = (n: string) => head.indexOf(n.toLowerCase());
  const ix = { title: col("title"), price: col("price"), address: col("address"), roomType: col("roomType"), capacity: col("capacity"), dist: col("distanceToCampusKm") };
  return lines.slice(1).map((ln, i) => {
    const c = splitLine(ln);
    const get = (k: number) => (k >= 0 ? c[k] ?? "" : "");
    const price = Number(get(ix.price));
    const cap = get(ix.capacity) ? Number(get(ix.capacity)) : undefined;
    const dist = get(ix.dist) ? Number(get(ix.dist)) : undefined;
    const title = get(ix.title);
    let error: string | undefined;
    if (title.length < 3) error = "Title is too short";
    else if (!(price > 0)) error = "Price must be a positive number";
    else if (cap !== undefined && !(cap > 0)) error = "Capacity must be a number";
    return { line: i + 2, title, price, address: get(ix.address) || undefined, roomType: get(ix.roomType) || undefined, capacity: cap, distanceToCampusKm: dist, error };
  });
}

export function BulkUploadPage() {
  const [text, setText] = useState("");
  const [results, setResults] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const rows = parseCsv(text);
  const tooMany = rows.length > MAX_ROWS;
  const valid = rows.filter((r) => !r.error);

  async function run() {
    setBusy(true); setResults({});
    for (const r of valid.slice(0, MAX_ROWS)) {
      try {
        await createListing({
          type: "hostel", title: r.title, price: r.price, currency: "GHS", address: r.address,
          hostelDetails: { roomType: r.roomType, capacity: r.capacity, distanceToCampusKm: r.distanceToCampusKm },
        });
        setResults((p) => ({ ...p, [r.line]: "Created" }));
      } catch (e) {
        setResults((p) => ({ ...p, [r.line]: e instanceof ApiError ? e.message : "Failed" }));
      }
    }
    setBusy(false);
  }

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Add many hostel rooms at once</h1>
        <p className="eng-sub">Paste rows from a spreadsheet saved as CSV. Up to {MAX_ROWS} rows at a time. Each row becomes one hostel listing. Add photos and map pins afterwards from My Listings.</p>
        <div className="eng-card eng-form">
          <label htmlFor="bulk-csv">CSV rows</label>
          <textarea id="bulk-csv" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE} spellCheck={false} />
          <div><button type="button" className="eng-btn eng-btn--ghost" onClick={() => setText(SAMPLE)}>Use example</button></div>
        </div>
        {tooMany && <p className="eng-err">Too many rows. Split this into batches of {MAX_ROWS}.</p>}
        {rows.length > 0 && (
          <div className="eng-card eng-scroll">
            <table className="eng-table">
              <thead><tr><th>Row</th><th>Title</th><th>Price</th><th>Check</th><th>Result</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line}><td>{r.line}</td><td>{r.title}</td><td>{r.price || "-"}</td><td>{r.error ?? "OK"}</td><td>{results[r.line] ?? ""}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <button type="button" className="eng-btn" disabled={busy || tooMany || valid.length === 0} onClick={run}>
          {busy ? "Creating…" : `Create ${valid.length} listing${valid.length === 1 ? "" : "s"}`}
        </button>
        <p className="eng-muted"><Link to="/listings/mine">Go to My Listings</Link></p>
      </div>
    </div>
  );
}
