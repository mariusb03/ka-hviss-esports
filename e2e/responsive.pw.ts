import { expect, test } from "./helpers/browser.ts";
import {
  brotato,
  selnes,
  toonga,
  testDate,
  playerFixture,
  clipRoute,
  replayRoute,
  replayId,
  ratings,
  recentFeed,
} from "./fixtures/data.ts";

test("theme, reduced motion and keyboard search work across the shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
  await page.getByRole("button", { name: "Player and settings" }).click();
  const theme = page.getByRole("combobox", { name: "Theme" });
  await theme.selectOption("Winter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "Winter");
  await expect(page.locator(".match-cover .final-score")).toHaveText("13–7");
  await page.getByRole("button", { name: "Reduce motion off" }).click();
  await expect(page.locator(".arena-lights i").first()).toHaveCSS("animation-name", "none");
  await expect(page.locator(".final-score span").first()).toHaveCSS("animation-name", "none");
  await expect(page.locator("html")).toHaveAttribute("data-reduce", "true");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Search Nupix" }).focus();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search Nupix" });
  const search = dialog.getByRole("combobox", { name: "Search players, matches and clips" });
  await search.fill("Brotato");
  await expect(dialog.getByRole("option", { name: /Player · Brotato/ }).first()).toBeVisible();
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "Brotato", exact: true })).toBeVisible();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await expect(theme).toHaveValue("Winter");
  await expect(page.locator("html")).toHaveAttribute("data-reduce", "true");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Matches" }).click();
  await expect(page.getByRole("heading", { name: "Recent matches" })).toBeVisible();
  await expect(page.getByRole("main")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the embedded replay layout survives route ordering and landscape", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  const main = page.getByRole("main");
  const layout = main.locator(".match-review__body");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const time = page.getByRole("slider", { name: "Replay time" });
  await page.goto(replayRoute + "/rounds/1");
  await expect(time).toBeVisible();
  if (mobile) {
    const floors = page.getByRole("group", { name: "Nuke floor" });
    await expect(floors.getByRole("button", { name: "Upper" })).toHaveAttribute("aria-pressed", "true");
    await floors.getByRole("button", { name: "Lower" }).click();
    await expect(page.locator("svg[data-floor=lower]")).toBeVisible();
    await floors.getByRole("button", { name: "Both floors" }).click();
    await expect(page.locator(".primary-map svg[data-floor]")).toHaveCount(2);
  }
  await expect(layout).toHaveCSS("padding", mobile ? "2px" : "6px");
  const replayTab = main.getByRole("link", { name: "2D replay", exact: true });
  await nav.getByRole("link", { name: "Matches" }).click();
  const result = main.locator('[data-match-id="' + replayId + '"] .fixture-map');
  await expect(result).toHaveAttribute("href", "#review-" + replayId);
  await result.click();
  await replayTab.click();
  await expect(time).toBeVisible();
  await expect(layout).toHaveCSS("padding", mobile ? "2px" : "6px");
  if (mobile) {
    await page.setViewportSize({ width: 780, height: 430 });
    await expect(layout).toHaveCSS("padding", "6px");
  }
  await expect(time).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("clip queue follows the full player on desktop and stays stacked on mobile", async ({ page }, testInfo) => {
  const queue = page.locator(".highlight-queue");
  const player = page.locator(".highlight-watch");
  const extras = page.locator(
    ".clip-strip,.weekly,.reel-row,.clip-lineup,.highlights-page > .club,.highlights-page > .pills",
  );
  const checkLayout = async () => {
    await expect(queue).toBeVisible();
    await expect
      .poll(async () => {
        const left = await player.boundingBox(),
          right = await queue.boundingBox();
        if (!left || !right) return false;
        return testInfo.project.name === "mobile"
          ? right.y >= left.y + left.height - 1
          : Math.abs(left.y - right.y) < 1 && Math.abs(left.height - right.height) < 1;
      })
      .toBe(true);
  };
  await page.goto("/#highlights");
  await checkLayout();
  await expect(page.locator(".clip-strip")).toBeVisible();
  expect(await queue.locator("ol").evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await player.locator(".clip-social summary").first().click();
  await checkLayout();
  await page.goto(replayRoute + "/highlights");
  await expect(page.getByRole("heading", { name: "Match highlights" })).toBeVisible();
  await checkLayout();
  await expect(extras).toHaveCount(0);
  await page.goto("/#highlights?match=" + replayId);
  await expect(page.getByRole("heading", { name: "Highlights", exact: true })).toBeVisible();
  await checkLayout();
  await expect(extras).toHaveCount(0);
});

test("browser Back and Recent matches return to the same filtered card", async ({ page, mock }) => {
  const games = Array.from({ length: 12 }, (_, i) => ({
    ...recentFeed[0],
    id: i === 7 ? replayId : "12345678-1111-2222-3333-" + String(i).padStart(12, "0"),
  }));
  mock.respond("/api/matches?limit=18", (route) => route.fulfill({ json: games }));
  await page.goto("/#matches");
  await page.getByText(/Filters & tools/).click();
  const map = page.getByRole("combobox", { name: "Map" });
  await map.selectOption("de_nuke");
  const card = page.locator('[data-match-id="' + replayId + '"]');
  for (const back of ["browser", "link"]) {
    await expect(page.getByText(/Showing 12 of 12 recent matches/)).toBeVisible();
    await card.evaluate(async (el) => {
      await document.fonts.ready;
      await Promise.all(el.getAnimations().map((a) => a.finished));
    });
    await card.evaluate((el) =>
      window.scrollBy({ top: el.getBoundingClientRect().top - 155, behavior: "instant" }),
    );
    const before = await card.evaluate((el) => el.getBoundingClientRect().top);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(500);
    await card.locator(".fixture-map").click();
    await expect(page.getByRole("heading", { name: "Nupix scoreboard" })).toBeVisible();
    if (back === "browser") await page.goBack();
    else {
      await page.getByRole("link", { name: "Match details", exact: true }).first().click();
      await page.getByRole("link", { name: /Recent matches/ }).click();
    }
    await expect(map).toHaveValue("de_nuke");
    await expect
      .poll(async () => Math.abs((await card.evaluate((el) => el.getBoundingClientRect().top)) - before))
      .toBeLessThan(3);
  }
});

test("Back from match review restores the selected highlight and scrolled queue", async ({ page }) => {
  await page.goto("/#highlights");
  const list = page.locator(".highlight-queue ol");
  const clip = list.locator(".highlight-queue__clip").nth(14);
  await clip.click();
  await expect(clip).toHaveAttribute("aria-pressed", "true");
  const link = page.locator('.highlight-watch a[href^="#review-"]').last();
  await link.scrollIntoViewIfNeeded();
  const offset = await list.evaluate((el) => el.scrollTop);
  expect(offset).toBeGreaterThan(0);
  await link.click();
  await expect(page).toHaveURL(/#review-/);
  await expect(list).toHaveCount(0);
  await page.goBack();
  await expect(clip).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => Math.abs((await list.evaluate((el) => el.scrollTop)) - offset)).toBeLessThan(3);
  await page.goForward();
  await expect(page).toHaveURL(/#review-/);
  await page.goBack();
  await expect(clip).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => Math.abs((await list.evaluate((el) => el.scrollTop)) - offset)).toBeLessThan(3);
});

test("horizontal arrows page through matches without changing the clip", async ({ page }) => {
  await page.goto("/#highlights");
  const row = page.locator(".clip-strip");
  const left = page.getByRole("button", { name: "Scroll matches left" });
  const right = page.getByRole("button", { name: "Scroll matches right" });
  await expect(left).toBeDisabled();
  await expect(row).toHaveCSS("scrollbar-width", "none");
  const selected = page.locator(".highlight-queue__clip[aria-pressed=true]");
  const title = await selected.innerText();
  await right.click();
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(10);
  await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: "instant" }));
  await expect(right).toBeDisabled();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await left.focus();
  await page.keyboard.press("Enter");
  await expect(right).toBeEnabled();
  await expect(selected).toHaveText(title, { useInnerText: true });
});

test("compact matches remember columns and support a pinned player", async ({ page }) => {
  await page.goto("/#matches");
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await expect(page.locator(".matches tbody")).toHaveCount(0);
  await page.getByRole("button", { name: /Stats · Nuke/ }).click();
  await page.locator(".match-bar summary").click();
  await page.getByRole("button", { name: "Core stats" }).click();
  await page.getByLabel("Pin player").selectOption({ label: "Brotato" });
  const first = page.locator(".matches tbody tr").first();
  await expect(first).toHaveAttribute("data-pinned", "true");
  await page.reload();
  await expect(page.locator(".matches")).toHaveAttribute("data-compact", "true");
  await expect(page.locator(".matches tbody")).toHaveCount(0);
  await page.getByRole("button", { name: /Stats · Nuke/ }).click();
  await expect(first.locator("td")).toHaveCount(5);
  await expect(first).toHaveAttribute("data-pinned", "true");
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await expect(page.locator(".matches .match-scoreboard")).toHaveCount(2);
  await expect(page.locator(".broadcast-scene")).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search matches" }).fill("missing map");
  await expect(page.getByText("No matches fit those filters.")).toBeVisible();
});

test("Home opens the featured round clip with sharing above the fold", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator(".match-cover .cover-score")).toHaveAttribute("href", "#review-" + replayId);
  await page.getByRole("link", { name: /Moment of the match/ }).click();
  await expect(page.locator(".highlight-watch video")).toBeInViewport();
  await expect(page.locator(".highlight-watch .clip-share__button")).toBeInViewport();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Team hub" }),
  ).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (info.project.name === "mobile") {
    await page.getByText("Viewing options", { exact: true }).click();
    await page.getByRole("button", { name: "Pop out" }).click();
    await expect(page.locator(".mini-player")).toBeVisible();
    const box = await page.locator(".mini-player").boundingBox();
    const dock = await page.locator(".navigation__links").boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(dock!.y);
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Roster" }).click();
    await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
  }
});

test("round controls, visible radar and events stay separate", async ({ page }, info) => {
  await page.goto(replayRoute + "/rounds/13?at=11141");
  const radar = page.locator("svg[data-floor=upper]").first();
  await expect(radar).toBeVisible();
  const pov = page.locator(".round-pov");
  await expect(pov).toHaveAttribute("href", "#highlights/" + replayId + "/13-11141?match=" + replayId);
  if (info.project.name === "desktop") {
    const rect = await radar.boundingBox();
    const side = await pov.boundingBox();
    const controls = await page.locator(".transport-dock").boundingBox();
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(side!.x);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(controls!.y);
  }
  if (info.project.name === "mobile") {
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeInViewport();
  }
  const focus = page.getByRole("button", { name: "Focus", exact: true });
  const slider = page.getByRole("slider", { name: "Replay time" });
  const initial = await slider.inputValue();
  await focus.click();
  await expect(radar).toBeVisible();
  await page.getByRole("button", { name: "Exit focus" }).click();
  await expect(slider).toHaveValue(initial);
  await page.getByRole("button", { name: "Hide round results" }).click();
  await expect(page.locator(".match-review__score")).toBeHidden();
  await expect(pov).toHaveCount(0);
  await expect(page.getByLabel("Round events", { exact: true })).toHaveCount(0);
});

