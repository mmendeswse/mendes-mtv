/* O que o TMDB não tem em português é traduzido do inglês no próprio aparelho (js/tradutor.js): nenhum texto sai daqui.
   A tradução fica na ficha, em "pt2", separada do que veio do TMDB. */
import * as banco from "./banco.js";
import { ajustes } from "./banco.js";
import { B, eventos, montar } from "./biblioteca.js";
import { generico } from "./casar.js";

export const T = { total: 0, feito: 0, agora: false };
let avisar = () => {}, denovo = false, desistiu = false;
export const aoTraduzir = (f) => { avisar = f; };

/** O mesmo texto nas duas línguas: quase sempre o inglês repetido, mas pode ser o português repetido, e esse fica como está. */
const igual = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase() && !/[ãõç]|(^|\s)(uma?|não|para|seus?|suas?|que|dos|das|epis[oó]dio|sinopse)(?=$|[\s.,;:!?])/i.test(a);
/** Os textos de um episódio (ou título) que faltam em português: { titulo, sinopse } em inglês. */
export function faltaEm(x, comTitulo) {
  const en = x?.en || {}, pt = x?.pt || {}, ja = x?.pt2 || {}, r = {};
  // nome de uma palavra igual nas duas línguas costuma ser nome próprio: fica como está
  if (comTitulo && ja.titulo === undefined && !generico(en.titulo) && (generico(pt.titulo) || (igual(pt.titulo, en.titulo) && /\S\s+\S/.test(en.titulo)))) r.titulo = en.titulo;
  if (ja.sinopse === undefined && en.sinopse?.trim() && (!pt.sinopse?.trim() || igual(pt.sinopse, en.sinopse))) r.sinopse = en.sinopse;
  return r;
}
/** Tudo o que falta, na ordem dos títulos: { k: grupo, t, e, campo, texto, mais: veio do outro guia }. */
function pendentes() {
  const l = [], vistos = new Set();
  const por = (k, x, t, e, mais) => { for (const [campo, texto] of Object.entries(faltaEm(x, e !== undefined))) l.push({ k, t, e, campo, texto, mais }); };
  for (const it of B.itens) {
    for (const k of it.chaves) { const f = B.fichas.get(k); if (f?.id) por(k, f); }
    if (it.tipo === "serie") for (const v of it.videos) for (const k of new Set(v.versoes.map((a) => a.grupo))) for (const [mais, e] of [...v.guia.ns.map((n) => [false, n]), [true, v.guia.mais]]) {
      const f = B.fichas.get(k), t = v.temporada, c = `${k}|${t}|${e}|${mais}`; if (e === null || !f?.id || vistos.has(c)) continue;
      vistos.add(c); por(k, (mais ? f.mais?.t : f.temporadas)?.[t]?.[e], t, e, mais);
    }
  }
  return l;
}
/** O texto traduzido, ou "" se saiu estranho (aí continua o original). */
const conferir = (de, para) => { const x = (para || "").trim(); return x && x.length < de.length * 3 + 20 ? x : ""; };

function guardar(lote, textos) {
  const mexidas = new Set();
  lote.forEach((p, i) => {
    const f = B.fichas.get(p.k); if (!f?.id) return;
    const com = (x) => ({ ...x, pt2: { ...x.pt2, [p.campo]: conferir(p.texto, textos[i]) } });
    if (p.e === undefined) B.fichas.set(p.k, { ...com(f), traduzida: true });
    else {
      const de = p.mais ? f.mais?.t : f.temporadas, x = de?.[p.t]?.[p.e]; if (!x) return;
      const novo = { ...de, [p.t]: { ...de[p.t], [p.e]: com(x) } };
      B.fichas.set(p.k, { ...f, traduzida: true, ...(p.mais ? { mais: { ...f.mais, t: novo } } : { temporadas: novo }) });
    }
    mexidas.add(p.k);
  });
  return Promise.all([...mexidas].map((k) => banco.gravarFicha(k, B.fichas.get(k))));
}
/** aberto(): o id do título que está na tela, que passa na frente. */
export async function traduzir(aberto = () => "") {
  if (T.agora) { denovo = true; return; }
  if (desistiu || ajustes.sinopses !== "pt") return;
  let fila = pendentes(); if (!fila.length) return;
  T.agora = true; T.total = fila.length; T.feito = 0; denovo = false; avisar();
  let w;
  try {
    w = new Worker("js/tradutor.js");
    const pedir = (l) => new Promise((ok, erro) => { w.onmessage = (e) => (e.data.erro ? erro(new Error(e.data.erro)) : ok(e.data.textos)); w.onerror = (e) => erro(new Error(e.message || "tradutor")); w.postMessage(l); });
    while (fila.length && ajustes.sinopses === "pt") {
      if (document.body.classList.contains("tocando")) { await new Promise((ok) => setTimeout(ok, 3000)); continue; }      // não disputa o processador com o vídeo
      const ks = B.porId.get(aberto())?.chaves, da = ks ? fila.filter((p) => ks.has(p.k)) : [], lote = (da.length ? da : fila).slice(0, 12), so = new Set(lote);
      await guardar(lote, await pedir(lote.map((p) => p.texto)));
      fila = fila.filter((p) => !so.has(p)); T.feito += lote.length; avisar(); eventos.dispatchEvent(new CustomEvent("ficha"));
    }
  } catch (e) { console.warn("tradutor:", e); desistiu = navigator.onLine !== false; }      // sem internet na primeira vez, tenta na próxima
  finally {
    w?.terminate(); T.agora = false; avisar(); montar(); eventos.dispatchEvent(new CustomEvent("mudou"));
    if (denovo) traduzir(aberto);
  }
}
