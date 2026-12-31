/* Junta arquivos + fichas + progresso nos títulos que aparecem na tela. */
import * as banco from "./banco.js";
import * as pasta from "./pasta.js";
import * as tmdb from "./tmdb.js";
import * as tvmaze from "./tvmaze.js";
import { batizar } from "./batismo.js";
import { geral } from "./exibido.js";
import { soNumero, tituloDe } from "./titulo.js";
import { alinharTemporada, anoDosNomes, corrida, emLinha, fichaDe, generico, noOutroGuia, temSinopse, temporadaDoAno } from "./casar.js";
import { interpretar, legendasDoVideo, normalizar, semExtensao, nomeDoDVD } from "./nomes.js";
import { ajustes, progresso, lista, correcoes, visuais } from "./banco.js";

export const eventos = new EventTarget();
const avisar = (tipo, detalhe) => eventos.dispatchEvent(new CustomEvent(tipo, { detail: detalhe }));

export const B = { pasta: null, nome: "", arquivos: [], legendas: [], fichas: new Map(), itens: [], porId: new Map(), varrendo: false, buscando: null, parou: "" };

export async function carregar() {
  const [h, indice, fichas] = await Promise.all([banco.ler("pasta"), banco.ler("indice"), banco.lerFichas()]);
  B.pasta = h || null; B.nome = h?.name || indice?.nome || ""; B.fichas = fichas;
  if (indice) { B.arquivos = indice.arquivos; B.legendas = indice.legendas; interpretarTudo(); montar(); }
}

let infos = [];
function interpretarTudo() {
  const irmaos = {};
  const dir = (c) => c.slice(0, c.lastIndexOf("/") + 1);
  for (const a of B.arquivos) irmaos[dir(a.caminho)] = (irmaos[dir(a.caminho)] || 0) + 1;
  infos = B.arquivos.map((a) => { const n = irmaos[dir(a.caminho)]; return { ...a, irmaos: n, ...interpretar(nomeDoDVD(a.caminho, B.nome), { raiz: B.nome, irmaos: n }) }; });
}

/** O TMDB repete o nome original quando não há tradução; se ele não está no nosso alfabeto, vale o da outra língua. */
const legivel = (n) => (n && !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(n) ? n : "");
const VAZIA = { titulo: "", sinopse: "", poster: "", slogan: "", logo: "" };
const ordem = (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true, sensitivity: "base" });
/** A mesma lista, com os filmes de cada sequência juntos e na ordem de assistir, no lugar do que vinha antes. */
export function emSequencia(itens) {
  const grupos = new Map(), r = [];
  for (const i of itens) {
    const k = i.colecao && i.ficha.colecao; if (!k) { r.push([i]); continue; }
    if (!grupos.has(k)) { grupos.set(k, []); r.push(grupos.get(k)); } grupos.get(k).push(i);
  }
  for (const g of grupos.values()) g.sort((a, b) => a.colecao.parte - b.colecao.parte);
  return r.flat();
}

export function montar() {
  const grupos = new Map();
  for (const f of infos) {
    const ficha = B.fichas.get(f.grupo), id = ficha?.id ? `${ficha.tipo || f.tipo}-${ficha.id}` : f.grupo;
    let it = grupos.get(id);
    if (!it) grupos.set(id, it = { id, tipo: ficha?.id && ficha.tipo === "serie" ? "serie" : f.tipo, ficha: ficha?.id ? ficha : null, info: f, chaves: new Set(), arquivos: [], adicionado: 0 });
    else if (it.ficha && !it.chaves.has(f.grupo)) it.ficha = { ...it.ficha, temporadas: { ...ficha.temporadas, ...it.ficha.temporadas } };   // temporadas em pastas de nomes diferentes
    if (f.tipo === "serie") it.tipo = "serie";
    it.chaves.add(f.grupo); it.arquivos.push(f); it.adicionado = Math.max(it.adicionado, f.data || 0);
  }
  B.itens = emSequencia([...grupos.values()].map(vestir).sort(ordem));
  B.porId = new Map(B.itens.map((i) => [i.id, i]));
}

