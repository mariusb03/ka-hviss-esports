import { expect, test } from "./helpers/browser.ts";

test("a failed lazy route offers reload and recovers when its chunk returns", async ({ page, mock }) => {
  const rosterChunk = /\/assets\/Team-[^/]+\.js$/;
  mock.expectedNetworkFailures.push(rosterChunk);
  await page.route(rosterChunk, (route) => route.abort("failed"));
  mock.expectedConsole.push(/Failed to fetch dynamically imported module: .*\/assets\/Team-.*\.js/);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Roster" }).click();
  await expect(page.getByRole("alert")).toContainText("This page couldn’t load");
  await page.unroute(rosterChunk);
  await page.getByRole("button", { name: "Reload page" }).click();
  await expect(page.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
  await expect(page).toHaveURL(/#teams$/);
});

test("a same-origin frame mounts the app without the previous observer error", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.title = "Embedded application fixture";
    frame.width = "390";
    frame.height = "800";
    frame.src = "/#matches";
    document.body.append(frame);
  });
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("heading", { name: "Recent matches" })).toBeVisible();
  await frame.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Roster" }).click();
  await expect(frame.getByRole("heading", { name: "Nupix roster" })).toBeVisible();
});

test.describe("service worker context", () => {
  test.use({ serviceWorkers: "allow" });

  test("offline navigation shows the existing fallback and retry works after reconnection", async ({
    page,
    context,
    mock,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const portraits = ["/stage/nuke-hero.jpg", "/stage/mirage.webp"].map((image) =>
      page.waitForResponse((response) => response.url().endsWith(image) && response.ok()),
    );
    await page.reload();
    await Promise.all(portraits);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    mock.expectedNetworkFailures.push(/\/\?offline=1$/);
    await context.setOffline(true);
    try {
      await page.goto("/?offline=1");
      await expect(page.getByText("Offline. Reconnect to load your matches.")).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Welcome to Nupix." })).toBeVisible();
  });
});
