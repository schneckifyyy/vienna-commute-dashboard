import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import { api } from './lib/apiClient';
import {
  DisruptionAlert,
  RouteDeparturesPayload,
  SavedRoute,
  UserInfo,
  ViennaWeatherData,
} from './types';
import { Header } from './components/Header';
import { DisruptionBanner } from './components/DisruptionBanner';
import { WeatherTile } from './components/WeatherTile';
import { RouteTile } from './components/RouteTile';
import { AddRouteTile } from './components/AddRouteTile';
import { NotesTile } from './components/NotesTile';
import { AdminLoginModal, AuthHeroTile } from './components/AuthHeroTile';

export const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [maxRoutes, setMaxRoutes] = useState<number | null>(null);

  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [departuresMap, setDeparturesMap] = useState<Record<number, RouteDeparturesPayload>>({});
  const [routesLoading, setRoutesLoading] = useState(false);

  const [weather, setWeather] = useState<ViennaWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [networkAlerts, setNetworkAlerts] = useState<DisruptionAlert[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const fetchPublicData = useCallback(async () => {
    const [weatherRes, disruptionRes] = await Promise.allSettled([
      api.getWeather(),
      api.getDisruptions(),
    ]);

    if (weatherRes.status === 'fulfilled') {
      setWeather(weatherRes.value);
      setWeatherError(null);
    } else {
      setWeatherError('Wetterdaten momentan nicht abrufbar.');
    }
    setWeatherLoading(false);

    if (disruptionRes.status === 'fulfilled') {
      setNetworkAlerts(disruptionRes.value.alerts);
    }
  }, []);

  const fetchUserRoutesAndDepartures = useCallback(async () => {
    setRoutesLoading(true);
    try {
      const { routes: loadedRoutes, maxRoutes: limit } = await api.getRoutes();
      setRoutes(loadedRoutes);
      setMaxRoutes(limit);

      if (loadedRoutes.length > 0) {
        const depRes = await api.getAllDepartures();
        const nextMap: Record<number, RouteDeparturesPayload> = {};
        for (const item of depRes.results) {
          nextMap[item.routeId] = item;
        }
        setDeparturesMap(nextMap);
      } else {
        setDeparturesMap({});
      }
    } catch (err) {
      if (err instanceof Error && /nicht angemeldet|sitzung|token/i.test(err.message)) {
        setUser(null);
        setRoutes([]);
        setDeparturesMap({});
      }
    } finally {
      setRoutesLoading(false);
    }
  }, []);

  // Initiales Laden von Session + Wetter + Störungen
  useEffect(() => {
    (async () => {
      try {
        const [meRes] = await Promise.all([api.getMe(), fetchPublicData()]);
        if (meRes.authenticated && meRes.user) {
          setUser(meRes.user);
          setMaxRoutes(meRes.maxRoutes ?? null);
        }
      } catch {
        // Unangemeldet fortfahren
      } finally {
        setAuthChecked(true);
      }
    })();
  }, [fetchPublicData]);

  // Sobald ein User aktiv ist, dessen gespeicherte Routen laden
  useEffect(() => {
    if (user) {
      fetchUserRoutesAndDepartures();
    } else {
      setRoutes([]);
      setDeparturesMap({});
    }
  }, [user, fetchUserRoutesAndDepartures]);

  // Automatisches Polling alle 30 Sekunden (passend zum 30s Backend-Cache NFR-1.1)
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      fetchPublicData();
      if (user) {
        api
          .getAllDepartures()
          .then((depRes) => {
            const nextMap: Record<number, RouteDeparturesPayload> = {};
            for (const item of depRes.results) {
              nextMap[item.routeId] = item;
            }
            setDeparturesMap(nextMap);
          })
          .catch(() => {});
      }
    }, 30_000);

    return () => clearInterval(interval);
  }, [user, fetchPublicData]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        fetchPublicData(),
        user ? fetchUserRoutesAndDepartures() : Promise.resolve(),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStartGuest = async (website: string) => {
    const res = await api.startGuestSession(website);
    if (res.user) {
      setUser(res.user);
      setMaxRoutes(res.maxRoutes ?? 5);
    }
  };

  const handleLoginAdmin = async (username: string, password: string, website: string) => {
    const res = await api.loginAdmin(username, password, website);
    if (res.user) {
      setUser(res.user);
      setMaxRoutes(null);
    }
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setRoutes([]);
    setDeparturesMap({});
  };

  const handleAddRoute = async (
    label: string,
    origin: string,
    destination: string,
    website: string
  ) => {
    const { route } = await api.createRoute(label, origin, destination, website);
    setRoutes((prev) => [...prev, route]);

    // Direkt Echtzeit-Abfahrten für alle Routen aktualisieren
    const depRes = await api.getAllDepartures();
    const nextMap: Record<number, RouteDeparturesPayload> = {};
    for (const item of depRes.results) {
      nextMap[item.routeId] = item;
    }
    setDeparturesMap(nextMap);
  };

  const handleDeleteRoute = async (id: number) => {
    await api.deleteRoute(id);
    setRoutes((prev) => prev.filter((r) => r.id !== id));
    setDeparturesMap((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  // Alle genutzten Linien & kombinierten Störungsmeldungen ermitteln
  const { combinedAlerts, userLines } = useMemo(() => {
    const lines = new Set<string>();
    const map = new Map<string, DisruptionAlert>();

    for (const a of networkAlerts) {
      map.set(a.id, a);
    }

    Object.values(departuresMap).forEach((payload) => {
      payload.departures.forEach((dep) => {
        dep.lines.forEach((l) => lines.add(l.number.toUpperCase()));
      });
      payload.routeAlerts.forEach((ra) => {
        if (!map.has(ra.id)) {
          map.set(ra.id, ra);
        }
      });
    });

    return {
      combinedAlerts: Array.from(map.values()),
      userLines: lines,
    };
  }, [networkAlerts, departuresMap]);

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        user={user}
        routeCount={routes.length}
        maxRoutes={maxRoutes}
        isRefreshing={isRefreshing}
        onRefresh={handleManualRefresh}
        onLogout={handleLogout}
        onOpenAdminLogin={() => setAdminModalOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-4">
        {/* FR-1.4: Visuelles Störungs-Warnbanner */}
        <DisruptionBanner alerts={combinedAlerts} userLines={userLines} />

        {/* Responsives Bento-Grid Layout (Mobile-First, Dark Mode) */}
        {!authChecked ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-pulse">
            <div className="lg:col-span-8 h-72 rounded-2xl bg-zinc-900/80 border border-zinc-800" />
            <div className="lg:col-span-4 h-72 rounded-2xl bg-zinc-900/80 border border-zinc-800" />
          </div>
        ) : !user ? (
          <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-4">
            <div className="md:col-span-6 lg:col-span-8">
              <AuthHeroTile
                onStartGuest={handleStartGuest}
                onLoginAdmin={handleLoginAdmin}
              />
            </div>

            <div className="md:col-span-3 lg:col-span-4">
              <WeatherTile
                weather={weather}
                loading={weatherLoading}
                error={weatherError}
              />
            </div>

            <div className="md:col-span-3 lg:col-span-12">
              <NotesTile />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-4">
            {/* Linke/obere Hauptspalte: Gespeicherte Routen */}
            <div className="md:col-span-6 lg:col-span-8 space-y-4">
              {routes.length === 0 && !routesLoading ? (
                <div className="rounded-2xl bg-zinc-900/70 border border-dashed border-zinc-700/80 p-7 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-center mx-auto mb-3">
                    <Compass className="w-6 h-6 text-red-400" aria-hidden="true" />
                  </div>
                  <h2 className="text-base font-bold text-zinc-100">
                    Noch keine Route gespeichert
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-md mx-auto">
                    Lege gleich unten deine erste Wiener ÖPNV-Verbindung an (z.&nbsp;B.{' '}
                    <span className="text-zinc-200 font-medium">Praterstern → Karlsplatz</span>),
                    um Echtzeit-Abfahrten im Bento-Grid zu sehen.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {routes.map((route) => (
                    <RouteTile
                      key={route.id}
                      route={route}
                      payload={departuresMap[route.id]}
                      loading={routesLoading}
                      onDelete={handleDeleteRoute}
                    />
                  ))}
                </div>
              )}

              {/* Neue Route anlegen */}
              <AddRouteTile
                routeCount={routes.length}
                maxRoutes={maxRoutes}
                onAddRoute={handleAddRoute}
              />
            </div>

            {/* Rechte Seitenspalte im Bento-Grid: Wiener Wetter & Client-Notizen */}
            <div className="md:col-span-6 lg:col-span-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 content-start">
              <WeatherTile
                weather={weather}
                loading={weatherLoading}
                error={weatherError}
              />
              <NotesTile />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-900/90 py-4 px-4 sm:px-6 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            Wien Commute &amp; Morning Dashboard · DSGVO-konform ohne Tracking &amp; externe Fonts
          </span>
          <span>
            Datenquellen: Stadt Wien – data.wien.gv.at (Wiener Linien OGD) &amp; Open-Meteo
          </span>
        </div>
      </footer>

      <AdminLoginModal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        onLoginAdmin={handleLoginAdmin}
      />
    </div>
  );
};
