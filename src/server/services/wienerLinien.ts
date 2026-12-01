import { apiCache, TimedCache } from '../cache.js';
import { config } from '../config.js';

const WL_TRIP_URL = 'https://www.wienerlinien.at/ogd_routing/XML_TRIP_REQUEST2';
const WL_STOPFINDER_URL = 'https://www.wienerlinien.at/ogd_routing/XML_STOPFINDER_REQUEST';
const WL_TRAFFIC_INFO_URL =
  'https://www.wienerlinien.at/ogd_realtime/trafficInfoList?name=stoerunglang&name=stoerungkurz';

export interface LineBadge {
  number: string;
  product: string;
  direction: string;
  category: 'metro' | 'tram' | 'bus' | 'sbahn' | 'train' | 'other';
}

export interface TripOption {
  id: string;
  departureTime: string; // HH:MM
  arrivalTime: string; // HH:MM
  departureIso: string;
  arrivalIso: string;
  countdownMinutes: number;
  durationMinutes: number;
  transfers: number;
  delayMinutes: number;
  isRealtime: boolean;
  lines: LineBadge[];
  legsSummary: string[];
}

export interface DisruptionAlert {
  id: string;
  title: string;
  description: string;
  relatedLines: string[];
  severity: 'high' | 'medium';
}

export interface RouteDeparturesResult {
  originResolved: string;
  destinationResolved: string;
  fetchedAt: string;
  cached: boolean;
  departures: TripOption[];
  routeAlerts: DisruptionAlert[];
}

export interface StopSuggestion {
  id: string;
  name: string;
  place: string;
}

/**
 * Liefert aktuelles Datum/Uhrzeit und Offset in Europe/Vienna.
 */
export function getViennaTimeParts(date: Date = new Date()): {
  itdDate: string;
  itdTime: string;
  offsetIso: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Vienna',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'longOffset',
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hour = get('hour');
  if (hour === '24') hour = '00';
  const minute = get('minute');
  const rawOffset = get('timeZoneName'); // z. B. "GMT+01:00" oder "GMT+02:00"
  const offsetMatch = rawOffset.match(/([+-]\d{2}:\d{2})/);
  const offsetIso = offsetMatch ? offsetMatch[1] : '+01:00';

  return {
    itdDate: `${year}${month}${day}`,
    itdTime: `${hour}${minute}`,
    offsetIso,
  };
}

function toArray<T>(val: unknown): T[] {
  if (!val) return [];
  if (Array.isArray(val)) return val as T[];
  if (typeof val === 'object') return [val as T];
  return [];
}

function normalizeViennaQuery(raw: string): { type: 'stop' | 'any'; value: string } {
  const trimmed = raw.trim();
  // Falls bereits eine numerische Stop-ID oder stateless-ID übergeben wurde
  if (/^\d{5,}$/.test(trimmed) || trimmed.startsWith('at:')) {
    return { type: 'stop', value: trimmed };
  }
  // Für Wiener Haltestellen ohne Ortsangabe "Wien " voranstellen, damit EFA eindeutig in Wien sucht
  if (!/\bwien\b/i.test(trimmed)) {
    return { type: 'any', value: `Wien ${trimmed}` };
  }
  return { type: 'any', value: trimmed };
}

function classifyLine(number: string, product: string): LineBadge['category'] {
  const upper = number.toUpperCase().trim();
  const prod = product.toLowerCase();
  if (/^U[1-6]$/.test(upper) || prod.includes('u-bahn') || prod.includes('metro')) return 'metro';
  if (/^S\d+/.test(upper) || prod.includes('s-bahn')) return 'sbahn';
  if (
    prod.includes('straßenbahn') ||
    prod.includes('strassenbahn') ||
    prod.includes('tram') ||
    prod.includes('wlb') ||
    upper === 'WLB'
  ) {
    return 'tram';
  }
  if (prod.includes('bus') || /^\d+[AB]$/.test(upper) || /^N\d+/.test(upper)) return 'bus';
  if (prod.includes('zug') || prod.includes('rex') || prod.includes('rail') || prod.includes('cjx')) {
    return 'train';
  }
  if (/^([1-9]\d?|D|O)$/.test(upper)) return 'tram';
  return 'other';
}

