// Whoop → Claude coach · Webhook Server
// Bun + Hono · handles OAuth callback, webhook events, and manual triggers.
import { Hono } from "hono";
import { createHmac, timingSafeEqual } from "node:crypto";
import { buildAuthUrl, exchangeCode, hasTokens } from "./oauth";
import {
  getDailyBundle,
  getRecoveries,
  getSleepById,
  getWorkoutById,
  getCycleById,
  getRecoveryByCycle,
} from "./whoop-client";
import { writeDailyNote } from "./obsidian-writer";
import type { WebhookEvent } from "./types";

const PORT = Number(process.env.PORT) || 3001;
// Whoop V2: webhook 用 Client Secret 验签（不是独立的 webhook secret）
const WEBHOOK_SECRET = process.env.WHOOP_CLIENT_SECRET || "";

const app = new Hono();

// ----- Health check -----
app.get("/", (c) =>
  c.json({
    service: "whoop-claude-coach",
    authenticated: hasTokens(),
    endpoints: [
      "GET  /auth/start          - kick off OAuth",
      "GET  /callback            - OAuth redirect target",
      "POST /webhook             - Whoop webhook receiver",
      "GET  /api/daily/today     - force regenerate today's note",
      "GET  /api/daily/:date     - regenerate a specific date (YYYY-MM-DD)",
      "GET  /api/recovery/latest - latest recovery score",
    ],
  })
);

// ----- OAuth flow -----
app.get("/auth/start", (c) => {
  const state = crypto.randomUUID();
  const url = buildAuthUrl(state);
  return c.redirect(url);
});

app.get("/callback", async (c) => {
  const code = c.req.query("code");
  const error = c.req.query("error");
  if (error) return c.text(`OAuth error: ${error}`, 400);
  if (!code) return c.text("Missing code", 400);
  try {
    await exchangeCode(code);
    return c.text("✅ Whoop 授权成功！你现在可以关掉这个标签页了。");
  } catch (e) {
    console.error("[callback]", e);
    return c.text(`Token exchange failed: ${(e as Error).message}`, 500);
  }
});

// ----- Webhook receiver -----
// Whoop signs payloads with HMAC-SHA256 using your webhook secret.
// Header: X-WHOOP-Signature (base64) + X-WHOOP-Signature-Timestamp
function verifySignature(
  rawBody: string,
  signature: string | undefined,
  timestamp: string | undefined
): boolean {
  if (!WEBHOOK_SECRET) {
    console.warn("[webhook] No WHOOP_CLIENT_SECRET set, skipping verification");
    return true;
  }
  if (!signature || !timestamp) return false;
  const payload = timestamp + rawBody;
  const expected = createHmac("sha256", WEBHOOK_SECRET)
    .update(payload)
    .digest("base64");
  try {
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

app.post("/webhook", async (c) => {
  const rawBody = await c.req.text();
  const sig = c.req.header("x-whoop-signature");
  const ts = c.req.header("x-whoop-signature-timestamp");

  if (!verifySignature(rawBody, sig, ts)) {
    console.warn("[webhook] Invalid signature");
    return c.text("Invalid signature", 401);
  }

  let event: WebhookEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return c.text("Bad JSON", 400);
  }
  console.log(`[webhook] ${event.type} id=${event.id} trace=${event.trace_id}`);

  // Fire-and-forget: ack fast, process in background
  processEvent(event).catch((e) => console.error("[webhook] Processing failed:", e));
  return c.json({ ok: true });
});

async function processEvent(event: WebhookEvent) {
  // 拿到事件对应日期，然后重生成整天的 daily note（幂等）
  let eventDate: string | null = null;
  try {
    if (event.type.startsWith("sleep.")) {
      if (typeof event.id === "string") {
        const s = await getSleepById(event.id);
        eventDate = s.start.slice(0, 10);
      }
    } else if (event.type.startsWith("workout.")) {
      if (typeof event.id === "string") {
        const w = await getWorkoutById(event.id);
        eventDate = w.start.slice(0, 10);
      }
    } else if (event.type.startsWith("recovery.")) {
      if (typeof event.id === "number") {
        const r = await getRecoveryByCycle(event.id);
        const c = await getCycleById(event.id);
        eventDate = c.start.slice(0, 10);
      }
    }
  } catch (e) {
    console.error("[webhook] Failed to resolve event date:", e);
  }

  // fallback 到今天
  const date = eventDate || new Date().toISOString().slice(0, 10);
  const bundle = await getDailyBundle(date);
  await writeDailyNote(bundle);
}

// ----- Manual endpoints (useful for launchd triggers + debugging) -----
app.get("/api/daily/today", async (c) => {
  const date = new Date().toISOString().slice(0, 10);
  try {
    const bundle = await getDailyBundle(date);
    const path = await writeDailyNote(bundle);
    return c.json({ ok: true, date, path });
  } catch (e) {
    return c.json({ ok: false, error: (e as Error).message }, 500);
  }
});

app.get("/api/daily/:date", async (c) => {
  const date = c.req.param("date"); // YYYY-MM-DD
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return c.json({ error: "Invalid date format, use YYYY-MM-DD" }, 400);
  }
  try {
    const bundle = await getDailyBundle(date);
    const path = await writeDailyNote(bundle);
    return c.json({ ok: true, date, path });
  } catch (e) {
    return c.json({ ok: false, error: (e as Error).message }, 500);
  }
});

app.get("/api/recovery/latest", async (c) => {
  try {
    const res = await getRecoveries({ limit: 1 });
    return c.json(res.records[0] ?? null);
  } catch (e) {
    return c.json({ error: (e as Error).message }, 500);
  }
});

// ----- Boot -----
console.log(`[server] listening on :${PORT}`);
console.log(`[server] authenticated: ${hasTokens()}`);
if (!hasTokens()) {
  console.log(`[server] 👉 visit http://localhost:${PORT}/auth/start to authorize`);
}

export default {
  port: PORT,
  fetch: app.fetch,
};
