import { test, expect } from "./helpers/browser.ts";
import { ratings, selnes, brotato } from "./fixtures/data.ts";
test("Premier lines can be explored by keyboard and reset when changing pairs", async ({ page }) => {
  await page.goto("/#ratings");
  const chart = page.locator(".rating-history");
  const player = chart.getByRole("combobox", { name: "Player", exact: true });
  await expect(player).toHaveCount(1);
  const trace = chart.getByRole("button", { name: "Trace Brotato" });
  await trace.press("Enter");
  const slider = chart.getByRole("slider");
  const point = ratings[0].history[0];
  await slider.press("Home");
  await expect(chart.getByRole("link", { name: /on Leetify/ })).toHaveAttribute(
    "href",
    "https://leetify.com/app/match-details/" + point.id + "/overview",
  );
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(slider).toHaveValue("1");
  await expect(chart.locator("svg[role='img']")).toBeVisible();
  await player.selectOption(brotato.steamId);
  await expect(slider).toHaveCount(0);
  await chart.getByLabel("Compare with").selectOption(selnes.steamId);
  await chart.getByRole("button", { name: "Trace Selnes" }).click();
  await chart.getByLabel("Compare with").selectOption({ label: "Gutta" });
  await expect(chart.getByText("No rating points for Gutta in this period.")).toBeVisible();
  await chart.getByLabel("Compare with").selectOption("");
  await expect(slider).toHaveCount(0);
});
