import { globSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

export const backendRoots = ["api", "server", "shared"];
export const isSource = (file) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(file);
export const isDeclaration = (file) => /\.d\.[cm]?ts$/.test(file);
export const slash = (file) => file.replaceAll("\\", "/");

export function treeFiles(root, directories) {
  return directories
    .flatMap((dir) =>
      globSync(dir + "/**/*", { cwd: root, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => slash(relative(root, join(entry.parentPath, entry.name)))),
    )
    .sort();
}

export function backendInventory(root) {
  const runtime = [],
    typeOnly = [],
    excluded = [];
  for (const file of treeFiles(root, backendRoots)) {
    if (isDeclaration(file) || !isSource(file)) {
      excluded.push({
        file,
        reason: isDeclaration(file) ? "Type declaration file" : "Non-JavaScript/TypeScript source",
      });
      continue;
    }
    const { outputText, diagnostics } = ts.transpileModule(readFileSync(join(root, file), "utf8"), {
      fileName: file,
      reportDiagnostics: true,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ESNext,
        verbatimModuleSyntax: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
    });
    if (diagnostics.length)
      throw new Error(file + " — " + ts.flattenDiagnosticMessageText(diagnostics[0].messageText, "\n"));
    const emitted = ts.createSourceFile(file + ".js", outputText, ts.ScriptTarget.Latest, true);
    const executable = emitted.statements.some(
      (statement) =>
        !ts.isExportDeclaration(statement) ||
        statement.moduleSpecifier ||
        !statement.exportClause ||
        !ts.isNamedExports(statement.exportClause) ||
        statement.exportClause.elements.length,
    );
    (executable ? runtime : typeOnly).push(file);
  }
  if (!runtime.length) throw new Error("No executable backend files found");
  return { runtime, typeOnly, excluded };
}
