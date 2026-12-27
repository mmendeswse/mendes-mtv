/* Guarda no navegador: a permissão da pasta, a lista de arquivos e as fichas do TMDB (IndexedDB);
   perfis, ajustes, progresso e lista de cada um (localStorage). Tudo com o prefixo "mendes-mtv", porque os
   outros apps do mesmo endereço github.io dividem o mesmo armazenamento. */
let bd;
const abrir = () => bd ||= new Promise((ok, erro) => {
  const p = indexedDB.open("mendes-mtv", 1);
  p.onupgradeneeded = () => { p.result.createObjectStore("geral"); p.result.createObjectStore("fichas"); };
  p.onsuccess = () => ok(p.result); p.onerror = () => erro(p.error);
});
const pedir = async (loja, modo, f) => { const t = (await abrir()).transaction(loja, modo), r = f(t.objectStore(loja)); return new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error); }); };
export const ler = (k) => pedir("geral", "readonly", (s) => s.get(k));
export const gravar = (k, v) => pedir("geral", "readwrite", (s) => s.put(v, k));
export const gravarFicha = (k, v) => pedir("fichas", "readwrite", (s) => s.put(v, k));
export async function lerFichas() {
  const t = (await abrir()).transaction("fichas", "readonly").objectStore("fichas"), a = t.getAllKeys(), b = t.getAll();
  await new Promise((ok, erro) => { b.onsuccess = ok; b.onerror = () => erro(b.error); });
  return new Map(a.result.map((k, i) => [k, b.result[i]]));
}

const P = "mendes-mtv:";
const lerLS = (k, padrao) => { try { return { ...padrao, ...JSON.parse(localStorage.getItem(P + k) || "{}") }; } catch { return { ...padrao }; } };
/* Cada perfil tem o seu progresso, a sua lista e os seus gostos (idiomas, legenda, volume).
   A pasta, a chave do TMDB, as fichas e as correções são de todos.
   O primeiro perfil (p1) usa os nomes antigos, sem sufixo: quem já usava o site não perde nada. */
// junto: já passou para o seletor único de idioma, em que os nomes dos títulos acompanham as sinopses
const GOSTOS = { titulos: "pt", sinopses: "pt", junto: true, proximo: true, legenda: "pt", buscarLegenda: true, tamanhoLegenda: 100, volume: 1 };
const sufixo = (id) => (id === "p1" ? "" : "@" + id);
const salvar = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { console.warn(e); return false; } };
const gostosDe = (x) => Object.fromEntries(Object.keys(GOSTOS).filter((k) => typeof x?.[k] === typeof GOSTOS[k]).map((k) => [k, x[k]]));

export const perfis = lerLS("perfis", { atual: "p1", todos: [] });
if (!Array.isArray(perfis.todos) || !perfis.todos.length) perfis.todos = [{ id: "p1", nome: "", avatar: {} }];
if (!perfis.todos.some((p) => p.id === perfis.atual)) perfis.atual = perfis.todos[0].id;
export const perfilAtual = () => perfis.todos.find((p) => p.id === perfis.atual);
export const salvarPerfis = () => salvar("perfis", perfis);

export const ajustes = { ...lerLS("ajustes", { chave: "", caminho: "" }) };
export const progresso = {}, lista = {}, audios = {};    // audios: grupo → { idioma, titulo } escolhido naquela série ou filme
export const correcoes = lerLS("correcoes", {});     // grupo → título certo no TMDB: "serie:31581" (ou só o número, nos antigos)
export const visuais = lerLS("visuais", {});         // grupo → { titulo, poster, logo, anime }: o que a pessoa escolheu. logo: caminho no TMDB, imagem "data:" ou "nenhum"

// os objetos são os mesmos a vida toda; ao trocar de perfil, muda só o conteúdo
const encher = (alvo, novo) => { for (const k of Object.keys(alvo)) delete alvo[k]; Object.assign(alvo, novo); };
function lerGostos(id) {
  const x = { ...(id === "p1" ? gostosDe(lerLS("ajustes", {})) : {}), ...gostosDe(lerLS("gostos" + sufixo(id), {})) }, r = { ...GOSTOS, ...x };
  if (!x.junto && r.titulos !== "original") r.titulos = r.sinopses;
  return r;
}
export function usarPerfil(id) {
  perfis.atual = id; salvarPerfis();
  encher(progresso, lerLS("progresso" + sufixo(id), {})); encher(lista, lerLS("lista" + sufixo(id), {})); encher(audios, lerLS("audios" + sufixo(id), {}));
  Object.assign(ajustes, lerGostos(id));
}
usarPerfil(perfis.atual);
const novoId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export function criarPerfil(dados) { const p = { id: novoId(), nome: "", avatar: {}, ...dados }; perfis.todos.push(p); if (!salvarPerfis()) { perfis.todos.pop(); return null; } return p; }
export function excluirPerfil(id) {
  if (perfis.todos.length < 2) return;
  perfis.todos = perfis.todos.filter((p) => p.id !== id);
  for (const k of ["progresso", "lista", "audios", "gostos"]) localStorage.removeItem(P + k + sufixo(id));
  if (perfis.atual === id) usarPerfil(perfis.todos[0].id); else salvarPerfis();
}

