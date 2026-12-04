import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const CACHE_DIR = path.join(process.cwd(), ".wrapped-cache");

/** Local mode reads your git credentials, so it only exists for `npm run local`. */
export const localModeEnabled = () => process.env.LOCAL_MODE === "1";

export const oauthEnabled = () =>
  !!(process.env.BITBUCKET_CLIENT_ID && process.env.BITBUCKET_CLIENT_SECRET);

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * Rejects local-mode requests that don't come from this machine's browser,
 * including DNS-rebinding attempts that point another hostname at 127.0.0.1.
 */
export function isLoopbackRequest(request: Request): boolean {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  return LOOPBACK.test(host) && (!origin || LOOPBACK.test(new URL(origin).host));
}

/** Dev/local only: a secret persisted on disk so share links survive restarts. */
function devSecret(): string {
  const file = path.join(CACHE_DIR, "dev-secret");
  try {
    return readFileSync(file, "utf8");
  } catch {
    const secret = randomBytes(32).toString("hex");
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(file, secret, { mode: 0o600 });
    return secret;
  }
}

/** Derives purpose-specific keys from SESSION_SECRET. */
export function serverSecret(purpose: "share" | "session"): Buffer {
  let secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production" && !localModeEnabled()) {
      throw new Error("SESSION_SECRET must be set in production.");
    }
    secret = devSecret();
  }
  return createHash("sha256").update(`${purpose}:${secret}`).digest();
}
