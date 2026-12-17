import http from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CARDS = path.join(HERE, "cards");
const PORT = 4173;
const manifest = JSON.parse(
  readFileSync(path.join(CARDS, "manifest.json"), "utf8"),
);

const row = (mode) =>
  manifest
    .map((m) => {
      const img = `<img alt="${m.alt}" width="${m.width}" src="/cards/${m.name}.${mode}.svg">`;
      return m.href ? `<a href="${m.href}">${img}</a>` : img;
    })
    .join("\n");

const html = `<!doctype html><meta charset="utf-8"><title>profile cards preview</title>
<style>body{margin:0;font:14px system-ui;background:#888}section{padding:32px 0}.wrap{width:800px;margin:0 auto;background:#fff;padding:32px;border-radius:8px}
.dark .wrap{background:#0d1117}img{display:inline-block;vertical-align:top}a{display:inline-block}h2{width:800px;margin:0 auto;color:#fff;padding:8px 0}</style>
<section class="light"><h2>light — GitHub README width (800px)</h2><div class="wrap">${row("light")}</div></section>
<section class="dark"><h2>dark — GitHub README width (800px)</h2><div class="wrap">${row("dark")}</div></section>`;

http
  .createServer((req, res) => {
    if (req.url === "/" || req.url === "") {
      res.setHeader("content-type", "text/html");
      return res.end(html);
    }
    const m = req.url.match(/^\/cards\/([\w.-]+\.svg)$/);
    if (m) {
      res.setHeader("content-type", "image/svg+xml");
      res.setHeader("cache-control", "no-store");
      return res.end(readFileSync(path.join(CARDS, m[1])));
    }
    res.statusCode = 404;
    res.end("not found");
  })
  .listen(PORT, () => console.log(`preview → http://localhost:${PORT}/`));
