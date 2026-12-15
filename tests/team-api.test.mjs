import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import team from "../api/team.ts";
import { players } from "../shared/players.ts";

const origin = "https://nupix.vercel.app";
const steam = "https://steamcommunity.com/openid/login";
const namespace = "http://specs.openid.net/auth/2.0";
const now = Date.parse("2026-12-15T00:00:00Z");
const day = "2026-12-15";
const config = {
  SUPABASE_URL: "https://room.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "fixture-only-role",
  NUPIX_SESSION_SECRET: "synthetic-test-secret-for-room-only",
};
const table = config.SUPABASE_URL + "/rest/v1/nupix_room?";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};
const admin = players.find((player) => player.name === "Brotato").steamId;
const member = players.find((player) => player.steamId !== admin).steamId;
const outsider = "00000000000000000";
const jsonHeaders = { origin, "content-type": "application/json; charset=utf-8" };

function session(id, expires = now + 60000) {
  const raw = id + "." + expires;
  return raw + "." + createHmac("sha256", config.NUPIX_SESSION_SECRET).update(raw).digest("hex");
}

function room(t, respond = () => Response.json([])) {
  const original = process.env;
  process.env = { ...config };
  t.after(() => {
    process.env = original;
  });
  t.mock.timers.enable({ apis: ["Date"], now });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    return respond(url, options);
  });

  async function request({ method = "GET", cookie, headers = jsonHeaders, body, url = "/api/team" } = {}) {
    const query = Object.fromEntries(new URL(url, origin).searchParams);
    const result = { status: 200, headers: {} };
    await team(
      { method, url, query, cookies: { "__Host-nupix": cookie }, headers, body },
      {
        setHeader(key, value) {
          result.headers[key] = value;
        },
        status(code) {
          result.status = code;
          return this;
        },
        json(data) {
          result.body = data;
        },
        redirect(code, location) {
          result.status = code;
          result.location = location;
        },
      },
    );
    for (const [key, value] of Object.entries(privateHeaders)) assert.equal(result.headers[key], value);
    assert.ok(!JSON.stringify(result).includes(config.SUPABASE_SERVICE_ROLE_KEY));
    assert.ok(!JSON.stringify(result).includes(config.NUPIX_SESSION_SECRET));
    return result;
  }
  const post = (body, id = member) => request({ method: "POST", cookie: session(id), body });
  return { request, post, calls };
}

function checkQuery(url, expected) {
  const [endpoint] = url.split("?");
  assert.equal(endpoint + "?", table);
  assert.deepEqual([...new URL(url).searchParams.entries()], Object.entries(expected));
}

function checkVisibleQuery(url, viewer) {
  checkQuery(url, { or: "(kind.neq.save,owner.eq." + viewer + ")", order: "created.desc", limit: "1000" });
}

function denied(result) {
  assert.equal(result.status, 403);
  assert.deepEqual(result.body, { error: "Sign in with a roster account" });
  assert.equal(result.headers["Set-Cookie"], undefined);
  assert.equal(result.location, undefined);
}

function checkCookie(result, id, seconds) {
  const value = session(id, now + seconds * 1000);
  assert.equal(
    result.headers["Set-Cookie"],
    `__Host-nupix=${value}; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=${seconds}`,
  );
  return value;
}

test("missing configuration or a short secret disables the room before login or storage", async (t) => {
  const { request, calls } = room(t);
  for (const key of Object.keys(config)) {
    delete process.env[key];
    const result = await request({ url: "/api/team?login=1" });
    assert.deepEqual(result.body, { enabled: false });
    assert.equal(result.headers["Set-Cookie"], undefined);
    process.env[key] = config[key];
  }
  process.env.NUPIX_SESSION_SECRET = "x".repeat(31);
  assert.deepEqual((await request()).body, { enabled: false });
  assert.deepEqual(calls, []);
});

test("anonymous, expired, malformed, tampered and non-roster sessions never access storage", async (t) => {
  const { request, calls } = room(t);
  for (const cookie of [
    undefined,
    member,
    session(member, now - 1),
    session(member, now),
    session(outsider),
    session(member).replace(member, admin),
    member + "." + (now + 1) + ".short",
    [session(member)],
    session(member) + ".extra",
  ]) {
    const read = await request({ cookie });
    assert.equal(read.status, 200);
    assert.deepEqual(read.body, { enabled: true });
    denied(await request({ method: "POST", cookie, body: { kind: "logout" } }));
  }
  denied(await request({ method: "PUT", cookie: session(member) }));
  assert.deepEqual(calls, []);
});

