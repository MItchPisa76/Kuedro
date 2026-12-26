// npm run test:changed: compiles, builds and runs only the tests of the parts that changed since main
// (test-scope.mjs decides which), committed or not.
//   npm run test:changed -- --base COMMIT    since another commit
//   npm run test:changed -- --list           only says which ones
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { planSince, printPlan, sinceMain } from "./test-scope.mjs";

const here = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2), at = args.indexOf("--base");
const plan = planSince(at >= 0 ? args[at + 1] : sinceMain());
printPlan(plan);
if (args.includes("--list")) process.exit(0);

/** Runs a command, and stops here if it fails. */
function run(command, env = {}) {
  const { status } = spawnSync(process.execPath, command, { cwd: here, stdio: "inherit", env: { ...process.env, ...env } });
  if (status) process.exit(status);
}
run(["scripts/compile.mjs"]);
if (plan.unit.length) run(["--test", ...plan.unit]);
if (plan.webgl.length || plan.webts.length) run(["scripts/build.mjs"]);
if (plan.webgl.length) run(["tests/e2e.mjs", "--exact", ...plan.webgl]);
if (plan.webts.length) run(["tests/e2e.mjs", "--exact", ...plan.webts], { E2E_TARGET: "webts" });
console.log("Test delle parti cambiate: tutto bene.");