/** A pasta tem o nome brasileiro de um título que não é de língua inglesa, como "Chaves". */
const nomeBrasileiro = (f, titulos) => !!f?.pt.titulo && titulos.some((n) => normalizar(n) === normalizar(f.pt.titulo));
/** Obra brasileira aparece em português; estrangeira que não é em inglês também, se a pasta estiver com o nome brasileiro. */
function linguaDe(it) {
  const f = it.ficha, T = ajustes.titulos; if (T !== "en" || !f?.pt.titulo) return T;
  const pt = f.idioma ? f.idioma === "pt" : f.original === f.pt.titulo && f.original !== f.en.titulo;
  return pt || ehConhecido(f) || (f.idioma && f.idioma !== "en" && nomeBrasileiro(f, it.arquivos.map((a) => a.titulo))) ? "pt" : T;
}
/** O logo na língua do nome mostrado; sem ele, o de outra língua. "exato": o nome foi escolhido de propósito, então só serve logo com esse mesmo nome. */
function logoDe(f, T, exato, titulo) {
  if (!f) return "";
  const l = f.logos || [f.pt, f.en].flatMap((x, i) => (x.logo ? [{ c: x.logo, l: i ? "en" : "pt" }] : [])), orig = f.idioma || "";
  const nome = { pt: f.pt.titulo, en: f.en.titulo, [orig || "-"]: f.original }, ordem = T === "pt" ? ["pt", "en", "", orig] : T === "original" ? [orig, "", "en", "pt"] : ["en", "", "pt", orig];
  const igual = (x) => normalizar(nome[x] || "") === normalizar(titulo);
  if (exato) { const x = ["pt", "en", orig].filter(igual).map((y) => l.find((z) => z.l === y)).find(Boolean) || (igual("pt") || igual("en") || igual(orig) ? l.find((z) => !z.l) : null); return x?.c || ""; }
  return (ordem.map((x) => l.find((y) => y.l === x)).find(Boolean) || l[0])?.c || "";
}
/** Títulos cuja imagem de fundo no TMDB é ruim: a arte que entra nos quadros deitados, com o nome já escrito nela ou com a marca do programa, que é um recorte do pôster. */
const QUADROS = { "serie:45816": { c: "/kaSI0nm8iPwx17DGVhFoLOLIIHN.jpg" }, "serie:12161": { c: "/1OIkmo1stDvzX6JdKNFnUhDR2iX.jpg", marca: "/AgiEHkS9rJHiQmkfpdLpfEmW9b2.jpg" } };     // Da Cor do Pecado; Casseta & Planeta, Urgente!
function vestir(it) {
  const f = it.ficha, T = it.lingua = linguaDe(it), v = [...it.chaves].map((k) => visuais[k]).find(Boolean) || {}, t = f?.[T === "pt" ? "pt" : "en"] || VAZIA, o = f?.[T === "pt" ? "en" : "pt"] || VAZIA;
  const s = ajustes.sinopses === "pt" && f?.pt2?.sinopse ? { ...f.pt, sinopse: f.pt2.sinopse } : f?.[ajustes.sinopses] || VAZIA, s2 = f?.[ajustes.sinopses === "pt" ? "en" : "pt"] || VAZIA;
  it.titulo = (T === "original" ? f?.original : legivel(t.titulo)) || legivel(o.titulo) || t.titulo || it.info.titulo;
  it.outros = f ? [f.en.titulo, f.pt.titulo, f.original] : [];
  it.automatico = { titulo: it.titulo, poster: t.poster || o.poster }; it.visual = v; if (v.titulo) it.titulo = v.titulo;
  it.busca = normalizar([it.titulo, ...it.outros, it.info.titulo, ...(f?.elenco || []).slice(0, 6).map((c) => c.nome), ...(f?.por || [])].join(" "));
  it.sinopse = s.sinopse || s2.sinopse; it.sinopseReserva = !s.sinopse && !!s2.sinopse; it.slogan = s.slogan;
  it.poster = v.poster || it.automatico.poster;
  const automatico = logoDe(f, T, T !== ajustes.titulos || !!v.titulo, it.titulo);
  it.automatico.logo = automatico; it.logo = v.logo === "nenhum" ? "" : v.logo || automatico; it.fundo = f?.fundo || ""; it.estudio = f?.estudio || ""; it.quadro = QUADROS[`${f?.tipo || it.tipo}:${f?.id}`] || null;
  it.ano = f?.ano || it.info.ano; it.nota = f?.nota || 0; it.minutos = f?.minutos || 0; it.generos = f?.generos || []; it.classificacao = f?.classificacao || "";
  it.automatico.anime = it.generos.includes("Animação"); it.anime = v.anime ?? it.automatico.anime;       // animes e desenhos ficam só em Anime
  it.colecao = it.tipo === "filme" ? sequencia(f) : null;
  if (it.tipo === "serie") montarEpisodios(it); else montarFilme(it);
  return it;
}
/** Em que parte da sequência este filme está: { nome, parte, partes }. Coleção de um filme só não conta. */
function sequencia(f) {
  const c = f?.colecao && B.fichas.get("colecao:" + f.colecao), i = c ? c.partes.findIndex((p) => p.id === f.id) : -1;
  if (i < 0 || c.partes.length < 2) return null;
  const T = ajustes.titulos, o = T === "pt" ? "en" : "pt", l = T === "pt" ? "pt" : "en";
  return { nome: c[l] || c[o], parte: i + 1, partes: c.partes.map((p) => ({ id: p.id, ano: p.ano, titulo: (T === "original" && p.original) || legivel(p[l].titulo) || legivel(p[o].titulo) || p[l].titulo, poster: p[l].poster || p[o].poster })) };
}
function montarFilme(it) {
  // cada arquivo é uma versão; partes (CD1, CD2) formam uma sequência
  it.videos = it.arquivos.map((a) => ({ chave: a.grupo + (a.parte ? "|p" + a.parte : ""), item: it, arquivo: a, parte: a.parte || 0, titulo: it.titulo, sub: a.parte ? "Parte " + a.parte : a.versao || "" }))
    .sort((a, b) => a.parte - b.parte || b.arquivo.versao.localeCompare(a.arquivo.versao));
}
function montarEpisodios(it) {
  // a mesma escolha vale para os nomes e as sinopses dos episódios; em inglês, o seriado brasileiro continua com os nomes em português
  const mapa = new Map(), S = ajustes.sinopses, T = S === "pt" || (it.lingua === "pt" && ajustes.titulos !== "pt") ? "pt" : "en";
  const guias = {};        // por temporada: em que número do TMDB está cada arquivo
  for (const a of it.arquivos) if (a.tipo !== "filme" && a.episodios.length) (guias[a.temporada] ||= []).push({ e: a.episodios[0], nome: a.nomeEpisodio });
  for (const t in guias) guias[t] = alinharTemporada(guias[t], it.ficha?.temporadas?.[t], it.ficha?.mais?.t[t]);
  for (let a of it.arquivos) {
    // arquivo com nome de filme que o TMDB diz ser seriado: entra na temporada 1, com o próprio nome
    if (a.tipo === "filme") a = { ...a, temporada: 1, episodios: [], nomeEpisodio: semExtensao(a.caminho.split("/").pop()) };
    const e = a.episodios[0] ?? null, nome = a.caminho.split("/").pop();
    const k = `${a.temporada}x${e ?? nome}`;
    const antiga = a.grupo + (a.parte ? "|p" + a.parte : "");     // onde parou, de quando ainda contava como filme
    if (a.tipo === "filme" && it.arquivos.length === 1 && progresso[antiga]) progresso[`${a.grupo}|${k}`] ||= progresso[antiga];
    if (mapa.has(k)) { mapa.get(k).versoes.push(a); continue; }
    const eps = it.ficha?.temporadas?.[a.temporada], mais = it.ficha?.mais?.t[a.temporada], g = e !== null ? guias[a.temporada]?.get(e) : null, d = fichaDe(eps, g);
    const n2 = e !== null && !temSinopse(d) ? noOutroGuia({ e, nome: a.nomeEpisodio }, d, eps, mais) : null, x = n2 !== null ? mais[n2] : null, outra = (l) => (l === "pt" ? "en" : "pt");
    const nomes = [T === "pt" && d?.pt2?.titulo, d?.[T]?.titulo, d?.[outra(T)]?.titulo].map((y) => (y && g?.parte ? `${y} (${g.parte})` : y));      // o TMDB tem as partes juntas
    const doGuia = [T === "pt" && x?.pt2?.titulo, x?.en.titulo], so = soNumero(a.nomeEpisodio), doArquivo = a.nomeEpisodio && !so && normalizar(a.nomeEpisodio) !== normalizar(x?.en.titulo) ? [a.nomeEpisodio] : [];
    const achada = (S === "pt" && d?.pt2?.sinopse) || d?.[S]?.sinopse || d?.[outra(S)]?.sinopse || (S === "pt" && x?.pt2?.sinopse) || x?.en.sinopse || "", ano = so && /^(19|20)\d\d$/.test(a.nomeEpisodio) ? a.nomeEpisodio : "";
    const comum = achada || e === null || !it.ficha ? null : geral({ data: d?.data, ano, sobre: it.sinopse, serie: it.titulo, temporada: a.temporada, episodio: e }, S);
    const sinopse = achada || comum?.sinopse || "";
    // sem nome em lugar nenhum: em português, o nome é criado (abaixo); em inglês, sai da descrição, da data ou do número
    const semNome = () => (e === null ? nome : tituloDe(achada) || comum?.titulo || "Episódio " + e + (ano ? ` (${ano})` : ""));
    const conhecido = [...nomes, ...doArquivo, ...doGuia].find((y) => !generico(y)), criar = !conhecido && e !== null && S === "pt" && !!it.ficha;
    mapa.set(k, {
      chave: `${a.grupo}|${k}`, item: it, arquivo: a, versoes: [a], temporada: a.temporada, episodio: e,
      numero: e === null ? "" : a.episodios.length > 1 ? `${e}–${a.episodios.at(-1)}` : String(e),
      titulo: conhecido || semNome(), criar: criar && { descricao: achada, noGuia: { id: it.ficha.id, t: it.ficha.guias?.[a.temporada]?.n || a.temporada, n: g?.n } },
      sinopse, geral: !!comum, foto: g?.parte ? "" : d?.foto || "", minutos: g?.parte ? 0 : d?.minutos || 0, guia: { n: d ? g.n : null, ns: d ? g.ns || [g.n] : [], mais: n2 }
    });
  }
  // especiais por último
  it.videos = [...mapa.values()].sort((a, b) => (a.temporada || 999) - (b.temporada || 999) || (a.episodio ?? 9999) - (b.episodio ?? 9999) || a.titulo.localeCompare(b.titulo));
  const usados = new Set(it.videos.filter((v) => !v.criar).map((v) => v.titulo)), comedia = it.generos.includes("Comédia");
  for (const v of it.videos) if (v.criar) v.titulo = batizar({ ...v.criar, temporada: v.temporada, episodio: v.episodio, comedia }, usados);
  for (const v of it.videos) v.sub = `T${v.temporada}${v.numero ? ":E" + v.numero : ""}`;
  it.temporadas = [...new Set(it.videos.map((v) => v.temporada))];
}
export const nomeTemporada = (n) => (n === 0 ? "Especiais" : "Temporada " + n);

