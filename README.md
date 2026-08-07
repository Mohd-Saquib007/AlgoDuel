# AlgoDuel

Real-time 1v1 competitive coding platform — matchmaking, a sandboxed multi-language judge, Elo ratings, contests, and spectator mode.

The repo is three independent services:

| Service | Path | Port | What it does |
|---|---|---|---|
| **client** | `client/` | 5173 | React + Vite frontend |
| **server** | `server/` | 5000 | Express API + Socket.IO (matchmaking, battles) + BullMQ producer |
| **executor** | `executor/` | 7000 | Sandboxed code runner — spins up Docker containers to compile/run submissions |

Plus two external dependencies: **MongoDB** (this project uses Atlas — a cloud connection string, no local install needed) and **Redis** (used for the job queue, room persistence, and leaderboard caching).

---

## Prerequisites

- **Node.js 22.x** and npm (check with `node -v`)
- **Docker Desktop**, running — needed for both the code-sandbox containers and (easiest) Redis
- A **MongoDB connection string** — either your own free [Atlas](https://www.mongodb.com/atlas) cluster, or ask whoever has the project for the existing one
- Git

## First-time setup

```bash
git clone https://github.com/Mohd-Saquib007/AlgoDuel.git
cd AlgoDuel

# 1. Install dependencies for all three services
npm run install:all

# 2. Copy the env templates and fill them in
cp server/.env.example server/.env       # fill in MONGODB_URI and JWT_SECRET at minimum
cp client/.env.example client/.env       # defaults are fine for local dev — usually no edits needed
cp executor/.env.example executor/.env   # defaults are fine for local dev

# 3. Start Redis (pick one)
docker compose up -d redis               # option A — managed by this repo's docker-compose.yml
# — or, if you already have a Redis container/instance running elsewhere, just point
#   REDIS_HOST/REDIS_PORT in server/.env at it instead.

# 4. Build the code-execution sandbox image (one-time, ~1-2 min)
docker build -t algoduel-sandbox:latest -f executor/Dockerfile.sandbox executor/

# 5. Run everything
npm run dev
```

That last command starts all three services together (server, executor, client) with color-coded, labeled output. Open **http://localhost:5173**.

To run them separately instead (e.g. in three terminals):

```bash
npm run dev --prefix server     # http://localhost:5000
npm run dev --prefix executor   # http://localhost:7000
npm run dev --prefix client     # http://localhost:5173
```

### Required `server/.env` values

At minimum you need to set:

- `MONGODB_URI` — your Atlas (or local) connection string
- `JWT_SECRET` — any long random string (e.g. `openssl rand -hex 32`)

Everything else in `server/.env.example` has a sensible local default. OAuth (`GOOGLE_*`/`GITHUB_*`) is optional — leaving those blank just hides the "Continue with Google/GitHub" buttons; nothing breaks.

---

## Setting this up on another machine

Everything needed to reproduce the dev environment is now checked into the repo:

- `server/.env.example`, `client/.env.example`, `executor/.env.example` — document every environment variable each service reads. Nothing else is required to be copied by hand except the actual secret values (`MONGODB_URI`, `JWT_SECRET`).
- `docker-compose.yml` — spins up Redis with a persistent volume, so switching machines doesn't lose queued jobs.
- `executor/Dockerfile.sandbox` — the exact sandbox image definition; running the one `docker build` command above reproduces it identically on any machine with Docker.
- Root `package.json` — `npm run install:all` and `npm run dev` work the same regardless of machine.

So handing this to someone else is: clone the repo, follow "First-time setup" above, and give them a `MONGODB_URI` (either share your Atlas connection string with their IP allowlisted, or have them spin up their own free Atlas cluster and point at that instead — the app doesn't care which).

**Note:** MongoDB Atlas restricts access by IP by default. If a new laptop can't connect, go to Atlas → Network Access → Add IP Address (or allow `0.0.0.0/0` for local dev convenience, not for production).

---

## Troubleshooting

- **"docker: command not found" / execution requests fail** — Docker Desktop isn't running. The executor service needs it for every submission.
- **Redis connection errors** — confirm `docker ps` shows a Redis container, or that `REDIS_HOST`/`REDIS_PORT` in `server/.env` point at a real instance.
- **JavaScript submissions crash the executor / random restarts during dev** — if you're running the executor via `nodemon` (the default `npm run dev`), make sure `executor/nodemon.json` is present — it excludes `temp/` from the file watcher. Without it, nodemon restarts the whole process mid-request every time a JS submission writes its temp `script.js` file, because `.js` is in nodemon's default watch list. This file is already committed; if you ever see this symptom again, it means nodemon started before the config existed and needs a full restart (not just a file-triggered reload) to pick it up.
- **Port already in use (5000 / 7000 / 5173)** — you likely have a previous `npm run dev` still running in another terminal. Stop it before starting a new one; running two instances of the same service fights over the same port.
- **CORS errors in the browser console** — `CLIENT_URL` in `server/.env` must match the URL you're loading the client from (defaults to `http://localhost:5173`).

---

## Project structure

```
AlgoDuel/
├── client/      React + Vite + Tailwind frontend
├── server/      Express API, Socket.IO battle logic, BullMQ producer, Mongoose models
├── executor/    Sandboxed judge — Docker-based code execution service
└── docker-compose.yml   Redis, for local dev
```

See each service's own `package.json` for its individual scripts.
