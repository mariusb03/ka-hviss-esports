import { expect, test } from "./helpers/browser.ts";
import { brotato, oldPick, roomFixture, roomRoute, sharedClip, testDate } from "./fixtures/data.ts";

test("a pending authenticated submission cannot be sent twice @timing", async ({ page, mock }) => {
  const release = Promise.withResolvers<void>();
  mock.respond("/api/team", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: roomFixture() });
      return;
    }
    const pending = route.request().postDataJSON();
    await release.promise;
    await route.fulfill({
      json: roomFixture([{ owner: brotato.steamId, id: pending.ref, ...pending, created: testDate }, oldPick]),
    });
  });
  await page.goto(roomRoute);
  const message = page.getByRole("textbox", { name: "Team message" });
  await message.fill("Controlled submission");
  try {
    const calls = await message.evaluate((input) => {
      const fetch = window.fetch;
      let writes = 0;
      window.fetch = ((url, options) => {
        if (url === "/api/team" && options?.method === "POST") writes++;
        return fetch(url, options);
      }) as typeof fetch;
      try {
        const form = (input as HTMLInputElement).form!;
        form.requestSubmit();
        form.requestSubmit();
        return writes;
      } finally {
        window.fetch = fetch;
      }
    });
    expect(calls).toBe(1);
    await expect(page.getByRole("button", { name: "Post", exact: true })).toBeDisabled();
  } finally {
    release.resolve();
  }
  await expect(page.getByText(/Brotato.*Controlled submission/)).toBeVisible();
  await expect(message).toHaveValue("");
  await message.fill("A new submission");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText(/Brotato.*A new submission/)).toBeVisible();
  expect(mock.requests.filter(({ path, method }) => path === "/api/team" && method === "POST")).toHaveLength(2);
});

test("room loading leads to offline practice and a locally persisted ticket", async ({ page, mock }) => {
  const ready = Promise.withResolvers<void>();
  mock.respond("/api/team", async (route) => {
    await ready.promise;
    await route.fulfill({ json: { enabled: false } });
  });
  await page.clock.setFixedTime(new Date(testDate));
  await page.addInitScript((pick) => {
    if (!localStorage.getItem("nupix:predictions")) {
      localStorage.setItem("nupix:predictions", JSON.stringify([pick]));
    }
  }, oldPick);
  await page.goto(roomRoute);
  try {
    await expect(page.getByText("Checking connection…")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lock picks" })).toBeDisabled();
  } finally {
    ready.resolve();
  }
  await expect(page.getByText(/Team sync is offline/)).toBeVisible();
  await expect(page.getByText("Brotato · 3 / 3 points")).toBeVisible();
  await expect(page.getByText(/If locked now, games finishing from approximately.*1:00:00 PM/)).toBeVisible();
  await page.getByRole("combobox", { name: "Rounds" }).selectOption("19");
  await page.getByRole("button", { name: "Lock picks" }).click();
  await expect(page.getByText("Today’s ticket is locked.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Today’s ticket is locked.")).toBeVisible();
  expect(mock.requests.filter(({ method }) => method === "POST")).toEqual([]);
});

test("unavailable practice storage reports failure and leaves the ticket unlocked", async ({ page, mock }) => {
  mock.respond("/api/team", (route) => route.fulfill({ json: { enabled: true } }));
  await page.addInitScript(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === "nupix:predictions") throw new DOMException("Fixture storage disabled", "QuotaExceededError");
      store.call(this, name, value);
    };
  });
  await page.goto(roomRoute);
  await expect(page.getByRole("link", { name: /Sign in through Steam/ })).toBeVisible();
  await page.getByRole("button", { name: "Lock picks" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Could not save" })).toBeVisible();
  await expect(page.getByText("Today’s ticket is locked.")).toHaveCount(0);
  expect(mock.requests.filter(({ method }) => method === "POST")).toEqual([]);
});

test("private favorites back up and restore, and a failed remote write stays remote", async ({ page, mock }) => {
  const favorite = sharedClip.id + "/" + sharedClip.key;
  const saved = {
    kind: "save",
    id: "fixture-private-favorite",
    owner: brotato.steamId,
    created: testDate,
    body: "★",
    ref: favorite,
  };
  const local = sharedClip.id + "/14-15359";
  await page.addInitScript((clip) => {
    localStorage.setItem("nupix:favorite-clips", JSON.stringify([clip]));
  }, local);
  mock.respond("/api/team", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      await route.fulfill({ json: roomFixture([saved]) });
    } else if (request.postDataJSON().kind === "save") {
      expect(request.postDataJSON()).toEqual({ kind: "save", body: "★", ref: local });
      await route.fulfill({ json: roomFixture([saved, { ...saved, id: "fixture-backup", ref: local }]) });
    } else {
      await route.fulfill({ status: 503, json: { error: "Fixture mutation failed" } });
    }
  });
  await page.goto(roomRoute);
  const backup = page.getByRole("button", { name: "Back up " + local });
  await backup.click();
  await expect(backup).toHaveCount(0);
  await page.getByRole("button", { name: "Restore favorites" }).click();
  await expect(page.getByText("Favorites merged on this device.")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nupix:favorite-clips") ?? "[]"))).toEqual([
    local,
    favorite,
  ]);
  await page.getByRole("button", { name: "Lock picks" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Could not save" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("nupix:predictions"))).toBeNull();
  await expect(page.getByRole("button", { name: "Lock picks" })).toBeEnabled();
  expect(mock.requests.filter(({ path, method }) => path === "/api/team" && method === "POST")).toHaveLength(2);
});
test("squad vote uses an authenticated match reference and preserves chat drafts", async ({ page, mock }) => {
  mock.respond("/api/team", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: roomFixture() });
    const entry = route.request().postDataJSON();
    expect(entry).toMatchObject({ kind: "vote", ref: expect.stringMatching(/^reaction:/), body: "fire" });
    await route.fulfill({
      json: roomFixture([{ ...entry, owner: brotato.steamId, id: "vote-id", created: testDate }]),
    });
  });
  await page.goto(roomRoute);
  const chat = page.getByLabel("Team message");
  await chat.fill("Keep my draft");
  const vote = page.getByRole("button", { name: /On fire/ });
  await vote.click();
  await expect(vote).toHaveAttribute("aria-pressed", "true");
  await expect(vote).toBeDisabled();
  await expect(chat).toHaveValue("Keep my draft");
});
