import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { analyzeArchitecture, findCycles } from "../scripts/ci/architecture.mjs";
import { evaluateCoverage, readCoverageEvents } from "../scripts/ci/backend-coverage.mjs";
import { backendInventory } from "../scripts/ci/source-files.mjs";

function fixture(t, files) {
  const cwd = mkdtempSync(join(tmpdir(), "quality-tools-test-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const config = JSON.stringify({
    compilerOptions: {
      module: "esnext",
      moduleResolution: "bundler",
      paths: { "@room/*": ["./server/domain/*"] },
    },
    include: ["api", "server", "shared", "src"],
  });
  const put = (file, content) => {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  for (const [file, content] of Object.entries({
    "package.json": '{"type":"module"}',
    "tsconfig.api.json": config,
    "tsconfig.app.json": config,
    ...files,
  }))
    put(file, content);
  return { cwd, put };
}

function run(cwd, script, ...args) {
  const env = { ...process.env, GITHUB_STEP_SUMMARY: "", GITHUB_ACTIONS: "true" };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  return spawnSync(
    process.execPath,
    [fileURLToPath(new URL("../scripts/ci/" + script, import.meta.url)), ...args],
    {
      cwd,
      encoding: "utf8",
      env,
    },
  );
}

test("backend inventory uses emitted runtime statements and includes newly added unmeasured modules", (t) => {
  const { cwd, put } = fixture(t, {
    "api/modules.ts": "import type { Shape } from '../shared/kind.ts'; export const width: Shape = 1;",
    "server/nested/effect.ts": "import '../run.ts'; export type Marker = string;",
    "server/run.ts": "globalThis.marker = true;",
    "shared/kind.ts": "export type Shape = number;",
    "shared/reexport.ts": "export type { Shape } from './kind.ts';",
    "shared/globals.d.ts": "declare const width: number;",
    "server/test.sql": "select 1;",
  });
  put("server/nested/new.ts", "export const pending = true;");
  const inventory = backendInventory(cwd);
  assert.deepEqual(inventory.runtime, [
    "api/modules.ts",
    "server/nested/effect.ts",
    "server/nested/new.ts",
    "server/run.ts",
  ]);
  assert.deepEqual(inventory.typeOnly, ["shared/kind.ts", "shared/reexport.ts"]);
  assert.deepEqual(
    inventory.excluded.map(({ file }) => file),
    ["server/test.sql", "shared/globals.d.ts"],
  );
  const result = evaluateCoverage(
    events(cwd, [record("api/modules.ts"), record("server/run.ts"), record("server/nested/effect.ts")]),
    inventory,
  );
  assert.deepEqual(result.inventory.missing, ["server/nested/new.ts"]);
  assert.deepEqual(result.warnings, ["Unmeasured backend module: server/nested/new.ts"]);
});

function record(path, covered = 10, total = 10) {
  return {
    path,
    coveredLineCount: covered,
    totalLineCount: total,
    coveredBranchCount: covered,
    totalBranchCount: total,
    coveredFunctionCount: covered,
    totalFunctionCount: total,
  };
}

function events(workingDirectory, files) {
  return [
    { type: "test:coverage", workingDirectory, files },
    { type: "test:summary", counts: { tests: 2, passed: 1, failed: 0, skipped: 1, cancelled: 0, todo: 0 } },
  ];
}

const twoFiles = { runtime: ["api/one.ts", "server/nested/two.ts"], typeOnly: [], excluded: [] };

test("coverage matches Windows and Linux paths, deduplicates records and weights metrics by their counters", () => {
  for (const [root, absolute, second] of [
    ["C:\\Dev\\team", "c:\\dev\\team\\API\\ONE.TS", "server\\nested\\two.ts"],
    ["/home/dev/team", "/home/dev/team/api/one.ts", "server/nested/two.ts"],
  ]) {
    const result = evaluateCoverage(
      events(root, [record(absolute, 1, 2), record("api/one.ts", 1, 2), record(second, 98, 98)]),
      twoFiles,
    );
    assert.equal(result.backend.lines.percent, 99);
    assert.equal(result.source.lines.total, 100);
    assert.deepEqual(result.inventory.missing, []);
    assert.deepEqual(result.warnings, []);
  }
});

test("coverage reports gaps against each applicable target and rejects malformed or unsuccessful results", () => {
  const report = evaluateCoverage(
    events("/project", [record("api/one.ts", 85, 100), record("server/nested/two.ts", 85, 100)]),
    twoFiles,
  );
  assert.equal(report.mode, "report-only");
  assert.equal(report.warnings.length, 6);
  assert.match(report.warnings[0], /85\.00%.*92%.*7\.00 percentage points/);
  assert.throws(() => evaluateCoverage([], twoFiles), /Expected one coverage/);
  assert.throws(() => readCoverageEvents("{broken"), SyntaxError);
  assert.throws(() => evaluateCoverage(events("/project", [record("api/one.ts", 11)]), twoFiles), /Invalid/);
  assert.throws(
    () => evaluateCoverage(events("/project", [record("api/one.ts"), record("/project/api/one.ts", 9)]), twoFiles),
    /conflicting/,
  );
  assert.throws(() => evaluateCoverage(events("/project", [record("/elsewhere/a.ts")]), twoFiles), /outside/);
  assert.throws(() => evaluateCoverage(events("/project", [record("src/only.ts")]), twoFiles), /absent/);
  const failed = events("/project", [record("api/one.ts")]);
  Object.assign(failed[1].counts, { passed: 0, failed: 1 });
  assert.throws(() => evaluateCoverage(failed, twoFiles), /unsuccessful/);
});

test("architecture resolves aliases, distinguishes type imports from runtime imports and checks endpoint boundaries", (t) => {
  const { cwd } = fixture(t, {
    "src/view.ts": "import type { Reply } from '../api/a.ts'; export const value: Reply = 2;",
    "src/mixed.ts": "import {type Reply, run} from '../api/a.ts'; export const use: Reply = run();",
    "api/a.ts":
      "import { calculate } from '../server/application/room.ts'; export const run = calculate; export type Reply = number;",
    "api/b.ts": "export {run} from './a.ts';",
    "server/application/room.ts": "import {run} from '../domain/rule.ts'; export const calculate = run;",
    "server/domain/rule.ts":
      "import type { Room } from '../http/room.ts'; export const run = () => 1; export type Input = Room;",
    "server/http/room.ts": "export type Room = object;",
  });
  const result = analyzeArchitecture(cwd);
  assert.deepEqual(
    result.violations.map(({ file, line }) => [file, line]),
    [
      ["api/b.ts", 1],
      ["server/domain/rule.ts", 1],
      ["src/mixed.ts", 1],
    ],
  );
  assert.deepEqual(result.unresolved, []);
  assert.deepEqual(result.cycles, []);
});

test("architecture detects direct and indirect runtime cycles through aliases, re-exports and literal imports", (t) => {
  const { cwd } = fixture(t, {
    "server/domain/a.ts": "export * from '@room/b';",
    "server/domain/b.ts": "export const lazy = () => import('./c.ts');",
    "server/domain/c.ts": "import './a.ts'; import './c.ts';",
    "shared/one.ts": "export type { Two } from './two.ts'; export type One = string;",
    "shared/two.ts": "import type {One} from './one.ts'; export type Two = One;",
  });
  assert.deepEqual(analyzeArchitecture(cwd).cycles, [
    ["server/domain/a.ts", "server/domain/b.ts", "server/domain/c.ts", "server/domain/a.ts"],
    ["server/domain/c.ts", "server/domain/c.ts"],
  ]);
  assert.deepEqual(findCycles(new Map([["leaf", []]])), []);
});

test("app composition and feature entry points can use shared UI, utilities and erased server types", (t) => {
  const { cwd } = fixture(t, {
    "src/main.tsx": "import './app/App.tsx';",
    "src/app/App.tsx": "import './Page.tsx';",
    "src/app/Page.tsx": "import '../features/players/index.ts';",
    "src/features/players/index.ts": "export { Rating } from './Rating.tsx';",
    "src/features/players/Rating.tsx":
      "import '../../components/ui/Chart.tsx'; import '../replay/index.ts'; export const Rating = 1;",
    "src/features/replay/index.ts": "import '../../data/rating-chart.ts';",
    "src/components/ui/Chart.tsx":
      "import '../../hooks/use-measure.ts'; import type { Reply } from '../../../api/team.ts'; export type Props = Reply;",
    "src/hooks/use-measure.ts": "import '../data/rating-chart.ts';",
    "src/data/rating-chart.ts": "export const width = 320;",
    "api/team.ts": "export type Reply = { enabled: boolean };",
  });
  const result = analyzeArchitecture(cwd);
  assert.deepEqual(result.violations, []);
  assert.deepEqual(result.cycles, []);
  assert.deepEqual(result.unresolved, []);
});

test("architecture flags shared and pure presentation imports, private feature imports, and imports into composition", (t) => {
  const { cwd } = fixture(t, {
    "src/app/App.tsx": "export const App = 1;",
    "src/app/Page.tsx": "export type Page = string;",
    "src/components/Legacy.tsx": "export const Legacy = 1;",
    "src/components/ui/Chart.tsx": "import '../../features/players/Rating.tsx';",
    "src/features/players/Rating.tsx": "import '../replay/Chalk.tsx'; import '../../app/App.tsx';",
    "src/features/replay/Chalk.tsx": "export const Chalk = 1;",
    "src/hooks/use-measure.ts":
      "import '../components/Legacy.tsx'; import type { Page } from '../app/Page.tsx'; export type Input = Page;",
    "src/replay/playback.ts": "import '../components/Legacy.tsx';",
  });
  const result = analyzeArchitecture(cwd);
  assert.deepEqual(
    result.violations.map(({ file, rule }) => [file, rule]),
    [
      ["src/components/ui/Chart.tsx", "Shared UI cannot depend on features or legacy presentation"],
      ["src/features/players/Rating.tsx", "Cross-feature imports must use the destination feature index"],
      [
        "src/features/players/Rating.tsx",
        "Only the browser entry and app modules may import application composition",
      ],
      ["src/hooks/use-measure.ts", "Shared hooks cannot depend on features or presentation"],
      ["src/hooks/use-measure.ts", "Only the browser entry and app modules may import application composition"],
      ["src/replay/playback.ts", "Pure frontend modules cannot depend on presentation, features or React"],
    ],
  );
  assert.deepEqual(result.unresolved, []);
});

test("architecture CLI warns for a cycle in report-only mode and fails unresolved imports or explicit enforcement", (t) => {
  const { cwd, put } = fixture(t, { "shared/a.ts": "import './a.ts';" });
  assert.equal(run(cwd, "architecture.mjs", cwd).status, 0);
  const report = JSON.parse(readFileSync(join(cwd, "architecture.json"), "utf8"));
  assert.deepEqual(report.cycles, [["shared/a.ts", "shared/a.ts"]]);
  const enforced = run(cwd, "architecture.mjs", "--enforce");
  assert.equal(enforced.status, 1);
  assert.match(enforced.stderr, /::warning::Runtime cycle/);
  put("shared/a.ts", "import './missing.ts';");
  const unresolved = run(cwd, "architecture.mjs", cwd);
  assert.equal(unresolved.status, 1);
  assert.match(unresolved.stderr, /Unresolved import/);
});

test("combined coverage CLI warns for unmeasured files and preserves test and reporting failures", (t) => {
  const { cwd, put } = fixture(t, {
    "api/run.ts": "export function run(value = 2) {\n  if (value === 2) return 2;\n  return 0;\n}\n",
    "server/unmeasured.ts": "export const unused = 0;",
    "tests/sample.test.mjs":
      "import {test} from 'node:test'; import assert from 'node:assert/strict'; import {run} from '../api/run.ts'; test('sample', () => assert.equal(run(), 2));",
  });
  const success = run(cwd, "backend-coverage.mjs", cwd);
  assert.equal(
    success.status,
    0,
    success.status === 0 ? undefined : success.stderr + readFileSync(join(cwd, "source-coverage.txt"), "utf8"),
  );
  assert.match(success.stderr, /::warning::Unmeasured backend module: server\/unmeasured.ts/);
  assert.match(success.stderr, /::warning::backend branches:/);
  assert.match(readFileSync(join(cwd, "source-coverage.txt"), "utf8"), /# pass 1/);
  put(
    "tests/sample.test.mjs",
    "import {test} from 'node:test'; test('broken', () => {throw new Error('failed fixture')});",
  );
  const failure = run(cwd, "backend-coverage.mjs", cwd);
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /Instrumented tests failed/);
  put("tests/sample.test.mjs", "import {test} from 'node:test'; test('empty coverage', () => {});");
  const missing = run(cwd, "backend-coverage.mjs", cwd);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Invalid coverage|coverage is absent/);
});