// Keep paired screenshots in the Playwright report for every visual review.
for (const [name, url, ready] of [
  ["home", "/", ".match-cover"],
  ["roster", "/#teams", ".roster-row"],
  ["season", "/#hub?tab=overview", ".hub-pass"],
  ["squad", "/#hub", ".arc-goals"],
  ["chemistry", "/#hub?tab=chemistry", ".duo-pick"],
  ["rankings", "/#leaderboards", ".leaderboard-card"],
  ["highlights", clipRoute + "?match=" + replayId, ".clip-commands"],
  ["replay", replayRoute + "/rounds/13?at=11141", ".round-pov"],
] as const) {
  test("visual review · " + name, async ({ page, mock }, info) => {
    // Mirror the archived clip score without changing the functional test fixtures.
    const featured = {
      ...recentFeed[0],
      team_scores: [
        { team_number: 2, score: 5 },
        { team_number: 3, score: 13 },
      ],
    };
    mock.respond("/api/matches?limit=18", (route) => route.fulfill({ json: [featured, ...recentFeed.slice(1)] }));
    mock.respond("/api/matches?match=" + replayId, (route) => route.fulfill({ json: featured }));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(url);
    await expect(page.locator(ready).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const nav = page.locator(".navigation__links");
    await expect(nav).toBeInViewport({ ratio: 0.99 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (name === "replay" && info.project.name === "mobile") {
      await expect(page.locator(".match-review__tabs [aria-current]")).toBeInViewport({ ratio: 0.99 });
      const map = page.locator("svg[data-floor=upper]").first();
      await expect(map).toBeInViewport({ ratio: 0.5 });
      const radar = await map.boundingBox(),
        controls = await page.locator(".replay-transport").boundingBox(),
        seek = await page.locator(".round-seek").boundingBox();
      expect(controls!.y + controls!.height).toBeLessThanOrEqual(radar!.y);
      expect(radar!.y + radar!.height).toBeLessThanOrEqual(seek!.y);
    }
    if (name === "highlights") {
      const actions = page.locator(".clip-commands");
      await expect(actions).toBeInViewport({ ratio: 0.99 });
      const controls = actions.locator("button:visible,a:visible");
      await expect(controls).toHaveCount(3);
      for (const item of await controls.all()) {
        const box = await item.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      }
    }
    await info.attach(name + "-" + info.project.name, {
      body: await page.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    });
  });
}

test("review keeps names and core numbers readable with the full sortable board available", async ({
  page,
}, info) => {
  await page.goto(replayRoute);
  const panel = page.getByRole("region", { name: "Nupix scoreboard", exact: true }).first();
  const board = panel.locator("table.match-scoreboard");
  if (info.project.name === "mobile") {
    const compact = panel.locator(".phone-board");
    await expect(compact.getByText("K / D / A")).toBeVisible();
    await expect(compact.getByRole("link").first()).toBeVisible();
    await expect(board).toBeHidden();
    const player = compact.getByRole("link").first();
    const href = await player.getAttribute("href");
    const adr = await player.locator("span").last().innerText();
    const toggle = panel.getByRole("button", { name: "Full scoreboard" });
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    const col = await board
      .locator("thead th")
      .evaluateAll((cells) => cells.findIndex((cell) => cell.textContent?.includes("ADR")));
    expect(col).toBeGreaterThan(0);
    await expect(
      board
        .locator("tbody tr")
        .filter({ has: page.locator('a[href="' + href + '"]') })
        .locator("td")
        .nth(col - 1),
    ).toContainText(adr);
    await expect(compact).toBeHidden();
  }
  await expect(board).toBeVisible();
});
test("empty match search can be reset without expanding filters", async ({ page }) => {
  await page.goto("/#matches");
  await expect(page.locator(".fixture-map").first()).toBeVisible();
  const input = page.getByLabel("Search matches");
  await input.fill("no-such-map");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(input).toHaveValue("");
  await expect(page.locator(".fixture-map").first()).toBeVisible();
});
test("the replay desk combines date and map search with ready-only and resets", async ({ page }) => {
  await page.goto("/#hub?tab=replays");
  const active = page.getByRole("combobox", { name: "Section", exact: true });
  await expect(active).toHaveValue("replays");
  if (test.info().project.name === "desktop") {
    await active.hover();
    await expect(active).toHaveCSS("color", "rgb(3, 23, 33)");
  }
  const search = page.getByRole("searchbox", { name: "Find a match" });
  await search.fill("Nuke 2026-12");
  await page.getByRole("button", { name: /Replay ready/ }).click();
  const play = page.getByRole("link", { name: "Play replay →" }).first();
  await expect(play).toBeVisible();
  await search.fill("not-a-map");
  await expect(page.getByText("No matches found", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toHaveValue("");
  await search.fill("Nuke 2026-12");
  await play.click();
  await expect(page.getByRole("heading", { name: /Match replay/ })).toBeAttached();
});

test("a saved highlight is reachable without scrolling through the queue", async ({ page }) => {
  await page.goto("/#highlights");
  await page.getByRole("button", { name: "Favorite · this device", exact: true }).click();
  const link = page
    .getByRole("navigation", { name: "Highlight tools" })
    .getByRole("link", { name: /Favorites \(1\)/ });
  await expect(link).toBeInViewport();
  if (test.info().project.name === "mobile") {
    await page.evaluate(() => window.scrollTo({ top: 500, behavior: "instant" }));
    await expect(link).toBeInViewport();
  }
  await link.click();
  await expect(page.getByRole("heading", { name: "Favorite clips" })).toBeVisible();
});

test("Home counts only scored matches and links the featured player to that game", async ({ page }) => {
  await page.goto("/");
  const form = page.locator(".form-summary");
  await expect(form).toContainText("1 of 2 scored");
  await expect(form.locator(".form-rate strong")).toHaveText("100%");
  const player = page.getByRole("link", { name: /Selnes · 17 kills · 10 deaths/ });
  await expect(player).toBeVisible();
  await player.click();
  await expect(page.locator(".match-performer h3")).toHaveText("Selnes");
});

test("match story remembers the player and connects a shared game to review", async ({ page }) => {
  await page.goto("/");
  await page.locator(".od-story-open").click();
  const story = page.getByRole("region", { name: "Match story" });
  await expect(story).toContainText("Selnes · 17 kills");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".story-bars i").first()).toHaveCSS("animation-name", "none");
  await story.getByLabel("Story player").focus();
  await story.getByLabel("Story player").selectOption({ label: "Brotato" });
  await expect(story.getByLabel("Story player")).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem("nupix:me"))).toBe("spectator");
  await expect(story).toContainText("Brotato · 0 ADR");
  await expect(story).toContainText("trailed 1");
  await story.getByRole("button", { name: "Nuke only" }).click();
  await expect(story.getByRole("button", { name: "Nuke only" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.locator(".od-story-open").click();
  await expect(story).toContainText("Brotato · 0 ADR");
  await story.locator(".story-more").click();
  await story.locator(".story-run a").first().click();
  await expect(page).toHaveURL(new RegExp(replayId + "$"));
});

test("recap supports motion preferences, seeking, escape and the Arcade handoff", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Match actions" }).click();
  const open = page.getByRole("button", { name: /Match recap/ });
  await open.click();
  const film = page.getByRole("dialog", { name: "Match recap" });
  await expect(film.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await film.getByRole("button", { name: "Next" }).click();
  await expect(film).toContainText("Selnes");
  await page.keyboard.press("ArrowLeft");
  await expect(film).toContainText("Nuke");
  await page.keyboard.press("Escape");
  await expect(film).toHaveCount(0);
  await page.getByRole("button", { name: "Match actions" }).click();
  await open.click();
  await film.getByRole("button", { name: "Skip" }).click();
  await film.getByRole("link", { name: /Open Arcade/ }).click();
  await expect(page.getByRole("heading", { name: "Badge locker" })).toBeVisible();
});
test("badge equipment persists by player and weekly missions can be revisited", async ({ page, mock }) => {
  mock.respond("/api/matches", (r) =>
    r.fulfill({
      json: [
        {
          id: replayId,
          key: replayId,
          finishedAt: recentFeed[0].finished_at,
          map: "de_nuke",
          stats: recentFeed[0].stats.map((row) => ({ ...row, total_kills: 33 })),
        },
      ],
    }),
  );
  await page.goto("/#hub?tab=arcade");
  await page.getByRole("button", { name: "Heavy hitter · earned" }).click();
  await page.getByRole("button", { name: "Equip badge", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Unequip", exact: true })).toBeVisible();
  const player = page.locator(".hub-line select").first();
  await player.selectOption({ label: "Selnes" });
  await expect(page.locator(".arc-banner")).toContainText("Selnes");
  await expect(page.locator(".arc-banner")).not.toContainText("Heavy hitter");
  await player.selectOption({ label: "Brotato" });
  await expect(page.locator(".arc-banner")).toContainText("Heavy hitter");
  await page.getByRole("button", { name: "Last week", exact: true }).click();
  await expect(page.getByRole("button", { name: "This week", exact: true })).toBeVisible();
  await expect(page.locator(".arc-records")).toContainText("33");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("recap resumes from the remaining hold and stops after the final score", async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "Match actions" }).click();
  await page.locator(".arc-launch").click();
  const film = page.locator(".arc-film");
  await page.clock.fastForward(2500);
  await film.getByRole("button", { name: "Pause", exact: true }).click();
  await page.clock.fastForward(6000);
  await expect(film.locator("h2")).toHaveText("Nuke");
  await film.getByRole("button", { name: "Play", exact: true }).click();
  await page.clock.fastForward(2200);
  await expect(film.locator("h2")).toHaveText("Selnes");
  await page.clock.fastForward(5000);
  await expect(film.getByRole("button", { name: "Replay", exact: true })).toBeVisible();
  await page.clock.fastForward(5000);
  await expect(film.locator("h2")).toHaveText("Win");
});

test("results and shared missions fit the first phone screen", async ({ page, mock }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const games = Array.from({ length: 5 }, (_, i) => ({
    ...recentFeed[0],
    id: i === 0 ? replayId : "12345678-1111-2222-3333-" + String(i).padStart(12, "0"),
    finished_at: new Date(Date.UTC(2026, 11, 10 - i)).toISOString(),
  }));
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: games }));
  await page.goto("/#matches");
  await expect(page.locator(".matches .match-scoreboard")).toHaveCount(5);
  await expect(page.locator(".matches .match-scoreboard").first()).toBeInViewport();
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  const scores = page.locator(".fixture>b");
  await expect(scores).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  const bottom = await page.locator(".navigation__links").evaluate((el) => el.getBoundingClientRect().top);
  expect(await scores.nth(2).evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(bottom);
  await page.goto("/#hub");
  const goals = page.locator(".arc-goals progress");
  await expect(goals).toHaveCount(3);
  expect(await goals.last().evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(bottom);
  const totals = await page.locator(".arc-goals article").allInnerTexts();
  await page.goto("/#hub?tab=arcade");
  await expect(page.locator(".arc-grid")).toBeVisible();
  expect(await page.locator(".arc-goals article").allInnerTexts()).toEqual(totals);
});

test("a comparison pair survives a replacement, swap and Back", async ({ page }) => {
  await page.goto("/#teams");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  for (const name of ["Brotato", "Selnes", "Toonga"])
    await page.getByRole("button", { name: "Select " + name, exact: true }).click();
  const dock = page.locator(".pair-dock");
  await expect(dock.getByLabel("Remove Selnes")).toHaveCount(0);
  await dock.getByLabel("Swap players").click();
  await expect(dock.locator("button").first()).toHaveAccessibleName("Remove Toonga");
  const link = dock.getByRole("link");
  const href = await link.getAttribute("href");
  await link.click();
  await expect(page.locator("#comparison-title")).toBeVisible();
  await page.goBack();
  await expect(link).toHaveAttribute("href", href!);
});
test("weekly goals use the same UTC week in the squad, magazine and locker", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-11T12:00:00Z"));
  await page.goto("/#hub");
  const goals = page.locator(".arc-goals");
  await expect(goals.locator("progress")).toHaveCount(3);
  const values = () => goals.locator("article").allTextContents();
  const expected = await values();
  for (const tab of ["weekly", "arcade"]) {
    await page.goto("/#hub?tab=" + tab);
    await expect(page.locator(tab === "weekly" ? ".edition" : ".arc-banner")).toBeVisible();
    await expect(goals).toContainText("2026-12-07");
    expect(await values()).toEqual(expected);
  }
  await goals.getByText("Last week", { exact: true }).click();
  await expect(goals).toContainText("2026-11-30");
});

test("keyboard search restores focus and retains a clip query on Back", async ({ page }) => {
  await page.goto("/#teams");
  const trigger = page.getByRole("button", { name: "Search Nupix" });
  await trigger.focus();
  await trigger.press("Enter");
  const input = page.getByRole("combobox", { name: /Search players/ });
  await input.fill("Clip Selnes");
  const hit = page.locator("#hit-0");
  await expect(hit).toContainText(/Selnes.*20\d\d-\d\d-\d\d/);
  await input.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(input).toHaveValue("Clip Selnes");
  const href = await hit.getAttribute("href");
  await input.press("Enter");
  await expect(page.locator("#active-highlight")).toContainText("Selnes");
  expect(new URL(page.url()).hash).toBe(href);
  await page.goBack();
  await trigger.click();
  await expect(input).toHaveValue("Clip Selnes");
});
test("rating cursor supports one rival and keyboard movement", async ({ page }) => {
  await page.goto("/#ratings");
  const selectors = page.locator(".rating-history select");
  await selectors.first().selectOption({ label: "Brotato" });
  await selectors.last().selectOption({ label: "Selnes" });
  const date = page.getByRole("slider", { name: "Brotato match date" });
  await expect(date).toBeVisible();
  const value = await date.getAttribute("aria-valuetext");
  await date.press("ArrowLeft");
  await expect(date).not.toHaveAttribute("aria-valuetext", value!);
  await expect(page.getByRole("slider", { name: "Selnes match date" })).toBeVisible();
});
test("player stats and duel selections keep round evidence in reach", async ({ page }) => {
  await page.goto(replayRoute + "/stats");
  const buttons = page.locator(".match-matrix tbody button:visible");
  await expect(buttons.nth(1)).toBeVisible();
  for (const n of [1, 0]) {
    await buttons.nth(n).click();
    await expect(buttons.nth(n)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".match-performer h3")).toHaveText(
      (await buttons.nth(n).locator("span").innerText()).trim(),
    );
  }
  await page.goto(replayRoute + "/duels");
  await page.locator(".match-duels__opponent").last().click();
  const exchange = page.locator(".run-link");
  const href = await exchange.getAttribute("href");
  await exchange.click();
  await expect(page.locator(".transport-play")).toBeVisible();
  expect(new URL(page.url()).hash).toBe(href);
});

test("squad ordering preserves zero, tied and missing ratings and latest match links", async ({ page, mock }) => {
  const soloId = recentFeed[1].id;
  mock.respond("/api/ratings", (route) =>
    route.fulfill({
      json: {
        players: ratings.map((r, i) =>
          i === 1 ? { ...r, history: r.history.map((p, j) => (j ? { ...p, id: soloId } : p)).slice(-1) } : r,
        ),
      },
    }),
  );
  await page.goto("/#teams");
  const sort = page.getByRole("group", { name: "Order squad by" });
  const rows = page.locator(".roster-row");
  await sort.getByRole("button", { name: "Premier" }).click();
  await expect(rows.first().locator(".roster-place")).toContainText("18,000");
  await expect(rows.nth(1).locator(".roster-place b")).toHaveText("#2");
  await expect(rows.nth(1).locator(".last-map")).toHaveAttribute(
    "href",
    "https://leetify.com/app/match-details/" + soloId + "/overview",
  );
  await sort.getByRole("button", { name: "Aim" }).click();
  await expect(page.locator('.roster-place[data-first="true"]')).toHaveCount(3);
  await expect(rows.first().locator(".roster-place strong")).toHaveText("0.0");
  await sort.getByRole("button", { name: "Utility" }).click();
  await expect(rows.first().locator(".roster-place b")).toHaveText("—");
  await expect(rows.first().locator(".last-map")).toHaveAttribute("href", "#review-" + replayId);
  await sort.getByRole("button", { name: "Squad #" }).click();
  await expect(page.locator(".roster-place")).toHaveCount(0);
});
test("highlight quick order and random choice respect player selection", async ({ page }) => {
  await page.goto("/#highlights");
  const scout = page.locator(".clip-scout");
  const pick = scout.getByRole("button", { name: /Toonga/ });
  await expect(pick).toBeVisible();
  expect(await pick.evaluate((button) => button.scrollWidth <= button.clientWidth + 1)).toBe(true);
  await pick.click();
  await page.getByRole("group", { name: "Clip order" }).getByRole("button", { name: "Best plays" }).click();
  const video = page.locator(".clip-stage video");
  await expect(page.locator(".highlight-queue__clip").first()).toHaveAttribute("aria-pressed", "true");
  const src = await video.getAttribute("src");
  await page.getByRole("button", { name: "Random clip" }).click();
  await expect(video).not.toHaveAttribute("src", src!);
  await expect(page.locator("#active-highlight")).toContainText("Toonga");
  await expect(pick).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".highlight-queue__clip[aria-pressed=true]")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("profile comparisons use only older games and keep score and replay in sync", async ({ page, mock }) => {
  const report = playerFixture(brotato.steamId, "report");
  if (!("detailedMatches" in report)) throw Error("Expected report");
  const [first, second] = report.detailedMatches;
  const games = [
    first,
    second,
    ...[10, 0, 20].map((dpr, i) => ({
      ...first,
      id: "older-" + i,
      finished_at: new Date(Date.UTC(2026, 11, 8 - i)).toISOString(),
      stats: { ...first.stats, dpr },
    })),
  ];
  mock.respond("/api/player?steamId=" + brotato.steamId + "&view=report", (route) =>
    route.fulfill({
      json: {
        ...report,
        detailedMatches: games.map((g, i) =>
          i === 2
            ? {
                ...g,
                result: "LOSS",
                playerScore: 7,
                opponentScore: 13,
                stats: { ...g.stats, total_kills: 5, total_deaths: null },
              }
            : i === 1
              ? { ...g, stats: { ...g.stats, dpr: 30 } }
              : g,
        ),
      },
    }),
  );
  await page.goto("/#player/" + brotato.steamId);
  const focus = page.getByRole("region", { name: "Player spotlight" });
  await expect(focus.locator(".focus-caption")).toContainText("-15 vs prior 4 games");
  await expect(focus.getByRole("link", { name: /Review match/ })).toHaveAttribute("href", "#review-" + first.id);
  await focus.getByRole("button", { name: /MIRAGE/ }).click();
  await expect(focus.locator(".focus-caption")).toContainText("+20 vs prior 3 games");
  await expect(focus.getByText("Score unavailable")).toBeVisible();
  await expect(focus.getByRole("link", { name: /Leetify/ })).toHaveAttribute("href", new RegExp(second.id));
  await focus.getByRole("button", { name: /Flash assists/ }).click();
  await expect(focus.locator(".focus-caption")).toContainText("No data");
  const column = focus.getByRole("group", { name: /Flash assists by match/ });
  await column.getByRole("button").nth(2).click();
  await expect(focus.locator(".focus-line")).toContainText("Lost by 6 rounds · 5 K / — D / 3 A");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("quick results retain other filters and link to the match cast", async ({ page }) => {
  await page.goto("/#matches");
  const filters = page.getByRole("group", { name: "Filter by result" });
  await expect(filters.getByRole("button", { name: "All 2" })).toBeVisible();
  await expect(filters.getByRole("button", { name: "Losses 0" })).toBeVisible();
  await filters.getByRole("button", { name: "Wins 1" }).click();
  await expect(page.locator(".mx-card")).toHaveCount(1);
  await page.getByLabel("Search matches").fill("mirage");
  await expect(filters.getByRole("button", { name: "Wins 0" })).toHaveAttribute("aria-pressed", "true");
  await filters.getByRole("button", { name: "All 1" }).click();
  await expect(page.locator(".mx-card")).toContainText("Mirage");
  await page.goto("/#review-" + replayId);
  await expect(page.getByRole("heading", { name: "Nupix standouts" })).toBeVisible();
  await expect(page.locator(".match-review__standout a").first()).toHaveAttribute("href", /stats\?player=/);
});
test("queue jump follows the selected clip and podium links compare the leading players", async ({ page }) => {
  await page.goto("/#highlights");
  const jump = page.getByRole("combobox", { name: "Jump to clip" });
  const [src] = await jump.selectOption({ index: 1 });
  await expect(page.locator(".clip-stage video")).toHaveAttribute("src", src);
  await expect(page.locator(".clip-counter")).toContainText("2 /");
  await page.goto("/#leaderboards");
  const directory = page.getByRole("combobox", { name: "Jump to Performance stat" });
  const metric = await directory.locator("option").nth(2).getAttribute("value");
  await directory.selectOption({ index: 2 });
  await expect(page.locator("#leaderboard-" + metric)).toBeFocused();
  const compare = page.locator(".podium-chase").first();
  await expect(compare).toHaveAttribute("href", /^#compare\/\d+\/\d+$/);
  const hash = await compare.getAttribute("href");
  await compare.click();
  await expect.poll(() => new URL(page.url()).hash).toBe(hash);
});

test("round review opens the economy, 2D highlights and a timed duel without leaking markers in blind mode", async ({
  page,
}) => {
  await page.goto(replayRoute + "/rounds/13");
  const view = page.getByRole("combobox", { name: "Round view" });
  await view.selectOption("economy");
  await expect(page.locator(".round-economy")).toBeVisible();
  await view.selectOption("highlights");
  await expect(page.locator(".replay-highlights button").first()).toBeVisible();
  await view.selectOption("log");
  await expect(page.locator(".duel-log .replay-timeline li").first()).toHaveCSS("display", "grid");
  await page
    .getByRole("button", { name: /Watch duel at/ })
    .first()
    .click();
  await expect(view).toHaveValue("map");
  await expect(page.locator(".replay-round-rail [data-clip]").first()).toBeAttached();
  await page.getByRole("button", { name: "Hide round results" }).click();
  await expect(page.locator(".replay-round-rail [data-clip]")).toHaveCount(0);
});

test("Home changes the score, story, lineup and clip together without borrowing future stats", async ({
  page,
}) => {
  await page.goto("/");
  const board = page.getByRole("region", { name: "Squad comparison" });
  const results = page.getByRole("region", { name: "Recent results" });
  await expect(board.locator(".squad-stage a")).toHaveCount(8);
  await expect(page.locator(".moment-panel")).toContainText("Moment of the match");
  await board.locator(".od-mode").click();
  await board.getByRole("button", { name: "K/D" }).click();
  await expect(board.locator(".squad-stage a").first()).toContainText("1.7 K/D");
  await results.locator(".result-picks button").nth(1).click();
  await expect(page.locator(".cover-score")).toHaveAttribute("href", "#review-" + recentFeed[1].id);
  await expect(page.locator(".cover-score")).toContainText("Unknown");
  await page.locator(".od-story-open").click();
  await expect(page.getByRole("region", { name: "Match story" })).toContainText("Brotato");
  await expect(page.getByLabel("Story player").locator("option")).toHaveCount(1);
  await expect(page.locator(".moment-panel")).toContainText("another match");
  await expect(board.getByRole("button", { name: "K/D" })).toHaveAttribute("aria-pressed", "true");
  await board.getByRole("button", { name: "Recent form" }).click();
  await expect(board).toContainText("No recent ADR data");
  await expect(page.locator(".arc-strip a[href$='/stats']")).toHaveAttribute(
    "href",
    "#review-" + recentFeed[1].id + "/stats",
  );
  await results.locator(".form-run button").first().click();
  await expect(page.locator(".cover-score")).toContainText("13–7");
  await expect(board).toContainText("Squad avg 0");
  await expect(page.locator(".moment-panel")).toContainText("Moment of the match");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("Premier badges and squad range use only current ranked players across match selections", async ({
  page,
  mock,
}) => {
  const values = [9999, 10000, 20001];
  mock.respond("/api/ratings", (route) =>
    route.fulfill({ json: { players: ratings.map((p, i) => ({ ...p, currentRating: values[i] })) } }),
  );
  await page.goto("/");
  const stats = page.getByRole("region", { name: "Current Premier ratings" });
  await expect(stats).toContainText("3 of 8 rated");
  await expect(stats.locator(".od-big")).toHaveText(["20,001", "13,333", "9,999", "10,002 pts"]);
  const badges = page.locator(".premier-tag");
  await expect(badges).toHaveCount(8);
  await expect(badges.filter({ hasText: "9,999" })).toHaveAttribute("data-tier", "light-blue");
  await expect(badges.filter({ hasText: "10,000" })).toHaveAttribute("data-tier", "blue");
  await expect(badges.filter({ hasText: "20,001" })).toHaveAttribute("data-tier", "fuchsia");
  await page.locator(".form-run button").nth(1).click();
  await expect(stats.locator(".od-big")).toHaveText(["20,001", "13,333", "9,999", "10,002 pts"]);
  await expect(stats.locator(".tier-chart [data-marker]")).toHaveCount(3);
});

test("session cards explain the award and link to the winning player's stats", async ({ page, mock }) => {
  const match = structuredClone(recentFeed[0]);
  Object.assign(match.stats[1], { form_delta: 0.02, form_matches: 6, cs_rating_change: 0 });
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: [match] }));
  await page.goto("/#matches");
  await page
    .getByRole("button", { name: /Match tools/ })
    .first()
    .click();
  await expect(page.locator(".game-session")).toContainText("+6 rounds");
  const award = page.locator(".game-award");
  await expect(award).toContainText("Top Leetify +19.0");
  await expect(award).toContainText("+2.0 vs prior 6");
  await expect(award).toContainText("CS Rating 0");
  await award.getByRole("link").click();
  await expect(page).toHaveURL(new RegExp("stats\\?player=" + match.stats[1].steam64_id));
});

test("profile rivalry changes stat and teammate while retaining the right comparison link", async ({ page }) => {
  await page.goto("/#player/" + brotato.steamId);
  await page.getByRole("button", { name: "Rivalry", exact: true }).click();
  const stage = page.getByRole("region", { name: "Career and rivalry" });
  await expect(stage.locator(".career-bests a").first()).toHaveAttribute(
    "href",
    /^(#review-|https:\/\/leetify\.com\/app\/match-details\/)/,
  );
  const rival = stage.getByLabel("Choose teammate");
  await rival.selectOption({ label: "Selnes" });
  await stage.getByRole("button", { name: "Kills", exact: true }).click();
  await expect(stage.locator(".faceoff")).toContainText("Higher Kills");
  await expect(stage.locator(".rival-series a").first()).toHaveAttribute(
    "href",
    /^(#review-|https:\/\/leetify\.com\/app\/match-details\/)/,
  );
  await rival.selectOption({ label: "Toonga" });
  await expect(stage.getByRole("link", { name: "Compare ↗" })).toHaveAttribute(
    "href",
    "#compare/" + brotato.steamId + "/" + (await rival.inputValue()),
  );
  await expect(stage.locator(".faceoff")).toContainText("Toonga");
});

test("Squad Cup opens from leaderboards and traces historical titles to counted matches", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2099-12-29T12:00:00Z"));
  await page.goto("/#leaderboards");
  await page.getByRole("link", { name: /Squad Cup · Weekly/ }).click();
  await expect(page.getByRole("heading", { name: "This week’s standings" })).toBeVisible();
  await page.locator(".cup-hall button").first().click();
  await expect(page.getByRole("heading", { name: "Final standings" })).toBeVisible();
  expect(
    await page
      .locator(".cup-row strong")
      .evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1)),
  ).toBe(true);
  const other = page.locator(".cup-row[aria-pressed=false]").first();
  const name = await other.locator("span").innerText();
  await other.click();
  await expect(page.locator(".cup-detail header")).toContainText(name.trim());
  await expect(page.locator(".cup-game").first()).toHaveAttribute("href", /^(#review-|https:\/\/leetify\.com)/);
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await expect(page.locator(".cup-empty")).toBeVisible();
});

test("Cup keeps a zero tie, saved identity and Sunday UTC finish together", async ({ page, mock }) => {
  await page.clock.setFixedTime(new Date("2099-12-27T23:55:00Z"));
  const stats = recentFeed[0].stats.map((row) => ({ ...row, total_kills: 0 }));
  mock.respond("/api/matches?scope=leaderboards", (route) =>
    route.fulfill({
      json: [
        {
          key: "cup-zero",
          id: "cup-zero",
          map: "de_nuke",
          finishedAt: "2099-12-27T23:30:00Z",
          teamScore: [12, 12],
          stats,
        },
      ],
    }),
  );
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), brotato.steamId);
  await page.goto("/#hub?tab=cup&film=" + stats[1].steam64_id);
  const board = page.locator(".cup-board");
  await expect(board.locator(".cup-row")).toHaveCount(2);
  await expect(board.locator(".cup-row[aria-pressed=true]")).toContainText("Brotato");
  await expect(board.locator(".cup-row[aria-pressed=true]")).toContainText("You");
  await expect(board.locator(".cup-detail")).toContainText("No points yet");
  await expect(board.locator(".cup-game")).toContainText("27 Dec, 23:30 UTC");
});

test("cinematic titles yield to playback and replay speed resets between clips", async ({ page }) => {
  const match = "a2a53451-d514-46ab-a5f2-074f7a96f714";
  await page.goto("/#highlights/" + match + "/15-18516?match=" + match);
  const watch = page.locator(".highlight-watch");
  const video = watch.locator("video");
  const intro = watch.locator(".clip-intro");
  await expect(intro).toBeVisible();
  await expect(watch.getByRole("button", { name: "Cinema mode" })).toBeVisible();
  await video.evaluate((v: HTMLVideoElement) => {
    v.muted = true;
  });
  await watch.locator(".premiere-play").click();
  await expect(intro).toHaveCount(0);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.05);
  await watch.getByRole("button", { name: "Replay at half speed" }).click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(0.5);
  await watch.getByRole("button", { name: "Normal speed" }).click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(1);
  await watch.getByRole("button", { name: "Cinema mode" }).click();
  await expect(page.locator(".highlight-queue")).toBeHidden();
  await watch.getByRole("button", { name: "Replay at half speed" }).click();
  await expect(watch.locator(".slow-cut")).toHaveAttribute("aria-pressed", "true");
  const first = await video.getAttribute("src");
  await watch.getByRole("button", { name: "Next clip" }).click();
  await expect(video).not.toHaveAttribute("src", first!);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".highlight-queue")).toBeVisible();
});
test("cinematic collections open a filtered run and reduced motion suppresses the intro", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#highlights");
  const shelf = page.getByRole("region", { name: "Watch collections" });
  await expect(page.locator(".clip-hero img")).toHaveCSS("animation-name", "none");
  await page.getByRole("group", { name: "Clip order" }).getByRole("button", { name: "Best plays" }).click();
  await shelf.getByRole("button", { name: /Five down/ }).click();
  await expect(page.locator(".highlight-queue__clip").first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".auto-next input")).toBeChecked();
  await expect(page.locator(".clip-stage video")).toBeInViewport();
});

