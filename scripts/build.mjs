import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcFile = path.join(pkgRoot, "src", "index.ts");
const distDir = path.join(pkgRoot, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

function compile(moduleKind, outExt) {
  const options = {
    target: ts.ScriptTarget.ES2020,
    module: moduleKind,
    declaration: true,
    strict: true,
    skipLibCheck: true,
    outDir: distDir,
  };
  const program = ts.createProgram([srcFile], options);
  const emitResult = program.emit();
  const diagnostics = ts.getPreEmitDiagnostics(program).concat(emitResult.diagnostics);
  if (diagnostics.length > 0) {
    const formatted = ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (f) => f,
      getCurrentDirectory: () => pkgRoot,
      getNewLine: () => "\n",
    });
    console.error(formatted);
    process.exit(1);
  }
  if (outExt === ".cjs") {
    fs.renameSync(path.join(distDir, "index.js"), path.join(distDir, "index.cjs"));
    fs.renameSync(path.join(distDir, "index.d.ts"), path.join(distDir, "index.d.cts"));
  }
}

compile(ts.ModuleKind.CommonJS, ".cjs");
compile(ts.ModuleKind.ES2020, ".js");
console.log("Built dist/index.js, dist/index.d.ts, dist/index.cjs, and dist/index.d.cts");
