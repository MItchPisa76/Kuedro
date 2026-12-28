// Every piece at once, then it plays with them until they are back in the figure.
import type { VisitorMode } from "../../../visitor.js";
import { msg } from "../../../i18n.js";

export const allOut: VisitorMode = {
  id: "tutto",
  label: msg("Scombussola tutto"),
  title: msg("Butta fuori tutti i pezzi, poi ci gioca finché non rientrano"),
  *visit(cat) {
    yield* cat.swipe(Infinity);
    yield* cat.play();
  },
};