function callback(state, account = member, changes = {}) {
  const identity = "https://steamcommunity.com/openid/id/" + account;
  const fields = {
    ns: namespace,
    mode: "id_res",
    op_endpoint: steam,
    identity,
    claimed_id: identity,
    return_to: origin + "/api/team?state=" + state,
    response_nonce: "2026-12-14T23:59:58Zfixture",
    signed: "op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    assoc_handle: "fixture",
    sig: "test-signature",
    ...changes,
  };
  const params = new URLSearchParams({ state });
  for (const [key, value] of Object.entries(fields)) params.set("openid." + key, value);
  return "/api/team?" + params;
}

test("Steam login binds a short-lived state, verifies with Steam, then issues a seven-day roster session", async (t) => {
  const { request, calls } = room(t, (url) =>
    url === steam ? new Response("ns:" + namespace + "\r\nis_valid:true\r\n") : Response.json([]),
  );
  const login = await request({
    url: "/api/team?login=1",
    headers: { host: "other.invalid", "x-forwarded-host": "other.invalid" },
  });
  assert.equal(login.status, 302);
  const redirect = new URL(login.location);
  assert.equal(redirect.origin + redirect.pathname, steam);
  const params = redirect.searchParams;
  assert.equal(params.get("openid.mode"), "checkid_setup");
  assert.equal(params.get("openid.realm"), origin + "/");
  assert.equal(params.get("openid.identity"), namespace + "/identifier_select");
  const state = new URL(params.get("openid.return_to")).searchParams.get("state");
  assert.match(state, /^[a-f0-9-]{36}$/);
  assert.equal(params.get("openid.return_to"), origin + "/api/team?state=" + state);
  const cookie = checkCookie(login, state, 600);
  const result = await request({ cookie, url: callback(state) });
  assert.equal(calls.length, 1);
  const [check] = calls;
  assert.equal(check.url, steam);
  assert.equal(check.method, "POST");
  assert.equal(check.redirect, "error");
  assert.equal(check.body.has("state"), false);
  assert.equal(check.body.get("openid.mode"), "check_authentication");
  assert.equal(check.body.get("openid.sig"), "test-signature");
  assert.equal(result.status, 303);
  assert.equal(result.location, origin + "/#hub?tab=room");
  const authenticated = checkCookie(result, member, 604800);
  assert.deepEqual((await request({ cookie: authenticated })).body, {
    enabled: true,
    id: member,
    admin: false,
    items: [],
  });
});

test("callback rejects incorrect binding, identity, signed fields, provider and nonce before verification", async (t) => {
  const { request, calls } = room(t);
  const state = "pending-login";
  const cookie = session(state);
  for (const url of [
    callback("unrelated"),
    callback(state).split("&openid.signed=")[0],
    callback(state, outsider),
    callback(state) + "&openid.mode=id_res",
    callback(state) + "&state=" + state,
    ...[
      { identity: "invalid" },
      { claimed_id: "different" },
      { mode: "cancel" },
      { ns: "other" },
      { op_endpoint: "https://other.invalid/" },
      { return_to: origin + "/" },
      { response_nonce: "2026-12-14T23:50:00Zpast" },
      { response_nonce: "2026-12-15T00:10:00Zfuture" },
      { response_nonce: "invalid" },
      { signed: "op_endpoint,claimed_id,identity,return_to,assoc_handle" },
    ].map((fields) => callback(state, member, fields)),
  ])
    denied(await request({ cookie, url }));
  denied(await request({ cookie: session(member), url: callback(member) }));
  denied(await request({ cookie: session(state, now), url: callback(state) }));
  assert.deepEqual(calls, []);
});

test("a negative Steam verdict or non-success status cannot issue a session", async (t) => {
  const replies = [new Response("is_valid:false"), new Response("is_valid:true", { status: 503 })];
  const { request, calls } = room(t, () => replies.shift());
  const input = { cookie: session("pending"), url: callback("pending") };
  denied(await request(input));
  denied(await request(input));
  assert.deepEqual(
    calls.map((c) => c.url),
    [steam, steam],
  );
});

test("room writes require the expected origin, JSON and bounded fields, including for logout", async (t) => {
  const { request, post, calls } = room(t);
  for (const headers of [
    {},
    { ...jsonHeaders, origin: "https://other.invalid" },
    { origin },
    { origin, "content-type": "text/plain" },
    { origin, "content-type": "application/jsonp" },
  ]) {
    denied(await request({ method: "POST", cookie: session(member), headers, body: { kind: "logout" } }));
  }
  const valid = { kind: "post", ref: "message", body: "hello" };
  for (const change of [
    { kind: "unknown" },
    { ref: null },
    { ref: "" },
    { ref: "r".repeat(301) },
    { body: 0 },
    { body: "  " },
    { body: "x".repeat(501) },
    { kind: "plan", body: "x".repeat(12001) },
    { remove: true },
    { remove: "invalid" },
  ]) {
    denied(await post({ ...valid, ...change }));
  }
  denied(await post(null));
  const logout = await post({ kind: "logout" });
  assert.deepEqual(logout.body, { enabled: true });
  checkCookie(logout, "", 0);
  assert.deepEqual(calls, []);
});

