import { expect, test } from "./helpers/browser.ts";
import { replayId, brotato } from "./fixtures/data.ts";

test("main views keep content within the viewport and portraits intact", async ({ page }, info) => {
  info.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [route, selector] of [
    ["home", ".match-cover"],
    ["matches", ".fixture"],
    ["highlights", ".premiere-play"],
    ["teams", ".roster-row"],
    ["leaderboards", ".podium"],
    ["hub", ".squad-home"],
    ["review-" + replayId, ".match-review"],
    ["player/" + brotato.steamId, ".profile-jump"],
  ]) {
    await page.goto("/#" + route);
    await page.locator(selector).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );
      const report = await page.evaluate(async () => {
        const images = [
          ...document.querySelectorAll<HTMLImageElement>('main img[src^="/stage/"],main img[src^="/players/"]'),
        ].filter((img) => img.clientWidth);
        await Promise.all(
          images.map((img) => {
            img.loading = "eager";
            return img.decode().catch(() => undefined);
          }),
        );
        const broken = images.filter((img) => !img.naturalWidth).map((img) => img.src);
        return { overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth), broken };
      });
      expect(report, route + " at " + width).toEqual({ overflow: 0, broken: [] });
    }
  }
});

test("swipes change results and players but vertical movement does not", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  async function swipe(selector: string, x: number, y: number) {
    const target = page.locator(selector);
    await target.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 250, clientY: 150 }] });
    await target.dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: x, clientY: y }] });
  }
  await swipe(".match-cover", 170, 300);
  await expect(page.locator(".cover-score h2")).toHaveText("Nuke");
  await swipe(".match-cover", 100, 160);
  await expect(page.locator(".cover-score h2")).toHaveText("Mirage");
  await page.goto("/#player/" + brotato.steamId);
  await swipe(".focus-art", 100, 160);
  await expect(page.locator(".focus-art h1")).toHaveText("Selnes");
  await page.getByRole("link", { name: "Previous player, Brotato" }).click();
  await expect(page.locator(".focus-art h1")).toHaveText("Brotato");
});
test("fullscreen refusal keeps playback and Cinema available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "fullscreenEnabled", { value: false });
    Object.defineProperty(HTMLVideoElement.prototype, "webkitEnterFullscreen", { value: undefined });
  });
  await page.goto("/#highlights");
  await page.locator(".watch-menu summary").click();
  await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
  await expect(page.getByText("Fullscreen unavailable. Try Cinema mode.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cinema mode" })).toBeEnabled();
});
test("rank history selects months and explains skill placements", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-02T12:00Z"));
  await page.goto("/#hub?tab=ranked&contender=" + brotato.steamId + "&month=2026-12");
  await page.locator(".rk-history summary").click();
  await expect(page.locator(".rk-skill").first()).toContainText("Skill MVP");
  await page.locator(".rk-bars button").first().click();
  await expect(page.locator(".rk-bars button").first()).toHaveAttribute("aria-pressed", "true");
});
test("Home links personal map evidence to an earlier match", async ({ page }) => {
  await page.goto("/");
  await page.locator(".od-story-open").click();
  await page.getByLabel("Story player").selectOption(brotato.steamId);
  const run = page.locator(".story-slot .map-run");
  await expect(run).toContainText("Brotato");
  await expect(run.locator("b").last()).toHaveText("W");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect
    .poll(() => run.evaluate((el) => el.clientWidth / el.parentElement!.clientWidth))
    .toBeGreaterThan(0.95);
  await expect(run.locator("a")).toHaveAttribute("href", new RegExp("/stats\\?player=" + brotato.steamId));
  await expect(run.locator("a")).not.toHaveAttribute("href", new RegExp(replayId));
});
test("Home keeps every Premier card readable and pauses all looping arena effects", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const deck = page.locator("#home .squad-stage");
  await expect(deck.locator("a")).toHaveCount(8);
  await expect(deck.locator('a[href^="#player/"]')).toHaveCount(8);
  await expect(deck.locator(".premier-tag[data-tier]").first()).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        deck
          .locator(".premier-tag")
          .evaluateAll((tags) => tags.every((el) => el.scrollWidth <= el.clientWidth + 1)),
      )
      .toBe(true);
    await expect
      .poll(() =>
        deck
          .locator("a")
          .evaluateAll(
            (cards) =>
              cards.filter(
                (el) =>
                  el instanceof HTMLElement &&
                  cards[0] instanceof HTMLElement &&
                  el.offsetTop === cards[0].offsetTop,
              ).length,
          ),
      )
      .toBe(width < 621 ? 2 : width < 1001 ? 4 : 8);
  }
  // Keep the approved desktop stage aligned even when the site shell changes.
  await page.setViewportSize({ width: 1640, height: 988 });
  const header = page.locator(".site-header");
  await expect(header).toHaveCSS("width", "1640px");
  await expect(header).toHaveCSS("background-image", "none");
  await expect(header).toHaveCSS("background-color", "rgb(6, 18, 26)");
  await expect(page.locator("#home .od-arena")).toHaveCSS("width", "1280px");
  await expect(page.locator("#home .od-hero")).toHaveCSS("height", "526px");
  await expect(page.locator("#home .od-deck")).toHaveCSS("width", "1280px");
  await expect(page.locator("#home .od-ticker")).toHaveCSS("height", "53px");
  const running = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            (a) =>
              a.effect instanceof KeyframeEffect &&
              a.effect.target?.closest("#home") &&
              a.playState === "running" &&
              a.effect.getTiming().iterations === Infinity,
          ).length,
    );
  await expect.poll(running).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pause FX" }).click();
  await expect.poll(running).toBe(0);
  await page.locator(".result-picks button").nth(1).click();
  await expect(page.locator(".od-tag").first()).toHaveCSS("opacity", "1");
  await expect(page.locator(".od-man").first()).toHaveCSS("opacity", "1");
  await expect.poll(running).toBe(0);
  await page.getByRole("button", { name: "Replay intro" }).click();
  await expect.poll(running).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(running).toBe(0);
  await expect(page.getByRole("button", { name: "Pause FX" })).toHaveCount(0);
});
