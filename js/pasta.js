/* O único lugar que fala com o disco. Só leitura: o site nunca pede permissão para gravar.
   A futura versão de computador troca este arquivo por outro com as mesmas funções. */
import { EH_VIDEO, EH_LEGENDA, pastaIgnorada, arquivoIgnorado } from "./nomes.js";

export const suportado = () => "showDirectoryPicker" in window;
export const escolher = () => window.showDirectoryPicker({ id: "mendesflix", mode: "read" });

/** "granted", "prompt" ou "denied". Com pedir = true, precisa vir de um clique. */
export async function permissao(pasta, pedir = false) {
  let p = await pasta.queryPermission({ mode: "read" });
  if (p !== "granted" && pedir) p = await pasta.requestPermission({ mode: "read" });
  return p;
}

/** Lista só os nomes (rápido, mesmo em HD grande). Erro na pasta principal interrompe; em subpasta, só conta. */
export async function varrer(raiz, aoAndar = () => {}) {
  const videos = [], legendas = []; let erros = 0;
  const entrar = async (dir, prefixo) => {
    const filhas = [];
    try {
      for await (const [nome, h] of dir.entries()) {
        if (h.kind === "directory") { if (!pastaIgnorada(nome)) filhas.push([h, prefixo + nome + "/"]); }
        else if (EH_VIDEO.test(nome)) { if (!arquivoIgnorado(nome)) videos.push(prefixo + nome); }
        else if (EH_LEGENDA.test(nome)) legendas.push(prefixo + nome);
      }
    } catch (e) { if (!prefixo) throw e; erros++; }
    aoAndar(videos.length);
    for (const [h, p] of filhas) await entrar(h, p);
  };
  await entrar(raiz, "");
  return { videos: videos.sort(), legendas: legendas.sort(), erros };
}

export async function abrir(raiz, caminho) {
  const partes = caminho.split("/"), nome = partes.pop();
  let d = raiz;
  for (const p of partes) d = await d.getDirectoryHandle(p);
  return (await d.getFileHandle(nome)).getFile();
}
