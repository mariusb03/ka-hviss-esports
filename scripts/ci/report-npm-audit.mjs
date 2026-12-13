import { appendFileSync, readFileSync } from "node:fs";

const [scope, reportPath] = process.argv.slice(2);
const severities = ["info", "low", "moderate", "high", "critical"];
const summaryPath = process.env.GITHUB_STEP_SUMMARY;

function summarize(text) {
  console.log(text);
  if (summaryPath) appendFileSync(summaryPath, text + "\n");
}

try {
  if (scope !== "production" && scope !== "all") throw new Error("Expected audit scope: production or all");

  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  if (report.error) throw new Error(report.error.code || "npm reported an audit error");
  const counts = report.metadata?.vulnerabilities;
  if (
    !counts ||
    !severities.every((severity) => Number.isSafeInteger(counts[severity]) && counts[severity] >= 0) ||
    counts.total !== severities.reduce((total, severity) => total + counts[severity], 0)
  ) {
    throw new Error("Missing or inconsistent npm audit severity counts");
  }

  const blocked = scope === "production" && (counts.high > 0 || counts.critical > 0);
  const title = scope === "production" ? "Production dependencies" : "Full tree, including development";
  const findings = severities.map((severity) => `${severity}: ${counts[severity]}`).join(", ");
  summarize(`\n### ${title}\n\n${counts.total} findings (${findings}).\n`);
  if (blocked) {
    summarize("**Policy failed.** High or critical production vulnerabilities were found.");
    process.exitCode = 1;
  }
} catch (error) {
  summarize(`\n**Audit execution failed (${scope}).** ${error.message}\n`);
  process.exitCode = 1;
}
