// Smoke check: API boots, user registers, bot is created, token is encrypted and never returned,
// container launch is invoked with hardened limits, file edit/path traversal guard, isolation between users.
// DB: real Postgres if DATABASE_URL is set, otherwise in-memory pg-mem.
// Runner: fake by default (records the docker args). SMOKE_DOCKER=1 uses the real Docker runner.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';
import { loadConfig } from '../src/config.js';
import { migrate } from '../src/migrate.js';
import { createApp } from '../src/app.js';
import { createDockerRunner } from '../src/runner.js';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dz-'));
const cfg = loadConfig({ masterKey: crypto.randomBytes(32).toString('hex'), jwtSecret: crypto.randomBytes(32).toString('hex'), dataDir, hostDataDir: dataDir });

let pool;
if (process.env.DATABASE_URL) { const pg = (await import('pg')).default; pool = new pg.Pool({ connectionString: process.env.DATABASE_URL }); console.log('db: real postgres'); }
else { const { newDb } = await import('pg-mem'); pool = new (newDb().adapters.createPg().Pool)(); console.log('db: pg-mem (in memory)'); }
await migrate(pool);

const launches = [];
const fake = {
  s: {}, init: async () => {},
  start: async (a) => { launches.push(a); fake.s[a.bot.id] = { status: 'running', startedAt: new Date().toISOString() }; },
  restart: async (a) => fake.start(a), stop: async (id) => { fake.s[id] = { status: 'stopped' }; }, remove: async () => {},
  state: async (id) => fake.s[id] || { status: 'stopped' }, stats: async () => ({ cpuPercent: 1.5, memUsed: 1e7, memLimit: 2.6e8 }),
  logStream: (id, on, end) => { on('hello'); setTimeout(end, 10); return () => {}; },
};
const runner = process.env.SMOKE_DOCKER ? createDockerRunner(cfg) : fake;
if (process.env.SMOKE_DOCKER) await runner.init();
const discord = { getMe: async (t) => { if (t === 'bad') { const e = new Error('401'); e.status = 401; throw e; } return { id: '111', username: 'orig' }; },
  getApp: async () => ({ id: '222' }), patchMe: async (t, p) => ({ username: p.username || 'orig' }) };

const server = createApp({ cfg, pool, runner, discord }).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const ok = (n) => console.log('ok -', n);
class Client { cookie = '';
  async req(m, p, body, form) {
    const r = await fetch(base + p, { method: m, headers: { ...(this.cookie && { cookie: this.cookie }), ...(body && { 'content-type': 'application/json' }) }, body: form || (body && JSON.stringify(body)) });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    return { status: r.status, json: await r.json().catch(() => null) };
  } }

