/* Fichas do TMDB. O que sai do computador é só o texto da busca (nome e ano) e a chave. */
import { ajustes } from "./banco.js";
import { normalizar } from "./nomes.js";

const API = "https://api.themoviedb.org/3";
export const imagem = (c, tam) => (c ? `https://image.tmdb.org/t/p/${tam}${c}` : "");
export class ErroTMDB extends Error { constructor(tipo, msg) { super(msg); this.tipo = tipo; } }
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function pedir(rota, params = {}, chave = ajustes.chave) {
  chave = chave.trim();
  const u = new URL(API + rota), v4 = chave.length > 40;    // aceita a "Chave da API" e o "Token de leitura"
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  if (!v4) u.searchParams.set("api_key", chave);
  for (let i = 0; ; i++) {
    let r;
    try { r = await fetch(u, v4 ? { headers: { Authorization: "Bearer " + chave } } : {}); }
    catch { if (i < 1) { await espera(1200); continue; } throw new ErroTMDB("rede", "Sem conexão com o TMDB"); }
    if (r.ok) return r.json();
    if (r.status === 401) throw new ErroTMDB("chave", "Chave do TMDB recusada");
    if (r.status === 404) return null;
    if (i >= 4) throw new ErroTMDB("rede", "O TMDB não respondeu (" + r.status + ")");
    await espera(r.status === 429 ? (+r.headers.get("retry-after") || 2) * 1000 : 800 * (i + 1));
  }
}
export const testarChave = (chave) => pedir("/authentication", {}, chave).then((r) => { if (!r) throw new ErroTMDB("chave", "Chave do TMDB recusada"); });

const rotaTipo = (t) => (t === "serie" ? "tv" : "movie");
const resumo = (tipo) => (r) => ({ id: r.id, tipo, titulo: r.title || r.name, original: r.original_title || r.original_name, ano: +(r.release_date || r.first_air_date || "").slice(0, 4) || null, poster: r.poster_path, sinopse: r.overview });
export async function buscar(tipo, texto, ano) {
  // em pt-BR a resposta traz o nome em português e o original, então os dois podem casar com o arquivo
  const r = await pedir("/search/" + rotaTipo(tipo), { query: texto, language: "pt-BR", [tipo === "serie" ? "first_air_date_year" : "year"]: ano });
  return (r?.results || []).map(resumo(tipo));
}
export function melhor(resultados, titulo, ano) {
  const alvo = normalizar(titulo); let m = null, pm = -99;
  resultados.slice(0, 12).forEach((r, i) => {
    const nomes = [normalizar(r.titulo), normalizar(r.original)], dif = ano && r.ano ? Math.abs(r.ano - ano) : null;
    const p = (nomes.includes(alvo) ? 3 : 0) + (dif === null ? 0 : dif === 0 ? 3 : dif === 1 ? 1.5 : -2) - i * 0.35 - (r.poster ? 0 : 1.5);
    if (p > pm) { pm = p; m = r; }
  });
  return m;
}
/** Procura no tipo que o nome do arquivo sugere; sem resultado, procura no outro: um seriado pode estar na pasta de filmes. */
export async function identificar(tipo, info) {
  return (await procurar(tipo, info)) || procurar(tipo === "serie" ? "filme" : "serie", info);
}
async function procurar(tipo, info) {
  const nomes = [info.titulo, ...(info.alternativas || [])], tentativas = [];
  for (const n of nomes) if (info.ano) tentativas.push([n, info.ano]);
  for (const n of nomes) tentativas.push([n, null]);
  if (info.ano) tentativas.push([`${info.titulo} ${info.ano}`, null]);   // "Wonder Woman 1984"
  for (const [n, a] of tentativas) { const r = melhor(await buscar(tipo, n, a), n, info.ano); if (r) return { id: r.id, tipo }; }
  return null;
}

const lingua = (d) => ({ titulo: d.title || d.name || "", sinopse: d.overview || "", poster: d.poster_path || "", slogan: d.tagline || "" });
export async function ficha(tipo, id) {
  const r = `/${rotaTipo(tipo)}/${id}`, cl = tipo === "serie" ? "content_ratings" : "release_dates";
  const [pt, en] = await Promise.all([
    pedir(r, { language: "pt-BR", append_to_response: `credits,images,${cl}`, include_image_language: "en,pt" }),
    pedir(r, { language: "en-US" })
  ]);
  if (!pt || !en) return null;
  const br = pt[cl]?.results?.find((x) => x.iso_3166_1 === "BR");
  const logos = (pt.images?.logos || []).filter((l) => /\.png$/.test(l.file_path)), logo = (x) => logos.find((l) => l.iso_639_1 === x)?.file_path || "";
  return {
    id, tipo, em: Date.now(), en: { ...lingua(en), logo: logo("en") }, pt: { ...lingua(pt), logo: logo("pt") }, original: pt.original_title || pt.original_name || "",
    fundo: pt.backdrop_path || en.backdrop_path || "", ano: +(pt.release_date || pt.first_air_date || "").slice(0, 4) || null,
    nota: pt.vote_count > 5 ? Math.round(pt.vote_average * 10) / 10 : 0, minutos: pt.runtime || 0, generos: (pt.genres || []).map((g) => g.name),
    classificacao: (br?.rating || br?.release_dates?.map((x) => x.certification).find(Boolean) || "").trim(),
    elenco: (pt.credits?.cast || []).slice(0, 12).map((c) => ({ nome: c.name, papel: c.character || "", foto: c.profile_path || "" })),
    por: tipo === "serie" ? (pt.created_by || []).map((c) => c.name) : (pt.credits?.crew || []).filter((c) => c.job === "Director").map((c) => c.name),
    temporadas: {}
  };
}
export async function temporada(id, n) {
  const [pt, en] = await Promise.all(["pt-BR", "en-US"].map((language) => pedir(`/tv/${id}/season/${n}`, { language })));
  if (!pt && !en) return {};
  const eps = {};
  for (const [l, d] of [["pt", pt], ["en", en]]) for (const e of d?.episodes || []) {
    const x = eps[e.episode_number] ||= { foto: e.still_path || "", minutos: e.runtime || 0, data: e.air_date || "" };
    x[l] = { titulo: e.name || "", sinopse: e.overview || "" };
  }
  return eps;
}
