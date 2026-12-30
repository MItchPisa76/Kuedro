// The statistics of a game (src/play-log.ts), the answer about them (consent.ts) and where they are on (analytics.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PlayLog, timeBand } from "../js/play-log.js";
import { CONSENT_DAYS, readConsent } from "../js/consent.js";
import { idFor } from "../js/analytics.js";

/** A game with 3 pieces to place, a clock moved by hand and the events told. */
function play({ laid = 10, saved = null } = {}) {
  const events = [], send = (name, params) => events.push({ name, ...params });
  const facts = { level: "Cube4x4x4", mode: "challenge", laid, pieces: 13, controls: "gesti" };
  const log = saved ? PlayLog.resume(saved, send) : new PlayLog(facts, send);
  const board = Object.fromEntries(["T", "X", "Jolly"].map((n) => [n, { name: n, place: null, held: false }]));
  let now = 0;
  const show = (solved = false) => log.board(Object.values(board).map((p) => ({ ...p })), solved);
  const wait = (s, playing = true) => { log.tick(now, playing); now += s * 1000; log.tick(now, playing); };
  const put = (name, place, solved = false) => { board[name].place = place; show(solved); };
  if (!saved) { show(); log.start(); }
  return { log, events, wait, put, show, board, last: () => events.at(-1), names: () => events.map((e) => e.name) };
}

test("a game won: its start, the time of each piece, the total", () => {
  const g = play();
  g.wait(20); g.put("T", "a");
  g.log.hint();
  g.wait(100, false); // a menu open: not counted
  g.wait(30); g.put("X", "b");
  g.wait(15); g.put("Jolly", "c", true);
  assert.deepEqual(g.names(), ["level_start", "piece_placed", "piece_placed", "piece_placed", "level_win"]);
  assert.deepEqual(g.events.filter((e) => e.piece).map((e) => [e.piece, e.piece_seconds, e.attempt, e.pieces_placed]), [["T", 20, 1, "11"], ["X", 30, 1, "12"], ["Jolly", 15, 1, "13"]]);
  assert.deepEqual(g.last(), { name: "level_win", level_name: "Cube4x4x4", play_mode: "challenge", pieces_start: "10", controls: "gesti", pieces_placed: "13", seconds: 65, time_band: "01-02 min", hints: 1 });
  g.show(true); g.log.leave("page");
  assert.equal(g.events.length, 5, "nothing more once finished");
});

test("a piece counts when it is let go, from when it arrived there; put elsewhere it is another attempt", () => {
  const g = play();
  g.board.T.held = true;
  g.wait(5); g.put("T", "a");
  g.wait(4); g.show();
  assert.equal(g.events.length, 1, "still in hand");
  g.board.T.held = false; g.show();
  assert.equal(g.last().piece_seconds, 5);
  g.put("T", null); g.put("T", "a");
  assert.equal(g.events.length, 2, "back in the same place: nothing new");
  g.put("T", null); g.wait(6); g.put("T", "z");
  assert.deepEqual([g.last().attempt, g.last().piece_seconds, g.last().pieces_placed], [2, 10, "11"]);
});

test("left and found again have the same numbers, so that they can be subtracted", () => {
  const g = play();
  g.wait(150); g.put("T", "a");
  g.log.leave("page"); g.log.leave("page"); // two signs of the same leaving
  const { name, left_for, ...left } = g.last();
  assert.deepEqual([name, left_for, left.time_band, g.events.length], ["level_leave", "page", "02-05 min", 3]);
  const again = play({ saved: JSON.parse(JSON.stringify(g.log.save())) });
  again.log.back(); again.log.back();
  assert.deepEqual(again.events, [{ name: "level_return", ...left }]);
  again.board.T.place = "a"; again.show();
  again.wait(10); again.put("X", "b");
  assert.deepEqual([again.last().piece, again.last().piece_seconds, again.last().seconds], ["X", 10, 160]);
});

test("what comes after the end: one answer, «Chiudi» is not the last word, another game is", () => {
  const g = play();
  g.put("T", "a"); g.put("X", "b"); g.put("Jolly", "c", true);
  g.log.next("close"); g.log.leave("new_game"); g.log.next("same");
  assert.deepEqual(g.events.filter((e) => e.next_choice).map((e) => e.next_choice), ["close", "new_game"]);
  const h = play();
  h.log.next("same"); h.log.leave("new_game"); h.log.leave("page");
  assert.deepEqual(h.names(), ["level_start", "level_leave"], "left for another game before the end");
  assert.equal(h.last().left_for, "new_game");
});

test("the solution shown by the game is not a win", () => {
  const g = play();
  g.board.T.place = "a"; g.board.X.place = "b"; g.put("Jolly", "c", true);
  assert.deepEqual([g.names().join(), g.last().left_for], ["level_start,level_leave", "solution_shown"]);
});

test("nothing before the first move; after the yes the game going on is told", () => {
  const events = [], log = new PlayLog({ level: "x", mode: "free", laid: 0, pieces: 13, controls: "gesti" }, (n) => events.push(n));
  log.announce(); log.leave("page"); log.back();
  assert.deepEqual(events, []);
  log.start(); log.start(); log.announce();
  assert.deepEqual(events, ["level_start", "level_start"]);
});

test("the groups of time sort by themselves", () => {
  const bands = [0, 59, 60, 299, 300, 900, 1200, 9999].map(timeBand);
  assert.deepEqual(bands, [...bands].sort());
  assert.deepEqual([bands[1], bands[2], bands[7]], ["00-01 min", "01-02 min", "40+ min"]);
});

test("the answer lasts six months; no ID, no statistics; only the published game counts", () => {
  const day = 864e5, now = 1e12;
  assert.equal(readConsent(`yes.2@${now - day}`, now), "yes");
  assert.equal(readConsent(`no@${now - day}`, now), "no");
  assert.equal(readConsent(`yes@${now - day}`, now), null, "a yes from before the times to our server: asked again");
  assert.equal(readConsent(`yes.2@${now - (CONSENT_DAYS + 1) * day}`, now), null);
  assert.equal(readConsent("yes", now), null);
  const home = "https://mitchpisa76.github.io/Kuedro/";
  assert.deepEqual(["web/", "webTS/?goal=x", "web/privacy.html"].map((p) => idFor(home + p, "G-1")), ["G-1", "G-1", "G-1"]);
  assert.deepEqual(["admin/", "web_test/", "viewer/", "web/?ga=G-OTHER"].map((p) => idFor(home + p, p.includes("ga=") ? "" : "G-1")), ["", "", "", ""]);
  assert.equal(idFor("http://localhost:8000/index.html?ga=G-TEST"), "G-TEST");
});

test("Analytics accepts the names, and the guide tells them all", () => {
  const guide = readFileSync(new URL("../ANALYTICS.md", import.meta.url), "utf8");
  const g = play();
  g.log.leave("page"); g.log.back();
  g.put("T", "a"); g.put("X", "b"); g.put("Jolly", "c", true);
  g.log.next("same");
  assert.equal(new Set(g.names()).size, 6);
  for (const { name, ...params } of g.events)
    for (const n of [name, ...Object.keys(params)]) { assert.match(n, /^[a-z][a-z_]{0,39}$/); assert.ok(guide.includes("`" + n + "`"), `${n} is not in ANALYTICS.md`); }
});
