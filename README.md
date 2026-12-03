# DZ HOST

منصة استضافة بوتات ديسكورد. React + Tailwind (RTL عربي) / Node + Express / PostgreSQL / Docker لكل بوت.

Sign up, upload code (ZIP or paste), add the token, pick name and avatar, press start.

## Layout
```
server/    Express API, migrations (server/migrations), smoke test (server/test/smoke.js)
client/    React + Tailwind UI, Caddyfile (serves UI, proxies /api, automatic HTTPS)
runner/    Dockerfiles + entrypoints for the bot images (node 20, python 3.12)
scripts/   firewall.sh (bot network policy), smoke-docker.sh
docker-compose.yml, .env.example
```

## How a bot runs
One container per bot: `--read-only` root, `--cap-drop ALL`, `no-new-privileges`, non-root uid, memory/CPU/pids limits
(defaults 256 MB, 0.5 CPU, 128 pids), 64 MB tmpfs `/tmp`, no `--privileged`, no Docker socket, log rotation (5 MB x 2),
`--restart unless-stopped` (24/7, survives crashes and reboots). Only the bot's own code dir is mounted at `/app`.
The token is passed as `DISCORD_TOKEN` (also `TOKEN`, `BOT_TOKEN`) through a 0600 env file that is deleted right after launch.
Dependencies install at start from `package.json` / `requirements.txt` (reinstalled when those change).
Network: bots join a dedicated bridge network with inter-container traffic disabled; `scripts/firewall.sh` blocks private ranges,
cloud metadata and the host, leaving only the public internet.

## Deploy on a VPS (Ubuntu 22.04/24.04, root)
Minimum: 2 vCPU, 4 GB RAM, 40 GB disk (about 8 to 10 bots at default limits). A public IP and a domain with an A record to it.
```sh
# 1. Docker
curl -fsSL https://get.docker.com | sh
# 2. Code
git clone <your-repo-url> /opt/dzhost && cd /opt/dzhost      # or scp the folder
# 3. Config
cp .env.example .env
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 16)|; s|^MASTER_KEY=.*|MASTER_KEY=$(openssl rand -hex 32)|; s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
nano .env                       # set DOMAIN=your.domain ; BACK UP MASTER_KEY somewhere safe
mkdir -p /var/lib/dzhost
# 4. Build bot runner images, then the platform
docker compose --profile build build runner-node runner-python
docker compose up -d --build
# 5. Network policy for bots (after the first start created the network)
./scripts/firewall.sh && apt-get install -y iptables-persistent && netfilter-persistent save
# 6. Firewall the host: allow only 22, 80, 443
ufw allow 22 && ufw allow 80 && ufw allow 443 && ufw enable
```
Open `https://your.domain`, register. To close signups afterwards set `ALLOW_REGISTRATION=false` and `docker compose up -d`.
Backups: `pg_dump` the `db` volume and copy `/var/lib/dzhost` plus `.env` (MASTER_KEY). Without MASTER_KEY saved tokens cannot be decrypted.

## Local development
```sh
cd server && npm i && MASTER_KEY=$(openssl rand -hex 32) JWT_SECRET=$(openssl rand -hex 32) DATABASE_URL=postgres://... npm start   # needs local Docker
cd client && npm i && npm run dev        # http://localhost:5173, proxies /api to :4000
```

## Tests
```sh
cd server && npm test                                  # smoke: pg-mem + fake runner (no Docker needed)
DATABASE_URL=postgres://... npm test                   # same, against real PostgreSQL
./scripts/smoke-docker.sh                              # with real Docker runner (images must be built)
```

## Security notes
- Tokens: AES-256-GCM, key from `MASTER_KEY`, ciphertext bound to the bot id. No API returns a token. Decrypted only at launch.
- The server container mounts `/var/run/docker.sock`, which is root-equivalent on the host. Protect the server (it has no shell exposure
  and validates all paths), keep it updated, and for stronger isolation run the API on the host under a dedicated user in the `docker`
  group or behind a docker-socket-proxy limited to container run/stop/inspect/logs/stats.
- Containers share the host kernel. For hostile public users add gVisor or Sysbox (`--runtime=runsc`) in `server/src/runner.js`.
- Disk quota (`BOT_DISK_MB`) is enforced on uploads and editor saves, not on what a running bot writes to `/app`. For hard limits put
  `/var/lib/dzhost` on an XFS project-quota or a size-limited volume.
- Registration is open by default, with a per-user bot cap and login rate limiting. No email verification, no billing.