test.describe("player setup", () => {
  test.use({ previewPlayer: true });
  test("preview requires a choice and remembers the real Brotato on the same deep link", async ({ page }) => {
    await page.goto(replayRoute + "/stats");
    const dialog = page.getByRole("dialog", { name: "Who are you?" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Brotato" }).click();
    await expect(page.getByRole("table", { name: "Performance" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("nupix:me"))).toBe(brotato.steamId);
    await page.reload();
    await expect(page.getByRole("table", { name: "Performance" })).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
  test("spectators can browse without claiming a player", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "I'm a spectator" }).click();
    await page.reload();
    await expect(page.locator(".match-cover")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
test("match details keep both teams across every category", async ({ page }) => {
  await page.goto(replayRoute + "/stats");
  const matrix = page.locator(".match-matrix");
  await expect(matrix.locator("tbody")).toHaveCount(2);
  const names = await matrix.locator("tbody button span").allTextContents();
  expect(names.length).toBeGreaterThanOrEqual(10);
  for (const team of await matrix.locator("tbody").all()) {
    await expect(team.getByRole("img", { name: "Best on team" }).first()).toBeVisible();
  }
  for (const [tab, stat] of [
    ["Performance", "Total damage"],
    ["Aim", "Pre-aim error"],
    ["Utility", "Unused utility / death"],
    ["Opening duels & clutches", "Clutch wins"],
    ["Teamplay & incidents", "Deaths traded"],
  ]) {
    await matrix.getByRole("tab", { name: tab }).click();
    await expect(matrix.getByRole("columnheader", { name: stat })).toBeVisible();
    await expect(matrix.locator("tbody button span")).toHaveText(names);
  }
  await page.keyboard.press("Home");
  await expect(matrix.getByRole("tab", { name: "Performance" })).toHaveAttribute("aria-selected", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
test("match details preserve real zeros, missing stats and saved player priority", async ({ page, mock }) => {
  const game = recentFeed[0];
  mock.respond("/api/matches?match=" + replayId, (route) => route.fulfill({ json: game }));
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), brotato.steamId);
  await page.goto(replayRoute + "/stats");
  const matrix = page.locator(".match-matrix");
  const mine = matrix.getByRole("row").filter({ hasText: "Brotato" });
  await expect(mine.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await expect(mine.locator("td").nth(1)).toHaveText("0.0");
  await expect(matrix.getByRole("row").filter({ hasText: "Selnes" }).locator("td").nth(1)).toHaveText("—");
  await matrix.getByRole("tab", { name: "Aim" }).click();
  await expect(mine.locator("td").nth(5)).toHaveText("0");
});
test("head to head swaps perspective and links each exchange to its lead-in", async ({ page }) => {
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), toonga.steamId);
  await page.goto(replayRoute + "/duels");
  const names = page.locator(".duel-fighter strong");
  await expect(names.first()).toHaveText("Toonga");
  const original = await names.allTextContents();
  const score = page.locator(".duel-result b");
  const values = await score.allTextContents();
  const tape = page.locator(".duel-tape a");
  await expect(tape).toHaveCount(values.reduce((a, n) => a + Number(n), 0));
  const first = await tape.first().getAttribute("href");
  const won = await tape.first().getAttribute("data-won");
  await page.getByRole("button", { name: "Swap sides" }).click();
  await expect(page.getByRole("button", { name: "Swap sides" })).toBeFocused();
  await expect(names).toHaveText(original.reverse());
  await expect(score).toHaveText(values.reverse());
  await expect(tape.first()).toHaveAttribute("href", first!);
  await expect(tape.first()).not.toHaveAttribute("data-won", won!);
  await tape.first().click();
  const time = page.getByRole("slider", { name: "Replay time" });
  await expect(time).toHaveValue(first!.split("?at=")[1]);
  await expect(page.locator(".replay-transport")).toBeInViewport();
});
test("live replay follows the clock, replays the latest kill and respects hidden results", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(replayRoute + "/rounds/13?at=11141");
  const cut = page.locator(".replay-cut");
  await expect(cut).toContainText("Toonga");
  await expect(page.locator(".pulse-clock b")).toHaveText("0:11");
  await expect(cut.locator("span").first()).toHaveCSS("animation-name", "none");
  await expect(page.locator(".round-playback__kills [aria-current=step]")).toHaveCount(1);
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30_000));
  await cut.click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue("8641");
  await page.clock.runFor(300);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(Number(await page.getByRole("slider", { name: "Replay time" }).inputValue())).toBeGreaterThan(8641);
  await page.getByRole("button", { name: "Hide round results" }).click();
  await expect(cut).toHaveCount(0);
  await expect(page.locator(".round-pulse")).toBeVisible();
  await expect(page.locator(".round-seek__marks")).toHaveCount(0);
});

test("a lower-site duel starts on the right floor and playback controls stay clear at laptop widths", async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem("nu:floor", "upper"));
  await page.goto(replayRoute + "/rounds/3?at=42469");
  await expect(page.getByRole("button", { name: "Lower", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const width of [1000, 1080, 1121]) {
    await page.setViewportSize({ width, height: 800 });
    const controls = await page.locator(".replay-transport").boundingBox();
    const floor = await page.locator(".floor-tabs").boundingBox();
    expect(controls!.x + controls!.width <= floor!.x || controls!.y + controls!.height <= floor!.y).toBe(true);
  }
});

test("match reel switches between player, category, round and chronological playback", async ({ page }) => {
  await page.goto("/#review-17b3472d-97ad-4387-8efe-b4d0a99389e0/highlights");
  const reel = page.locator(".match-reel"),
    video = page.locator(".clip-stage video");
  await expect(video).toHaveAttribute("src", /round-6-72094/);
  await reel.getByRole("button", { name: /Brotato/ }).click();
  await expect(video).toHaveAttribute("src", /round-12-/);
  await reel.getByLabel("Clip category").selectOption("reverse");
  await expect(video).toHaveAttribute("src", /round-6-90234/);
  await reel.getByRole("button", { name: /^Round 6 · 2/ }).click();
  await expect(page.locator(".highlight-queue__clip")).toHaveCount(2);
  await reel.getByRole("button", { name: /Play all · 4/ }).click();
  await expect(video).toHaveAttribute("src", /round-5-/);
  await expect(page.locator(".highlight-queue__clip")).toHaveCount(4);
});

test("recap exports a scorecard with native sharing unavailable", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Match actions" }).click();
  await page.locator(".arc-launch").click();
  const film = page.locator(".arc-film");
  await film.getByRole("button", { name: "Skip" }).click();
  await expect(film.locator(".recap-ratings a")).toHaveCount(2);
  const wait = page.waitForEvent("download");
  await film.getByRole("button", { name: "Share scorecard" }).click();
  expect((await wait).suggestedFilename()).toBe("nupix-" + replayId + ".png");
});

test("round breakdown connects the economy, opener and final duel to playback", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(replayRoute + "/rounds/13");
  const panel = page.locator(".round-summary");
  await panel.locator("summary").click();
  await expect(panel.locator(".break-cash")).toContainText("CT $3,450");
  await expect(panel.locator(".break-intro b")).toHaveText("Toonga");
  await expect(panel.locator(".break-intro img")).toBeVisible();
  await expect(panel.locator("li")).toHaveCount(6);
  await expect(panel.locator("li").first()).toHaveCSS("animation-name", "none");
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30000));
  await panel.getByRole("button", { name: /Final duel/ }).click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue("19547");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(panel.locator("ol")).toBeHidden();
  await panel.locator("summary").click();
  await panel.locator("li button").first().click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue("8641");
  await page.getByRole("button", { name: "Hide round results" }).click();
  await expect(panel).toHaveCount(0);
});

