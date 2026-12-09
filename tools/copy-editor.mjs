#!/usr/bin/env node
// A copy editor for index.html. Run it, open the address it prints, and the page works as usual, except
// that the words in its windows can be edited in place. Each change is written back to index.html when you
// leave the text you edited. Nothing else on the page changes.
//
//   node tools/copy-editor.mjs            (then open http://localhost:8001)
//   PORT=8002 node tools/copy-editor.mjs
//
// It serves this folder, adds its own script to index.html as it serves it (the file on disk is not given
// the script), and takes each edit as the element's words before and after. As it serves the page it marks
// each block of words with where its words start in index.html (`data-copy-at`), so words that appear more
// than once are told apart: the edit changes the copy that starts at that place. Run it only on your own
// machine: it listens on 127.0.0.1 and writes to index.html.

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = path.join(ROOT, "index.html");
const PORT = Number(process.env.PORT) || 8001;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".txt": "text/plain",
};

// The words of an element, as a pattern that also matches the same words broken over lines or spaced
// differently in the file.
function pattern(html) {
  const parts = html.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(parts.join("\\s+"), "g");
}

// Mark each block of words in the page as served with the place in index.html where its words start. Only
// the markup is marked: the inside of a script or a style is left alone.
const BLOCK = /<(h[1-5]|p|li|dt|dd|figcaption|blockquote)(\s[^>]*)?>/gi;
function mark(src) {
  let out = "", last = 0;
  const skip = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
  const part = (from, to) => src.slice(from, to).replace(BLOCK, (tag, name, attrs, at) =>
    tag.slice(0, -1) + ` data-copy-at="${from + at + tag.length}">`);
  for (const m of src.matchAll(skip)) { out += part(last, m.index) + m[0]; last = m.index + m[0].length; }
  return out + part(last, src.length);
}

async function save(req, res) {
  let body = "";
  for await (const chunk of req) body += chunk;
  let edit;
  try { edit = JSON.parse(body); } catch { return reply(res, 400, { ok: false, why: "That was not an edit." }); }
  const before = String(edit.before || ""), after = String(edit.after || "");
  if (!before.trim()) return reply(res, 400, { ok: false, why: "The words before the edit were empty." });
  if (/<script|<style|on\w+\s*=/i.test(after)) return reply(res, 400, { ok: false, why: "An edit can hold words and links, not scripts." });
  const src = await fs.readFile(PAGE, "utf8");
  const hits = [...src.matchAll(pattern(before))];
  if (!hits.length) return reply(res, 409, { ok: false, why: "Those words are not in index.html as they appear on the page. Edit it in the file." });
  // Words that appear more than once: take the copy that starts where the block's words start in the file, or
  // failing that the copy nearest to it. A block the script made has no place, so then the edit is refused.
  let hit = hits[0];
  if (hits.length > 1) {
    const at = Number(edit.at);
    if (!Number.isFinite(at)) return reply(res, 409, { ok: false, why: `Those words are in index.html ${hits.length} times, and this block was made by the page’s script, so the edit can’t tell which to change. Edit it in the file.` });
    hit = hits.find((h) => h.index >= at && /^\s*$/.test(src.slice(at, h.index)))
      || hits.reduce((best, h) => (Math.abs(h.index - at) < Math.abs(best.index - at) ? h : best));
  }
  const text = after.trim();
  await fs.writeFile(PAGE, src.slice(0, hit.index) + text + src.slice(hit.index + hit[0].length));
  console.log(`saved: ${before.replace(/<[^>]+>/g, "").trim().slice(0, 60)}…`);
  reply(res, 200, { ok: true, at: hit.index, delta: text.length - hit[0].length });     // the page moves the places after this one
}

function reply(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}

async function serve(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "POST" && url.pathname === "/__copy/save") return save(req, res);
  if (url.pathname === "/__copy/editor.js") {
    res.writeHead(200, { "content-type": TYPES[".js"], "cache-control": "no-store" });
    return res.end(await fs.readFile(path.join(ROOT, "tools", "copy-editor.client.js")));
  }
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    if ((await fs.stat(file)).isDirectory()) file = path.join(file, "index.html");
    let data = await fs.readFile(file);
    if (file === PAGE) data = Buffer.from(mark(String(data)).replace("</body>", '<script src="/__copy/editor.js"></script>\n</body>'));
    res.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  } catch {
    res.writeHead(404); res.end("Not found");
  }
}

http.createServer((req, res) => serve(req, res).catch((e) => { console.error(e); reply(res, 500, { ok: false, why: String(e.message || e) }); }))
  .listen(PORT, "127.0.0.1", () => console.log(`Copy editor: http://localhost:${PORT}  (edits are written to ${path.relative(process.cwd(), PAGE) || PAGE})`));
