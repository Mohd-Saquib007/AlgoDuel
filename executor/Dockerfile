# AlgoDuel executor — spawns SIBLING sandbox containers via the host's
# Docker daemon (Docker-outside-of-Docker), not a nested daemon. This image
# only needs the `docker` CLI binary; the actual daemon it talks to is the
# host's, reached through /var/run/docker.sock (mounted at run time — see
# deploy/docker-compose.prod.yml). It does NOT run untrusted code itself —
# every submission executes inside a throwaway algoduel-sandbox container,
# never in this one.
FROM node:20-alpine

# docker-cli from Alpine's community repo; bash because docker.runner.js's
# generated sandbox commands are launched with `bash -lc`.
RUN apk add --no-cache docker-cli bash

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 7000

CMD ["node", "app.js"]