function parseEfaPointTimestamp(
  dtObj: unknown,
  fallbackOffset: string
): { plannedMs: number | null; realtimeMs: number | null; displayTime: string; iso: string } {
  if (!dtObj) {
    return { plannedMs: null, realtimeMs: null, displayTime: '--:--', iso: '' };
  }

  // Fall 1: ISO-String (z. B. "2026-11-25T12:20:00" oder mit Zeitzone)
  if (typeof dtObj === 'string') {
    const hasTz = /[+-]\d{2}:\d{2}$|Z$/i.test(dtObj);
    const iso = hasTz ? dtObj : `${dtObj}${fallbackOffset}`;
    const ms = Date.parse(iso);
    const timeMatch = dtObj.match(/T(\d{2}:\d{2})/);
    return {
      plannedMs: Number.isNaN(ms) ? null : ms,
      realtimeMs: null,
      displayTime: timeMatch ? timeMatch[1] : '--:--',
      iso: Number.isNaN(ms) ? '' : new Date(ms).toISOString(),
    };
  }

  // Fall 2: Klassisches EFA-Objekt { date, time, rtDate, rtTime }
  if (typeof dtObj === 'object') {
    const d = dtObj as Record<string, unknown>;
    const parseDateAndTime = (dateStr?: unknown, timeStr?: unknown): number | null => {
      if (typeof dateStr !== 'string' || typeof timeStr !== 'string') return null;
      let yyyy = '';
      let mm = '';
      let dd = '';
      if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
        [dd, mm, yyyy] = dateStr.split('.');
      } else if (/^\d{8}$/.test(dateStr)) {
        yyyy = dateStr.slice(0, 4);
        mm = dateStr.slice(4, 6);
        dd = dateStr.slice(6, 8);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        [yyyy, mm, dd] = dateStr.split('-');
      } else {
        return null;
      }
      const cleanTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
      const ms = Date.parse(`${yyyy}-${mm}-${dd}T${cleanTime}${fallbackOffset}`);
      return Number.isNaN(ms) ? null : ms;
    };

    const plannedMs = parseDateAndTime(d.date, d.time);
    const realtimeMs = parseDateAndTime(d.rtDate || d.date, d.rtTime);
    const effectiveMs = realtimeMs ?? plannedMs;
    const rawDisplay =
      (typeof d.rtTime === 'string' && d.rtTime) ||
      (typeof d.time === 'string' && d.time) ||
      '--:--';

    return {
      plannedMs,
      realtimeMs,
      displayTime: rawDisplay.slice(0, 5),
      iso: effectiveMs ? new Date(effectiveMs).toISOString() : '',
    };
  }

  return { plannedMs: null, realtimeMs: null, displayTime: '--:--', iso: '' };
}

function parseDurationMinutes(rawDuration: unknown, depMs: number | null, arrMs: number | null): number {
  if (typeof rawDuration === 'number' && Number.isFinite(rawDuration)) {
    // rapidJSON liefert Sekunden, falls > 180 oft Sekunden
    return rawDuration > 240 ? Math.round(rawDuration / 60) : rawDuration;
  }
  if (typeof rawDuration === 'string') {
    const parts = rawDuration.split(':').map(Number);
    if (parts.length === 2 && parts.every((n) => !Number.isNaN(n))) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      return parts[0] * 60 + parts[1] + Math.round(parts[2] / 60);
    }
  }
  if (depMs && arrMs && arrMs >= depMs) {
    return Math.round((arrMs - depMs) / 60_000);
  }
  return 0;
}

function extractBestPointId(section: unknown): { id: string; name: string } | null {
  if (!section || typeof section !== 'object') return null;
  const sec = section as Record<string, unknown>;
  const pointsContainer = sec.points as Record<string, unknown> | unknown[] | undefined;
  if (!pointsContainer) return null;

  const rawPoints = Array.isArray(pointsContainer)
    ? pointsContainer
    : 'point' in pointsContainer
      ? toArray<Record<string, unknown>>(pointsContainer.point)
      : toArray<Record<string, unknown>>(pointsContainer);

  if (rawPoints.length === 0) return null;

  // Bevorzuge Punkte in Wien oder mit best="1"
  const sorted = [...rawPoints].sort((a, b) => {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const refA = (recA.ref as Record<string, unknown>) || {};
    const refB = (recB.ref as Record<string, unknown>) || {};
    const wienA =
      String(refA.place || recA.name || '').toLowerCase().includes('wien') ? 1 : 0;
    const wienB =
      String(refB.place || recB.name || '').toLowerCase().includes('wien') ? 1 : 0;
    if (wienA !== wienB) return wienB - wienA;
    const bestA = String(recA.best || '0') === '1' ? 1 : 0;
    const bestB = String(recB.best || '0') === '1' ? 1 : 0;
    return bestB - bestA;
  });

  const chosen = sorted[0] as Record<string, unknown>;
  const ref = (chosen.ref as Record<string, unknown>) || {};
  const id = String(chosen.stateless || ref.id || '').trim();
  const name = String(chosen.name || '').trim();
  return id ? { id, name } : null;
}

