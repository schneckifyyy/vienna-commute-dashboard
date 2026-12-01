import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { DisruptionAlert } from '../types';
import { LinePill } from './LinePill';

interface DisruptionBannerProps {
  alerts: DisruptionAlert[];
  userLines: Set<string>;
}

/**
 * FR-1.4: Aktuelle Störungsmeldungen (trafficInfos) als visuelles Warnbanner hervorheben.
 */
export const DisruptionBanner: React.FC<DisruptionBannerProps> = ({ alerts, userLines }) => {
  const [expanded, setExpanded] = useState(false);

  if (alerts.length === 0) {
    return (
      <div className="rounded-2xl bg-emerald-950/25 border border-emerald-800/35 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-200/90">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-emerald-100">Freie Fahrt in Wien:</strong> Aktuell
            liegen keine größeren Linienstörungen im Netz der Wiener Linien vor.
          </span>
        </div>
      </div>
    );
  }

  // Störungen auf Linien des Nutzers zuerst sortieren
  const sorted = [...alerts].sort((a, b) => {
    const aHits = a.relatedLines.some((l) => userLines.has(l.toUpperCase())) ? 1 : 0;
    const bHits = b.relatedLines.some((l) => userLines.has(l.toUpperCase())) ? 1 : 0;
    return bHits - aHits;
  });

  const visibleAlerts = expanded ? sorted : sorted.slice(0, 2);
  const matchingCount = sorted.filter((a) =>
    a.relatedLines.some((l) => userLines.has(l.toUpperCase()))
  ).length;

  return (
    <section
      aria-label="Aktuelle Störungsmeldungen der Wiener Linien"
      className="rounded-2xl bg-gradient-to-r from-amber-950/60 via-red-950/40 to-zinc-900/90 border border-amber-500/40 p-4 shadow-lg shadow-amber-950/20"
    >
      <div className="flex items-start sm:items-center justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-300" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-amber-100 flex items-center gap-2 flex-wrap">
              <span>Aktuelle Störungsmeldungen ({alerts.length})</span>
              {matchingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-red-500/25 border border-red-400/40 text-red-200">
                  {matchingCount} auf deinen Routen
                </span>
              )}
            </h2>
            <p className="text-xs text-amber-200/75">
              Echtzeit-Verkehrsinformationen (`trafficInfos`) der Wiener Linien
            </p>
          </div>
        </div>

        {alerts.length > 2 && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/25 text-xs font-medium text-amber-100 transition shrink-0 cursor-pointer"
          >
            <span>{expanded ? 'Weniger' : `Alle ${alerts.length} zeigen`}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {visibleAlerts.map((alert) => {
          const affectsUser = alert.relatedLines.some((l) => userLines.has(l.toUpperCase()));
          return (
            <div
              key={alert.id}
              className={`rounded-xl px-3.5 py-2.5 border ${
                affectsUser
                  ? 'bg-red-950/45 border-red-500/40'
                  : 'bg-zinc-950/55 border-amber-500/20'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                {alert.relatedLines.map((line) => (
                  <LinePill key={line} number={line} compact />
                ))}
                <span className="text-xs sm:text-sm font-semibold text-zinc-100">
                  {alert.title}
                </span>
              </div>
              {alert.description && (
                <p className="text-xs text-zinc-300 leading-relaxed">{alert.description}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
