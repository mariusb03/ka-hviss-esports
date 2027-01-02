import { expect, test } from "./helpers/browser.ts";
import { recentFeed, roomFixture, roomRoute } from "./fixtures/data.ts";

const endpoint = "/api/matches?scope=leaderboards";

test("an unavailable archive month keeps the remaining rows provisional until reload", async ({ page, mock }) => {
  const month = /\/assets\/2026-12-[^/]+\.js$/;
  mock.expectedNetworkFailures.push(month);
  mock.respond(endpoint, (route) => route.fulfill({ json: [] }));
  await page.route(month, (route) => route.abort("failed"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#leaderboards");
  const notice = page.getByRole("status").filter({ hasText: "Incomplete match history" });
  await expect(notice).toContainText("2026-12");
  await expect(notice).toContainText("provisional");
  await expect(notice.getByRole("button", { name: "Reload page" })).toBeInViewport();
  await expect(page.getByText(/Showing saved history while/)).toHaveCount(0);
  const count = page.locator(".leaderboard-coverage strong").first();
  const partial = Number(await count.textContent());
  expect(partial).toBeGreaterThan(0);
  await page.unroute(month);
  await notice.getByRole("button", { name: "Reload page" }).click();
  await expect.poll(async () => Number(await count.textContent())).toBeGreaterThan(partial);
  await expect(notice).toHaveCount(0);
});

test("partial roster and unavailable live history have distinct, recoverable states", async ({ page, mock }) => {
  mock.respond(endpoint, (route) => route.fulfill({ headers: { "X-Nupix-History": "partial" }, json: [] }));
  await page.goto("/#leaderboards");
  const notice = page.getByRole("status").filter({ hasText: "Some player histories are unavailable" });
  await expect(notice).toBeVisible();
  await expect(notice).not.toContainText("Missing archive months");
  mock.respond(endpoint, (route) => route.fulfill({ status: 502, json: {} }));
  await notice.getByRole("button", { name: "Retry history" }).click();
  const saved = page.getByRole("status").filter({ hasText: "Showing saved history" });
  await expect(saved).toBeVisible();
  await expect(notice).toHaveCount(0);
  mock.respond(endpoint, (route) => route.fulfill({ json: [] }));
  await saved.getByRole("button", { name: "Retry live feed" }).click();
  await expect(page.locator(".leaderboard-coverage")).toBeVisible();
  await expect(saved).toHaveCount(0);
  await expect(notice).toHaveCount(0);
});

test("an opposing roster keeps both players reviewable without assigning a team win", async ({ page, mock }) => {
  const sample = recentFeed[0];
  const match = {
    ...sample,
    id: "77777777-1111-4111-8111-111111111111",
    stats: sample.stats.map((row, i) => ({ ...row, initial_team_number: i + 2 })),
  };
  mock.respond("/api/matches?match=" + match.id, (route) => route.fulfill({ json: match }));
  await page.goto("/#review-" + match.id);
  await expect(page.getByText(/Team result unknown/)).toBeVisible();
  await expect(page.getByLabel("Nupix scoreboard").first()).toBeVisible();
  for (const player of match.stats)
    await expect(page.getByText(player.name, { exact: true }).first()).toBeVisible();
  await expect(page.locator(".match-review__score")).toHaveCount(0);
});

test("retrying history in the room keeps the draft and does not issue a write", async ({ page, mock }) => {
  mock.respond(endpoint, (route) => route.fulfill({ headers: { "X-Nupix-History": "partial" }, json: [] }));
  mock.respond("/api/team", (route) => route.fulfill({ json: roomFixture() }));
  await page.goto(roomRoute);
  const message = page.getByLabel("Team message");
  await message.fill("Review the last round");
  mock.respond(endpoint, (route) => route.fulfill({ json: [] }));
  await page.getByRole("button", { name: "Retry history" }).click();
  await expect(page.getByText("Reading match history…")).toHaveCount(0);
  await expect(page.getByText("Incomplete match history")).toHaveCount(0);
  await expect(message).toHaveValue("Review the last round");
  expect(mock.requests.filter((r) => r.path === "/api/team").map((r) => r.method)).toEqual(["GET"]);
});

test("leaderboards and map prep share complete public history across views", async ({ page, mock }) => {
  await page.goto("/#leaderboards");
  await expect(page.locator(".leaderboard-coverage")).toBeVisible();
  await page.goto("/#map-prep");
  await expect(page.getByRole("heading", { name: "Map prep", exact: true })).toBeVisible();
  await expect(page.getByText("Wins · Losses · Draws")).toBeVisible();
  expect(mock.requests.filter((r) => r.path === endpoint)).toHaveLength(1);
});

test("a partial recent feed leaves the match detail free to fetch a complete result", async ({ page, mock }) => {
  const match = recentFeed[0];
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: [match], headers: { "X-Nupix-Partial": "1" } }));
  const detail = "/api/matches?match=" + match.id;
  mock.respond(detail, (r) => r.fulfill({ json: match }));
  await page.goto("/#matches");
  await expect(page.locator(".fixture-map").first()).toBeVisible();
  await page.goto("/#review-" + match.id);
  await expect(page.locator(".match-review__score")).toBeVisible();
  expect(mock.requests.filter((r) => r.path === detail)).toHaveLength(1);
});

