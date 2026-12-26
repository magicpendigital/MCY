// CI only: serves the real public/player.html and player.js over https on localhost, with the headers vercel.json gives
// them, so the iOS simulator tests the page that will ship before it is on the MCY domain.
// Usage: node scripts/ios-probe/serve.mjs <key.pem> <cert.pem> [port]
import { readFile } from "node:fs/promises";
import { createServer } from "node:https";

const [key, cert, port = "8443"] = process.argv.slice(2);
const root = new URL("../../", import.meta.url);
const rules = JSON.parse(await readFile(new URL("vercel.json", root), "utf8")).headers;
const headers = rules.find(rule => rule.source === "/player.html").headers;
const files = { "/player.html": "text/html; charset=utf-8", "/player.js": "text/javascript; charset=utf-8" };

createServer({ key: await readFile(key), cert: await readFile(cert) }, async (request, response) => {
  const path = request.url.split("?")[0];
  if (!files[path]) { response.statusCode = 404; response.end(); return; }
  if (path === "/player.html") for (const header of headers) response.setHeader(header.key, header.value);
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Content-Type", files[path]);
  response.end(await readFile(new URL(`public${path}`, root)));
}).listen(Number(port), () => console.log(`serving the player page on https://localhost:${port}`));
