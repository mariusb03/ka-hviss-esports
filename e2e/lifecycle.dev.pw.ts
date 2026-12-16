import { expect, test } from "./helpers/browser.ts";
import { brotato, selnes, testDate } from "./fixtures/data.ts";

test("comparison siblings have distinct React keys in development", async ({ page }) => {
  await page.goto("/#compare/" + brotato.steamId + "/" + selnes.steamId);
  await expect(page.getByRole("heading", { name: "Head to head" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Premier rating over time" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Player 2" })).toHaveValue(selnes.steamId);
});

test("an unrelated parent render cannot extend the highlight countdown @timing", async ({ page, mock }) => {
  mock.respond("/fixture-highlight.webm", (route) => route.fulfill({ status: 204 }));
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30_000));
  await page.goto("/e2e/harness/?mode=video");
  await page.locator("video").dispatchEvent("ended");
  await expect(page.getByRole("button", { name: /Next in 3/ })).toBeVisible();
  await page.clock.runFor(750);
  await page.getByRole("button", { name: "Rerender parent" }).dispatchEvent("click");
  await expect(page.getByLabel("Parent renders")).toHaveText("1");
  await page.clock.runFor(300);
  await expect(page.getByRole("button", { name: /Next in 2/ })).toBeVisible({ timeout: 1000 });
  await page.clock.runFor(1000);
  await expect(page.getByRole("button", { name: /Next in 1/ })).toBeVisible();
  await page.clock.runFor(1000);
  await expect(page.getByLabel("Advances")).toHaveText("1");
  await page.clock.runFor(4000);
  await expect(page.getByLabel("Advances")).toHaveText("1");
});

test("Strict Mode resources abort obsolete work and keep retry and disabled states isolated @timing", async ({
  page,
}) => {
  await page.goto("/e2e/harness/?mode=resource");
  await expect(page.getByText("Waiting for first")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.resourceCalls.first.map(({ signal }) => signal.aborted)))
    .toEqual([true, false]);
  await page.getByRole("button", { name: "Second resource" }).click();
  await expect(page.getByText("Waiting for second")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.resourceCalls.first.map(({ signal }) => signal.aborted)))
    .toEqual([true, true]);
  await page.evaluate(() => window.resourceCalls.first[1].value.resolve("Obsolete first response"));
  await expect(page.getByText("Waiting for second")).toBeVisible();
  await page.evaluate(() => window.resourceCalls.second[0].value.reject(new Error("Fixture read failed")));
  await expect(page.getByText("Fixture read failed")).toBeVisible();
  await page.getByRole("button", { name: "Retry resource" }).click();
  await expect(page.getByText("Waiting for second")).toBeVisible();
  await page.evaluate(() => window.resourceCalls.second[1].value.resolve("Fresh second response"));
  await expect(page.getByText("Fresh second response")).toBeVisible();
  await page.getByRole("button", { name: "Disable resource" }).click();
  await expect(page.getByText("Idle")).toBeVisible();
  expect(await page.evaluate(() => window.resourceCalls.second.length)).toBe(2);

  await page.getByRole("button", { name: "First resource" }).click();
  await expect(page.getByText("Waiting for first")).toBeVisible();
  await page.getByRole("button", { name: "Unmount fixture" }).click();
  await expect
    .poll(() => page.evaluate(() => window.resourceCalls.first.map(({ signal }) => signal.aborted)))
    .toEqual([true, true, true]);
  await page.evaluate(() => window.resourceCalls.first.at(-1)?.value.resolve("Resolved after unmount"));
  await expect(page.getByText("Resolved after unmount")).toHaveCount(0);
});

test("video countdown cancellation, clip change and unmount clear pending advancement @timing", async ({
  page,
  mock,
}) => {
  for (const path of ["/fixture-highlight.webm", "/fixture-alternative.webm"]) {
    mock.respond(path, (route) => route.fulfill({ status: 204 }));
  }
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30_000));
  await page.goto("/e2e/harness/?mode=video");
  const video = page.locator("video");
  const countdown = page.getByRole("button", { name: /Next in \d · Cancel/ });
  await video.dispatchEvent("ended");
  await countdown.dispatchEvent("click");
  await expect(countdown).toHaveCount(0);
  await page.clock.runFor(3500);
  await expect(page.getByLabel("Advances")).toHaveText("0");
  await video.dispatchEvent("ended");
  await expect(countdown).toBeVisible();
  await page.getByRole("button", { name: "Toggle fixture autoplay" }).dispatchEvent("click");
  await expect(countdown).toHaveCount(0);
  await page.clock.runFor(10);
  await page.getByRole("button", { name: "Toggle fixture autoplay" }).dispatchEvent("click");
  await video.dispatchEvent("ended");
  await expect(countdown).toBeVisible();
  await page.getByRole("button", { name: "Change fixture clip" }).dispatchEvent("click");
  await expect(countdown).toHaveCount(0);
  await page.clock.runFor(3500);
  await expect(page.getByLabel("Advances")).toHaveText("0");
  await video.dispatchEvent("ended");
  const detached = await video.elementHandle();
  await page.getByRole("button", { name: "Unmount fixture" }).dispatchEvent("click");
  await expect(video).toHaveCount(0);
  await detached.evaluate((element) => element.dispatchEvent(new Event("play")));
  await page.clock.runFor(3500);
  await expect(page.getByLabel("Advances")).toHaveText("0");
  expect(await page.evaluate(() => localStorage.getItem("nupix:watched"))).toBeNull();
});

test("round unmount cancels animation frames, count-in and pending round chaining @timing", async ({ page }) => {
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30_000));
  await page.goto("/e2e/harness/?mode=round");
  await page.evaluate(() => {
    const schedule = window.requestAnimationFrame;
    const cancel = window.cancelAnimationFrame;
    const pending = new Set<number>();
    const record = () => (document.documentElement.dataset.fixtureFrames = String(pending.size));
    window.requestAnimationFrame = (callback) => {
      const id = schedule((time) => {
        pending.delete(id);
        record();
        callback(time);
      });
      pending.add(id);
      record();
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      pending.delete(id);
      record();
      cancel(id);
    };
    record();
  });
  const click = (name: string) => page.getByRole("button", { name }).dispatchEvent("click");
  const frames = page.locator("html");
  await click("Play or pause round");
  await expect(frames).toHaveAttribute("data-fixture-frames", "1");
  await page.clock.runFor(400);
  await expect(page.getByLabel("Replay milliseconds")).not.toHaveText("0");
  await click("Unmount fixture");
  await expect(frames).toHaveAttribute("data-fixture-frames", "0");
  await click("Mount fixture");
  await click("Count in round");
  await expect(page.getByLabel("Replay countdown")).toHaveText("3");
  await click("Unmount fixture");
  await page.clock.runFor(2500);
  await expect(frames).toHaveAttribute("data-fixture-frames", "0");
  await click("Mount fixture");
  await click("Play or pause round");
  await expect(frames).toHaveAttribute("data-fixture-frames", "1");
  await page.clock.runFor(1300);
  await expect(page.getByLabel("Replay milliseconds")).toHaveText("1200");
  await click("Unmount fixture");
  await page.clock.runFor(1200);
  await expect(page.getByLabel("Advances")).toHaveText("0");
});
