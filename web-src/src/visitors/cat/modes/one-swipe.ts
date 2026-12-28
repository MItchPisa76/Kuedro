// One blow, up to five pieces.
import type { VisitorMode } from "../../../visitor.js";
import { msg } from "../../../i18n.js";

export const oneSwipe: VisitorMode = {
  id: "zampata",
  label: msg("Una zampata"),
  title: msg("Sposta fino a 5 pezzi in un colpo"),
  *visit(cat) {
    yield* cat.swipe(5);
  },
};
