// Copies (and overwrites) the files the game needs into dist/, ready for any static hosting (GitHub Pages, Netlify, ...).
// Also builds dist-webts/: the same game without WebGL (published at /webTS): webts/ (compiled into
// webts-js/ by npm run compile) is added, its 2D canvas renderer in place of three.js's WebGLRenderer.
// Every link to a script, the style sheet and the data gets ?v=<hash of the files>, so a browser never mixes
// a new page with old scripts it kept in its cache (GitHub Pages lets browsers keep files for 10 minutes).
import { cp, mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const PAGES = ["index.html", "viewer.html", "pezzi.html", "privacy.html"];
const FILES = [...PAGES, "css", "js", "vendor", "textures", "data"];
/** The files of a folder and of the ones in it (js/app/), as paths from here. */
const list = async (dir) => (await readdir(here + dir, { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile()).map((f) => (f.parentPath + "/" + f.name).slice(here.length));

await build("dist/", false);
await build("dist-webts/", true);
// pages with their own addresses, next to the game: /build and /buildTS (new figures), /db (the
// database), /stats and /statsTS (the charts of the searches), /viewer and /viewerTS (the solutions: src/old-address.ts sends there who opens viewer.html). Only the
// page is there, its scripts and styles are the ones of /web and /webTS
await buildPage("build.html", "build", "web", "dist/");
await buildPage("build.html", "buildTS", "webTS", "dist-webts/");
await buildPage("db.html", "db", "web", "dist/");
await buildPage("stats.html", "stats", "web", "dist/");
await buildPage("stats.html", "statsTS", "webTS", "dist-webts/");
await buildAdmin("admin", "web", "dist/");
await buildAdmin("adminTS", "webTS", "dist-webts/");
await buildPage("viewer.html", "viewer", "web", "dist/");
await buildPage("viewer.html", "viewerTS", "webTS", "dist-webts/");

/** A page as dist-build/<name>/index.html, using the copy of the game published at /<game> (built in `from`). */
async function buildPage(page, name, game, from) {
  // the same ?v= as the game's own pages
  const v = /\?v=(\w+)/.exec(await readFile(here + from + "index.html", "utf8"))[1];
  const html = (await readFile(here + page, "utf8"))
    .replace(/(href|src)="((?:css|js)\/[^"?]+)"/g, `$1="../${game}/$2?v=${v}"`)
    .replace(/href="(textures\/[^"]+)"/g, `href="../${game}/$1"`)
    .replace('href="index.html"', `href="../${game}/"`)
    .replace(/href="(stats|db)\.html"/g, 'href="../$1/"')
    .replace(/href="(pezzi|privacy)\.html"/g, `href="../${game}/$1.html"`);
  await mkdir(here + "dist-build/" + name, { recursive: true });
  await writeFile(here + "dist-build/" + name + "/index.html", html);
  console.log(`Built dist-build/${name}/ on /${game} (version ${v})`);
}

/**
 * The admin version, /admin and /adminTS: the game's own page as built in `from`, that says it is the admin's (data-admin,
 * app/settings.ts); <base> makes everything it asks by a relative address, also from the scripts, come from /<game>.
 */
async function buildAdmin(name, game, from) {
  const html = await readFile(here + from + "index.html", "utf8"), admin = html
    .replace(/<html ([^>]*)>/, "<html $1 data-admin>")
    .replace(/<meta charset="utf-8">/i, `$&\n  <base href="../${game}/">`)
    .replace(/(<title[^>]*>)[^<]*/, "$1Kuedro — admin");
  if (!/ data-admin>/.test(admin) || !admin.includes("<base ")) throw new Error("index.html has changed: buildAdmin does not find its places");
  await mkdir(here + "dist-build/" + name, { recursive: true });
  await writeFile(here + "dist-build/" + name + "/index.html", admin);
  console.log(`Built dist-build/${name}/ on /${game}`);
}

/** One copy of the game in `dir`; canvas = true: the version without WebGL. */
async function build(dir, canvas) {
const out = here + dir;
await mkdir(out, { recursive: true });
// type declarations (vendor/*.d.ts) are only for the TypeScript compiler
for (const f of FILES) await cp(here + f, out + f, { recursive: true, filter: (src) => !src.endsWith(".d.ts") });
await writeFile(out + ".nojekyll", "");
if (canvas) await addCanvasRenderer(out);

// version: hash of the page, styles, scripts and data
const hash = createHash("sha256");
const textFiles = [...PAGES, ...(await list("css")), ...(await list("js")), ...(await list("data")), ...(canvas ? await list("webts") : [])];
for (const f of textFiles.sort()) hash.update(f).update(await readFile(here + f));
const v = hash.digest("hex").slice(0, 10);

const rewrite = async (file, fn) => writeFile(out + file, fn(await readFile(out + file, "utf8")));
// version shown small under the logo: package.json version and build date
const pkg = JSON.parse(await readFile(here + "package.json", "utf8"));
const label = `v${pkg.version} · ${new Date().toISOString().slice(0, 10)}${canvas ? " · senza WebGL" : ""}`;
await rewrite("index.html", (s) => s.replace(/(<small id="version">)[^<]*(<\/small>)/, `$1${label}$2`));
// the version text of /webTS is longer: a shorter "work in progress" sticker beside it (.wip--short in style.css)
if (canvas) await rewrite("index.html", (s) => s.replace('class="wip"', 'class="wip wip--short"'));
for (const page of PAGES)
  await rewrite(page, (s) => s.replace(/(href|src)="((?:css|js)\/[^"?]+)"/g, `$1="$2?v=${v}"`));
const scripts = [...(await list(dir + "js")).filter((f) => f.endsWith(".js")).map((f) => f.slice(dir.length)), ...(canvas ? ["vendor/three.module.min.js"] : [])];
for (const f of scripts)
    await rewrite(f, (s) =>
      s
        .replace(/(from\s+")(\.\.?\/[^"?]+\.js)"/g, `$1$2?v=${v}"`)
        .replace(/(^import\s+")(\.\.?\/[^"?]+\.js)"/gm, `$1$2?v=${v}"`)
        .replace(/(new URL\(")(\.\.?\/[^"?]+\.js)"/g, `$1$2?v=${v}"`)
        .replace(/"((?:\.\.\/)?data\/goals\.json)"/g, `"$1?v=${v}"`));
console.log(`Built ${dir} with: ${FILES.join(", ")} (version ${v}, ${label})`);
}

/**
 * webts/ (compiled in webts-js/) put into a copy of the game: the real three.js moves to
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
    const outputText = await readFile(here + "webts-js/" + f.replace(/\.ts$/, ".js"), "utf8");
    const at = target(f);
    // a path from this file's folder (js/ or vendor/) to another file of the copy
    const rel = (dest) => (dest.split("/")[0] === at.split("/")[0] ? "./" + dest.split("/")[1] : "../" + dest);
    const code = outputText
      .replace(/(from\s+")\.\/([^"]+)\.js"/g, (m, a, name) => `${a}${rel(target(name + ".ts"))}"`)
      .replace(/(from\s+")three"/g, `$1${rel("vendor/" + FULL)}"`);
    await writeFile(out + at, code);
  }
}
