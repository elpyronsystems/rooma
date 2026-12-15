// Builds an iCalendar (.ics) feed so owners can show their Rooma bookings
// and blocked dates in Google Calendar, Airbnb, Booking.com and similar.
function pad(n) { return String(n).padStart(2, "0"); }
function day(d) {
  const x = new Date(d);
  return `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1)}${pad(x.getUTCDate())}`;
}
function stamp(d) {
  const x = new Date(d);
  return `${day(x)}T${pad(x.getUTCHours())}${pad(x.getUTCMinutes())}${pad(x.getUTCSeconds())}Z`;
}
function esc(text) {
  return String(text ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
// Lines longer than 75 octets are folded, per RFC 5545.
function fold(line) {
  const out = [];
  let rest = line;
  while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = " " + rest.slice(74); }
  out.push(rest);
  return out.join("\r\n");
}
const addDay = (d) => new Date(new Date(d).getTime() + 24 * 60 * 60 * 1000);

/**
 * events: [{ uid, start, end, summary }]  where `end` is the last occupied night
 * (the feed uses an exclusive end date, as calendars expect).
 * No guest names or contact details ever go in the feed.
 */
function buildIcs(calendarName, events, now = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Rooma//Availability//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(calendarName)}`];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@rooma.elpi.dev`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${day(e.start)}`,
      `DTEND;VALUE=DATE:${day(e.endExclusive ? e.end : addDay(e.end))}`,
      `SUMMARY:${esc(e.summary)}`,
      "TRANSP:OPAQUE",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

module.exports = { buildIcs };
