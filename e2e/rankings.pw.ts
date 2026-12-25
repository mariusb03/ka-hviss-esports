import { expect, test } from "./helpers/browser.ts";
test("ranking favorites and groups survive reloads while date and minimum filters stay scoped", async ({
  page,
}) => {
  await page.goto("/#leaderboards");
  const board = page.locator(".leaderboards-page");
  await board.getByRole("button", { name: "Favorite Damage per round", exact: true }).click();
  await board.getByRole("button", { name: /Favorites \(1\)/ }).click();
  await expect(board.locator(".leaderboard-card")).toHaveCount(1);
  await page.reload();
  await expect(board.locator(".leaderboard-card")).toHaveCount(1);
  await expect(board.getByRole("button", { name: "Favorite Damage per round" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(board.locator(".podium").first()).toBeInViewport();
  await board.getByLabel("Premier season").selectOption("5");
  const filters = board.locator(".custom-period>summary");
  await filters.click();
  await board.getByLabel("Minimum recorded matches").selectOption("3");
  await board.getByRole("button", { name: "Compact top 3" }).click();
  await filters.click();
  await board.getByRole("button", { name: "Per match", exact: true }).click();
  const group = board.getByRole("combobox", { name: "Stat group" });
  await group.selectOption("reverse");
  await expect(board.getByRole("heading", { name: "Team kills", exact: true })).toBeVisible();
  await expect(board.getByLabel("Premier season")).toHaveValue("5");
  await expect(filters).toContainText("3+ games");
  await group.selectOption("awards");
  await expect(board.getByText(/minimum of 3 games per stat/)).toBeVisible();
  await group.selectOption("teamplay");
  await expect(board.getByRole("heading", { name: "Team kills", exact: true })).toHaveCount(0);
  await group.selectOption("favorites");
  await board.getByRole("button", { name: "Favorite Damage per round" }).click();
  await expect(board.getByRole("button", { name: "Browse all stats" })).toBeVisible();
  await board.getByRole("button", { name: "Clear filters" }).click();
  await expect(board.getByLabel("Premier season")).toHaveValue("");
  await expect(board.getByLabel("Minimum recorded matches")).toHaveValue("1");
});