/* ---------- pasta ---------- */
export const trocarPasta = async (soltos) => usarPasta(await pasta.escolher(soltos));
export async function usarPasta(h) {
  const antes = { pasta: B.pasta, nome: B.nome };
  B.pasta = h; B.nome = h.name;
  try { await atualizar({ nova: true }); } catch (e) { Object.assign(B, antes); throw e; }
  await banco.gravar("pasta", h.mapa ? null : h);   // arquivos do iPad não podem ser guardados entre visitas
  navigator.storage?.persist?.();
}
export async function atualizar({ nova = false } = {}) {
  if (B.varrendo || !B.pasta) return null;
  B.varrendo = true; avisar("estado");
  try {
    const r = await pasta.varrer(B.pasta, (n) => avisar("varrendo", n));
    // HD desconectado ou pasta esvaziada: não apaga a biblioteca que já estava montada
    if (!r.videos.length && (nova || B.arquivos.length)) throw new Error(nova ? "semvideos" : "vazia");
    const datas = new Map(nova ? [] : B.arquivos.map((a) => [a.caminho, a.data])), novos = r.videos.filter((c) => !datas.has(c));
    let i = 0;
    await Promise.all(Array.from({ length: 8 }, async () => { while (i < novos.length) { const c = novos[i++]; try { datas.set(c, (await pasta.abrir(B.pasta, c)).lastModified); } catch { datas.set(c, 0); } } }));
    B.arquivos = r.videos.map((caminho) => ({ caminho, data: datas.get(caminho) || 0 })); B.legendas = r.legendas;
    interpretarTudo(); montar();
    await banco.gravar("indice", { nome: B.nome, arquivos: B.arquivos, legendas: B.legendas });
    return { total: r.videos.length, novos: novos.length, erros: r.erros };
  } finally { B.varrendo = false; avisar("estado"); avisar("mudou"); if (B.itens.length) completar(); }
}