/**
 * Parst eine rohe EFA XML_TRIP_REQUEST2 JSON-Antwort in ein sauberes Dashboard-Format.
 */
export function parseEfaTripResponse(
  raw: Record<string, unknown>,
  nowMs: number = Date.now()
): {
  originResolved: string;
  destinationResolved: string;
  departures: TripOption[];
  routeAlerts: DisruptionAlert[];
} {
  const { offsetIso } = getViennaTimeParts(new Date(nowMs));

  const originCandidate = extractBestPointId(raw.origin);
  const destCandidate = extractBestPointId(raw.destination);

  const rawTripsContainer = raw.trips as Record<string, unknown> | unknown[] | undefined;
  const rawTrips = Array.isArray(rawTripsContainer)
    ? rawTripsContainer
    : rawTripsContainer && typeof rawTripsContainer === 'object' && 'trip' in rawTripsContainer
      ? toArray<Record<string, unknown>>(rawTripsContainer.trip)
      : [];

  const routeAlertsMap = new Map<string, DisruptionAlert>();
  const parsedTrips: Array<TripOption & { sortMs: number }> = [];

  rawTrips.forEach((tObj, idx) => {
    const trip = tObj as Record<string, unknown>;
    const rawLegsContainer = trip.legs as Record<string, unknown> | unknown[] | undefined;
    const rawLegs = Array.isArray(rawLegsContainer)
      ? rawLegsContainer
      : rawLegsContainer && typeof rawLegsContainer === 'object' && 'leg' in rawLegsContainer
        ? toArray<Record<string, unknown>>(rawLegsContainer.leg)
        : [];

    if (rawLegs.length === 0) return;

    const lines: LineBadge[] = [];
    const legsSummary: string[] = [];
    let firstDepPlannedMs: number | null = null;
    let firstDepRealtimeMs: number | null = null;
    let firstDepDisplay = '--:--';
    let firstDepIso = '';
    let lastArrDisplay = '--:--';
    let lastArrIso = '';
    let lastArrEffectiveMs: number | null = null;

    rawLegs.forEach((lObj, legIdx) => {
      const leg = lObj as Record<string, unknown>;
      const mode = (leg.mode as Record<string, unknown>) || (leg.transportation as Record<string, unknown>) || {};

      // Punkte des Abschnitts extrahieren
      let depPoint: Record<string, unknown> | undefined;
      let arrPoint: Record<string, unknown> | undefined;

      if (Array.isArray(leg.points) && leg.points.length >= 2) {
        depPoint = leg.points[0] as Record<string, unknown>;
        arrPoint = leg.points[leg.points.length - 1] as Record<string, unknown>;
      } else if (leg.points && typeof leg.points === 'object') {
        const ptsObj = leg.points as Record<string, unknown>;
        if (ptsObj.departure || ptsObj.arrival) {
          depPoint = ptsObj.departure as Record<string, unknown>;
          arrPoint = ptsObj.arrival as Record<string, unknown>;
        } else if (ptsObj.point) {
          const pArr = toArray<Record<string, unknown>>(ptsObj.point);
          depPoint = pArr[0];
          arrPoint = pArr[pArr.length - 1];
        }
      } else if (leg.origin || leg.destination) {
        depPoint = leg.origin as Record<string, unknown>;
        arrPoint = leg.destination as Record<string, unknown>;
      }

      const depParsed = parseEfaPointTimestamp(
        depPoint?.dateTime ?? depPoint?.departureTimeEstimated ?? depPoint?.departureTimePlanned,
        offsetIso
      );
      const arrParsed = parseEfaPointTimestamp(
        arrPoint?.dateTime ?? arrPoint?.arrivalTimeEstimated ?? arrPoint?.arrivalTimePlanned,
        offsetIso
      );

      // Falls realDateTime separat auf depPoint existiert (manche EFA-Dialekte)
      if (!depParsed.realtimeMs && depPoint?.realDateTime) {
        const rt = parseEfaPointTimestamp(depPoint.realDateTime, offsetIso);
        if (rt.plannedMs) {
          depParsed.realtimeMs = rt.plannedMs;
          depParsed.displayTime = rt.displayTime;
          depParsed.iso = rt.iso;
        }
      }

      if (legIdx === 0) {
        firstDepPlannedMs = depParsed.plannedMs;
        firstDepRealtimeMs = depParsed.realtimeMs;
        firstDepDisplay = depParsed.displayTime;
        firstDepIso = depParsed.iso;
      }
      if (legIdx === rawLegs.length - 1) {
        lastArrDisplay = arrParsed.displayTime;
        lastArrIso = arrParsed.iso;
        lastArrEffectiveMs = arrParsed.realtimeMs ?? arrParsed.plannedMs;
      }

      // Verkehrsmittel prüfen
      const rawLineNum = String(
        mode.number || mode.disassembledName || mode.symbol || ''
      ).trim();
      const rawProduct = String(
        mode.product || mode.name || (mode.product as Record<string, unknown>)?.name || ''
      ).trim();
      const modeType = String(mode.type ?? '');
      const modeCode = String(mode.code ?? '');
      const isWalk =
        modeType === '99' ||
        modeType === '98' ||
        modeType === '100' ||
        modeCode === '-1' ||
        (!rawLineNum && /fußweg|fussweg|footpath|walk|umstieg/i.test(rawProduct));

      if (!isWalk && (rawLineNum || rawProduct)) {
        const badgeNumber = rawLineNum || rawProduct;
        const direction = String(
          mode.destination || mode.dest || (mode.destination as Record<string, unknown>)?.name || ''
        ).trim();
        lines.push({
          number: badgeNumber,
          product: rawProduct || 'ÖPNV',
          direction,
          category: classifyLine(badgeNumber, rawProduct),
        });
        legsSummary.push(direction ? `${badgeNumber} → ${direction}` : badgeNumber);
      }

      // Eventuelle linienbezogene Störungsinfos direkt aus dem Leg übernehmen
      const infos = toArray<Record<string, unknown>>(
        (leg.infos as Record<string, unknown>)?.info ?? leg.infos
      );
      for (const info of infos) {
        const title = String(info.infoLinkText || info.subtitle || info.subject || '').trim();
        const desc = String(info.infoText || info.content || '').trim();
        if (title && !/aufzug|fahrtreppe|rolltreppe/i.test(title)) {
          const id = String(info.id || info.infoLinkURL || title);
          if (!routeAlertsMap.has(id)) {
            routeAlertsMap.set(id, {
              id,
              title,
              description: desc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
              relatedLines: rawLineNum ? [rawLineNum] : [],
              severity: 'medium',
            });
          }
        }
      }
    });

    const effectiveDepMs = firstDepRealtimeMs ?? firstDepPlannedMs;
    // Verbindungen ausblenden, die bereits vor mehr als 1 Minute abgefahren sind
    if (effectiveDepMs && effectiveDepMs < nowMs - 60_000) {
      return;
    }

    const countdownMinutes = effectiveDepMs
      ? Math.max(0, Math.round((effectiveDepMs - nowMs) / 60_000))
      : 0;

    const delayMinutes =
      firstDepRealtimeMs && firstDepPlannedMs
        ? Math.max(0, Math.round((firstDepRealtimeMs - firstDepPlannedMs) / 60_000))
        : 0;

    const durationMinutes = parseDurationMinutes(
      trip.duration ?? trip.publicDuration,
      effectiveDepMs,
      lastArrEffectiveMs
    );

    const explicitInterchange =
      trip.interchange !== undefined && trip.interchange !== null
        ? Number(trip.interchange)
        : trip.interchanges !== undefined
          ? Number(trip.interchanges)
          : NaN;

    const transfers = !Number.isNaN(explicitInterchange)
      ? explicitInterchange
      : Math.max(0, lines.length - 1);

    parsedTrips.push({
      id: String(trip.tripId || trip.idx || idx),
      departureTime: firstDepDisplay,
      arrivalTime: lastArrDisplay,
      departureIso: firstDepIso,
      arrivalIso: lastArrIso,
      countdownMinutes,
      durationMinutes,
      transfers,
      delayMinutes,
      isRealtime: Boolean(firstDepRealtimeMs),
      lines:
        lines.length > 0
          ? lines
          : [{ number: 'Fußweg', product: 'Fußweg', direction: '', category: 'other' }],
      legsSummary,
      sortMs: effectiveDepMs ?? nowMs + idx * 60_000,
    });
  });

  parsedTrips.sort((a, b) => a.sortMs - b.sortMs);

  // FR-1.3: Die nächsten 3 Abfahrtsmöglichkeiten zurückgeben
  const departures: TripOption[] = parsedTrips.slice(0, 3).map(({ sortMs: _s, ...rest }) => rest);

  return {
    originResolved: originCandidate?.name || '',
    destinationResolved: destCandidate?.name || '',
    departures,
    routeAlerts: Array.from(routeAlertsMap.values()),
  };
}

