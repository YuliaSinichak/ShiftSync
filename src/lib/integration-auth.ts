import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Constant-time check of the shared secret n8n sends in `x-shiftsync-secret`. */
export function verifyIntegrationSecret(req: Request): boolean {
  const expected = process.env.INTEGRATION_SECRET;
  const got = req.headers.get("x-shiftsync-secret");
  if (!expected || expected.length < 16 || !got) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}