/* ---------- fichas do TMDB ---------- */
const DIA = 864e5, BUSCA = 2;                        // BUSCA muda quando a procura melhora: o que não foi achado é procurado de novo
let repetir = null;
/** Seriados com nome brasileiro que a busca do TMDB confunde com outros. */
const CONHECIDOS = { chaves: "serie:47", "chaves do 8": "serie:47", "chaves do oito": "serie:47", "el chavo del ocho": "serie:47", chapolin: "serie:13023", "chapolin colorado": "serie:13023", "el chapulin colorado": "serie:13023" };
const ehConhecido = (f) => Object.values(CONHECIDOS).includes(`${f.tipo}:${f.id}`);
/** O título certo, quando a pessoa corrigiu, o nome do arquivo tem {tmdb-603} ou é um dos conhecidos. */
function certoDe(k, info) {
  const c = correcoes[k] || info.tmdb || CONHECIDOS[normalizar(info.titulo)]; if (!c) return null;
  const [, tipo, id] = /^(?:(filme|serie):)?(\d+)$/.exec(c) || [];
  return id ? { id: +id, tipo: tipo || info.tipo } : null;
}
const outra = (f, certo, info) => !!certo && (f.id !== certo.id || (f.tipo || info.tipo) !== certo.tipo);
function juntarGrupos() {
  const grupos = new Map();
  for (const f of infos) {
    let g = grupos.get(f.grupo); if (!g) grupos.set(f.grupo, g = { info: f, temporadas: new Map(), nomes: new Map() });
    if (f.tipo === "serie" && f.episodios.length) g.temporadas.set(f.temporada, [...(g.temporadas.get(f.temporada) || []), f.episodios[0]]), g.nomes.set(f.temporada, [...(g.nomes.get(f.temporada) || []), { e: f.episodios[0], nome: f.nomeEpisodio }]);
  }
  return grupos;
}
/** Falta a descrição de algum episódio do HD nesta temporada da ficha? */
function faltaSinopse(f, g, t) {
  const l = g.nomes.get(t) || [], eps = f.temporadas?.[t], r = alinharTemporada(l, eps, f.mais?.t[t]);
  return l.some((a) => !temSinopse(fichaDe(eps, r.get(a.e))));
}
/** Temporadas para procurar no outro guia: as que o TMDB deixou sem descrição. Confere de novo de tempos em tempos. */
function faltaMais(f, g, tudo) {
  if (!f.id || f.tipo === "filme") return [];
  return [...g.nomes.keys()].filter((t) => t > 0 && f.temporadas?.[t] && faltaSinopse(f, g, t) && (!f.mais?.t[t] || tudo || Date.now() - f.mais.em > 3 * DIA));
}
/** Numeração corrida numa ficha de antes de o site saber lidar com ela: busca na hora, uma vez. */
const emLinhaAgora = (f, g, t) => t === 1 && !f.corrida && corrida([...g.temporadas.keys()], g.temporadas.get(1), Object.keys(f.temporadas[1]).length);
/** As fichas novas da temporada, sem perder a tradução do que não mudou. */
function juntarTemporada(velha, nova) {
  const r = { ...velha, ...nova };
  for (const n in nova) if (velha?.[n]?.pt2) { const v = velha[n], pt2 = {}; for (const c in v.pt2) if (v.en?.[c] === nova[n].en?.[c] && v.pt?.[c] === nova[n].pt?.[c]) pt2[c] = v.pt2[c]; r[n] = { ...nova[n], pt2 }; }
  return r;
}
/** O ano que está nos arquivos da temporada ainda não foi comparado com o guia. */
const faltaAno = (f, g, t) => { const ano = anoDosNomes(g.nomes.get(t) || []); return !!ano && f.guias?.[t]?.ano !== ano; };
/** Temporadas que faltam na ficha, ou com episódio do HD que a ficha não tem ou tem sem descrição. */
function faltaTemporada(f, g, tudo) {
  if (!f.id || f.tipo === "filme") return [];
  return [...g.temporadas].filter(([t]) => !f.temporadas?.[t] || faltaAno(f, g, t) || (faltaSinopse(f, g, t) && (tudo || emLinhaAgora(f, g, t) || Date.now() - (f.conferida?.[t] || f.em) > DIA))).map(([t]) => t);
}
/** Filme com a sequência ainda não buscada, ou que não aparece na coleção guardada (procura de novo depois de uma semana). */
function faltaColecao(f, info, tudo) {
  if (!f.id || (f.tipo || info.tipo) !== "filme" || f.colecao === null) return false;
  if (f.colecao === undefined) return true;
  const c = B.fichas.get("colecao:" + f.colecao);
  return !c || ((tudo || !c.partes.some((p) => p.id === f.id)) && Date.now() - c.em > (tudo ? DIA : 7 * DIA));
}
/** Ficha sem a lista de logos ou sem o estúdio: pede uma vez. */
const faltaLogos = (f) => !!f.id && (f.logos === undefined || f.estudio === undefined);
/** Ficha antiga, sem o idioma, de uma pasta com o nome em português: precisa dele para escolher o nome. */
const faltaIdioma = (f, info) => !!f.id && f.idioma === undefined && f.pt.titulo !== f.en.titulo && nomeBrasileiro(f, [info.titulo]);
/** A sinopse do título ainda não existia em português quando a ficha foi guardada: confere de novo a cada semana. */
const faltaResumo = (f, tudo) => !!f.id && !f.pt.sinopse?.trim() && (tudo || Date.now() - (f.resumo || f.em) > 7 * DIA);
const colecoes = new Map();                          // dois filmes da mesma coleção não a pedem duas vezes
function pegarColecao(id) {
  if (!colecoes.has(id)) colecoes.set(id, tmdb.colecao(id).then(async (c) => { B.fichas.set("colecao:" + id, c); await banco.gravarFicha("colecao:" + id, c); }).finally(() => colecoes.delete(id)));
  return colecoes.get(id);
}
/** Vai ao TMDB só pelo que ainda não tem informação; o que já foi achado fica guardado e não é pedido de novo. */
export async function completar({ tudo = false } = {}) {
  if (B.buscando) { repetir = { tudo: tudo || !!repetir?.tudo }; return; }       // a pasta mudou no meio: confere de novo no fim
  repetir = null;
  const fila = [];
  if (ajustes.chave && navigator.onLine !== false) for (const [k, g] of juntarGrupos()) {
    const f = B.fichas.get(k);
    if (!f || outra(f, certoDe(k, g.info), g.info) || (!f.id && (tudo || f.busca !== BUSCA || Date.now() - f.em > 7 * DIA)) || faltaTemporada(f, g, tudo).length || faltaMais(f, g, tudo).length || faltaColecao(f, g.info, tudo) || faltaIdioma(f, g.info) || faltaLogos(f) || faltaResumo(f, tudo)) fila.push([k, g]);
  }
  if (fila.length) {
    B.buscando = { feito: 0, total: fila.length }; B.parou = ""; avisar("estado");
    let i = 0;
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (i < fila.length && !B.parou) {
        const [k, g] = fila[i++];
        try { await buscarFicha(k, g, { tudo }); avisar("ficha", k); }
        catch (e) { if (e.tipo) B.parou = e.tipo; else console.warn(k, e); }
        B.buscando.feito++; avisar("estado");
      }
    }));
    B.buscando = null; montar(); avisar("estado"); avisar("mudou");
    if (B.parou) avisar("parou", B.parou); else if (repetir) return completar(repetir);
  }
  avisar("completo", { tudo });
}
async function buscarFicha(k, g, { renovar = false, tudo = false } = {}) {
  const certo = certoDe(k, g.info); let f = B.fichas.get(k);
  if (!f?.id || renovar || outra(f, certo, g.info)) {
    const alvo = certo || (await tmdb.identificar(g.info.tipo, g.info));
    f = (alvo && (await tmdb.ficha(alvo.tipo, alvo.id))) || { id: null, em: Date.now(), busca: BUSCA };
  }
  for (const t of faltaTemporada(f, g, tudo)) {
    const ano = anoDosNomes(g.nomes.get(t) || []);
    if (faltaAno(f, g, t)) {        // "S01E11 - 1988": a temporada 1 da pasta é a de 1988, que no guia pode ser a 12
      const n = ano === f.ano ? t : temporadaDoAno(await tmdb.anosDasTemporadas(f.id), t, ano);        // o ano da série costuma vir em todos os arquivos: não diz a temporada
      if (n !== t) { const { [t]: _, ...velhas } = f.temporadas || {}, { [t]: __, ...mais } = f.mais?.t || {}; f = { ...f, temporadas: velhas, ...(f.mais ? { mais: { ...f.mais, t: mais } } : {}) }; }
      f = { ...f, guias: { ...f.guias, [t]: { ano, n } } };
    }
    const noGuia = (ano && f.guias?.[t]?.n) || t; let eps = await tmdb.temporada(f.id, noGuia);
    if (t === 1 && noGuia === 1 && corrida([...g.temporadas.keys()], g.temporadas.get(1), Object.keys(eps).length)) {
      const todas = { 1: eps }; for (const n of await tmdb.listaTemporadas(f.id)) todas[n] ||= await tmdb.temporada(f.id, n);
      eps = emLinha(todas); f = { ...f, corrida: true, ...(f.mais ? { mais: { ...f.mais, em: 0 } } : {}) };
    }
    f = { ...f, temporadas: { ...f.temporadas, [t]: juntarTemporada(f.temporadas?.[t], eps) }, conferida: { ...f.conferida, [t]: Date.now() } };
  }
  const mais = faltaMais(f, g, tudo);
  if (mais.length) try {
    const id = f.mais?.id || (await tvmaze.serie(await tmdb.codigos(f.id))), r = id ? await tvmaze.episodios(id) : {};
    if (r[1] && corrida([...g.temporadas.keys()], g.temporadas.get(1) || [], Object.keys(r[1]).length)) r[1] = emLinha(r);
    const t = { ...f.mais?.t }; for (const n of mais) t[n] = juntarTemporada(f.mais?.t[n], r[f.guias?.[n]?.n || n] || {});
    f = { ...f, mais: { id, em: Date.now(), t } };
  } catch (e) { if (e.tipo) throw e; console.warn("TVmaze:", e); }        // fica para a próxima vez
  if (faltaColecao(f, g.info, tudo)) {
    if (f.colecao === undefined) f = { ...f, colecao: await tmdb.colecaoDe(f.id) };
    if (faltaColecao(f, g.info, tudo)) await pegarColecao(f.colecao);
  }
  if (f.id && f.logos === undefined) f = { ...f, logos: await tmdb.logos(f.tipo || g.info.tipo, f.id) };
  if (f.id && f.estudio === undefined) f = { ...f, estudio: await tmdb.estudioDe(f.tipo || g.info.tipo, f.id) };
  if (faltaIdioma(f, g.info)) f = { ...f, idioma: await tmdb.idiomaDe(f.tipo || g.info.tipo, f.id) };
  if (faltaResumo(f, tudo)) {
    const sinopse = await tmdb.sinopseDe(f.tipo || g.info.tipo, f.id), { sinopse: _, ...pt2 } = f.pt2 || {};
    f = { ...f, resumo: Date.now(), ...(sinopse ? { pt: { ...f.pt, sinopse }, pt2 } : {}) };
  }
  B.fichas.set(k, f); await banco.gravarFicha(k, f);
}
/** Animes e desenhos de um lado, filmes e séries do outro. */
export const daSecao = (s) => B.itens.filter((i) => (s === "anime" ? i.anime : !i.anime && i.tipo === s));
/** Guarda o nome, a capa, o logo e a seção escolhidos; vazio volta ao automático. */
export function mudarVisual(it, { titulo, poster, logo, anime }) {
  const x = {}; if (titulo && titulo !== it.automatico.titulo) x.titulo = titulo; if (poster && poster !== it.automatico.poster) x.poster = poster; if (logo) x.logo = logo; if (typeof anime === "boolean" && anime !== it.automatico.anime) x.anime = anime;
  for (const k of it.chaves) if (Object.keys(x).length) visuais[k] = x; else delete visuais[k];
  const ok = banco.salvarVisuais(), k = [...it.chaves][0]; montar(); avisar("mudou"); avisar("completo", {});
  return ok === false ? null : B.itens.find((i) => i.chaves.has(k));
}
export async function corrigir(it, tipo, id) {
  const ks = [...it.chaves], grupos = juntarGrupos();
  for (const k of ks) { correcoes[k] = `${tipo}:${id}`; delete visuais[k]; }
  banco.salvarCorrecoes(); banco.salvarVisuais();
  for (const k of ks) await buscarFicha(k, grupos.get(k), { renovar: true });
  montar(); avisar("mudou"); avisar("completo", {});
  return B.itens.find((i) => i.chaves.has(ks[0]));
}

