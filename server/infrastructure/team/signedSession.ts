import { createHmac, timingSafeEqual } from "node:crypto";
import type { TeamSessions } from "../../application/ports/TeamAuth.ts";

export function signedSession(secret: string, now = Date.now): TeamSessions {
  const signature = (raw: string) => createHmac("sha256", secret).update(raw).digest("hex");

  return {
    sign(id, lifetimeSeconds) {
      const raw = id + "." + (now() + lifetimeSeconds * 1000);
      return raw + "." + signature(raw);
    },
    verify(cookie) {
      if (typeof cookie !== "string") return null;
      const [id, expiry, mac, extra] = cookie.split(".", 4);
      if (!id || !/^\d+$/.test(expiry) || !/^[a-f0-9]{64}$/.test(mac) || extra !== undefined) return null;
      const expiresAt = Number(expiry);
      if (!Number.isSafeInteger(expiresAt) || expiresAt <= now()) return null;
      return timingSafeEqual(Buffer.from(mac, "hex"), Buffer.from(signature(id + "." + expiry), "hex"))
        ? id
        : null;
    },
  };
}
