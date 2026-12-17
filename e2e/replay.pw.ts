import { expect, test } from "./helpers/browser.ts";
import { replayId, replayRoute, testDate } from "./fixtures/data.ts";

test("a published replay seeks, follows players, selects floors, plays at speed and chains rounds @timing", async ({
  page,
}) => {
  await page.goto(replayRoute + "/rounds/1?at=12000");
  const seek = page.getByRole("slider", { name: "Replay time" });
  await expect(seek).toHaveValue("12000");
  const odds = page.getByRole("region", { name: "In-round win probability" });
  await expect(odds.getByText("Estimate", { exact: true })).toBeVisible();
  await odds.getByText(/^Odds timeline/).click();
  const oddsSeek = odds.getByRole("slider", { name: "Seek round odds" });
  await expect(oddsSeek).toHaveValue("12000");
  await oddsSeek.press("ArrowRight");
  await expect(seek).toHaveValue("13000");
  await oddsSeek.press("ArrowLeft");
  await expect(seek).toHaveValue("12000");
  await expect(oddsSeek).toHaveValue("12000");
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30_000));
  await page.getByRole("button", { name: "Forward 5 seconds" }).dispatchEvent("click");
  await expect(seek).toHaveValue("17000");
  await page.getByText("Display & tactics", { exact: true }).click();
  const floors = page.getByRole("group", { name: "Nuke floor" });
  await floors.getByRole("button", { name: "Lower", exact: true }).click();
  await expect(floors.getByRole("button", { name: "Lower", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: /nuke lower floor/i })).toBeVisible();
  const follow = page.getByRole("combobox", { name: "Follow player" });
  const name = await follow.getByRole("option", { name: /^Brotato \(/ }).getAttribute("value");
  expect(name).not.toBeNull();
  await follow.selectOption(name!);
  await expect(page.getByRole("button", { name: "Isolate Brotato" })).toBeVisible();
  await page.getByRole("button", { name: /Next event/ }).click();
  await expect(seek).not.toHaveValue("17000");
  await page.getByRole("combobox", { name: "Speed" }).selectOption("2");
  const start = Number(await seek.inputValue());
  await page.getByRole("button", { name: "Play", exact: true }).dispatchEvent("click");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.clock.runFor(200);
  expect(Number(await seek.inputValue()) - start).toBeGreaterThan(300);
  await page.getByRole("button", { name: "Pause", exact: true }).dispatchEvent("click");
  const paused = await seek.inputValue();
  await page.clock.runFor(500);
  await expect(seek).toHaveValue(paused);
  await page.getByRole("checkbox", { name: "Next round automatically" }).check();
  await seek.press("End");
  await page.getByRole("button", { name: "Back 5 seconds" }).dispatchEvent("click");
  await page.getByRole("button", { name: "Play", exact: true }).dispatchEvent("click");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.clock.runFor(2800);
  await expect(page.getByRole("button", { name: "Replay", exact: true })).toBeVisible();
  await page.clock.runFor(1000);
  await expect(page.getByText(/Round 2 ·/).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Speed" })).toHaveValue("2");
  await page.clock.resume();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Roster" }).click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveCount(0);
});

test("only the selected motion is fetched, with explicit retry after a failed response", async ({
  page,
  mock,
}) => {
  const path = "/replay-data/" + replayId + "/v3/1.json";
  const pending = Promise.withResolvers<void>();
  let failed = true;
  mock.respond(path, async (route) => {
    await pending.promise;
    if (failed) await route.fulfill({ status: 503 });
    else await route.continue();
  });
  await page.goto(replayRoute + "/rounds/1");
  try {
    await expect(page.getByText("Loading 2D playback…")).toBeVisible();
  } finally {
    pending.resolve();
  }
  await expect(page.getByText("Couldn’t load 2D playback.")).toBeVisible();
  failed = false;
  await page.getByRole("button", { name: "Retry round" }).click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toBeVisible();
  expect(mock.requests.filter(({ path }) => path.startsWith("/replay-data/")).map(({ path }) => path)).toEqual([
    path,
    path,
  ]);
});

test("the parser stays deferred on import and shuts down after rejecting an invalid demo", async ({
  page,
  mock,
}) => {
  await page.goto("/#import");
  await expect(page.getByRole("heading", { name: "Import a demo" })).toBeVisible();
  expect(mock.requests.some(({ path }) => /\/worker-[^/]+\.js/.test(path))).toBe(false);
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "fixture.txt", mimeType: "text/plain", buffer: Buffer.from("test") });
  await expect(page.getByText(/Choose a non-empty .dem file/)).toBeVisible();
  expect(page.workers()).toHaveLength(0);
  const creating = page.waitForEvent("worker");
  await input.setInputFiles({
    name: "fixture.dem",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("synthetic invalid replay"),
  });
  await creating;
  await expect.poll(() => page.workers().length).toBe(0);
  await expect(page.getByRole("status")).toContainText(/replay|demo|parse/i);
});