test("write requests accept the JSON media type with optional parameters and reject unsupported types", async (t) => {
  const { request, calls } = room(t);
  const body = { kind: "post", ref: "message", body: "hello" };
  const send = (mediaType) =>
    request({
      method: "POST",
      cookie: session(member),
      headers: { origin, "content-type": mediaType },
      body,
    });

  for (const type of [
    undefined,
    "application/jsonp",
    "application/problem+json",
    "text/plain",
    "application/json, text/plain",
    "application/json; charset",
    ["application/json"],
  ])
    denied(await send(type));
  assert.deepEqual(calls, []);

  for (const type of [
    "application/json",
    "application/json; charset=utf-8",
    'Application/JSON; Charset="UTF-8"',
  ]) {
    const result = await send(type);
    assert.deepEqual(result.body, { enabled: true, id: member, admin: false, items: [] });
    const [write, read] = calls.splice(0);
    assert.equal(write.method, "POST");
    assert.deepEqual(JSON.parse(write.body), { owner: member, ...body });
    assert.equal(read.method, "GET");
  }
});

test("writes take the owner from the session and request only public items or the reader's own saves", async (t) => {
  const items = [{ owner: member, kind: "save", ref: "clip", body: "saved" }];
  const { post, calls } = room(t, (_url, { method }) =>
    method === "GET" ? Response.json(items) : new Response(null, { status: 201 }),
  );
  for (const item of [
    { kind: "post", ref: "r".repeat(300), body: "x".repeat(500) },
    { kind: "plan", ref: "tactic", body: "x".repeat(12000) },
    { kind: "save", ref: "clip", body: "saved" },
    { kind: "vote", ref: "message", body: "★" },
  ]) {
    const result = await post({ ...item, owner: admin, admin: true });
    assert.deepEqual(result.body, { enabled: true, id: member, admin: false, items });
    const [write, read] = calls.splice(0);
    assert.equal(write.url, table);
    assert.equal(write.method, "POST");
    assert.deepEqual(JSON.parse(write.body), { ...item, owner: member });
    assert.equal(read.method, "GET");
    checkVisibleQuery(read.url, member);
    for (const call of [write, read]) {
      assert.equal(call.headers.apikey, config.SUPABASE_SERVICE_ROLE_KEY);
      assert.equal(call.headers.Authorization, "Bearer " + config.SUPABASE_SERVICE_ROLE_KEY);
      assert.equal(call.redirect, "error");
    }
  }
});

test("deletion scopes regular users to their own items and excludes picks even for administrators", async (t) => {
  const { post, calls } = room(t);
  const remove = "649c31f7-12ae-4d51-8d85-02f433527e51";
  for (const id of [member, admin]) {
    const result = await post({ remove, admin: true }, id);
    assert.equal(result.body.admin, id === admin);
    assert.equal(calls.length, 2);
    const [deletion, read] = calls.splice(0);
    assert.equal(deletion.method, "DELETE");
    checkQuery(deletion.url, {
      id: "eq." + remove,
      kind: "neq.pick",
      ...(id === admin ? {} : { owner: "eq." + member }),
    });
    checkVisibleQuery(read.url, id);
  }
});

test("only UUID-shaped deletion IDs can reach the repository", async (t) => {
  const { post, calls } = room(t);
  const uuid = "6AE1E135-2055-7A29-8BC1-47EB9D096CB3";
  for (const remove of [
    "",
    uuid.slice(1),
    uuid + "f",
    "6AE1E13-52055-7A29-8BC1-47EB9D096CB3",
    uuid.replace("A", "G"),
    "-".repeat(36),
    true,
    0,
    null,
    [uuid],
  ]) {
    denied(await post({ remove, kind: "post", ref: "message", body: "hello" }));
  }
  assert.deepEqual(calls, []);
  assert.equal((await post({ remove: uuid })).status, 200);
  const [deletion, read] = calls;
  assert.equal(deletion.method, "DELETE");
  checkQuery(deletion.url, { id: "eq." + uuid, kind: "neq.pick", owner: "eq." + member });
  assert.equal(read.method, "GET");
});

