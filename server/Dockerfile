FROM node:20-slim
RUN apt-get update && apt-get install -y --no-install-recommends docker.io && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ ./
ENV NODE_ENV=production
# Runs as root: needs the Docker socket to start bot containers (see README, security notes).
CMD ["node", "src/index.js"]
