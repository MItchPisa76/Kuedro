// Which browser tests a push needs: the quick ones for a change that is only graphics, else all of them.
// Used by .github/workflows/web.yml; when in doubt the answer is always "completi" (the whole suite).
//
//   node scripts/test-scope.mjs < changed-files.txt     prints "rapidi" or "completi"
//   COMMIT_MSG="..."                                     the commit message: [completi] forces the whole suite,
//                                                        [grafica] also counts the .html pages as graphics
//   node scripts/test-scope.mjs --sections               the quick sections (for the WebGL game)
//   node scripts/test-scope.mjs --sections webts         the quick sections for /webTS

/** Quick browser test sections: the game opens on a phone and on a desktop, the screen layout, the viewers. */
export const QUICK = {
  webgl: ["telefono-gesti", "tastiera", "profili", "viewer"],
  webts: ["telefono-gesti", "viewer"],
};

/** A file that changes only how the game looks: styles, images, docs. */
const GRAPHIC = [
  /^web-src\/css\//,
  /^web-src\/textures\//,
  /\.(png|jpe?g|gif|svg|webp|ico)$/i,
  /\.md$/i,
];
/** With [grafica] in the commit message the pages' markup counts too (no code: src/, webts/, tests/ ...). */
const GRAPHIC_HTML = /^web-src\/[^/]+\.html$/;
/** Copies published by the CI itself: never a reason to test. */
const PUBLISHED = /^(web|web_test|webTS|build|buildTS|db|stats|viewer|viewerTS)\//;

/**
 * "rapidi" when every changed file of the game is graphics, else "completi".
 * @param {string[]} files changed paths, from the repository root
 * @param {string} message commit message
 */
export function testScope(files, message = "") {
  if (/\[completi\]/i.test(message)) return "completi";
  const html = /\[grafica\]/i.test(message);
  const relevant = files.map((f) => f.trim()).filter((f) => f && !PUBLISHED.test(f));
  if (!relevant.length) return "completi";
  const graphic = (f) => GRAPHIC.some((r) => r.test(f)) || (html && GRAPHIC_HTML.test(f));
  return relevant.every(graphic) ? "rapidi" : "completi";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args[0] === "--sections") {
    console.log(QUICK[args[1] === "webts" ? "webts" : "webgl"].join(" "));
  } else {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    console.log(testScope(input.split("\n"), process.env.COMMIT_MSG || ""));
  }
}
