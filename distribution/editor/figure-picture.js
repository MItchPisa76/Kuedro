// A small picture of a figure, from its code: its cubes seen from a corner, y up as in the game. Drawn flat, without three.js,
// because the list may have hundreds of them; each is made once, and only when it comes into view.
import { decodeFigure } from "../../web/js/figures.js";

const SIZE = 104, EDGE = 4, W = Math.cos(Math.PI / 6); // px, twice the size on the page; W, H: half the top of a cube, as seen
const H = 0.5, LINE = "#6b4a28";
// the three faces one can see: the colour, and the corners from the middle of the cube as seen (x right, y down)
const FACES = [
  { to: [0, 1, 0], color: "#ecc795", at: [[0, -1], [W, -H], [0, 0], [-W, -H]] },
  { to: [0, 0, 1], color: "#cf9f67", at: [[-W, -H], [0, 0], [0, 1], [-W, H]] },
  { to: [1, 0, 0], color: "#a97a48", at: [[0, 0], [W, -H], [W, H], [0, 1]] },
];
const seen = ([x, y, z]) => [(x - z) * W, (x + z) * H - y];

function draw(code) {
  const cells = decodeFigure(code);
  if (!cells) return "";
  const full = new Set(cells.map(String)), middles = cells.map(seen), side = (i) => middles.map((m) => m[i]);
  const left = Math.min(...side(0)) - W, right = Math.max(...side(0)) + W, top = Math.min(...side(1)) - 1, bottom = Math.max(...side(1)) + 1;
  const k = (SIZE - 2 * EDGE) / Math.max(right - left, bottom - top);
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }), g = canvas.getContext("2d");
  Object.assign(g, { strokeStyle: LINE, lineWidth: 1.5, lineJoin: "round" });
  const px = (x) => SIZE / 2 + (x - (left + right) / 2) * k, py = (y) => SIZE / 2 + (y - (top + bottom) / 2) * k;
  // the far cubes first: the near ones cover them
  for (const c of [...cells].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2])) {
    const [x, y] = seen(c);
    for (const f of FACES) {
      if (full.has(String(c.map((v, i) => v + f.to[i])))) continue;
      g.beginPath();
      for (const [dx, dy] of f.at) g.lineTo(px(x + dx), py(y + dy));
      g.closePath();
      g.fillStyle = f.color;
      g.fill();
      g.stroke();
    }
  }
  return canvas.toDataURL();
}

const made = new Map(); // code -> the picture
const near = new IntersectionObserver((list) => {
  for (const { target, isIntersecting } of list) if (isIntersecting) { near.unobserve(target); fill(target); }
}, { rootMargin: "200px" });
function fill(img) {
  const { code } = img.dataset;
  if (!made.has(code)) made.set(code, draw(code));
  const src = made.get(code);
  if (src) img.src = src;
}
/** The picture of this figure; the title beside it says what it is. */
export function figurePicture(code) {
  const img = Object.assign(document.createElement("img"), { className: "figure", alt: "", width: SIZE / 2, height: SIZE / 2 });
  img.dataset.code = code;
  if (made.has(code)) fill(img); else near.observe(img);
  return img;
}
