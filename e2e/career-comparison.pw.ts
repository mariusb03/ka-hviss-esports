import { test, expect } from "./helpers/browser.ts";
import { brotato, selnes } from "./fixtures/data.ts";
test("comparison filters keep match averages separate from replay rounds", async ({ page }) => {
  await page.goto("/#compare/" + brotato.steamId + "/" + selnes.steamId);
  const panel = page.locator(".rivalry");
  await panel.locator("summary").click();
  await panel.getByLabel("Matches per player").selectOption("5");
  await panel.getByLabel("Lineup").selectOption("together");
  await expect(panel.locator("summary")).toContainText("5 / 5 matches");
  const table = panel.getByRole("table");
  const before = await table.innerText();
  await panel.getByLabel("Replay rounds only").selectOption("ct");
  await expect(table).toHaveText(before, { useInnerText: true });
  await panel.getByRole("combobox", { name: "Map", exact: true }).selectOption("de_nuke");
  for (const width of [1280, 768, 430, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(panel.locator("summary")).toContainText("Career comparison");
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  const file = page.waitForEvent("download");
  await panel.getByRole("button", { name: /Download card/ }).click();
  expect((await file).suggestedFilename()).toBe("Nupix.png");
});
