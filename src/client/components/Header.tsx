import React, { useEffect, useState } from 'react';
import { Clock, LogOut, RefreshCw, ShieldCheck, Sparkles, TrainFront, UserCheck } from 'lucide-react';
import { UserInfo } from '../types';

interface HeaderProps {
  user: UserInfo | null;
  routeCount: number;
  maxRoutes: number | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  onLogout: () => void;
  onOpenAdminLogin: () => void;
}

function formatRemainingTime(expiresAtSec: number | null, nowMs: number): string {
  if (!expiresAtSec) return '';
  const diffSec = Math.max(0, expiresAtSec - Math.floor(nowMs / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  routeCount,
  maxRoutes,
  isRefreshing,
  onRefresh,
  onLogout,
  onOpenAdminLogin,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const viennaTime = new Intl.DateTimeFormat('de-AT', {
    timeZone: 'Europe/Vienna',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);

  const viennaDate = new Intl.DateTimeFormat('de-AT', {
    timeZone: 'Europe/Vienna',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(now);

  return (
    <header className="w-full border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        {/* Branding */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E20A16] to-red-700 flex items-center justify-center shadow-lg shadow-red-950/50 border border-red-400/25 shrink-0">
            <TrainFront className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-zinc-50">
                Wien Commute
              </h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-400 border border-zinc-800">
                OGD Live
              </span>
            </div>
            <p className="text-xs text-zinc-400 hidden xs:block">
              Echtzeit-ÖPNV Wiener Linien &amp; Morning Dashboard
            </p>
          </div>
        </div>

        {/* Rechte Aktionsleiste: Wiener Uhrzeit, Refresh & Account-Status */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs sm:text-sm text-zinc-200 tabular-nums"
            title="Aktuelle Ortszeit in Wien"
          >
            <Clock className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
            <span className="text-zinc-400 hidden md:inline">{viennaDate} ·</span>
            <span className="font-semibold">{viennaTime}</span>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Echtzeitdaten jetzt aktualisieren"
            title="Echtzeitdaten aktualisieren (30s Backend-Cache)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-red-400' : 'text-zinc-400'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Aktualisieren</span>
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              {user.isTemp ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="font-medium">Gast</span>
                  <span className="text-amber-300/80 hidden sm:inline tabular-nums">
                    · {formatRemainingTime(user.expiresAt, now.getTime())}
                  </span>
                  {maxRoutes !== null && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[11px] font-semibold tabular-nums">
                      {routeCount}/{maxRoutes}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="font-medium">{user.username}</span>
                </div>
              )}

              {user.isTemp && (
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 transition cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                  Admin
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                aria-label="Sitzung abmelden"
                title="Abmelden"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-red-950/60 hover:border-red-800/60 border border-zinc-800 text-xs text-zinc-300 hover:text-red-200 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Abmelden</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 transition cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
              <span>Admin-Login</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
