import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import { applyPolicy, policyArguments, publishReport } from "./quality-report.mjs";
import { backendInventory, slash } from "./source-files.mjs";

const metrics = { lines: "Line", branches: "Branch", functions: "Function" };
export const policy = {
  source: { lines: 92, branches: 89, functions: 90 },
  backend: { lines: 99, branches: 99, functions: 99 },
};
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const windowsPath = (value) => /^[a-z]:|^\/\//i.test(value);

function projectPath(file, directory) {
  if (typeof file !== "string" || !file.trim()) throw new Error("Missing coverage file path");
  const base = posix.normalize(slash(directory)).replace(/\/$/, "");
  const normalized = posix.normalize(slash(file));
  const absolute = /^(?:[a-z]:)?\//i.test(normalized);
  const key = (value) => (windowsPath(slash(directory)) ? value.toLowerCase() : value);
  if (
    !absolute &&
    !/^[a-z]:/i.test(normalized) &&
    !normalized.startsWith("../") &&
    ![".", ".."].includes(normalized)
  )
    return normalized;
  if (absolute && key(normalized).startsWith(key(base + "/"))) return normalized.slice(base.length + 1);
  throw new Error("Coverage path is outside the project: " + file);
}

function aggregate(files) {
  return Object.fromEntries(
    Object.entries(metrics).map(([label, metric]) => {
      const total = files.reduce((sum, file) => sum + file["total" + metric + "Count"], 0);
      const covered = files.reduce((sum, file) => sum + file["covered" + metric + "Count"], 0);
      return [label, { covered, total, percent: total ? (100 * covered) / total : 100 }];
    }),
  );
}

export function evaluateCoverage(events, inventory, mode = "report-only") {
  const coverage = events.filter((event) => event.type === "test:coverage");
  const summaries = events.filter((event) => event.type === "test:summary");
  if (coverage.length !== 1 || summaries.length !== 1)
    throw new Error("Expected one coverage event and one test summary");
  const [{ workingDirectory, files }] = coverage;
  const [{ counts }] = summaries;
  if (
    !Array.isArray(files) ||
    !files.length ||
    typeof workingDirectory !== "string" ||
    !/^(?:[a-z]:)?\//i.test(slash(workingDirectory)) ||
    !["tests", "passed", "failed", "skipped", "cancelled", "todo"].every((key) => isCount(counts?.[key])) ||
    !counts.tests ||
    counts.tests !== counts.passed + counts.failed + counts.skipped + counts.cancelled + counts.todo ||
    counts.failed ||
    counts.cancelled
  )
    throw new Error("Invalid coverage or unsuccessful test summary");
  const byPath = new Map();
  const key = (file) => (windowsPath(slash(workingDirectory)) ? file.toLowerCase() : file);
  for (const { path, ...values } of files) {
    const file = projectPath(path, workingDirectory);
    const previous = byPath.get(key(file));
    for (const metric of Object.values(metrics)) {
      const coveredKey = "covered" + metric + "Count",
        totalKey = "total" + metric + "Count";
      const covered = values[coveredKey],
        total = values[totalKey];
      if (
        !isCount(covered) ||
        !isCount(total) ||
        covered > total ||
        (previous && (covered !== previous[coveredKey] || total !== previous[totalKey]))
      ) {
        throw new Error("Invalid or conflicting coverage counts for " + file);
      }
    }
    byPath.set(key(file), values);
  }
  const measured = inventory.runtime.filter((file) => byPath.has(key(file)));
  const missing = inventory.runtime.filter((file) => !byPath.has(key(file)));
  if (!measured.length) throw new Error("Required backend coverage is absent");
  const backend = aggregate(measured.map((file) => byPath.get(key(file))));
  const source = aggregate([...byPath.values()]);
  if (!source.lines.total || !backend.lines.total)
    throw new Error("Required source or backend line counters are empty");
  const warnings = [];
  for (const [scope, totals] of Object.entries({ source, backend })) {
    for (const [metric, { percent }] of Object.entries(totals)) {
      const target = policy[scope][metric];
      if (percent < target)
        warnings.push(
          scope +
            " " +
            metric +
            ": " +
            percent.toFixed(2) +
            "%, target " +
            target +
            "%, short by " +
            (target - percent).toFixed(2) +
            " percentage points",
        );
    }
  }
  for (const file of missing) warnings.push("Unmeasured backend module: " + file);
  return { mode, counts, source, backend, inventory: { ...inventory, measured, missing }, policy, warnings };
}

export function readCoverageEvents(text) {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
}

function summarize({ mode, counts, source, backend, inventory, warnings }) {
  const row = (label, totals) =>
    "| " +
    label +
    " | " +
    Object.values(totals)
      .map(({ percent }) => percent.toFixed(2) + "%")
      .join(" | ") +
    " |";
  return [
    "\n### Tests and coverage",
    "",
    "Passing: " + counts.passed + " · Failed: " + counts.failed + " · Skipped: " + counts.skipped,
    "",
    "| Scope | Lines | Branches | Functions |",
    "| --- | ---: | ---: | ---: |",
    row("Loaded source", source),
    row("Measured backend", backend),
    "",
    "Backend runtime files measured: **" +
      inventory.measured.length +
      "/" +
      inventory.runtime.length +
      "**. Type-only: " +
      inventory.typeOnly.length +
      ". Excluded: " +
      inventory.excluded.length +
      ".",
    "",
    "Policy (" + mode + "): " + (warnings.length ? warnings.length + " findings" : "all targets met") + ".",
    ...warnings.map((warning) => "- " + warning),
    "",
  ].join("\n");
}

function main() {
  const { outputDirectory, mode } = policyArguments(process.argv.slice(2));
  const root = process.cwd();
  const temporary = mkdtempSync(join(tmpdir(), "ka-hviss-coverage-"));
  try {
    const tap = join(temporary, "source-coverage.txt");
    const events = join(temporary, "events.jsonl");
    const run = spawnSync(
      process.execPath,
      [
        "--test",
        "--experimental-test-coverage",
        "--test-coverage-exclude=tests/**",
        "--test-reporter=tap",
        "--test-reporter=" + new URL("./node-coverage-reporter.mjs", import.meta.url).href,
        "--test-reporter-destination=" + tap,
        "--test-reporter-destination=" + events,
      ],
      { stdio: "inherit" },
    );
    if (run.error) throw run.error;
    if (outputDirectory) copyFileSync(tap, join(outputDirectory, "source-coverage.txt"));
    if (run.status !== 0) {
      console.error(
        readFileSync(tap, "utf8")
          .split(/\r?\n/)
          .filter(
            (line) =>
              line.startsWith("not ok") ||
              /^\s+(error|location|code):/.test(line) ||
              /^# (tests|pass|fail|skipped) /.test(line),
          )
          .join("\n"),
      );
      throw new Error("Instrumented tests failed (" + (run.status ?? run.signal) + ")");
    }
    const report = evaluateCoverage(
      readCoverageEvents(readFileSync(events, "utf8")),
      backendInventory(root),
      mode,
    );
    publishReport("coverage", report, summarize(report), report.warnings, outputDirectory);
    applyPolicy(mode, report.warnings);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
