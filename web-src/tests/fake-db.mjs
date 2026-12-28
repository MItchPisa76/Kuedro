import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { decodeFigure, shapeCode } from "../js/figures.js";
import { serverAnswer } from "./sqlite-server.mjs";

/**
 * A stand-in for the server's /figures (SQLServer figures.js, figure-search.js). Kept in `list`, `solutions` (code -> Set
 * of texts), `searches` (code -> { plan, parts }) and `book` (figure-tags.js); down.now = true: no such page;
 * A finished search is checked: running the first time it is asked, then ready, or failed with down.wrong.
 * The figures with the same shape (code, code.2...) have solutions and searches in common, kept by the code of the shape.
 * down.outdated: a server that does not note the shape of the jolly; down.room: how many solutions it keeps for a figure.
 */
export function fakeFigures(list = [], down = {}, solutions = {}, searches = {}, book = { tags: ["Origin", "Custom"], figures: {} }) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE" };
  const room = () => down.room ?? Infinity; // the solutions it keeps for a figure
  /** How many for each shape of the jolly; the name of each solution is kept beside the Set. */
  const names = new Map();
  const jollyOf = (code) => { const n = {}; for (const s of solutions[code] ?? []) n[names.get(s) ?? ""] = (n[names.get(s) ?? ""] ?? 0) + 1; return n; };
  /** POST /figures/search: the parts are handed out as the real server does, without leases that expire. */
  const search = ({ code, worker, plan, report, extra, take }) => {
    if (searches[code]?.failed && take && plan) delete searches[code];
    if (searches[code]?.failed && take) return { needPlan: true, jolly: jollyOf(code) };
    if (!searches[code] && !plan) return { needPlan: true, ...(down.outdated ? {} : { jolly: jollyOf(code) }) };
    if (!searches[code]) searches[code] = {
      extra: 0, stats: { found: 0, twins: 0, different: 0, shapes: 0, ms: 0 },
      parts: plan.map((prefix, part) => ({ part, prefix, at: null, share: 0, weight: 1, nodes: 0, done: false, worker: "" })),
    };
    const s = searches[code], { parts } = s, size = solutions[code]?.size ?? 0;
    const mine = report.filter((r) => parts[r.part].worker === worker && !parts[r.part].done);
    if (mine.length) s.extra += extra;
    for (const { part, split, tally: found, nodes, ...r } of mine) {
      const p = parts[part];
      Object.assign(p, r, { nodes: p.nodes + nodes });
      if (s.stats) for (const k of Object.keys(s.stats)) s.stats[k] += found[k];
      if (!split) continue;
      for (const q of split.parts) parts.push({ ...q, part: parts.length, weight: p.weight * split.weight, nodes: 0, done: false, worker: "" });
      Object.assign(p, { done: true, share: 1, weight: p.weight * (1 - split.weight * split.parts.length) });
    }
    const sum = (f) => parts.reduce((n, p) => n + f(p), 0), done = sum((p) => +p.done), finished = done === parts.length;
    const work = parts.filter((p) => !p.done && (!p.worker || p.worker === worker)).sort((a, b) => (b.worker === worker) - (a.worker === worker) || !a.at - !b.at).slice(0, take);
    for (const p of parts) if (!p.done && p.worker === worker) p.worker = "";
    for (const p of work) p.worker = worker;
    const busy = parts.filter((p) => !p.done && p.worker);
    const check = !finished ? {} : { check: !s.asked ? "running" : down.wrong ? "failed" : "ready", checked: s.asked ? 1 : 0.4 };
    if (finished) s.asked = true;
    s.failed = check.check === "failed";
    return {
      state: { ...check, parts: parts.length, done, busy: busy.length, share: sum((p) => p.share * (p.weight ?? 1)) / sum((p) => p.weight ?? 1), finished: finished && !s.failed, nodes: sum((p) => p.nodes),
        solutions: size + (s.extra || 0), saved: size, jolly: jollyOf(code), full: size >= room(), stats: s.stats, workers: new Set(busy.map((p) => p.worker)).size },
      work: work.map(({ part, prefix, at }) => ({ part, prefix, at })),
    };
  };
  return (route) => {
    const r = route.request(), page = new URL(r.url()).pathname;
    if (down.now) return route.abort();
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (page === "/figures/images") { // kept in down.images (id -> data: address)
      const images = down.images ??= {};
      if (r.method() === "POST") {
        const { data } = r.postDataJSON(), id = createHash("sha256").update(Buffer.from(data.split(",")[1], "base64")).digest("hex").slice(0, 16);
        images[id] = data;
        return route.fulfill({ headers, json: { id } });
      }
      const image = images[new URL(r.url()).searchParams.get("id")];
      return image ? route.fulfill({ headers, contentType: image.slice(5, image.indexOf(";")), body: Buffer.from(image.split(",")[1], "base64") }) : route.fulfill({ status: 404, headers, json: {} });
    }
    if (page === "/figures/goal") { // kept with the figure
      const { code = new URL(r.url()).searchParams.get("code"), ...change } = r.postDataJSON() ?? {}, f = list.find((x) => x.code === code);
      if (f) {
        const opts = Object.fromEntries(Object.entries({ ...f.goal?.opts, ...change.opts }).filter(([, v]) => v !== null));
        f.goal = { id: 1, level: 7, author: "", created: 0, ...f.goal, ...change, opts };
      }
      return route.fulfill({ headers, json: { goal: f?.goal ?? null } });
    }
    if (page === "/figures/tags") {
      const { name, code, tags } = r.postDataJSON() ?? {}, gone = new URL(r.url()).searchParams.get("name");
      if (r.method() === "POST" && !book.tags.includes(name)) book.tags.push(name);
      if (r.method() === "PUT") book.figures[code] = book.tags.filter((t) => tags.includes(t));
      if (r.method() === "DELETE") {
        book.tags = book.tags.filter((t) => t !== gone);
        for (const c of Object.keys(book.figures)) book.figures[c] = book.figures[c].filter((t) => t !== gone);
      }
      for (const c of Object.keys(book.figures)) if (!book.figures[c].length) delete book.figures[c];
      return route.fulfill({ headers, json: book });
    }
    if (r.method() === "DELETE" && page === "/figures/solutions") {
      const code = shapeCode(new URL(r.url()).searchParams.get("code")), removed = solutions[code]?.size ?? 0;
      delete solutions[code];
      delete searches[code];
      return route.fulfill({ headers, json: { removed } });
    }
    if (r.method() === "GET") return route.fulfill({ status: 404, headers, json: {} });
    const { rename, fresh, replaces, ...f } = r.postDataJSON();
    if (page !== "/figures") f.code = shapeCode(f.code);
    const same = list.filter((x) => shapeCode(x.code) === shapeCode(f.code)), there = page === "/figures" ? list.some((x) => x.code === f.code) : same.length > 0;
    if (page === "/figures/search" && !there && !f.plan) return route.fulfill({ headers, json: { needPlan: true, jolly: {} } });
    if (page !== "/figures" && !there) return route.fulfill({ status: 404, headers, json: {} });
    if (page === "/figures/search") return route.fulfill({ headers, json: search(f) });
    if (page === "/figures/solutions") {
      if (f.solutions.length > 1000 || !f.solutions.every((s) => /^[A-Z]{64}$/.test(s))) return route.fulfill({ status: 400, headers, json: {} });
      const kept = solutions[f.code] ||= new Set();
      f.solutions.forEach((s, i) => names.set(s, f.jolly[i]));
      let dropped = 0;
      for (const s of f.solutions) if (kept.size < room()) kept.add(s); else if (!kept.has(s)) dropped++;
      return route.fulfill({ headers, json: { total: kept.size, dropped } });
    }
    const free = () => { let n = 1, code; do code = shapeCode(f.code) + (n > 1 ? `.${n}` : ""); while (n++ && list.some((x) => x.code === code)); return code; };
    if (replaces) {
      const old = list.find((x) => x.code === replaces), shape = shapeCode(replaces);
      if (!old) return route.fulfill({ status: 404, headers, json: {} });
      Object.assign(old, f, { code: there ? free() : f.code });
      if (!list.some((x) => shapeCode(x.code) === shape)) { delete solutions[shape]; delete searches[shape]; }
      return route.fulfill({ headers, json: { name: old.title, code: old.code, replaced: true } });
    }
    if (fresh && there && list.find((x) => x.code === f.code).title !== f.title) {
      list.unshift({ ...f, code: free() });
      return route.fulfill({ status: 201, headers, json: { name: f.title, code: list[0].code } });
    }
    if (!there) list.unshift(f);
    const kept = list.find((x) => x.code === f.code);
    if (rename) kept.title = f.title;
    return route.fulfill({ status: there ? 200 : 201, headers, json: { name: kept.title, code: f.code } });
  };
}

