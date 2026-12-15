import type { VercelRequest, VercelResponse } from "@vercel/node";
import { TeamUpstreamError } from "../application/ports/TeamUpstreamError.ts";
import type { teamAuthService } from "../application/teamAuthService.ts";
import type { RoomCommand, teamRoomService } from "../application/teamRoomService.ts";

const cookieName = "__Host-nupix";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Allow HTTP media-type parameters with token or quoted values.
const jsonType =
  /^[ \t]*application\/json[ \t]*(?:;[ \t]*(?:[!#$%&'*+.^`|~\w-]+=(?:[!#$%&'*+.^`|~\w-]+|"(?:[^"\\\r\n]|\\[^\r\n])*")[ \t]*)?)*$/i;

function parseCommand(body: unknown): RoomCommand | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { kind, ref, body: text, remove } = body as Record<string, unknown>;
  if (kind === "logout") return { type: "logout" };
  if (remove !== undefined) {
    return typeof remove === "string" && uuid.test(remove) ? { type: "remove", id: remove } : null;
  }
  return { type: "create", input: { kind, ref, body: text } };
}

function setCookie(res: VercelResponse, cookie: { value: string; maxAge: number }) {
  res.setHeader(
    "Set-Cookie",
    cookieName + "=" + cookie.value + "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=" + cookie.maxAge,
  );
}

export function preventTeamCaching(res: VercelResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
}

export async function respondToTeamRequest(
  req: VercelRequest,
  res: VercelResponse,
  origin: string,
  auth: ReturnType<typeof teamAuthService>,
  room: ReturnType<typeof teamRoomService>,
) {
  const denied = () => res.status(403).json({ error: "Sign in with a roster account" });
  const cookie = req.cookies?.[cookieName];
  try {
    if (req.method === "GET") {
      if (req.query?.login === "1") {
        const login = auth.startLogin();
        setCookie(res, login.cookie);
        return res.redirect(302, login.location);
      }
      if (req.query?.state) {
        const callback = req.url && URL.parse(req.url, origin);
        if (!callback) return denied();
        const login = await auth.finishLogin(req.query.state, callback.searchParams, cookie);
        if (!login) return denied();
        setCookie(res, login.cookie);
        return res.redirect(303, login.location);
      }
      return res.json(await room.read(auth.sessionOwner(cookie)));
    }
    if (req.method !== "POST" || req.headers?.origin !== origin) return denied();
    const mediaType = req.headers["content-type"];
    if (typeof mediaType !== "string" || !jsonType.test(mediaType)) return denied();
    const command = parseCommand(req.body);
    if (!command) return denied();
    const result = await room.write(auth.sessionOwner(cookie), command);
    if (!result) return denied();
    if (result.logout) setCookie(res, auth.clearSession());
    return res.json(result.data);
  } catch (error) {
    if (!(error instanceof TeamUpstreamError)) console.error("Unexpected team room request failure");
    return res.status(503).json({ error: "Room unavailable or duplicate entry" });
  }
}
