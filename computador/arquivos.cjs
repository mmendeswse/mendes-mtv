/* Leitura do HD para o programa: lista a pasta e entrega os vídeos aos pedaços. Nunca grava. */
const fs = require("node:fs"), path = require("node:path"), { Readable } = require("node:stream");

const TIPOS = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2", wasm: "application/wasm",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/mp4", webm: "video/webm", mkv: "video/x-matroska" };
/** Só devolve caminho que esteja dentro da pasta. */
function dentro(raiz, relativo) {
  if (!raiz || typeof relativo !== "string" || relativo.includes("\0")) return null;
  const r = path.resolve(raiz), c = path.resolve(r, relativo), base = r.endsWith(path.sep) ? r : r + path.sep;   // "D:\" já termina com a barra
  return c.startsWith(base) ? c : null;
}
async function listar(raiz) {
  const achados = []; let erros = 0;
  const entrar = async (dir, prefixo) => {
    let itens; try { itens = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { if (!prefixo) throw e; erros++; return; }
    for (const i of itens) {
      if (i.isDirectory()) { if (!/^(\$|\.|System Volume Information$)/i.test(i.name)) await entrar(path.join(dir, i.name), prefixo + i.name + "/"); }
      else if (i.isFile()) achados.push(prefixo + i.name);
    }
  };
  await entrar(raiz, "");
  return { achados, erros };
}
/** Responde a pedidos de trecho (Range), para poder pular para qualquer ponto do vídeo. */
async function entregar(arquivo, pedido) {
  let s; try { s = await fs.promises.stat(arquivo); } catch { return new Response("", { status: 404 }); }
  if (!s.isFile()) return new Response("", { status: 404 });
  const h = { "content-type": TIPOS[path.extname(arquivo).slice(1).toLowerCase()] || "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-cache" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(pedido.headers.get("range") || "");
  let ini = 0, fim = s.size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { ini = +m[1]; if (m[2]) fim = Math.min(fim, +m[2]); } else ini = Math.max(0, s.size - +m[2]);
    if (ini > fim) return new Response("", { status: 416, headers: { "content-range": `bytes */${s.size}` } });
    status = 206; h["content-range"] = `bytes ${ini}-${fim}/${s.size}`;
  }
  h["content-length"] = String(Math.max(0, fim - ini + 1));
  if (!s.size || pedido.method === "HEAD") return new Response(null, { status, headers: h });
  return new Response(Readable.toWeb(fs.createReadStream(arquivo, { start: ini, end: fim, highWaterMark: 1 << 20 })), { status, headers: h });
}
module.exports = { dentro, listar, entregar };
