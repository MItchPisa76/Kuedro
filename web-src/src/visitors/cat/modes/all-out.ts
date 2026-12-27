// Every piece at once, then it plays with them until they are back in the figure.
import type { VisitorMode } from "../../../visitor.js";

export const allOut: VisitorMode = {
  id: "tutto",
  label: "Scombussola tutto",
  title: "Butta fuori tutti i pezzi, poi ci gioca finché non rientrano",
  *visit(cat) {
    yield* cat.arrive();
    yield* cat.swipe(Infinity);
    yield* cat.play();
    yield* cat.leave();
  },
};
