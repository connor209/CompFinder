/**
 * Our own jobs, told apart by AUDIT_TOKEN. Unset means nobody is trusted: an
 * absent or empty token can never match. Server only.
 */
import { timingSafeEqual } from "node:crypto";

export function isTrustedCaller(request) {
  const token = process.env.AUDIT_TOKEN || "", presented = request.headers.get("x-compfinder-audit") || "";
  if (!token || presented.length !== token.length) return false;
  // Constant time, so the token can't be recovered a character at a time.
  try { return timingSafeEqual(Buffer.from(presented), Buffer.from(token)); } catch { return false; }
}
