import { expect, test } from "./helpers/browser.ts";
import { brotato, playerFixture, selnes, toonga } from "./fixtures/data.ts";

test("roster and ratings lead to a player report that recovers from a rate limit", async ({ page, mock }) => {
  const query = "/api/player?steamId=" + brotato.steamId + "&view=report";
  let reads = 0;
  const pending = Promise.withResolvers<void>();
  mock.respond(query, async (route) => {
    reads++;
    await pending.promise;
    if (reads === 1) await route.fulfill({ status: 429 });
    else await route.fulfill({ json: playerFixture(brotato.steamId, "report") });
  });
  await page.goto("/#teams");
  await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
  await page.getByRole("link", { name: "Premier history" }).click();
  await expect(page.getByRole("heading", { name: "Premier rating history" })).toBeVisible();
  await expect(page.getByRole("img", { name: "CS Rating history" })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Brotato View report" }).click();
  try {
    await expect(page.getByText("Loading match stats from Leetify…")).toBeVisible();
  } finally {
    pending.resolve();
  }
  await expect(page.getByText(/Leetify is busy/)).toBeVisible();
  expect(reads).toBe(1);
  await page.getByRole("button", { name: "Retry player stats" }).click();
  await expect(page.getByRole("heading", { name: "Recent form", exact: true })).toBeVisible();
  const skills = page.getByRole("region", { name: "Leetify profile skills" });
  await expect(skills.getByText(/^0(\.0)?$/, { exact: true }).first()).toBeVisible();
  await expect(skills.getByText("—", { exact: true }).first()).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: /← Roster/ })
    .click();
  await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
});

test("changing comparison players aborts the obsolete query and never shows its stale response @timing", async ({
  page,
  mock,
}) => {
  const query = "/api/player?steamId=" + selnes.steamId + "&view=comparison";
  const pending = Promise.withResolvers<void>();
  mock.respond(query, async (route) => {
    await pending.promise;
    await route.fulfill({ json: playerFixture(selnes.steamId, "comparison") });
  });
  const failure = page.waitForEvent("requestfailed", (request) => request.url().endsWith(query));
  await page.goto("/#compare/" + brotato.steamId + "/" + selnes.steamId);
  try {
    await expect(page.getByRole("region", { name: "Selnes recent form" })).toContainText("Loading player stats");
    await expect.poll(() => mock.requests.some(({ path }) => path === query)).toBe(true);
    await page.getByRole("combobox", { name: "Player 2" }).selectOption(toonga.steamId);
    expect((await failure).failure()?.errorText).toMatch(/ABORTED/i);
    await expect(page.getByRole("region", { name: "Toonga recent form" })).toContainText("15,150 Premier");
  } finally {
    pending.resolve();
  }
  await expect(page.getByRole("region", { name: "Selnes recent form" })).toHaveCount(0);
  await page.getByRole("button", { name: "Played together" }).click();
  await expect(page.getByRole("heading", { name: "Matches played together" })).toBeVisible();
  await expect(page.getByText("No matches as teammates in the available histories.")).toBeVisible();
});

test("squad portraits keep full statistics and expandable reports reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#teams");
  const roster = page.getByRole("list", { name: "Roster player summaries" });
  const aim = roster.getByText("Aim", { exact: true }).first();
  await expect(roster.getByRole("link", { name: "Brotato View report" })).toBeVisible();
  await expect(aim).toBeHidden();
  for (const name of ["Stats", "Compact", "Cards", "Squad"]) {
    if (name === "Compact") await page.locator(".roster-layout summary").click();
    const button = page.getByRole("button", { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    if (name === "Stats") await expect(aim).toBeVisible();
  }
  await roster.getByRole("link", { name: "Brotato View report" }).click();
  const clips = page.locator("#top-clips");
  await expect(clips).toHaveJSProperty("open", false);
  await clips.locator("summary").first().click();
  await expect(clips).toHaveJSProperty("open", true);
});
