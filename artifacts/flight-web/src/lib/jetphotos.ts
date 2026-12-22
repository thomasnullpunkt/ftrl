import type { Flight } from "@workspace/api-client-react";

export function jetPhotosSearchTerm(flight: Pick<Flight, "callsign" | "icao24">): string {
  return (flight.callsign?.trim() || flight.icao24).toUpperCase();
}

export function jetPhotosUrl(flight: Pick<Flight, "callsign" | "icao24">): string {
  return `https://www.jetphotos.com/registration/${encodeURIComponent(jetPhotosSearchTerm(flight))}`;
}