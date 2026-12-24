// Serves the four sites locally, each on its own origin.  node run.mjs
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css" };
const PUBLIC = /^\/(agent-manifest\.json|links\.json|agent-mcp\.json|scholarship-rules\.json|[\w-]+\.network\.json|\.well-known\/[\w.-]+\.json)$/;
for (const [dir, port] of [["scholarbridge", 8080], ["merit", 8081], ["grant", 8082], ["rogue", 8083]]) {
  const root = path.resolve(import.meta.dirname, "sites", dir);
  http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const file = path.join(root, p);
      if (!file.startsWith(root + path.sep)) throw new Error("outside");
      const body = await readFile(file);
      const headers = { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" };
      if (PUBLIC.test(p)) headers["Access-Control-Allow-Origin"] = "*";
      res.writeHead(200, headers).end(body);
    } catch { res.writeHead(404).end("Not found"); }
  }).listen(port, "127.0.0.1");
}
console.log("Open http://127.0.0.1:8080/  (Ctrl+C to stop)");