async function callTripEndpoint(params: URLSearchParams): Promise<Record<string, unknown>> {
  const url = `${WL_TRIP_URL}?${params.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Wiener Linien Routing-API Fehler: HTTP ${res.status}`);
    }
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * FR-1.2 & NFR-1.1: Fragt XML_TRIP_REQUEST2 mit 30-Sekunden-Backend-Cache ab.
 * Falls EFA zunächst mehrere Haltestellen-Kandidaten liefert, löst der Proxy automatisch
 * die beste Wiener Haltestelle auf.
 */
export async function fetchRouteDepartures(
  origin: string,
  destination: string,
  cache: TimedCache = apiCache,
  ttlMs: number = config.cacheTtlMs
): Promise<RouteDeparturesResult> {
  const cacheKey = `wl:trip:${origin.trim().toLowerCase()}->${destination.trim().toLowerCase()}`;

  const { data, cached } = await cache.getOrFetch(
    cacheKey,
    async () => {
      const now = new Date();
      const { itdDate, itdTime } = getViennaTimeParts(now);
      const normOrigin = normalizeViennaQuery(origin);
      const normDest = normalizeViennaQuery(destination);

      const buildParams = (
        oType: string,
        oVal: string,
        dType: string,
        dVal: string
      ): URLSearchParams =>
        new URLSearchParams({
          locationServerActive: '1',
          outputFormat: 'JSON',
          stateless: '1',
          coordOutputFormat: 'WGS84[DD.ddddd]',
          useRealtime: '1',
          calcNumberOfTrips: '6',
          itdTripDateTimeDepArr: 'dep',
          itdDate,
          itdTime,
          type_origin: oType,
          name_origin: oVal,
          type_destination: dType,
          name_destination: dVal,
        });

      let raw = await callTripEndpoint(
        buildParams(normOrigin.type, normOrigin.value, normDest.type, normDest.value)
      );

      let parsed = parseEfaTripResponse(raw, now.getTime());

      // Automatische Haltestellen-Auflösung, falls EFA beim ersten Versuch nur Kandidaten geliefert hat
      if (parsed.departures.length === 0) {
        const bestOrigin = extractBestPointId(raw.origin);
        const bestDest = extractBestPointId(raw.destination);
        if (bestOrigin?.id && bestDest?.id) {
          raw = await callTripEndpoint(
            buildParams('stop', bestOrigin.id, 'stop', bestDest.id)
          );
          parsed = parseEfaTripResponse(raw, now.getTime());
        }
      }

      return {
        originResolved: parsed.originResolved || origin.trim(),
        destinationResolved: parsed.destinationResolved || destination.trim(),
        fetchedAt: now.toISOString(),
        departures: parsed.departures,
        routeAlerts: parsed.routeAlerts,
      };
    },
    ttlMs
  );

  // Countdowns relativ zur aktuellen Sekunde frisch nachberechnen, falls aus dem 30s-Cache gelesen
  const nowMs = Date.now();
  const refreshedDepartures = data.departures.map((dep) => {
    if (!dep.departureIso) return dep;
    const depMs = Date.parse(dep.departureIso);
    if (Number.isNaN(depMs)) return dep;
    return {
      ...dep,
      countdownMinutes: Math.max(0, Math.round((depMs - nowMs) / 60_000)),
    };
  });

  return {
    ...data,
    departures: refreshedDepartures,
    cached,
  };
}

