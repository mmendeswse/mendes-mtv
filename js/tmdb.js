/* Fichas do TMDB. O que sai do computador é só o texto da busca (nome e ano) e a chave. */
import { ajustes } from "./banco.js";
import { normalizar } from "./nomes.js";
import { generico } from "./casar.js";

const API = "https://api.themoviedb.org/3";
export const imagem = (c, tam) => (!c ? "" : c.startsWith("data:") ? c : `https://image.tmdb.org/t/p/${tam}${c}`);
export class ErroTMDB extends Error { constructor(tipo, msg) { super(msg); this.tipo = tipo; } }
export const CAPA = /^\/[\w-]+\.(jpg|jpeg|png|webp)$/i;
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
const resumo = (tipo) => (r) => ({ id: r.id, tipo, titulo: r.title || r.name, original: r.original_title || r.original_name, ano: +(r.release_date || r.first_air_date || "").slice(0, 4) || null, poster: r.poster_path, sinopse: r.overview, votos: r.vote_count || 0 });
export async function buscar(tipo, texto, ano, language = "pt-BR") {
  // em pt-BR a resposta traz o nome em português e o original, então os dois podem casar com o arquivo
  const r = await pedir("/search/" + rotaTipo(tipo), { query: texto, language, [tipo === "serie" ? "first_air_date_year" : "year"]: ano });
  return (r?.results || []).map(resumo(tipo));
}
export function melhor(resultados, titulo, ano) {
  let m = null, pm = -99;
  resultados.slice(0, 20).forEach((r, i) => {
    const dif = ano && r.ano ? Math.abs(r.ano - ano) : null;
    const p = (mesmoNome(r, titulo) ? 3 : 0) + Math.min(1.5, Math.log10(r.votos + 1) / 2) + (dif === null ? 0 : dif === 0 ? 3 : dif === 1 ? 1.5 : -2) - i * 0.35 - (r.poster ? 0 : 1.5);
    if (p > pm) { pm = p; m = r; }
  });
  return m;
}
const mesmoNome = (r, n) => [r.titulo, r.original, r.ingles].some((x) => x && normalizar(x) === normalizar(n));
/** Procura no tipo que o nome do arquivo sugere; sem resultado, procura no outro: um seriado pode estar na pasta de filmes.
    Se nenhum filme tem exatamente esse nome e uma série tem, vale a série. */
export async function identificar(tipo, info) {
  const a = await procurar(tipo, info), so = (r) => r && { id: r.id, tipo: r.tipo };
  if (!a) return so(await procurar(tipo === "serie" ? "filme" : "serie", info));
  if (tipo === "filme" && !mesmoNome(a, info.titulo)) {
    const s = melhor(await buscar("serie", info.titulo, info.ano), info.titulo, info.ano); if (s && mesmoNome(s, info.titulo)) return so(s);
  }
  return so(a);
}
async function procurar(tipo, info) {
  const nomes = [info.titulo, ...(info.alternativas || [])], tentativas = [];
  for (const n of nomes) if (info.ano) tentativas.push([n, info.ano]);
  for (const n of nomes) tentativas.push([n, null]);
  if (info.ano) tentativas.push([`${info.titulo} ${info.ano}`, null]);   // "Wonder Woman 1984"
  for (const [n, a] of tentativas) {
    const l = await buscar(tipo, n, a); if (!l.length) continue;
    if (!l.some((r) => mesmoNome(r, n))) {          // nem em português nem no original: compara também com o nome em inglês
      const en = new Map((await buscar(tipo, n, a, "en-US")).map((r) => [r.id, r.titulo])); for (const r of l) r.ingles = en.get(r.id) || "";
    }
    return melhor(l, n, info.ano);
  }
  return null;
}