/** A stand-in for the server's /profiles (SQLServer watermarks-nt.js). table: name -> profile; state.status: refuses with it. */
export function fakeProfiles(table = {}, state = {}) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,PUT,DELETE" };
  return (route) => {
    const r = route.request();
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (state.status) return route.fulfill({ status: state.status, headers, json: {} });
    if (r.method() === "PUT") { const { profile } = r.postDataJSON(); table[profile.name] = profile; }
    if (r.method() === "DELETE") delete table[new URL(r.url()).searchParams.get("name")];
    return route.fulfill({ headers, json: table });
  };
}

/**
 * A stand-in for the server's /auth (SQLServer auth.js). state.on: the login is set up; state.token: the one it takes; state.email: who
 * comes in with any credential, let in if it is the one of state.admin; state.down: no answer.
 */
export function fakeAuth(state = {}) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*, Authorization", "Access-Control-Allow-Methods": "GET,POST" };
  return (route) => {
    const r = route.request(), via = new URL(r.url()).pathname.split("/")[2];
    if (state.down) return route.abort();
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const person = { email: state.email, name: "Io", via: via ?? "google" };
    if (!via) {
      const inside = !!state.on && r.headers().authorization === "Bearer " + state.token;
      return route.fulfill({ headers, json: { required: !!state.on, google: state.google ?? null, facebook: state.facebook ?? null, person: inside ? person : null, problem: state.problem } });
    }
    (state.given ??= []).push([via, r.postDataJSON()]);
    return state.email === state.admin ? route.fulfill({ headers, json: { token: state.token, person } }) : route.fulfill({ status: 403, headers, json: { email: state.email } });
  };
}

