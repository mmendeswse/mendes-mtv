/* O cartão que cresce quando o mouse para em cima de um quadro: imagem, logo, estúdio, prévia do próprio vídeo, tempo que falta e botões.
   A prévia não mexe em onde a pessoa parou. */
import { $, icone } from "./util.js";
import { ajustes } from "./banco.js";
import { pc, enderecoDe } from "./pasta.js";
import { converter } from "./conversa.js";
import { faixasDeSom, tocaDireto, podeCopiar } from "./player.js";
import * as bib from "./biblioteca.js";
import * as telas from "./telas.js";

let a = null, espera = 0, saida = 0, comSom = false, aoFechar = () => {};      // a: { el, de, v, video, conv, mudou }
export const quandoFechar = (f) => { aoFechar = f; };
export const aberta = () => !!a;

export function fechar() {
  clearTimeout(espera); clearTimeout(saida); espera = saida = 0;
  if (!a) return;
  const { el, video, conv, mudou } = a; clearTimeout(a.relogio); a = null;
  conv?.fechar(); if (video) { video.pause(); const u = video.src; video.removeAttribute("src"); video.load(); if (u.startsWith("blob:")) URL.revokeObjectURL(u); }
  el.remove(); if (mudou) aoFechar();
}
/** A lista mudou por aqui: as fileiras de trás se acertam quando o cartão fechar. */
export const marcar = () => { if (a) a.mudou = true; };

function abrir(card, it, v) {
  fechar();
  const r = card.querySelector(".capa").getBoundingClientRect(), el = document.createElement("div"); el.id = "previa"; el.innerHTML = telas.previa(it, v, card.getAttribute("href"));
  document.body.append(el);
  const L = document.documentElement.clientWidth, w = el.offsetWidth, h = el.offsetHeight, entre = (x, de, ate) => Math.max(de, Math.min(ate, x));
  const x = entre(r.left + r.width / 2 - w / 2, 12, L - w - 12), y = entre(r.top + r.height / 2 - h / 2, 76, Math.max(76, innerHeight - h - 12));
  el.style.left = x + scrollX + "px"; el.style.top = y + scrollY + "px";
  el.style.transformOrigin = `${r.left + r.width / 2 - x}px ${r.top + r.height / 2 - y}px`; el.style.setProperty("--de", Math.min(0.9, r.width / w));
  const eu = a = { el, de: card, v, video: null, conv: null, mudou: false, relogio: 0 };
  el.addEventListener("click", (e) => { const b = e.target.closest("[data-pv]"); if (b) { e.preventDefault(); comando(b.dataset.pv); } });
  eu.relogio = setTimeout(() => tocar(eu), 250);
}

