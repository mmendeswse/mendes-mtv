/* Quando o TMDB não tem imagem de um episódio ou filme, abre o vídeo do HD, tira uma foto de um trecho e guarda.
   As fotos ficam junto das outras imagens (js/guarda.js), e o sw.js as entrega no endereço "quadro/…". */
import "./guarda.js";
import { B, arquivo, acesso } from "./biblioteca.js";
import { enderecoDe, pc } from "./pasta.js";
const { guarda } = globalThis;

export const Q = { total: 0, feito: 0, tirando: false };
const chave = (v) => "quadro/" + encodeURIComponent(v.arquivo.caminho);
let prontas = new Set(), tentadas = new Set(), lidas = false, denovo = null, avisar = () => {};
export const aoTirar = (f) => { avisar = f; };
/** Endereço da foto deste vídeo, ou "" se não há (ou se o sw.js, que a entrega, ainda não está no ar). */
export const quadro = (v) => (v && navigator.serviceWorker?.controller && prontas.has(chave(v)) ? chave(v) : "");

export async function carregarQuadros() {
  if (lidas) return;
  for (const k of await guarda.chaves("imagens")) if (k.startsWith("quadro/")) { tentadas.add(k); if (!(await guarda.ler("imagens", k))?.vazia) prontas.add(k); }
  lidas = true;
}
/** Só entra título que já foi procurado no TMDB: antes disso não dá para saber se falta imagem. */
export function semImagem(itens, procurado) {
  return itens.flatMap((it) => {
    const l = it.videos.filter((v) => procurado(v.arquivo.grupo));
    return it.tipo === "serie" ? l.filter((v) => !v.foto) : it.poster && it.fundo ? [] : l.slice(0, 1);
  });
}
export async function tirarQuadros({ tudo = false } = {}) {
  if (Q.tirando) { denovo = { tudo: tudo || !!denovo?.tudo }; return; }
  Q.tirando = true; denovo = null;
  try {
    await carregarQuadros();
    const pasta = B.pasta; if (!pasta || (await acesso(false)) !== "granted") return;
    const fila = semImagem(B.itens, (g) => B.fichas.has(g)).filter((v) => !(tudo ? prontas : tentadas).has(chave(v)));
    Q.total = fila.length; Q.feito = 0; let seguidas = 0;
    for (const v of fila) {                          // um de cada vez, para não brigar pelo disco
      while (document.body.classList.contains("tocando")) await new Promise((ok) => setTimeout(ok, 3000));
      if (B.pasta !== pasta || seguidas >= 3) break;
      avisar(false);
      const k = chave(v); let f;
      try { f = await arquivo(v.arquivo.caminho); await f.slice(0, 1).arrayBuffer(); seguidas = 0; } catch { seguidas++; Q.feito++; continue; }   // HD desligado: fica para a próxima
      const larg = v.item.tipo === "filme" ? 1280 : 640, r = await (pc?.tablet ? doTablet(v.arquivo.caminho, larg) : fotografar(f, larg)).catch(() => null);
      if (r) { await guarda.gravar("imagens", k, new Response(r, { headers: { "content-type": "image/jpeg" } })); prontas.add(k); }
      else await guarda.semImagem(k);                // formato que o navegador não toca: não insiste a cada visita
      tentadas.add(k); Q.feito++; avisar(!!r);
    }
  } catch (e) { console.warn(e); }
  finally { Q.tirando = false; avisar(false); if (denovo) tirarQuadros(denovo); }
}

const doTablet = async (c, larg) => { const x = await pc.foto(c, larg); return x && Uint8Array.from(atob(x), (y) => y.charCodeAt(0)); };
const evento = (v, nome, ms) => new Promise((ok, erro) => {
  const fim = (f) => (x) => { clearTimeout(t); v.removeEventListener(nome, bom); v.removeEventListener("error", ruim); f(x); };
  const bom = fim(ok), ruim = fim(() => erro(new Error("vídeo"))), t = setTimeout(ruim, ms);
  v.addEventListener(nome, bom); v.addEventListener("error", ruim);
});
/** Foge de tela preta e de letreiro: compara até quatro pontos e fica com o de mais detalhe. */
async function fotografar(arquivo, largura) {
  const v = document.createElement("video"), u = enderecoDe(arquivo);
  v.muted = v.playsInline = true; v.preload = "auto";
  try {
    const abriu = evento(v, "loadeddata", 25000); v.src = u; await abriu;
    if (!v.videoWidth) return null;                  // só o som é conhecido (H.265, por exemplo)
    const d = Number.isFinite(v.duration) ? v.duration : 0, c = document.createElement("canvas"), m = document.createElement("canvas");
    const e = Math.min(1, largura / v.videoWidth); c.width = Math.round(v.videoWidth * e); c.height = Math.round(v.videoHeight * e); m.width = 32; m.height = 18;
    const g = m.getContext("2d", { willReadFrequently: true }); let melhor = -1;
    for (const p of d ? [0.2, 0.35, 0.5, 0.65] : [0]) {
      if (d) { const foi = evento(v, "seeked", 15000); v.currentTime = d * p; try { await foi; } catch { break; } }
      g.drawImage(v, 0, 0, 32, 18); const x = g.getImageData(0, 0, 32, 18).data, l = [];
      for (let i = 0; i < x.length; i += 4) l.push(0.3 * x[i] + 0.6 * x[i + 1] + 0.1 * x[i + 2]);
      const media = l.reduce((a, b) => a + b) / l.length, detalhe = Math.sqrt(l.reduce((a, b) => a + (b - media) ** 2, 0) / l.length);
      if (detalhe > melhor) { melhor = detalhe; c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); }
      if (detalhe > 25 && media > 35) break;
    }
    return melhor < 0 ? null : new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(u); }
}
