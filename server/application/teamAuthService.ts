import { isRosterAccount } from "../domain/team/teamRoomRules.ts";
import type { TeamIdentityProvider, TeamSessions } from "./ports/TeamAuth.ts";

const stateLifetime = 600;
const sessionLifetime = 604800;

export function teamAuthService(
  sessions: TeamSessions,
  identity: TeamIdentityProvider,
  origin: string,
  newState: () => string,
) {
  const callbackUrl = (state: string) => origin + "/api/team?state=" + state;
  const cookie = (id: string, maxAge: number) => ({ value: sessions.sign(id, maxAge), maxAge });

  return {
    startLogin() {
      const state = newState();
      return { location: identity.loginUrl(origin, callbackUrl(state)), cookie: cookie(state, stateLifetime) };
    },
    async finishLogin(state: unknown, params: URLSearchParams, signedCookie: unknown) {
      if (typeof state !== "string" || state !== sessions.verify(signedCookie) || isRosterAccount(state)) {
        return null;
      }
      if (params.get("state") !== state) return null;
      const assertion = identity.readAssertion(params, callbackUrl(state));
      if (!assertion || !isRosterAccount(assertion.account) || !(await assertion.verify())) return null;
      return { location: origin + "/#hub?tab=room", cookie: cookie(assertion.account, sessionLifetime) };
    },
    sessionOwner: sessions.verify,
    clearSession: () => cookie("", 0),
  };
}
