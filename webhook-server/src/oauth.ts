// OAuth 2.0 flow + token refresh for Whoop API v2
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import type { WhoopTokens } from "./types";

const WHOOP_OAUTH_BASE = "https://api.prod.whoop.com/oauth/oauth2";

const CLIENT_ID = process.env.WHOOP_CLIENT_ID!;
const CLIENT_SECRET = process.env.WHOOP_CLIENT_SECRET!;
const REDIRECT_URI = process.env.WHOOP_REDIRECT_URI!;
const TOKEN_PATH = process.env.TOKEN_STORE_PATH || "./data/tokens.json";
const ENC_KEY_RAW = process.env.TOKEN_ENCRYPTION_KEY || "default-change-me-now-please-32b";

const ENC_KEY = scryptSync(ENC_KEY_RAW, "whoop-salt", 32);

// ----- Encryption (AES-256-GCM) -----
function encrypt(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

function decrypt(b64: string): string {
  const buf = Buffer.from(b64, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", ENC_KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

// ----- Token persistence -----
function saveTokens(tokens: WhoopTokens): void {
  const dir = dirname(TOKEN_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const encrypted = encrypt(JSON.stringify(tokens));
  writeFileSync(TOKEN_PATH, encrypted, "utf8");
}

function loadTokens(): WhoopTokens | null {
  if (!existsSync(TOKEN_PATH)) return null;
  try {
    const encrypted = readFileSync(TOKEN_PATH, "utf8");
    return JSON.parse(decrypt(encrypted));
  } catch (e) {
    console.error("[oauth] Failed to load tokens:", e);
    return null;
  }
}

// ----- Authorization URL -----
export function buildAuthUrl(state: string): string {
  const scopes = [
    "read:recovery",
    "read:cycles",
    "read:sleep",
    "read:workout",
    "read:profile",
    "read:body_measurement",
    "offline",
  ].join(" ");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: scopes,
    state,
  });
  return `${WHOOP_OAUTH_BASE}/auth?${params.toString()}`;
}

// ----- Exchange code for tokens -----
export async function exchangeCode(code: string): Promise<WhoopTokens> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
  });
  const res = await fetch(`${WHOOP_OAUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token exchange failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
  };
  const tokens: WhoopTokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000 - 60_000, // 提前 1 min 续期
    scope: data.scope,
  };
  saveTokens(tokens);
  console.log("[oauth] Tokens saved");
  return tokens;
}

// ----- Refresh token -----
async function refreshTokens(refreshToken: string): Promise<WhoopTokens> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    scope: "offline",
  });
  const res = await fetch(`${WHOOP_OAUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
  };
  const tokens: WhoopTokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000 - 60_000,
    scope: data.scope,
  };
  saveTokens(tokens);
  return tokens;
}

// ----- Public: get a valid access token -----
export async function getAccessToken(): Promise<string> {
  const tokens = loadTokens();
  if (!tokens) {
    throw new Error(
      "No tokens stored. Visit /auth/start to kick off the OAuth flow first."
    );
  }
  if (Date.now() >= tokens.expires_at) {
    console.log("[oauth] Access token expired, refreshing...");
    const fresh = await refreshTokens(tokens.refresh_token);
    return fresh.access_token;
  }
  return tokens.access_token;
}

export function hasTokens(): boolean {
  return loadTokens() !== null;
}
