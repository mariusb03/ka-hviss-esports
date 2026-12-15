import assert from "node:assert/strict";
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { publishReport } from "./quality-report.mjs";
import { backendInventory, backendRoots, slash, treeFiles } from "./source-files.mjs";

const require = createRequire(import.meta.url);
const root = process.cwd();
const [outputDirectory] = process.argv.slice(2);
const temporary = mkdtempSync(join(tmpdir(), "ka-hviss-vercel-"));
const results = [];

function contained(directory, name) {
  const file = resolve(directory, name);
  const within = slash(relative(directory, file));
  if (!within || within.startsWith("../") || within === ".." || resolve(directory, within) !== file) {
    throw new Error("Unexpected Vercel output path: " + name);
  }
  return file;
}

try {
  const { build } = require("@vercel/node");
  const { FileBlob } = createRequire(require.resolve("@vercel/node/package.json"))("@vercel/build-utils");
  process.env.EXPERIMENTAL_NODE_TYPESCRIPT_ERRORS = "1";
  process.env.npm_config_offline = "true";
  const entries = backendInventory(root).runtime.filter((file) => file.startsWith("api/"));
  assert.ok(entries.length, "No Vercel API entry points found");
  const workPath = join(temporary, "build");
  for (const dependency of ["typescript", "@vercel/node", "@types/node", "undici-types", "undici"]) {
    cpSync(join(root, "node_modules", dependency), join(workPath, "node_modules", dependency), {
      recursive: true,
    });
  }
  const files = Object.fromEntries(
    [...treeFiles(root, backendRoots), ...globSync("tsconfig*.json"), "package.json"].map((file) => [
      file,
      new FileBlob({ data: readFileSync(join(root, file)) }),
    ]),
  );
  for (const [index, entrypoint] of entries.entries()) {
    const result = { entrypoint, compiled: false, loaded: false };
    results.push(result);
    const { output } = await build({
      entrypoint,
      workPath,
      files,
      considerBuildCommand: true,
      config: {
        zeroConfig: true,
        projectSettings: { installCommand: "", buildCommand: "node --version", nodeVersion: "22.x" },
      },
    });
    result.compiled = true;
    const directory = join(temporary, "handler-" + index);
    for (const [name, file] of Object.entries(output.files)) {
      const destination = contained(directory, name);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, file.type === "FileFsRef" ? readFileSync(file.fsPath) : file.data);
    }
    const fetch = globalThis.fetch;
    try {
      globalThis.fetch = () => {
        throw new Error("Network requests are unavailable while loading a Vercel function");
      };
      const handler = await import(pathToFileURL(contained(directory, output.handler)).href);
      assert.equal(typeof handler.default, "function", entrypoint + " must export a default handler");
      result.loaded = true;
    } finally {
      globalThis.fetch = fetch;
    }
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
  publishReport(
    "vercel-functions",
    { results },
    [
      "\n### Vercel Functions",
      "",
      "| Endpoint | Compiled | Loaded |",
      "| --- | --- | --- |",
      ...results.map(
        ({ entrypoint, compiled, loaded }) =>
          "| " +
          entrypoint +
          " | " +
          (compiled ? "Yes" : "Failed") +
          " | " +
          (loaded ? "Yes" : "Incomplete") +
          " |",
      ),
      "",
      ...(results.length ? [] : ["Function validation failed before compilation. See the step log.", ""]),
    ].join("\n"),
    [],
    outputDirectory,
  );
}