/* ---------- progresso e lista ---------- */
export const visto = (v) => !!progresso[v.chave]?.v;
export const fracao = (v) => { const p = progresso[v.chave]; return p?.v ? 1 : p?.d ? Math.min(1, p.t / p.d) : 0; };
export function anotar(v, t, d) {
  const p = progresso[v.chave] || {}, fim = d > 0 && (t / d > 0.95 || (d > 1200 && d - t < 120));
  progresso[v.chave] = { t: fim ? 0 : Math.floor(t), d: Math.floor(d), v: fim || (!!p.v && t < 60), q: Date.now() };
  banco.salvarProgresso();
}
export function marcar(videos, sim) {
  for (const v of videos) if (sim) progresso[v.chave] = { t: 0, d: progresso[v.chave]?.d || 0, v: true, q: Date.now() }; else delete progresso[v.chave];
  banco.salvarProgresso();
}
/** Duração em segundos: a do arquivo, se já tocou; senão a do TMDB. */
export const tamanho = (v) => progresso[v.chave]?.d || (v.minutos || (v.item.tipo === "filme" && !v.parte ? v.item.minutos : 0) || 0) * 60;
export const naLista = (it) => [...it.chaves].some((k) => lista[k]);
export function alternarLista(it) {
  if (naLista(it)) for (const k of it.chaves) delete lista[k]; else lista[[...it.chaves][0]] = Date.now();
  banco.salvarLista(); return naLista(it);
}
export const minhaLista = () => emSequencia(B.itens.filter(naLista).sort((a, b) => Math.max(...[...b.chaves].map((k) => lista[k] || 0)) - Math.max(...[...a.chaves].map((k) => lista[k] || 0))));

