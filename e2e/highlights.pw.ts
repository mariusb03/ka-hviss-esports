import { expect, test } from "./helpers/browser.ts";
import { clipRoute, replayId, testDate } from "./fixtures/data.ts";
import { encodeLibraryItem } from "../src/data/team-library.ts";

const videoPath = "/highlight-videos/" + replayId + "/v2/round-13.mp4";
const scopedClip = clipRoute + "?match=" + replayId;

test("a real local clip plays and its mini-player and favorite survive navigation", async ({ page }) => {
  await page.goto(scopedClip);
  const player = page.getByRole("article", { name: "Toonga · 3 kills" });
  const video = player.locator("video");
  await expect(video).toHaveAttribute("src", videoPath);
  await video.evaluate(async (element: HTMLVideoElement) => {
    element.muted = true;
    await element.play();
  });
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.1);
  await player.getByRole("button", { name: "Favorite · this device" }).click();
  await expect(player.getByRole("button", { name: "Favorited · this device" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await player.getByRole("button", { name: "Pop out" }).click();
  await page.getByRole("link", { name: "Collections", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Highlight collections" })).toBeVisible();
  const close = page.getByRole("button", { name: /Close player/ });
  await expect(close).toBeVisible();
  await close.click();
  await expect(close).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Favorited · this device" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Watch moment in 2D" })).toHaveAttribute(
    "href",
    "#review-" + replayId + "/rounds/13?at=11141",
  );
});

test("legacy shared media and reverse-highlight filtering keep their clip identity", async ({ page }) => {
  const legacyId = "bcfd001b-c45a-418c-b3d1-e1660a8b76dd";
  await page.goto("/#highlights/" + legacyId + "/9-40656");
  await expect(page.getByRole("heading", { name: /^Brotato ·/ }).first()).toBeVisible();
  await expect(page.locator("video").first()).toHaveAttribute(
    "src",
    "/highlight-videos/" + legacyId + "/v2/round-9.mp4",
  );
  const reverseId = "0f1169e7-0f55-4c90-974c-c2e071fdf963";
  await page.goto("/#highlights/" + reverseId + "/15-29234?view=reverse&match=" + reverseId);
  await expect(page.getByRole("button", { name: "Reverse highlights", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("heading", { name: /^evgiS · Big whiff/ })).toBeVisible();
  const filters = page.getByRole("group", { name: "Clip filters" });
  const toggle = page.getByRole("button", { name: /Filter clips|Edit active filters/ });
  if (!(await filters.isVisible())) await toggle.click();
  await filters.getByRole("combobox", { name: "Player" }).selectOption("Brotato");
  await expect(page.getByRole("heading", { name: /^Brotato ·/ }).first()).toBeVisible();
  await expect(page.getByText("Reverse highlight", { exact: true })).toBeVisible();
});

test("video error recovery and autoplay advance the selected clip once @timing", async ({ page }) => {
  const autoplayMatch = "a2a53451-d514-46ab-a5f2-074f7a96f714";
  await page.goto("/#highlights/" + autoplayMatch + "/15-18516?match=" + autoplayMatch);
  const video = page.locator("video").first();
  await expect(video).toHaveAttribute("src", "/highlight-videos/" + autoplayMatch + "/v2/round-15.mp4");
  const previous = await video.elementHandle();
  await video.dispatchEvent("error");
  const retry = page.getByRole("button", { name: "Retry video" });
  await expect(retry).toBeVisible();
  await retry.dispatchEvent("click");
  expect(await previous.evaluate((element) => element.isConnected)).toBe(false);
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThan(0);
  await expect(retry).toHaveCount(0);
  await page.clock.install({ time: new Date(testDate) });
  await page.clock.pauseAt(new Date(Date.parse(testDate) + 30_000));
  const autoplay = page.getByRole("checkbox", { name: "Autoplay" });
  await autoplay.check();
  await video.dispatchEvent("ended");
  for (const remaining of [3, 2, 1]) {
    await expect(page.getByRole("button", { name: "Next in " + remaining + " · Cancel" })).toBeVisible();
    await page.clock.runFor(1000);
  }
  const nextPath = "/highlight-videos/" + autoplayMatch + "/v2/round-12.mp4";
  await expect(video).toHaveAttribute("src", nextPath);
  await page.clock.runFor(3500);
  await expect(video).toHaveAttribute("src", nextPath);
});

test("a shared collection plays clips in its stored order", async ({ page }) => {
  const collection = encodeLibraryItem({
    kind: "collection",
    id: "55555555-5555-4555-8555-555555555555",
    title: "Fixed clip order",
    clips: [
      { matchId: replayId, key: "14-15359" },
      { matchId: replayId, key: "13-11141" },
    ],
  });
  await page.goto("/#collections?share=" + collection);
  await expect(page.getByRole("heading", { name: "Fixed clip order" })).toBeVisible();
  const video = page.locator("video").first();
  await expect(video).toHaveAttribute("src", "/highlight-videos/" + replayId + "/v2/round-14.mp4");
  await page.getByRole("button", { name: /Next clip/ }).click();
  await expect(video).toHaveAttribute("src", videoPath);
  await expect(page.getByRole("button", { name: /Next clip/ })).toBeDisabled();
  await page.getByRole("button", { name: /Previous clip/ }).click();
  await expect(video).toHaveAttribute("src", "/highlight-videos/" + replayId + "/v2/round-14.mp4");
});

test("archived doubles stay reachable by direct link without appearing in match browsing", async ({ page }) => {
  await page.goto(scopedClip);
  await expect(page.locator("video").first()).toHaveAttribute("src", videoPath);
  await expect(page.getByRole("button", { name: /Next clip/ })).toBeDisabled();
  await page.goto("/#highlights/" + replayId + "/14-15359");
  await expect(page.locator("video").first()).toHaveAttribute(
    "src",
    "/highlight-videos/" + replayId + "/v2/round-14.mp4",
  );
});

test("favorites keep saved historical and archived clips playable", async ({ page }) => {
  const legacyId = "bcfd001b-c45a-418c-b3d1-e1660a8b76dd";
  const historical = legacyId + "/9-40656";
  await page.addInitScript(
    (clips) => localStorage.setItem("nupix:favorite-clips", JSON.stringify(clips)),
    [historical, replayId + "/14-15359", replayId + "/13-11141"],
  );
  await page.goto("/#favorites");
  await expect(page.getByText("3 saved · This browser")).toBeVisible();
  await page.locator('a[href="#highlights/' + historical + '"]').click();
  await expect(page.getByRole("button", { name: "Favorited · this device" })).toBeVisible();
  await expect(page.locator("video").first()).toHaveAttribute(
    "src",
    "/highlight-videos/" + legacyId + "/v2/round-9.mp4",
  );
});
test("playback speed carries between clips and unwatched is a stable queue", async ({ page }) => {
  await page.goto("/#highlights");
  const speed = page.getByLabel("Playback speed");
  await speed.selectOption("1.5");
  const video = page.locator(".clip-stage video");
  const first = await video.getAttribute("src");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  await video.dispatchEvent("ended");
  await expect(page.locator(".highlight-queue__clip[aria-pressed=true]")).toContainText("Watched");
  await page.getByRole("button", { name: /Filter clips/ }).click();
  await page.getByRole("button", { name: "Unwatched" }).click();
  await expect(video).not.toHaveAttribute("src", first!);
  await expect(speed).toHaveValue("1.5");
  const second = await video.getAttribute("src");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(1.5);
  await video.dispatchEvent("ended");
  await expect(video).toHaveAttribute("src", second!);
});
test("resume respects the linked clip and history clears older playback positions", async ({ page }) => {
  await page.addInitScript((src) => {
    localStorage.setItem("watch:" + src, "2");
    localStorage.setItem("watch:/highlight-videos/old/clip.mp4", "4");
    localStorage.setItem("nupix:watched", JSON.stringify([src]));
  }, videoPath);
  await page.goto(clipRoute + "?resume=1");
  await expect(page.locator(".highlight-queue__clip[aria-pressed=true] .clip-progress")).toHaveText("0:18");
  const video = page.locator(".clip-stage video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(2);
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
  });
  await page.getByText("Continue watching · this browser").click();
  await page.getByRole("button", { name: "Clear history" }).click();
  await video.dispatchEvent("timeupdate");
  await video.evaluate((v: HTMLVideoElement) => v.pause());
  await video.dispatchEvent("ended");
  expect(
    await page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith("nupix:progress:"))),
  ).toBe(false);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("watch:/highlight-videos/"))),
  ).toEqual([]);
  await expect(page.getByRole("button", { name: /Resume at/ })).toHaveCount(0);
});

test("best per match narrows the queue and explains its ranking", async ({ page }) => {
  await page.goto("/#highlights");
  await page.getByRole("button", { name: /Filter clips/ }).click();
  const sort = page.getByLabel("Sort by", { exact: true });
  const rows = page.locator(".highlight-queue__clip");
  const before = await rows.count();
  await sort.selectOption("per-match");
  await expect.poll(() => rows.count()).toBeLessThan(before);
  await page.locator(".play-ranking summary").click();
  await expect(page.locator(".play-ranking dl")).toBeVisible();
  await sort.selectOption("latest");
  await expect(rows).toHaveCount(before);
});