/**
 * FR-1.4 & NFR-1.1: Aktuelle Störungsmeldungen (trafficInfos) der Wiener Linien OGD API abrufen (30s gecacht).
 */
export function parseTrafficInfosResponse(raw: Record<string, unknown>): DisruptionAlert[] {
  const dataObj = (raw.data as Record<string, unknown>) || {};
  const list = toArray<Record<string, unknown>>(dataObj.trafficInfos);
  const deduped = new Map<string, DisruptionAlert>();

  for (const item of list) {
    const categoryId = Number(item.refTrafficInfoCategoryId ?? 0);
    const title = String(item.title || '').replace(/\s+/g, ' ').trim();
    const description = String(item.description || '').replace(/\s+/g, ' ').trim();
    const name = String(item.name || item.title || Math.random()).trim();

    // Kategorie 1 in Wiener Linien OGD sind Aufzugs-/Fahrtreppeninfos (ftazS_*); Fokus auf Linienstörungen (2 & 3)
    if (categoryId === 1 || /^f?taz/i.test(name) || /^aufzug\b/i.test(title)) {
      continue;
    }

    const relatedLines = toArray<string>(item.relatedLines).map((l) => String(l).trim());
    if (!title && !description) continue;

    // RBL-Kurztexte wiederholen sich oft pro Haltestelle mit identischem Titel -> sauber zusammenführen
    const dedupeKey = `${title.toLowerCase()}|${description.toLowerCase()}`;
    const existing = deduped.get(dedupeKey);
    if (existing) {
      for (const line of relatedLines) {
        if (!existing.relatedLines.includes(line)) {
          existing.relatedLines.push(line);
        }
      }
      continue;
    }

    deduped.set(dedupeKey, {
      id: name,
      title: title || 'Verkehrsinformation',
      description: description === title ? '' : description,
      relatedLines,
      severity: categoryId === 2 ? 'high' : 'medium',
    });
  }

  return Array.from(deduped.values());
}

