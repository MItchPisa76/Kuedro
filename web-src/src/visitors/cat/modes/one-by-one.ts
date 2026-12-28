// A piece, a wash or a nap, another piece: until none is left in the figure.
import type { VisitorMode } from "../../../visitor.js";
import { msg } from "../../../i18n.js";

export const oneByOne: VisitorMode = {
  id: "uno",
  label: msg("Un pezzo alla volta"),
  title: msg("Annusa un pezzo, lo raspa, poi lo toglie o lo sposta; si lava o riposa e passa a un altro"),
  *visit(cat) {
    while (yield* cat.swipe(1)) yield* cat.pause();
  },
};
