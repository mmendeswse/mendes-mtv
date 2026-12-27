/* Quando o TMDB não tem imagem de um episódio ou filme, abre o vídeo do HD, tira uma foto de um trecho e guarda.
   As fotos ficam junto das outras imagens (js/guarda.js), e o sw.js as entrega no endereço "quadro/…". */
import "./guarda.js";
import { B, arquivo, acesso } from "./biblioteca.js";
import { enderecoDe, pc } from "./pasta.js";
import * as banco from "./banco.js";
const { guarda } = globalThis;

export const Q = { total: 0, feito: 0, tirando: false };
const chave = (v) => "quadro/" + encodeURIComponent(v.arquivo.caminho);
const CONFERIDAS = "mendes-mtv-quadros-conferidos", trocadas = new Set();        // trocadas: a página ainda pode ter a foto antiga na memória
let prontas = new Set(), tentadas = new Set(), lidas = false, denovo = null, avisar = () => {};
export const aoTirar = (f) => { avisar = f; };
/** Endereço da foto deste vídeo, ou "" se não há (ou se o sw.js, que a entrega, ainda não está no ar). */
export const quadro = (v) => (v && navigator.serviceWorker?.controller && prontas.has(chave(v)) ? chave(v) + (trocadas.has(chave(v)) ? "?2" : "") : "");

/** Fotos do TMDB já olhadas: caminho → "" (boa), "escura" ou "faixas" (com bordas pretas). As ruins dão lugar à foto tirada do vídeo. */
let ruins = {};
export const fotoRuim = (c) => ruins[c] || "";

export async function carregarQuadros() {
  if (lidas) return;
  ruins = (await banco.ler("fotos")) || {};
  for (const k of await guarda.chaves("imagens")) if (k.startsWith("quadro/")) { tentadas.add(k); if (!(await guarda.ler("imagens", k))?.vazia) prontas.add(k); }
  lidas = true;
}
/** Só entra título que já foi procurado no TMDB: antes disso não dá para saber se falta imagem. */
export function semImagem(itens, procurado) {
  return itens.flatMap((it) => {
    const l = it.videos.filter((v) => procurado(v.arquivo.grupo));
    return it.tipo === "serie" ? l.filter((v) => !v.foto || ruins[v.foto]) : it.poster && it.fundo ? [] : l.slice(0, 1);
  });
}
export async function tirarQuadros({ tudo = false } = {}) {
  if (Q.tirando) { denovo = { tudo: tudo || !!denovo?.tudo }; return; }
  Q.tirando = true; denovo = null;
  try {
    await carregarQuadros(); await conferirGuardadas(); await conferirTMDB();
    const pasta = B.pasta; if (!pasta || (await acesso(false)) !== "granted") return;
    const fila = semImagem(B.itens, (g) => B.fichas.has(g)).filter((v) => !(tudo ? prontas : tentadas).has(chave(v)));
    Q.total = fila.length; Q.feito = 0; let seguidas = 0;
    for (const v of fila) {                          // um de cada vez, para não brigar pelo disco
      while (document.body.classList.contains("tocando")) await new Promise((ok) => setTimeout(ok, 3000));
      if (B.pasta !== pasta || seguidas >= 3) break;
      avisar(false);
      const k = chave(v); let f;
      try { f = await arquivo(v.arquivo.caminho); await f.slice(0, 1).arrayBuffer(); seguidas = 0; } catch { seguidas++; Q.feito++; continue; }   // HD desligado: fica para a próxima
      const larg = v.item.tipo === "filme" ? 1280 : 640, r = await (pc?.tablet ? doTablet(v.arquivo.caminho, larg) : fotografar(f, larg)).catch(() => null) || (ruins[v.foto] === "faixas" && (await semFaixas(await guarda.ler("imagens", "w300" + v.foto)).catch(() => null)));
      if (r) { await guarda.gravar("imagens", k, new Response(r, { headers: { "content-type": "image/jpeg" } })); prontas.add(k); }
      else await guarda.semImagem(k);                // formato que o navegador não toca, ou vídeo todo escuro: não insiste a cada visita
      tentadas.add(k); Q.feito++; avisar(!!r);
    }
  } catch (e) { console.warn(e); }
  finally { Q.tirando = false; avisar(false); if (denovo) tirarQuadros(denovo); }
}

