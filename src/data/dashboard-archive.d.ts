declare module "virtual:nupix-dashboard-archive" {
  const preview: ReturnType<typeof import("../../scripts/dashboard-archive-plugin").archivePreview>;
  export default preview;
}
