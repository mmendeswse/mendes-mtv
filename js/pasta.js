/* O único lugar que fala com o disco. Leitura; só pede para gravar quando um vídeo está sem som (js/conversor.js), e só cria arquivo novo.
   A futura versão de computador troca este arquivo por outro com as mesmas funções. */
import { EH_VIDEO, EH_LEGENDA, pastaIgnorada, arquivoIgnorado } from "./nomes.js";

/** Chrome e Edge: a pasta fica guardada entre as visitas. */
export const suportado = () => "showDirectoryPicker" in window;
/** iPad, iPhone e outros navegadores: a pessoa aponta de novo a cada vez que abre. */
export const aceitaPasta = () => "webkitdirectory" in HTMLInputElement.prototype;
export const temVLC = () => suportado() && !/Android/.test(navigator.userAgent);

export const escolher = (soltos = false) => (suportado() && !soltos ? window.showDirectoryPicker({ id: "mendes-mtv", mode: "read" }) : porCampo(soltos || !aceitaPasta()));

/** Sem o seletor do Chrome: um campo de arquivos comum. O resultado vale até fechar o site. */
function porCampo(soltos) {
  return new Promise((ok, erro) => {
    const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.id = "campo-midias"; i.hidden = true;
    if (!soltos) i.webkitdirectory = true;
    document.body.append(i);
    const fim = (f) => { i.remove(); f(); };
    i.addEventListener("cancel", () => fim(() => erro(new DOMException("", "AbortError"))));
    i.addEventListener("change", () => fim(() => {
      const mapa = new Map(); let nome = "Arquivos escolhidos";
      for (const f of i.files) {
        const p = (f.webkitRelativePath || f.name).normalize("NFC").split("/");
        if (p.length > 1) nome = p.shift();
        if (!p.slice(0, -1).some(pastaIgnorada)) mapa.set(p.join("/"), f);
      }
      ok({ name: nome, mapa });
    }));
    i.click();
  });
}

/** "granted", "prompt" ou "denied". Com pedir = true, precisa vir de um clique. */
export async function permissao(pasta, pedir = false) {
  if (pasta.mapa) return "granted";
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
  if (raiz.mapa) for (const c of raiz.mapa.keys()) {
    const n = c.split("/").pop();
    if (EH_VIDEO.test(n)) { if (!arquivoIgnorado(n)) videos.push(c); } else if (EH_LEGENDA.test(n)) legendas.push(c);
  } else await entrar(raiz, "");
  return { videos: videos.sort(), legendas: legendas.sort(), erros };
}

export async function abrir(raiz, caminho) {
  if (raiz.mapa) { const f = raiz.mapa.get(caminho); if (!f) throw new DOMException("", "NotFoundError"); return f; }
  const partes = caminho.split("/"), nome = partes.pop();
  let d = raiz;
  for (const p of partes) d = await d.getDirectoryHandle(p);
  return (await d.getFileHandle(nome)).getFile();
}

/** Para o conversor de som. Precisa vir de um clique. */
export const podeGravarJa = async (raiz) => (await raiz.queryPermission({ mode: "readwrite" })) === "granted";
export const permissaoDeGravar = async (raiz) => (await raiz.queryPermission({ mode: "readwrite" })) === "granted" || (await raiz.requestPermission({ mode: "readwrite" })) === "granted";
/** Cria um arquivo novo; nunca passa por cima de um que já tenha conteúdo. */
export async function criar(raiz, caminho) {
  const partes = caminho.split("/"), nome = partes.pop(); let d = raiz;
  for (const p of partes) d = await d.getDirectoryHandle(p);
  const h = await d.getFileHandle(nome, { create: true });
  if ((await h.getFile()).size) throw Object.assign(new Error("Existe"), { name: "Existe" });
  return { arquivo: h, apagar: async () => { if (!(await h.getFile()).size) await d.removeEntry(nome); } };
}
