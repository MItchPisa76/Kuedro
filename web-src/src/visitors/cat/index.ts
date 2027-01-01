// The cat. To add a mode: a file in modes/ with a VisitorMode, and its name in `modes` below. Its button in ⚙, the address
// (?catMode=id), «A caso», the profiles and the test that plays every mode to its end come by themselves.
import type { VisitorPlugin } from "../../visitor.js";
import { msg } from "../../i18n.js";
import { createCat } from "./model.js";
import { oneSwipe } from "./modes/one-swipe.js";
import { oneByOne } from "./modes/one-by-one.js";
import { allOut } from "./modes/all-out.js";

export const cat = {
  id: "gatto",
  name: msg("Gatto"), icon: "🐈",
  about: msg("Se non fai nessuna mossa per un po' arriva un gatto e sposta i pezzi messi, mai quelli fissi; ↶ li rimette a posto"),
  settings: { on: "cat", after: "catAfter", mode: "catMode", stays: "catStays", permanent: "catPermanent" },
  modes: [oneSwipe, oneByOne, allOut],
  body: createCat,
  reactions: { scratch: "scratch", hit: "cat", play: "play" },
  says: {
    hit: msg("Miao! Il gatto scombussola i pezzi. Tocca il gatto: scappa e la figura torna com'era."),
    hitForGood: msg("Miao! Il gatto scombussola i pezzi. Tocca il gatto per scacciarlo; con ↶ i pezzi tornano a posto."),
    putBack: msg("Via! Il gatto è scappato e la figura torna com'era."),
    hiss: msg("Fffff! Il gatto soffia."),
  },
} as const satisfies VisitorPlugin;