test("storyline links the same filmed round to breakdown, replay and clips", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(replayRoute);
  await page.getByRole("button", { name: /Storyline ↓/ }).click();
  const story = page.locator("#match-storyline");
  await expect(story).toBeInViewport();
  await story.getByRole("button", { name: /On film/ }).click();
  const slider = story.getByRole("slider");
  await expect(slider).toHaveValue("13");
  await expect(story.locator(".story-frame img")).toHaveCSS("animation-name", "none");
  await expect(story.getByRole("link", { name: /Watch R13/ })).toHaveAttribute("href", /rounds\/13(\?|$)/);
  await story.getByRole("link", { name: "Breakdown" }).click();
  await expect(page.locator(".round-summary[open] .break-intro")).toContainText("Toonga");
  await page.goBack();
  await expect(slider).toHaveValue("13");
  await expect(slider).toBeInViewport();
  await story.getByRole("link", { name: "1 clip" }).click();
  await expect(page.locator(".clip-stage video")).toHaveAttribute("src", /round-13\.mp4/);
});
test("story playback advances and stops on manual selection", async ({ page }) => {
  await page.goto(replayRoute);
  const story = page.locator("#match-storyline");
  const slider = story.getByRole("slider");
  await expect(slider).toBeVisible();
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30000));
  await story.getByRole("button", { name: "Play story" }).click();
  await expect(slider).toHaveValue("0");
  await page.clock.runFor(1900);
  await expect(slider).toHaveValue("1");
  await story.getByRole("button", { name: "Next storyline round" }).click();
  await page.clock.runFor(2000);
  await expect(slider).toHaveValue("2");
  await expect(story.getByRole("button", { name: "Play story" })).toBeVisible();
});

