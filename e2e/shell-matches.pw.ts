import { expect, test } from "./helpers/browser.ts";
import { brotato, recentFeed, replayId, replayRoute } from "./fixtures/data.ts";

test("Home renders its previews, defers large data, and navigates with keyboard and history", async ({
  page,
  mock,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("nupix:widgets", "[]");
    localStorage.setItem("nupix:compact", "0");
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.locator("#home > :first-child .match-cover")).toBeVisible();
  await expect(main.getByRole("region", { name: "Full lineup" }).locator(".squad-stage a")).toHaveCount(8);
  await expect(main.getByText(/Customize Home|Show digest|Hide digest|Team updates|Team pulse/i)).toHaveCount(0);
  await expect(main.locator(".form-run b")).toHaveText(["+6", "—"]);
  await expect(main.getByText(/Latest match\s*\//)).toBeVisible();
  expect(mock.requests.some(({ path }) => /\/videos-[^/]+\.js|worker-[^/]+\.js|\/replay-data\//.test(path))).toBe(
    false,
  );

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();
  await main.getByRole("button", { name: /Match archive/ }).click();
  for (const card of ["Matches", "Highlights", "Reverse highlights", "Roster", "Leaderboards"]) {
    await expect(main.getByRole("heading", { name: card, exact: true })).toBeVisible();
  }
  await expect(main.getByText(/Archived matches/)).toBeVisible();
  await page.keyboard.press("Escape");

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "Matches" }).click();
  await expect(page.getByRole("heading", { name: "Recent matches" })).toBeVisible();
  await nav.getByRole("link", { name: "Roster" }).click();
  await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Recent matches" })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
  await page.goto("/#player/unavailable");
  await expect(page.getByRole("heading", { name: "Player unavailable" })).toBeVisible();
  await main.getByRole("link", { name: /Roster/ }).click();
  await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
  await nav.getByRole("link", { name: "Highlights", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Highlights", exact: true })).toBeVisible();
  expect(mock.requests.some(({ path }) => /\/videos-[^/]+\.js$/.test(path))).toBe(true);
});

test("match feed shows a loading state, an error, explicit retry and an empty result", async ({ page, mock }) => {
  const firstRequest = Promise.withResolvers<void>();
  let fail = true;
  let feedCalls = 0;
  mock.respond("/api/matches?limit=18", async (route) => {
    feedCalls++;
    await firstRequest.promise;
    await route.fulfill(fail ? { status: 503, json: { error: "Fixture error" } } : { json: [] });
  });
  await page.goto("/#matches");
  try {
    await expect(page.getByText("Loading recent matches…")).toBeVisible();
  } finally {
    firstRequest.resolve();
  }
  await expect(page.getByText("Match history is temporarily unavailable.")).toBeVisible();
  expect(feedCalls).toBe(2);
  fail = false;
  await page.getByRole("button", { name: "Retry matches" }).click();
  await expect(page.getByText("No recent team matches found.")).toBeVisible();
  expect(feedCalls).toBe(3);
});

test("match filters restore after a cached review and preserve zero and missing values", async ({
  page,
  mock,
}) => {
  await page.goto("/#matches");
  await expect(page.locator(".matches .match-scoreboard")).toHaveCount(2);
  const board = page.getByRole("article", { name: "NUKE 13–7 scoreboard" });
  await expect(
    board.getByRole("row", { name: /Brotato/ }).getByRole("cell", { name: "0", exact: true }),
  ).toBeVisible();
  await expect(
    board
      .getByRole("row", { name: /Selnes/ })
      .getByRole("cell", { name: "—", exact: true })
      .first(),
  ).toBeVisible();
  await board.getByRole("button", { name: /Match tools/ }).click();
  await expect(board.getByText(/Estimated odds/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await expect(page.locator(".matches .match-scoreboard")).toHaveCount(0);
  await page.getByRole("button", { name: /Stats · Nuke/ }).click();
  await expect(board).toBeVisible();
  await page.getByRole("button", { name: /Stats · Mirage/ }).click();
  await expect(board).toHaveCount(0);
  await expect(page.getByRole("article", { name: /MIRAGE — scoreboard/ })).toBeVisible();

  await page.getByText(/Filters & tools/).click();
  const map = page.getByRole("combobox", { name: "Map" });
  await map.selectOption("de_nuke");
  await page.getByRole("combobox", { name: "Player" }).selectOption(brotato.steamId);
  await page.getByRole("combobox", { name: "Result" }).selectOption("Win");
  await page.getByRole("checkbox", { name: "Replays only" }).check();
  await expect(page.getByRole("status").filter({ hasText: "Showing 1 of 2 recent matches" })).toBeVisible();
  await page.getByRole("link", { name: /^Nuke / }).click();
  await expect(page).toHaveURL(new RegExp("#review-" + replayId));
  await expect(page.getByRole("heading", { name: "Nupix scoreboard" })).toBeVisible();
  expect(mock.requests.filter(({ path }) => path === "/api/matches?match=" + replayId)).toEqual([]);
  await page.goBack();
  await expect(map).toHaveValue("de_nuke");
  await expect(page.getByRole("checkbox", { name: "Replays only" })).toBeChecked();
  await page.getByRole("combobox", { name: "Result" }).selectOption("Loss");
  await expect(page.getByText("No matches fit those filters.")).toBeVisible();
});

test("round chart keyboard navigation opens evidence at the matching replay time", async ({ page, mock }) => {
  await page.goto(replayRoute);
  await expect(page.getByRole("heading", { name: "Match win probability" })).toBeVisible();
  const chart = page.getByRole("slider", { name: "Inspect round" });
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuetext", /Start,.*win chance/);
  expect(mock.requests.some(({ path }) => path.startsWith("/replay-data/"))).toBe(false);
  const watch = page.getByRole("link", { name: /^Watch R\d+/ });
  let href = "";
  const rounds = Number(await chart.getAttribute("max"));
  for (let round = 1; round <= rounds; round++) {
    await chart.press("ArrowRight");
    await expect(chart).toHaveAttribute("aria-valuetext", new RegExp("Round " + round + ","));
    href = (await watch.getAttribute("href")) ?? "";
    if (href.includes("?at=")) break;
  }
  expect(href).toMatch(/\/rounds\/\d+\?at=\d+$/);
  await watch.click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue(href.split("at=")[1]);
  expect(mock.requests.some(({ path }) => path.startsWith("/replay-data/" + replayId))).toBe(true);
});

test("an unmatched review can render summary stats without detailed playback", async ({ page, mock }) => {
  const match = recentFeed[1];
  mock.respond("/api/matches?match=" + match.id, (route) => route.fulfill({ json: match }));
  await page.goto("/#review-" + match.id);
  await expect(page.getByRole("heading", { name: "Mirage" })).toBeVisible();
  await expect(page.getByRole("link", { name: "2D replay · Pending" })).toBeVisible();
  expect(mock.requests.some(({ path }) => path.startsWith("/replay-data/"))).toBe(false);
});

test("match surfaces open reviews without intercepting table controls", async ({ page }) => {
  await page.goto("/#matches");
  await page.getByRole("button", { name: /Spotlight · Nuke/ }).click();
  await expect(page.locator(".broadcast-scene")).toBeVisible();
  await expect(page.locator(".matches .match-scoreboard")).toHaveCount(2);
  await page.getByRole("button", { name: /Close Spotlight · Nuke/ }).click();
  const board = page.getByRole("article", { name: "NUKE 13–7 scoreboard" });
  await board.locator("th button").first().click();
  await board.getByRole("button", { name: /Match tools/ }).click();
  await expect(board.getByText("View on Leetify")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#matches$/);
  await board
    .getByRole("row", { name: /Brotato/ })
    .getByRole("cell", { name: "0", exact: true })
    .click();
  await expect(board.locator(".badge h3")).toHaveText("Brotato");
  await expect(page).toHaveURL(/#matches$/);
  await board.getByRole("link", { name: /Review match/ }).click();
  await expect(page).toHaveURL(new RegExp("#review-" + replayId));
  await expect(page.getByRole("heading", { name: "Nupix scoreboard" })).toBeVisible();
});
test("an open review keeps its score when the recent feed expires", async ({ page, mock }) => {
  await page.clock.install();
  await page.goto("/");
  await page.locator(".match-cover .cover-score").click();
  await expect(page.getByRole("heading", { name: "Nupix scoreboard" })).toBeVisible();
  await page.clock.fastForward(46000);
  await page.getByRole("link", { name: "Match details", exact: true }).first().click();
  await expect(page.locator(".match-review__score")).toHaveAttribute("aria-label", "Nupix side 13, opponents 7");
  expect(mock.requests.filter(({ path }) => path === "/api/matches?match=" + replayId)).toEqual([]);
});
test("Home distinguishes an empty feed from loading or a lost match", async ({ page, mock }) => {
  mock.respond("/api/matches?limit=18", (route) => route.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page.getByText("No recent team matches.", { exact: true })).toBeVisible();
  await expect(page.locator(".match-cover")).toHaveCount(0);
});
