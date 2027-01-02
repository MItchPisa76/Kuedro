// Gives a built copy of the game what it needs on a platform: node dress.mjs <folder> <platform>
// Writes distribution-config.json, offers.json and host.js beside index.html, and tells the page to read them
// (data-distribution). With nothing turned on for that platform the folder is the game exactly as it was built.
// A folder dressed before can be dressed again: what it had is taken off first.
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CATALOG, PLATFORMS, offersFor } from "./rules.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
/** The three files the editor writes and, when they come from the catalogue, the ads of each platform. */
export const readSources = async (folder = here) => {
  const [game, distribution, offers] = await Promise.all(["game.json", "distribution.json", "offers.json"].map((f) => json(join(folder, f))));
  if (offers.adsFrom !== CATALOG) return { game, distribution, offers };
  const ads = {};
  for (const { id, ownAds } of PLATFORMS) if (ownAds) ads[id] = await json(join(folder, "ads", id + ".json")).catch((e) => { if (e.code !== "ENOENT") throw e; });
  return { game, distribution, offers, ads };
};

/** Takes off what an earlier dress() gave. */
async function undress(folder, pages) {
  for (const f of ["distribution-config.json", "offers.json", "host.js"]) await rm(join(folder, f), { force: true });
  for (const page of pages) {
    const html = await readFile(page, "utf8"), plain = html.replace(/<html data-distribution="[^"]*"/, "<html");
    if (plain !== html) await writeFile(page, plain);
  }
}

/** Tells a page where its files are, from the page: "./", or "../" for a copy of the game in a folder inside. */
export async function markPage(page, folder) {
  const html = await readFile(page, "utf8");
  const marked = html.replace(/<html(?=[\s>])/, `<html data-distribution="${folder}"`);
  if (marked === html) throw new Error(`${page}: manca <html>`);
  await writeFile(page, marked);
}

/** `inner`: folders inside with a copy of the game of their own. Returns whether anything was on. */
export async function dress(folder, platform, { sources, inner = [], version = "dev" } = {}) {
  sources ??= await readSources();
  const { needed, modules, offers } = offersFor(platform, sources);
  await undress(folder, ["", ...inner].map((f) => join(folder, f, "index.html")));
  if (!needed) return false;
  // the game itself says whether the figures are good: 64 cubes, a code it can read
  const figures = [...(offers.base?.figures ?? []), ...offers.bundles.flatMap((b) => b.figures)];
  if (figures.length) {
    const { decodeFigure, CUBES } = await import(pathToFileURL(resolve(folder, "js/figures.js")).href);
    for (const f of figures) if (decodeFigure(f.code)?.length !== CUBES) throw new Error(`La figura «${f.title}» non ha ${CUBES} cubi`);
  }
  const choice = sources.distribution.platforms[platform];
  // the same form the template writes, over this one, when it packages
  const config = { schemaVersion: 2, gameId: sources.game.id, platform, version, preset: choice.preset, storage: choice.storage, packages: choice.packages, modules, languages: [] };
  await writeFile(join(folder, "distribution-config.json"), JSON.stringify(config, null, 2) + "\n");
  await writeFile(join(folder, "offers.json"), JSON.stringify(offers) + "\n");
  if (modules.ads) await cp(join(here, "hosts", platform + ".js"), join(folder, "host.js"));
  await markPage(join(folder, "index.html"), "./");
  for (const f of inner) await markPage(join(folder, f, "index.html"), "../");
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [folder, platform] = process.argv.slice(2);
  if (!folder || !platform) throw new Error("Uso: node dress.mjs <cartella del gioco> <piattaforma>");
  console.log(`${platform}: ${(await dress(folder, platform)) ? "pubblicità, codici e pacchetti aggiunti" : "niente di acceso, il gioco è quello di sempre"} (${folder})`);
}
