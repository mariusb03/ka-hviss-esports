import { expect, test } from "./helpers/browser.ts";
import { replayRoute } from "./fixtures/data.ts";

test("theme, reduced motion and keyboard search work across the shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
  const theme = page.getByRole("combobox", { name: "Theme" });
  await theme.selectOption("Winter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "Winter");
  await page.getByRole("button", { name: "Reduce motion off" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-reduce", "true");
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
  await expect(layout).toHaveCSS("padding", mobile ? "2px" : "6px");
  const replayTab = main.getByRole("link", { name: "2D replay", exact: true });
  await nav.getByRole("link", { name: "Matches" }).click();
  await main.getByRole("link", { name: "Review match", exact: true }).click();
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
