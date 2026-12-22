import { useEffect, useState } from "react";
import type { Flight } from "@workspace/api-client-react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { jetPhotosUrl } from "@/lib/jetphotos";

interface Photo {
  id: string;
  thumbnail?: { src: string };
  thumbnail_large?: { src: string };
  link: string;
  photographer: string;
}

interface PhotoResponse {
  photos?: Photo[];
  error?: string;
}

type PhotoStatus = "loading" | "loaded" | "missing" | "error";

export default function AircraftPhoto({
  flight,
}: {
  flight: Pick<Flight, "icao24" | "callsign">;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [status, setStatus] = useState<PhotoStatus>("loading");
  const [imageFailed, setImageFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setPhoto(null);
    setStatus("loading");
    setImageFailed(false);

    async function loadPhoto() {
      try {
        const hex = encodeURIComponent(flight.icao24.toUpperCase());
        const response = await fetch(`https://api.planespotters.net/pub/photos/hex/${hex}`, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Photo lookup returned ${response.status}`);

        const payload = (await response.json()) as PhotoResponse;
        const result = payload.photos?.[0] ?? null;
        if (!active) return;

        setPhoto(result);
        setStatus(result ? "loaded" : "missing");
      } catch {
        if (active && !controller.signal.aborted) setStatus("error");
      }
    }

    void loadPhoto();
    return () => {
      active = false;
      controller.abort();
    };
  }, [flight.icao24, retryKey]);

  const imageUrl = photo?.thumbnail_large?.src || photo?.thumbnail?.src;
  const showFallback = status === "missing" || status === "error" || imageFailed;

  return (
    <div className="space-y-1.5" data-testid={`aircraft-photo-${flight.icao24}`}>
      {status === "loading" && (
        <div
          role="status"
          className="flex aspect-[3/2] items-center justify-center rounded border border-border bg-muted/40 text-[10px] text-muted-foreground"
        >
          Loading aircraft photo…
        </div>
      )}

      {status === "loaded" && photo && imageUrl && !imageFailed && (
        <>
          <a
            href={photo.link}
            target="_blank"
            rel="noopener noreferrer"
            className="block overflow-hidden rounded border border-border"
            aria-label="Open original aircraft photo on Planespotters.net"
            data-testid={`link-original-aircraft-photo-${flight.icao24}`}
          >
            <img
              src={imageUrl}
              alt={`Aircraft photo for ${flight.callsign || flight.icao24}`}
              className="aspect-[3/2] w-full object-cover"
              loading="eager"
              onError={() => setImageFailed(true)}
              data-testid={`img-aircraft-photo-${flight.icao24}`}
            />
          </a>
          <p className="text-[9px] leading-tight text-muted-foreground">
            Photo by <span className="text-foreground">{photo.photographer || "Unknown photographer"}</span>
            {" · "}Planespotters.net
          </p>
        </>
      )}

      {showFallback && (
        <div className="space-y-2 rounded border border-border bg-muted/20 p-3 text-center">
          <p className="text-[10px] text-muted-foreground">
            {status === "error" || imageFailed
              ? "Aircraft photo could not be loaded."
              : "No aircraft photo is available for this aircraft."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 text-[9px]">
            {photo?.link && (
              <a
                href={photo.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                OPEN ORIGINAL <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <a
              href={jetPhotosUrl(flight)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
              data-testid={`link-jetphotos-${flight.icao24}`}
            >
              SEARCH JETPHOTOS <ExternalLink className="h-3 w-3" />
            </a>
            {status === "error" && (
              <button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                data-testid={`button-retry-aircraft-photo-${flight.icao24}`}
              >
                RETRY <RefreshCw className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