test("player impact separates overlapping moments, remembers replay and filters clips", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(replayRoute);
  const story = page.locator("#match-storyline");
  await story
    .locator(".impact-roster")
    .getByRole("button", { name: /Toonga/ })
    .click();
  const row = story.locator(".impact-cuts");
  await row.getByRole("button", { name: /R13.*Opening/ }).click();
  const watch = story.getByRole("link", { name: "Watch R13" });
  await expect(watch).toHaveAttribute("href", /rounds\/13\?at=11141$/);
  await row.getByRole("button", { name: /R13.*Multikill/ }).click();
  await expect(story.locator(".story-frame h4")).toHaveText("3 kills");
  await expect(story.locator(".story-frame img")).toHaveCSS("animation-name", "none");
  await expect(watch).toHaveAttribute("href", /rounds\/13\?at=22047$/);
  await watch.click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue("22047");
  await page.goBack();
  await expect(story.locator(".story-frame h4")).toHaveText("3 kills");
  await story.getByRole("link", { name: "1 clip" }).click();
  await expect(page.locator(".match-reel").getByRole("button", { name: /Toonga/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goBack();
  await story.locator(".impact-types").getByRole("button", { name: /Trade/ }).click();
  await expect(story.locator(".story-frame h4")).toContainText("Trade");
  await story.locator(".impact-roster").getByRole("button", { name: "Team" }).click();
  await expect(story.locator(".impact-moments")).toHaveCount(0);
});

test("player playback advances within the same round and pauses when the player changes", async ({ page }) => {
  await page.goto(replayRoute);
  const story = page.locator("#match-storyline");
  const roster = story.locator(".impact-roster");
  await roster.getByRole("button", { name: /Toonga/ }).click();
  await story
    .locator(".impact-cuts")
    .getByRole("button", { name: /R13.*Opening/ })
    .click();
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30000));
  await story.getByRole("button", { name: "Play moments" }).click();
  await page.clock.runFor(1900);
  await expect(story.locator(".impact-cuts [aria-current=step]")).toContainText("Multikill");
  await expect(story.getByRole("slider")).toHaveValue("13");
  await roster.getByRole("button", { name: /Brotato/ }).click();
  await expect(story.locator(".impact-tag")).toContainText("Brotato");
  await expect(story.getByRole("button", { name: "Play moments" })).toBeVisible();
});

