import React, { useMemo, useState, useRef, useCallback, useEffect } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { getGetFlightsQueryKey, useGetFlights } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Filter, PlaneTakeoff, Building2, X, ChevronDown } from "lucide-react";
import { AIRPORTS, type Airport } from "@/data/airports";
import type { Flight } from "@workspace/api-client-react";
import { jetPhotosUrl, jetPhotosSearchTerm } from "@/lib/jetphotos";
import { altitudeBucketLabels, formatAltitude, formatSpeed, useUnits } from "@/lib/units";
import { hasFreshEmergencySquawk } from "@/lib/emergency-alerts";
import SelectedAircraftPanel from "@/components/selected-aircraft-panel";

// Fix default icon issues with Leaflet
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";
const DefaultIcon = L.icon({ iconUrl: icon, shadowUrl: iconShadow });
L.Marker.prototype.options.icon = DefaultIcon;

// ── colour / icon helpers (pure, no react) ────────────────────────────────────
function altColor(alt: number | null | undefined, emergency: boolean): string {
  if (emergency) return "#ff1744";
  if (alt == null) return "#808080";
  if (alt >= 10000) return "#00e5ff";
  if (alt >= 6000) return "#ff9800";
  if (alt >= 1500) return "#ffeb3b";
  return "#4caf50";
}

function planeIcon(heading: number | null, color: string, emergency: boolean): L.DivIcon {
  const rot = heading ?? 0;
  const ring = emergency
    ? `<circle cx="12" cy="12" r="18" fill="${color}" opacity="0.25"/>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 36 36" width="24" height="24"
    style="transform:rotate(${rot}deg);transform-origin:center;overflow:visible">
    ${ring}
    <path fill="${color}" stroke="#000" stroke-width="0.8"
      d="M12 2.5l-2 7H3l7 4.5-2.5 7 4.5-3 4.5 3L14 14l7-4.5H14z"/>
  </svg>`;
  return L.divIcon({ html: svg, className: "plane-icon", iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -14] });
}

