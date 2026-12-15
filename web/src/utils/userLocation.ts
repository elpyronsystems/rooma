// Where the person is, so Rooma can show places close to them. The position
// is kept only for this browser session and is sent only as the numbers in a
// search request, never saved on the server.
import { useSyncExternalStore } from "react";

export interface Coords {
  lat: number;
  lng: number;
}

export type LocationStatus = "unknown" | "granted" | "declined" | "unavailable";

const COORDS_KEY = "rooma.location.coords";
const MAX_AGE_MS = 30 * 60 * 1000;

interface State {
  coords: Coords | null;
  status: LocationStatus;
}

function readStored(): Coords | null {
  try {
    const raw = sessionStorage.getItem(COORDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Coords & { at: number };
    if (Date.now() - parsed.at > MAX_AGE_MS) return null;
    return { lat: parsed.lat, lng: parsed.lng };
  } catch {
    return null;
  }
}

let state: State = (() => {
  const coords = readStored();
  return { coords, status: coords ? "granted" : "unknown" };
})();
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export function useUserLocation(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state
  );
}

/** Asks the browser for the position. The browser shows its own allow/block prompt. */
export function requestLocation(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      set({ coords: null, status: "unavailable" });
      return reject(new Error("unavailable"));
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        try {
          sessionStorage.setItem(COORDS_KEY, JSON.stringify({ ...coords, at: Date.now() }));
        } catch {
          /* storage blocked: keep it in memory only */
        }
        set({ coords, status: "granted" });
        resolve(coords);
      },
      (err) => {
        set({ coords: null, status: err.code === err.PERMISSION_DENIED ? "declined" : "unavailable" });
        reject(err);
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 5 * 60 * 1000 }
    );
  });
}

/** "granted", "denied" or "prompt" without showing a prompt. null when the browser can't say. */
export async function browserLocationPermission(): Promise<PermissionState | null> {
  try {
    if (!navigator.permissions?.query) return null;
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return null;
  }
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away`;
  return `${km.toFixed(1)} km away`;
}
