# Deploying AlgoDuel

## Why this isn't a one-click PaaS deploy

The code-execution service (`executor/`) grades submissions by literally shelling out to `docker run` for every test case, inside a locked-down `algoduel-sandbox` container (`--network none`, `--memory=128m`, `--cpus=0.5`, `--pids-limit=64`). That means the executor needs a real Docker daemon underneath it. Serverless/PaaS platforms (Render, Vercel, Railway's basic tier, Heroku) deliberately don't give your app process access to a Docker socket — that's a security boundary they enforce on purpose, not a bug. There's a leftover `algoduel-server.onrender.com` reference in the old client code suggesting a Render deploy was attempted before; that would explain both **"the server goes to sleep"** (Render's free web services spin down after 15 minutes idle and cold-start on the next request) and would have left code execution broken or badly degraded (no Docker access there at all).

**The fix for both problems is the same one:** run everything on a single VPS you actually control, under Docker Compose, with `restart: always`. A VPS you're paying for has no "scale to zero on inactivity" concept in the first place — it's a real machine that stays on. This guide deploys that way.

## Architecture

```
Internet
   │
   ▼
┌─────────────────────────────────────────────────────────┐
│  VPS (Ubuntu 22.04+, Docker + Docker Compose)            │
│                                                           │
│  ┌────────┐   /api/*, /socket.io/*   ┌────────┐          │
│  │ client │ ───────────────────────▶ │ server │          │
│  │ (Caddy)│ ◀─static files/HTTPS──── └───┬────┘          │
│  └────────┘                              │               │
│   :80 / :443 (public)                    │               │
│                                    ┌──────┴──────┐        │
│                                    │             │        │
│                                ┌───▼───┐    ┌────▼─────┐  │
│                                │ redis │    │ executor │  │
│                                └───────┘    └────┬─────┘  │
│                                                   │        │
│                                        /var/run/docker.sock│
│                                                   │        │
│                                          spawns `algoduel-sandbox`
│                                          containers per submission
└─────────────────────────────────────────────────────────┘
   │
   ▼
MongoDB Atlas (cloud, already set up — not hosted by this compose file)
```

Every service restarts automatically on crash (`restart: always` per-container, plus a systemd unit supervising the whole `docker compose` process so it survives a host reboot). A separate cron-driven script (`deploy/health-monitor.js`) checks the live app + Docker every 5 minutes and emails you the moment something's actually wrong — independent of the app itself, so it keeps working even during a full outage.

## What you need to provide

I can't create these for you — they require accounts and payment only you control:

1. **A VPS.** 2 vCPU / 4GB RAM minimum (DigitalOcean, Hetzner, Linode, AWS Lightsail — any Ubuntu 22.04+ droplet/instance works identically for these steps). ~$20-24/mo at that spec.
2. **A domain name**, with its DNS A record pointed at the VPS's IP. Any registrar.
3. **MongoDB Atlas** — you already have this (`MONGODB_URI` in `server/.env`). You'll need to allow the VPS's IP in Atlas's Network Access list (step 6 below).
4. **(Optional but recommended) SMTP credentials** for the crash-alert emails — a Gmail App Password, SendGrid, Mailgun, or Amazon SES all work. If you skip this, the monitor still runs and logs what it *would* have emailed, it just won't actually send anything until you fill this in.

Everything else below — Redis, the reverse proxy, TLS certificates, the health monitor, auto-restart — is fully built and self-contained in this repo; you're just running it.

---

## Step 1 — Provision the VPS

Create an Ubuntu 22.04 (or newer) server with your provider of choice. Note its public IP.

## Step 2 — Point DNS at it

At your domain registrar, create an **A record** for your domain (and `www` if you want it) pointing at the VPS's IP. DNS propagation can take a few minutes to a few hours.

## Step 3 — SSH in and install Docker

```bash
ssh root@YOUR_SERVER_IP

# Docker Engine + Compose plugin (official convenience script)
curl -fsSL https://get.docker.com | sh

# Node.js 20 (for the health-monitor script, runs on the host, not in Docker)
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs git

docker --version
docker compose version
node --version
```

## Step 4 — Clone the repo

```bash
mkdir -p /opt/algoduel && cd /opt
git clone <your-repo-url> algoduel
cd algoduel
```

## Step 5 — Build the sandbox image

This is the image every code submission actually runs inside. Nothing automates this build for you on purpose — it's a deliberate one-time step, not something you want rebuilding on every deploy.

```bash
docker build -f executor/Dockerfile.sandbox -t algoduel-sandbox:latest executor/
```

## Step 6 — Create the executor's temp directory

The executor spawns *sibling* sandbox containers via the host's Docker socket (not nested Docker) — see `docker-compose.prod.yml`'s comment on `EXECUTOR_TEMP_DIR` for exactly why this path has to be identical on the host and inside the executor container. Just create it:

```bash
mkdir -p /opt/algoduel/executor-temp
```

If you use a different path, update `EXECUTOR_TEMP_DIR` in `deploy/.env` (step 7) to match.

## Step 7 — Configure environment

```bash
cd /opt/algoduel/deploy
cp .env.example .env
nano .env   # or vim/your editor of choice
```

Fill in at minimum: `DOMAIN`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `REDIS_PASSWORD`. Generate strong random values for the secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # JWT_SECRET
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"   # REDIS_PASSWORD
```

Fill in the `SMTP_*` / `ALERT_EMAIL_*` block too if you want real crash-alert emails (see "What you need to provide" above) — otherwise leave them blank for now and come back later; nothing else depends on them.

## Step 8 — Allow this server's IP in MongoDB Atlas

Atlas blocks unknown IPs by default — this is the single most common "works locally, 500s in prod" gotcha. In the Atlas dashboard: **Network Access → Add IP Address** → enter the VPS's public IP (or `0.0.0.0/0` if you want any-IP access, less secure but simpler while testing).

## Step 9 — First boot

```bash
cd /opt/algoduel/deploy
docker compose -f docker-compose.prod.yml --env-file .env up --build -d
```

This builds and starts `redis`, `server`, `executor`, and `client` (Caddy). First run takes a few minutes (installing deps, building the client bundle, Caddy requesting its first Let's Encrypt certificate — make sure DNS has actually propagated by this point, or the certificate request will fail and retry on its own).

Watch it come up:

```bash
docker compose -f docker-compose.prod.yml logs -f
```

## Step 10 — Verify

```bash
curl -s https://your-domain.com/api/health | node -e "process.stdin.pipe(process.stdout)"
```

You should get back `{"success":true,"status":"ok",...,"checks":{"mongo":{"status":"up",...},"redis":{"status":"up",...}}}`. Then open `https://your-domain.com` in a browser, register an account, and actually submit a solution to a problem — that exercises the full path (client → Caddy → server → BullMQ → executor → real Docker sandbox → back).

## Step 11 — Enable always-on supervision

```bash
# Point the two unit files at wherever you actually cloned the repo, if
# different from /opt/algoduel/deploy — edit WorkingDirectory in both:
nano /opt/algoduel/deploy/algoduel.service
nano /opt/algoduel/deploy/algoduel-monitor.service

cp /opt/algoduel/deploy/algoduel.service /etc/systemd/system/
cp /opt/algoduel/deploy/algoduel-monitor.service /etc/systemd/system/
cp /opt/algoduel/deploy/algoduel-monitor.timer /etc/systemd/system/

# Stop the manually-started stack from step 9 — systemd takes over from here
cd /opt/algoduel/deploy && docker compose -f docker-compose.prod.yml down

systemctl daemon-reload
systemctl enable --now algoduel.service
systemctl enable --now algoduel-monitor.timer

systemctl status algoduel.service
systemctl status algoduel-monitor.timer
systemctl list-timers algoduel-monitor.timer   # confirm it's scheduled
```

From this point on: a container crash is restarted by Docker's own `restart: always`; the whole compose stack dying is restarted by systemd; a host reboot brings everything back automatically (`WantedBy=multi-user.target`); and every 5 minutes the monitor checks the live app + every container + the Docker daemon itself, emailing you immediately on the first failure and on recovery (plus a "still down" reminder every ~30 min during a prolonged outage).

Install the monitor's own dependencies once (it's a separate small Node script, not part of the Docker stack, so it can keep checking even if Docker itself is the thing that's broken):

```bash
cd /opt/algoduel/deploy && npm install
```

## Step 12 — Firewall

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

## Step 13 — Test the alerting for real

Don't just trust that it's configured — break something on purpose and confirm the email arrives:

```bash
docker stop algoduel-server
# wait up to 5 minutes for the timer to fire, or trigger it immediately:
systemctl start algoduel-monitor.service
# check the alert arrived:
journalctl -u algoduel-monitor.service -n 50 --no-pager

docker start algoduel-server   # bring it back, confirm the recovery email too
```

---

## Redeploying after a code change

```bash
cd /opt/algoduel && git pull
cd deploy && docker compose -f docker-compose.prod.yml --env-file .env up --build -d
```

Or just `systemctl restart algoduel.service` if you've already pulled — it re-runs the same `up --build` on start.

## Logs

```bash
docker compose -f docker-compose.prod.yml logs -f server     # or executor / client / redis
journalctl -u algoduel.service -f                             # systemd-level supervision log
journalctl -u algoduel-monitor.service -f                     # every health-check run
```

## Updating the sandbox image

If you ever change `executor/Dockerfile.sandbox` (add a language, bump a compiler version), rebuild it manually — it's intentionally not part of the automated `docker compose up --build`:

```bash
docker build -f executor/Dockerfile.sandbox -t algoduel-sandbox:latest executor/
```

## Troubleshooting

- **Certificate request failing / site not loading over HTTPS**: check `docker compose logs client` — almost always DNS hasn't propagated yet, or ports 80/443 aren't actually reachable (check the firewall step). Caddy retries automatically once DNS/ports are fixed, no restart needed.
- **`/api/health` reports `redis: down`**: confirm `REDIS_PASSWORD` in `deploy/.env` is set and non-empty — an unauthenticated connection attempt against a password-protected Redis fails exactly like this.
- **`/api/health` reports `mongo: down`**: almost always the Atlas IP allowlist (step 8) — confirm the VPS's actual outbound IP is listed.
- **Code submissions fail / executor errors**: confirm the sandbox image exists on the HOST (`docker images | grep algoduel-sandbox`) and that `/opt/algoduel/executor-temp` (or your custom `EXECUTOR_TEMP_DIR`) exists and matches exactly between `deploy/.env` and reality.
- **Monitor emails never arrive but the "would have emailed" log line shows up**: `SMTP_HOST`/`ALERT_EMAIL_TO` aren't set in `deploy/.env`, or your SMTP provider needs an App Password rather than your normal account password (true for Gmail).
