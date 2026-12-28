/* Procura a legenda em português no OpenSubtitles, confere com as falas do vídeo, acerta os tempos e guarda ao lado dele.
   Quem fala com a internet e com o disco é o programa (computador/principal.cjs) ou, no site, o js/servico.js. */
import { pc, podeGravar, suportado } from "./pasta.js";
import * as site from "./servico.js";
import { decodificar, lerLegenda, escreverLegenda } from "./legendas.js";
import { sincronizar } from "./sincronia.js";
import { normalizar } from "./nomes.js";
import { plural } from "./util.js";
import * as bib from "./biblioteca.js";

const faz = pc ? pc.legendas : site.legendas;
export const temBusca = () => !!faz;                 // no aplicativo do tablet, não
/** Sem o seletor de pastas do Chrome (Firefox, Safari, iPad), a legenda serve no player, mas não dá para gravar na pasta. */
export const temPasta = () => temBusca() && suportado() && (!!pc || !!bib.B.pasta?.requestPermission);
export const liberar = (pedir = false) => podeGravar(bib.B.pasta, pedir);
const TENTATIVAS = 3;                                // cada tentativa gasta um download do dia
class Erro extends Error { constructor(tipo, mais) { super(tipo); this.tipo = tipo; this.mais = mais; } }
export async function pedir(...x) { const r = await faz(...x); if (r.erro) throw new Erro(r.erro, r.mais); return r.ok; }

let conta = null;
export const estado = async () => (conta ||= await pedir("estado").catch(() => ({ tem: false, usuario: "" })));
export async function salvarConta(c) { const r = await pedir("conta", c); conta = null; return r; }
export async function tirarConta() { await pedir("sair"); conta = null; }

export function explicar(e) {
  if (e.tipo === "limite") { const d = new Date(e.mais || NaN); return `O limite de legendas de hoje acabou.${isNaN(d) ? " Tente de novo amanhã." : ` Volta ${d.toDateString() === new Date().toDateString() ? "hoje" : "amanhã"} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`}`; }
  return { semchave: "Falta a chave do OpenSubtitles. Coloque nos Ajustes, em “Legendas em português”.", semsenha: "Falta a senha da conta.", chave: "O OpenSubtitles recusou a chave. Copie de novo, sem espaços.", conta: "O OpenSubtitles não aceitou o usuário e a senha. Use o nome de usuário, e não o e-mail.",
    bloqueado: "O navegador não deixou o site ler o arquivo da legenda. No programa para Windows, funciona.",
    rede: "Não consegui falar com o OpenSubtitles. Confira a internet.", espera: "O OpenSubtitles pediu para esperar um pouco. Tente daqui a um minuto.", servico: "O OpenSubtitles não respondeu direito. Tente mais tarde.",
    gravar: pc ? "O Windows não deixou gravar na pasta do vídeo. O HD está protegido contra gravação?" : "O navegador não deixou gravar na pasta do vídeo. Aceite a permissão de edição quando ele perguntar.", espaco: "Não há espaço livre para gravar a legenda.", parou: "Busca parada." }[e.tipo] || "Não consegui buscar a legenda.";
}

/** O que perguntar ao serviço sobre este vídeo. */
export function perguntas(v) {
  const it = v.item, f = it.ficha, a = v.arquivo; if (v.parte || a.episodios?.length > 1) return [];      // meio filme ou dois episódios juntos: só a impressão digital serve
  if (it.tipo !== "serie") return [f?.id ? { tmdb_id: f.id } : { query: it.titulo, ...(it.ano ? { year: it.ano } : {}), type: "movie" }];
  if (v.episodio === null || v.episodio === undefined) return [];
  const quem = f?.id ? { parent_tmdb_id: f.id } : { query: it.titulo }, n = [...new Set([v.guia?.ns?.length > 1 ? null : v.guia?.n, v.episodio].filter((x) => x !== null && x !== undefined))];
  return n.map((e) => ({ ...quem, season_number: v.temporada, episode_number: +e }));
}
const pontos = (x, nome) => {
  const meu = new Set(normalizar(nome).split(" ")), dele = new Set(normalizar(x.nome).split(" ")); let iguais = 0; for (const p of dele) if (meu.has(p)) iguais++;
  return (x.hash ? 1000 : 0) + (x.lingua === "pt-br" ? 300 : 0) - (x.maquina ? 500 : 0) - (x.surdos ? 40 : 0) + (x.confiavel ? 30 : 0) + (dele.size ? (iguais / dele.size) * 100 : 0) + Math.min(60, Math.log10(1 + x.baixadas) * 15);
};
/** Da melhor para a pior. Fora: as divididas em partes e as que só traduzem trechos. */
export const ordenar = (l, nome) => l.filter((x) => x.partes === 1 && !x.soEstrangeiro).map((x) => [pontos(x, nome), x]).sort((a, b) => b[0] - a[0]).map(([, x]) => x);

