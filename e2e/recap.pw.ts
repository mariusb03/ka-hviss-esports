import { expect, test } from "./helpers/browser.ts";
import { toonga } from "./fixtures/data.ts";

test("Wrapped keeps clip order local to the selected period", async ({ page }) => {
  await page.goto("/#hub?tab=wrapped&film=" + toonga.steamId);
  const period = page.locator(".recap-period");
  await period.selectOption("2026-12");
  const builder = page.locator(".movie-builder");
  await builder.locator("summary").last().click();
  await builder.getByRole("button", { name: /Use top plays/ }).click();
  const rows = builder.locator(".movie-list>div");
  const second = await rows.nth(1).locator("span").innerText();
  await builder.getByRole("button", { name: "Move clip 2 earlier" }).click();
  expect(await rows.first().locator("span").innerText()).toBe(second.replace(/^2\./, "1."));
  await builder.locator("summary").first().click();
  await builder.getByRole("button", { name: "Clear slides" }).click();
  const exportButton = builder.getByRole("button", { name: /Recap video/ });
  await expect(exportButton).toBeEnabled();
  await builder.getByRole("button", { name: "Clear clips" }).click();
  await expect(exportButton).toBeDisabled();
  await period.selectOption("Premier S5");
  await expect(exportButton).toBeEnabled();
  await expect(builder.locator("summary").last()).toContainText("Add highlights · 0/");
});
