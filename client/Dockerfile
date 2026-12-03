FROM node:20-slim AS build
WORKDIR /c
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npx vite build
FROM caddy:2-alpine
COPY --from=build /c/dist /srv
COPY client/Caddyfile /etc/caddy/Caddyfile
