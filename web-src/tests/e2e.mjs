// Browser tests (Playwright): the game on a phone and on a desktop, the photo import, the challenge, the
// viewers. Serves dist/ when it exists (run `npm run build` first), else the sources.
//
// The tests are named sections, in the files of tests/e2e/ (a new file there is found by itself); which ones go with
// each part of the game is in tests/modules.mjs, and `npm run test:changed` runs only those of what changed:
//   node tests/e2e.mjs                    all sections, E2E_JOBS at a time (default 3)
//   node tests/e2e.mjs sfida viewer       only these sections (a name or the start of one: "foto" = all foto-*)
//   node tests/e2e.mjs --exact foto       only the sections with just these names
//   node tests/e2e.mjs --list             the sections and what they cover
// Optional: CHROMIUM_PATH=/path/to/chromium to use a browser already on the machine.
// E2E_TARGET=webts: the same tests on the version without WebGL (dist-webts/, published at /webTS), in a
// browser where WebGL is switched off.
import { readdirSync } from "node:fs";
import { sections, runSections } from "./e2e/harness.mjs";

for (const f of readdirSync(new URL("./e2e/", import.meta.url)).sort()) await import("./e2e/" + f);

const args = process.argv.slice(2);
if (args.includes("--list")) {
  for (const s of sections) console.log(s.name.padEnd(16) + s.what);
  process.exit(0);
}
const names = args.filter((a) => a !== "--exact");
const picked = names.length ? sections.filter((s) => names.some((a) => s.name === a || (!args.includes("--exact") && s.name.startsWith(a)))) : sections;
if (!picked.length) {
  console.error(`No section matches ${names.join(" ")}. Sections: ${sections.map((s) => s.name).join(", ")}`);
  process.exit(2);
}
await runSections(picked);
