import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const sh = (args, opts = {}) => new Promise((resolve, reject) =>
  execFile('docker', args, { timeout: 120000, maxBuffer: 8 * 1024 * 1024, ...opts }, (err, stdout, stderr) =>
    err ? reject(new Error((stderr || err.message).toString().trim().slice(0, 500))) : resolve(stdout.toString())));

export const containerName = (botId) => `dzhost-bot-${botId}`;

// Docker-backed runner. One container per bot, hardened, resource-limited.
export function createDockerRunner(cfg) {
  const b = cfg.bot;
  return {
    async init() {
      try { await sh(['network', 'inspect', b.network]); }
      catch {
        // icc=false: bots cannot talk to each other
        await sh(['network', 'create', '--driver', 'bridge', '-o', 'com.docker.network.bridge.enable_icc=false', b.network]);
      }
    },
    async start({ bot, token, codeDir }) {
      const name = containerName(bot.id);
      await sh(['rm', '-f', name]).catch(() => {});
      const envFile = path.join(os.tmpdir(), `dz-${crypto.randomBytes(8).toString('hex')}.env`);
      fs.writeFileSync(envFile, `DISCORD_TOKEN=${token}\nTOKEN=${token}\nBOT_TOKEN=${token}\nDZ_ENTRY=${bot.entry_file}\nHOME=/app/.home\n`, { mode: 0o600 });
      try {
        const image = bot.runtime === 'python' ? b.pythonImage : b.nodeImage;
        await sh([
          'run', '-d', '--name', name,
          '--label', 'dzhost=1', '--label', `dzhost.user=${bot.user_id}`, '--label', `dzhost.bot=${bot.id}`,
          '--restart', 'unless-stopped',
          '--read-only', '--tmpfs', '/tmp:rw,nosuid,size=64m',
          '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
          '--memory', `${b.memoryMb}m`, '--memory-swap', `${b.memoryMb}m`,
          '--cpus', String(b.cpus), '--pids-limit', String(b.pids),
          '--ulimit', 'nofile=1024:1024', '--ulimit', 'nproc=256',
          '--network', b.network,
          '--user', `${b.uid}:${b.uid}`,
          '--log-driver', 'json-file', '--log-opt', 'max-size=5m', '--log-opt', 'max-file=2',
          '-v', `${codeDir}:/app:rw`, '-w', '/app',
          '--env-file', envFile,
          image,
        ]);
      } finally { fs.rmSync(envFile, { force: true }); }
    },
    async stop(botId) { await sh(['stop', '-t', '10', containerName(botId)]).catch((e) => { if (!/No such container/i.test(e.message)) throw e; }); },
    async restart(args) { return this.start(args); },
    async remove(botId) { await sh(['rm', '-f', containerName(botId)]).catch(() => {}); },
    async state(botId) {
      try {
        const out = await sh(['inspect', '-f', '{{.State.Status}}|{{.State.StartedAt}}|{{.State.ExitCode}}|{{.State.OOMKilled}}', containerName(botId)]);
        const [status, startedAt, exitCode, oom] = out.trim().split('|');
        return { status: status === 'running' ? 'running' : status === 'restarting' ? 'restarting' : 'stopped', startedAt: status === 'running' ? startedAt : null, exitCode: Number(exitCode), oomKilled: oom === 'true' };
      } catch { return { status: 'stopped', startedAt: null }; }
    },
    async stats(botId) {
      try {
        const out = await sh(['stats', '--no-stream', '--format', '{{json .}}', containerName(botId)]);
        const j = JSON.parse(out);
        const [used, limit] = j.MemUsage.split(' / ');
        return { cpuPercent: parseFloat(j.CPUPerc), memUsed: toBytes(used), memLimit: toBytes(limit), pids: Number(j.PIDs) };
      } catch { return null; }
    },
    // Streams recent + live log lines. Returns a function that stops the stream.
    logStream(botId, onLine, onEnd) {
      const p = spawn('docker', ['logs', '-f', '--tail', '300', '--timestamps', containerName(botId)]);
      let buf = '';
      const feed = (d) => { buf += d.toString(); const parts = buf.split('\n'); buf = parts.pop(); parts.forEach(onLine); };
      p.stdout.on('data', feed); p.stderr.on('data', feed);
      p.on('close', () => onEnd && onEnd());
      p.on('error', () => onEnd && onEnd());
      return () => p.kill();
    },
  };
}
function toBytes(s) {
  const m = /([\d.]+)\s*([KMGT]?i?B)/i.exec(s || '');
  if (!m) return 0;
  const u = { B: 1, KIB: 1024, MIB: 1024 ** 2, GIB: 1024 ** 3, KB: 1e3, MB: 1e6, GB: 1e9 }[m[2].toUpperCase()] || 1;
  return Math.round(parseFloat(m[1]) * u);
}

// Used on hosts without Docker (e.g. free PaaS demos). Everything works except actually running bots.
export function createDisabledRunner() {
  const msg = 'تشغيل البوتات غير متاح في هذا النسخة التجريبية: الموقع شغال على استضافة مجانية بدون Docker. انشر المنصة على VPS لتشغيل البوتات فعليا.';
  const refuse = async () => { const e = new Error(msg); e.status = 501; throw e; };
  return {
    disabled: true, init: async () => {}, start: refuse, restart: refuse, stop: async () => {}, remove: async () => {},
    state: async () => ({ status: 'stopped', startedAt: null }), stats: async () => null,
    logStream(botId, onLine, onEnd) { onLine('[DZ HOST] ' + msg); setTimeout(() => onEnd && onEnd(), 50); return () => {}; },
  };
}
