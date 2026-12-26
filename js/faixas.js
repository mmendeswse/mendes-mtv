/* No site: descobre os áudios de um MKV ou MP4 lendo só o cabeçalho, e faz o navegador tocar o áudio escolhido.
   O navegador toca sempre o primeiro áudio. comAudio() entrega o mesmo arquivo com um remendo de poucos bytes no cabeçalho, em memória,
   que esconde os outros. O arquivo do disco nunca é alterado. */
const ler = async (f, i, n) => new Uint8Array(await f.slice(i, i + n).arrayBuffer());
const texto = (b) => new TextDecoder().decode(b.length ? b : new Uint8Array()).replace(/\0.*$/s, "").trim();
const inteiro = (b) => b.reduce((s, x) => s * 256 + x, 0);

/* ---------- MKV e WebM ---------- */
/** Um elemento: { id, dados: onde começa o conteúdo, fim }. */
function elemento(b, i) {
  if (i >= b.length || !b[i]) return null;
  const li = Math.clz32(b[i]) - 23, id = inteiro(b.subarray(i, i + li)), k = i + li; if (k >= b.length || !b[k]) return null;
  const lt = Math.clz32(b[k]) - 23; if (k + lt > b.length) return null;
  const bruto = [b[k] & ((1 << (8 - lt)) - 1), ...b.subarray(k + 1, k + lt)], semFim = bruto.every((x, n) => x === (n ? 255 : (1 << (8 - lt)) - 1));
  return { id, dados: k + lt, fim: semFim ? Infinity : k + lt + inteiro(bruto) };
}
const filhos = (b, i, fim) => { const r = []; for (let e; i < fim && (e = elemento(b, i)); i = e.fim) r.push(e); return r; };
async function mkv(f) {
  let e = elemento(await ler(f, 0, 64), 0), i = e.fim; e = elemento(await ler(f, i, 16), 0); if (e?.id !== 0x18538067) return null;
  i += e.dados;
  for (let n = 0; n < 60 && i < f.size; n++) {
    e = elemento(await ler(f, i, 16), 0); if (!e || e.fim === Infinity || e.id === 0x1f43b675) return null;      // chegou aos quadros sem achar as faixas
    if (e.id === 0x1654ae6b) break; i += e.fim;
  }
  if (e.id !== 0x1654ae6b || e.fim > 8e6) return null;
  const b = await ler(f, i, e.fim), l = [];
  for (const t of filhos(b, e.dados, e.fim).filter((x) => x.id === 0xae)) {
    const c = filhos(b, t.dados, t.fim), d = (id) => { const x = c.find((y) => y.id === id); return x && b.subarray(x.dados, x.fim); }, tipo = c.find((x) => x.id === 0x83);
    if (!tipo || tipo.fim - tipo.dados !== 1 || b[tipo.dados] !== 2) continue;
    const som = c.find((x) => x.id === 0xe1), canal = som && filhos(b, som.dados, som.fim).find((x) => x.id === 0x9f), lingua = texto(d(0x22b59d) || d(0x22b59c) || new TextEncoder().encode("eng"));
    l.push({ i: l.length, codec: texto(d(0x86) || []), idioma: lingua === "und" ? "" : lingua, titulo: texto(d(0x536e) || []), padrao: d(0x88) ? !!inteiro(d(0x88)) : true, canais: canal ? canais(inteiro(b.subarray(canal.dados, canal.fim))) : "", esconder: { em: i + tipo.dados, com: Uint8Array.of(17) } });      // 17: vira "legenda", que o navegador ignora
  }
  return l;
}
/* ---------- MP4 ---------- */
function caixas(b, i, fim) {
  const r = [], d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (i + 8 <= fim) {
    let n = d.getUint32(i), c = 8; if (n === 1 && i + 16 <= fim) { n = Number(d.getBigUint64(i + 8)); c = 16; } if (!n) n = fim - i; if (n < c) break;
    r.push({ nome: String.fromCharCode(...b.subarray(i + 4, i + 8)), i, dados: i + c, fim: Math.min(i + n, fim) }); i += n;
  }
  return r;
}
async function mp4(f) {
  let i = 0, n = 0, achou = false;
  for (let k = 0; k < 200 && i < f.size; k++, i += n) {
    const b = await ler(f, i, 16), d = new DataView(b.buffer); if (b.length < 8) return null;
    n = d.getUint32(0); if (n === 1 && b.length === 16) n = Number(d.getBigUint64(8)); if (!n) n = f.size - i; if (n < 8) return null;
    if (texto(b.subarray(4, 8)) === "moov") { achou = true; break; }
  }
  if (!achou || n > 6e7) return null;
  const b = await ler(f, i, n), l = [], dentro = (c, ...nomes) => { for (const x of nomes) { c = c && caixas(b, c.dados, c.fim).find((y) => y.nome === x); } return c; };
  for (const t of caixas(b, 8, n).filter((x) => x.nome === "trak")) {
    const h = dentro(t, "mdia", "hdlr"); if (!h || texto(b.subarray(h.dados + 8, h.dados + 12)) !== "soun") continue;
    const m = dentro(t, "mdia", "mdhd"), s = dentro(t, "mdia", "minf", "stbl", "stsd"), k = dentro(t, "tkhd"), e = s ? s.dados + 8 : 0, w = m ? inteiro(b.subarray(m.dados + (b[m.dados] ? 32 : 20), m.dados + (b[m.dados] ? 34 : 22))) : 0;
    const lingua = w ? String.fromCharCode(...[10, 5, 0].map((x) => ((w >> x) & 31) + 96)) : "", nome = dentro(t, "udta", "name"), rotulo = nome ? texto(b.subarray(nome.dados, nome.fim)) : texto(b.subarray(h.dados + 24, h.fim));
    l.push({ i: l.length, codec: e ? texto(b.subarray(e + 4, e + 8)) : "", idioma: /^[a-z]{3}$/.test(lingua) && lingua !== "und" ? lingua : "", titulo: /handler|^sound|^audio$|gpac|media/i.test(rotulo) ? "" : rotulo.slice(0, 80), padrao: !!(k && b[k.dados + 3] & 1), canais: e ? canais(inteiro(b.subarray(e + 24, e + 26))) : "", esconder: { em: i + t.i + 4, com: new TextEncoder().encode("free") }, ligar: k && { em: i + k.dados + 3, com: Uint8Array.of(b[k.dados + 3] | 1) } });      // a faixa pode vir marcada como desligada
  }
  return l;
}
const canais = (n) => ({ 1: "mono", 2: "estéreo", 6: "5.1", 8: "7.1" })[n] || "";

/** Os áudios do arquivo, ou [] quando não dá para saber. */
export async function lerAudios(f) {
  try { const b = await ler(f, 0, 12); return (inteiro(b.subarray(0, 4)) === 0x1a45dfa3 ? await mkv(f) : /^(ftyp|moov|mdat|free|skip|wide)$/.test(texto(b.subarray(4, 8))) ? await mp4(f) : null) || []; } catch (e) { console.warn(e); return []; }
}
/** Formatos de som que os navegadores conhecem. */
export const comum = (x) => /^(A_AAC|A_MPEG\/L3|A_OPUS|A_VORBIS|A_FLAC|A_PCM|mp4a|\.mp3|opus|flac)/i.test(x.codec);
/** O arquivo f só com o áudio x à vista. */
export function comAudio(f, l, x) {
  const p = []; let i = 0;
  for (const { em, com } of l.map((y) => (y === x ? y.ligar : y.esconder)).filter(Boolean).sort((a, b) => a.em - b.em)) { p.push(f.slice(i, em), com); i = em + com.length; }
  return new Blob([...p, f.slice(i)], { type: f.type });
}
