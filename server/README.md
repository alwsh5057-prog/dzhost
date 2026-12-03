
## Free demo mode (no Docker)
`RUNNER=disabled` runs everything except real bot containers (start/restart return a clear Arabic message, console shows it).
Render: build `cd client && npm ci && npm run build && cd ../server && npm ci`, start `cd server && node src/index.js`,
env: `DATABASE_URL` (internal URL), `MASTER_KEY`, `JWT_SECRET`, `RUNNER=disabled`, `COOKIE_SECURE=true`, `DATA_DIR=/tmp/dzdata`, `NODE_VERSION=20`.