test("chemistry switches pairs and maps without changing saved identity", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#hub?tab=chemistry");
  const panel = page.getByRole("region", { name: "Player chemistry" });
  const saved = await page.evaluate(() => localStorage.getItem("nupix:me"));
  const subject = panel.getByRole("combobox", { name: "Player" });
  await subject.selectOption({ label: "Toonga" });
  await panel
    .getByRole("button", { name: /Brotato/ })
    .first()
    .click();
  const duo = panel.locator(".chem-hero h2");
  await expect(duo).toHaveText("Toonga + Brotato");
  await expect(panel.locator(".chem-cover")).toHaveCount(2);
  await expect(panel.locator(".chem-hero img").first()).toHaveCSS("animation-name", "none");
  await panel.getByRole("combobox", { name: "Rank by" }).selectOption("trades");
  await expect(panel.locator(".duo-pick[aria-pressed=true]")).toContainText("chances");
  await panel.getByRole("combobox", { name: "Map" }).selectOption({ index: 1 });
  await expect(duo).toHaveText("Toonga + Brotato");
  await panel.getByRole("button", { name: "ADR", exact: true }).click();
  await expect(panel.locator(".chem-compare")).toContainText("damage per round");
  await panel.getByRole("button", { name: "Wins", exact: true }).click();
  await expect(panel.locator(".chem-compare")).toContainText("Win rate");
  expect(await page.evaluate(() => localStorage.getItem("nupix:me"))).toBe(saved);
  await panel.getByRole("combobox", { name: "Map" }).selectOption("");
  await panel.locator(".chem-ranks button").first().click();
  await expect(panel.locator(".chem-hero")).toBeInViewport();
  await expect(panel.locator(".chem-games a").first()).toHaveAttribute("href", /^#review-/);
});

test("squad builder drafts, swaps and hands five unique players to veto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#hub?tab=builder");
  const panel = page.locator(".squad-builder");
  const button = (name: string) => panel.getByRole("button", { name, exact: true });
  await button("Clear").click();
  await expect(panel.getByRole("status")).toContainText("0/5");
  await panel.locator(".draft-bench button").first().click();
  await panel.locator(".draft-stage button").first().click();
  await button("Remove").click();
  await button("Most played").click();
  await expect(panel.locator(".draft-stage button")).toHaveCount(5);
  await button("Last five").click();
  const starter = panel.locator(".draft-stage button").first();
  const old = await starter.innerText();
  await starter.click();
  await button("Cancel").click();
  await starter.click();
  await panel.locator(".draft-bench button").first().click();
  await expect(starter).not.toHaveText(old);
  await button("Lock lineup").click();
  await expect(starter).toBeDisabled();
  await button("Edit lineup").click();
  await expect(starter).toBeEnabled();
  await button("Lock lineup").click();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await panel.getByRole("link", { name: /Map veto/ }).click();
  await expect(page.getByText("Simulate a veto · 5/5")).toBeVisible();
  await expect(page.locator(".veto-squad button[aria-pressed=true]:visible")).toHaveCount(5);
});
test("squad builder keeps a chemistry draft through veto and back", async ({ page }) => {
  await page.goto("/#hub?tab=chemistry");
  await page.getByRole("link", { name: /Build around/ }).click();
  const panel = page.locator(".squad-builder");
  const starters = panel.locator(".draft-stage button");
  await expect(starters).toHaveCount(2);
  for (let i = 0; i < 3; i++) await panel.locator(".draft-bench button").first().click();
  const five = await starters.allTextContents();
  await panel.getByRole("link", { name: /Map veto/ }).click();
  await expect(page.getByText("Simulate a veto · 5/5")).toBeVisible();
  await expect(page.locator(".veto-squad button[aria-pressed=true]:visible")).toHaveCount(5);
  await page.goBack();
  await expect(starters).toHaveText(five);
  await panel.getByRole("button", { name: "Clear", exact: true }).click();
  await page.reload();
  await expect(panel.getByRole("status")).toContainText("0/5");
});

test("map veto edits the pool, bans once, reveals the decider and reverses it", async ({ page }) => {
  await page.goto("/#map-prep");
  await page.getByRole("button", { name: /Start map veto/ }).click();
  const panel = page.locator(".veto");
  for (let i = 0; i < 5; i++) await panel.locator('.veto-squad button[aria-pressed="false"]').first().click();
  await panel.getByRole("button", { name: /Edit pool/ }).click();
  const picks = panel.locator('.veto-tools button[aria-pressed="true"]');
  while ((await picks.count()) > 3) await picks.last().click();
  await panel.getByRole("button", { name: /Done/ }).click();
  const cards = panel.locator(".veto-grid button");
  const winner = await cards.last().locator("b").innerText();
  await cards.first().press("Enter");
  await expect(cards.first()).toBeDisabled();
  await expect(cards.nth(1)).toBeFocused();
  await cards.nth(1).click();
  await expect(panel.getByRole("status")).toHaveText("Match ready");
  await expect(panel.locator("h3")).toHaveText(winner);
  await expect(page.locator("#map-intel")).toContainText(winner);
  await expect(panel.locator(".veto-line img")).toHaveCount(5);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await panel.getByRole("button", { name: "Undo ban" }).click();
  await expect(panel.locator(".veto-grid button:enabled")).toHaveCount(2);
  await panel.getByRole("button", { name: "Reset veto" }).click();
  await expect(panel.locator(".veto-grid button:enabled")).toHaveCount(3);
});

test("tactical room changes radar layers, compares sides and opens the selected replay", async ({ page }) => {
  await page.goto("/#hub?tab=maps&map=de_mirage");
  const room = page.locator(".tactical");
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const link = room.locator(".tac-moment a");
  await expect(link).toBeVisible({ timeout: 15000 });
  const first = await link.getAttribute("href");
  await button("Next moment").click();
  await expect(link).not.toHaveAttribute("href", first!);
  await button("Compare").click();
  await expect(room.locator(".tac-board")).toHaveCount(2);
  await button("Positions").click();
  await expect(room.locator(".tac-density circle").first()).toBeAttached();
  await button("Utility").click();
  await expect(room.locator(".tac-board")).toHaveCount(1);
  await expect(room.getByText(/Throwers unavailable/)).toBeVisible();
  await button("A").click();
  await expect(button("Site A ×")).toBeVisible();
  await button("Openings").click();
  await expect(link).toHaveAttribute("href", first!);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await link.click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue(first!.split("?at=")[1]);
  expect(new URL(page.url()).hash).toEqual(first);
});

test("tactical room carries veto players and separates Nuke floors", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#hub?tab=builder");
  await page.getByRole("link", { name: /Map veto/ }).click();
  const panel = page.locator(".veto");
  const others = panel.locator(".veto-grid button:enabled").filter({ hasNotText: /Nuke/i });
  await expect(panel.locator(".veto-grid")).toBeVisible();
  const count = await others.count();
  for (let i = 0; i < count; i++) await others.first().click();
  await panel.getByRole("link", { name: /Tactical Map Room/ }).click();
  const room = page.locator(".tactical");
  await expect(room.locator("h2")).toHaveText("Nuke");
  await expect(room.locator(".tac-players img")).toHaveCount(5);
  await room.getByRole("button", { name: /Upper A/ }).click();
  await expect(room.locator("svg image")).toHaveAttribute("href", "/replay-maps/nuke-lower.png", {
    timeout: 15000,
  });
  await room.getByRole("button", { name: /Lower B/ }).click();
  await expect(room.locator("svg image")).toHaveAttribute("href", "/replay-maps/nuke.png");
});

test("personal debrief switches perspective and seeks the selected play without changing identity", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), toonga.steamId);
  await page.goto(replayRoute);
  await page.getByRole("link", { name: "Debrief", exact: true }).click();
  const report = page.locator(".personal-report");
  await expect(report.locator(".pr-hero small")).toContainText("Your debrief / Toonga");
  await report.locator(".pr-roster").getByRole("link", { name: "Brotato" }).click();
  await expect(report.locator(".pr-hero small")).toContainText("Brotato");
  await expect(report.locator(".pr-notes a")).toHaveAttribute("href", new RegExp(brotato.steamId + "$"));
  await report
    .locator(".pr-roster")
    .getByRole("link", { name: /Toonga/ })
    .click();
  await expect(report.locator(".pr-picks button")).toHaveCount(3);
  const watch = report.locator(".pr-cut a");
  const first = await watch.getAttribute("href");
  await report.locator(".pr-picks button").nth(1).click();
  await expect(watch).not.toHaveAttribute("href", first!);
  const href = await watch.getAttribute("href");
  expect(await page.evaluate(() => localStorage.getItem("nupix:me"))).toBe(toonga.steamId);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await watch.click();
  await expect(page.getByRole("slider", { name: "Replay time" })).toHaveValue(href!.split("?at=")[1]);
});

