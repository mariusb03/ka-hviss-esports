import type { VercelRequest, VercelResponse } from "@vercel/node";
import { randomUUID } from "node:crypto";
import { teamAuthService } from "../server/application/teamAuthService.ts";
import { teamRoomService } from "../server/application/teamRoomService.ts";
import { preventTeamCaching, respondToTeamRequest } from "../server/http/team.ts";
import { signedSession } from "../server/infrastructure/team/signedSession.ts";
import { steamOpenIdClient } from "../server/infrastructure/team/steamOpenIdClient.ts";
import { supabaseTeamRoom } from "../server/infrastructure/team/supabaseTeamRoom.ts";

const origin = "https://nupix.vercel.app";
const upstreamBudgetMs = 8000;

export default function team(req: VercelRequest, res: VercelResponse) {
  preventTeamCaching(res);
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, NUPIX_SESSION_SECRET: secret } = process.env;
  if (!url || !key || !secret || secret.length < 32) return res.json({ enabled: false });

  const signal = AbortSignal.timeout(upstreamBudgetMs);
  const auth = teamAuthService(signedSession(secret), steamOpenIdClient(signal), origin, randomUUID);
  const room = teamRoomService(supabaseTeamRoom(url, key, signal));
  return respondToTeamRequest(req, res, origin, auth, room);
}