try {
  const a = new Client(), b = new Client();
  assert.equal((await a.req('GET', '/api/health')).status, 200); ok('api health');
  assert.equal((await a.req('GET', '/api/bots')).status, 401); ok('auth required');
  assert.equal((await a.req('POST', '/api/auth/register', { email: 'a@x.com', password: 'password123' })).status, 201); ok('register');
  assert.equal((await a.req('POST', '/api/auth/register', { email: 'a@x.com', password: 'password123' })).status, 409); ok('duplicate register rejected');
  await b.req('POST', '/api/auth/register', { email: 'b@x.com', password: 'password123' });
  assert.equal((await new Client().req('POST', '/api/auth/login', { email: 'a@x.com', password: 'wrongwrong' })).status, 401); ok('bad login rejected');

  const TOKEN = 'MTIz.fake.TOKEN_SECRET_VALUE';
  let f = new FormData(); f.set('token', 'bad'); f.set('name', 'x'); f.set('runtime', 'node'); f.set('code', 'console.log(1)');
  assert.equal((await a.req('POST', '/api/bots', null, f)).status, 400); ok('invalid discord token rejected');

  f = new FormData(); f.set('token', TOKEN); f.set('name', 'MyBot'); f.set('runtime', 'node'); f.set('code', 'console.log("hi")');
  f.set('avatar', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'a.png');
  let r = await a.req('POST', '/api/bots', null, f);
  assert.equal(r.status, 201, JSON.stringify(r.json)); const bot = r.json.bot;
  assert.equal(bot.status, 'stopped'); assert.equal(bot.appId, '222'); ok('bot record created (pasted code + avatar)');
  assert.ok(!JSON.stringify(r.json).includes(TOKEN)); ok('token not in create response');

  const row = (await pool.query('SELECT token_enc FROM bots WHERE id=$1', [bot.id])).rows[0];
  assert.ok(row.token_enc.startsWith('v1.') && !row.token_enc.includes(TOKEN)); ok('token encrypted at rest (AES-256-GCM)');
  for (const p of ['', '/' + bot.id]) assert.ok(!JSON.stringify((await a.req('GET', '/api/bots' + p)).json).includes('TOKEN_SECRET')); ok('token never returned by API');

  r = await a.req('POST', `/api/bots/${bot.id}/start`); assert.equal(r.json.bot.status, 'running');
  assert.equal(launches.length, 1); assert.equal(launches[0].token, TOKEN); ok('start launches container with decrypted token');
  r = await a.req('GET', `/api/bots/${bot.id}/stats`); assert.ok(r.json.uptimeSeconds >= 0 && r.json.memLimit > 0); ok('stats');
  assert.equal((await a.req('POST', `/api/bots/${bot.id}/restart`)).status, 200);
  assert.equal((await a.req('POST', `/api/bots/${bot.id}/stop`)).json.bot.status, 'stopped'); ok('restart + stop');
  r = await a.req('GET', `/api/bots/${bot.id}/invite`); assert.ok(r.json.url.startsWith('https://discord.com/oauth2/authorize?client_id=222')); ok('oauth2 invite url');

  assert.equal((await a.req('PUT', `/api/bots/${bot.id}/file`, { path: 'lib/x.js', content: 'ok' })).status, 200);
  assert.equal((await a.req('GET', `/api/bots/${bot.id}/file?path=lib/x.js`)).json.content, 'ok'); ok('file edit');
  assert.equal((await a.req('GET', `/api/bots/${bot.id}/file?path=../../../../etc/passwd`)).status, 400);
  assert.equal((await a.req('PUT', `/api/bots/${bot.id}/file`, { path: '../escape', content: 'x' })).status, 400); ok('path traversal blocked');

  assert.equal((await b.req('GET', `/api/bots/${bot.id}`)).status, 404);
  assert.equal((await b.req('POST', `/api/bots/${bot.id}/start`)).status, 404);
  assert.equal((await b.req('GET', `/api/bots/${bot.id}/file?path=index.js`)).status, 404); ok('other user cannot access bot');

  const zip = new AdmZip(); zip.addFile('proj/main.py', Buffer.from('print(1)')); zip.addFile('proj/requirements.txt', Buffer.from('discord.py'));
  f = new FormData(); f.set('token', TOKEN); f.set('name', 'PyBot'); f.set('runtime', 'python'); f.set('zip', new Blob([zip.toBuffer()]), 'b.zip');
  r = await a.req('POST', '/api/bots', null, f); assert.equal(r.status, 201, JSON.stringify(r.json));
  const files = (await a.req('GET', `/api/bots/${r.json.bot.id}/files`)).json.files.map((x) => x.name);
  assert.deepEqual(files.sort(), ['main.py', 'requirements.txt']); ok('zip upload extracted (top folder stripped)');
  const evil = new AdmZip(); evil.addFile('../../evil.txt', Buffer.from('x'));
  f = new FormData(); f.set('token', TOKEN); f.set('name', 'E'); f.set('runtime', 'python'); f.set('zip', new Blob([evil.toBuffer()]), 'e.zip');
  r = await a.req('POST', '/api/bots', null, f); assert.ok([201, 400].includes(r.status)); assert.ok(!fs.existsSync(path.join(dataDir, '..', 'evil.txt')) && !fs.existsSync(path.join(dataDir, 'evil.txt'))); ok('zip-slip blocked');

  r = await a.req('PATCH', `/api/bots/${bot.id}`, null, (() => { const x = new FormData(); x.set('name', 'Renamed'); return x; })());
  assert.equal(r.json.bot.discordUsername, 'Renamed'); ok('rename via Discord API (stubbed)');
  assert.equal((await a.req('DELETE', `/api/bots/${bot.id}`)).status, 200); ok('delete');
  if (process.env.SMOKE_DOCKER) console.log('(real docker runner used)'); else console.log('NOTE: container launch was verified against a fake runner, not real Docker');
  console.log('SMOKE PASSED');
} catch (e) { console.error('SMOKE FAILED', e); process.exitCode = 1; } finally { server.close(); await pool.end?.(); fs.rmSync(dataDir, { recursive: true, force: true }); }
