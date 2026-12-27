/* Baixa e guarda no aparelho todas as imagens das fichas, para o site ficar igual sem internet.
   No programa de computador guarda também os personagens da tela "Editar avatar". */
import "./guarda.js";
import { imagem } from "./tmdb.js";
import { pc } from "./pasta.js";
const { guarda } = globalThis;

export const I = { total: 0, tem: 0, baixando: false, parou: "" };      // parou: "rede" ou "espaco"
let prontas = null, itensAgora = [], avisar = () => {}, denovo = false;
export const aoMudar = (f) => { avisar = f; };

/** Tudo que as telas mostram destes títulos: primeiro as capas, por último o elenco. */
export function imagensDe(itens) {
  const g = [[], [], [], []], por = (n, c, tam) => { if (c) g[n].push(imagem(c, tam)); };
  for (const it of itens) {
    const f = it.ficha; if (!f) continue;
    por(0, it.poster, "w500");                       // pode ser a capa que a pessoa escolheu
    if (it.logo && !it.logo.startsWith("data:")) por(1, it.logo, "w500");
    for (const l of [f.en, f.pt]) { por(0, l?.poster, "w500"); por(1, l?.logo, "w500"); }
    por(1, f.fundo, "w1280"); por(1, it.quadro?.c, "w1280"); por(1, it.quadro?.marca, "w500");
    for (const p of it.colecao?.partes || []) por(2, p.poster, "w500");
    if (it.tipo === "serie") for (const v of it.videos) por(2, v.foto, "w300");
    for (const c of f.elenco || []) por(3, c.foto, "w185");
  }
  return [...new Set(g.flat())];
}
let catalogo;
export const personagens = () => catalogo ||= fetch("dados/personagens.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { catalogo = null; throw e; });
/** A cópia guardada, ou a da internet. */
export async function pegarImagem(u) {
  const g = guarda.resposta(await guarda.ler("imagens", guarda.chaveImagem(u)).catch(() => null)); if (g) return g.blob();
  const r = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status);
  return r.blob();
}
export async function guardarTudo(itens) {
  itensAgora = itens;
  if (I.baixando) { denovo = true; return; }
  I.baixando = true; denovo = false; I.parou = "";
  try {
    const urls = imagensDe(itens);
    if (pc) { const c = await personagens(); urls.push(...new Set([...c.top, ...c.series.flatMap((s) => s.l)].map((x) => x.u))); }   // por último
    prontas ||= new Set(await guarda.chaves("imagens"));
    const faltam = urls.filter((u) => !prontas.has(guarda.chaveImagem(u)));
    I.total = urls.length; I.tem = urls.length - faltam.length; avisar();
    if (!faltam.length || navigator.onLine === false) { if (faltam.length) I.parou = "rede"; return; }
    let i = 0, seguidas = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (i < faltam.length && !I.parou) {
        const u = faltam[i++], k = guarda.chaveImagem(u); let r;
        try {
          r = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer" });
          if (!r.ok && r.status !== 404 && !(/anilist/.test(u) && [403, 410].includes(r.status))) throw new Error(r.status);
          r = r.ok ? new Response(await r.arrayBuffer(), { headers: { "content-type": r.headers.get("content-type") || "" } }) : null;
          seguidas = 0;
        } catch { if (++seguidas >= 8) I.parou = "rede"; continue; }
        try { if (r) await guarda.gravar("imagens", k, r); else await guarda.semImagem(k); prontas.add(k); I.tem++; avisar(); }
        catch (e) { console.warn(e); I.parou = "espaco"; }
      }
    }));
    if (!I.parou && I.tem < I.total) I.parou = "rede";
  } catch (e) { console.warn(e); I.parou = "espaco"; }
  finally { I.baixando = false; avisar(); if (denovo && !I.parou) await guardarTudo(itensAgora); }
}
