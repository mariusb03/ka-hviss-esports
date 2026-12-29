import { expect, test as base, type Request, type Route } from "@playwright/test";
import { history, playerFixture, ratings, recentFeed } from "../fixtures/data.ts";

type Handler = (route: Route) => Promise<void>;
type Requests = { path: string; method: string; body: string | null }[];
type Mock = {
  requests: Requests;
  respond: (path: string, handler: Handler) => void;
  expectedConsole: RegExp[];
  expectedNetworkFailures: RegExp[];
};

export const test = base.extend<{ mock: Mock; previewPlayer: boolean }>({
  previewPlayer: [false, { option: true }],
  mock: [
    async ({ context, page, baseURL, previewPlayer }, use) => {
      if (!baseURL) throw new Error("Browser tests require a loopback base URL");
      if (!previewPlayer)
        await context.addInitScript(() => {
          if (!localStorage.getItem("nupix:me")) localStorage.setItem("nupix:me", "spectator");
        });
      const origin = new URL(baseURL).origin;
      const requests: Requests = [];
      const responses = new Map<string, Handler>();
      const unexpected: string[] = [];
      const errors: string[] = [];
      const networkErrors: string[] = [];
      const expectedConsole: RegExp[] = [];
      const expectedNetworkFailures: RegExp[] = [];
      const intercepted = new Set<Request>();

      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (entry) => {
        if (entry.type() !== "error" && entry.type() !== "warning") return;
        if (entry.text() === "Service Worker registration blocked by Playwright") return;
        // Chromium reports intentionally failed route fixtures as network diagnostics.
        if (entry.text().startsWith("Failed to load resource:")) return;
        if (!expectedConsole.some((pattern) => pattern.test(entry.text()))) errors.push(entry.text());
      });
      function isExpected(request: Request) {
        return intercepted.has(request) || expectedNetworkFailures.some((pattern) => pattern.test(request.url()));
      }
      context.on("response", (response) => {
        if (response.status() >= 400 && !isExpected(response.request())) {
          networkErrors.push(response.status() + " " + response.url());
        }
      });
      context.on("requestfailed", (request) => {
        const failure = request.failure()?.errorText;
        if (failure !== "net::ERR_ABORTED" && !isExpected(request)) {
          networkErrors.push(failure + " " + request.url());
        }
      });

      await context.route("**/*", async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.hostname === "fonts.googleapis.com" && url.pathname === "/css2") {
          await route.fulfill({ contentType: "text/css", body: "" });
          return;
        }
        if (url.origin !== origin) {
          unexpected.push(request.method() + " " + request.url());
          await route.abort();
          return;
        }
        const path = url.pathname + url.search;
        requests.push({ path, method: request.method(), body: request.postData() });
        const handler = responses.get(path) ?? responses.get(url.pathname);
        if (handler) {
          intercepted.add(request);
          await handler(route);
          return;
        }
        if (!url.pathname.startsWith("/api/")) {
          await route.continue();
          return;
        }
        if (request.method() === "GET") {
          intercepted.add(request);
          switch (url.pathname) {
            case "/api/matches":
              if (url.searchParams.has("match")) {
                await route.fulfill({ status: 404, json: { error: "Fixture has no summary" } });
              } else {
                await route.fulfill({ json: url.searchParams.has("scope") ? history : recentFeed });
              }
              return;
            case "/api/player":
              await route.fulfill({
                json: playerFixture(url.searchParams.get("steamId") ?? "", url.searchParams.get("view")),
              });
              return;
            case "/api/ratings":
              await route.fulfill({ json: { players: ratings } });
              return;
            case "/api/team":
              if (!url.search) {
                await route.fulfill({ json: { enabled: false } });
                return;
              }
          }
        }
        unexpected.push(request.method() + " " + path);
        await route.abort();
      });

      await use({
        requests,
        respond: (path, handler) => responses.set(path, handler),
        expectedConsole,
        expectedNetworkFailures,
      });
      expect(unexpected, "Unexpected network traffic").toEqual([]);
      expect(networkErrors, "Unexpected resource failures").toEqual([]);
      expect(errors, "Application console and uncaught errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
