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

/** The rows as the server sends them: values as text, nulls left out, JSON cut to one byte a letter, in base64. */
export function serverAnswer(db, sql) {
  const rows = db.prepare(sql).all().map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null).map(([k, v]) => [k, "" + v])));
  return Buffer.from(JSON.stringify(rows), "latin1").toString("base64");
}
