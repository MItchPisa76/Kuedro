// Copies (and overwrites) the files the game needs into dist/, ready for any static hosting (GitHub Pages, Netlify, ...).
// Every link to a script, the style sheet and the data gets ?v=<hash of the files>, so a browser never mixes
// a new page with old scripts it kept in its cache (GitHub Pages lets browsers keep files for 10 minutes).
import { cp, mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const out = here + "dist/";
const FILES = ["index.html", "viewer.html", "pezzi.html", "css", "js", "vendor", "textures", "data"];

await mkdir(out, { recursive: true });
for (const f of FILES) await cp(here + f, out + f, { recursive: true });
await writeFile(out + ".nojekyll", "");

// version: hash of the page, styles, scripts and data
const hash = createHash("sha256");
const list = async (dir) => (await readdir(here + dir)).map((f) => dir + "/" + f);
const textFiles = ["index.html", "viewer.html", "pezzi.html", ...(await list("css")), ...(await list("js")), ...(await list("data"))];
for (const f of textFiles.sort()) hash.update(f).update(await readFile(here + f));
const v = hash.digest("hex").slice(0, 10);

const rewrite = async (file, fn) => writeFile(out + file, fn(await readFile(out + file, "utf8")));
for (const page of ["index.html", "viewer.html", "pezzi.html"])
  await rewrite(page, (s) => s.replace(/(href|src)="((?:css|js)\/[^"?]+)"/g, `$1="$2?v=${v}"`));
for (const f of await readdir(out + "js"))
  if (f.endsWith(".js"))
    await rewrite("js/" + f, (s) =>
      s
        .replace(/(from\s+")(\.\.?\/[^"?]+\.js)"/g, `$1$2?v=${v}"`)
        .replace(/(^import\s+")(\.\.?\/[^"?]+\.js)"/gm, `$1$2?v=${v}"`)
        .replace(/(new URL\(")(\.\/[^"?]+\.js)"/g, `$1$2?v=${v}"`)
        .replace(/"data\/goals\.json"/g, `"data/goals.json?v=${v}"`));
console.log(`Built dist/ with: ${FILES.join(", ")} (version ${v})`);
