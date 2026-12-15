import type { TeamIdentityProvider } from "../../application/ports/TeamAuth.ts";
import { teamUpstream } from "./upstream.ts";

const endpoint = "https://steamcommunity.com/openid/login";
const namespace = "http://specs.openid.net/auth/2.0";
const fields = ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"];
const nonceWindowMs = 600_000;

export function steamOpenIdClient(signal: AbortSignal, now = Date.now): TeamIdentityProvider {
  return {
    loginUrl(origin, returnTo) {
      const identifier = namespace + "/identifier_select";
      return (
        endpoint +
        "?" +
        new URLSearchParams({
          "openid.ns": namespace,
          "openid.mode": "checkid_setup",
          "openid.return_to": returnTo,
          "openid.realm": origin + "/",
          "openid.identity": identifier,
          "openid.claimed_id": identifier,
        })
      );
    },
    readAssertion(params, returnTo) {
      const keys = [...params.keys()];
      if (keys.length !== new Set(keys).size) return null;

      const get = (key: string) => params.get("openid." + key) ?? "";
      const account = get("identity").match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
      const stamp = Date.parse(get("response_nonce").slice(0, 20));
      const signed = new Set(get("signed").split(","));
      if (
        !account ||
        get("mode") !== "id_res" ||
        get("ns") !== namespace ||
        get("op_endpoint") !== endpoint ||
        get("claimed_id") !== get("identity") ||
        get("return_to") !== returnTo ||
        !(Math.abs(now() - stamp) < nonceWindowMs) ||
        !fields.every((key) => signed.has(key))
      ) {
        return null;
      }

      const body = new URLSearchParams(params);
      body.delete("state");
      body.set("openid.mode", "check_authentication");
      return {
        account,
        verify: () =>
          teamUpstream(signal, async () => {
            const response = await fetch(endpoint, { method: "POST", body, redirect: "error", signal });
            return response.ok && /^is_valid:true\r?$/m.test(await response.text());
          }),
      };
    },
  };
}