test("ranking filters stay visible in the summary across category changes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#leaderboards");
  const filters = page.locator(".period-picker > summary");
  await expect(page.locator(".podium-photo").first()).toBeVisible();
  const cards = page.locator(".leaderboard-card:has(.podium,ol)");
  await expect(page.locator(".leaderboard-card .podium").nth(1)).toBeVisible();
  await expect(cards.locator(".podium")).toHaveCount(await cards.count());
  await filters.click();
  const compact = page.getByRole("button", { name: "Compact top 3" });
  await compact.click();
  await expect(page.locator(".podium")).toHaveCount(0);
  await compact.click();
  await page.getByRole("button", { name: "Per match", exact: true }).click();
  await page.getByLabel("Minimum recorded matches").selectOption("3");
  await filters.click();
  await page.getByRole("button", { name: "Teamplay", exact: true }).click();
  await expect(filters).toContainText("Per match · 3+ games");
  await expect(page.locator(".leaderboard-card .podium").nth(1)).toBeVisible();
  await expect(cards.locator(".podium")).toHaveCount(await cards.count());
  await expect(page.getByRole("heading", { name: "Teamplay", exact: true })).toBeVisible();
});

test("a transient match failure keeps the recent score until a successful retry", async ({ page, mock }) => {
  const match = { ...recentFeed[0], id: recentFeed[1].id };
  mock.respond("/api/matches?limit=18", (route) =>
    route.fulfill({ json: [match], headers: { "X-Nupix-Partial": "1" } }),
  );
  let failed = true;
  mock.respond("/api/matches?match=" + match.id, (route) =>
    failed
      ? route.fulfill({ status: 502, headers: { "Retry-After": "1" } })
      : route.fulfill({
          json: {
            ...match,
            team_scores: [
              { team_number: 2, score: 13 },
              { team_number: 3, score: 9 },
            ],
          },
        }),
  );
  await page.goto("/#home");
  await page.locator(".cover-score").click();
  await expect(page.locator(".review-preview")).toContainText("Full match stats are temporarily unavailable");
  await expect(page.locator("#match-scoreboards-title")).toBeVisible();
  await expect(page.locator(".match-review__score")).toHaveAttribute("aria-label", "Nupix side 13, opponents 7");
  failed = false;
  await page.getByRole("button", { name: "Retry match stats" }).click();
  await expect(page.locator(".review-preview")).toHaveCount(0);
  await expect(page.locator(".match-review__score")).toHaveAttribute("aria-label", "Nupix side 13, opponents 9");
  await expect(page.locator("#match-scoreboards-title")).toBeVisible();
});
test("a missing match does not resurrect the provisional scoreboard", async ({ page, mock }) => {
  const match = { ...recentFeed[0], id: recentFeed[1].id };
  mock.respond("/api/matches?limit=18", (route) =>
    route.fulfill({ json: [match], headers: { "X-Nupix-Partial": "1" } }),
  );
  mock.respond("/api/matches?match=" + match.id, (route) => route.fulfill({ status: 404 }));
  await page.goto("/#home");
  await page.locator(".cover-score").click();
  await expect(page.locator(".match-review__message").filter({ hasText: "current history" })).toBeVisible();
  await expect(page.locator("#match-scoreboards-title")).toHaveCount(0);
});

test("lineup compares actual values and opens the selected player's review", async ({ page, mock }) => {
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: [recentFeed[0]] }));
  await page.goto("/");
  const board = page.getByRole("region", { name: "Squad comparison" });
  await board.locator(".od-mode").click();
  await expect(
    board.getByRole("group", { name: "Lineup metric" }).getByRole("button", { name: "CS Rating" }),
  ).toHaveAttribute("aria-pressed", "true");
  await board.getByRole("button", { name: "Kills" }).click();
  await expect(board).toContainText("Squad avg 8.5");
  await board.getByRole("button", { name: "ADR" }).click();
  await expect(board).toContainText("Squad avg 0");
  await expect(board.getByRole("link", { name: /Selnes/ })).toContainText("—");
  await board.getByRole("button", { name: "Leetify" }).click();
  await board.getByRole("link", { name: /Selnes/ }).click();
  await expect(page).toHaveURL(/stats\?player=/);
});
test("player shortcuts filter the clip queue on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#highlights");
  const row = page.getByRole("group", { name: "Clips by player" });
  await expect(row).toBeInViewport();
  const first = row.getByRole("button").nth(1);
  const count = await first.locator("b").textContent();
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".highlight-queue__clip")).toHaveCount(Number(count));
});
