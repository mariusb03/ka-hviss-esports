import { readFileSync, statSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { applyPolicy, policyArguments, publishReport } from "./quality-report.mjs";
import { backendRoots, isDeclaration, isSource, slash, treeFiles } from "./source-files.mjs";

const virtualModules = new Set([
  "virtual:nupix-dashboard-archive",
  "virtual:nupix-clip-scores",
  "virtual:nupix-replay-stats",
  "virtual:nupix-replay-competition",
]);
const allowed = {
  "server/domain": ["server/domain", "shared"],
  "server/application": ["server/application", "server/domain", "shared"],
  "server/infrastructure": ["server/infrastructure", "server/application", "server/domain", "shared"],
  "server/http": ["server/http", "server/application", "server/domain", "shared"],
  server: ["server/application", "server/domain", "server/infrastructure", "server/http", "shared", "server"],
  api: ["server/application", "server/domain", "server/http", "server/infrastructure", "shared"],
  shared: ["shared"],
  src: ["src", "shared"],
};
const layer = (file) => Object.keys(allowed).find((key) => file.startsWith(key + "/"));

const pureFrontend = new Set([
  "src/routes.ts",
  "src/data/rating-chart.ts",
  "src/replay/clock.ts",
  "src/replay/motion.ts",
  "src/replay/playback.ts",
]);
const featureOf = (file) => /^src\/features\/([^/]+)\//.exec(file)?.[1];
const reactModule = (specifier) => /^react(?:-dom)?(?:\/|$)/.test(specifier);

function frontendRule(file, target, specifier) {
  const destination = target ?? "";
  const feature = featureOf(file);
  const targetFeature = featureOf(destination);
  const fromUi = file.startsWith("src/components/ui/");
  const toUi = destination.startsWith("src/components/ui/");
  const toComponent =
    destination.startsWith("src/components/") || (destination.startsWith("src/") && /\.[jt]sx$/.test(destination));

  if (
    destination === "src/main.tsx" ||
    (destination.startsWith("src/app/") && file !== "src/main.tsx" && !file.startsWith("src/app/"))
  ) {
    return "Only the browser entry and app modules may import application composition";
  }
  if (
    pureFrontend.has(file) &&
    (toComponent || targetFeature || destination.startsWith("src/hooks/") || reactModule(specifier))
  ) {
    return "Pure frontend modules cannot depend on presentation, features or React";
  }
  if (fromUi && (targetFeature || (toComponent && !toUi))) {
    return "Shared UI cannot depend on features or legacy presentation";
  }
  if (file.startsWith("src/hooks/") && (targetFeature || toComponent)) {
    return "Shared hooks cannot depend on features or presentation";
  }
  if (
    feature &&
    targetFeature &&
    feature !== targetFeature &&
    !/^src\/features\/[^/]+\/index\.[cm]?[jt]sx?$/.test(destination)
  ) {
    return "Cross-feature imports must use the destination feature index";
  }
  return null;
}

function dependencies(source) {
  const imports = [];
  function add(node, typeOnly, location = node) {
    const { line, character } = source.getLineAndCharacterOfPosition(location.getStart(source));
    imports.push({
      imported: node && ts.isStringLiteralLike(node) ? node.text : null,
      typeOnly,
      line: line + 1,
      column: character + 1,
    });
  }
  function visit(node) {
    if (ts.isImportDeclaration(node)) add(node.moduleSpecifier, node.importClause?.isTypeOnly === true);
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) add(node.moduleSpecifier, node.isTypeOnly);
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression, node.isTypeOnly, node);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true);
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      add(node.arguments[0], false, node);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}

function compilerOptions(root, config) {
  const filename = join(root, config);
  const parsed = ts.getParsedCommandLineOfConfigFile(
    filename,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (error) => {
        throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
      },
    },
  );
  const errors = parsed.errors.filter(({ code }) => code !== 18003);
  if (errors.length) throw new Error(ts.flattenDiagnosticMessageText(errors[0].messageText, "\n"));
  return parsed.options;
}

export function findCycles(graph) {
  const complete = new Set(),
    active = new Map(),
    stack = [],
    cycles = [];
  function visit(file) {
    if (active.has(file)) {
      cycles.push([...stack.slice(active.get(file)), file]);
      return;
    }
    if (complete.has(file)) return;
    active.set(file, stack.length);
    stack.push(file);
    for (const target of graph.get(file) ?? []) visit(target);
    stack.pop();
    active.delete(file);
    complete.add(file);
  }
  for (const file of graph.keys()) visit(file);
  return cycles;
}

