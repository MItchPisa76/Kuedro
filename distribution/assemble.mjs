// The game for the other platforms, one folder each: node assemble.mjs <web-src built> <new folder>  ->  <new folder>/itch, ...
// game-distribution-template then checks and packages them (workflow distribute.yml of Kuedro_private, build: <folder>/{platform}).
// On the site a browser without WebGL goes from web/ to ../webTS/. A package has nothing above its folder, so the version
// without WebGL (dist-webts/) goes inside, in canvas2d/, and only here the game looks for it there. It is not called webTS: in
// a folder with that name the game also looks for the other pages of the site, such as /viewerTS.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dress, readSources } from "./dress.mjs";
import { PLATFORMS } from "./rules.mjs";

export async function assemble(source, out, { sources } = {}) {
  sources ??= await readSources();
  const version = JSON.parse(await readFile(join(source, "package.json"), "utf8")).version;
  await mkdir(out); // stops if it is there
  const made = [];
  for (const { id, site } of PLATFORMS) {
    if (site || !sources.distribution.platforms[id]?.enabled) continue;
    const to = join(out, id);
    await cp(join(source, "dist"), to, { recursive: true });
    await cp(join(source, "dist-webts"), join(to, "canvas2d"), { recursive: true });
    const check = join(to, "js/webgl-check.js"), parts = (await readFile(check, "utf8")).split('"../webTS/"');
    if (parts.length !== 2) throw new Error("js/webgl-check.js è cambiato: aggiornare distribution/assemble.mjs.");
    await writeFile(check, parts.join('"canvas2d/"'));
    made.push({ id, offers: await dress(to, id, { sources, inner: ["canvas2d"], version }) });
  }
  return made;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [source, out] = process.argv.slice(2);
  if (!source || !out) throw new Error("Uso: node assemble.mjs <web-src già costruito> <cartella nuova>");
  for (const { id, offers } of await assemble(source, out)) console.log(`${id}: pronto${offers ? ", con pubblicità, codici o pacchetti" : ""}`);
}
