// Kuedro: the game in the browser, on top of game.ts. Each part is a module of app/; they are loaded in this order,
// and each may import only the ones before it. A call to one that comes later goes through app/links.ts, what
// several of them change is in app/state.ts. Which browser tests go with each: tests/modules.mjs.
import "./old-address.js"; // before all: ?admin=1 has its own page
import "./webgl-check.js"; // stops here with a message if there is no WebGL
import "./app/language.js"; // the texts of the page and of the modules below
import "./app/distribution.js"; // what goes with a distributed copy: ads, codes, bundles
import "./app/looks.js";
import "./app/settings.js";
import "./app/current-game.js";
import "./app/ui.js";
import "./app/scene.js";
import "./app/camera.js";
import "./app/party.js";
import "./app/piece-look.js";
import "./app/figure-print.js";
import "./app/piece-view.js";
import "./app/views.js";
import "./app/thumbs.js";
import "./app/controls.js";
import "./app/selection.js";
import "./app/difficulty-badges.js";
import "./app/offer-window.js";
import "./app/bundles.js";
import "./app/goal-menu.js";
import "./app/restart.js";
import "./app/challenge.js";
import "./app/next-game.js";
import "./app/colors.js";
import "./app/plugins-panel.js";
import "./app/keys-panel.js";
import "./app/hint-limit.js";
import "./app/settings-panel.js";
import "./app/profiles-panel.js";
import "./app/figure-options.js";
import "./app/photo-import.js";
import "./app/solution-count.js";
import "./app/progress.js";
import "./app/holes.js";
import "./app/overlap.js";
import "./app/screen-options.js";
import "./app/moves.js";
import "./app/hints.js";
import "./app/put-down.js";
import "./app/undo.js";
import "./app/about.js";
import "./app/keyboard.js";
import "./app/timer.js";
import "./app/play-stats.js";
import "./app/consent-bar.js";
import "./app/canvas-pointer.js";
import "./app/gesture-options.js";
import "./app/arrows.js";
import "./app/zones.js";
import "./app/move-follow.js";
import "./app/turn-follow.js";
import "./app/drag.js";
import "./app/axis-moves.js";
import "./app/sticks.js";
import "./app/visitor-places.js";
import "./app/visitor.js";
import "./app/ads.js";
import "./app/frame.js";
import "./app/test-hooks.js";
import "./app/session.js";