test("Player DNA connects form, squad races and replay evidence", async ({ page }) => {
  await page.goto("/#player/" + brotato.steamId);
  await page.getByRole("button", { name: "Player DNA", exact: true }).click();
  const panel = page.locator("#player-dna");
  await panel.getByRole("button", { name: /Survival/ }).click();
  await expect(panel).toContainText("Rounds survived");
  await panel.getByRole("button", { name: "Previous 20" }).click();
  await expect(panel.locator(".dna-chart small")).toContainText("Previous 20");
  await panel.getByLabel("DNA opponent").selectOption({ label: "Selnes" });
  await expect(page.getByLabel("Choose teammate")).toHaveValue(selnes.steamId);
  await expect(page.locator(".rival-race")).toContainText("Selnes");
  await panel.getByRole("button", { name: /Reveal weapons/ }).click();
  await expect(panel.locator(".dna-scan a").first()).toHaveAttribute("href", /^#review-.*\/rounds\/\d+\?at=\d+/);
  await panel.getByRole("link", { name: /Explore positions/ }).click();
  await expect(page.locator(".tac-layers button").filter({ hasText: "Positions" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("Ranked seasons reveal a contender, filter promotion battles and browse trophies", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-30T14:00:00Z"));
  await page.goto("/#hub?tab=ranked&contender=" + toonga.steamId);
  const panel = page.locator(".rk");
  const picker = panel.getByRole("combobox", { name: "Contender" });
  await expect(picker).toHaveValue(toonga.steamId);
  await panel.getByRole("button", { name: /Reveal rank/ }).click();
  const modal = page.getByRole("dialog", { name: "Rank reveal" });
  await expect(modal).toContainText("Toonga");
  await modal.getByRole("button", { name: "Continue" }).click();
  await expect(modal).toBeHidden();
  await panel.getByRole("button", { name: "Promotion battles" }).click();
  await expect(panel.locator(".rk-log a").first()).toContainText(/Promot|Series/);
  await panel.locator(".rk-row").filter({ hasText: "Brotato" }).click();
  await expect(picker).toHaveValue(brotato.steamId);
  await panel.getByRole("combobox", { name: "Season", exact: true }).selectOption("2026-11");
  await expect(panel.locator(".rk-info")).toContainText("November 2026");
  await expect(panel.locator(".rk-cups>div")).toHaveCount(4);
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("Rank movement follows the debrief while alerts stay with the saved player", async ({ page, mock }) => {
  await page.clock.setFixedTime(new Date("2099-01-10T12:00Z"));
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), brotato.steamId);
  let count = 3;
  mock.respond("/api/matches?scope=leaderboards", (r) =>
    r.fulfill({
      json: [0, 1, 2, 3, 4, 5].slice(0, count).map((i) => ({
        id: "rank-" + i,
        key: "rank-" + i,
        mode: "matchmaking",
        map: "de_nuke",
        finishedAt: "2099-01-0" + (i + 1) + "T12:00Z",
        teamScore: i === 5 ? [7, 13] : i === 1 || i === 3 ? [12, 12] : [13, 7],
        stats: [
          i >= 3
            ? { ...recentFeed[0].stats[0], steam64_id: toonga.steamId, name: toonga.name }
            : recentFeed[0].stats[i === 0 ? 0 : 1],
        ],
      })),
    }),
  );
  await page.goto("/");
  const alert = page.locator(".rm-alert");
  await expect(alert).toContainText("Selnes moved ahead of Brotato");
  await page.getByRole("button", { name: "Match rank details" }).click();
  const card = page.locator(".rm-card");
  await expect(card).toContainText("Brotato");
  const points = await card.locator(".rm-meter b").innerText();
  await alert.getByRole("button").click();
  count = 5;
  await page.reload();
  await expect(alert).toContainText("Toonga moved ahead of Brotato");
  await alert.getByRole("button").click();
  count = 6;
  await page.reload();
  await page.getByRole("button", { name: "Match rank details" }).click();
  await expect(card).toBeVisible();
  await expect(alert).toHaveCount(0);
  await card.getByRole("button", { name: "Replay rank animation" }).click();
  await card.getByRole("link", { name: /Debrief/ }).click();
  await expect(page.locator(".personal-report .rm-meter b")).toHaveText(points);
  await card.getByRole("link", { name: /Ladder/ }).click();
  await expect(page.locator(".rk-info")).toContainText("December 2026");
});

test("RP counts animate on Home and the recap keeps RP without a Leetify rating", async ({ page, mock }) => {
  await page.clock.setFixedTime(new Date("2099-01-12T12:00Z"));
  const game = {
    ...recentFeed[0],
    id: "12345678-1234-4234-8234-123456789abc",
    finished_at: "2099-01-11T09:00Z",
    stats: recentFeed[0].stats.map((p) => ({ ...p, leetify_rating: null })),
  };
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: [game] }));
  mock.respond("/api/matches?scope=leaderboards", (r) =>
    r.fulfill({
      json: [
        {
          id: game.id,
          key: game.id,
          finishedAt: game.finished_at,
          mode: "matchmaking",
          teamScore: [13, 7],
          stats: game.stats,
        },
      ],
    }),
  );
  await page.goto("/");
  const card = page.locator(".rm-card");
  await card.scrollIntoViewIfNeeded();
  await expect(card).toContainText("+30 RP");
  await expect(card).toHaveAttribute("data-visible", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(card.locator(".rm-count")).toHaveCSS("animation-name", "none");
  await page.getByRole("button", { name: "Match actions" }).click();
  await page.locator(".arc-launch").click();
  const film = page.locator(".arc-film");
  await film.getByRole("button", { name: "Skip" }).click();
  await expect(film.locator(".recap-rp")).toHaveText(["+30 RP", "+30 RP"]);
});

test("promotion rays leave the rank replay button tappable", async ({ page }) => {
  await page.goto("/#review-0ae72045-94ab-465b-a806-aa81638b50ac/debrief?player=" + toonga.steamId);
  const card = page.locator(".personal-report .rm-card[data-promoted=true]");
  await expect(card).toBeVisible();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(card).toHaveAttribute("data-visible", "true");
  const badge = await card.locator(".rm-badge").elementHandle();
  await card.getByRole("button", { name: "Replay rank animation" }).click();
  await expect.poll(() => badge.evaluate((el) => el.isConnected)).toBe(false);
  await card.getByRole("link", { name: /Ladder/ }).click();
  await expect(page.locator(".rk-info")).toContainText("December 2026");
});

test("notification bell and activity share player-specific read state and weekly actions", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-30T14:00:00Z"));
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), brotato.steamId);
  await page.goto("/");
  const bell = page.getByRole("link", { name: "Notifications", exact: true }).first();
  await expect(bell.locator("b")).toBeVisible();
  await bell.click();
  const feed = page.getByRole("region", { name: "Competitive activity" });
  await feed.getByRole("button", { name: "Trophies" }).click();
  await expect(feed.locator("article").first()).toContainText("unlocked");
  await feed.getByRole("button", { name: "Unread only" }).click();
  await feed
    .getByRole("button", { name: /Mark read/ })
    .first()
    .click();
  await feed.getByRole("button", { name: "Mark all read" }).click();
  await expect(bell.locator("b")).toHaveCount(0);
  await page.reload();
  await expect(feed.getByRole("button", { name: "Mark all read" })).toBeDisabled();
  await page.locator(".hub-line select").selectOption(selnes.steamId);
  await expect(bell.locator("b")).toBeVisible();
  const duel = page.getByRole("region", { name: "Weekly rival challenge" });
  await expect(duel).toContainText("Selnes");
  await duel.getByRole("link", { name: /Build duo/ }).click();
  await expect(page).toHaveURL(new RegExp("tab=builder&five=" + selnes.steamId + ","));
});

test("inbox preview cannot clear another player's notifications and a saved player gets the bell on direct loads", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-30T14:00:00Z"));
  await page.goto("/#hub?tab=inbox");
  await expect(page.getByText(/Choose your player above/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark all read" })).toHaveCount(0);
  await page.locator(".hub-line select").selectOption(brotato.steamId);
  await expect(page.locator(".inbox-bell b")).toBeVisible();
  await page.goto("/#matches");
  await page.reload();
  await expect(page.locator(".inbox-bell b")).toBeVisible();
});

test("reading an overtake in a different tab clears the Home alert", async ({ page, context, mock }) => {
  await page.clock.setFixedTime(new Date("2099-01-10T12:00Z"));
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), brotato.steamId);
  mock.respond("/api/matches?limit=18", (r) =>
    r.fulfill({ json: [{ ...recentFeed[0], stats: [recentFeed[0].stats[1]] }] }),
  );
  mock.respond("/api/matches?scope=leaderboards", (r) =>
    r.fulfill({
      json: [0, 1, 2].map((i) => ({
        id: "rank-" + i,
        key: "rank-" + i,
        mode: "matchmaking",
        map: "de_nuke",
        finishedAt: "2099-01-0" + (i + 1) + "T12:00Z",
        teamScore: i === 1 ? [12, 12] : [13, 7],
        stats: [recentFeed[0].stats[i === 0 ? 0 : 1]],
      })),
    }),
  );
  await page.goto("/");
  await expect(page.locator(".rm-alert")).toBeVisible();
  await expect(page.locator(".story-slot")).toContainText("Brotato sat out");
  await expect(page.locator(".rm-card")).toHaveCount(0);
  const next = await context.newPage();
  await next.goto("/#hub?tab=inbox");
  await next.getByRole("button", { name: "Mark all read" }).click();
  await expect(page.locator(".rm-alert")).toHaveCount(0);
  await expect(page.locator(".inbox-bell b")).toHaveCount(0);
  await next.close();
});

test("session report follows a player, navigates history and offers manual copy", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }),
  );
  await page.goto("/#hub?tab=sessions&match=30315306-b0b5-4a6f-91b5-7e4f19306479");
  await expect(page.locator(".ss-rail a")).toHaveCount(3);
  await expect(page.locator(".ss-story")).toContainText("2 straight wins");
  await page.locator(".ss-board button").last().click();
  await expect(page.locator(".ss-board button").last()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Copy for Discord" }).click();
  await expect(page.getByLabel("Discord summary")).toHaveValue(/2W · 1L/);
  await page.getByRole("link", { name: "← Older" }).click();
  await page.getByRole("link", { name: "Newer →" }).click();
  await expect(page.locator(".ss-story")).toContainText("2 straight wins");
});
test("match night and the hall connect lineup, session and history", async ({ page }) => {
  await page.goto("/#hub?tab=night");
  await expect(page.getByRole("region", { name: "Match night briefing" })).toBeVisible();
  await page.getByRole("link", { name: /Scoreboard & awards/ }).click();
  await expect(page.locator(".ss-cover")).toBeVisible();
  await page.getByRole("link", { name: /Next match ↗/ }).click();
  await expect(page.locator(".night-desk")).toBeVisible();
  await page.goto("/#hub?tab=hall");
  await expect(page.locator(".nu-hall article").first()).toBeVisible();
  await page.locator(".nu-hall summary").first().click();
  await expect(page.locator(".nu-hall details[open] a").first()).toBeVisible();
  await page.goto("/#hub?tab=weekly");
  await expect(page.locator(".nu-news")).toBeVisible();
});
test("long highlight queues expand and jump past the first batch", async ({ page }) => {
  await page.goto("/#highlights");
  const list = page.locator(".highlight-queue");
  const jump = list.getByLabel("Jump to clip");
  await expect(jump.locator("option").first()).toBeAttached();
  const total = await jump.locator("option").count();
  expect(total).toBeGreaterThan(120);
  await expect(list.locator(".highlight-queue__clip")).toHaveCount(60);
  await list.getByRole("button", { name: /Show more clips/ }).click();
  await expect(list.locator(".highlight-queue__clip")).toHaveCount(120);
  await jump.selectOption({ index: total - 1 });
  await expect(list.locator(".highlight-queue__clip").last()).toHaveAttribute("aria-pressed", "true");
});
test("match night preserves unlocked edits on results refresh", async ({ page }) => {
  await page.goto("/#hub?tab=night");
  const night = page.locator(".squad-builder");
  await night.getByRole("button", { name: "Edit lineup" }).click();
  const refreshed = page.waitForResponse((r) => r.url().endsWith("/api/matches?scope=leaderboards"));
  await night.getByRole("button", { name: "Refresh results" }).click();
  expect((await refreshed).ok()).toBeTruthy();
  await expect(night.getByText("History reloaded")).toBeVisible();
  await expect(night.getByRole("button", { name: "Lock lineup" })).toBeEnabled();
});

