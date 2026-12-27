// A piece, a wash, another piece: until none is left in the figure.
import type { VisitorMode } from "../../../visitor.js";

export const oneByOne: VisitorMode = {
  id: "uno",
  label: "Un pezzo alla volta",
  title: "Sposta un pezzo, si ripulisce, poi ne sposta un altro, finché ce ne sono",
  *visit(cat) {
    yield* cat.arrive();
    while (cat.world.top()) {
      yield* cat.climb();
      yield* cat.swipe(1);
      if (cat.world.top()) yield* cat.climb();
      else yield* cat.down();
      yield* cat.groom(3.5);
    }
    yield* cat.leave();
  },
};
