// Copies (and overwrites) the files the game needs into dist/, ready for any static hosting (GitHub Pages, Netlify, ...).
// Also builds dist-webts/: the same game without WebGL (published at /webTS): the TypeScript in webts/ is
// compiled in, its 2D canvas renderer takes the place of three.js's WebGLRenderer (see webts/three.ts).
// Every link to a script, the style sheet and the data gets ?v=<hash of the files>, so a browser never mixes
// a new page with old scripts it kept in its cache (GitHub Pages lets browsers keep files for 10 minutes).
import { cp, mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = fileURLToPath(new URL("..", import.meta.url));
const FILES = ["index.html", "viewer.html", "pezzi.html", "css", "js", "vendor", "textures", "data"];
const list = async (dir) => (await readdir(here + dir)).map((f) => dir + "/" + f);

await build("dist/", false);
await build("dist-webts/", true);

/** One copy of the game in `dir`; canvas = true: the version without WebGL. */
async function build(dir, canvas) {
const out = here + dir;
await mkdir(out, { recursive: true });
for (const f of FILES) await cp(here + f, out + f, { recursive: true });
await writeFile(out + ".nojekyll", "");
if (canvas) await addCanvasRenderer(out);

// version: hash of the page, styles, scripts and data
const hash = createHash("sha256");
const textFiles = ["index.html", "viewer.html", "pezzi.html", ...(await list("css")), ...(await list("js")), ...(await list("data")), ...(canvas ? await list("webts") : [])];
for (const f of textFiles.sort()) hash.update(f).update(await readFile(here + f));
const v = hash.digest("hex").slice(0, 10);

const rewrite = async (file, fn) => writeFile(out + file, fn(await readFile(out + file, "utf8")));
// version shown small under the logo: package.json version and build date
const pkg = JSON.parse(await readFile(here + "package.json", "utf8"));
const label = `v${pkg.version} · ${new Date().toISOString().slice(0, 10)}${canvas ? " · senza WebGL" : ""}`;
await rewrite("index.html", (s) => s.replace(/(<small id="version">)[^<]*(<\/small>)/, `$1${label}$2`));
for (const page of ["index.html", "viewer.html", "pezzi.html"])
  await rewrite(page, (s) => s.replace(/(href|src)="((?:css|js)\/[^"?]+)"/g, `$1="$2?v=${v}"`));
const scripts = [...(await readdir(out + "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f), ...(canvas ? ["vendor/three.module.min.js"] : [])];
for (const f of scripts)
    await rewrite(f, (s) =>
      s
        .replace(/(from\s+")(\.\.?\/[^"?]+\.js)"/g, `$1$2?v=${v}"`)
        .replace(/(^import\s+")(\.\.?\/[^"?]+\.js)"/gm, `$1$2?v=${v}"`)
        .replace(/(new URL\(")(\.\/[^"?]+\.js)"/g, `$1$2?v=${v}"`)
        .replace(/"data\/goals\.json"/g, `"data/goals.json?v=${v}"`));
console.log(`Built ${dir} with: ${FILES.join(", ")} (version ${v}, ${label})`);
}

/**
 * The TypeScript of webts/ compiled into a copy of the game: the real three.js moves to
 * vendor/three-full.module.min.js, webts/three.ts takes its place (three.js with the canvas renderer as
 * WebGLRenderer), the renderer goes into js/, and webts/webgl-check.ts replaces js/webgl-check.js.
 */
async function addCanvasRenderer(out) {
  const FULL = "three-full.module.min.js";
  await cp(here + "vendor/three.module.min.js", out + "vendor/" + FULL);
  const place = { "three.ts": "vendor/three.module.min.js", "webgl-check.ts": "js/webgl-check.js" };
  const files = (await readdir(here + "webts")).filter((f) => f.endsWith(".ts"));
  const target = (f) => place[f] || "js/" + f.replace(/\.ts$/, ".js");
  for (const f of files) {
    const src = await readFile(here + "webts/" + f, "utf8");
    const { outputText } = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }, fileName: f });
    const at = target(f);
    // a path from this file's folder (js/ or vendor/) to another file of the copy
    const rel = (dest) => (dest.split("/")[0] === at.split("/")[0] ? "./" + dest.split("/")[1] : "../" + dest);
    const code = outputText
      .replace(/(from\s+")\.\/([^"]+)\.js"/g, (m, a, name) => `${a}${rel(target(name + ".ts"))}"`)
      .replace(/(from\s+")three"/g, `$1${rel("vendor/" + FULL)}"`);
    await writeFile(out + at, code);
  }
}
