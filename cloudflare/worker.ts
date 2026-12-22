interface Env {
  ALLOWED_ORIGINS?: string;
  ENABLE_SQUAWK?: string;
}
interface Flight {
  icao24: string; callsign: string | null; origin_country: string;
  longitude: number; latitude: number; last_contact: number | null;
  altitude: number | null; on_ground: boolean; velocity: number | null;
  heading: number | null; squawk: string | null; emergency: boolean;
}
interface FlightStateResponse { states?: unknown[][] | null }
const OPENSKY_URL = "https://opensky-network.org/api/states/all";
const EMERGENCY_SQUAWKS = new Set(["7700", "7600", "7500"]);
const CACHE_TTL_MS = 8_000;
const EMERGENCY_MAX_AGE_SECONDS = 60;
let cached: { flights: Flight[]; timestamp: number } | null = null;
let pending: Promise<Flight[]> | null = null;

function json(data: unknown, status = 200, origin = "*"): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type",
      "vary": "Origin",
    },
  });
}
function corsOrigin(request: Request, env: Env): string {
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS || "*").split(",").map(x => x.trim());
  if (!origin || allowed.includes("*")) return "*";
  return allowed.includes(origin) ? origin : "null";
}
function freshEmergency(flight: Flight, now = Date.now() / 1000): boolean {
  if (!flight.emergency || flight.last_contact == null) return false;
  const age = now - flight.last_contact;
  return age >= -30 && age <= EMERGENCY_MAX_AGE_SECONDS;
}
async function getFlights(): Promise<Flight[]> {
  const now = Date.now();
  if (cached && now - cached.timestamp < CACHE_TTL_MS) return cached.flights;
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch(OPENSKY_URL, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`OpenSky returned HTTP ${response.status}`);
    const body = await response.json() as FlightStateResponse;
    const states = Array.isArray(body.states) ? body.states : [];
    const flights: Flight[] = [];
    for (const state of states) {
      if (!Array.isArray(state)) continue;
      const longitude = typeof state[5] === "number" ? state[5] : null;
      const latitude = typeof state[6] === "number" ? state[6] : null;
      if (longitude == null || latitude == null) continue;
      const squawk = typeof state[14] === "string" ? state[14] : null;
      flights.push({
        icao24: String(state[0] ?? ""),
        callsign: typeof state[1] === "string" ? state[1].trim() || null : null,
        origin_country: String(state[2] ?? "Unknown"),
        longitude, latitude,
        last_contact: typeof state[4] === "number" ? state[4] : null,
        altitude: typeof state[7] === "number" ? state[7] : null,
        on_ground: Boolean(state[8]),
        velocity: typeof state[9] === "number" ? state[9] : null,
        heading: typeof state[10] === "number" ? state[10] : null,
        squawk,
        emergency: squawk !== null && EMERGENCY_SQUAWKS.has(squawk),
      });
    }
    cached = { flights, timestamp: Date.now() };
    return flights;
  })();
  try { return await pending; }
  finally { pending = null; }
}
function makeStats(flights: Flight[], cachedResponse: boolean, squawkEnabled: boolean) {
  const countryCounts: Record<string, number> = {};
  for (const flight of flights) countryCounts[flight.origin_country] = (countryCounts[flight.origin_country] || 0) + 1;
  const topCountries = Object.entries(countryCounts).sort((a,b) => b[1]-a[1]).slice(0,15).map(([country,count]) => ({country,count}));
  const buckets = [
    { label: "Ground", min: null as number | null, max: 0, color: "#78909c" },
    { label: "Low (<1.5k m)", min: 0, max: 1500, color: "#66bb6a" },
    { label: "Mid (1.5–6k m)", min: 1500, max: 6000, color: "#ffd740" },
    { label: "High (6–10k m)", min: 6000, max: 10000, color: "#ff9800" },
    { label: "Cruise (>10k m)", min: 10000, max: null as number | null, color: "#00e5ff" },
  ];
  const altitude_buckets = buckets.map(bucket => ({ label: bucket.label, color: bucket.color, count: flights.filter(f => {
    if (bucket.min === null) return f.on_ground;
    if (f.on_ground || f.altitude == null) return false;
    return f.altitude >= bucket.min && (bucket.max == null || f.altitude < bucket.max);
  }).length }));
  const emergencies = squawkEnabled ? flights.filter(f => freshEmergency(f)).map(f => ({
    icao24:f.icao24, callsign:f.callsign, squawk:f.squawk, origin_country:f.origin_country,
    latitude:f.latitude, longitude:f.longitude, last_contact:f.last_contact, on_ground:f.on_ground,
    altitude:f.altitude, velocity:f.velocity, emergency:f.emergency,
  })) : [];
  return { total:flights.length, airborne:flights.filter(f=>!f.on_ground).length,
    on_ground:flights.filter(f=>f.on_ground).length, emergency_count:emergencies.length,
    top_countries:topCountries, altitude_buckets, emergencies, cached:cachedResponse };
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = corsOrigin(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": origin, "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type", "access-control-max-age": "86400", vary: "Origin",
    }});
    if (origin === "null") return json({ error: "Origin not allowed" }, 403, origin);
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, origin);
    if (url.pathname === "/api/healthz") return json({ status: "ok" }, 200, origin);
    if (url.pathname !== "/api/flights" && url.pathname !== "/api/flights/stats") return json({ error: "Not found" }, 404, origin);
    const squawkEnabled = env.ENABLE_SQUAWK !== "false";
    try {
      const flights = await getFlights();
      const activeFlights = squawkEnabled ? flights : flights.map(f => ({ ...f, emergency: false }));
      const isCached = cached !== null && Date.now() - cached.timestamp < CACHE_TTL_MS;
      if (url.pathname === "/api/flights") return json({ flights: activeFlights, count: activeFlights.length, cached: isCached }, 200, origin);
      return json(makeStats(activeFlights, isCached, squawkEnabled), 200, origin);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown upstream error";
      if (cached) {
        const fallbackFlights = squawkEnabled ? cached.flights : cached.flights.map(f => ({ ...f, emergency: false }));
        if (url.pathname === "/api/flights") return json({ flights: fallbackFlights, count: fallbackFlights.length, cached: true, stale: true }, 200, origin);
        return json({ ...makeStats(fallbackFlights, true, squawkEnabled), stale: true }, 200, origin);
      }
      return json({ error: message, flights: [] }, 502, origin);
    }
  },
};
