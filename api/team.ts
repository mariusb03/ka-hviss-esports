import type { VercelRequest, VercelResponse } from "@vercel/node";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { playerIds } from "../shared/players.ts";
const host = "https://nupix.vercel.app",
  steam = "https://steamcommunity.com/openid/login",
  ns = "http://specs.openid.net/auth/2.0",
  admin = "76561198285667407";
export default async function team(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, NUPIX_SESSION_SECRET: secret } = process.env;
  if (!url || !key || !secret || secret.length < 32) return res.json({ enabled: false });
  const sign = (s: string) => createHmac("sha256", secret).update(s).digest("hex");
  function cookie(value: string, seconds: number) {
    const raw = value + "." + (Date.now() + seconds * 1000);
    res.setHeader(
      "Set-Cookie",
      "__Host-nupix=" + raw + "." + sign(raw) + "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=" + seconds,
    );
  }
  const [id, exp, mac = ""] = (req.cookies["__Host-nupix"] ?? "").split(".");
  const valid =
    Number(exp) > Date.now() &&
    /^[a-f0-9]{64}$/.test(mac) &&
    timingSafeEqual(Buffer.from(mac), Buffer.from(sign(id + "." + exp)));
  const denied = () => res.status(403).json({ error: "Sign in with a roster account" });
  try {
    if (req.method === "GET" && req.query.login === "1") {
      const state = randomUUID();
      cookie(state, 600);

      return res.redirect(
        302,
        steam +
          "?" +
          new URLSearchParams({
            "openid.ns": ns,
            "openid.mode": "checkid_setup",
            "openid.return_to": host + "/api/team?state=" + state,
            "openid.realm": host + "/",
            "openid.identity": ns + "/identifier_select",
            "openid.claimed_id": ns + "/identifier_select",
          }),
      );
    }
    if (req.method === "GET" && req.query.state) {
      const params = new URL(req.url!, host).searchParams;
      if ([...params.keys()].some((k) => params.getAll(k).length !== 1)) return denied();
      const get = (k: string) => params.get("openid." + k) ?? "";
      const account = get("identity").match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
      const stamp = Date.parse(get("response_nonce").slice(0, 20));
      if (
        !valid ||
        id !== req.query.state ||
        playerIds.has(id) ||
        !account ||
        !playerIds.has(account) ||
        get("mode") !== "id_res" ||
        get("ns") !== ns ||
        get("op_endpoint") !== steam ||
        get("claimed_id") !== get("identity") ||
        get("return_to") !== host + "/api/team?state=" + id ||
        !(Math.abs(Date.now() - stamp) < 600000) ||
        !["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"].every((k) =>
          get("signed").split(",").includes(k),
        )
      )
        return denied();
      params.delete("state");
      params.set("openid.mode", "check_authentication");
      const check = await fetch(steam, { method: "POST", body: params, redirect: "error" });
      if (!check.ok || !/^is_valid:true\r?$/m.test(await check.text())) return denied();
      cookie(account, 604800);
      return res.redirect(303, host + "/#hub?tab=room");
    }
    if (!valid || !playerIds.has(id)) return req.method === "GET" ? res.json({ enabled: true }) : denied();
    const db = async (query: string, method = "GET", body?: object) => {
      const r = await fetch(url + "/rest/v1/nupix_room?" + query, {
        method,
        headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
        redirect: "error",
      });
      if (!r.ok) throw Error();
      return method === "GET" ? r.json() : null;
    };
    if (req.method === "POST") {
      if (req.headers.origin !== host || !req.headers["content-type"]?.startsWith("application/json"))
        return denied();
      const { kind, ref, body, remove } = req.body ?? {};
      if (kind === "logout") {
        cookie("", 0);
        return res.json({ enabled: true });
      }
      if (remove) {
        if (typeof remove !== "string" || !/^[a-f0-9-]{36}$/.test(remove)) return denied();
        await db("id=eq." + remove + "&kind=neq.pick" + (id === admin ? "" : "&owner=eq." + id), "DELETE");
      } else {
        if (
          !["post", "save", "vote", "plan", "pick"].includes(kind) ||
          typeof ref !== "string" ||
          !ref ||
          ref.length > 300 ||
          typeof body !== "string" ||
          !body.trim() ||
          body.length > (kind === "plan" ? 12000 : 500)
        )
          return denied();
        if (kind === "pick" && (ref !== new Date().toISOString().slice(0, 10) || !validTicket(body)))
          return denied();
        await db("", "POST", { owner: id, kind, ref, body });
      }
    } else if (req.method !== "GET") return denied();
    return res.json({
      enabled: true,
      id,
      admin: id === admin,
      items: await db("or=(kind.neq.save,owner.eq." + id + ")&order=created.desc&limit=1000"),
    });
  } catch {
    return res.status(503).json({ error: "Room unavailable or duplicate entry" });
  }
}

function validTicket(body: string) {
  try {
    const p = JSON.parse(body);
    return (
      Array.isArray(p) &&
      p.length === 6 &&
      p.every((x) => typeof x === "string") &&
      [0, 5].every((i) => ["true", "false"].includes(p[i])) &&
      [1, 2, 4].every((i) => playerIds.has(p[i])) &&
      /^([1-9]|[1-5][0-9]|60)$/.test(p[3])
    );
  } catch {
    return false;
  }
}
