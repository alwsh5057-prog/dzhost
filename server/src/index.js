import pg from 'pg';
import fs from 'node:fs';
import { loadConfig } from './config.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import { createDockerRunner, createDisabledRunner } from './runner.js';
import { discord } from './discord.js';
import { decrypt } from './crypto.js';

const cfg = loadConfig();
const pool = new pg.Pool({ connectionString: cfg.databaseUrl, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined });
await migrate(pool);
fs.mkdirSync(cfg.dataDir, { recursive: true });
const runner = process.env.RUNNER === 'disabled' ? createDisabledRunner() : createDockerRunner(cfg);
await runner.init();

// 24/7: after a platform/host restart, bring back every bot the user left "running".
// (Docker's unless-stopped policy handles crashes; this handles missing containers.)
const { rows } = await pool.query("SELECT * FROM bots WHERE desired_state='running'");
for (const b of runner.disabled ? [] : rows) {
  const st = await runner.state(b.id);
  if (st.status === 'stopped') {
    runner.start({ bot: b, token: decrypt(b.token_enc, cfg.masterKey, b.id), codeDir: `${cfg.hostDataDir}/users/${b.user_id}/bots/${b.id}/code` })
      .then(() => console.log('restored', b.id)).catch((e) => console.error('restore failed', b.id, e.message));
  }
}
createApp({ cfg, pool, runner, discord }).listen(cfg.port, '0.0.0.0', () => console.log('DZ HOST api on', cfg.port));
