/** A stand-in for the server's /figures and /figures/solutions (SQLServer figures.js): kept in `list` and `solutions` (code -> Set of texts); down.now = true: no such page. */
export function fakeFigures(list = [], down = {}, solutions = {}) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  return (route) => {
    const r = route.request();
    if (down.now) return route.abort();
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (r.method() === "GET") return route.fulfill({ headers, json: list });
    if (r.url().endsWith("/solutions")) {
      const { code, solutions: some } = r.postDataJSON();
      if (some.length > 100 || r.postData().length > 100000 || !list.some((x) => x.code === code)) return route.fulfill({ status: 400, headers, json: {} });
      const kept = solutions[code] ||= new Set();
      for (const s of some) kept.add(JSON.stringify(s));
      return route.fulfill({ headers, json: { total: kept.size } });
    }
    const f = r.postDataJSON(), there = list.some((x) => x.code === f.code);
    if (!there) list.unshift(f);
    return route.fulfill({ status: there ? 200 : 201, headers, json: {} });
  };
}

// A stand-in for the game's database server in the browser tests: answers the few queries the page
// asks (COUNT(*) and LIMIT i,1 on the solutions table, with hash_X='..' conditions) from the solutions
// saved in data/goals.json, the rows as JSON in base64 like the real server.
export function fakeDb(goals, { log = [] } = {}) {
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
    const goal = (sql.match(/goal='([^']*)'/) || [])[1];
    const conds = [...sql.matchAll(/AND (hash_\w+)='(\d+)'/g)].map((m) => [m[1], m[2]]);
    const rows = (rowsOf.get(goal) || []).filter((r) => conds.every(([c, h]) => r[c] === h));
    const lim = sql.match(/LIMIT (\d+),1$/);
    const out = sql.startsWith("SELECT COUNT(*)") ? [{ n: String(rows.length) }] : lim ? rows.slice(+lim[1], +lim[1] + 1) : rows;
    route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(Buffer.from(JSON.stringify(out)).toString("base64")) });
  };
}
