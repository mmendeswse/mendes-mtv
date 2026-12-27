/* Quando o TMDB não tem imagem de um episódio ou filme, abre o vídeo do HD, tira uma foto de um trecho e guarda.
   As fotos ficam junto das outras imagens (js/guarda.js), e o sw.js as entrega no endereço "quadro/…". */
import "./guarda.js";
import { B, arquivo, acesso } from "./biblioteca.js";
import { enderecoDe, pc } from "./pasta.js";
const { guarda } = globalThis;

export const Q = { total: 0, feito: 0, tirando: false };
const chave = (v) => "quadro/" + encodeURIComponent(v.arquivo.caminho);
const CONFERIDAS = "mendes-mtv-quadros-conferidos", trocadas = new Set();        // trocadas: a página ainda pode ter a foto antiga na memória
let prontas = new Set(), tentadas = new Set(), lidas = false, denovo = null, avisar = () => {};
export const aoTirar = (f) => { avisar = f; };
/** Endereço da foto deste vídeo, ou "" se não há (ou se o sw.js, que a entrega, ainda não está no ar). */
export const quadro = (v) => (v && navigator.serviceWorker?.controller && prontas.has(chave(v)) ? chave(v) + (trocadas.has(chave(v)) ? "?2" : "") : "");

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
    await carregarQuadros(); await conferirGuardadas();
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
      else await guarda.semImagem(k);                // formato que o navegador não toca, ou vídeo todo escuro: não insiste a cada visita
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
/* A mesma conta está em Tocador.java. Olha só o miolo da imagem, sem as faixas pretas de cinema. */
const PONTOS = [0.2, 0.35, 0.5, 0.65, 0.27, 0.43, 0.58, 0.73, 0.12, 0.8, 0.16, 0.31];
const mesa = () => { const m = document.createElement("canvas"); m.width = 32; m.height = 18; return m.getContext("2d", { willReadFrequently: true }); };
/** media: o brilho; claros: quanto da imagem não é escuro; detalhe: o contraste. */
function medir(g, imagem) {
  g.drawImage(imagem, 0, 0, 32, 18); const x = g.getImageData(4, 3, 24, 12).data, l = [];
  for (let i = 0; i < x.length; i += 4) l.push(0.3 * x[i] + 0.6 * x[i + 1] + 0.1 * x[i + 2]);
  const media = l.reduce((a, b) => a + b) / l.length;
  return { media, claros: l.filter((y) => y > 40).length / l.length, detalhe: Math.sqrt(l.reduce((a, b) => a + (b - media) ** 2, 0) / l.length) };
}
const escura = (m) => m.media < 32 || m.claros < 0.25;
const boa = (m) => m.detalhe > 22 && m.media > 50 && m.claros > 0.5;
const nota = (m) => m.detalhe * Math.min(1, m.media / 50) * Math.min(1, m.claros / 0.5);

/** Tira as fotos escuras guardadas pela regra antiga: elas entram de novo na fila. Só uma vez, e de novo quando chega um pacote no tablet. */
async function conferirGuardadas() {
  if (localStorage.getItem(CONFERIDAS)) return;
  const g = mesa();
  for (const k of [...prontas]) {
    const x = await guarda.ler("imagens", k); if (!x?.dados) continue;
    const b = await createImageBitmap(new Blob([x.dados], { type: x.tipo })).catch(() => null); if (!b) continue;
    const ruim = escura(medir(g, b)); b.close();
    if (ruim) { await guarda.apagar("imagens", k); prontas.delete(k); tentadas.delete(k); trocadas.add(k); avisar(true); }
  }
  localStorage.setItem(CONFERIDAS, "1");
}
/** Foge de tela preta e de letreiro: para no primeiro ponto bom ou fica com o melhor. Se todos são escuros, null: aparece a imagem do título. */
async function fotografar(arquivo, largura) {
  const v = document.createElement("video"), u = enderecoDe(arquivo);
  v.muted = v.playsInline = true; v.preload = "auto";
  try {
    const abriu = evento(v, "loadeddata", 25000); v.src = u; await abriu;
    if (!v.videoWidth) return null;                  // só o som é conhecido (H.265, por exemplo)
    const d = Number.isFinite(v.duration) ? v.duration : 0, c = document.createElement("canvas"), g = mesa();
    const e = Math.min(1, largura / v.videoWidth); c.width = Math.round(v.videoWidth * e); c.height = Math.round(v.videoHeight * e); let melhor = -1;
    for (const p of d ? PONTOS : [0]) {
      if (d) { const foi = evento(v, "seeked", 15000); v.currentTime = d * p; try { await foi; } catch { break; } }
      const m = medir(g, v); if (escura(m)) continue;
      if (nota(m) > melhor) { melhor = nota(m); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); }
      if (boa(m)) break;
    }
    return melhor < 0 ? null : new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(u); }
}
