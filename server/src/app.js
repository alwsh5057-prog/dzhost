import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { encrypt, decrypt } from './crypto.js';
import { inviteUrl } from './discord.js';
import * as F from './files.js';
import * as AI from './ai.js';

const id = () => crypto.randomUUID();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_ENTRY = { node: 'index.js', python: 'main.py' };

// Public shape of a bot. The token is never part of it.
const pub = (b, st) => ({
  id: b.id, name: b.name, runtime: b.runtime, entryFile: b.entry_file, hasAvatar: b.has_avatar,
  discordUsername: b.discord_username, appId: b.discord_app_id, desiredState: b.desired_state,
  status: st?.status || 'stopped', startedAt: st?.startedAt || null, oomKilled: !!st?.oomKilled,
  createdAt: b.created_at,
});

const ADMIN_EMAIL = () => String(process.env.ADMIN_EMAIL || 'alwsh5057@gmail.com').trim().toLowerCase();
export const isAdminEmail = (email) => String(email || '').toLowerCase() === ADMIN_EMAIL();

export function createApp({ cfg, pool, runner, discord }) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json({ limit: '3mb' }));
  app.use(cookieParser());
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: cfg.maxUploadMb * 1024 * 1024, files: 2 } });
  const quota = cfg.bot.diskMb * 1024 * 1024;

  const botRoot = (b) => path.join(cfg.dataDir, 'users', b.user_id, 'bots', b.id);
  const codeDir = (b) => path.join(botRoot(b), 'code');
  const hostCodeDir = (b) => path.join(cfg.hostDataDir, 'users', b.user_id, 'bots', b.id, 'code');
  const chown = (p) => { try { fs.chownSync(p, cfg.bot.uid, cfg.bot.uid); } catch { /* not root: fine */ } };
  const chownTree = (p) => { try { for (const d of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, d.name); chown(q); if (d.isDirectory()) chownTree(q); } chown(p); } catch { /* ignore */ } };

  const log = (kind, user, extra = {}) => pool.query(
    'INSERT INTO activity (id,kind,user_id,email,bot_name,detail) VALUES ($1,$2,$3,$4,$5,$6)',
    [id(), kind, user.id, user.email, extra.bot || null, extra.detail || null]).catch((e) => console.error('activity log', e.message));

  // ---- auth ----
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
  const setCookie = (res, userId) => res.cookie('dz_session', jwt.sign({ sub: userId }, cfg.jwtSecret, { expiresIn: '7d' }), {
    httpOnly: true, sameSite: 'lax', secure: cfg.cookieSecure, maxAge: 7 * 864e5 });
  const auth = wrap(async (req, res, next) => {
    try {
      const { sub } = jwt.verify(req.cookies.dz_session || '', cfg.jwtSecret);
      const u = (await pool.query('SELECT id, email FROM users WHERE id=$1', [sub])).rows[0];
      if (!u) throw new Error('no user');
      req.user = u; next();
    } catch { res.status(401).json({ error: 'سجل الدخول أولا' }); }
  });
  // CSRF defence on top of SameSite: state-changing requests must be JSON or multipart from our own origin.
  app.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const o = req.headers.origin;
    if (o && req.headers.host && new URL(o).host !== req.headers.host) return res.status(403).json({ error: 'origin' });
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true, runnerDisabled: !!runner.disabled }));

  app.post('/api/auth/register', authLimiter, wrap(async (req, res) => {
    if (!cfg.allowRegistration) return res.status(403).json({ error: 'التسجيل مغلق' });
    const { email, password } = req.body || {};
    if (!EMAIL.test(email || '') || (password || '').length < 8) return res.status(400).json({ error: 'بريد صالح وكلمة مرور 8 أحرف على الأقل' });
    const uid = id();
    try {
      await pool.query('INSERT INTO users (id,email,password_hash) VALUES ($1,$2,$3)', [uid, email.toLowerCase(), await bcrypt.hash(password, 11)]);
    } catch (e) {
      if (/unique|duplicate/i.test(e.message)) return res.status(409).json({ error: 'البريد مستخدم بالفعل' });
      throw e;
    }
    setCookie(res, uid);
    await log('signup', { id: uid, email: email.toLowerCase() });
    res.status(201).json({ user: { id: uid, email: email.toLowerCase(), isAdmin: isAdminEmail(email) } });
  }));
  app.post('/api/auth/login', authLimiter, wrap(async (req, res) => {
    const { email, password } = req.body || {};
    const u = (await pool.query('SELECT * FROM users WHERE email=$1', [String(email || '').toLowerCase()])).rows[0];
    if (!u || !(await bcrypt.compare(String(password || ''), u.password_hash))) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
    setCookie(res, u.id);
    res.json({ user: { id: u.id, email: u.email, isAdmin: isAdminEmail(u.email) } });
  }));
  app.post('/api/auth/logout', (req, res) => { res.clearCookie('dz_session'); res.json({ ok: true }); });
  app.get('/api/auth/me', auth, (req, res) => res.json({ user: { ...req.user, isAdmin: isAdminEmail(req.user.email) } }));

  // ---- bots ----
  const getBot = async (req) => {
    const b = (await pool.query('SELECT * FROM bots WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id])).rows[0];
    if (!b) { const e = new Error('البوت غير موجود'); e.status = 404; throw e; }
    return b;
  };
  const token = (b) => decrypt(b.token_enc, cfg.masterKey, b.id);
  const validAvatar = (file) => {
    if (!file) return null;
    if (!['image/png', 'image/jpeg', 'image/gif'].includes(file.mimetype) || file.size > 2 * 1024 * 1024) { const e = new Error('الصورة PNG أو JPG أو GIF وأقل من 2MB'); e.status = 400; throw e; }
    return file;
  };
  const dataUri = (buf, mime) => `data:${mime};base64,${buf.toString('base64')}`;
  const discordErr = (e) => { const x = new Error(e.status === 401 ? 'توكن ديسكورد غير صحيح' : e.status === 429 ? 'ديسكورد يحد التغيير، حاول لاحقا' : 'خطأ من ديسكورد: ' + e.message); x.status = e.status === 429 ? 429 : 400; return x; };

  app.get('/api/bots', auth, wrap(async (req, res) => {
    const rows = (await pool.query('SELECT * FROM bots WHERE user_id=$1 ORDER BY created_at DESC', [req.user.id])).rows;
    res.json({ bots: await Promise.all(rows.map(async (b) => pub(b, await runner.state(b.id)))) });
  }));

  // fields: token, name, runtime (node|python), entryFile?, code? (pasted), zip (file), avatar (file)
  app.post('/api/bots', auth, upload.fields([{ name: 'zip', maxCount: 1 }, { name: 'avatar', maxCount: 1 }]), wrap(async (req, res) => {
    const { token: tok, name, runtime, code } = req.body;
    const zip = req.files?.zip?.[0]; const avatar = validAvatar(req.files?.avatar?.[0]);
    if (!tok || !name?.trim() || name.length > 32) return res.status(400).json({ error: 'التوكن والاسم مطلوبان (الاسم حتى 32 حرف)' });
    if (!['node', 'python'].includes(runtime)) return res.status(400).json({ error: 'اختر JavaScript أو Python' });
    if (!zip && !code?.trim()) return res.status(400).json({ error: 'ارفع ZIP أو الصق الكود' });
    const count = (await pool.query('SELECT count(*)::int AS n FROM bots WHERE user_id=$1', [req.user.id])).rows[0].n;
    if (count >= cfg.maxBotsPerUser) return res.status(403).json({ error: `الحد الأقصى ${cfg.maxBotsPerUser} بوتات` });
    const entryFile = (req.body.entryFile || DEFAULT_ENTRY[runtime]).trim();
    if (!/^[\w./-]{1,100}$/.test(entryFile) || entryFile.includes('..')) return res.status(400).json({ error: 'اسم الملف الرئيسي غير صالح' });

    let me, app_;
    try { me = await discord.getMe(tok.trim()); app_ = await discord.getApp(tok.trim()).catch(() => null); } catch (e) { throw discordErr(e); }

    const bid = id();
    const b = { id: bid, user_id: req.user.id, runtime, entry_file: entryFile, name: name.trim() };
    const dir = codeDir(b);
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (zip) F.extractZip(zip.buffer, dir, quota); else F.writeFile(dir, entryFile, code, quota);
      if (avatar) fs.writeFileSync(path.join(botRoot(b), 'avatar.bin'), avatar.buffer);
      fs.writeFileSync(path.join(botRoot(b), 'avatar.mime'), avatar?.mimetype || '');
      chownTree(dir);
      let username = me.username; let warning = null;
      // Apply the chosen name/avatar on Discord (best effort: Discord rate-limits username changes).
      const patch = {};
      if (name.trim() !== me.username) patch.username = name.trim();
      if (avatar) patch.avatar = dataUri(avatar.buffer, avatar.mimetype);
      if (Object.keys(patch).length) {
        try { const u = await discord.patchMe(tok.trim(), patch); username = u.username || username; } catch (e) { warning = discordErr(e).message; }
      }
      await pool.query(`INSERT INTO bots (id,user_id,name,runtime,entry_file,token_enc,discord_app_id,discord_username,has_avatar)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [bid, req.user.id, b.name, runtime, entryFile, encrypt(tok.trim(), cfg.masterKey, bid), app_?.id || me.id, username, !!avatar]);
      const row = (await pool.query('SELECT * FROM bots WHERE id=$1', [bid])).rows[0];
      await log('bot_added', req.user, { bot: b.name, detail: runtime });
      res.status(201).json({ bot: pub(row, { status: 'stopped' }), warning });
    } catch (e) { fs.rmSync(botRoot(b), { recursive: true, force: true }); throw e; }
  }));

  app.get('/api/bots/:id', auth, wrap(async (req, res) => { const b = await getBot(req); res.json({ bot: pub(b, await runner.state(b.id)) }); }));

  const act = (name, fn) => app.post(`/api/bots/:id/${name}`, auth, wrap(async (req, res) => {
    const b = await getBot(req);
    await fn(b);
    await pool.query('UPDATE bots SET desired_state=$2, updated_at=now() WHERE id=$1', [b.id, name === 'stop' ? 'stopped' : 'running']);
    res.json({ bot: pub({ ...b, desired_state: name === 'stop' ? 'stopped' : 'running' }, await runner.state(b.id)) });
  }));
  const startArgs = (b) => ({ bot: b, token: token(b), codeDir: hostCodeDir(b) });
  act('start', (b) => runner.start(startArgs(b)));
  act('restart', (b) => runner.restart(startArgs(b)));
  act('stop', (b) => runner.stop(b.id));

  app.delete('/api/bots/:id', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    await runner.remove(b.id);
    await pool.query('DELETE FROM bots WHERE id=$1', [b.id]);
    await log('bot_deleted', req.user, { bot: b.name });
    fs.rmSync(botRoot(b), { recursive: true, force: true });
    res.json({ ok: true });
  }));

  // rename (local display name) and/or avatar on Discord through the official API
  app.patch('/api/bots/:id', auth, upload.single('avatar'), wrap(async (req, res) => {
    const b = await getBot(req);
    const avatar = validAvatar(req.file);
    const name = req.body.name?.trim();
    if (name !== undefined && (!name || name.length > 32)) return res.status(400).json({ error: 'الاسم غير صالح' });
    const patch = {};
    if (name && name !== b.discord_username) patch.username = name;
    if (avatar) patch.avatar = dataUri(avatar.buffer, avatar.mimetype);
    let username = b.discord_username;
    if (Object.keys(patch).length) { try { username = (await discord.patchMe(token(b), patch)).username || username; } catch (e) { throw discordErr(e); } }
    if (avatar) { fs.writeFileSync(path.join(botRoot(b), 'avatar.bin'), avatar.buffer); fs.writeFileSync(path.join(botRoot(b), 'avatar.mime'), avatar.mimetype); }
    await pool.query('UPDATE bots SET name=COALESCE($2,name), discord_username=$3, has_avatar=$4, updated_at=now() WHERE id=$1', [b.id, name || null, username, b.has_avatar || !!avatar]);
    const row = (await pool.query('SELECT * FROM bots WHERE id=$1', [b.id])).rows[0];
    res.json({ bot: pub(row, await runner.state(b.id)) });
  }));

  app.get('/api/bots/:id/avatar', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    const f = path.join(botRoot(b), 'avatar.bin');
    if (!b.has_avatar || !fs.existsSync(f)) return res.status(404).end();
    res.type(fs.readFileSync(path.join(botRoot(b), 'avatar.mime'), 'utf8') || 'image/png').set('Cache-Control', 'private, max-age=60').send(fs.readFileSync(f));
  }));

  app.get('/api/bots/:id/invite', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    res.json({ url: inviteUrl(b.discord_app_id, String(req.query.permissions || '8').replace(/\D/g, '') || '8') });
  }));

  app.get('/api/bots/:id/stats', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    const st = await runner.state(b.id);
    const s = st.status === 'running' ? await runner.stats(b.id) : null;
    res.json({
      status: st.status, uptimeSeconds: st.startedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(st.startedAt)) / 1000)) : 0,
      cpuPercent: s?.cpuPercent ?? 0, memUsed: s?.memUsed ?? 0, memLimit: s?.memLimit ?? cfg.bot.memoryMb * 1024 * 1024, oomKilled: !!st.oomKilled,
    });
  }));

  // Live console over Server-Sent Events
  app.get('/api/bots/:id/logs', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }).flushHeaders();
    const stop = runner.logStream(b.id, (line) => res.write(`data: ${JSON.stringify(line)}\n\n`), () => { res.write('event: end\ndata: {}\n\n'); res.end(); });
    const ka = setInterval(() => res.write(': ka\n\n'), 20000);
    req.on('close', () => { clearInterval(ka); stop(); });
  }));

  // ---- AI: generate bot code from an Arabic description. Returns text only; saving goes through the normal file endpoint.
  app.post('/api/bots/:id/ai', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    const { code, provider } = await AI.generate({ userId: req.user.id, runtime: b.runtime, prompt: req.body?.prompt });
    await log('ai_generate', req.user, { bot: b.name, detail: provider });
    res.json({ code, provider, file: b.entry_file });
  }));

  // ---- admin: only the admin email gets in; everyone else (even logged out) sees a plain 404 ----
  const admin = wrap(async (req, res, next) => {
    try {
      const { sub } = jwt.verify(req.cookies.dz_session || '', cfg.jwtSecret);
      const u = (await pool.query('SELECT id, email FROM users WHERE id=$1', [sub])).rows[0];
      if (u && isAdminEmail(u.email)) { req.user = u; return next(); }
    } catch { /* fall through */ }
    res.status(404).json({ error: 'غير موجود' });
  });
  // Explicit column lists: token_enc and anything secret is never selected.
  app.get('/api/admin/overview', admin, wrap(async (req, res) => {
    const users = (await pool.query(`SELECT u.id, u.email, u.created_at, count(b.id)::int AS bots
      FROM users u LEFT JOIN bots b ON b.user_id = u.id GROUP BY u.id, u.email, u.created_at ORDER BY u.created_at DESC`)).rows;
    const botRows = (await pool.query(`SELECT b.id, b.name, b.runtime, b.desired_state, b.created_at, u.email AS owner
      FROM bots b JOIN users u ON u.id=b.user_id ORDER BY b.created_at DESC`)).rows;
    const bots = await Promise.all(botRows.map(async (b) => ({ id: b.id, name: b.name, runtime: b.runtime, owner: b.owner, createdAt: b.created_at, status: (await runner.state(b.id))?.status || 'stopped' })));
    const feed = (await pool.query('SELECT id, kind, email, bot_name, detail, created_at FROM activity ORDER BY created_at DESC LIMIT 100')).rows
      .map((a) => ({ id: a.id, kind: a.kind, email: a.email, bot: a.bot_name, detail: a.detail, at: a.created_at }));
    const since = Date.now() - 864e5;
    const ai24 = feed.filter((a) => a.kind === 'ai_generate' && new Date(a.at).getTime() > since).length;
    res.json({ stats: { users: users.length, bots: bots.length, ai24h: ai24 },
      users: users.map((u) => ({ id: u.id, email: u.email, createdAt: u.created_at, bots: u.bots })), bots, feed });
  }));
  app.all('/api/admin/*', (req, res) => res.status(404).json({ error: 'غير موجود' }));

  // ---- files ----
  app.get('/api/bots/:id/files', auth, wrap(async (req, res) => { const b = await getBot(req); res.json({ files: F.listTree(codeDir(b), String(req.query.path || '')) }); }));
  app.get('/api/bots/:id/file', auth, wrap(async (req, res) => { const b = await getBot(req); res.json({ content: F.readFile(codeDir(b), String(req.query.path || '')) }); }));
  app.put('/api/bots/:id/file', auth, wrap(async (req, res) => {
    const b = await getBot(req);
    if (typeof req.body.content !== 'string') return res.status(400).json({ error: 'content' });
    F.writeFile(codeDir(b), String(req.body.path || ''), req.body.content, quota);
    chownTree(codeDir(b));
    res.json({ ok: true });
  }));
  app.delete('/api/bots/:id/file', auth, wrap(async (req, res) => { const b = await getBot(req); F.deleteFile(codeDir(b), String(req.query.path || '')); res.json({ ok: true }); }));
  app.post('/api/bots/:id/zip', auth, upload.single('zip'), wrap(async (req, res) => {
    const b = await getBot(req);
    if (!req.file) return res.status(400).json({ error: 'zip' });
    F.extractZip(req.file.buffer, codeDir(b), quota); chownTree(codeDir(b));
    res.json({ ok: true });
  }));

  // static client (when built next to the server; Caddy normally serves it)
  const dist = path.resolve('../client/dist');
  if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html'))); }

  app.use((err, req, res, next) => { // eslint-disable-line
    const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'خطأ داخلي' : err.message });
  });
  return app;
}
