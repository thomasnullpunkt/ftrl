import type { Flight } from "@workspace/api-client-react";

export const EMERGENCY_SQUAWK_MAX_AGE_SECONDS = 60;

export function hasFreshEmergencySquawk(
  flight: Pick<Flight, "emergency" | "last_contact">,
  nowMilliseconds = Date.now(),
): boolean {
  if (!flight.emergency || flight.last_contact == null) return false;
  const ageSeconds = nowMilliseconds / 1000 - flight.last_contact;
  return ageSeconds >= -30 && ageSeconds <= EMERGENCY_SQUAWK_MAX_AGE_SECONDS;
}

export function getLastContactAgeLabel(lastContact: number, nowMilliseconds = Date.now()): string {
  const ageSeconds = Math.max(0, Math.floor(nowMilliseconds / 1000 - lastContact));
  return ageSeconds < 60 ? `${ageSeconds}s ago` : `${Math.floor(ageSeconds / 60)}m ago`;
}

export function getSquawkMeaning(squawk: string | null | undefined): string {
  switch (squawk) {
    case "7500": return "Unlawful-interference code";
    case "7600": return "Radio-failure code";
    case "7700": return "General-emergency code";
    default: return "Emergency squawk code";
  }
}
