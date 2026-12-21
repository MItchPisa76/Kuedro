// Compiles the TypeScript game (src/) into plain ES modules in js/, which the pages, the tests and the
// build use, and the renderer of the version without WebGL (webts/) into webts-js/ (the build puts it in
// dist-webts/). Both are emptied first, so a file removed does not linger. Fails on any type error.
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
rmSync(here + "js", { recursive: true, force: true });
rmSync(here + "webts-js", { recursive: true, force: true });
const tsc = here + "node_modules/typescript/bin/tsc";
try {
  execFileSync(process.execPath, [tsc, "-p", here], { stdio: "inherit" });
  execFileSync(process.execPath, [tsc, "-p", here + "webts"], { stdio: "inherit" });
} catch {
  process.exit(1);
}
