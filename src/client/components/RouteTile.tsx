import React from 'react';
import { ArrowRight, Clock, Repeat, Trash2, Wifi } from 'lucide-react';
import { RouteDeparturesPayload, SavedRoute } from '../types';
import { LinePill } from './LinePill';

interface RouteTileProps {
  route: SavedRoute;
  payload?: RouteDeparturesPayload;
  loading: boolean;
  onDelete: (id: number) => void;
}

/**
 * FR-1.3 & FR-3.3: Zeigt pro gespeicherter Route die nächsten 3 Abfahrtsmöglichkeiten
 * inkl. Liniennummern, Umstiegen, Gesamtfahrzeit und Abfahrts-Countdown (in Minuten).
 */
export const RouteTile: React.FC<RouteTileProps> = ({
  route,
  payload,
  loading,
  onDelete,
}) => {
  const departures = payload?.departures ?? [];
  const originLabel = payload?.originResolved || route.origin;
  const destLabel = payload?.destinationResolved || route.destination;

  return (
    <article className="rounded-2xl bg-zinc-900/85 border border-zinc-800/90 p-5 flex flex-col justify-between shadow-lg shadow-black/20 hover:border-zinc-700/80 transition">
      <div>
        {/* Kopfzeile mit Routen-Name & Löschen-Aktion */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-[#E20A16] shrink-0" />
              <h3 className="text-base font-bold text-zinc-100 truncate">{route.label}</h3>
            </div>
            <p
              className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5 flex-wrap"
              title={`${originLabel} → ${destLabel}`}
            >
              <span className="font-medium text-zinc-300 truncate max-w-[180px] sm:max-w-[210px]">
                {originLabel}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
              <span className="font-medium text-zinc-300 truncate max-w-[180px] sm:max-w-[210px]">
                {destLabel}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onDelete(route.id)}
            aria-label={`Route ${route.label} löschen`}
            title="Route löschen"
            className="p-2 rounded-xl text-zinc-400 hover:text-red-300 hover:bg-red-950/50 border border-transparent hover:border-red-800/40 transition shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Ladezustand */}
        {loading && !payload ? (
          <div className="space-y-2.5 mt-3 animate-pulse">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-zinc-800/70" />
            ))}
          </div>
        ) : payload?.error ? (
          <div className="rounded-xl bg-red-950/30 border border-red-800/40 p-3.5 text-xs text-red-200 mt-2">
            {payload.error}
          </div>
        ) : departures.length === 0 ? (
          <div className="rounded-xl bg-zinc-950/60 border border-zinc-800 p-4 text-xs text-zinc-400 mt-2">
            Keine aktuellen Verbindungen für diese Haltestellen gefunden. Prüfe die Schreibweise der
            Wiener Stationen.
          </div>
        ) : (
          <div className="space-y-2.5 mt-2">
            {departures.map((trip, index) => {
              const isImminent = trip.countdownMinutes <= 3;
              const isSoon = trip.countdownMinutes <= 8;

              return (
                <div
                  key={`${trip.id}-${index}`}
                  className={`rounded-xl px-3.5 py-2.5 border transition ${
                    index === 0
                      ? 'bg-zinc-950/85 border-zinc-700/80'
                      : 'bg-zinc-950/50 border-zinc-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    {/* Linien-Badges */}
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      {trip.lines.map((line, lIdx) => (
                        <React.Fragment key={`${line.number}-${lIdx}`}>
                          {lIdx > 0 && (
                            <span className="text-zinc-600 text-xs font-bold" aria-hidden="true">
                              ›
                            </span>
                          )}
                          <LinePill
                            number={line.number}
                            category={line.category}
                            direction={trip.lines.length === 1 ? line.direction : undefined}
                          />
                        </React.Fragment>
                      ))}
                    </div>

                    {/* Abfahrts-Countdown (in Minuten) */}
                    <div
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums shrink-0 flex items-center gap-1 border ${
                        isImminent
                          ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40'
                          : isSoon
                            ? 'bg-sky-500/15 text-sky-200 border-sky-500/30'
                            : 'bg-zinc-800/90 text-zinc-200 border-zinc-700/70'
                      }`}
                    >
                      {trip.isRealtime && (
                        <Wifi className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      )}
                      <span>
                        {trip.countdownMinutes <= 0
                          ? 'Sofort'
                          : `in ${trip.countdownMinutes} Min`}
                      </span>
                    </div>
                  </div>

                  {/* Detailzeile: Uhrzeiten, Gesamtfahrzeit & Umstiege */}
                  <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-zinc-400 tabular-nums">
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-300 font-medium">
                        {trip.departureTime} → {trip.arrivalTime}
                      </span>
                      {trip.delayMinutes > 0 && (
                        <span className="text-amber-300 font-semibold">
                          +{trip.delayMinutes} Min
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1" title="Umstiege">
                        <Repeat className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                        {trip.transfers === 0
                          ? 'Direkt'
                          : trip.transfers === 1
                            ? '1 Umstieg'
                            : `${trip.transfers} Umstiege`}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-zinc-300" title="Gesamtfahrzeit">
                        <Clock className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                        {trip.durationMinutes} Min
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
};
