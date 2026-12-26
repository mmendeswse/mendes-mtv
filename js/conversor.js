/* Som que o navegador não toca (AC-3, DTS): grava ao lado do original uma cópia com o som em AAC. Só no computador. */
import { nomeDaCopia } from "./nomes.js";
import * as bib from "./biblioteca.js";
import * as pasta from "./pasta.js";

export const C = { atual: null, fila: [], fracao: 0 };
let avisar = () => {}, parar = null;
export const aoConverter = (f) => { avisar = f; };          // recebe { v, pronto } ou { v, erro } no fim; nada durante
export const podeConverter = () => !!bib.B.pasta && !bib.B.pasta.mapa && !pasta.pc && pasta.temVLC() && "createWritable" in (window.FileSystemFileHandle?.prototype || {});
const desistiu = new Set();                          // falhou ou a pessoa cancelou: não começa sozinho de novo
/** Começa sem perguntar nada, se já houver permissão ou se o clique que abriu o vídeo ainda valer para o Chrome perguntar. */
export async function converterSozinho(v) {
  if (!podeConverter() || desistiu.has(v.chave)) return false;
  try { if ((await pasta.podeGravarJa(bib.B.pasta)) || navigator.userActivation?.isActive) return await converter(v); } catch (e) { console.warn(e); }
  return false;
}
export const naFila = (v) => C.atual?.chave === v.chave || C.fila.some((x) => x.chave === v.chave);

/** Precisa vir de um clique: o Chrome pergunta se o site pode gravar na pasta. */
export async function converter(v) {
  if (naFila(v)) return true;
  if (!(await pasta.permissaoDeGravar(bib.B.pasta))) return false;
  C.fila.push(v); avisar(); if (!C.atual) rodar(); return true;
}
export function cancelar(v) {
  desistiu.add(v.chave);
  if (C.atual?.chave === v.chave) parar?.(); else { C.fila = C.fila.filter((x) => x.chave !== v.chave); avisar(); }
}
async function rodar() {
  while ((C.atual = C.fila.shift() || null)) {
    const v = C.atual; C.fracao = 0; avisar(); let fim;
    try {
      await umArquivo(v.arquivo.caminho);
      while (bib.B.varrendo) await new Promise((ok) => setTimeout(ok, 300));
      await bib.atualizar(); fim = { v, pronto: true };
    } catch (e) { console.warn(e); desistiu.add(v.chave); fim = { v, erro: e.name === "Cancelado" ? "" : e.name === "QuotaExceededError" ? "Não há espaço no HD para a cópia." : e.name === "Existe" ? "Já existe uma cópia com esse nome na pasta." : navigator.onLine === false && !(await temFerramenta()) ? "Na primeira vez, o conversor precisa de internet." : "Não consegui converter este arquivo." }; }
    C.atual = null; avisar(fim);
  }
}
const CORE = ["conversor/trabalho.js", "conversor/ffmpeg-core.js", "conversor/ffmpeg-core.wasm"];
const chaveSite = (a) => new URL(a, document.baseURI).pathname;
const temFerramenta = async () => { const ks = new Set(await globalThis.guarda.chaves("site").catch(() => [])); return CORE.every((a) => ks.has(chaveSite(a))); };
/** Deixa o conversor (35 MB) guardado, para funcionar também sem internet. O sw.js guarda o que passa por ele. */
export async function guardarFerramenta() {
  if (!podeConverter() || !navigator.serviceWorker?.controller || (await temFerramenta())) return;
  for (const a of CORE) await fetch(a).then((r) => r.arrayBuffer()).catch(() => {});
}
const erroDe = (nome) => Object.assign(new Error(nome), { name: nome });

async function umArquivo(caminho) {
  const original = await bib.arquivo(caminho), copia = nomeDaCopia(caminho), d = await pasta.criar(bib.B.pasta, copia);
  const conta = "conversao-" + Date.now(), ws = ["ffmpeg", "gravador"].map(() => new Worker("conversor/trabalho.js")), [ff, gr] = ws, canal = new MessageChannel();
  let certo = false;
  try {
    await new Promise((ok, erro) => {
      let falha = null;
      const desistir = (e) => { if (falha) return; falha = e; ff.terminate(); gr.postMessage({ papel: "desistir" }); setTimeout(() => erro(e), 4000); };
      parar = () => desistir(erroDe("Cancelado"));
      ff.onerror = gr.onerror = (e) => desistir(new Error(e.message || "não abriu"));
      ff.onmessage = ({ data: m }) => { if (m.fracao !== undefined) { C.fracao = m.fracao; avisar(); } else if (m.erro) { console.warn(m.detalhe); desistir(new Error(m.erro)); } };
      gr.onmessage = ({ data: m }) => {
        if (m.pronto) ok(); else if (m.desistiu) erro(falha); else if (m.erro) { ff.terminate(); erro(falha || erroDe(m.erro)); }
        else if (m.aberto && !falha) ff.postMessage({ papel: "ffmpeg", arquivo: original, porta: canal.port1, formato: copia.split(".").pop(), conta }, [canal.port1]);
      };
      gr.postMessage({ papel: "gravador", porta: canal.port2, destino: d.arquivo, conta }, [canal.port2]);
    });
    certo = true;
  } finally {
    parar = null; ws.forEach((w) => w.terminate());
    if (!certo) await d.apagar().catch(() => {});
    navigator.storage.getDirectory().then((r) => r.removeEntry(conta)).catch(() => {});
  }
}
addEventListener("beforeunload", (e) => { if (C.atual) e.preventDefault(); });