const estudio = (d) => (d?.production_companies?.[0] || d?.networks?.[0])?.name || "";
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
    id, tipo, em: Date.now(), en: { ...lingua(en), logo: logo("en") }, pt: { ...lingua(pt), logo: logo("pt") }, original: pt.original_title || pt.original_name || "", idioma: pt.original_language || "",
    fundo: pt.backdrop_path || en.backdrop_path || "", ano: +(pt.release_date || pt.first_air_date || "").slice(0, 4) || null,
    nota: pt.vote_count > 5 ? Math.round(pt.vote_average * 10) / 10 : 0, minutos: pt.runtime || 0, generos: (pt.genres || []).map((g) => g.name),
    classificacao: (br?.rating || br?.release_dates?.map((x) => x.certification).find(Boolean) || "").trim(),
    elenco: (pt.credits?.cast || []).slice(0, 12).map((c) => ({ nome: c.name, papel: c.character || "", foto: c.profile_path || "" })),
    por: tipo === "serie" ? (pt.created_by || []).map((c) => c.name) : (pt.credits?.crew || []).filter((c) => c.job === "Director").map((c) => c.name),
    estudio: estudio(pt), temporadas: {}, ...(tipo === "filme" ? { colecao: pt.belongs_to_collection?.id || null } : {})
  };
}
export const estudioDe = async (tipo, id) => estudio(await pedir(`/${rotaTipo(tipo)}/${id}`, { language: "pt-BR" }));
/** Só a sinopse em português, que o TMDB pode ter recebido depois. */
export const sinopseDe = async (tipo, id) => (await pedir(`/${rotaTipo(tipo)}/${id}`, { language: "pt-BR" }))?.overview?.trim() || "";
/** Só o idioma original, para fichas guardadas antes de o site precisar dele. */
export const idiomaDe = async (tipo, id) => (await pedir(`/${rotaTipo(tipo)}/${id}`, { language: "pt-BR" }))?.original_language || "";
/** As capas que o TMDB tem: primeiro as brasileiras, depois em português, inglês, idioma original e sem texto. */
export async function capas(tipo, id, idioma = "") {
  const r = await pedir(`/${rotaTipo(tipo)}/${id}/images`, { include_image_language: [...new Set(["pt", "en", idioma, "null"])].filter(Boolean).join(",") });
  const peso = (p) => (p.iso_639_1 === "pt" ? (p.iso_3166_1 === "BR" ? 0 : 1) : p.iso_639_1 === "en" ? 2 : p.iso_639_1 ? 3 : 4);
  return (r?.posters || []).map((p, i) => [peso(p), i, p.file_path]).filter((x) => CAPA.test(x[2])).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 48).map((x) => x[2]);
}
/** Todos os logos do título, em qualquer língua: [{ c: caminho, l: idioma ou "" }]. Os brasileiros vêm antes dos de Portugal. */
export async function logos(tipo, id) {
  const r = await pedir(`/${rotaTipo(tipo)}/${id}/images`), v = new Set();
  return (r?.logos || []).map((x) => ({ c: x.file_path.replace(/\.svg$/i, ".png"), l: x.iso_639_1 || "", br: x.iso_3166_1 === "BR" }))      // o TMDB entrega em PNG os que são SVG
    .filter((x) => CAPA.test(x.c) && !v.has(x.c) && v.add(x.c)).sort((a, b) => b.br - a.br).map(({ c, l }) => ({ c, l })).slice(0, 40);
}
/** Só a coleção de um filme cuja ficha foi guardada antes de o site mostrar sequências. */
export const colecaoDe = async (id) => (await pedir(`/movie/${id}`, { language: "pt-BR" }))?.belongs_to_collection?.id || null;
/** Os filmes de uma coleção já lançados, na ordem de lançamento. */
export async function colecao(id, hoje = new Date().toISOString().slice(0, 10)) {
  const [pt, en] = await Promise.all(["pt-BR", "en-US"].map((language) => pedir(`/collection/${id}`, { language })));
  const nomes = new Map((en?.parts || []).map((p) => [p.id, p]));
  const partes = (pt?.parts || []).filter((p) => p.release_date && p.release_date <= hoje).sort((a, b) => a.release_date.localeCompare(b.release_date))
    .map((p) => { const e = nomes.get(p.id) || p; return { id: p.id, ano: +p.release_date.slice(0, 4), original: p.original_title || "", en: { titulo: e.title || "", poster: e.poster_path || "" }, pt: { titulo: p.title || "", poster: p.poster_path || "" } }; });
  const limpo = (n) => (n || "").replace(/\s*[-–:]?\s*[([]?\s*(coleção|collection)\s*[)\]]?\s*$/i, "").replace(/^coleção\s+/i, "");
  return { em: Date.now(), pt: limpo(pt?.name), en: limpo(en?.name), partes };
}
/** Os números das temporadas, sem os especiais. */
export const listaTemporadas = async (id) => ((await pedir(`/tv/${id}`, { language: "pt-BR" }))?.seasons || []).filter((s) => s.season_number > 0 && s.episode_count).map((s) => s.season_number);
/** { número da temporada: ano em que começou }, sem os especiais. */
export const anosDasTemporadas = async (id) => Object.fromEntries(((await pedir(`/tv/${id}`, { language: "pt-BR" }))?.seasons || []).filter((s) => s.season_number > 0 && s.episode_count && s.air_date).map((s) => [s.season_number, +s.air_date.slice(0, 4)]));
/** Os códigos da série em outros guias. */
export const codigos = async (id) => { const r = await pedir(`/tv/${id}/external_ids`); return { tvdb: r?.tvdb_id || "", imdb: r?.imdb_id || "" }; };
export async function temporada(id, n) {
  const [pt, en] = await Promise.all(["pt-BR", "en-US"].map((language) => pedir(`/tv/${id}/season/${n}`, { language })));
  if (!pt && !en) return {};
  // o que falta em português do Brasil pode existir no de Portugal
  if (pt?.episodes?.some((e) => !e.overview)) {
    const pp = new Map(((await pedir(`/tv/${id}/season/${n}`, { language: "pt-PT" }))?.episodes || []).map((e) => [e.episode_number, e]));
    for (const e of pt.episodes) { const x = pp.get(e.episode_number); if (x && !e.overview) e.overview = x.overview || ""; if (x?.name && generico(e.name)) e.name = x.name; }
  }
  const eps = {};
  for (const [l, d] of [["pt", pt], ["en", en]]) for (const e of d?.episodes || []) {
    const x = eps[e.episode_number] ||= { foto: e.still_path || "", minutos: e.runtime || 0, data: e.air_date || "" };
    x[l] = { titulo: e.name || "", sinopse: e.overview || "" };
  }
  return eps;
}
