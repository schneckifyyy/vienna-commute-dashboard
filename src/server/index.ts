import { config } from './config.js';
import { initDatabase } from './db.js';
import { createApp } from './app.js';
import { startCleanupJob } from './jobs/cleanup.js';

const db = initDatabase(config);
const cleanupTask = startCleanupJob(db);
const app = createApp(db, config);

const server = app.listen(config.port, () => {
  console.log(
    `[Wien Commute Dashboard] Server läuft auf http://localhost:${config.port} (${config.nodeEnv})`
  );
  console.log(`[SQLite] Datenbank aktiv unter: ${config.dbPath}`);
});

function shutdown(signal: string) {
  console.log(`\n[${signal}] Fahre Server kontrolliert herunter...`);
  cleanupTask.stop();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
