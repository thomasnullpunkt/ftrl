import React from "react";
import { getGetFlightStatsQueryKey, useGetFlightStats } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, ShieldCheck, ExternalLink } from "lucide-react";
import { jetPhotosUrl } from "@/lib/jetphotos";
import { getLastContactAgeLabel, getSquawkMeaning } from "@/lib/emergency-alerts";
import { formatAltitude, formatSpeed, useUnits } from "@/lib/units";

export default function EmergenciesPage() {
  const { system } = useUnits();
  const { data, isLoading, isError } = useGetFlightStats({
    query: { queryKey: getGetFlightStatsQueryKey(), refetchInterval: 10000 }
  });

  const emergencies = data?.emergencies ?? [];

  if (isLoading && !data) {
    return (
      <div className="p-6 md:p-8 w-full max-w-7xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-destructive uppercase flex items-center gap-2">
          <AlertTriangle className="w-6 h-6" /> Squawk Signals
        </h1>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-48 w-full bg-card" />
          <Skeleton className="h-48 w-full bg-card" />
          <Skeleton className="h-48 w-full bg-card" />
        </div>
      </div>
    );
  }

  if (isError && !data) {
    return (
      <div className="p-6 md:p-8 w-full max-w-7xl mx-auto space-y-4">
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-destructive uppercase">
          <AlertTriangle className="w-6 h-6" /> Squawk Signals
        </h1>
        <p role="alert" className="border border-destructive/30 bg-destructive/5 p-4 text-sm text-muted-foreground">
          The live flight feed could not be reached. Squawk signals are unavailable; this does not mean there are none.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 w-full h-full overflow-y-auto max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="flex max-w-full items-center gap-3 rounded-sm px-2 py-1 text-xl font-bold tracking-tight text-destructive uppercase pulse-red sm:text-2xl">
          <AlertTriangle className="w-6 h-6" /> 
          RECENT SQUAWK SIGNALS
        </h1>
        <Badge variant="destructive" className="shrink-0 self-start px-3 py-1 text-sm sm:self-auto sm:text-base">
          {emergencies.length} REPORTS
        </Badge>
      </div>

      <div
        role="note"
        data-testid="text-squawk-disclaimer"
        className="border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-muted-foreground font-mono"
      >
        These are recent transponder-code reports from OpenSky, not confirmed real-world incidents. Aircraft in trouble may not broadcast codes 7500, 7600, or 7700, and incorrect codes can be transmitted.
      </div>

      {emergencies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-32 text-center space-y-4">
          <div className="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center border border-green-500/20 shadow-[0_0_30px_rgba(34,197,94,0.15)]">
            <ShieldCheck className="w-10 h-10 text-green-500" />
          </div>
          <h2 className="text-2xl font-mono font-bold text-green-500 tracking-widest">NO RECENT SQUAWK SIGNALS</h2>
          <p className="text-muted-foreground font-mono max-w-md">
            No aircraft currently in this feed are broadcasting 7500, 7600, or 7700. This does not confirm that all aircraft are safe.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {emergencies.map((flight) => (
            <Card key={flight.icao24} data-testid={`card-squawk-${flight.icao24}`} className="bg-card border-destructive shadow-[0_0_15px_rgba(255,23,68,0.15)] overflow-hidden relative group">
              <div className="absolute top-0 left-0 w-full h-1 bg-destructive pulse-red"></div>
              <CardContent className="p-5">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <div className="text-2xl font-bold text-foreground font-mono">
                      {flight.callsign || 'UNKNOWN'}
                    </div>
                    <div className="text-sm text-muted-foreground font-mono">
                      ICAO: {flight.icao24.toUpperCase()}
                    </div>
                  </div>
                  <Badge variant="destructive" className="font-mono text-lg">
                    {flight.squawk}
                  </Badge>
                </div>

                <p className="mb-4 text-[11px] text-destructive font-mono">
                  {getSquawkMeaning(flight.squawk)} · unverified
                </p>
                
                <div className="space-y-3 font-mono text-sm border-t border-border pt-4">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">COUNTRY</span>
                    <span className="font-medium text-foreground uppercase truncate max-w-[150px]">{flight.origin_country}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">ALTITUDE</span>
                    <span className="font-medium text-foreground">
                      {formatAltitude(flight.altitude, system, flight.on_ground)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">SPEED</span>
                    <span className="font-medium text-foreground">
                      {formatSpeed(flight.velocity, system)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">LAST MESSAGE</span>
                    <span className="font-medium text-foreground">
                      {flight.last_contact != null ? getLastContactAgeLabel(flight.last_contact) : "UNKNOWN"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">LOCATION</span>
                    <span className="font-medium text-foreground">
                      {flight.latitude?.toFixed(4)}, {flight.longitude?.toFixed(4)}
                    </span>
                  </div>
                </div>
                
                <div className="mt-5 pt-4 border-t border-border flex gap-2">
                  <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 font-mono text-[10px] w-full justify-center py-1">
                    RECENT REPORTED CODE
                  </Badge>
                  <a
                    href={jetPhotosUrl(flight)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 border border-primary/30 px-2 text-[10px] text-primary hover:bg-primary/10 transition-colors"
                    title="Search this aircraft on JetPhotos"
                  >
                    PHOTO <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}