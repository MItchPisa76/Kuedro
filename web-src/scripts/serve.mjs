// Small static server with no dependencies.
// Usage: node scripts/serve.mjs [folder] [--port 8000]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const portArg = args.indexOf("--port");
const port = Number(portArg >= 0 ? args[portArg + 1] : process.env.PORT || 8000);
const folder = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--port");
const root = resolve(here, folder || ".");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

/** mounts: folders served under a path of their own, { "/build/": folder }, before dir. */
export function startServer({ dir = root, port: p = port, quiet = false, mounts = {} } = {}) {
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (path.endsWith("/")) path += "index.html";
      const mount = Object.keys(mounts).find((m) => path.startsWith(m));
      const base = mount ? normalize(join(mounts[mount], ".")) : dir;
      const file = normalize(join(base, mount ? path.slice(mount.length) : path));
      if (file !== base && !file.startsWith(base + sep)) throw Object.assign(new Error(), { code: "ENOENT" });
      if (!(await stat(file)).isFile()) throw Object.assign(new Error(), { code: "ENOENT" });
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(await readFile(file));
    } catch (e) {
      res.writeHead(e.code === "ENOENT" ? 404 : 500, { "content-type": "text/plain" });
      res.end(e.code === "ENOENT" ? "Not found" : "Server error");
    }
  });
  return new Promise((ok) =>
    server.listen(p, () => {
      if (!quiet) {
        const addrs = Object.values(networkInterfaces()).flat()
          .filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => a.address);
        console.log(`Kuedro: http://localhost:${server.address().port}  (${dir})`);
        for (const a of addrs) console.log(`  on your network: http://${a}:${server.address().port}`);
      }
      ok(server);
    }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) startServer();
