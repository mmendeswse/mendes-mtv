/* Lê .srt, .vtt e .ass/.ssa e devolve uma lista de falas { de, ate, html }. */
export function decodificar(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}
const seg = (h, m, s, f) => (+h || 0) * 3600 + +m * 60 + +s + +("0." + (f || 0));
const seguro = (t) => t.replace(/\{\\[^}]*\}/g, "").replace(/<(?!\/?[ib]>)[^>]*>/gi, "").replace(/&(?!\w+;|#\d+;)/g, "&amp;")
  .replace(/<(\/?[ib])>/gi, "\u0001$1\u0002").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u0001/g, "<").replace(/\u0002/g, ">")
  .trim().replace(/\n/g, "<br>");

export function lerLegenda(texto) {
  const t = texto.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), falas = [];
  if (/^\[Script Info\]/im.test(t)) {
    const ev = t.slice(Math.max(0, t.search(/^\[Events\]/im)));
    const formato = (/^Format:(.*)$/im.exec(ev)?.[1] || "Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text").split(",").map((x) => x.trim().toLowerCase());
    const iDe = formato.indexOf("start"), iAte = formato.indexOf("end"), n = formato.length;
    for (const m of ev.matchAll(/^Dialogue:(.*)$/gim)) {
      const c = m[1].split(","), txt = c.slice(n - 1).join(",");
      if (/\\p[1-9]/.test(txt)) continue;           // desenhos, não falas
      const h = (x) => { const r = /(\d+):(\d+):(\d+)(?:\.(\d+))?/.exec(x || ""); return r ? seg(r[1], r[2], r[3], r[4]) : 0; };
      const html = seguro(txt.replace(/\\[Nn]/g, "\n").replace(/\\h/g, " "));
      if (html) falas.push({ de: h(c[iDe]), ate: h(c[iAte]), html });
    }
  } else {
    for (const bloco of t.split(/\n[ \t]*\n/)) {
      const linhas = bloco.split("\n"), i = linhas.findIndex((l) => l.includes("-->"));
      if (i < 0) continue;
      const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d+))?\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d+))?/.exec(linhas[i]);
      const html = m && seguro(linhas.slice(i + 1).join("\n"));
      if (html) falas.push({ de: seg(m[1], m[2], m[3], m[4]), ate: seg(m[5], m[6], m[7], m[8]), html });
    }
  }
  return falas.sort((a, b) => a.de - b.de);
}

const relogio = (s) => { const m = Math.max(0, Math.round(s * 1000)), d = (n, c = 2) => String(n).padStart(c, "0"); return `${d(Math.floor(m / 36e5))}:${d(Math.floor(m / 6e4) % 60)}:${d(Math.floor(m / 1000) % 60)},${d(m % 1000, 3)}`; };
/** O contrário de lerLegenda: as falas em .srt. */
export const escreverLegenda = (falas) => falas.map((f, i) => `${i + 1}\r\n${relogio(f.de)} --> ${relogio(f.ate)}\r\n${f.html.replace(/<br>/g, "\r\n").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")}\r\n`).join("\r\n");
