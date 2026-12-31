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
/** Duas histórias num arquivo só ("Save the Tree - New Teacher") que o guia conta separadas: os números delas, ou null. */
function historias(nome, idx) {
  const um = (x) => { const r = achar(x, idx, null); return r && !r.parte ? r.n : null; };
  // o próprio nome pode ter vírgula ou traço ("Eugene Goes Bad - What's Opera, Arnold"): tenta cada corte
  const p = String(nome || "").split(/(\s+[-–—\/+&|]\s+|\s*[,;\/]\s+)/); if (p.length < 3 || p.length > 15) return null;
  const daqui = (i) => {
    if (i >= p.length) return [];
    for (let j = p.length; j > i; j -= 2) { const n = i === 0 && j === p.length ? null : um(p.slice(i, j).join("")); if (n === null) continue; const resto = daqui(j + 1); if (resto && !resto.includes(n)) return [n, ...resto]; }
    return null;
  };
  return daqui(0);
}
/** Um dos nomes está escrito de outro jeito no guia: vale o vizinho do que foi achado, se nenhum outro arquivo é dono dele. */
function metade(nome, idx, eps, donos) {
  const p = String(nome || "").split(/\s+[-–—\/]\s+/); if (p.length !== 2) return null;
  const [a, b] = p.map((x) => { const r = achar(x, idx, null); return r && !r.parte ? r.n : null; }), livre = (n) => eps?.[n] && !donos.has(n);
  return a !== null && b === null && livre(a + 1) ? [a, a + 1] : b !== null && a === null && livre(b - 1) ? [b - 1, b] : null;
}
/** arquivos: [{ e, nome }] de uma temporada. Devolve Map de e para { n, parte }; sem nada no guia, n é null. Com ns, o arquivo junta esses números do guia. */
export function alinhar(arquivos, eps) {
  const idx = indice(eps), r = new Map(), l = [...arquivos].sort((a, b) => a.e - b.e); let pares = 0;
  for (const a of l) { const x = achar(a.nome, idx, a.e); if (x) { r.set(a.e, x); continue; } const ns = historias(a.nome, idx); if (ns) { r.set(a.e, { n: ns[0], parte: 0, ns }); pares++; } }
  if (pares > 1) {        // o guia divide os episódios desta temporada: o número do arquivo não diz nada lá
    const donos = new Set([...r.values()].flatMap((x) => x.ns || [x.n]));
    for (const a of l) if (!r.has(a.e)) { const ns = metade(a.nome, idx, eps, donos); for (const n of ns || []) donos.add(n); r.set(a.e, ns ? { n: ns[0], parte: 0, ns } : { n: null, parte: 0 }); }
    return r;
  }
  const certos = [...r].map(([e, x]) => [e, x.n - e]), usados = new Set([...r.values()].flatMap((x) => x.ns || [x.n]));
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
/** O ano que aparece no lugar do nome em todos os arquivos da temporada ("S01E11 - 1988"), ou 0. */
export function anoDosNomes(arquivos) {
  const anos = new Set(arquivos.map((a) => (/^[\s(]*((?:19|20)\d\d)[\s)]*$/.exec(a.nome || "") || [])[1] || ""));
  return anos.size === 1 ? +[...anos][0] : 0;
}
/** Em que temporada do guia está a temporada t da pasta, que é daquele ano. Sem uma única desse ano, continua a mesma. */
export function temporadaDoAno(anos, t, ano) {
  if (anos[t] === ano) return t;
  const l = Object.keys(anos).filter((n) => anos[n] === ano); return l.length === 1 ? +l[0] : t;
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
/** O que o guia tem para o arquivo; quando ele junta episódios, os nomes ficam com " / " e as sinopses em sequência. g: o que o alinhamento devolveu. */
export function fichaDe(eps, g) {
  if (g?.n == null) return null; const l = (g.ns || [g.n]).map((n) => eps?.[n]).filter(Boolean); if (l.length < 2) return l[0] || null;
  const nome = (x, ls) => ls.map((k) => x[k]?.titulo).find((y) => !generico(y)) || "", texto = (x, ls) => ls.map((k) => x[k]?.sinopse?.trim()).find(Boolean) || "";
  const junto = (...ls) => { const ns = l.map((x) => nome(x, ls)); return { titulo: ns.every(Boolean) ? ns.join(" / ") : "", sinopse: l.map((x) => texto(x, ls)).filter(Boolean).join(" ") }; };
  return { foto: l.find((x) => x.foto)?.foto || "", minutos: l.reduce((s, x) => s + (x.minutos || 0), 0), data: l[0].data || "", pt: junto("pt", "en"), en: junto("en", "pt"), ...(l.some((x) => x.pt2) ? { pt2: junto("pt2", "pt", "en") } : {}) };
}
export const temSinopse = (d) => !!(d?.pt?.sinopse?.trim() || d?.en?.sinopse?.trim());