/** A figure as a row of goalsNT, and one of its solutions as a row of solutionsNT (SQLServer goals-nt.js, solutions-nt.js). */
export const rowOf = (name, cells, level, opts = "") => {
  const low = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i]))), at = cells.map((c) => c.map((v, i) => v - low[i]));
  const [X, Y, Z] = [0, 1, 2].map((i) => Math.max(...at.map((c) => c[i])) + 1), full = new Set(at.map(String)), ids = new Map();
  const seeds = Array.from({ length: Y }, (_, p) => Array.from({ length: Z }, (_, z) => Array.from({ length: X }, (_, x) => {
    const k = `${x},${Y - 1 - p},${z}`;
    return full.has(k) ? (ids.set(k, ids.size + 1), ids.size) : 0;
  })));
  return { row: { name, level: String(level), hashSeeds: JSON.stringify(seeds), opts }, idOf: (c) => ids.get(String(c.map((v, i) => v - low[i]))) };
};
/** The rows of goalsNT and solutionsNT for the figures and the solutions of fakeFigures. */
function madeTables({ list, solutions = {} }) {
  const goals = [], rows = [], byClone = [...list].sort((a, b) => a.code.localeCompare(b.code));
  for (const f of byClone) {
    const cells = decodeFigure(f.code), shape = shapeCode(f.code), clone = Number(f.code.slice(shape.length + 1)) || 1;
    const opts = { ...f.goal?.opts, ...(clone > 1 ? { clone } : {}) }, { row, idOf } = rowOf(f.title, cells, f.goal?.level ?? 7, JSON.stringify(opts));
    goals.push(row);
    if (byClone.find((x) => shapeCode(x.code) === shape) !== f) continue; // the first one has them
    const ids = cells.map(idOf);
    for (const text of solutions[shape] ?? []) {
      const at = {};
      [...text].forEach((p, i) => (at[p] ||= []).push(ids[i]));
      rows.push({ goal: f.title, ...Object.fromEntries(Object.entries(at).map(([p, l]) => ["hash_" + p, l.sort((a, b) => a - b).map((id) => String(id).padStart(2, "0")).join("").padEnd(10, "0")])) });
    }
  }
  return { goals, solutions: rows };
}

