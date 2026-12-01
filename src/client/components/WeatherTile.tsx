import React from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Sun,
  Wind,
} from 'lucide-react';
import { ViennaWeatherData } from '../types';

interface WeatherTileProps {
  weather: ViennaWeatherData | null;
  loading: boolean;
  error: string | null;
}

function WeatherConditionIcon({
  icon,
  className,
}: {
  icon: ViennaWeatherData['conditionIcon'];
  className?: string;
}) {
  switch (icon) {
    case 'clear':
      return <Sun className={className} aria-hidden="true" />;
    case 'partly-cloudy':
      return <CloudSun className={className} aria-hidden="true" />;
    case 'cloudy':
      return <Cloud className={className} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={className} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={className} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={className} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={className} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={className} aria-hidden="true" />;
    default:
      return <CloudSun className={className} aria-hidden="true" />;
  }
}

/**
 * FR-2.1: Aktuelles Wetter für Wien inkl. Temperatur, Zustand mit Icon,
 * Windgeschwindigkeit und stündlicher Regenwahrscheinlichkeit (Open-Meteo).
 */
export const WeatherTile: React.FC<WeatherTileProps> = ({ weather, loading, error }) => {
  return (
    <section
      aria-label="Wetter in Wien"
      className="rounded-2xl bg-zinc-900/85 border border-zinc-800/90 p-5 flex flex-col justify-between shadow-lg shadow-black/20 h-full"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Wetter · Wien Innere Stadt
            </span>
            <h2 className="text-base font-bold text-zinc-100">Aktuelle Wetterlage</h2>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20">
            Open-Meteo
          </span>
        </div>

        {loading && !weather ? (
          <div className="space-y-3 animate-pulse py-4">
            <div className="h-10 w-36 bg-zinc-800 rounded-xl" />
            <div className="h-4 w-48 bg-zinc-800 rounded" />
            <div className="h-24 w-full bg-zinc-800/70 rounded-xl mt-4" />
          </div>
        ) : error && !weather ? (
          <div className="rounded-xl bg-zinc-950/60 border border-zinc-800 p-4 text-xs text-zinc-400">
            {error}
          </div>
        ) : weather ? (
          <>
            {/* Haupt-Temperatur & Wetter-Icon */}
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <div className="text-4xl font-extrabold tracking-tight text-zinc-50 tabular-nums">
                  {weather.temperature.toFixed(1)}°C
                </div>
                <p className="text-sm font-medium text-zinc-300 mt-0.5">
                  {weather.conditionLabel}
                </p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  Gefühlt {weather.apparentTemperature.toFixed(1)}°C
                </p>
              </div>

              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/10 border border-sky-400/25 flex items-center justify-center shrink-0">
                <WeatherConditionIcon
                  icon={weather.conditionIcon}
                  className="w-9 h-9 text-sky-300"
                />
              </div>
            </div>

            {/* Kennzahlen: Wind & Max Regenrisiko */}
            <div className="grid grid-cols-2 gap-2.5 mb-5">
              <div className="rounded-xl bg-zinc-950/65 border border-zinc-800/80 px-3 py-2 flex items-center gap-2.5">
                <Wind className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-[11px] text-zinc-400">Wind</div>
                  <div className="text-xs font-bold text-zinc-100 tabular-nums">
                    {weather.windSpeedKmh} km/h
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-zinc-950/65 border border-zinc-800/80 px-3 py-2 flex items-center gap-2.5">
                <Droplets className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-[11px] text-zinc-400">Max. Regen (8h)</div>
                  <div className="text-xs font-bold text-zinc-100 tabular-nums">
                    {Math.max(0, ...weather.hourlyRain.map((h) => h.precipitationProbability))}%
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {/* Stündliche Regenwahrscheinlichkeit */}
      {weather && weather.hourlyRain.length > 0 && (
        <div>
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span className="font-medium text-zinc-300">Stündliche Regenwahrscheinlichkeit</span>
            <span>in %</span>
          </div>
          <div className="grid grid-cols-8 gap-1.5 items-end pt-2 px-2.5 pb-2 rounded-xl bg-zinc-950/65 border border-zinc-800/80">
            {weather.hourlyRain.map((point) => {
              const pct = Math.min(100, Math.max(0, point.precipitationProbability));
              const barHeight = Math.max(6, Math.round((pct / 100) * 44));
              const highRain = pct >= 50;
              return (
                <div
                  key={point.isoTime}
                  className="flex flex-col items-center gap-1"
                  title={`${point.time} Uhr: ${pct}% Regenwahrscheinlichkeit · ${point.temperature}°C`}
                >
                  <span
                    className={`text-[10px] font-semibold tabular-nums ${
                      highRain ? 'text-sky-300' : 'text-zinc-400'
                    }`}
                  >
                    {pct}%
                  </span>
                  <div className="w-full h-11 flex items-end justify-center bg-zinc-900/90 rounded-md p-0.5">
                    <div
                      style={{ height: `${barHeight}px` }}
                      className={`w-full rounded-xs transition-all ${
                        highRain
                          ? 'bg-gradient-to-t from-sky-600 to-sky-400'
                          : pct > 15
                            ? 'bg-sky-500/60'
                            : 'bg-zinc-700'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-zinc-400 tabular-nums">
                    {point.time.slice(0, 2)}h
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
