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
