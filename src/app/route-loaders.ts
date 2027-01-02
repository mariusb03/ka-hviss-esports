// Warm code on explicit navigation intent only. Data and media stay owned by the destination.
export const routeLoaders = {
  hub: () => import("../components/Hub"),
  matches: () => import("../components/Matches"),
  teams: () => import("../components/Team"),
  highlights: () => import("../features/highlights"),
  leaderboards: () => import("../components/Leaderboards"),
};
export function warmRoute(page: string) {
  if (!Object.hasOwn(routeLoaders, page)) return;
  if ("connection" in navigator && (navigator.connection as { saveData?: boolean })?.saveData) return;
  // A failed speculative load must not break the current page. The destination
  // still has the normal chunk recovery boundary on actual navigation.
  void routeLoaders[page as keyof typeof routeLoaders]().catch(() => undefined);
}
