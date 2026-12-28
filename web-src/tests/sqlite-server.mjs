// A real SQLite (the one inside Node) that answers as the server's POST /query does, for the tests of the page /db.
import { DatabaseSync } from "node:sqlite";

/** A small database with every kind of table: n solutions, two figures, a table without rowid and a view. */
export function sampleDatabase(n) {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE solutions (goal TEXT, hash_X TEXT);
    CREATE TABLE figures (code TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT 'Figura', solution TEXT, created INTEGER NOT NULL);
    CREATE TABLE pairs (a INTEGER, "b ""c""" REAL, PRIMARY KEY (a)) WITHOUT ROWID;
    CREATE VIEW titles AS SELECT title FROM figures;
    INSERT INTO pairs VALUES (1, 0.5), (2, 1.5);`);
  const add = db.prepare("INSERT INTO solutions VALUES (?, ?)");
  for (let i = 1; i <= n; i++) add.run("goal " + i, String(i).padStart(10, "0"));
  const figure = db.prepare("INSERT INTO figures VALUES (?, ?, ?, ?)");
  figure.run("4x4x4-a", "Città 🤘 <b>", null, 1766000000);
  figure.run("4x4x4-b", "", "x".repeat(5000), 1766000001);
  return db;
}

/** The 8x8 square as goals.hashSeeds has it: the ids of the cells from `first` up. */
const square = (first) => JSON.stringify([Array.from({ length: 8 }, (_, z) => Array.from({ length: 8 }, (_, x) => first + z * 8 + x))]);

/** Two searches of /build: «Città», finished by three stations with the solutions in the first 40 ranges of 100, and «Onda», begun. */
export function searchDatabase() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE goalsNT_stats (goal TEXT, version INTEGER, parts INTEGER, nodes INTEGER, finished INTEGER, found INTEGER, twins INTEGER, different INTEGER, shapes INTEGER, ms INTEGER, started INTEGER, updated INTEGER);
    CREATE TABLE goalsNT_part (goal TEXT, part INTEGER, prefix TEXT, share REAL, done INTEGER, worker TEXT, weight REAL, nodes INTEGER, found INTEGER, ms INTEGER);
    INSERT INTO goalsNT_stats VALUES ('Città', 2, 100, 5000, 1, 4000, 2000, 3000, 1500, 9000000, 1766000000, 1766003600), ('Onda', 1, 2, 20, 0, 5, 4, 1, 1, 900, 1, 2);
    INSERT INTO goalsNT_part VALUES ('Onda', 0, '1', 1, 1, 'aaaa1', 1, 20, 2, 900), ('Onda', 1, '2', 0, 0, '', 1, 0, 0, 0);`);
  // the same shape with two names, and an original figure nobody searched
  db.exec(`CREATE TABLE goals (name TEXT, hashSeeds TEXT, level INTEGER); CREATE TABLE goalsNT (name TEXT, hashSeeds TEXT, level INTEGER); CREATE TABLE solutions (goal TEXT);
    INSERT INTO goals VALUES ('Square8x8', '${square(1)}', 0), ('Triangle', '[[[1,2],[3,0]]]', 1);
    INSERT INTO goalsNT VALUES ('Città', '${square(20)}', 9), ('Onda', '[[[1,2,3]]]', 10);
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000) INSERT INTO solutions SELECT 'Square8x8' FROM n;
    INSERT INTO solutions VALUES ('Triangle');`);
  // solutions of the square by the shape of the jolly: L three times (one, its double, one turned), P once, then one with a shape it has not and one without a name
  const pieces = [..."XTUWZVNFYLPOJ"], hashOf = (text, p) => [...text].flatMap((n, i) => (n === p ? [String(20 + i)] : [])).join("").padEnd(10, "0");
  db.exec(`CREATE TABLE solutionsNT (id INTEGER, goal TEXT, ${pieces.map((p) => `hash_${p} TEXT`).join(", ")}, jollyId TEXT)`);
  const one = "JJXFFTTTJXXXFFTNJUXUFWTNJUUUWWNNVVVWWYNLVZZYYYYLVZOOPPPLZZOOPPLL", swap = (a, b) => [...one].map((n) => (n === a ? b : n === b ? a : n)).join("");
  const save = db.prepare(`INSERT INTO solutionsNT VALUES (${Array(pieces.length + 3).fill("?").join()})`);
  [[one, "ML"], [swap("J", "P"), "MP"], [swap("J", "L"), "ML"], [swap("J", "F"), "MF"], [[...one].reverse().join(""), "ML"], [one, ""]]
    .forEach(([text, shape], i) => save.run(i + 1, "Città", ...pieces.map((p) => hashOf(text, p)), shape));
  const add = db.prepare("INSERT INTO goalsNT_part VALUES ('Città', ?, ?, 1, 1, ?, 1, 50, ?, 90000)");
  for (let i = 0; i < 100; i++) add.run(i, String(i), ["aaaa1", "bbbb2", "cccc3"][i % 3], i < 40 ? 100 : 0);
  return db;
}

/** The rows as the server sends them: values as text, nulls left out, JSON cut to one byte a letter, in base64. */
export function serverAnswer(db, sql) {
  const rows = db.prepare(sql).all().map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null).map(([k, v]) => [k, "" + v])));
  return Buffer.from(JSON.stringify(rows), "latin1").toString("base64");
}