export const salvarAjustes = () => { salvar("ajustes", { chave: ajustes.chave, caminho: ajustes.caminho }); salvar("gostos" + sufixo(perfis.atual), gostosDe(ajustes)); };
export const salvarProgresso = () => salvar("progresso" + sufixo(perfis.atual), progresso);
export const salvarLista = () => salvar("lista" + sufixo(perfis.atual), lista);
export const salvarAudios = () => salvar("audios" + sufixo(perfis.atual), audios);
export const salvarCorrecoes = () => salvar("correcoes", correcoes);
export const salvarVisuais = () => salvar("visuais", visuais);

export function exportar() {                          // a chave do TMDB não vai no arquivo
  return JSON.stringify({ app: "mendes-mtv", versao: 2, data: new Date().toISOString(), caminho: ajustes.caminho, correcoes, visuais,
    perfis: perfis.todos.map(({ id, nome, avatar }) => ({ nome, avatar, gostos: lerGostos(id), progresso: lerLS("progresso" + sufixo(id), {}), lista: lerLS("lista" + sufixo(id), {}), audios: lerLS("audios" + sufixo(id), {}) })) }, null, 1);
}
const objeto = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
/** Só aceita o que o próprio site grava: um arquivo mexido não injeta endereço nem código. */
export function avatarSeguro(a) {
  a = objeto(a); const r = {}, src = a.img?.src;
  if (typeof src === "string" && /^(data:image\/(jpeg|png|webp);base64,[\w+/=]+|https:\/\/s4\.anilist\.co\/[\w\-./]+)$/.test(src)) {
    r.img = { src, nome: String(a.img.nome || "").slice(0, 80) };
    if (/^https:\/\/s4\.anilist\.co\/[\w\-./]+$/.test(a.img.url)) r.img.url = a.img.url;
    if (/^https:\/\/anilist\.co\/[\w\-./]+$/.test(a.img.link)) r.img.link = a.img.link;
  }
  if (typeof a.emoji === "string") r.emoji = a.emoji.slice(0, 16);
  if (/^#[0-9a-f]{6}$/i.test(a.cor)) r.cor = a.cor;
  return r;
}
function juntar(id, x) {                              // em cada item vale o registro mais recente
  const p = lerLS("progresso" + sufixo(id), {}), l = lerLS("lista" + sufixo(id), {}), s = lerLS("audios" + sufixo(id), {});
  for (const [k, v] of Object.entries(objeto(x.progresso))) if (v && typeof v === "object" && (!p[k] || (p[k].q || 0) < (v.q || 0))) p[k] = { t: +v.t || 0, d: +v.d || 0, v: !!v.v, q: +v.q || 0, ...(v.f ? { f: 1 } : {}) };
  for (const [k, v] of Object.entries(objeto(x.lista))) l[k] ||= +v || Date.now();
  for (const [k, v] of Object.entries(objeto(x.audios))) if (v && typeof v === "object") s[k] ||= { idioma: String(v.idioma || "").slice(0, 12), titulo: String(v.titulo || "").slice(0, 80) };
  salvar("audios" + sufixo(id), s); salvar("progresso" + sufixo(id), p); salvar("lista" + sufixo(id), l);
  salvar("gostos" + sufixo(id), { ...lerGostos(id), ...gostosDe(objeto(x.gostos)) });
}
export function importar(texto) {
  const d = JSON.parse(texto);
  if (d?.app !== "mendes-mtv") throw new Error("não é um backup do MENDES MTV");
  const antigo = !Array.isArray(d.perfis), caminho = antigo ? d.ajustes?.caminho : d.caminho;
  if (typeof caminho === "string" && caminho) ajustes.caminho = caminho;
  if (antigo) juntar(perfis.atual, { progresso: d.progresso, lista: d.lista, gostos: d.ajustes });
  else for (const x of d.perfis.map(objeto)) {
    const nome = String(x.nome || "").slice(0, 30), igual = (p) => p.nome.trim().toLowerCase() === nome.trim().toLowerCase();
    let p = perfis.todos.find(igual);
    // aparelho novo: o perfil vazio que já existe vira o primeiro do backup
    if (!p) { p = perfis.todos.find((y) => !y.nome); if (p) Object.assign(p, { nome, avatar: avatarSeguro(x.avatar) }); else p = criarPerfil({ nome, avatar: avatarSeguro(x.avatar) }); }
    if (p) juntar(p.id, x);
  }
  for (const [k, v] of Object.entries(objeto(d.correcoes))) if (/^((filme|serie):)?\d+$/.test(v)) correcoes[k] = v;
  for (const [k, v] of Object.entries(objeto(d.visuais))) {
    const x = {}; if (typeof v?.titulo === "string" && v.titulo) x.titulo = v.titulo.slice(0, 120);
    if (typeof v?.poster === "string" && /^\/[\w-]+\.(jpg|jpeg|png|webp)$/i.test(v.poster)) x.poster = v.poster;
    if (typeof v?.logo === "string" && /^(nenhum|\/[\w-]+\.(jpg|jpeg|png|webp)|data:image\/(png|webp);base64,[\w+/=]{1,200000})$/i.test(v.logo)) x.logo = v.logo;
    if (typeof v?.anime === "boolean") x.anime = v.anime;
    if (Object.keys(x).length) visuais[k] = x;
  }
  salvarCorrecoes(); salvarVisuais(); salvar("ajustes", { chave: ajustes.chave, caminho: ajustes.caminho });
  usarPerfil(perfis.atual);
}
