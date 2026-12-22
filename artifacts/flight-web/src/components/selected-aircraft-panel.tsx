import { X } from "lucide-react";
import type { Flight } from "@workspace/api-client-react";
import AircraftPhoto from "@/components/aircraft-photo";
import { Badge } from "@/components/ui/badge";
import { hasFreshEmergencySquawk } from "@/lib/emergency-alerts";
import { formatAltitude, formatSpeed, useUnits } from "@/lib/units";

export default function SelectedAircraftPanel({
  flight,
  onClose,
}: {
  flight: Flight;
  onClose: () => void;
}) {
  const { system } = useUnits();

  return (
    <section
      aria-label="Selected aircraft details"
      className="space-y-3 rounded-md border border-primary/30 bg-background/70 p-3"
      data-testid={`panel-aircraft-${flight.icao24}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-semibold tracking-widest text-muted-foreground">SELECTED AIRCRAFT</p>
          <h3 className="truncate font-mono text-base font-bold text-primary">
            {flight.callsign || flight.icao24.toUpperCase()}
          </h3>
          <p className="text-[10px] uppercase text-muted-foreground">ICAO24 · {flight.icao24}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close aircraft details"
          className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          data-testid="button-close-aircraft-details"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <AircraftPhoto flight={flight} />

      <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border/60 pt-2 font-mono text-[10px]">
        <span className="text-muted-foreground">COUNTRY</span>
        <span className="truncate text-right uppercase">{flight.origin_country}</span>
        <span className="text-muted-foreground">ALTITUDE</span>
        <span className="text-right">{formatAltitude(flight.altitude, system, flight.on_ground)}</span>
        <span className="text-muted-foreground">SPEED</span>
        <span className="text-right">{formatSpeed(flight.velocity, system)}</span>
        <span className="text-muted-foreground">HEADING</span>
        <span className="text-right">{flight.heading == null ? "—" : `${Math.round(flight.heading)}°`}</span>
        <span className="text-muted-foreground">SQUAWK</span>
        <span className="text-right">{flight.squawk || "—"}</span>
      </div>

      {hasFreshEmergencySquawk(flight) && (
        <Badge variant="destructive" className="w-full justify-center text-[9px]">
          RECENT SQUAWK SIGNAL · UNVERIFIED
        </Badge>
      )}
    </section>
  );
}