test("picks accept six typed answers for the current UTC date and enforce roster and round bounds", async (t) => {
  const { post, calls } = room(t);
  const answers = ["true", member, admin, "21", admin, "false"];
  const pick = (body, ref = day) => post({ kind: "pick", ref, body });
  denied(await pick("bad JSON"));
  denied(await pick(JSON.stringify(answers), "2026-12-14"));
  denied(await pick(JSON.stringify(answers.slice(0, 5))));
  for (const [index, value] of [
    [0, true],
    [0, "yes"],
    [1, outsider],
    [2, outsider],
    [3, "0"],
    [3, "61"],
    [3, "2.5"],
    [4, outsider],
    [5, "1"],
  ]) {
    denied(await pick(JSON.stringify(answers.with(index, value))));
  }
  assert.deepEqual(calls, []);
  for (const rounds of ["1", "60"]) {
    const body = JSON.stringify(answers.with(3, rounds));
    assert.equal((await pick(body)).status, 200);
    assert.deepEqual(JSON.parse(calls.shift().body), { owner: member, kind: "pick", ref: day, body });
    assert.equal(calls.shift().method, "GET");
  }
});

test("Steam transport and storage failures return a private generic response without leaking provider data", async (t) => {
  const replies = [
    () => {
      throw new TypeError("private transport detail");
    },
    () => new Response("private conflict detail", { status: 409 }),
    () => new Response("private malformed JSON"),
  ];
  const { request, post, calls } = room(t, () => replies.shift()());
  const failed = [
    await request({ cookie: session("state"), url: callback("state") }),
    await post({ kind: "vote", ref: "message", body: "★" }),
    await request({ cookie: session(member) }),
  ];
  assert.deepEqual(
    calls.map((c) => c.method),
    ["POST", "POST", "GET"],
  );
  for (const result of failed) {
    assert.deepEqual(result, {
      status: 503,
      headers: privateHeaders,
      body: { error: "Room unavailable or duplicate entry" },
    });
  }
});

function deadline(t) {
  const controller = new AbortController();
  const timeout = t.mock.method(AbortSignal, "timeout", (milliseconds) => {
    assert.equal(milliseconds, 8000);
    return controller.signal;
  });
  const expire = () => controller.abort(new DOMException("Fixture deadline", "TimeoutError"));
  function interruptedBody(method, bodyError) {
    const response = new Response(
      new ReadableStream({
        start(stream) {
          controller.signal.addEventListener("abort", () => stream.error(bodyError ?? controller.signal.reason), {
            once: true,
          });
        },
      }),
    );
    const consume = response[method].bind(response);
    t.mock.method(response, method, () => {
      const bytes = consume();
      expire();
      return bytes;
    });
    return response;
  }
  return { controller, timeout, expire, interruptedBody };
}

test("Steam verification can time out during response-body consumption without issuing a session", async (t) => {
  const { controller, timeout, interruptedBody } = deadline(t);
  const { request, calls } = room(t, () =>
    interruptedBody("text", new DOMException("Response body was aborted", "AbortError")),
  );
  const result = await request({ cookie: session("pending"), url: callback("pending") });
  assert.deepEqual(result, {
    status: 503,
    headers: privateHeaders,
    body: { error: "Room unavailable or duplicate entry" },
  });
  assert.equal(timeout.mock.callCount(), 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, steam);
  assert.equal(calls[0].signal, controller.signal);
  assert.equal(controller.signal.aborted, true);
});

test("a mutation and its follow-up read share the same deadline through body consumption", async (t) => {
  const { controller, timeout, interruptedBody } = deadline(t);
  const { post, calls } = room(t, (_url, { method }) =>
    method === "POST" ? new Response(null, { status: 201 }) : interruptedBody("json"),
  );
  const result = await post({ kind: "post", ref: "thread", body: "hello" });
  assert.equal(result.status, 503);
  assert.deepEqual(result.body, { error: "Room unavailable or duplicate entry" });
  assert.equal(timeout.mock.callCount(), 1);
  assert.deepEqual(
    calls.map((call) => call.method),
    ["POST", "GET"],
  );
  assert.ok(calls.every((call) => call.signal === controller.signal));
});

test("an exhausted mutation budget prevents the follow-up fetch and does not retry the delete", async (t) => {
  const { expire } = deadline(t);
  const { post, calls } = room(t, () => {
    expire();
    return new Response(null, { status: 204 });
  });
  const result = await post({ remove: "649c31f7-12ae-4d51-8d85-02f433527e51" });
  assert.equal(result.status, 503);
  assert.deepEqual(
    calls.map((call) => call.method),
    ["DELETE"],
  );
});

test("unexpected handler failures are distinguishable in logs without exposing sensitive details", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const { request } = room(t, () => {
    throw new Error("fixture with privileged upstream details");
  });
  const result = await request({ cookie: session(member) });
  assert.deepEqual(result, {
    status: 503,
    headers: privateHeaders,
    body: { error: "Room unavailable or duplicate entry" },
  });
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["Unexpected team room request failure"]],
  );
});
