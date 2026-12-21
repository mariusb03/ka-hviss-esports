import { test, expect } from "./helpers/browser.ts";
import { toonga } from "./fixtures/data.ts";

test("Home keeps updates unread until acknowledged and shows personal form", async ({ page }) => {
  await page.addInitScript((id) => {
    localStorage.setItem("nupix:me", id);
    localStorage.setItem("nupix:visit", "2020-01-01T00:00:00Z");
  }, toonga.steamId);
  await page.goto("/");
  const summary = page.locator(".digest summary");
  await expect(summary).toContainText(/[1-9]\d* new games/);
  const initial = (await summary.textContent()) ?? "";
  await page.reload();
  await expect(summary).toHaveText(initial);
  await summary.click();
  await expect(page.locator(".digest-player")).toContainText("Toonga");
  await expect(page.locator(".digest-player")).toHaveAttribute("href", /^#review-.+\/stats$/);
  await page.getByRole("button", { name: "Show more updates" }).click();
  await expect(page.locator(".digest a[href^='#highlights/']")).toHaveCount(15);
  await page.getByRole("button", { name: "Mark all updates as read" }).click();
  await expect(summary).toContainText("Read");
  await page.reload();
  await expect(summary).toContainText("0 new games · 0 new clips");
});
