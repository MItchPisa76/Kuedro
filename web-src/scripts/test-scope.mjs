// Which tests a change needs: only the ones of the parts that changed (tests/modules.mjs says which part each
// file is of). Used by .github/workflows/web.yml and by `npm run test:changed`. When in doubt: all of them.
//
//   node scripts/test-scope.mjs                 what the changes since main need, for a person to read
//   node scripts/test-scope.mjs --base COMMIT   since another commit
//   node scripts/test-scope.mjs --base COMMIT --github   as outputs of a workflow step: unit=, webgl=, webts=
// COMMIT_MSG: the commit message; [completi] in it asks for all the tests, [grafica] says that the pages
// (.html) changed only in looks.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL, MODULES, QUICK, QUICK_WEBTS, moduleOf } from "../tests/modules.mjs";

const here = fileURLToPath(new URL("..", import.meta.url));
const SUB = "web-src/";
/** The test of the modules themselves (order, imports, a file of no one): quick, it goes with every change. */
const CHECK = "tests/scope.test.mjs";
/** Not part of what is tested: docs, the drawings add-goal.mjs reads. */
const NOT_TESTED = /\.md$|^figures\//;

/** The browser sections and the file each one is in: { sfida: "tests/e2e/sfida.mjs", ... }. */
export function browserSections() {
  const out = {};
  for (const f of readdirSync(here + "tests/e2e"))
    for (const [, name] of readFileSync(here + "tests/e2e/" + f, "utf8").matchAll(/^section\("([^"]+)"/gm)) out[name] = "tests/e2e/" + f;
  return out;
}

/** The source of a compiled file (js/x.js is made from src/x.ts); any other file is its own. */
const source = (f) => f.replace(/^js\/(.+)\.js$/, "src/$1.ts").replace(/^webts-js\/(.+)\.js$/, "webts/$1.ts");
/** The files a file uses when it runs: imports (not of types alone), workers, data. */
export function uses(file) {
  const text = readFileSync(here + file, "utf8");
  const found = [...text.matchAll(/^\s*(?:import|export)\s(?!type\b)[^"';]*?["'](\.[^"']+)["']|\bimport\(\s*["'](\.[^"']+)["']|new URL\(\s*["'](\.[^"']+)["']/gm)];
  return found.map((m) => source(normalize(join(dirname(file.replace(/^src\//, "js/").replace(/^webts\//, "webts-js/")), (m[1] ?? m[2] ?? m[3]).replace(/\?.*/, "")))))
    .filter((f) => /\.\w+$/.test(f) && existsSync(here + f));
}
/** A file and everything it uses, directly or not. */
export function reach(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  if (/\.(ts|mjs)$/.test(file)) for (const f of uses(file)) reach(f, seen);
  return seen;
}

/** The parts of index.html that belong to a module (its `panels`), each one a <section id="..."> of its own. */
const PANEL = /^ {4}<section id="(\w+)"[\s\S]*?^ {4}<\/section>\n/gm;
/** The panels that differ between two versions of index.html; null if anything else does. */
export function changedPanels(before, after) {
  const split = (html) => ({ panels: Object.fromEntries([...html.matchAll(PANEL)].map((m) => [m[1], m[0]])), rest: html.replace(PANEL, "<$1>") });
  const a = split(before), b = split(after);
  return a.rest !== b.rest ? null : Object.keys(b.panels).filter((id) => a.panels[id] !== b.panels[id]);
}

/**
 * The tests for these changed files.
 * @param {string[]} files paths from the repository root
 * @param {{ message?: string, before?: (file: string) => string }} options before: a file as it was (null: not known)
 * @returns {{ unit: string[], webgl: string[], webts: string[], why: string[] }} test files, sections, a line per file
 */
export function planTests(files, { message = "", before = null } = {}) {
  const sections = Object.keys(browserSections());
  const units = readdirSync(here + "tests").filter((f) => f.endsWith(".test.mjs")).map((f) => "tests/" + f);
  const unit = new Set(), webgl = new Set(), webts = new Set(), why = [];
  const add = (set, names) => { for (const n of names === ALL ? sections : names) set.add(n); };
  const browser = (names) => { add(webgl, names); add(webts, names); };
  const everything = (reason) => { units.forEach((u) => unit.add(u)); browser(ALL); why.push(reason + ": tutti"); };

  if (/\[completi\]/i.test(message)) everything("[completi]");
  const looksOnly = /\[grafica\]/i.test(message);
  for (const path of files.map((f) => f.trim()).filter(Boolean)) {
    if (path === ".github/workflows/web.yml") { everything(path); continue; }
    if (!path.startsWith(SUB)) continue; // the published copies, the Unity build, the WordPress plugin
    const file = path.slice(SUB.length);
    if (NOT_TESTED.test(file)) continue;
    unit.add(CHECK);
    const own = moduleOf(file);
    if (/^tests\/[^/]+\.test\.mjs$/.test(file)) { if (units.includes(file)) unit.add(file); why.push(`${file}: solo lui`); continue; }
    for (const u of units) if (reach(u).has(file)) unit.add(u);
    if (/^tests\/e2e\//.test(file) && !own) {
      const inIt = Object.entries(browserSections()).filter(([, f]) => f === file).map(([name]) => name);
      browser(inIt);
      why.push(`${file}: ${inIt.join(" ") || "nessuna sezione"}`);
      continue;
    }
    if (!own) { everything(`${file} (di nessun modulo)`); continue; }
    if (own.everything) { everything(`${file} (${own.name})`); continue; }
    let names = own.sections, forWebts = own.webts;
    if (/\.html$/.test(file) && looksOnly) [names, forWebts] = [QUICK, QUICK_WEBTS];
    else if (file === "index.html" && before) {
      const panels = changedPanels(before(path), readFileSync(here + file, "utf8"));
      if (panels) names = panels.flatMap((id) => MODULES.find((m) => m.panels?.includes(id))?.sections ?? sections);
    }
    if (!own.webtsOnly) add(webgl, names);
    add(webts, forWebts ?? names);
    why.push(`${file} (${own.name}): ${names === ALL ? "tutte le sezioni" : names.join(" ") || "nessuna sezione"}`);
  }
  const inOrder = (all, set) => all.filter((x) => set.has(x));
  return { unit: inOrder(units, unit), webgl: inOrder(sections, webgl), webts: inOrder(sections, webts), why };
}

const git = (...args) => execFileSync("git", args, { cwd: here, encoding: "utf8", maxBuffer: 1 << 26 });
/** The plan for what changed since a commit, with what is not committed yet. */
export function planSince(base, message = "") {
  const top = git("rev-parse", "--show-toplevel").trim();
  const list = (...args) => execFileSync("git", args, { cwd: top, encoding: "utf8" }).split("\n").filter(Boolean);
  const files = [...list("diff", "--name-only", "--no-renames", base), ...list("ls-files", "--others", "--exclude-standard")];
  return planTests(files, { message, before: (f) => { try { return git("show", `${base}:${f}`); } catch { return ""; } } });
}
/** Where this branch left main. */
export const sinceMain = () => git("merge-base", "origin/main", "HEAD").trim();

export function printPlan({ unit, webgl, webts, why }) {
  const all = Object.keys(browserSections()).length;
  for (const l of why) console.log("  " + l);
  console.log(`Logica: ${unit.length ? unit.join(" ") : "niente"}`);
  console.log(`Browser (${webgl.length} di ${all}): ${webgl.join(" ") || "niente"}`);
  console.log(`Browser senza WebGL (${webts.length} di ${all}): ${webts.join(" ") || "niente"}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--base");
  const plan = planSince(at > 0 ? process.argv[at + 1] : sinceMain(), process.env.COMMIT_MSG);
  if (process.argv.includes("--github")) for (const k of ["unit", "webgl", "webts"]) console.log(`${k}=${plan[k].join(" ")}`);
  else printPlan(plan);
}