export const seguinte = (v) => { const l = v.item.videos, p = l[l.indexOf(v) + 1]; return p && (v.item.tipo === "serie" || (v.parte && p.parte > v.parte)) ? p : null; };
/** O que tocar ao apertar "Assistir": o que ficou no meio, ou o próximo depois do último visto. */
export function retomar(it) {
  const com = it.videos.filter((v) => progresso[v.chave]).sort((a, b) => progresso[b.chave].q - progresso[a.chave].q)[0];
  if (!com) return it.videos[0];
  return visto(com) ? seguinte(com) || (it.tipo === "serie" ? it.videos.find((v) => !visto(v)) : null) || it.videos[0] : com;
}
export const terminou = (it) => (it.tipo === "serie" ? it.videos.every(visto) : it.videos.some((v) => visto(v) && !seguinte(v)));
const ultimoDe = (it) => it.videos.map((v) => progresso[v.chave]).filter(Boolean).sort((a, b) => b.q - a.q)[0];
/** Tira de "Continuar assistindo" sem perder o ponto; assistir de novo traz de volta, porque anotar() refaz o registro. */
export function tirarDoContinuar(it) { const p = ultimoDe(it); if (p) p.f = 1; banco.salvarProgresso(); }
export function continuar() {
  const r = [];
  for (const it of B.itens) {
    const q = Math.max(0, ...it.videos.map((v) => progresso[v.chave]?.q || 0));
    if (!q || terminou(it) || ultimoDe(it).f) continue;
    const v = retomar(it);
    if (it.tipo === "serie" || (progresso[v.chave]?.t || 0) > 0 || it.videos.some(visto)) r.push({ item: it, video: v, q });
  }
  return r.sort((a, b) => b.q - a.q);
}
export const legendas = (v) => legendasDoVideo(v.arquivo.caminho, B.legendas, v.arquivo.irmaos);
export const arquivo = (caminho) => pasta.abrir(B.pasta, caminho);
export const acesso = async (pedir) => (B.pasta ? pasta.permissao(B.pasta, pedir) : "denied");
export const generos = (itens) => { const c = {}; for (const i of itens) for (const g of i.generos) c[g] = (c[g] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]); };
/** Uma legenda acabou de ser gravada ao lado de um vídeo. */
export async function novaLegenda(caminho) { if (!B.legendas.includes(caminho)) B.legendas = [...B.legendas, caminho].sort(); await banco.gravar("indice", { nome: B.nome, arquivos: B.arquivos, legendas: B.legendas }).catch(console.warn); }