const doTablet = async (c, larg) => {
  const x = await pc.foto(c, larg); if (!x) return null;
  const dados = Uint8Array.from(atob(x), (y) => y.charCodeAt(0)); return (await semFaixas({ dados, tipo: "image/jpeg" })) || dados;
};
const evento = (v, nome, ms) => new Promise((ok, erro) => {
  const fim = (f) => (x) => { clearTimeout(t); v.removeEventListener(nome, bom); v.removeEventListener("error", ruim); f(x); };
  const bom = fim(ok), ruim = fim(() => erro(new Error("vídeo"))), t = setTimeout(ruim, ms);
  v.addEventListener(nome, bom); v.addEventListener("error", ruim);
});
/* A mesma conta está em Tocador.java. Olha só o miolo da imagem, sem as faixas pretas de cinema. */
const PONTOS = [0.2, 0.35, 0.5, 0.65, 0.27, 0.43, 0.58, 0.73, 0.12, 0.8, 0.16, 0.31];
const mesa = () => { const m = document.createElement("canvas"); m.width = 32; m.height = 18; return m.getContext("2d", { willReadFrequently: true }); };
const LX = 160, LY = 90, lupa = () => { const m = document.createElement("canvas"); m.width = LX; m.height = LY; return m.getContext("2d", { willReadFrequently: true }); };
/** A parte da imagem sem as bordas pretas, de 0 a 1: { x, y, l, a }. Só conta borda dos dois lados e do mesmo tamanho. null: não tem. */
function miolo(g, imagem) {
  g.drawImage(imagem, 0, 0, LX, LY); const d = g.getImageData(0, 0, LX, LY).data, luz = (x, y) => { const i = (y * LX + x) * 4; return 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2]; };
  const preta = (n, f) => { let c = 0; for (let i = 0; i < n; i++) if (f(i) > 20) c++; return c <= n * 0.02; };
  const medida = (n, linha) => { let a = 0, b = 0; while (a < n * 0.35 && linha(a)) a++; while (b < n * 0.35 && linha(n - 1 - b)) b++; return Math.min(a, b) >= n * 0.02 && Math.abs(a - b) <= n * 0.04 && Math.max(a, b) < n * 0.35 ? [a + 1, b + 1] : [0, 0]; };
  const [e, di] = medida(LX, (x) => preta(LY, (y) => luz(x, y))), [c, b] = medida(LY, (y) => preta(LX, (x) => luz(x, y)));
  return e || c ? { x: e / LX, y: c / LY, l: 1 - (e + di) / LX, a: 1 - (c + b) / LY } : null;
}
const abrirFoto = (x) => (x?.dados ? createImageBitmap(new Blob([x.dados], { type: x.tipo })).catch(() => null) : null);
/** Desenha em "c" a imagem sem as bordas, com até "largura" pontos. */
function recortar(c, imagem, w, h, m, largura) {
  m ||= { x: 0, y: 0, l: 1, a: 1 }; const e = Math.min(1, largura / (w * m.l)); c.width = Math.round(w * m.l * e); c.height = Math.round(h * m.a * e);
  c.getContext("2d").drawImage(imagem, w * m.x, h * m.y, w * m.l, h * m.a, 0, 0, c.width, c.height);
}
const emJPEG = (c) => new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
/** A foto guardada sem as bordas pretas, ou null se ela não tem. */
async function semFaixas(x) {
  const b = await abrirFoto(x), m = b && miolo(lupa(), b); if (!m) { b?.close(); return null; }
  const c = document.createElement("canvas"); recortar(c, b, b.width, b.height, m, b.width); b.close(); return emJPEG(c);
}
/** Olha as fotos de episódio que vieram do TMDB e já estão guardadas neste aparelho; cada uma, uma vez só. */
async function conferirTMDB() {
  const cs = [...new Set(B.itens.flatMap((it) => (it.tipo === "serie" ? it.videos.map((v) => v.foto) : [])))].filter((c) => c && ruins[c] === undefined); if (!cs.length) return;
  const g = mesa(), l = lupa(); let olhei = 0, achei = false;
  for (const c of cs) {
    const b = await abrirFoto(await guarda.ler("imagens", "w300" + c)); if (!b) continue;
    ruins[c] = escura(medir(g, b)) ? "escura" : miolo(l, b) ? "faixas" : ""; b.close(); achei ||= !!ruins[c];
    if (++olhei % 200 === 0) await banco.gravar("fotos", ruins);
  }
  if (olhei) await banco.gravar("fotos", ruins); if (achei) avisar(true);
}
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

/** Arruma as fotos guardadas pela regra antiga: as escuras entram de novo na fila, as com bordas pretas são recortadas. Só uma vez, e de novo quando chega um pacote no tablet. */
async function conferirGuardadas() {
  if (localStorage.getItem(CONFERIDAS)) return;
  const g = mesa();
  for (const k of [...prontas]) {
    const x = await guarda.ler("imagens", k); if (!x?.dados) continue;
    const b = await abrirFoto(x); if (!b) continue;
    const ruim = escura(medir(g, b)); b.close();
    if (ruim) { await guarda.apagar("imagens", k); prontas.delete(k); tentadas.delete(k); trocadas.add(k); avisar(true); continue; }
    const r = await semFaixas(x); if (r) { await guarda.gravar("imagens", k, new Response(r, { headers: { "content-type": "image/jpeg" } })); trocadas.add(k); avisar(true); }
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
    const d = Number.isFinite(v.duration) ? v.duration : 0, c = document.createElement("canvas"), g = mesa(), l = lupa(); let melhor = -1;
    for (const p of d ? PONTOS : [0]) {
      if (d) { const foi = evento(v, "seeked", 15000); v.currentTime = d * p; try { await foi; } catch { break; } }
      const m = medir(g, v); if (escura(m)) continue;
      if (nota(m) > melhor) { melhor = nota(m); recortar(c, v, v.videoWidth, v.videoHeight, miolo(l, v), largura); }
      if (boa(m)) break;
    }
    return melhor < 0 ? null : emJPEG(c);
  } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(u); }
}
