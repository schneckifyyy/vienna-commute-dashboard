import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, MapPin, Plus, Sparkles } from 'lucide-react';
import { api } from '../lib/apiClient';
import { StopSuggestion } from '../types';

interface AddRouteTileProps {
  routeCount: number;
  maxRoutes: number | null;
  onAddRoute: (label: string, origin: string, destination: string, website: string) => Promise<void>;
}

const VIENNA_PRESETS = [
  { label: 'City-Pendel', origin: 'Wien Praterstern', destination: 'Wien Karlsplatz' },
  { label: 'Morgenroute', origin: 'Wien Stephansplatz', destination: 'Wien Taborstraße' },
  { label: 'Uni / Campus', origin: 'Wien Westbahnhof', destination: 'Wien Schottentor' },
];

interface StopInputProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}

const StopAutocompleteInput: React.FC<StopInputProps> = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  disabled,
}) => {
  const [suggestions, setSuggestions] = useState<StopSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2 || !open) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await api.searchStops(q);
        setSuggestions(res.stops);
      } catch {
        setSuggestions([]);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [value, open]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="block text-xs font-medium text-zinc-300 mb-1">
        {label}
      </label>
      <div className="relative">
        <MapPin
          className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={id}
          name={id}
          type="text"
          value={value}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          required
          className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-red-500/70 focus:outline-none text-sm text-zinc-100 placeholder:text-zinc-500 disabled:opacity-50"
        />
      </div>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-20 mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 shadow-xl max-h-48 overflow-y-auto py-1"
        >
          {suggestions.map((s) => (
            <li key={`${s.id}-${s.name}`}>
              <button
                type="button"
                onClick={() => {
                  onChange(s.name);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="truncate font-medium">{s.name}</span>
                <span className="text-[10px] text-zinc-400 shrink-0">{s.place}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/**
 * FR-1.1, FR-3.3 & FR-4.2: Kachel zum Erstellen neuer "Von → Nach"-Routen inkl. Kontingent-Anzeige.
 */
export const AddRouteTile: React.FC<AddRouteTileProps> = ({
  routeCount,
  maxRoutes,
  onAddRoute,
}) => {
  const [label, setLabel] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [website, setWebsite] = useState(''); // FR-4.3 Honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quotaReached = maxRoutes !== null && routeCount >= maxRoutes;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quotaReached) return;
    setError(null);
    setSubmitting(true);
    try {
      await onAddRoute(label, origin, destination, website);
      setLabel('');
      setOrigin('');
      setDestination('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Speichern der Route.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const applyPreset = (preset: (typeof VIENNA_PRESETS)[number]) => {
    setLabel(preset.label);
    setOrigin(preset.origin);
    setDestination(preset.destination);
    setError(null);
  };

  return (
    <section
      aria-label="Neue ÖPNV-Route hinzufügen"
      className="rounded-2xl bg-zinc-900/85 border border-zinc-800/90 p-5 shadow-lg shadow-black/20 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-red-400">
              Wiener Linien Routing
            </span>
            <h2 className="text-base font-bold text-zinc-100">Neue Route speichern</h2>
          </div>

          {maxRoutes !== null && (
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border tabular-nums ${
                quotaReached
                  ? 'bg-red-950/60 text-red-200 border-red-700/50'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              {routeCount} / {maxRoutes} Gast-Routen
            </span>
          )}
        </div>

        {/* Schnellauswahl-Beispiele zum Sofort-Testen */}
        <div className="mb-3.5">
          <div className="text-[11px] text-zinc-400 mb-1.5 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" aria-hidden="true" />
            <span>Schnellvorschläge für Wien:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {VIENNA_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={quotaReached}
                onClick={() => applyPreset(p)}
                className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-300 transition cursor-pointer disabled:opacity-40"
              >
                {p.origin.replace('Wien ', '')} → {p.destination.replace('Wien ', '')}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* FR-4.3: Unsichtbares Honeypot-Feld gegen Bots */}
          <div className="hp-trap" aria-hidden="true">
            <label htmlFor="route-hp-website">Website leer lassen</label>
            <input
              id="route-hp-website"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="route-label" className="block text-xs font-medium text-zinc-300 mb-1">
              Bezeichnung
            </label>
            <input
              id="route-label"
              name="route-label"
              type="text"
              value={label}
              disabled={quotaReached}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="z. B. Uni / Arbeit"
              maxLength={60}
              required
              className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-red-500/70 focus:outline-none text-sm text-zinc-100 placeholder:text-zinc-500 disabled:opacity-50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-end">
            <StopAutocompleteInput
              id="route-origin"
              label="Start (Von)"
              placeholder="z. B. Stephansplatz"
              value={origin}
              onChange={setOrigin}
              disabled={quotaReached}
            />

            <button
              type="button"
              onClick={handleSwap}
              disabled={quotaReached}
              aria-label="Start- und Zielort tauschen"
              title="Start & Ziel tauschen"
              className="h-[38px] px-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
            >
              <ArrowUpDown className="w-4 h-4 sm:rotate-90" aria-hidden="true" />
            </button>

            <StopAutocompleteInput
              id="route-dest"
              label="Ziel (Nach)"
              placeholder="z. B. Taborstraße"
              value={destination}
              onChange={setDestination}
              disabled={quotaReached}
            />
          </div>

          {quotaReached && (
            <p className="text-xs text-amber-300 bg-amber-950/35 border border-amber-500/30 rounded-xl px-3 py-2">
              Das Kontingent von {maxRoutes} Routen für temporäre Gast-Accounts ist erreicht. Lösche
              eine bestehende Route, um eine neue anzulegen.
            </p>
          )}

          {error && (
            <p className="text-xs text-red-300 bg-red-950/40 border border-red-800/50 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || quotaReached}
            className="w-full py-2.5 px-4 rounded-xl bg-[#E20A16] hover:bg-red-600 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-red-950/40 transition cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Speichere Route…' : 'Route hinzufügen'}</span>
          </button>
        </form>
      </div>
    </section>
  );
};
