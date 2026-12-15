import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function publishReport(name, report, markdown, warnings, outputDirectory) {
  if (outputDirectory)
    writeFileSync(join(outputDirectory, name + ".json"), JSON.stringify(report, null, 2) + "\n");
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
  for (const warning of warnings) {
    const escaped = warning.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
    console.warn(process.env.GITHUB_ACTIONS === "true" ? "::warning::" + escaped : "Warning: " + warning);
  }
}

export function applyPolicy(mode, warnings) {
  if (mode === "enforce" && warnings.length) process.exitCode = 1;
}

export function policyArguments(args) {
  const paths = args.filter((arg) => !arg.startsWith("--"));
  if (paths.length > 1 || args.some((arg) => arg.startsWith("--") && arg !== "--enforce")) {
    throw new Error("Expected [output-directory] [--enforce]");
  }
  return { outputDirectory: paths[0], mode: args.includes("--enforce") ? "enforce" : "report-only" };
}
