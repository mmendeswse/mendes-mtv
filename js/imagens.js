/* Baixa e guarda no aparelho todas as imagens das fichas, para o site ficar igual sem internet. */
import "./guarda.js";
import { imagem } from "./tmdb.js";
const { guarda } = globalThis;

export const I = { total: 0, tem: 0, baixando: false, parou: "" };      // parou: "rede" ou "espaco"
let prontas = null, itensAgora = [], avisar = () => {}, denovo = false;
export const aoMudar = (f) => { avisar = f; };

/** Tudo que as telas mostram destes títulos: primeiro as capas, por último o elenco. */
export function imagensDe(itens) {
  const g = [[], [], [], []], por = (n, c, tam) => { if (c) g[n].push(imagem(c, tam)); };
  for (const it of itens) {
    const f = it.ficha; if (!f) continue;
    for (const l of [f.en, f.pt]) { por(0, l?.poster, "w500"); por(1, l?.logo, "w500"); }
    por(1, f.fundo, "w1280");
    for (const p of it.colecao?.partes || []) por(2, p.poster, "w500");
    if (it.tipo === "serie") for (const v of it.videos) por(2, v.foto, "w300");
    for (const c of f.elenco || []) por(3, c.foto, "w185");
  }
  return [...new Set(g.flat())];
}
export async function guardarTudo(itens) {
  itensAgora = itens;
  if (I.baixando) { denovo = true; return; }
  const urls = imagensDe(itens);
  I.baixando = true; denovo = false; I.parou = "";
  try {
    prontas ||= new Set(await guarda.chaves("imagens"));
    const faltam = urls.filter((u) => !prontas.has(guarda.chaveImagem(u)));
    I.total = urls.length; I.tem = urls.length - faltam.length; avisar();
    if (!faltam.length || navigator.onLine === false) { if (faltam.length) I.parou = "rede"; return; }
    let i = 0, seguidas = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (i < faltam.length && !I.parou) {
        const u = faltam[i++], k = guarda.chaveImagem(u); let r;
        try {
          r = await fetch(u, { credentials: "omit" });
          if (!r.ok && r.status !== 404) throw new Error(r.status);
          r = r.ok ? new Response(await r.arrayBuffer(), { headers: { "content-type": r.headers.get("content-type") || "" } }) : null;
          seguidas = 0;
        } catch { if (++seguidas >= 8) I.parou = "rede"; continue; }
        try { if (r) await guarda.gravar("imagens", k, r); else await guarda.semImagem(k); prontas.add(k); I.tem++; avisar(); }
        catch (e) { console.warn(e); I.parou = "espaco"; }
      }
    }));
    if (!I.parou && I.tem < I.total) I.parou = "rede";
  } catch (e) { console.warn(e); I.parou = "espaco"; }
  finally { I.baixando = false; avisar(); if (denovo && !I.parou) guardarTudo(itensAgora); }
}
