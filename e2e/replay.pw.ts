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
  const director = page.getByRole("checkbox", { name: "Auto director" });
  await director.check();
  const floors = page.getByRole("group", { name: "Nuke floor" });
  await floors.getByRole("button", { name: "Lower", exact: true }).click();
  await expect(director).not.toBeChecked();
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
test("replay steps through samples, zooms each floor independently and hides round results", async ({ page }) => {
  await page.goto(replayRoute + "/rounds/1?at=12000");
  const seek = page.getByRole("slider", { name: "Replay time" });
  await expect(seek).toHaveValue("12000");
  await page.getByRole("button", { name: "Next frame" }).click();
  const next = Number(await seek.inputValue());
  expect(next).toBeGreaterThan(12000);
  await page.getByRole("button", { name: "Previous frame" }).click();
  expect(Number(await seek.inputValue())).toBeLessThan(next);
  const map = page.locator("svg[data-floor=upper]").first();
  const original = await map.getAttribute("viewBox");
  const zoom = page.getByRole("group", { name: /upper floor zoom/i });
  await zoom.getByLabel("Zoom in").click();
  await expect(map).not.toHaveAttribute("viewBox", original!);
  const magnified = await map.getAttribute("viewBox");
  await zoom.getByLabel("Reset map zoom").press("ArrowRight");
  await expect(map).not.toHaveAttribute("viewBox", magnified!);
  await zoom.getByLabel("Reset map zoom").click();
  await expect(map).toHaveAttribute("viewBox", original!);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save map PNG" }).click();
  expect((await download).suggestedFilename()).toMatch(/-r1-\d+\.png$/);
  await page.getByRole("button", { name: "Hide round results" }).click();
  await expect(page.locator(".replay-round-rail [data-result],.round-summary,.round-seek__marks")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Reveal round results" }).click();
  await expect(page.locator(".round-summary")).toBeVisible();
});

test("player report links untraded deaths to the replay", async ({ page }) => {
  await page.goto(replayRoute + "/stats");
  const panel = page.getByRole("region", { name: "Replay breakdown" });
  await expect(panel.getByText("Survived", { exact: true })).toBeVisible();
  await panel.locator("summary").click();
  const link = panel
    .getByRole("link")
    .filter({ hasText: /R\d+ →/ })
    .first();
  const hash = await link.getAttribute("href");
  expect(hash).toMatch(/rounds\/\d+\?at=\d+/);
  await link.click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue(hash!.split("at=")[1]);
});
