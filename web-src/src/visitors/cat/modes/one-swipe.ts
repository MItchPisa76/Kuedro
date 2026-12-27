// One blow, up to five pieces.
import type { VisitorMode } from "../../../visitor.js";

export const oneSwipe: VisitorMode = {
  id: "zampata",
  label: "Una zampata",
  title: "Sposta fino a 5 pezzi in un colpo",
  *visit(cat) {
    yield* cat.arrive();
    yield* cat.swipe(5);
  },
};
