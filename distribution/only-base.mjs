// The base game without its extensions (the bundles of levels): node only-base.mjs [folder]
// Takes the bundles out of the three files of the folder, in a copy made to package (distribute.yml of Kuedro_private), never here.
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readSources } from "./dress.mjs";
import { onlyBase } from "./rules.mjs";

export async function keepOnlyBase(folder) {
  const { game, distribution, offers } = onlyBase(await readSources(folder));
  for (const [name, data] of Object.entries({ game, distribution, offers })) await writeFile(join(folder, name + ".json"), JSON.stringify(data, null, 2) + "\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error("Uso: node only-base.mjs <copia della cartella distribution>");
  await keepOnlyBase(process.argv[2]);
  console.log("Solo il gioco base, senza estensioni.");
}
