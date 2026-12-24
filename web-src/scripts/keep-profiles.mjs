// Before publishing: which data/profiles.json is the newest. The admin sometimes changes it straight in the
// published copies (web/, webTS/), which the CI replaces: that change would be lost. The newest of the source
// and of the copies changed by a person goes into web-src/, from where the CI publishes it everywhere.
//
//   node web-src/scripts/keep-profiles.mjs     in a checkout of main (GH_TOKEN and GITHUB_REPOSITORY for `gh`)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

export const SOURCE = "web-src/data/profiles.json";
export const COPIES = ["web/data/profiles.json", "webTS/data/profiles.json"];
const BOT = "github-actions[bot]";

/**
 * The path to publish. last: for each path its latest commit, { author, date (ISO) }, or null.
 * A copy counts only if a person wrote it last (else it is what the CI published), and only if newer than the source.
 */
export function newest(last) {
  let best = SOURCE;
  for (const path of COPIES) {
    const c = last[path];
    if (c && c.author !== BOT && Date.parse(c.date) > Date.parse(last[best]?.date ?? 0)) best = path;
  }
  return best;
}

/** True when the text is a file of profiles: an object of objects. */
export function isProfiles(text) {
  try {
    const all = JSON.parse(text);
    return !!all && !Array.isArray(all) && Object.keys(all).length > 0 && Object.values(all).every((p) => p && typeof p === "object" && typeof p.settings === "object");
  } catch { return false; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const last = {};
  for (const path of [SOURCE, ...COPIES]) {
    const out = execFileSync("gh", ["api", `repos/${process.env.GITHUB_REPOSITORY}/commits?path=${path}&sha=main&per_page=1`], { encoding: "utf8" });
    const c = JSON.parse(out)[0]?.commit;
    last[path] = c ? { author: c.author.name, date: c.committer.date } : null;
  }
  const path = newest(last);
  if (path === SOURCE) console.log("profiles.json: the source is the newest");
  else {
    const text = readFileSync(path, "utf8");
    if (isProfiles(text)) { writeFileSync(SOURCE, text); console.log(`profiles.json: ${path} is newer, copied into ${SOURCE}`); }
    else console.log(`::warning::${path} was changed by hand but is not a valid file of profiles: the source is published`);
  }
}
