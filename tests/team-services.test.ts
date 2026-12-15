import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import type { TeamIdentityProvider } from "../server/application/ports/TeamAuth.ts";
import type { RoomDeletion, TeamRoomRepository } from "../server/application/ports/TeamRoomRepository.ts";
import { teamAuthService } from "../server/application/teamAuthService.ts";
import { teamRoomService } from "../server/application/teamRoomService.ts";
import { roomEntry, type RoomEntry } from "../server/domain/team/teamRoomRules.ts";
import { signedSession } from "../server/infrastructure/team/signedSession.ts";
import { players } from "../shared/players.ts";

const now = Date.parse("2026-12-15T00:00:00Z");
const secret = "synthetic-test-key-for-team-service-tests";
const admin = players.find((player) => player.name === "Brotato")!.steamId;
const member = players.find((player) => player.steamId !== admin)!.steamId;
const outsider = "00000000000000000";

test("issued sessions match the old wire format and require a signed, unexpired integer timestamp", () => {
  let clock = now;
  const sessions = signedSession(secret, () => clock);
  const legacyCookie = (id: string, expiry: string) => {
    const raw = id + "." + expiry;
    return raw + "." + createHmac("sha256", secret).update(raw).digest("hex");
  };
  const legacy = legacyCookie(member, String(now + 1000));
  assert.equal(sessions.sign(member, 1), legacy);
  assert.equal(sessions.verify(legacy), member);
  for (const cookie of [
    legacyCookie(member, "Infinity"),
    legacyCookie(member, "9007199254740992"),
    legacy.replace(member, admin),
    legacy + ".",
    { value: legacy },
    legacyCookie("", String(now + 1000)),
  ]) {
    assert.equal(sessions.verify(cookie), null);
  }
  clock += 1000;
  assert.equal(sessions.verify(legacy), null);
  assert.equal(sessions.verify(sessions.sign("", 0)), null);
});

test("authentication checks state and roster before asking the provider to verify a callback", async () => {
  const origin = "https://team.invalid";
  const state = "41a036c7-4ccf-4902-8a60-8205784172a8";
  const sessions = signedSession(secret, () => now);
  const callbackUrl = origin + "/api/team?state=" + state;
  const params = new URLSearchParams({ state });
  let checked = 0;
  let account = outsider;
  let valid = false;
  const identity: TeamIdentityProvider = {
    loginUrl(realm, returnTo) {
      assert.equal(realm, origin);
      assert.equal(returnTo, callbackUrl);
      return "https://identity.invalid";
    },
    readAssertion(fields, returnTo) {
      assert.equal(fields, params);
      assert.equal(returnTo, callbackUrl);
      return {
        account,
        async verify() {
          checked++;
          return valid;
        },
      };
    },
  };
  const auth = teamAuthService(sessions, identity, origin, () => state);
  const login = auth.startLogin();
  assert.deepEqual(login, {
    location: "https://identity.invalid",
    cookie: { value: sessions.sign(state, 600), maxAge: 600 },
  });
  assert.equal(await auth.finishLogin([state], params, login.cookie.value), null);
  assert.equal(await auth.finishLogin(state, params, sessions.sign(member, 600)), null);
  assert.equal(await auth.finishLogin(state, new URLSearchParams({ state: "other" }), login.cookie.value), null);
  assert.equal(await auth.finishLogin(state, params, login.cookie.value), null);
  assert.equal(checked, 0);
  account = member;
  assert.equal(await auth.finishLogin(state, params, login.cookie.value), null);
  assert.equal(checked, 1);
  valid = true;
  assert.deepEqual(await auth.finishLogin(state, params, login.cookie.value), {
    location: origin + "/#hub?tab=room",
    cookie: { value: sessions.sign(member, 604800), maxAge: 604800 },
  });
  assert.equal(checked, 2);
});

test("room operations authorize the caller before storage and grant only the intended deletion scope", async () => {
  const reads: string[] = [];
  const creates: { owner: string; entry: RoomEntry }[] = [];
  const deletes: { id: string; scope: RoomDeletion }[] = [];
  const repository: TeamRoomRepository = {
    async listVisible(viewer) {
      reads.push(viewer);
      return [];
    },
    async create(owner, entry) {
      creates.push({ owner, entry });
    },
    async remove(id, scope) {
      deletes.push({ id, scope });
    },
  };
  const room = teamRoomService(repository, () => now);
  const entry = { kind: "post", ref: "thread", body: " hello " } as const;
  const remove = { type: "remove", id: "b08e5afa-031d-4940-bbbe-fabc72c2f59d" } as const;
  assert.deepEqual(await room.read(outsider), { enabled: true });
  assert.equal(await room.write(outsider, remove), null);
  assert.equal(await room.write(null, { type: "create", input: entry }), null);
  assert.equal(await room.write(member, { type: "create", input: { ...entry, body: " \n " } }), null);
  assert.deepEqual(await room.write(member, { type: "logout" }), { logout: true, data: { enabled: true } });
  assert.deepEqual([reads, creates, deletes], [[], [], []]);
  assert.deepEqual(await room.write(member, { type: "create", input: entry }), {
    logout: false,
    data: { enabled: true, id: member, admin: false, items: [] },
  });
  await room.write(member, remove);
  await room.write(admin, remove);
  assert.deepEqual(creates, [{ owner: member, entry }]);
  assert.deepEqual(reads, [member, member, admin]);
  assert.deepEqual(deletes, [
    { id: remove.id, scope: { scope: "owner", owner: member } },
    { id: remove.id, scope: { scope: "moderator" } },
  ]);
});

test("prediction entry preserves the original ticket and requires its UTC date and exact answer range", () => {
  const day = "2026-12-15";
  const body = JSON.stringify(["true", admin, admin, "60", member, "false"], null, " ");
  const pick = { kind: "pick", ref: day, body };
  assert.deepEqual(roomEntry(pick, day), pick);
  assert.equal(roomEntry(pick, "2026-12-16"), null);
  for (const invalid of ["null", body.replace('"60"', '"61"'), body.replace('"60"', '"01"')]) {
    assert.equal(roomEntry({ ...pick, body: invalid }, day), null);
  }
});
