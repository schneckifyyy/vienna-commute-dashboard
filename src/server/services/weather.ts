import { apiCache, TimedCache } from '../cache.js';
import { config } from '../config.js';

// Koordinaten Wien Stephansplatz (Zentrum)
const VIENNA_LAT = 48.2082;
const VIENNA_LON = 16.3738;

export interface HourlyRainPoint {
  time: string; // HH:00
  isoTime: string;
  precipitationProbability: number; // 0 - 100 %
  temperature: number;
  weatherCode: number;
}

export interface ViennaWeatherData {
  temperature: number;
  apparentTemperature: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionLabel: string;
  conditionIcon: 'clear' | 'partly-cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';
  isDay: boolean;
  hourlyRain: HourlyRainPoint[];
  fetchedAt: string;
  cached: boolean;
}

export function mapWmoWeatherCode(code: number): {
  label: string;
  icon: ViennaWeatherData['conditionIcon'];
} {
  if (code === 0) return { label: 'Klar & Sonnig', icon: 'clear' };
  if (code === 1 || code === 2) return { label: 'Leicht bewölkt', icon: 'partly-cloudy' };
  if (code === 3) return { label: 'Bedeckt', icon: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Nebelig', icon: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Nieselregen', icon: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: 'Regen', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: 'Schneefall', icon: 'snow' };
  }
  if (code >= 95) return { label: 'Gewitter', icon: 'storm' };
  return { label: 'Wechselhaft', icon: 'partly-cloudy' };
}

/**
 * FR-2.1 & NFR-1.1: Aktuelles Wetter für Wien inkl. stündlicher Regenwahrscheinlichkeit
 * über die Open-Meteo API (30s Backend-Cache).
 */
export async function fetchViennaWeather(
  cache: TimedCache = apiCache,
  ttlMs: number = config.cacheTtlMs
): Promise<ViennaWeatherData> {
  const { data, cached } = await cache.getOrFetch(
    'weather:vienna',
    async () => {
      const params = new URLSearchParams({
        latitude: String(VIENNA_LAT),
        longitude: String(VIENNA_LON),
        current: 'temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
        hourly: 'precipitation_probability,temperature_2m,weather_code',
        timezone: 'Europe/Vienna',
        forecast_days: '2',
      });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);

      try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });

        if (!res.ok) {
          throw new Error(`Open-Meteo API Fehler: HTTP ${res.status}`);
        }

        const raw = (await res.json()) as {
          current?: {
            time: string;
            temperature_2m: number;
            apparent_temperature: number;
            is_day: number;
            weather_code: number;
            wind_speed_10m: number;
          };
          hourly?: {
            time: string[];
            precipitation_probability: number[];
            temperature_2m: number[];
            weather_code: number[];
          };
        };

        const current = raw.current;
        if (!current) {
          throw new Error('Ungültige Open-Meteo Antwort (current fehlt).');
        }

        const mapped = mapWmoWeatherCode(current.weather_code);

        // Aktuelle Stunde in Europe/Vienna bestimmen, um die nächsten 8 Stunden ab jetzt anzuzeigen
        const currentHourPrefix = current.time.slice(0, 13); // z. B. "2026-12-01T08"
        const times = raw.hourly?.time ?? [];
        const probs = raw.hourly?.precipitation_probability ?? [];
        const temps = raw.hourly?.temperature_2m ?? [];
        const codes = raw.hourly?.weather_code ?? [];

        let startIdx = times.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
        if (startIdx < 0) startIdx = 0;

        const hourlyRain: HourlyRainPoint[] = [];
        for (let i = startIdx; i < Math.min(times.length, startIdx + 8); i++) {
          const tStr = times[i];
          const hourLabel = tStr.slice(11, 16); // "HH:00"
          hourlyRain.push({
            time: hourLabel,
            isoTime: tStr,
            precipitationProbability: Math.round(probs[i] ?? 0),
            temperature: Math.round((temps[i] ?? current.temperature_2m) * 10) / 10,
            weatherCode: codes[i] ?? current.weather_code,
          });
        }

        return {
          temperature: Math.round(current.temperature_2m * 10) / 10,
          apparentTemperature: Math.round(current.apparent_temperature * 10) / 10,
          windSpeedKmh: Math.round(current.wind_speed_10m),
          weatherCode: current.weather_code,
          conditionLabel: mapped.label,
          conditionIcon: mapped.icon,
          isDay: current.is_day === 1,
          hourlyRain,
          fetchedAt: new Date().toISOString(),
        };
      } finally {
        clearTimeout(timeout);
      }
    },
    ttlMs
  );

  return {
    ...data,
    cached,
  };
}
