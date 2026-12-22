import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type UnitSystem = "metric" | "aviation";

interface UnitSystemContextValue {
  system: UnitSystem;
  setSystem: (system: UnitSystem) => void;
}

const STORAGE_KEY = "flight-tracker-unit-system";
const UnitSystemContext = createContext<UnitSystemContextValue | null>(null);

function getInitialSystem(): UnitSystem {
  if (typeof window === "undefined") return "metric";
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "aviation" ? "aviation" : "metric";
  } catch {
    return "metric";
  }
}

export function UnitSystemProvider({ children }: { children: ReactNode }) {
  const [system, setSystem] = useState<UnitSystem>(getInitialSystem);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, system);
    } catch {
      // Keep the in-memory selection if browser storage is unavailable.
    }
  }, [system]);

  return (
    <UnitSystemContext.Provider value={{ system, setSystem }}>
      {children}
    </UnitSystemContext.Provider>
  );
}

export function useUnits(): UnitSystemContextValue {
  const value = useContext(UnitSystemContext);
  if (!value) throw new Error("useUnits must be used within UnitSystemProvider");
  return value;
}

export function formatAltitude(metres: number | null | undefined, system: UnitSystem, onGround = false): string {
  if (onGround) return "GROUND";
  if (metres == null || !Number.isFinite(metres)) return "—";
  if (system === "aviation") return `${Math.round(metres * 3.28084).toLocaleString()} ft`;
  return `${Math.round(metres).toLocaleString()} m`;
}

export function formatSpeed(metresPerSecond: number | null | undefined, system: UnitSystem): string {
  if (metresPerSecond == null || !Number.isFinite(metresPerSecond)) {
    return system === "aviation" ? "0 kt" : "0 km/h";
  }
  if (system === "aviation") return `${Math.round(metresPerSecond * 1.943844).toLocaleString()} kt`;
  return `${Math.round(metresPerSecond * 3.6).toLocaleString()} km/h`;
}

export function altitudeBucketLabels(system: UnitSystem): string[] {
  if (system === "aviation") {
    return ["Ground", "Low (<5,000 ft)", "Mid (5,000–20,000 ft)", "High (20,000–33,000 ft)", "Cruise (>33,000 ft)"];
  }
  return ["Ground", "Low (<1.5 km)", "Mid (1.5–6 km)", "High (6–10 km)", "Cruise (>10 km)"];
}
