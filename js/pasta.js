/* O único lugar que fala com o disco. O site lê os vídeos só com permissão de leitura; pede para gravar apenas quando a pessoa manda baixar legendas, e aí só acrescenta
   o arquivo da legenda (gravarAoLado). O programa de computador entra por aqui também (pc); nele, quem grava é o computador/legendas.cjs. */
import { EH_VIDEO, EH_LEGENDA, pastaIgnorada, arquivoIgnorado, juntarDVD } from "./nomes.js";

/** O programa de computador (pasta computador/) e o aplicativo do tablet (pasta tablet/, com pc.tablet) leem os vídeos por aqui; no navegador é undefined. */
export const pc = globalThis.mendes;

/** Chrome e Edge: a pasta fica guardada entre as visitas. */
export const suportado = () => !!pc || "showDirectoryPicker" in window;
/** iPad, iPhone e outros navegadores: a pessoa aponta de novo a cada vez que abre. */
export const aceitaPasta = () => "webkitdirectory" in HTMLInputElement.prototype;
export const temVLC = () => suportado() && !/Android/.test(navigator.userAgent);

const doPrograma = async () => { const r = await pc.escolher(); if (!r) throw new DOMException("", "AbortError"); return { name: r.nome, pc: true }; };
export const escolher = (soltos = false) => (pc ? doPrograma() : suportado() && !soltos ? window.showDirectoryPicker({ id: "mendes-mtv", mode: "read" }) : porCampo(soltos || !aceitaPasta()));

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
  if (pasta.mapa || pasta.pc) return "granted";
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
  if (raiz.pc) {
    const r = await pc.listar(); erros = r.erros;
    for (const c of r.achados) {
      const p = c.split("/"), n = p.pop(); if (p.some(pastaIgnorada)) continue;
      if (EH_VIDEO.test(n)) { if (!arquivoIgnorado(n)) videos.push(c); } else if (EH_LEGENDA.test(n)) legendas.push(c);
    }
  } else if (raiz.mapa) for (const c of raiz.mapa.keys()) {
    const n = c.split("/").pop();
    if (EH_VIDEO.test(n)) { if (!arquivoIgnorado(n)) videos.push(c); } else if (EH_LEGENDA.test(n)) legendas.push(c);
  } else await entrar(raiz, "");
  return { videos: juntarDVD(videos), legendas: legendas.sort(), erros };
}

/** No programa, o vídeo vem pelo endereço "midia/…" (computador/arquivos.cjs); este objeto imita o que se usa de um File. */
async function doHD(caminho) {
  if (pc.tablet) { const i = await pc.info(caminho); if (!i) throw new DOMException("", "NotFoundError"); return { size: i.tamanho, lastModified: i.data, arrayBuffer: () => pc.trecho(caminho, 0), slice: (a, b) => ({ arrayBuffer: () => pc.trecho(caminho, a, b) }) }; }
  const i = await pc.info(caminho); if (!i) throw new DOMException("", "NotFoundError");
  const url = "midia/" + caminho.split("/").map(encodeURIComponent).join("/"), ler = (h) => fetch(url, { headers: h }).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
  return { url, size: i.tamanho, lastModified: i.data, arrayBuffer: () => ler({}), slice: (a, b) => ({ arrayBuffer: () => ler({ Range: `bytes=${a}-${b - 1}` }) }) };
}
export const enderecoDe = (f) => f.url || URL.createObjectURL(f);
export async function abrir(raiz, caminho) {
  if (raiz.pc) return doHD(caminho);
  if (raiz.mapa) { const f = raiz.mapa.get(caminho); if (!f) throw new DOMException("", "NotFoundError"); return f; }
  const partes = caminho.split("/"), nome = partes.pop();
  let d = raiz;
  for (const p of partes) d = await d.getDirectoryHandle(p);
  return (await d.getFileHandle(nome)).getFile();
}

/** Dá para gravar na pasta? Com pedir = true, o Chrome mostra a pergunta, e precisa vir de um clique. */
export async function podeGravar(raiz, pedir = false) {
  if (raiz?.pc) return !pc.tablet; if (!raiz?.requestPermission) return false;
  try { return (await raiz.queryPermission({ mode: "readwrite" })) === "granted" || (pedir && (await raiz.requestPermission({ mode: "readwrite" })) === "granted"); } catch { return false; }
}
/** Grava a legenda ao lado do vídeo, com o mesmo nome. Se já houver uma, a nova ganha um número: nada é trocado. */
export async function gravarAoLado(raiz, caminho, texto) {
  const partes = caminho.split("/"), base = partes.pop().replace(/\.[^.]+$/, "") + ".pt-BR"; let d = raiz; for (const p of partes) d = await d.getDirectoryHandle(p);
  const existe = async (n) => { try { await d.getFileHandle(n); return true; } catch (e) { if (e.name === "NotFoundError") return false; if (e.name === "TypeMismatchError") return true; throw e; } };
  for (let n = 1; n < 50; n++) {
    const nome = `${base}${n > 1 ? "." + n : ""}.srt`; if (await existe(nome)) continue;
    const h = await d.getFileHandle(nome, { create: true });
    try { const w = await h.createWritable(); await w.write("\ufeff" + texto); await w.close(); return [...partes, nome].join("/"); } catch (e) { await d.removeEntry(nome).catch(() => {}); throw e; }
  }
  throw new Error("muitas");
}
