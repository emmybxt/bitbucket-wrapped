import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { serverSecret } from "./config";

export const SESSION_COOKIE = "bbw_session";
export const STATE_COOKIE = "bbw_oauth_state";

export type Session = { accessToken: string; expiresAt: number };

/** AES-256-GCM so the Bitbucket token in the cookie is unreadable and tamper-proof. */
export function sealSession(session: Session): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", serverSecret("session"), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(session)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function openSession(sealed: string | undefined): Session | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", serverSecret("session"), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const session: Session = JSON.parse(
      Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString(),
    );
    return session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}