const emPortugues = (l) => l.idioma === "pt" && !/forçada/.test(l.rotulo);
export const temLegenda = (v) => bib.legendas(v).some(emPortugues);
/** O caminho do arquivo gravado, ou null quando o navegador não deixa gravar: aí a legenda fica só no player. */
async function guardar(v, falas) { if (!(await liberar())) return null; const c = await pedir("gravar", v.arquivo.caminho, escreverLegenda(falas)); await bib.novaLegenda(c); return c; }
/** Guarda a que não deu para conferir, quando a pessoa pede. */
export const guardarAssimMesmo = async (v, falas) => ({ caminho: await guardar(v, falas), falas });
export const arquivoDe = (v, falas) => [v.arquivo.caminho.split("/").pop().replace(/\.[^.]+$/, "") + ".pt-BR.srt", "\ufeff" + escreverLegenda(falas)];

const ouvintes = new Map();                          // caminho do vídeo → quem quer saber o andamento
(pc ? pc.aoOuvir : site.aoOuvir)?.(({ c, parte }) => ouvintes.get(c)?.(parte));
/** { falas, caminho } quando achou (caminho null: não deu para gravar); { nada: true } quando não há; { duvida: falas } quando há, mas não combina com as falas do vídeo. */
export async function buscar(v, andar = () => {}, parou = () => false) {
  const c = v.arquivo.caminho, conferir = () => { if (parou()) throw new Erro("parou"); };
  andar("Procurando legenda…");
  const l = ordenar(await pedir("buscar", c, perguntas(v)), c.split("/").pop()).slice(0, TENTATIVAS); if (!l.length) return { nada: true };
  let perfil, duvida = null;
  try {
    for (const x of l) {
      conferir(); andar("Baixando legenda…");
      const falas = lerLegenda(decodificar((await pedir("baixar", x.id)).dados)), usada = () => pedir("usada", c, x.id); if (falas.length < 5) { await usada(); continue; }
      conferir();
      if (perfil === undefined) { andar("Conferindo com as falas…"); ouvintes.set(c, (p) => andar(`Conferindo com as falas… ${Math.round(p * 100)}%`)); perfil = await pedir("voz", c); }
      conferir();
      const s = perfil ? sincronizar(perfil, falas) : { certo: false };
      // a impressão digital diz que foi feita para este mesmo arquivo: vale mesmo sem dar para conferir
      if (s.certo || x.hash) { const prontas = s.falas || falas, caminho = await guardar(v, prontas); if (caminho) await usada(); return { caminho, falas: prontas }; }
      await usada(); duvida ||= falas;
    }
  } finally { ouvintes.delete(c); }
  return duvida ? { duvida } : { nada: true };
}

/* ---------- uma temporada ou um filme de cada vez ---------- */
export const Lote = { id: "", feito: 0, total: 0, texto: "" };
let avisar = () => {}, vez = 0;
export const aoAndar = (f) => { avisar = f; };
const jaTemDentro = async (v) => { if (!pc) return false; const i = await pc.video(v.arquivo.caminho).catch(() => null); return !!i?.legendas.some((l) => /^(por|pt|pob)/i.test(l.idioma) && !l.forcada); };
export function parar() { vez++; pedir("parar").catch(() => {}); }
export async function lote(id, videos) {
  const minha = ++vez, parou = () => vez !== minha, faltam = videos.filter((v) => !temLegenda(v)); let boas = 0, sem = 0, dentro = 0, erro = null;
  if (!faltam.length) return "Já há legenda em português ao lado de todos.";
  Object.assign(Lote, { id, feito: 0, total: faltam.length, texto: "Procurando legenda…" }); avisar();
  for (const v of faltam) {
    if (parou()) break;
    try { if (await jaTemDentro(v)) dentro++; else { const r = await buscar(v, (t) => { if (!parou()) { Lote.texto = t; avisar(); } }, parou); if (r.caminho) boas++; else sem++; } }
    catch (e) { if (e.tipo !== "parou") console.warn(e); erro = e; break; }
    if (!parou()) { Lote.feito++; avisar(); }
  }
  if (vez === minha || Lote.id === id) { Lote.id = ""; avisar(); }
  return [boas && plural(boas, "legenda guardada ao lado do vídeo", "legendas guardadas ao lado dos vídeos") + ".", dentro && `${plural(dentro, "vídeo já tem", "vídeos já têm")} legenda em português dentro do arquivo.`, sem && `Sem legenda que combine com as falas: ${sem}.`, erro && explicar(erro)].filter(Boolean).join(" ") || "Busca parada.";
}
