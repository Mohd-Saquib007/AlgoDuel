#!/usr/bin/env node
// Standalone health monitor for the AlgoDuel production stack.
//
// Runs OUTSIDE Docker, on the host, on a 5-minute cron/systemd timer (see
// algoduel-monitor.timer) — deliberately independent of the app itself, so
// it keeps working even if every container is down. Checks:
//   1. The public app (via /api/health, which itself pings Mongo + Redis)
//   2. Each expected Docker container is running (and healthy, if it has
//      a HEALTHCHECK)
//   3. The Docker daemon itself is reachable
//
// Alerts the admin by email (and optionally a Slack/Discord-compatible
// webhook) only on a STATE CHANGE — first failure, and recovery — plus a
// periodic reminder every REALERT_AFTER_FAILURES consecutive failed runs,
// so a prolonged outage doesn't go silent but a transient blip doesn't
// spam every 5 minutes either. State is persisted to .monitor-state.json
// next to this script.

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const { exec } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const STATE_FILE = path.join(__dirname, ".monitor-state.json");
const EXPECTED_CONTAINERS = ["algoduel-server", "algoduel-executor", "algoduel-redis", "algoduel-client"];
const HEALTH_CHECK_URL = process.env.HEALTH_CHECK_URL || "http://localhost/api/health";
const REQUEST_TIMEOUT_MS = 8000;
const REALERT_AFTER_FAILURES = Number(process.env.REALERT_AFTER_FAILURES || 6); // 6 x 5min = ~30min

function execAsync(cmd) {
  return new Promise((resolve) => {
    exec(cmd, { timeout: 10000 }, (error, stdout, stderr) => {
      resolve({ error, stdout: (stdout || "").trim(), stderr: (stderr || "").trim() });
    });
  });
}

function fetchJson(url) {
  return new Promise((resolve) => {
    const client = url.startsWith("https") ? https : http;
    const req = client.get(url, { timeout: REQUEST_TIMEOUT_MS }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try {
          resolve({ statusCode: res.statusCode, json: JSON.parse(body) });
        } catch {
          resolve({ statusCode: res.statusCode, json: null });
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("request timed out")));
    req.on("error", (error) => resolve({ error }));
  });
}

async function checkApp() {
  const result = await fetchJson(HEALTH_CHECK_URL);
  if (result.error) {
    return { ok: false, detail: `unreachable: ${result.error.message}` };
  }
  if (result.statusCode !== 200) {
    const checks = result.json?.checks || {};
    const down = Object.entries(checks).filter(([, v]) => v.status !== "up").map(([k]) => k);
    return { ok: false, detail: `HTTP ${result.statusCode}${down.length ? ` — down: ${down.join(", ")}` : ""}` };
  }
  return { ok: true, detail: "healthy" };
}

async function checkDockerDaemon() {
  const { error } = await execAsync("docker info");
  return error ? { ok: false, detail: `docker daemon unreachable: ${error.message}` } : { ok: true, detail: "reachable" };
}

async function checkContainers() {
  const problems = [];
  for (const name of EXPECTED_CONTAINERS) {
    const { stdout: statusOut, error: statusErr } = await execAsync(
      `docker inspect --format="{{.State.Status}}" ${name}`
    );
    if (statusErr || !statusOut) {
      problems.push(`${name}: not found / not running`);
      continue;
    }
    if (statusOut.trim() !== "running") {
      problems.push(`${name}: status=${statusOut.trim()}`);
      continue;
    }
    const { stdout: healthOut } = await execAsync(`docker inspect --format="{{.State.Health.Status}}" ${name}`);
    const health = healthOut.trim();
    // <no value> means the image has no HEALTHCHECK — fine, "running" is
    // all we can ask of it.
    if (health && health !== "<no value>" && health !== "healthy") {
      problems.push(`${name}: unhealthy (${health})`);
    }
  }
  return problems.length ? { ok: false, detail: problems.join("; ") } : { ok: true, detail: "all containers healthy" };
}

async function sendEmail(subject, text) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, ALERT_EMAIL_TO, ALERT_EMAIL_FROM } = process.env;
  if (!SMTP_HOST || !ALERT_EMAIL_TO) {
    console.log(`[monitor] SMTP not configured — would have emailed "${subject}":\n${text}`);
    return;
  }
  const nodemailer = require("nodemailer");
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false") === "true",
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  });
  try {
    await transporter.sendMail({
      from: ALERT_EMAIL_FROM || SMTP_USER,
      to: ALERT_EMAIL_TO,
      subject,
      text,
    });
    console.log(`[monitor] Alert email sent: ${subject}`);
  } catch (error) {
    console.error(`[monitor] Failed to send alert email:`, error.message);
  }
}

async function sendWebhook(text) {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const body = JSON.stringify({ content: text, text }); // content = Discord, text = Slack; harmless extra key either way
  const client = url.startsWith("https") ? https : http;
  await new Promise((resolve) => {
    const req = client.request(
      url,
      { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) }, timeout: REQUEST_TIMEOUT_MS },
      (res) => {
        res.on("data", () => {});
        res.on("end", resolve);
      }
    );
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve());
    req.write(body);
    req.end();
  }).catch(() => {});
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8"));
  } catch {
    return { healthy: true, consecutiveFailures: 0, lastAlertAt: null };
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function main() {
  const [app, docker, containers] = await Promise.all([checkApp(), checkDockerDaemon(), checkContainers()]);
  const allChecks = { app, docker, containers };
  const failures = Object.entries(allChecks).filter(([, v]) => !v.ok);
  const healthy = failures.length === 0;
  const timestamp = new Date().toISOString();

  const summaryLines = Object.entries(allChecks).map(([name, v]) => `  ${v.ok ? "OK" : "FAIL"}  ${name}: ${v.detail}`);
  console.log(`[monitor] ${timestamp} — ${healthy ? "HEALTHY" : "UNHEALTHY"}\n${summaryLines.join("\n")}`);

  const prevState = loadState();
  const consecutiveFailures = healthy ? 0 : prevState.consecutiveFailures + 1;

  const justFailed = !healthy && prevState.healthy;
  const justRecovered = healthy && !prevState.healthy;
  const periodicReminder = !healthy && !justFailed && consecutiveFailures % REALERT_AFTER_FAILURES === 0;

  if (justFailed || periodicReminder) {
    const subject = `🔴 AlgoDuel is DOWN — ${failures.map(([k]) => k).join(", ")}`;
    const text = `AlgoDuel health check failed at ${timestamp}.\n\n${summaryLines.join("\n")}\n\nThis is failure #${consecutiveFailures} (checked every 5 minutes).`;
    await Promise.all([sendEmail(subject, text), sendWebhook(`${subject}\n${summaryLines.join("\n")}`)]);
  } else if (justRecovered) {
    const subject = `🟢 AlgoDuel has RECOVERED`;
    const text = `AlgoDuel is healthy again as of ${timestamp}, after ${prevState.consecutiveFailures} failed check(s).\n\n${summaryLines.join("\n")}`;
    await Promise.all([sendEmail(subject, text), sendWebhook(`${subject}`)]);
  }

  saveState({ healthy, consecutiveFailures, lastAlertAt: justFailed || justRecovered || periodicReminder ? timestamp : prevState.lastAlertAt });

  process.exit(healthy ? 0 : 1);
}

main().catch((error) => {
  console.error("[monitor] Crashed while running checks:", error);
  process.exit(2);
});