async function tocar(eu) {
  if (eu.video) return;
  if (pc?.tablet) return eu.el.classList.add("sem");       // no tablet a prévia, que só aparece com um mouse, mostra só a imagem
  const { v, el } = eu, video = eu.video = document.createElement("video"), ainda = () => a === eu;
  let modos = [], modo = "";
  const semVideo = () => { if (!ainda()) return; eu.conv?.fechar(); eu.conv = null; video.remove(); el.classList.remove("tocando", "pronta"); el.classList.add("sem"); };      // fica só a imagem
  // a janela pode recusar o arquivo, ou a imagem copiada dele: tenta o jeito seguinte antes de desistir
  const falhou = () => { if (ainda()) proximo(); };
  const estado = () => { el.classList.toggle("parada", video.paused); const b = $("[data-pv=play]", el); b.innerHTML = icone(video.paused ? "play" : "pausa"); };
  const ponto = (d) => { const f = bib.fracao(v), t = f > 0 && f < 1 ? f * d : 0; return t > 5 && t < d - 20 ? t : d > 60 ? d * 0.12 : 0; };      // de onde parou, ou um pouco depois da abertura
  video.muted = !comSom; video.volume = Math.min(1, Math.max(0, +ajustes.volume || 0)); video.playsInline = true; video.preload = "auto"; video.tabIndex = -1;
  video.addEventListener("error", () => { if (video.error) falhou(); });
  video.addEventListener("ended", fechar);
  for (const n of ["play", "pause"]) video.addEventListener(n, () => { if (ainda()) estado(); });
  video.addEventListener("playing", () => { if (!ainda()) return; if (!video.videoWidth) return falhou(); el.classList.add("pronta"); });
  const iniciarVideo = async () => {
    try { await video.play(); }
    catch (e) { if (e.name === "NotAllowedError" && !video.muted && ainda()) { video.muted = true; $("[data-pv=som]", el).innerHTML = icone("mudo"); await video.play().catch(() => {}); } }       // com som, a janela pode exigir um clique antes
    if (ainda()) estado();
  };
  let f, info, som;
  function proximo() {
    const este = modo = modos.shift(); if (!modo) return semVideo();
    eu.conv?.fechar(); eu.conv = null; const antes = video.src; if (antes.startsWith("blob:")) URL.revokeObjectURL(antes);
    if (modo === "direto") { video.addEventListener("loadedmetadata", () => { const t = isFinite(video.duration) ? ponto(video.duration) : 0; if (t && modo === "direto") video.currentTime = t; }, { once: true }); video.src = enderecoDe(f); }
    else eu.conv = converter(video, v.arquivo.caminho, info, { copiar: modo === "copiar", queimar: null, audio: som.audio?.i ?? null }, ponto(info.dur), () => { if (modo === este) falhou(); });
    el.classList.add("tocando"); iniciarVideo();
  }
  try {
    if ((await bib.acesso(false)) !== "granted") return semVideo();
    f = await bib.arquivo(v.arquivo.caminho); info = pc ? await pc.video(v.arquivo.caminho) : null;
    if (!ainda()) return;
    $(".pv-tela a", el).append(video);
    if (info) som = faixasDeSom(v, info);
    modos = info ? [tocaDireto({ info, ...som }) && "direto", podeCopiar(info) && "copiar", "converter"].filter(Boolean) : ["direto"];
    proximo();
  } catch (e) { console.warn(e); semVideo(); }
}
function comando(c) {
  const { video } = a;
  if (!video) return tocar(a);
  if (c === "play") video.paused ? video.play().catch(() => {}) : video.pause();
  else if (c === "som") { comSom = video.muted; video.muted = !comSom; $("[data-pv=som]", a.el).innerHTML = icone(comSom ? "som" : "mudo"); }
  else if (isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(video.duration - 1, video.currentTime + (c === "av" ? 10 : -10)));
}
export const somLigado = () => comSom;

/** achar: dos dados do quadro para { it, v }. */
export function iniciar(achar) {
  let de = null, rato = false;                       // quadro embaixo do mouse
  const esperar = () => { clearTimeout(espera); espera = setTimeout(() => {
    const c = document.querySelector(".cartao[data-id]:hover"); if (!rato || a || !c || document.querySelector("dialog[open]") || document.body.classList.contains("tocando")) return;
    const x = achar(c.dataset); if (x?.v) abrir(c, x.it, x.v);
  }, 450); };
  document.addEventListener("pointermove", (e) => {
    rato = e.pointerType === "mouse"; if (!rato) return;
    const c = e.target.closest?.(".cartao[data-id]");
    if (a) {
      if (a.el.contains(e.target) || (c && c === a.de)) { clearTimeout(saida); saida = 0; }
      else saida ||= setTimeout(() => { de = null; fechar(); esperar(); }, 160);
    } else if (c !== de) { de = c; if (c) esperar(); else clearTimeout(espera); }
  });
  document.documentElement.addEventListener("pointerleave", () => { de = null; rato = false; fechar(); });
  // rolou a página ou a fileira: vale o que ficar embaixo do mouse quando parar
  addEventListener("scroll", (e) => { if (!rato) return; if (a) { if (e.target !== document || !a.el.matches(":hover")) { fechar(); esperar(); } } else esperar(); }, { capture: true, passive: true });
  addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  addEventListener("pointerdown", (e) => { if (!a?.el.contains(e.target)) fechar(); }, true);
  addEventListener("hashchange", () => { de = null; fechar(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) fechar(); }); addEventListener("pagehide", fechar);
}