export async function fetchTrafficDisruptions(
  cache: TimedCache = apiCache,
  ttlMs: number = config.cacheTtlMs
): Promise<{ alerts: DisruptionAlert[]; cached: boolean; fetchedAt: string }> {
  const { data, cached } = await cache.getOrFetch(
    'wl:trafficInfos',
    async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(WL_TRAFFIC_INFO_URL, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error(`Wiener Linien TrafficInfo HTTP ${res.status}`);
        }
        const raw = (await res.json()) as Record<string, unknown>;
        return {
          alerts: parseTrafficInfosResponse(raw),
          fetchedAt: new Date().toISOString(),
        };
      } finally {
        clearTimeout(timeout);
      }
    },
    ttlMs
  );

  return { ...data, cached };
}

/**
 * Haltestellen-Autocomplete über XML_STOPFINDER_REQUEST für komfortable Wiener Ortseingabe (FR-1.1).
 */
export async function searchViennaStops(
  query: string,
  cache: TimedCache = apiCache,
  ttlMs: number = config.cacheTtlMs
): Promise<StopSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const key = `wl:stops:${trimmed.toLowerCase()}`;
  const { data } = await cache.getOrFetch(
    key,
    async () => {
      const searchVal = /\bwien\b/i.test(trimmed) ? trimmed : `Wien ${trimmed}`;
      const params = new URLSearchParams({
        locationServerActive: '1',
        outputFormat: 'JSON',
        type_sf: 'any',
        anyObjFilter_sf: '2', // Bevorzuge ÖPNV-Haltestellen (Stops)
        name_sf: searchVal,
        coordOutputFormat: 'WGS84[DD.ddddd]',
      });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(`${WL_STOPFINDER_URL}?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return [];
        const raw = (await res.json()) as Record<string, unknown>;
        const sf = (raw.stopFinder as Record<string, unknown>) || {};
        const ptsContainer = sf.points as Record<string, unknown> | unknown[] | undefined;
        const pts = Array.isArray(ptsContainer)
          ? ptsContainer
          : ptsContainer && typeof ptsContainer === 'object' && 'point' in ptsContainer
            ? toArray<Record<string, unknown>>(ptsContainer.point)
            : [];

        const suggestions: StopSuggestion[] = [];
        const seen = new Set<string>();

        for (const p of pts) {
          const rec = p as Record<string, unknown>;
          const ref = (rec.ref as Record<string, unknown>) || {};
          const rawName = String(rec.name || '').trim();
          const place = String(ref.place || '').trim();
          const id = String(rec.stateless || ref.id || rawName).trim();

          if (!rawName) continue;
          // Fokus auf Wien & direkte Umgebung
          if (place && !/wien|schwechat/i.test(place) && !/wien/i.test(rawName)) {
            continue;
          }
          const cleanName = rawName
            .replace(/^Wien,\s*/i, 'Wien ')
            .replace(/^(Wien\s+)+/i, 'Wien ')
            .replace(/""/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          const dedupeKey = cleanName.toLowerCase();
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);

          suggestions.push({
            id,
            name: cleanName,
            place: place || 'Wien',
          });
          if (suggestions.length >= 8) break;
        }
        return suggestions;
      } catch {
        return [];
      } finally {
        clearTimeout(timeout);
      }
    },
    ttlMs
  );

  return data;
}
