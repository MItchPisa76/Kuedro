// The figure of a search in 3D, for the page /stats: whole, or with the pieces of one combination of the search in their
// places and the rest see-through. The page says when; which pieces they are comes from figure-search.ts.
import { createPlacedPieces } from "./placed-pieces.js";
import { RED, S, createStage } from "./view3d.js";
import type { Cell } from "./game.js";
import type { Piece } from "./figure-search.js";

/** onLost: as in createStage. */
export function createFigureView(canvas: HTMLCanvasElement, onLost: (lost: boolean) => void) {
  const stage = createStage(canvas, { inPage: true, onLost }), { THREE } = stage;
  const pieces = createPlacedPieces(stage), whole = new THREE.Group();
  stage.scene.add(whole);
  return {
    /** Another figure, whole. */
    open(cells: Cell[]): void {
      stage.dispose(whole.children);
      whole.clear();
      pieces.open(cells);
      for (const c of cells) { // a cube for each cell, as in /build
        const { group } = stage.piece([[0, 0, 0]], RED, c[0] * 7 + c[1] * 31 + c[2] * 13 + 1);
        group.position.set(c[0] * S, c[1] * S, c[2] * S);
        whole.add(group);
      }
      const size = [0, 1, 2].map((axis) => Math.max(...cells.map((c) => c[axis])) + 1);
      for (const g of [whole, pieces.root]) g.position.set(-(size[0] - 1) * S / 2, S / 2, -(size[2] - 1) * S / 2);
      stage.frame(Math.hypot(...size) * S / 2, size[1] * S / 2);
      this.show(null);
    },
    /** The pieces of a combination, see-through after the first `fixed`; null: the whole figure. */
    show(placed: Piece[] | null, fixed = placed?.length ?? 0): void {
      whole.visible = !placed;
      pieces.root.visible = !!placed;
      pieces.place(placed ?? [], fixed);
      stage.render();
    },
  };
}
export type FigureView = ReturnType<typeof createFigureView>;
