// Keyless routing: public OpenStreetMap-based routers need no account or API key.
// Everything that turns a raw route into plain-language guidance runs here in
// the browser, so no extra service sees where people are going.

export type TravelMode = "driving" | "walking" | "cycling";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteStep {
  text: string;
  distanceM: number;
}

export interface RouteResult {
  mode: TravelMode;
  distanceM: number;
  durationS: number;
  path: [number, number][]; // [lat, lng]
  steps: RouteStep[];
}

const ENDPOINTS: Record<TravelMode, string> = {
  driving: "https://router.project-osrm.org/route/v1/driving",
  walking: "https://routing.openstreetmap.de/routed-foot/route/v1/driving",
  cycling: "https://routing.openstreetmap.de/routed-bike/route/v1/driving",
};

interface OsrmManeuver {
  type: string;
  modifier?: string;
  exit?: number;
}
interface OsrmStep {
  name: string;
  distance: number;
  maneuver: OsrmManeuver;
}

export function formatDistance(m: number): string {
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatDuration(s: number): string {
  const minutes = Math.max(1, Math.round(s / 60));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

function straight(modifier?: string): string {
  switch (modifier) {
    case "left": return "Turn left";
    case "right": return "Turn right";
    case "slight left": return "Bear left";
    case "slight right": return "Bear right";
    case "sharp left": return "Turn sharply left";
    case "sharp right": return "Turn sharply right";
    case "uturn": return "Make a U-turn";
    default: return "Continue straight";
  }
}

/** One OSRM step -> one plain sentence ("Turn left onto Oxford Street"). */
export function describeStep(step: OsrmStep, isLast: boolean): string {
  const road = step.name ? ` onto ${step.name}` : "";
  const m = step.maneuver;
  if (m.type === "depart") return `Start${step.name ? ` on ${step.name}` : ""}`;
  if (m.type === "arrive" || isLast) return "You have arrived";
  if (m.type === "roundabout" || m.type === "rotary") {
    return `At the roundabout, take exit ${m.exit ?? 1}${road}`;
  }
  if (m.type === "continue" || m.type === "new name") return `Continue${step.name ? ` on ${step.name}` : " straight"}`;
  if (m.type === "merge") return `Merge${road}`;
  if (m.type === "fork") return `${straight(m.modifier).replace("Turn", "Keep")}${road ? ` at the fork${road}` : " at the fork"}`;
  if (m.type === "end of road") return `${straight(m.modifier)}${road} at the end of the road`;
  return `${straight(m.modifier)}${road}`;
}

/** Which way of travelling to suggest, based on how far it is. */
export function suggestMode(distanceKm: number): { mode: TravelMode; reason: string } {
  if (distanceKm <= 1.5) return { mode: "walking", reason: "It's close enough to walk comfortably." };
  if (distanceKm <= 4) return { mode: "cycling", reason: "A short ride, or a quick taxi, will get you there." };
  return { mode: "driving", reason: "It's a longer trip: a taxi or ride-hailing car is the easiest way." };
}

function straightLineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export { straightLineKm };

export async function fetchRoute(from: LatLng, to: LatLng, mode: TravelMode, signal?: AbortSignal): Promise<RouteResult> {
  const url =
    `${ENDPOINTS[mode]}/${from.lng},${from.lat};${to.lng},${to.lat}` +
    `?overview=full&geometries=geojson&steps=true&alternatives=false`;
  const res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error("The route service didn't answer. Please try again.");
  const data = await res.json();
  const route = data?.routes?.[0];
  if (data?.code !== "Ok" || !route) throw new Error("No route was found between these two places.");

  const raw: OsrmStep[] = route.legs.flatMap((leg: { steps: OsrmStep[] }) => leg.steps);
  const steps: RouteStep[] = raw.map((s, i) => ({
    text: describeStep(s, i === raw.length - 1),
    distanceM: s.distance,
  }));
  const path = (route.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as [number, number]);
  return { mode, distanceM: route.distance, durationS: route.duration, path, steps };
}
