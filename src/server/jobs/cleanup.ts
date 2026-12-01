import cron, { ScheduledTask } from 'node-cron';
import { cleanupExpiredTempUsers, DbInstance } from '../db.js';

/**
 * FR-4.1: Stündlicher Hintergrund-Job (Cronjob), der abgelaufene Temp-Accounts
 * samt zugehörigen Routen (ON DELETE CASCADE) aus der SQLite-Datenbank entfernt.
 */
export function startCleanupJob(db: DbInstance): ScheduledTask {
  // Direkt beim Serverstart einmalig aufräumen
  try {
    const initialDeleted = cleanupExpiredTempUsers(db);
    if (initialDeleted > 0) {
      console.log(`[Cleanup] ${initialDeleted} abgelaufene Gast-Account(s) beim Start entfernt.`);
    }
  } catch (err) {
    console.error('[Cleanup] Fehler beim initialen Bereinigen:', err);
  }

  // Jede volle Stunde ausführen ("0 * * * *")
  const task = cron.schedule('0 * * * *', () => {
    try {
      const deleted = cleanupExpiredTempUsers(db);
      if (deleted > 0) {
        console.log(`[Cleanup] ${deleted} abgelaufene Gast-Account(s) stündlich bereinigt.`);
      }
    } catch (err) {
      console.error('[Cleanup] Fehler im stündlichen Cronjob:', err);
    }
  });

  return task;
}
