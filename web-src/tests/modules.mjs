// The parts of the game: which files each one has and which browser sections (tests/e2e/) try it. A change runs
// only the sections of the parts it touches (scripts/test-scope.mjs, `npm run test:changed`, the CI); the logic
// tests (*.test.mjs) are found by themselves, from what each one imports.
// Every file of the game is in one module only, and a module has at least a section for each page that uses it:
// tests/scope.test.mjs checks both. A file in no module runs everything.
//
//   files       paths from web-src/; a folder ends with /
//   sections    the browser sections, or ALL
//   panels      the <section id> of index.html that are of this part (the rest of the page is of «partita»)
//   everything  the logic tests too, all of them
//   webts       the sections for the version without WebGL, if not the same
//   webtsOnly   only in the version without WebGL

export const ALL = "all";
/** The sections that open the game (index.html). */
export const GAME = ["telefono-gesti", "telefono", "quadrato", "jolly", "tastiera", "annulla", "volo", "mouse", "assi", "stick", "impostazioni", "foto", "sfida",
  "profili", "aiuto-misto", "aiuto-ricerca", "aiuto-massimo", "vuoti", "cronometro", "foto-livelli", "foto-angoli", "foto-strati", "fonti", "serigrafia", "opzioni-figura", "costruisci", "seleziona", "pannelli", "tag", "gatto", "gatto-resta", "about", "accesso", "lingue", "privacy", "statistiche", "tasti", "offerte"];
/** For a change of looks only: the game opens on a phone and on a desktop, the layout of the screen, the viewers. */
export const QUICK = ["telefono-gesti", "tastiera", "profili", "viewer"], QUICK_WEBTS = ["telefono-gesti", "viewer"];
/** The pages, by their script, and the sections that open each one. */
export const PAGES = {
  "src/app.ts": GAME,
  "src/build.ts": ["costruisci", "seleziona", "pannelli", "tag", "fonti", "serigrafia", "accesso"],
  "src/viewer.ts": ["viewer"],
  "src/pezzi.ts": ["viewer"],
  "src/embed.ts": ["viewer"],
  "src/db-page.ts": ["database", "accesso"],
  "src/stats-page.ts": ["grafici", "accesso"],
  "src/privacy-page.ts": ["privacy", "statistiche"],
};

const app = (...names) => names.map((n) => `src/app/${n}.ts`);
const src = (...names) => names.map((n) => `src/${n}.ts`);