/** The tables goalsNT and solutionsNT with these rows, in a real SQLite. */
function ntDatabase({ goals, solutions, searches = [] }) {
  const db = new DatabaseSync(":memory:"), hashes = [..."XTUWZVNFYLPOJ"].map((p) => "hash_" + p);
  db.exec(`CREATE TABLE goalsNT (id INTEGER, name TEXT, hashSeeds TEXT, level INTEGER, opts TEXT); CREATE TABLE solutionsNT (id INTEGER, goal TEXT, ${hashes.map((h) => h + " TEXT").join()}, jollyId TEXT)`);
  db.exec(`CREATE TABLE goalsNT_stats (goal TEXT, version INTEGER, parts INTEGER, finished INTEGER, found INTEGER); CREATE TABLE goalsNT_part (goal TEXT, part INTEGER, share REAL, weight REAL)`);
  for (const s of searches) {
    db.prepare("INSERT INTO goalsNT_stats VALUES (?, ?, 1, ?, ?)").run(s.goal, s.version, s.finished ?? (s.share === 1 ? 1 : 0), s.found);
    db.prepare("INSERT INTO goalsNT_part VALUES (?, 0, ?, 1)").run(s.goal, s.share);
  }
  const goal = db.prepare("INSERT INTO goalsNT VALUES (?, ?, ?, ?, ?)"), solution = db.prepare(`INSERT INTO solutionsNT VALUES (${Array(15).fill("?").join()}, '')`);
  goals.forEach((g, i) => goal.run(i + 1, g.name, g.hashSeeds, g.level, g.opts ?? ""));
  solutions.forEach((r, i) => solution.run(i + 1, r.goal, ...hashes.map((h) => r[h] ?? null)));
  return db;
}

// A stand-in for the game's database server in the browser tests: answers the few queries the page
// asks (COUNT(*) and LIMIT i,1 on the solutions table, with hash_X='..' conditions) from the solutions
// saved in data/goals.json, the rows as JSON in base64 like the real server.
// nt: the tables goalsNT and solutionsNT ({ goals: rows, solutions: rows, searches: [{ goal, version, share, found, finished }] }); without it they are empty.
// made: those tables as fakeFigures has them now ({ list, solutions }), in the place of nt.
export function fakeDb(goals, { log = [], nt = { goals: [], solutions: [] }, made } = {}) {
  const rowsOf = new Map();
  for (const g of goals) {
    if (!g.ids) continue; // the game's own figures are not in the database
    const idOf = new Map(g.cells.map((c, i) => [c.join(), g.ids[i]]));
    const sols = g.stored || (g.solution ? [g.solution] : []);
    rowsOf.set(g.name, sols.map((sol) => {
      const row = { goal: g.name };
      for (const [n, cs] of Object.entries(sol)) {
        const h = cs.map((c) => idOf.get(c.join())).sort((a, b) => a - b).map((id) => String(id).padStart(2, "0")).join("");
        row["hash_" + n] = cs.length === 4 ? h + "00" : h;
      }
      return row;
    }));
  }
  return (route) => {
    const body = JSON.parse(route.request().postData());
    const sql = Buffer.from(body.query, "base64").toString();
    // like the real server: no key, no answer
    if (!body.key) { route.fulfill({ status: 400, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"message":"NOT AUTHORIZED - NEED KEY"}' }); return; }
    log.push(sql);
    if (/goalsNT|solutionsNT/.test(sql)) {
      const db = ntDatabase(made ? madeTables(made) : nt); // the real questions on a real SQLite, with the letters cut as the server does
      route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(serverAnswer(db, Buffer.from(body.query, "base64").toString("ascii"))) });
      db.close();
      return;
    }
    if (sql.endsWith("GROUP BY goal")) {
      const all = [...rowsOf].map(([goal, rows]) => ({ goal, n: String(rows.length) }));
      route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(Buffer.from(JSON.stringify(all)).toString("base64")) });
      return;
    }
    const goal = (sql.match(/goal='([^']*)'/) || [])[1];
    const conds = [...sql.matchAll(/AND (hash_\w+)='(\d+)'/g)].map((m) => [m[1], m[2]]);
    const rows = (rowsOf.get(goal) || []).filter((r) => conds.every(([c, h]) => r[c] === h));
    const lim = sql.match(/LIMIT (\d+),1$/);
    const out = sql.startsWith("SELECT COUNT(*)") ? [{ n: String(rows.length) }] : lim ? rows.slice(+lim[1], +lim[1] + 1) : rows;
    route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(Buffer.from(JSON.stringify(out)).toString("base64")) });
  };
}
