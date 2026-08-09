# AlgoDuel API server — Express + Socket.IO. Runs the execution-queue
# worker in-process by default (see src/server.js), so this one container
# handles both the REST/WebSocket API and code-execution job consumption.
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 5000

CMD ["node", "src/server.js"]
