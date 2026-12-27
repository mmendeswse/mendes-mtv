/* Qual episódio do guia (TMDB ou TVmaze) é o de cada arquivo. O número engana: alguns guias juntam as partes de um episódio duplo
   e a contagem dali em diante muda. Por isso o nome que está no arquivo vale mais que o número. */
import { normalizar } from "./nomes.js";

export const generico = (x) => !x || /^(epis[oó]dio|episode) \d+$/i.test(x);
const ROMANOS = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, one: 1, two: 2, three: 3, um: 1, dois: 2, tres: 3 };
/** "The Savage Time (2)", "The Savage Time - Part II" → { base: "the savage time", parte: 2 } */
export function partir(nome) {
  const n = normalizar(nome), m = /^(.+?) (?:(?:part|parte|pt) (\d{1,2}|[ivx]+|one|two|three|um|dois|tres)|(\d))$/.exec(n), p = m && (+(m[2] || m[3]) || ROMANOS[m[2]] || 0);
  return p ? { base: m[1], parte: p } : { base: n, parte: 0 };
}
/** eps: { número: { pt: { titulo }, en: { titulo } } } */
function indice(eps) {
  const exato = new Map(), base = new Map(), por = (m, k, n) => (m.get(k) || m.set(k, new Set()).get(k)).add(n);
  for (const [n, x] of Object.entries(eps || {})) for (const l of ["en", "pt"]) {
    const t = x[l]?.titulo; if (generico(t)) continue;
    const p = partir(t); por(exato, p.base + "|" + p.parte, +n); por(base, p.base, +n);
  }
  return { exato, base };
}
/** { n: número no guia, parte: diz a parte quando o guia tem as partes juntas } ou null. */
function achar(nome, idx, e) {
  if (generico(nome)) return null;
  const { base, parte } = partir(nome), so = (s) => (s?.size === 1 ? [...s][0] : s?.has(e) ? e : null);
  const n = so(idx.exato.get(base + "|" + parte)); if (n !== null) return { n, parte: 0 };
  const j = parte ? so(idx.exato.get(base + "|0")) : so(idx.base.get(base));
  return j === null ? null : { n: j, parte };
}
/** arquivos: [{ e, nome }] de uma temporada. Devolve Map de e para { n, parte }; sem nada no guia, n é null. */
export function alinhar(arquivos, eps) {
  const idx = indice(eps), r = new Map(), l = [...arquivos].sort((a, b) => a.e - b.e);
  for (const a of l) { const x = achar(a.nome, idx, a.e); if (x) r.set(a.e, x); }
  const certos = [...r].map(([e, x]) => [e, x.n - e]), usados = new Set([...r.values()].map((x) => x.n));
  for (const a of l) if (!r.has(a.e)) {
    // sem nome que ajude: segue a diferença dos vizinhos, se os dois mais próximos concordam
    const antes = certos.filter(([e]) => e < a.e).slice(-2), depois = certos.filter(([e]) => e > a.e).slice(0, 2);
    const viz = antes.length && depois.length ? [antes.at(-1), depois[0]] : antes.length ? antes : depois;
    const n = a.e + (viz.length === 2 && viz[0][1] === viz[1][1] ? viz[0][1] : 0);
    r.set(a.e, { n: eps?.[n] && !usados.has(n) ? n : null, parte: 0 });
  }
  return r;
}
/** O alinhamento com o TMDB. Quando sobra arquivo além do que o TMDB conta, os sem nome tomam emprestado o do outro guia, que tem a contagem deles. */
export function alinharTemporada(arquivos, eps, mais) {
  const maior = Math.max(0, ...arquivos.map((a) => a.e)), sobra = !eps?.[maior] && !!mais?.[maior];
  return alinhar(sobra ? arquivos.map((a) => (generico(a.nome) ? { ...a, nome: mais[a.e]?.en.titulo } : a)) : arquivos, eps);
}
/** O número do episódio no outro guia, para quem ficou sem descrição. d: o que o TMDB tem dele. */
export function noOutroGuia({ e, nome }, d, eps, mais) {
  if (!mais) return null;
  const idx = indice(mais), x = achar(nome, idx, e) || achar(d?.en?.titulo, idx, e); if (x) return x.n;
  const mesma = Object.keys(eps || {}).length === Object.keys(mais).length;      // só pelo número, se a contagem for a mesma ou o TMDB nem tiver o episódio
  return mais[e] && (mesma || !eps?.[e]) ? e : null;
}
/** Os arquivos contam a série toda de 1 em diante ("Dragon Ball Z 120"), e o guia divide em temporadas? Só com folga: um ou dois a mais é episódio duplo. */
export const corrida = (temporadas, numeros, naPrimeira) => naPrimeira > 0 && temporadas.every((t) => t === 0 || t === 1) && Math.max(0, ...numeros) > naPrimeira * 1.5;
/** { temporada: { número: ficha } } vira uma lista só, contada de 1 em diante, sem os especiais. */
export function emLinha(porTemporada) {
  const r = {}; let base = 0;
  for (const t of Object.keys(porTemporada).map(Number).filter((x) => x > 0).sort((a, b) => a - b)) {
    const ns = Object.keys(porTemporada[t]).map(Number).filter((x) => x > 0).sort((a, b) => a - b); if (!ns.length) continue;
    const seguida = ns[0] > base && base > 0;       // alguns guias já não recomeçam do 1 a cada temporada
    for (const n of ns) r[seguida ? n : base + n] = porTemporada[t][n];
    base = seguida ? ns.at(-1) : base + ns.at(-1);
  }
  return r;
}
export const temSinopse = (d) => !!(d?.pt?.sinopse?.trim() || d?.en?.sinopse?.trim());