export const MODULES = [
  // ---- used by everything
  { name: "comune", files: [...src("game", "level-data", "dom", "db", "webgl-check"), "data/goals.json", "vendor/", "tsconfig.json", "package.json", "package-lock.json",
    "scripts/compile.mjs", "scripts/build.mjs", "scripts/serve.mjs", "tests/e2e.mjs", "tests/e2e/harness.mjs", "tests/fake-db.mjs"], sections: ALL, everything: true },
  { name: "legno e luce", files: src("material", "light"), sections: ALL },

  // ---- the game
  { name: "partita", files: ["index.html", ...src("app"), ...app("links", "state", "looks", "settings", "current-game", "ui", "scene", "camera", "views", "piece-look", "progress",
    "frame", "session", "test-hooks")], sections: GAME },
  { name: "pezzi in 3D", files: app("piece-view", "thumbs"), sections: ["telefono", "quadrato", "jolly", "volo", "mouse", "annulla", "vuoti", "serigrafia", "sfida"] },
  { name: "pezzo scelto e vassoio", files: app("selection"), sections: ["telefono", "jolly", "tastiera", "mouse", "annulla", "volo", "vuoti"] },
  { name: "comandi e gesti", files: app("controls", "moves", "keyboard", "canvas-pointer", "gesture-options", "arrows", "zones", "move-follow", "turn-follow", "drag", "axis-moves"),
    sections: ["telefono-gesti", "telefono", "tastiera", "mouse", "assi", "annulla", "profili"] },
  { name: "tasti", files: [...app("keys-panel"), ...src("keys")], sections: ["tasti", "tastiera", "assi", "annulla"] },
  { name: "annulla", files: [...app("undo"), ...src("history")], sections: ["annulla"] },
  { name: "aiuto", files: [...app("hints", "hint-limit"), ...src("hint-places")], sections: ["telefono", "quadrato", "aiuto-misto", "aiuto-ricerca", "aiuto-massimo", "vuoti", "impostazioni"] },
  { name: "pezzo lasciato", files: [...app("put-down"), ...src("reactions")], sections: ["vuoti", "aiuto-misto", "aiuto-ricerca", "serigrafia", "impostazioni", "gatto"] },
  { name: "plugin", files: [...app("plugins-panel"), ...src("plugin", "plugins")], sections: ["gatto", "gatto-resta", "stick"] },
  { name: "due stick", files: [...app("sticks"), ...src("sticks")], sections: ["stick"] },
  { name: "gatto", files: [...app("visitor", "visitor-places"), ...src("visitor"), "src/visitors/"], sections: ["gatto", "gatto-resta"] },
  { name: "statistiche", files: [...app("play-stats", "consent-bar"), ...src("play-log", "consent", "analytics")], sections: ["statistiche", "privacy", "cronometro"] },
  { name: "about", files: app("about"), sections: ["about", "tastiera"] },
  { name: "lingue", files: [...app("language"), ...src("i18n", "languages"), "src/lang/"], sections: ["lingue", "tastiera", "costruisci", "viewer", "grafici", "database", "privacy"] },
  { name: "privacy", files: ["privacy.html", "css/privacy.css", "src/privacy-page.ts", "src/privacy/"], sections: ["privacy"] },
  { name: "festa", files: [...app("party"), ...src("celebrate")], sections: ["telefono", "annulla", "vuoti"] },
  { name: "conteggio soluzioni", files: [...app("solution-count"), ...src("count-worker", "solver")],
    sections: ["quadrato", "sfida", "aiuto-misto", "aiuto-ricerca", "vuoti", "foto", "foto-angoli", "costruisci", "seleziona"] },
  { name: "schermo", files: app("screen-options", "holes", "overlap"), sections: ["profili", "vuoti", "impostazioni", "mouse", "annulla"] },
  { name: "soluzione da giocare", files: app("challenge", "restart", "next-game"), panels: ["previewPanel"],
    sections: ["quadrato", "sfida", "cronometro", "profili", "telefono", "annulla", "volo", "vuoti", "foto", "foto-angoli"] },
  { name: "cronometro", files: [...app("timer"), ...src("stopwatch")], sections: ["cronometro"] },
  { name: "impostazioni", files: app("settings-panel", "colors"), panels: ["settingsPanel"],
    sections: ["impostazioni", "profili", "opzioni-figura", "quadrato", "vuoti", "serigrafia", "tag", "fonti"] },
  { name: "profili", files: [...app("profiles-panel"), ...src("profiles", "profiles-db"), "data/profiles.json"], sections: ["profili", "opzioni-figura", "impostazioni"] },
  { name: "accesso", files: [...src("auth", "gate", "login-buttons"), "css/auth.css"], sections: ["accesso", "profili", "costruisci", "database", "grafici", "viewer"] },
  { name: "opzioni di una figura", files: [...app("figure-options"), ...src("level-options")], sections: ["grafici", "opzioni-figura", "profili", "fonti", "viewer"] },
  { name: "foto", files: [...app("photo-import"), ...src("photo")], panels: ["photoPanel"], sections: ["foto", "foto-livelli", "foto-angoli", "foto-strati", "quadrato"] },

  { name: "offerte", files: [...app("distribution", "offer-window", "bundles", "ads"), "src/distribution/"], sections: ["offerte", "costruisci"] },

  // ---- figures, tables, tags
  { name: "menu delle figure", files: app("goal-menu"), panels: ["goalPanel"], sections: ["telefono-gesti", "telefono", "quadrato", "sfida", "profili", "tag", "fonti"] },
  { name: "difficoltà", files: [...app("difficulty-badges"), ...src("difficulty", "player-sim", "sim-worker", "play-times")], sections: ["sfida", "tag", "impostazioni"] },
  { name: "tabelle delle figure", files: src("goal-sources", "goal-names", "solutions-db", "solution-counts", "search-coverage"),
    sections: ["quadrato", "sfida", "profili", "fonti", "opzioni-figura", "tag", "costruisci", "seleziona", "viewer", "grafici"] },
  { name: "figure del giocatore", files: src("figures", "shared-figures"), sections: ["costruisci", "seleziona", "tag", "fonti", "serigrafia", "opzioni-figura", "sfida", "viewer", "grafici"] },
  { name: "tag", files: src("tags", "build-tags"), sections: ["tag", "costruisci", "seleziona"] },
  { name: "disegni e immagini", files: src("face-print", "print-images"), sections: ["serigrafia", "costruisci", "seleziona", "impostazioni", "viewer", "grafici"] },
  { name: "serigrafia", files: [...app("figure-print"), ...src("print-decals", "print-box", "print-editor", "print-picture", "viewer-print")],
    sections: ["serigrafia", "costruisci", "seleziona", "impostazioni", "viewer"] },

  // ---- the other pages
  { name: "crea una figura", files: ["build.html", "css/build.css", ...src("build", "build-goal", "save-plan")], sections: ["costruisci", "seleziona", "pannelli", "tag", "fonti", "serigrafia"] },
  { name: "ricerca delle soluzioni", files: src("solutions-search", "cover-search", "figure-search", "search-worker", "search-view", "placed-pieces", "solution-tally", "jolly-shapes"),
    sections: ["costruisci", "seleziona", "sfida", "grafici", "viewer"] },
  { name: "palco dei viewer", files: ["css/viewer.css", ...src("view3d")], sections: ["viewer", "grafici", "costruisci", "seleziona", "pannelli"] },
  { name: "viewer", files: ["viewer.html", "pezzi.html", ...src("viewer", "pezzi", "embed", "panel-tabs", "piece-colors")], sections: ["viewer", "pannelli"] },
  { name: "indirizzi di prima", files: src("old-address"), sections: ["accesso", "viewer", "profili"] },
  { name: "database", files: ["db.html", ...src("db-page", "db-tables", "column-filters")], sections: ["database"] },
  { name: "grafici", files: ["stats.html", "css/stats.css", ...src("stats-page", "charts", "search-stats", "doubles", "original-solutions", "figure-box", "figure-view", "range-explorer", "jolly-box", "jolly-solutions")], sections: ["grafici"] },
  { name: "stile di database e grafici", files: ["css/db.css", "tests/sqlite-server.mjs"], sections: ["database", "grafici"] },

  // ---- looks, tools
  { name: "aspetto", files: ["css/style.css", "textures/"], sections: QUICK, webts: QUICK_WEBTS },
  { name: "senza WebGL", files: ["webts/"], sections: ALL, webtsOnly: true },
  { name: "strumenti", files: ["scripts/test-scope.mjs", "scripts/test-changed.mjs", "scripts/ci-scope.sh", "scripts/keep-profiles.mjs", "scripts/add-goal.mjs", "scripts/import-goals.mjs", "tests/modules.mjs", ".gitignore"],
    sections: [] },
];

/** The module a file is of (path from web-src/), or undefined. */
export const moduleOf = (file) => MODULES.find((m) => m.files.some((f) => (f.endsWith("/") ? file.startsWith(f) : f === file)));
