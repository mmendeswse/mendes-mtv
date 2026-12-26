/* Acha o filme dentro de um DVD copiado (pasta VIDEO_TS ou arquivo .iso): onde começa, quanto dura e em que setor está cada momento. */
const fs = require("node:fs"), path = require("node:path"), { Readable } = require("node:stream");
const SETOR = 2048;

async function ler(partes, ini, n) {
  const b = Buffer.alloc(n); let feito = 0, base = 0;
  for (const p of partes) {
    const de = ini + feito - base;
    if (feito < n && de >= 0 && de < p.n) { const h = await fs.promises.open(p.arquivo); try { feito += (await h.read(b, feito, Math.min(n - feito, p.n - de), p.ini + de)).bytesRead; } finally { await h.close(); } }
    base += p.n;
  }
  return b.subarray(0, feito);
}
/** Os arquivos da pasta VIDEO_TS: nome → { arquivo, ini, n }. */
async function daPasta(dir) {
  const m = new Map();
  for (const n of await fs.promises.readdir(dir)) { const p = path.join(dir, n), s = await fs.promises.stat(p); if (s.isFile()) m.set(n.toUpperCase(), { arquivo: p, ini: 0, n: s.size }); }
  return m;
}
async function daISO(arquivo) {
  const tudo = [{ arquivo, ini: 0, n: (await fs.promises.stat(arquivo)).size }], m = new Map();
  const listar = async (reg) => {
    const b = await ler(tudo, reg.readUInt32LE(2) * SETOR, Math.min(reg.readUInt32LE(10), 1 << 20)), l = [];
    for (let i = 0; i < b.length;) { const t = b[i]; if (!t) { i = (Math.floor(i / SETOR) + 1) * SETOR; continue; } const r = b.subarray(i, i + t); l.push([r.toString("latin1", 33, 33 + r[32]).replace(/;\d+$/, "").toUpperCase(), r]); i += t; }
    return l;
  };
  const pvd = await ler(tudo, 16 * SETOR, SETOR); if (pvd.toString("latin1", 1, 6) !== "CD001") return m;
  const v = (await listar(pvd.subarray(156, 190))).find(([n]) => n === "VIDEO_TS"); if (!v) return m;
  for (const [n, r] of await listar(v[1])) if (/\.(IFO|VOB)$/.test(n)) m.set(n, { arquivo, ini: r.readUInt32LE(2) * SETOR, n: r.readUInt32LE(10) });
  return m;
}
const bcd = (x) => (x >> 4) * 10 + (x & 15);
/** O programa mais longo do conjunto: { dur, setores: [[tempo, setor], …], fim, audios: { id: idioma } } */
async function lerIFO(arq) {
  const b = await ler([arq], 0, Math.min(arq.n, 4 << 20)); if (b.toString("latin1", 0, 12) !== "DVDVIDEO-VTS") return null;
  const pt = b.readUInt32BE(0xcc) * SETOR; let melhor = null;
  for (let i = 0; i < b.readUInt16BE(pt); i++) {
    const g = pt + b.readUInt32BE(pt + 12 + i * 8), dur = bcd(b[g + 4]) * 3600 + bcd(b[g + 5]) * 60 + bcd(b[g + 6]);
    if (b[g + 3] && (!melhor || dur > melhor.dur)) melhor = { i, g, dur };
  }
  if (!melhor?.dur) return null;
  const { g, i } = melhor, cel = g + b.readUInt16BE(g + 0xe8), setores = []; let t = 0, fim = 0;
  for (let c = 0; c < b[g + 3]; c++) { const p = cel + c * 24; setores.push([t, b.readUInt32BE(p + 8)]); t += bcd(b[p + 4]) * 3600 + bcd(b[p + 5]) * 60 + bcd(b[p + 6]); fim = Math.max(fim, b.readUInt32BE(p + 20)); }
  const tm = b.readUInt32BE(0xd4) * SETOR;           // mapa de tempo, quando o DVD tem: mais exato que os capítulos
  if (tm && i < b.readUInt16BE(tm)) {
    const m = tm + b.readUInt32BE(tm + 8 + i * 4), passo = b[m], n = b.readUInt16BE(m + 2);
    if (passo && n) { setores.length = 1; for (let k = 0; k < n; k++) setores.push([(k + 1) * passo, b.readUInt32BE(m + 4 + k * 4) & 0x7fffffff]); }
  }
  const audios = {}; for (let k = 0; k < Math.min(8, b.readUInt16BE(0x202)); k++) { const p = 0x204 + k * 8, l = b.toString("latin1", p + 2, p + 4); if (/^[a-z]{2}$/.test(l)) audios[k] = l; }
  return { dur: melhor.dur, setores, fim, audios };
}
/** null quando não é um DVD que dê para ler. */
async function abrirDVD(arquivo) {
  const m = /\.iso$/i.test(arquivo) ? await daISO(arquivo) : await daPasta(path.dirname(arquivo));
  const quer = /VTS_(\d+)_\d\.VOB$/i.exec(arquivo)?.[1]; let melhor = null;
  for (const [n, ifo] of m) {
    const k = /^VTS_(\d+)_0\.IFO$/.exec(n)?.[1]; if (!k || (quer && k !== quer)) continue;
    const partes = Array.from({ length: 9 }, (_, i) => m.get(`VTS_${k}_${i + 1}.VOB`)).filter(Boolean); if (!partes.length) continue;
    const x = await lerIFO(ifo).catch(() => null), bytes = partes.reduce((a, p) => a + p.n, 0);
    const d = { partes, bytes, dur: x?.dur || bytes / 625e3, setores: x?.setores || [[0, 0]], fim: x ? Math.min(bytes, (x.fim + 1) * SETOR) : bytes, audios: x?.audios || {} };
    if (!melhor || d.dur > melhor.dur) melhor = d;
  }
  return melhor;
}
/** Em que byte está o momento t, e o tempo exato de lá. */
function ondeFica(d, t) {
  const l = d.setores; let i = l.length - 1; while (i > 0 && l[i][0] > t) i--;
  const [t0, s0] = l[i], [t1, s1] = l[i + 1] || [d.dur, d.fim / SETOR], f = t1 > t0 && s1 > s0 ? Math.max(0, Math.min(0.98, (t - t0) / (t1 - t0))) : 0;
  return l.length > 40 ? { byte: s0 * SETOR, t: t0 } : { byte: Math.floor(s0 + f * (s1 - s0)) * SETOR, t: t0 + f * (t1 - t0) };
}
/** Os bytes do filme, a partir de um ponto, como um arquivo só. */
const lerDesde = (d, ini) => Readable.from((async function* () {
  let base = 0;
  for (const p of d.partes) { const de = Math.max(0, ini - base), ate = Math.min(p.n, d.fim - base); if (de < ate) yield* fs.createReadStream(p.arquivo, { start: p.ini + de, end: p.ini + ate - 1, highWaterMark: 1 << 18 }); base += p.n; }
})(), { objectMode: false, highWaterMark: 1 << 18 });
module.exports = { abrirDVD, ondeFica, lerDesde, ehDVD: (a) => /\.iso$/i.test(a) || /[\\/]VIDEO_TS[\\/]VTS_\d+_\d\.VOB$/i.test(a) };
