import crypto from "crypto";

/** HTML-escape any user-controlled value before interpolation into email HTML. */
export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Bounded string: trim, collapse whitespace, cap length. */
export function bounded(v: unknown, max = 200): string {
  if (typeof v !== "string") return "";
  return v.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Strict-ish email validation. Returns normalized email or null. */
export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  if (e.length < 3 || e.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return e;
}

/** Optional ISO date (YYYY-MM-DD) or null. */
export function isoDateOrNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return s;
}

/**
 * Unsubscribe HMAC secret. FAIL CLOSED: with no configured secret we refuse
 * to mint or verify tokens instead of signing with a publicly known empty
 * key (which would let anyone forge a valid unsubscribe for any address).
 * Throws a configuration error; callers must surface it as a server error,
 * never silently proceed.
 */
export function unsubscribeSecret(): string {
  const secret = process.env.UNSUBSCRIBE_SECRET || process.env.CRON_SECRET || "";
  if (!secret || secret.length < 16) {
    throw new Error("Unsubscribe secret is not configured (set UNSUBSCRIBE_SECRET or CRON_SECRET)");
  }
  return secret;
}

export function unsubscribeConfigured(): boolean {
  try {
    unsubscribeSecret();
    return true;
  } catch {
    return false;
  }
}

/** HMAC token for unsubscribe links. Requires a configured secret (throws otherwise). */
export function unsubscribeToken(email: string): string {
  return crypto
    .createHmac("sha256", unsubscribeSecret())
    .update(email.toLowerCase())
    .digest("hex")
    .slice(0, 32);
}

/**
 * Human-clickable unsubscribe URL. GET on this URL shows a confirmation page
 * and does NOT unsubscribe by itself (mail scanners pre-fetch links); the
 * actual opt-out happens on the confirmation POST. Throws if unconfigured.
 */
export function unsubscribeUrl(email: string): string {
  return `https://www.subshieldhq.com/api/unsubscribe?email=${encodeURIComponent(email)}&token=${unsubscribeToken(email)}`;
}

export function verifyUnsubscribe(email: string, token: string): boolean {
  let expected: string;
  try {
    expected = unsubscribeToken(email);
  } catch {
    return false; // unconfigured secret: nothing verifies (fail closed)
  }
  try {
    return (
      token.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))
    );
  } catch {
    return false;
  }
}

/**
 * Best-effort in-process rate limiter for public lead endpoints.
 * NOTE: per-instance only (serverless instances do not share state).
 * Durable limiting requires an edge store; this still stops naive abuse
 * loops against a warm instance and is paired with bounded validation.
 */
const buckets = new Map<string, number[]>();
export function rateLimited(key: string, limit = 5, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return true;
  }
  arr.push(now);
  buckets.set(key, arr);
  return false;
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}