function airportIcon(size: Airport["size"]): L.DivIcon {
  const r = size === "large" ? 7 : 5;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="20" height="20">
    <circle cx="10" cy="10" r="${r}" fill="#c084fc" stroke="#581c87" stroke-width="1.5" opacity="0.9"/>
    <text x="10" y="14" text-anchor="middle" font-size="6" font-family="monospace" font-weight="bold" fill="#fff">✈</text>
  </svg>`;
  return L.divIcon({ html: svg, className: "airport-icon", iconSize: [20, 20], iconAnchor: [10, 10], popupAnchor: [0, -12] });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[character] ?? character);
}

function flightPopupHtml(f: Flight, unitSystem: "metric" | "aviation"): string {
  const alt = formatAltitude(f.altitude, unitSystem, f.on_ground);
  const spd = formatSpeed(f.velocity, unitSystem);
  const hdg = f.heading != null ? `${Math.round(f.heading)}°` : "N/A";
  const photoUrl = jetPhotosUrl(f);
  const photoSearchTerm = escapeHtml(jetPhotosSearchTerm(f));
  const callsign = escapeHtml(f.callsign || f.icao24);
  const icao24 = escapeHtml(f.icao24);
  const country = escapeHtml(f.origin_country);
  const freshSquawk = hasFreshEmergencySquawk(f);
  const emBadge = freshSquawk
    ? `<span style="background:#dc2626;color:#fff;font-size:9px;padding:1px 5px;border-radius:3px;font-weight:700;letter-spacing:.05em">SQUAWK SIGNAL</span>`
    : "";
  return `<div style="min-width:200px;font-family:monospace;font-size:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid #333">
      <strong style="font-size:14px;color:#00e5ff">${callsign}</strong>${emBadge}
    </div>
    <table style="width:100%;border-collapse:collapse">
      <tr><td style="color:#888;padding:1px 0">ICAO24</td><td style="text-align:right;text-transform:uppercase">${icao24}</td></tr>
      <tr><td style="color:#888;padding:1px 0">COUNTRY</td><td style="text-align:right;text-transform:uppercase;max-width:110px;overflow:hidden;text-overflow:ellipsis" title="${country}">${country}</td></tr>
      <tr><td style="color:#888;padding:1px 0">ALTITUDE</td><td style="text-align:right">${alt}</td></tr>
      <tr><td style="color:#888;padding:1px 0">SPEED</td><td style="text-align:right">${spd}</td></tr>
      <tr><td style="color:#888;padding:1px 0">HEADING</td><td style="text-align:right">${hdg}</td></tr>
      <tr><td style="color:#888;padding:1px 0">SQUAWK</td><td style="text-align:right;font-weight:700">${f.squawk || "N/A"}</td></tr>
    </table>
    ${freshSquawk ? `<p style="margin:7px 0 0;color:#fca5a5;font-size:10px">Reported transponder code only; not a confirmed incident.</p>` : ""}
    <a href="${photoUrl}" target="_blank" rel="noopener noreferrer"
      style="display:block;margin-top:10px;padding:7px 9px;border:1px solid #0ea5e9;border-radius:3px;color:#0ea5e9;text-align:center;text-decoration:none;font-weight:700;font-size:10px;letter-spacing:.04em">
      VIEW ${photoSearchTerm} PHOTOS ON JETPHOTOS ↗
    </a>
  </div>`;
}

// ── Imperative flight layer — bypasses React render on every refresh ───────────
interface FlightLayerProps {
  flights: Flight[];
  onSelectFlight: (flight: Flight) => void;
}
function FlightLayer({ flights, onSelectFlight }: FlightLayerProps) {
  const map = useMap();
  const { system } = useUnits();
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const selectionHandlersRef = useRef<Map<string, L.LeafletEventHandlerFn>>(new Map());
  const latestFlightsRef = useRef<Map<string, Flight>>(new Map());
  const onSelectFlightRef = useRef(onSelectFlight);
  onSelectFlightRef.current = onSelectFlight;
  const rendererRef = useRef<L.Renderer | null>(null);

  // Mount/unmount the layer group once
  useEffect(() => {
    // A canvas renderer keeps the full global snapshot interactive without
    // creating one SVG/DOM tree per aircraft.
    rendererRef.current = L.canvas({ padding: 0.5 });
    const layer = L.layerGroup().addTo(map);
    layerRef.current = layer;
    return () => {
      layer.remove();
      rendererRef.current = null;
      layerRef.current = null;
      markersRef.current.clear();
      selectionHandlersRef.current.clear();
      latestFlightsRef.current.clear();
    };
  }, [map]);

  // Update markers imperatively — no React re-renders for individual planes
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const markers = markersRef.current;
    const seenIds = new Set<string>();

    for (const f of flights) {
      if (f.latitude == null || f.longitude == null) continue;
      seenIds.add(f.icao24);
      latestFlightsRef.current.set(f.icao24, f);
      const freshSquawk = hasFreshEmergencySquawk(f);
      const color = altColor(f.altitude, freshSquawk);
      const existing = markers.get(f.icao24);

      if (existing) {
        // Update the lightweight canvas shape in place.
        existing.setLatLng([f.latitude, f.longitude]);
        existing.setRadius(freshSquawk ? 6 : 4);
        existing.setStyle({
          color,
          fillColor: color,
        });
        existing.setPopupContent(flightPopupHtml(f, system));
      } else {
        const m = L.circleMarker([f.latitude, f.longitude], {
          renderer: rendererRef.current ?? undefined,
          radius: freshSquawk ? 6 : 4,
          color,
          weight: freshSquawk ? 2 : 1,
          opacity: 0.95,
          fillColor: color,
          fillOpacity: 0.9,
        }).bindPopup(flightPopupHtml(f, system), { maxWidth: 280, minWidth: 210 });
        const flightId = f.icao24;
        const selectionHandler: L.LeafletEventHandlerFn = () => {
          const currentFlight = latestFlightsRef.current.get(flightId);
          if (currentFlight) onSelectFlightRef.current(currentFlight);
        };
        m.on("click", selectionHandler);
        layer.addLayer(m);
        markers.set(f.icao24, m);
        selectionHandlersRef.current.set(f.icao24, selectionHandler);
      }
    }

    // Remove markers for planes no longer in the filtered set
    for (const [id, m] of markers) {
      if (!seenIds.has(id)) {
        layer.removeLayer(m);
        markers.delete(id);
        selectionHandlersRef.current.delete(id);
        latestFlightsRef.current.delete(id);
      }
    }
  }, [flights, system]);

  return null;
}

function MapScale() {
  const map = useMap();
  const { system } = useUnits();

  useEffect(() => {
    let scaleBar: HTMLDivElement | null = null;
    let scaleLabel: HTMLSpanElement | null = null;
    const control = new L.Control({ position: "bottomleft" });
    control.onAdd = () => {
      const container = L.DomUtil.create("div", "leaflet-control flight-map-scale");
      container.dataset.testid = "map-distance-scale";
      scaleBar = L.DomUtil.create("div", "flight-map-scale-bar", container);
      scaleLabel = L.DomUtil.create("span", "flight-map-scale-label", container);
      L.DomEvent.disableClickPropagation(container);
      return container;
    };
    control.addTo(map);

    const update = () => {
      if (!scaleBar || !scaleLabel) return;
      const size = map.getSize();
      if (size.x < 140 || size.y < 80) return;
      const centerX = size.x / 2;
      const centerY = size.y / 2;
      const left = map.containerPointToLatLng([centerX - 60, centerY]);
      const right = map.containerPointToLatLng([centerX + 60, centerY]);
      const metresPerHundredPixels = map.distance(left, right) * (100 / 120);
      const metresPerUnit = system === "aviation" ? 1852 : 1000;
      const rawUnits = metresPerHundredPixels / metresPerUnit;
      if (!Number.isFinite(rawUnits) || rawUnits <= 0) return;
      const power = 10 ** Math.floor(Math.log10(rawUnits));
      const value = [5, 2, 1].map((factor) => factor * power).find((candidate) => candidate <= rawUnits) ?? power;
      scaleBar.style.width = `${Math.max(24, Math.min(100, (value / rawUnits) * 100))}px`;
      scaleLabel.textContent = `${value.toLocaleString()} ${system === "aviation" ? "NM" : "km"}`;
    };

    update();
    map.on("zoomend moveend resize", update);
    return () => {
      map.off("zoomend moveend resize", update);
      control.remove();
    };
  }, [map, system]);

  return null;
}

// ── Airport layer — static, rendered once ─────────────────────────────────────
interface AirportLayerProps { visible: boolean }
function AirportLayer({ visible }: AirportLayerProps) {
  const map = useMap();
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const layer = L.layerGroup();
    for (const apt of AIRPORTS) {
      L.marker([apt.lat, apt.lng], { icon: airportIcon(apt.size), zIndexOffset: -100 })
        .bindPopup(
          `<div style="font-family:monospace;font-size:12px;min-width:170px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid #333">
              <strong style="color:#c084fc;font-size:14px">${apt.iata}</strong>
              <span style="color:#888;font-size:10px">${apt.icao}</span>
              ${apt.size === "large" ? `<span style="margin-left:auto;background:#3b0764;color:#c084fc;font-size:9px;padding:1px 4px;border-radius:3px">HUB</span>` : ""}
            </div>
            <p style="margin:0 0 2px;font-weight:600">${apt.name}</p>
            <p style="margin:0;color:#888">${apt.city}, ${apt.country}</p>
            <p style="margin:4px 0 0;color:#555;font-size:10px">${apt.lat.toFixed(4)}°, ${apt.lng.toFixed(4)}°</p>
          </div>`,
          { maxWidth: 260 }
        )
        .addTo(layer);
    }
    layerRef.current = layer;
    if (visible) layer.addTo(map);
    return () => { layer.remove(); };
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps — only run once

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    if (visible) layer.addTo(map); else layer.remove();
  }, [visible, map]);

  return null;
}

// ── FlyTo controller ───────────────────────────────────────────────────────────
interface FlyTarget { lat: number; lng: number; zoom: number }
function FlyToController({ target }: { target: FlyTarget | null }) {
  const map = useMap();
  const prevRef = useRef<FlyTarget | null>(null);
  if (target && target !== prevRef.current) {
    prevRef.current = target;
    map.flyTo([target.lat, target.lng], target.zoom, { duration: 1.2 });
  }
  return null;
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function MapPage() {
  const { system } = useUnits();
  const { data, isLoading, dataUpdatedAt } = useGetFlights({
    query: { queryKey: getGetFlightsQueryKey(), refetchInterval: 10000 },
  });

  const [flightSearch, setFlightSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  const [showAirports, setShowAirports] = useState(true);
  const [airportSearch, setAirportSearch] = useState("");
  const [airportDropdown, setAirportDropdown] = useState(false);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null);

  const selectFlight = useCallback((flight: Flight) => {
    setSelectedFlightId(flight.icao24);
  }, []);

  // Filtered flights — changes drive the imperative layer, not React <Marker> components
  const filteredFlights = useMemo(() => {
    if (!data?.flights) return [];
    const q = flightSearch.toLowerCase();
    const c = countryFilter.toLowerCase();
    return data.flights.filter((f) => {
      const okSearch = !q || f.callsign?.toLowerCase().includes(q) || f.icao24?.toLowerCase().includes(q);
      const okCountry = !c || f.origin_country?.toLowerCase().includes(c);
      return okSearch && okCountry;
    });
  }, [data?.flights, flightSearch, countryFilter]);

  const selectedFlight = useMemo(
    () => data?.flights?.find((flight) => flight.icao24 === selectedFlightId) ?? null,
    [data?.flights, selectedFlightId],
  );

  const airportSuggestions = useMemo(() => {
    if (!airportSearch || airportSearch.length < 2) return [];
    const q = airportSearch.toLowerCase();
    return AIRPORTS.filter(
      (a) =>
        a.iata.toLowerCase().includes(q) ||
        a.icao.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [airportSearch]);

  const flyToAirport = useCallback((apt: Airport) => {
    setFlyTarget({ lat: apt.lat, lng: apt.lng, zoom: 10 });
    setAirportSearch(`${apt.iata} — ${apt.city}`);
    setAirportDropdown(false);
    setShowAirports(true);
  }, []);

  const lastUpdate = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  return (
    <div className="flex h-full w-full relative">
      {/* sidebar */}
      <div className="absolute top-4 left-4 z-[1000] w-72 flex flex-col gap-3 max-h-[calc(100vh-5rem)] overflow-y-auto">
        <div className="bg-card/95 backdrop-blur-md border border-border p-4 rounded-md shadow-xl flex flex-col gap-4">
          {/* header */}
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-primary tracking-tight text-sm">RADAR CONTROL</h2>
            <div className="flex items-center gap-2">
              {isLoading && <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />}
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[10px] tabular-nums">
                 {isLoading ? "SYNCING" : "LIVE 10s"}
              </Badge>
            </div>
          </div>

          {selectedFlight && (
            <SelectedAircraftPanel
              flight={selectedFlight}
              onClose={() => setSelectedFlightId(null)}
            />
          )}

          {/* flight filters */}
          <div className="space-y-2">
            <p className="text-[10px] text-muted-foreground font-semibold tracking-widest uppercase flex items-center gap-1">
              <PlaneTakeoff className="w-3 h-3" /> Aircraft
            </p>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Callsign or ICAO24"
                className="pl-8 h-8 text-xs bg-background/50 border-muted font-mono"
                value={flightSearch}
                onChange={(e) => setFlightSearch(e.target.value)}
              />
              {flightSearch && (
                <button onClick={() => setFlightSearch("")} className="absolute right-2 top-2 text-muted-foreground hover:text-foreground">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="relative">
              <Filter className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Origin Country"
                className="pl-8 h-8 text-xs bg-background/50 border-muted"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
              />
              {countryFilter && (
                <button onClick={() => setCountryFilter("")} className="absolute right-2 top-2 text-muted-foreground hover:text-foreground">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* airport search */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[10px] text-muted-foreground font-semibold tracking-widest uppercase flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Airports
              </p>
              <button
                onClick={() => setShowAirports((v) => !v)}
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border transition-colors ${
                  showAirports
                    ? "border-purple-500/50 text-purple-400 bg-purple-500/10"
                    : "border-muted text-muted-foreground"
                }`}
              >
                {showAirports ? "VISIBLE" : "HIDDEN"}
              </button>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="IATA, city or airport name"
                className="pl-8 h-8 text-xs bg-background/50 border-muted pr-8"
                value={airportSearch}
                onChange={(e) => { setAirportSearch(e.target.value); setAirportDropdown(true); }}
                onFocus={() => setAirportDropdown(true)}
              />
              {airportSearch ? (
                <button onClick={() => { setAirportSearch(""); setAirportDropdown(false); }} className="absolute right-2 top-2 text-muted-foreground hover:text-foreground">
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <ChevronDown className="absolute right-2 top-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              )}
            </div>

            {airportDropdown && airportSuggestions.length > 0 && (
              <div className="absolute left-4 mt-0 w-64 bg-card border border-border rounded-md shadow-2xl z-[2000] max-h-64 overflow-y-auto">
                {airportSuggestions.map((apt) => (
                  <button
                    key={apt.icao}
                    onClick={() => flyToAirport(apt)}
                    className="w-full text-left px-3 py-2 hover:bg-secondary transition-colors border-b border-border/50 last:border-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-purple-400 font-mono font-bold text-xs w-8 shrink-0">{apt.iata}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{apt.city}, {apt.country}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{apt.name}</p>
                      </div>
                      {apt.size === "large" && <span className="ml-auto text-[9px] text-purple-400/60 font-mono shrink-0">HUB</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* legend */}
          <div className="pt-2 border-t border-border/50 grid grid-cols-2 gap-x-3 gap-y-1">
            {[
              { color: "#00e5ff", label: altitudeBucketLabels(system)[4] },
              { color: "#ff9800", label: altitudeBucketLabels(system)[3] },
              { color: "#ffeb3b", label: altitudeBucketLabels(system)[2] },
              { color: "#4caf50", label: altitudeBucketLabels(system)[1] },
              { color: "#808080", label: "Ground/Unkn." },
              { color: "#ff1744", label: "Reported squawk" },
            ].map(({ color, label }) => (
              <div key={label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
                {label}
              </div>
            ))}
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground col-span-2 mt-0.5">
              <div className="w-2 h-2 rounded-full shrink-0 bg-purple-400" />
              Airport (purple)
            </div>
          </div>

          {/* stats */}
          <div className="pt-2 border-t border-border/50 grid grid-cols-2 gap-0.5 text-[10px] font-mono">
            <span className="text-muted-foreground">TRACKING</span>
            <span className="text-right text-foreground font-bold">{filteredFlights.length} AIRCRAFT</span>
            {lastUpdate && (
              <>
                <span className="text-muted-foreground">UPDATED</span>
                <span className="text-right text-foreground">{lastUpdate}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* map — mounted once, never unmounts */}
      <div className="w-full h-full bg-black z-0" onClick={() => setAirportDropdown(false)}>
        <MapContainer
          center={[20, 0]}
          zoom={3}
          style={{ height: "100%", width: "100%", zIndex: 0 }}
          zoomControl={false}
          worldCopyJump={true}
          preferCanvas={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="map-tiles-dark"
          />
          <FlyToController target={flyTarget} />
          <MapScale />
          {/* Airports: created once, toggled imperatively */}
          <AirportLayer visible={showAirports} />
          {/* Flights: updated imperatively — no React re-renders per plane */}
          <FlightLayer flights={filteredFlights} onSelectFlight={selectFlight} />
        </MapContainer>
      </div>
    </div>
  );
}
