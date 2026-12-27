/* O lado do disco nas legendas em português: a impressão digital do vídeo e a gravação ao lado dele. Nunca troca um arquivo que já existe.
   A conversa com o OpenSubtitles é o js/opensubtitles.js; quem escolhe a legenda e acerta os tempos é a página (js/baixar.js e js/sincronia.js). */
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
/** site: a pasta com os arquivos da página. */
const comum = (site) => import(pathToFileURL(path.join(site, "js", "opensubtitles.js")).href);
async function digital(arquivo, medir) {
  const h = await fs.promises.open(arquivo, "r");
  try { return await medir((await h.stat()).size, async (pos, n) => { const b = Buffer.alloc(n), { bytesRead } = await h.read(b, 0, n, pos); return b.subarray(0, bytesRead); }); } finally { await h.close(); }
}
async function servico(site, op) { const m = await comum(site); return { ...m, ...m.servico({ ...op, digital: (a) => digital(a, m.digital), teste: process.env.MTV_LEGENDAS }) }; }

/** Grava ao lado do vídeo, com o mesmo nome. Se já houver uma, a nova ganha um número. */
async function gravar(video, texto) {
  const base = path.join(path.dirname(video), path.basename(video, path.extname(video))) + ".pt-BR";
  for (let n = 1; n < 50; n++) {
    const alvo = `${base}${n > 1 ? "." + n : ""}.srt`; let h;
    try { h = await fs.promises.open(alvo, "wx"); } catch (e) { if (e.code === "EEXIST") continue; throw e; }
    try { await h.writeFile("\ufeff" + texto); await h.close(); return alvo; } catch (e) { await h.close().catch(() => {}); await fs.promises.unlink(alvo).catch(() => {}); throw e; }
  }
  throw new Error("muitas");
}
module.exports = { servico, gravar };
