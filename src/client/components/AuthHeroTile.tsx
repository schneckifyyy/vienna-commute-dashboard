import React, { useState } from 'react';
import { ArrowRight, Clock, Lock, ShieldCheck, Sparkles, Train, X } from 'lucide-react';

interface AuthHeroTileProps {
  onStartGuest: (website: string) => Promise<void>;
  onLoginAdmin: (username: string, password: string, website: string) => Promise<void>;
}

/**
 * FR-3.1, FR-3.2 & FR-4.3: Hero-Kachel für unangemeldete Besucher (1-Klick 24h-Gast-Account
 * zum Live-Testen + permanenter Admin-Login mit unsichtbarem Honeypot-Schutz).
 */
export const AuthHeroTile: React.FC<AuthHeroTileProps> = ({
  onStartGuest,
  onLoginAdmin,
}) => {
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestWebsite, setGuestWebsite] = useState('');
  const [showAdminForm, setShowAdminForm] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [adminWebsite, setAdminWebsite] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGuestLoading(true);
    try {
      await onStartGuest(guestWebsite);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gast-Modus konnte nicht gestartet werden.');
    } finally {
      setGuestLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAdminLoading(true);
    try {
      await onLoginAdmin(username, password, adminWebsite);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setAdminLoading(false);
    }
  };

  return (
    <section
      aria-label="Willkommen & Sitzungsauswahl"
      className="rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900/95 to-red-950/25 border border-zinc-800 p-6 sm:p-7 shadow-xl shadow-black/30 flex flex-col justify-between"
    >
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/25 text-xs font-medium text-red-200 mb-4">
          <Sparkles className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
          <span>Live-Portfolio Demo &amp; Tägliches Wiener ÖPNV-Dashboard</span>
        </div>

        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-50 leading-tight">
          Deine Wiener Linien Verbindungen &amp; Wetter auf einen Blick.
        </h2>

        <p className="text-sm text-zinc-300 mt-3 max-w-2xl leading-relaxed">
          Speichere deine persönlichen <strong>„Von → Nach“-Routen</strong> in Wien (z.&nbsp;B.{' '}
          <em>Praterstern → Karlsplatz</em> oder <em>Stephansplatz → Taborstraße</em>) und erhalte
          in Echtzeit die nächsten 3 Abfahrten inklusive Linien, Umstiegen, Fahrzeit und
          Minuten-Countdown.
        </p>

        {/* Feature-Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-5">
          <div className="rounded-xl bg-zinc-950/65 border border-zinc-800/80 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-100">
              <Train className="w-4 h-4 text-red-400" aria-hidden="true" />
              <span>OGD Echtzeit-Routing</span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-1">
              Direkte Abfrage über `XML_TRIP_REQUEST2` mit 30s High-Speed-Cache.
            </p>
          </div>

          <div className="rounded-xl bg-zinc-950/65 border border-zinc-800/80 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-100">
              <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>24h Gast-Sandbox</span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-1">
              Bis zu 5 eigene Routen ohne Registrierung testen – automatisches DB-Cleanup.
            </p>
          </div>

          <div className="rounded-xl bg-zinc-950/65 border border-zinc-800/80 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-100">
              <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>100 % DSGVO-konform</span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-1">
              Kein Tracking, keine externen Fonts, HTTP-Only Session-Cookies.
            </p>
          </div>
        </div>
      </div>

      {/* Aktionsbereich */}
      <div className="mt-6 pt-5 border-t border-zinc-800/80">
        {error && (
          <div className="mb-4 rounded-xl bg-red-950/50 border border-red-800/60 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {!showAdminForm ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <form onSubmit={handleGuestSubmit} className="flex-1 sm:flex-initial">
              {/* FR-4.3: Unsichtbares Honeypot-Feld */}
              <div className="hp-trap" aria-hidden="true">
                <label htmlFor="guest-hp-website">Website nicht ausfüllen</label>
                <input
                  id="guest-hp-website"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={guestWebsite}
                  onChange={(e) => setGuestWebsite(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={guestLoading}
                className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[#E20A16] hover:bg-red-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-red-950/50 transition cursor-pointer disabled:opacity-50"
              >
                <span>
                  {guestLoading ? 'Starte Gast-Sitzung…' : '24h Gast-Account mit 1 Klick starten'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setShowAdminForm(true);
                setError(null);
              }}
              className="px-4 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs sm:text-sm font-semibold text-zinc-200 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Lock className="w-4 h-4 text-zinc-400" aria-hidden="true" />
              <span>Permanenter Admin-Login</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleAdminSubmit} className="space-y-3 max-w-md">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">Permanenter Admin-Account</h3>
              <button
                type="button"
                onClick={() => {
                  setShowAdminForm(false);
                  setError(null);
                }}
                className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Zurück zur Gast-Auswahl
              </button>
            </div>

            {/* FR-4.3: Unsichtbares Honeypot-Feld */}
            <div className="hp-trap" aria-hidden="true">
              <label htmlFor="admin-hp-website">Website nicht ausfüllen</label>
              <input
                id="admin-hp-website"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={adminWebsite}
                onChange={(e) => setAdminWebsite(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="admin-user" className="block text-xs text-zinc-400 mb-1">
                  Benutzername
                </label>
                <input
                  id="admin-user"
                  name="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-red-500/70 focus:outline-none text-sm text-zinc-100"
                />
              </div>
              <div>
                <label htmlFor="admin-pass" className="block text-xs text-zinc-400 mb-1">
                  Passwort
                </label>
                <input
                  id="admin-pass"
                  name="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-red-500/70 focus:outline-none text-sm text-zinc-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={adminLoading}
              className="px-5 py-2.5 rounded-xl bg-[#E20A16] hover:bg-red-600 text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50"
            >
              {adminLoading ? 'Prüfe Zugangsdaten…' : 'Anmelden'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

interface AdminLoginModalProps {
  open: boolean;
  onClose: () => void;
  onLoginAdmin: (username: string, password: string, website: string) => Promise<void>;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  onClose,
  onLoginAdmin,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [website, setWebsite] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onLoginAdmin(username, password, website);
      setUsername('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-admin-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-800 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 id="modal-admin-title" className="text-base font-bold text-zinc-100">
            Permanenter Admin-Login
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dialog schließen"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="hp-trap" aria-hidden="true">
            <label htmlFor="modal-hp-website">Website leer lassen</label>
            <input
              id="modal-hp-website"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="modal-admin-user" className="block text-xs font-medium text-zinc-300 mb-1">
              Benutzername
            </label>
            <input
              id="modal-admin-user"
              name="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-red-500/70 focus:outline-none text-sm text-zinc-100"
            />
          </div>

          <div>
            <label htmlFor="modal-admin-pass" className="block text-xs font-medium text-zinc-300 mb-1">
              Passwort
            </label>
            <input
              id="modal-admin-pass"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-red-500/70 focus:outline-none text-sm text-zinc-100"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-950/50 border border-red-800/60 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-[#E20A16] hover:bg-red-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Anmelden…' : 'Anmelden'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
