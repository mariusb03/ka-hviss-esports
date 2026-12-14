import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { replayCompetitionPlugin } from "./scripts/replay-competition-plugin.ts";
import { dashboardArchivePlugin } from "./scripts/dashboard-archive-plugin.ts";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), replayCompetitionPlugin(), dashboardArchivePlugin()],
});
