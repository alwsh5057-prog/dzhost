import path from 'node:path';
const env = process.env;
export function loadConfig(over = {}) {
  const c = {
    port: Number(env.PORT || 4000),
    databaseUrl: env.DATABASE_URL || 'postgres://dzhost:dzhost@localhost:5432/dzhost',
    masterKey: env.MASTER_KEY || '',
    jwtSecret: env.JWT_SECRET || '',
    dataDir: path.resolve(env.DATA_DIR || './data'),
    // DATA_DIR path as seen by the Docker daemon (differs when the server itself runs in a container)
    hostDataDir: path.resolve(env.HOST_DATA_DIR || env.DATA_DIR || './data'),
    cookieSecure: env.COOKIE_SECURE === 'true',
    maxBotsPerUser: Number(env.MAX_BOTS_PER_USER || 3),
    allowRegistration: env.ALLOW_REGISTRATION !== 'false',
    bot: {
      memoryMb: Number(env.BOT_MEMORY_MB || 256),
      cpus: Number(env.BOT_CPUS || 0.5),
      pids: Number(env.BOT_PIDS || 128),
      uid: Number(env.BOT_UID || 10001),
      network: env.BOT_NETWORK || 'dzhost-bots',
      nodeImage: env.BOT_NODE_IMAGE || 'dzhost/runner-node:latest',
      pythonImage: env.BOT_PYTHON_IMAGE || 'dzhost/runner-python:latest',
      diskMb: Number(env.BOT_DISK_MB || 200),
    },
    maxUploadMb: Number(env.MAX_UPLOAD_MB || 20),
    ...over,
  };
  if (!/^[0-9a-f]{64}$/i.test(c.masterKey)) throw new Error('MASTER_KEY must be 64 hex chars (openssl rand -hex 32)');
  if (c.jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 chars');
  return c;
}