test("match night brings the veto winner back with the same five", async ({ page }) => {
  await page.goto("/#hub?tab=night");
  const five = page.locator(".draft-stage button");
  await expect(five).toHaveCount(5);
  const names = await five.evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")));
  await page.getByRole("link", { name: /Map veto/ }).click();
  const panel = page.locator(".veto");
  await expect(panel.getByText("Simulate a veto · 5/5")).toBeVisible();
  const cards = panel.locator(".veto-grid button:enabled");
  await expect(cards.first()).toBeVisible();
  for (let i = 0; i < 6 && (await cards.count()) > 1; i++) await cards.first().click();
  const winner = await panel.locator("h3").innerText();
  await panel.getByRole("link", { name: /Match Night HQ/ }).click();
  await expect(page.locator(".night-desk")).toContainText("Veto winner");
  await expect(page.locator(".night-desk h2").last()).toHaveText(winner, { ignoreCase: true });
  expect(await five.evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")))).toEqual(names);
});
test("awards ceremony, card download and career comparison", async ({ page }) => {
  await page.goto("/#hub?tab=sessions&match=30315306-b0b5-4a6f-91b5-7e4f19306479");
  await page.getByRole("button", { name: "Play awards" }).click();
  const ceremony = page.locator(".ss-ceremony");
  await expect(ceremony).toContainText("Session MVP");
  await ceremony.getByRole("button", { name: /Next award/ }).click();
  await expect(ceremony).toContainText("Sharpest aim");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download card/ }).click();
  expect((await download).suggestedFilename()).toBe("Nupix.png");
  await page.goto("/#player/" + brotato.steamId);
  await page.getByRole("button", { name: "Player DNA", exact: true }).click();
  const era = page.locator(".nu-era");
  await era.getByRole("button", { name: /Debut/ }).click();
  await expect(era.getByRole("slider")).toHaveValue("0");
  await era.getByRole("button", { name: /Current/ }).click();
  await expect(era.getByRole("slider")).not.toHaveValue("0");
});
test("practice voting separates local profiles, persists, copies and undoes without a post", async ({
  page,
  mock,
}) => {
  mock.respond("/api/team", (route) => route.fulfill({ json: { enabled: false } }));
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }),
  );
  await page.goto("/#hub?tab=room");
  const panel = page.locator(".nu-ballot");
  const player = panel.getByLabel("Voting as");
  await player.selectOption(brotato.steamId);
  const reaction = panel.getByRole("button", { name: /On fire/ });
  await reaction.focus();
  await expect(reaction).toHaveCSS("background-color", "rgb(146, 246, 219)");
  await expect(reaction).toHaveCSS("color", "rgb(8, 30, 36)");
  if (await page.evaluate(() => matchMedia("(hover:hover)").matches)) {
    await reaction.blur();
    await reaction.hover();
    await expect(reaction).toHaveCSS("background-color", "rgb(146, 246, 219)");
    await expect(reaction).toHaveCSS("color", "rgb(8, 30, 36)");
  }
  await reaction.click();
  await page.reload();
  await player.selectOption(brotato.steamId);
  await expect(panel.getByRole("button", { name: /On fire/ })).toHaveAttribute("aria-pressed", "true");
  await player.selectOption(toonga.steamId);
  await panel.getByRole("button", { name: /On fire/ }).click();
  await panel.getByRole("button", { name: "Copy practice tally" }).click();
  await expect(panel.getByLabel("Practice tally")).toHaveValue(/On fire × 2/);
  await panel.getByRole("button", { name: "Undo reaction" }).click();
  await expect(panel.getByRole("button", { name: /On fire/ })).toHaveText(/1$/);
  expect(mock.requests.filter((r) => r.method === "POST")).toEqual([]);
});

test("Home keeps rank and debrief tied to the saved player", async ({ page }) => {
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), selnes.steamId);
  await page.goto("/");
  const debrief = page.locator(".arc-strip a[href*='/debrief']");
  const href = "#review-" + replayId + "/debrief?player=" + selnes.steamId;
  await expect(debrief).toHaveAttribute("href", href);
  await page.locator(".od-story-open").click();
  await page.getByLabel("Story player").selectOption(brotato.steamId);
  await expect(debrief).toHaveAttribute("href", href);
  await page.locator(".result-picks button").nth(1).click();
  await expect(page.locator(".story-slot")).toContainText("Selnes sat out");
  await expect(page.locator(".rm-card")).toHaveCount(0);
  await expect(debrief).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Your profile" })).toHaveAttribute(
    "href",
    "#player/" + selnes.steamId,
  );
});

test("Team sections remain reachable through the grouped picker and browser history", async ({ page }) => {
  await page.goto("/#hub");
  const picker = page.locator(".hub-picker select");
  await expect(picker).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Squad actions" }).getByRole("link")).toHaveCount(4);
  await picker.selectOption("hall");
  await expect(page.locator(".nu-hall")).toBeVisible();
  await picker.selectOption("weekly");
  await expect(page.locator(".nu-news")).toBeVisible();
  await page.goBack();
  await expect(picker).toHaveValue("hall");
});

test("Home separates current division from the featured match and explains a Solar reset", async ({
  page,
  mock,
}) => {
  await page.clock.setFixedTime(new Date("2099-01-30T12:00Z"));
  await page.addInitScript((id) => localStorage.setItem("nupix:me", id), selnes.steamId);
  mock.respond("/api/matches?scope=leaderboards", (r) =>
    r.fulfill({
      json: Array.from({ length: 20 }, (_, i) => ({
        id: "solar-" + i,
        key: "solar-" + i,
        mode: "matchmaking",
        map: "de_nuke",
        finishedAt: new Date(Date.UTC(2099, 0, i + 1, 12)).toISOString(),
        teamScore: [13, 6],
        stats: [recentFeed[0].stats[1]],
      })),
    }),
  );
  await page.goto("/");
  const season = page.locator(".rm-season");
  await expect(season).toContainText("Selnes · #1 Solar");
  await expect(season).toContainText("0 RP");
  await page.locator(".od-story-open").click();
  await page.getByLabel("Story player").selectOption(brotato.steamId);
  await expect(season).toContainText("Selnes · #1 Solar");
  await page.locator(".result-picks button").nth(1).click();
  await expect(page.locator(".story-slot")).toContainText("Selnes sat out");
  await expect(season).toContainText("Selnes · #1 Solar");
  await season.click();
  await expect(page.locator(".rk-info")).toContainText("Promoted from Sapphire");
  await expect(page.locator(".rk-info")).toContainText("0 RP in Solar");
  await page.clock.setFixedTime(new Date("2099-01-31T23:01Z"));
  await page.goto("/#home");
  await expect(season).toContainText("February 2099");
  await expect(season).toContainText("Unranked");
});

test("matchday cues respect reduced motion across primary pages", async ({ page }) => {
  for (const [path, selector, animation] of [
    ["home", ".form-run button", "od-pop"],
    ["matches", ".mx-card .orb", "mx-turnIt"],
    ["highlights", ".premiere-play", "play-echo"],
    ["teams", ".roster-place b", "form-pop"],
    ["leaderboards", ".podium [data-rank='1'] svg", "medal-salute"],
  ]) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/#" + path);
    if (path === "teams")
      await page
        .getByRole("group", { name: "Order squad by" })
        .getByRole("button", { name: "Premier", exact: true })
        .click();
    const element = page.locator(selector).first();
    const name = () =>
      element.evaluate(
        (el) => getComputedStyle(el, el.matches(".premiere-play") ? "::after" : null).animationName,
      );
    await expect.poll(name).toContain(animation);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(name).not.toContain(animation);
  }
});

test("Matches keeps the selected older card after a chart jump and review", async ({ page, mock }) => {
  const games = Array.from({ length: 10 }, (_, i) => ({
    ...recentFeed[0],
    id: i === 7 ? replayId : "12345678-1111-2222-3333-" + String(i).padStart(12, "0"),
  }));
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: games }));
  await page.goto("/#matches");
  await expect(page.locator(".mx-card")).toHaveCount(5);
  await page.locator(".bars button").nth(2).click();
  const card = page.locator('[data-match-id="' + replayId + '"]');
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  await card.locator(".fixture-map").click();
  await expect(page.getByRole("heading", { name: "Nupix scoreboard" })).toBeVisible();
  await expect(page.locator(".nupix-footer")).toBeVisible();
  await page.goBack();
  await expect(card).toBeInViewport();
  await expect(card.locator(".fixture-map")).toBeFocused();
});
test("Matches lets players change posters while paused and keeps split teams unranked", async ({ page, mock }) => {
  const split = structuredClone(recentFeed[0]);
  split.stats[1].initial_team_number = 3;
  mock.respond("/api/matches?limit=18", (r) => r.fulfill({ json: [split] }));
  await page.goto("/#matches");
  const card = page.locator(".mx-card");
  await expect(card.locator(".ins,.totals,.match-scoreboard__star")).toHaveCount(0);
  await expect(card.locator(".badge")).not.toContainText(/top rating/i);
  await page.locator(".mx-fx").click();
  await page.getByRole("button", { name: /Feature Selnes/i }).click();
  await expect(card.locator(".badge h3")).toHaveText("Selnes");
  await expect(card.locator(".billboard img")).toHaveCSS("animation-name", "none");
  await card.locator(".rerun").click();
  await expect(card.locator(".badge")).toHaveCSS("opacity", "1");
  await expect(
    card
      .locator(".scoreboard-scroll")
      .first()
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).resolves.toBeLessThanOrEqual(1);
});