function ruleFor(file, target, specifier, typeOnly) {
  const from = layer(file),
    to = target && layer(target);
  if (from === "src") {
    const frontend = frontendRule(file, target, specifier);
    if (frontend || typeOnly) return frontend;
  }
  if (to) {
    if (file === "server/http/leetify.ts" && target === "server/infrastructure/leetify/leetifyClient.ts")
      return null;
    if (!allowed[from].includes(to)) return from + " cannot depend on " + to;
    if (
      from === "server/infrastructure" &&
      to === "server/application" &&
      !target.startsWith("server/application/ports/")
    ) {
      return "Infrastructure may depend on application ports, not services";
    }
  } else if (target) {
    return from + " cannot depend on source outside the application layers";
  } else if (from === "server/domain" || from === "server/application") {
    return from + " cannot depend on external modules";
  } else if (from !== "src" && reactModule(specifier)) {
    return from + " cannot depend on React";
  } else if ((from === "src" || from === "shared") && (isBuiltin(specifier) || specifier.startsWith("@vercel/"))) {
    return from + " cannot use privileged runtime modules";
  }
  return null;
}

export function analyzeArchitecture(root) {
  const files = treeFiles(root, [...backendRoots, "src"]).filter((file) => isSource(file) && !isDeclaration(file));
  if (!files.length) throw new Error("No architecture source files found");
  const graph = new Map(files.map((file) => [file, new Set()]));
  const violations = [],
    unsupported = [],
    unresolved = [];
  const backend = compilerOptions(root, "tsconfig.api.json"),
    frontend = compilerOptions(root, "tsconfig.app.json");
  const { dependencies: deps, devDependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const packages = { ...deps, ...devDependencies };
  for (const file of files) {
    const absolute = join(root, file);
    const source = ts.createSourceFile(absolute, readFileSync(absolute, "utf8"), ts.ScriptTarget.Latest, true);
    if (source.parseDiagnostics.length)
      throw new Error(
        file + " — " + ts.flattenDiagnosticMessageText(source.parseDiagnostics[0].messageText, "\n"),
      );
    const options = file.startsWith("src/") ? frontend : backend;
    for (const { imported, typeOnly, line, column } of dependencies(source)) {
      const location = { file, imported, line, column };
      if (!imported) {
        unsupported.push({ ...location, rule: "Computed import cannot be resolved statically" });
        continue;
      }
      if (file.startsWith("src/") && virtualModules.has(imported)) continue;
      const specifier = imported.replace(/(?<!^)\?.*$/, "");
      const resolution = ts.resolveModuleName(
        specifier,
        absolute,
        options,
        ts.sys,
        undefined,
        undefined,
        ts.ModuleKind.ESNext,
      ).resolvedModule;
      const packageName = specifier
        .split("/")
        .slice(0, specifier.startsWith("@") ? 2 : 1)
        .join("/");
      const local = resolution && !resolution.isExternalLibraryImport;
      let target = local ? slash(relative(root, resolution.resolvedFileName)) : null;
      if (!resolution && (specifier.startsWith(".") || specifier.startsWith("/"))) {
        const asset =
          specifier.startsWith("/") && file.startsWith("src/")
            ? resolve(root, "public", "." + specifier)
            : resolve(dirname(absolute), specifier);
        if (!isSource(asset) && statSync(asset, { throwIfNoEntry: false })?.isFile())
          target = slash(relative(root, asset));
      }
      if (!target && !resolution && !isBuiltin(specifier) && !Object.hasOwn(packages, packageName)) {
        unresolved.push(location);
        continue;
      }
      const rule = ruleFor(file, target, specifier, typeOnly);
      if (rule) violations.push({ ...location, rule });
      if (target && !typeOnly && graph.has(target)) graph.get(file).add(target);
    }
  }
  return { modules: graph.size, violations, cycles: findCycles(graph), unsupported, unresolved };
}

function main() {
  const { outputDirectory, mode } = policyArguments(process.argv.slice(2));
  const result = analyzeArchitecture(process.cwd());
  const describe = ({ file, line, column, imported, rule }) =>
    file + ":" + line + ":" + column + " — " + (imported ? imported + ": " : "") + rule;
  const findings = [
    ...result.violations.map(describe),
    ...result.cycles.map((cycle) => "Runtime cycle: " + cycle.join(" → ")),
  ];
  const unresolved = result.unresolved.map((item) => describe({ ...item, rule: "Unresolved import" }));
  const warnings = [...findings, ...result.unsupported.map(describe), ...unresolved];
  publishReport(
    "architecture",
    { mode, ...result },
    [
      "\n### Architecture (" + mode + ")",
      "",
      result.modules +
        " modules · " +
        result.violations.length +
        " violations · " +
        result.cycles.length +
        " runtime cycle chains · " +
        result.unresolved.length +
        " unresolved imports · " +
        result.unsupported.length +
        " computed imports",
      "",
      ...warnings.map((item) => "- " + item),
      "",
    ].join("\n"),
    warnings,
    outputDirectory,
  );
  if (unresolved.length) throw new Error("Architecture analysis has unresolved imports");
  applyPolicy(mode, findings);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
