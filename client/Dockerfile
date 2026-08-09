# AlgoDuel client — static React build served by Caddy, which also reverse
# proxies /api and /socket.io to the server container (see Caddyfile) and
# handles automatic Let's Encrypt HTTPS with zero extra config (no certbot
# cron job to maintain). Same-origin by default, so VITE_API_URL/
# VITE_SOCKET_URL don't need to be set for the standard single-host
# deployment — only pass them as build args for a split-domain setup.
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL
ARG VITE_SOCKET_URL
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}

RUN npm run build

FROM caddy:2.8-alpine

COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443
