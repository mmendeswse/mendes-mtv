/* Player: toca o arquivo direto do disco. O que o Chrome não conhece, o programa converte na hora (js/conversa.js); no site, abre no VLC. */
import { $, $$, esc, icone, relogio, aviso, baixar } from "./util.js";
import { ajustes, salvarAjustes, progresso, audios, salvarAudios } from "./banco.js";
import { decodificar, lerLegenda } from "./legendas.js";
import { urlArquivo, caminhoLocal } from "./nomes.js";
import { temVLC, pc, enderecoDe } from "./pasta.js";
import { converter, entende, nomear } from "./conversa.js";
import { lerAudios, comAudio, comum } from "./faixas.js";
import * as bib from "./biblioteca.js";
import * as busca from "./baixar.js";
import { pausado } from "./telas.js";

let a = null;      // sessão atual: { v, url, falas, ... }
const caixa = () => $("#player");

export async function tocar(v, { doInicio = false } = {}) {
  fechar();
  const p = caixa(), it = v.item, prox = bib.seguinte(v);
  const eu = a = { v, url: "", falas: [], atraso: 0, faixas: [...bib.legendas(v)], audios: [], audio: null, info: null, conv: null, corte: new AbortController(), salvo: 0 };
  const sig = { signal: eu.corte.signal };
  p.hidden = false; document.body.classList.add("tocando");
  p.innerHTML = `
    ${pc?.tablet ? '<div class="tela"></div>' : '<video playsinline preload="auto"></video>'}<div class="falas" aria-live="off"></div><div class="girando" hidden></div><div class="p-parado" hidden></div>
    <div class="p-topo"><button class="redondo" data-p="sair" aria-label="Voltar">${icone("voltar")}</button>
      <div><strong>${esc(it.titulo)}</strong><span>${esc(it.tipo === "serie" ? `${v.sub} · ${v.titulo}` : v.sub)}</span></div></div>
    <div class="p-base"><div class="p-linha"><input class="p-tempo" type="range" min="0" max="1" step="any" value="0" aria-label="Posição"><output class="p-dica" hidden></output></div>
      <div class="p-botoes">
        <button data-p="play" aria-label="Tocar ou pausar">${icone("pausa")}</button><button data-p="re" aria-label="Voltar 10 segundos">${icone("re")}</button><button data-p="av" aria-label="Avançar 10 segundos">${icone("av")}</button>
        <button data-p="mudo" aria-label="Som">${icone("som")}</button><input class="p-volume" type="range" min="0" max="1" step="0.05" value="${+ajustes.volume}" aria-label="Volume">
        <span class="p-relogio">0:00 / 0:00</span><i class="vao"></i>
        ${prox ? `<button data-p="prox" aria-label="Próximo: ${esc(prox.titulo)}" title="Próximo: ${esc(prox.sub)}">${icone("prox")}</button>` : ""}
        <button data-p="menu" class="p-audio" hidden></button><button data-p="menu" aria-label="Áudio, legendas e velocidade" aria-expanded="false">${icone("legenda")}</button>
        ${temVLC() ? `<button data-p="vlc" aria-label="Abrir no VLC" title="Abrir no VLC">${icone("fora")}</button>` : ""}
        ${pc?.tablet ? "" : `<button data-p="pip" aria-label="Janela flutuante">${icone("janela")}</button><button data-p="tela" aria-label="Tela cheia">${icone("tela")}</button>`}
      </div></div>
    <div class="p-menu" hidden></div><div class="p-qual" hidden></div><div class="p-painel" hidden></div>`;
  const video = eu.video = pc?.tablet ? pc.tela($(".tela", p)) : $("video", p), tempo = $(".p-tempo", p);
  video.volume = Math.min(1, Math.max(0, +ajustes.volume || 0));
  $(".falas", p).style.setProperty("--fala", ajustes.tamanhoLegenda / 100);

  p.addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]");
    if (b) return comando(b.dataset.p, b);
    if (e.target === video || e.target.closest(".falas")) { if (!$(".p-menu", p).hidden) menu(false); else if (!pc?.tablet) comando("play"); else if (p.classList.contains("parado")) informar(false); else if (!eu.quieto) p.classList.add("quieto"); }       // no tablet, tocar na tela mostra e esconde os botões
  }, sig);
  p.addEventListener("touchstart", () => { eu.quieto = p.classList.contains("quieto"); }, { ...sig, capture: true, passive: true });
  p.addEventListener("dblclick", (e) => { if (e.target === video) comando(!pc?.tablet ? "tela" : e.clientX < innerWidth / 2 ? "re" : "av"); }, sig);
  for (const ev of ["mousemove", "touchstart", "keydown", "focusin"]) p.addEventListener(ev, acordar, sig);
  document.addEventListener("keydown", teclado, sig);
  window.addEventListener("pagehide", guardar, sig);

  video.addEventListener("loadedmetadata", () => {
    if (pc?.tablet) return faixasDoVLC(eu);
    if (eu.volta != null) { video.currentTime = eu.volta; eu.volta = null; return; }       // trocou de áudio: segue do mesmo ponto
    const t = progresso[v.chave]?.t || 0;
    if (!eu.conv && !doInicio && t > 5 && t < video.duration - 20) video.currentTime = t;
    if (!video.videoWidth) falhou("imagem");
  }, sig);
  video.addEventListener("faixas", () => faixasDoVLC(eu), sig);
  video.addEventListener("timeupdate", () => {
    tempoNaTela();
    if (Math.abs(video.currentTime - eu.salvo) > 5) { eu.salvo = video.currentTime; guardar(); }
    // o Chrome toca em silêncio quando não conhece o áudio (AC-3, DTS)
    if (!eu.ouviu && !eu.conv && !(eu.info && !eu.audios.length) && !video.paused && video.currentTime - (eu.inicio ??= video.currentTime) > 1.5) { eu.ouviu = true; if ((pc || navigator.userAgentData) && video.webkitAudioDecodedByteCount === 0) falhou("som"); }
  }, sig);
  video.addEventListener("seeking", () => { if (!eu.ouviu) eu.inicio = undefined; }, sig);
  for (const ev of ["play", "pause"]) video.addEventListener(ev, () => { const b = $("[data-p=play]", p); if (b) b.innerHTML = icone(video.paused ? "play" : "pausa"); acordar(); informar(video.paused, 250); if (video.paused) guardar(); }, sig);
  video.addEventListener("waiting", () => { $(".girando", p).hidden = false; }, sig);
  for (const ev of ["playing", "canplay", "error"]) video.addEventListener(ev, () => { $(".girando", p).hidden = true; }, sig);
  video.addEventListener("error", () => falhou(video.motivo || "formato"), sig);
  video.addEventListener("ended", () => {
    if (eu.conv && !eu.conv.chegouAoFim()) {         // a conversão parou no meio: pula o trecho com defeito, uma vez
      if (eu.pulou && video.currentTime - eu.pulou < 60) { const c = video.currentTime; return falhou(c > 0 ? "meio" : "formato"); }
      eu.pulou = video.currentTime + 3; ligar(eu, {}, eu.pulou); return;
    }
    { const d = video.duration || video.currentTime; bib.anotar(v, d, d); } if (prox && ajustes.proximo) contarProximo(prox); else if (prox) acordar(); else sair(); }, sig);
  tempo.addEventListener("input", () => { if (video.duration) { video.currentTime = tempo.value * video.duration; tempoNaTela(); verImagem(); } }, sig);
  tempo.addEventListener("mousemove", (e) => { const d = $(".p-dica", p), r = tempo.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); d.hidden = !video.duration; d.textContent = relogio(f * video.duration); d.style.left = f * 100 + "%"; }, sig);
  tempo.addEventListener("mouseleave", () => { $(".p-dica", p).hidden = true; }, sig);
  $(".p-volume", p).addEventListener("input", (e) => { video.volume = ajustes.volume = +e.target.value; video.muted = false; somNaTela(); salvarAjustes(); }, sig);

  try {
    const f = await bib.arquivo(v.arquivo.caminho);
    if (a !== eu) return;
    if (pc) { $(".girando", p).hidden = false; const ver = () => pc.video(v.arquivo.caminho).catch(() => null), i = (await ver()) || (await ver()); if (a !== eu) return; conhecer(eu, i); }
    else { const l = await lerAudios(f); if (a !== eu) return; if (l.length) { eu.arquivo = f; Object.assign(eu, faixasDeSom(v, { audios: l })); if (!comum(eu.audio) && !escolhido(v)) eu.audio = eu.audios.find(comum) || eu.audio; audioNaTela(); } }
    const t = progresso[v.chave]?.t || 0;
    if (pc?.tablet) video.abrir(v.arquivo.caminho, { t: !doInicio && t > 5 && t < (eu.info?.dur || Infinity) - 20 ? t : 0, audio: eu.audio?.i, idioma: escolhido(v)?.idioma });
    else if (eu.info && !tocaDireto(eu)) ligar(eu, {}, !doInicio && t > 5 && t < (eu.info.dur || Infinity) - 20 ? t : 0);
    else { eu.url = video.src = enderecoDe(eu.audios.length > 1 && eu.arquivo ? comAudio(f, eu.audios, eu.audio) : f); video.play().catch(() => {}); }     // lê aos poucos do disco, sem carregar o filme inteiro
  } catch (e) { if (a === eu) falhou("arquivo"); return; }
  desenharFala(eu); acordar(); legendaSozinha(eu); perguntarAudio(eu); buscarSozinha(eu);
}

/* ---------- programa de computador: faixas e conversão ---------- */
const grupoDe = (v) => [...v.item.chaves].sort()[0];
const escolhido = (v) => audios[grupoDe(v)];
/** Os áudios do arquivo e o que vai tocar: o que a pessoa já escolheu nesta série, ou o principal do arquivo. */
export function faixasDeSom(v, info) {
  const q = audios[grupoDe(v)], l = nomear(info.audios, v.item.ficha?.idioma, "Áudio"), igual = (x) => q && (q.idioma ? x.idioma === q.idioma : x.titulo === q.titulo);
  return { audios: l, audio: l.find((x) => igual(x) && x.titulo === q.titulo) || l.find(igual) || l.find((x) => x.padrao) || l[0] || null };
}
/** Guarda o que há dentro do arquivo. */
function conhecer(eu, info) {
  if (!info) return;
  eu.info = info; Object.assign(eu, faixasDeSom(eu.v, info));
  eu.faixas.push(...nomear(info.legendas, "", "Legenda").map((l) => ({ rotulo: l.rotulo + (l.forcada ? " (forçada)" : "") + " · do vídeo", idioma: l.idioma, dentro: l.i, imagem: l.imagem })));
  audioNaTela();
}
/** No tablet, as faixas só são conhecidas com o vídeo já aberto, e no DVD chegam aos poucos. */
function faixasDoVLC(eu) {
  const i = eu.video.info, n = (x) => (x ? x.audios.length + x.legendas.length : 0); if (a !== eu || !i || n(i) <= n(eu.info)) return;
  eu.faixas = eu.faixas.filter((x) => x.dentro === undefined); conhecer(eu, i);
  if (eu.audio && eu.audio.i !== i.tocando) eu.video.usarAudio(eu.audio.i);
  legendaSozinha(eu); perguntarAudio(eu);
}
function audioNaTela() { const b = $(".p-audio", caixa()); b.hidden = a.audios.length < 2; b.textContent = "Áudio: " + (a.audio?.rotulo || ""); if (!$(".p-menu", caixa()).hidden) menu(true); }
/** Vídeo com mais de um áudio e nada escolhido ainda nesta série: pergunta no canto, com o vídeo já tocando. */
function perguntarAudio(eu) {
  if (eu.audios.length < 2 || escolhido(eu.v)) return;
  const q = $(".p-qual", caixa()); q.hidden = false;
  q.innerHTML = `<h2>Qual áudio você quer ouvir?</h2><div>${eu.audios.map((x, i) => `<button class="botao" data-p="audio" data-i="${i}" aria-pressed="${x === eu.audio}">${x === eu.audio ? icone("certo") : ""}${esc(x.rotulo)}</button>`).join("")}</div><p>${eu.v.item.tipo === "serie" ? "Vale para a série toda. " : ""}Para trocar depois, use o botão “Áudio”.</p>`;
  setTimeout(() => { if (a === eu) q.hidden = true; }, 15000);
}
const DIRETO = /^(aac|mp3|opus|vorbis|flac)$/;
export const tocaDireto = ({ info, audio, audios: l }) => /mp4|matroska/.test(info.formato) && entende(info.video) && (!audio || (audio === l[0] && DIRETO.test(audio.codec)));
export const podeCopiar = (info) => entende(info.video) && !/avi/.test(info.formato);
function ligar(eu, op, t) {
  const { video, info } = eu, parado = video.paused && !!video.currentSrc && !video.ended, antes = eu.conv?.op || {}; eu.conv?.fechar(); if (eu.url) URL.revokeObjectURL(eu.url);
  $(".girando", caixa()).hidden = false; $(".p-painel", caixa()).hidden = true;
  eu.conv = converter(video, eu.v.arquivo.caminho, info, { copiar: podeCopiar(info), queimar: null, ...antes, audio: eu.audio?.i ?? null, ...op }, t, () => { if (a === eu) falhou("formato"); });
  eu.url = eu.conv.url; if (!parado) video.play().catch(() => {});
}
function usarAudio(x) {
  const eu = a; if (!x) return;
  const outro = x !== eu.audio; eu.audio = x; audios[grupoDe(eu.v)] = { idioma: x.idioma, titulo: x.titulo }; salvarAudios(); audioNaTela(); $(".p-qual", caixa()).hidden = true;
  if (!outro) return;
  if (pc?.tablet) eu.video.usarAudio(x.i);
  else if (eu.arquivo) {
    const { video } = eu, parado = video.paused, ritmo = video.playbackRate; $(".p-painel", caixa()).hidden = true;
    eu.volta = eu.volta ?? video.currentTime; eu.ouviu = false; eu.inicio = undefined; URL.revokeObjectURL(eu.url);
    eu.url = video.src = enderecoDe(comAudio(eu.arquivo, eu.audios, x)); video.playbackRate = ritmo; if (!parado) video.play().catch(() => {});
  } else if (eu.conv) eu.conv.mudar({ audio: x.i }); else ligar(eu, {}, eu.video.currentTime);
  legendaSozinha(eu);
}
/** Liga a legenda preferida. A de dentro do vídeo só entra sozinha quando o áudio está em outra língua. */
function legendaSozinha(eu) {
  if (!ajustes.legenda || eu.faixa) return;
  const serve = (x) => x.idioma === ajustes.legenda && !/forçada/.test(x.rotulo);
  const l = eu.faixas.find((x) => x.dentro === undefined && serve(x)) || eu.faixas.find((x) => x.dentro === undefined && !x.idioma) || (eu.audio?.idioma && eu.audio.idioma !== ajustes.legenda && (eu.faixas.find((x) => serve(x) && !x.imagem) || eu.faixas.find(serve)));
  if (l) usarLegenda(l);
}

function tempoNaTela() {
  const { video } = a, p = caixa(), f = video.duration ? video.currentTime / video.duration : 0, t = $(".p-tempo", p);
  t.value = f; t.style.setProperty("--f", f * 100 + "%"); t.setAttribute("aria-valuetext", relogio(video.currentTime));
  $(".p-relogio", p).textContent = `${relogio(video.currentTime)} / ${relogio(video.duration)}`;
}
const somNaTela = () => { $("[data-p=mudo]", caixa()).innerHTML = icone(a.video.muted || !a.video.volume ? "mudo" : "som"); };
function guardar() { const { v, video } = a || {}; if (video?.duration && isFinite(video.duration) && video.currentTime > 10) bib.anotar(v, video.currentTime, video.duration); }

if (pc?.tablet) globalThis.mendesGuardar = () => { if (a) guardar(); };       // o aplicativo chama quando sai da frente

let dorme, espera;
function acordar() {
  const p = caixa(); p.classList.remove("quieto"); clearTimeout(dorme);
  dorme = setTimeout(() => { if (a && !a.video.paused && $(".p-menu", p).hidden) p.classList.add("quieto"); }, 2800);
}

/** Com o vídeo pausado, mostra por cima dele o que está passando. depois: em quanto tempo, para uma parada de passagem não piscar na tela. */
function informar(sim, depois = 0) {
  const p = caixa(), t = $(".p-parado", p); clearTimeout(espera); if (!t) return;
  if (!sim) { t.hidden = true; p.classList.remove("parado"); return; }
  espera = setTimeout(() => {
    if (!a || !a.video.paused || a.video.ended || !$(".p-painel", p).hidden || !$(".p-menu", p).hidden || !t.hidden) return;
    t.innerHTML = pausado(a.v, a.video.duration); t.hidden = false; p.classList.add("parado");
  }, depois);
}
/** Pausado e procurando um ponto do vídeo: deixa ver a imagem, e as informações voltam em seguida. */
function verImagem() { if (a.video.paused) { informar(false); informar(true, 3000); } }

function comando(c, b) {
  const { video, v } = a;
  if (c === "play") video.paused ? video.play().catch(() => {}) : video.pause();
  else if (c === "re") { video.currentTime = Math.max(0, video.currentTime - 10); verImagem(); }
  else if (c === "av") { video.currentTime = Math.min(video.duration || 0, video.currentTime + 10); verImagem(); }
  else if (c === "mudo") { video.muted = !video.muted; somNaTela(); }
  else if (c === "tela") document.fullscreenElement ? document.exitFullscreen() : caixa().requestFullscreen ? caixa().requestFullscreen().catch(() => {}) : video.webkitEnterFullscreen?.();
  else if (c === "pip") document.pictureInPictureElement ? document.exitPictureInPicture() : video.requestPictureInPicture?.().catch(() => aviso("Não foi possível abrir a janela flutuante."));
  else if (c === "menu") menu($(".p-menu", caixa()).hidden);
  else if (c === "vlc") { video.pause(); abrirNoVLC(v, video.currentTime); }
  else if (c === "prox") { guardar(); irPara(bib.seguinte(v)); }
  else if (c === "visto") { bib.marcar([v], true); sair(); }
  else if (c === "seguir") $(".p-painel", caixa()).hidden = true;
  else if (c === "sair") sair();
  else if (c === "legenda") { const l = a.faixas[b.dataset.i]; if (l) usarLegenda(l); else { a.falas = []; a.faixa = null; if (pc?.tablet) video.usarLegenda(null); if (a.conv?.op.queimar != null) a.conv.mudar({ queimar: null }); ajustes.legenda = ""; salvarAjustes(); } menu(true); }
  else if (c === "audio") { const m = !!b.closest(".p-menu"); usarAudio(a.audios[b.dataset.i]); if (m) menu(true); }
  else if (c === "carregar") carregarLegenda();
  else if (c === "buscar") buscarLegenda(a);
  else if (c === "salvar") { const [nome, texto] = busca.arquivoDe(v, a.faixa.falas); baixar(nome, texto, "application/x-subrip"); aviso("Coloque o arquivo na mesma pasta do vídeo, com o mesmo nome.", 7000); }
  else if (c === "duvida") { const eu = a, f = eu.duvida; eu.duvida = null; busca.liberar(true).then(() => busca.guardarAssimMesmo(v, f)).then((x) => entrou(eu, x), (e) => aviso(busca.explicar(e))); }
  else if (c === "atraso") { a.atraso = Math.round((a.atraso + +b.dataset.n) * 10) / 10; video.atrasar?.(a.atraso); menu(true); }
  else if (c === "tamanho") { ajustes.tamanhoLegenda = Math.min(200, Math.max(60, ajustes.tamanhoLegenda + +b.dataset.n)); $(".falas", caixa()).style.setProperty("--fala", ajustes.tamanhoLegenda / 100); salvarAjustes(); menu(true); }
  else if (c === "vel") { video.defaultPlaybackRate = video.playbackRate = +b.dataset.n; menu(true); }
}
function teclado(e) {
  if (!a || e.target.closest("dialog") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === " " && e.target.closest("button")) return;
  if (e.target.matches(".p-volume, .p-menu *") && e.key.startsWith("Arrow")) return;
  const m = { " ": "play", k: "play", ArrowLeft: "re", ArrowRight: "av", j: "re", l: "av", m: "mudo", f: "tela", c: "menu", n: bib.seguinte(a.v) && "prox" }[e.key];
  if (m) { e.preventDefault(); comando(m); acordar(); }
  else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); const s = $(".p-volume", caixa()); s.value = +s.value + (e.key === "ArrowUp" ? 0.05 : -0.05); s.dispatchEvent(new Event("input")); acordar(); }
  else if (e.key === "Escape" && !document.fullscreenElement) { if (!$(".p-menu", caixa()).hidden) menu(false); else sair(); }
}

/* ---------- legendas ---------- */
async function usarLegenda(l) {
  const eu = a;
  if (pc?.tablet) {                                  // a de dentro do vídeo quem desenha é o VLC
    eu.video.usarLegenda(l.dentro ?? null);
    if (l.dentro !== undefined) { eu.falas = []; eu.faixa = l; if (l.idioma) { ajustes.legenda = l.idioma; salvarAjustes(); } return; }
  }
  if (l.imagem) {                                    // legenda em imagem: vai desenhada no próprio vídeo
    eu.falas = []; eu.faixa = l; if (l.idioma) { ajustes.legenda = l.idioma; salvarAjustes(); }
    if (eu.conv) eu.conv.mudar({ queimar: l.dentro }); else ligar(eu, { queimar: l.dentro }, eu.video.currentTime);
    return;
  }
  if (eu.conv?.op.queimar != null) eu.conv.mudar({ queimar: null });
  if (l.dentro !== undefined && !l.falas) return lerDeDentro(eu, l);
  try {
    const falas = l.falas || lerLegenda(decodificar(await (await bib.arquivo(l.caminho)).arrayBuffer()));
    if (a !== eu) return;
    if (!falas.length) throw new Error("vazia");
    a.falas = l.falas = falas; a.faixa = l; if (l.idioma) { ajustes.legenda = l.idioma; salvarAjustes(); }
  } catch { aviso("Não consegui ler essa legenda."); }
}
/** A legenda de dentro do vídeo chega aos poucos, enquanto o arquivo é lido. */
async function lerDeDentro(eu, l) {
  eu.falas = []; eu.faixa = l; if (l.idioma) { ajustes.legenda = l.idioma; salvarAjustes(); }
  try {
    const r = await fetch(`midia/:legenda?${new URLSearchParams({ c: eu.v.arquivo.caminho, i: l.dentro })}`, { signal: eu.corte.signal }); if (!r.ok) throw new Error(r.status);
    const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader(); let texto = "", vez = 0;
    for (;;) {
      const { done, value } = await leitor.read(); if (a !== eu) return; if (!done) texto += value;
      if (done || Date.now() - vez > 1500) { vez = Date.now(); const falas = lerLegenda(texto); if (eu.faixa === l) eu.falas = falas; if (done) { l.falas = falas; return; } }
    }
  } catch (e) { if (a === eu && e.name !== "AbortError" && eu.faixa === l) { eu.faixa = null; aviso("Não consegui ler essa legenda."); } }
}
/** Procura na internet, confere com as falas e guarda ao lado do vídeo. sozinha: ninguém pediu, então só avisa quando acha. */
async function buscarLegenda(eu, sozinha = false) {
  if (eu.buscando) return;
  if (!(await busca.estado()).tem) { if (!sozinha) aviso(busca.explicar({ tipo: "semchave" }), 7000); return; }
  if (!sozinha && busca.temPasta()) await busca.liberar(true);       // no site, o Chrome pergunta se pode gravar na pasta
  if (a !== eu || eu.buscando) return;
  const andar = (t) => { eu.buscando = t; if (a !== eu) return; const x = $(".p-busca", caixa()); if (x) x.textContent = t; };
  andar("Procurando legenda…"); if (!sozinha) menu(true);
  let r; try { r = await busca.buscar(eu.v, andar); } catch (e) { console.warn(e); r = { erro: busca.explicar(e) }; }
  eu.buscando = ""; if (a !== eu) return;
  if (r.falas) return entrou(eu, r, sozinha);
  eu.duvida = r.duvida; if (!$(".p-menu", caixa()).hidden) menu(true);
  if (!sozinha) aviso(r.erro || (r.duvida ? "Achei uma legenda, mas ela não combina com as falas deste vídeo. Se quiser, use assim mesmo pelo menu." : "Não achei legenda em português para este vídeo."), 8000);
}
async function entrou(eu, { caminho, falas }, sozinha) {
  if (a !== eu) return;
  const l = caminho ? bib.legendas(eu.v).find((x) => x.caminho === caminho) : { rotulo: "Português", idioma: "pt", falas, solta: true }; if (!l) return;
  eu.faixas.unshift({ ...l, rotulo: eu.faixas.some((x) => x.rotulo === l.rotulo) ? l.rotulo + " (nova)" : l.rotulo });
  if (!sozinha || (ajustes.legenda && !eu.faixa)) { eu.atraso = 0; await usarLegenda(eu.faixas[0]); if (a !== eu) return; }
  if (!$(".p-menu", caixa()).hidden) menu(true); aviso(caminho ? "Legenda em português pronta e guardada ao lado do vídeo." : "Legenda em português pronta. Este navegador não gravou na pasta: para guardar, use “Baixar o arquivo da legenda” no menu.", caminho ? 4500 : 8000);
}
/** Vídeo falado em outro idioma e sem legenda em português: busca sem ninguém pedir. */
function buscarSozinha(eu) {
  if (!busca.temBusca() || !ajustes.buscarLegenda || !ajustes.legenda || !navigator.onLine || !eu.audio?.idioma || eu.audio.idioma === "pt" || eu.faixas.some((x) => x.idioma === "pt" && !/forçada/.test(x.rotulo))) return;
  busca.liberar().then((pode) => { if (pode && a === eu) buscarLegenda(eu, true); });         // sem permissão de gravar, só quando a pessoa pede
}
function carregarLegenda() {
  const i = document.createElement("input"); i.type = "file"; i.accept = ".srt,.vtt,.ass,.ssa";
  i.onchange = async () => { const f = i.files[0]; if (!f || !a) return; const l = { rotulo: f.name, idioma: "", falas: lerLegenda(decodificar(await f.arrayBuffer())) }; a.faixas.push(l); await usarLegenda(l); menu(true); };
  i.click();
}
function desenharFala(eu) {
  if (a !== eu) return;
  const t = eu.video.currentTime - eu.atraso, html = eu.falas.filter((f) => f.de <= t && t < f.ate).map((f) => `<p>${f.html}</p>`).join("");
  if (html !== eu.fala) $(".falas", caixa()).innerHTML = eu.fala = html;
  setTimeout(() => requestAnimationFrame(() => desenharFala(eu)), 60);
}
function menu(abrir) {
  const m = $(".p-menu", caixa()); m.hidden = !abrir; $("[data-p=menu]", caixa()).setAttribute("aria-expanded", abrir); acordar(); informar(!abrir && a.video.paused);
  if (!abrir) return;
  const op = (attr, texto, sim) => `<button ${attr} aria-pressed="${!!sim}">${sim ? icone("certo") : "<i></i>"}${esc(texto)}</button>`;
  m.innerHTML = `<div class="p-faixas"><h3>Áudio</h3>${a.audios.map((x, i) => op(`data-p="audio" data-i="${i}"`, x.rotulo, a.audio === x)).join("") || `<p class="ajuda">Não consegui ler os áudios deste arquivo.</p>`}</div><div class="p-faixas"><h3>Legendas</h3>${op('data-p="legenda" data-i="-1"', "Desligadas", !a.faixa)}${a.faixas.map((l, i) => op(`data-p="legenda" data-i="${i}"`, l.rotulo, a.faixa === l)).join("")}
    ${busca.temBusca() ? (a.buscando ? `<p class="ajuda p-busca" role="status">${esc(a.buscando)}</p>` : op('data-p="buscar"', "Buscar em português…")) : ""}${a.duvida ? op('data-p="duvida"', "Usar a que não combinou") : ""}${a.faixa?.solta ? op('data-p="salvar"', "Baixar o arquivo da legenda") : ""}
    ${op('data-p="carregar"', "Abrir um arquivo…")}</div>
    <div><h3>Ajuste da legenda</h3><p class="passo"><span>Tempo</span><button data-p="atraso" data-n="-0.5" aria-label="Adiantar a legenda">−</button><b>${a.atraso.toLocaleString("pt-BR")} s</b><button data-p="atraso" data-n="0.5" aria-label="Atrasar a legenda">+</button></p>
    <p class="passo"${pc?.tablet && a.faixa?.dentro !== undefined ? " hidden" : ""}><span>Tamanho</span><button data-p="tamanho" data-n="-10" aria-label="Diminuir">−</button><b>${ajustes.tamanhoLegenda}%</b><button data-p="tamanho" data-n="10" aria-label="Aumentar">+</button></p>
    <h3>Velocidade</h3><p class="velocidades">${[0.75, 1, 1.25, 1.5, 2].map((x) => `<button data-p="vel" data-n="${x}" aria-pressed="${a.video.playbackRate === x}">${x.toLocaleString("pt-BR")}×</button>`).join("")}</p></div>`;
}

/* ---------- quando não dá para tocar aqui ---------- */
function falhou(tipo) {
  if (!a) return;
  // no programa, o que a janela não toca direto é convertido na hora; se nem assim, sobra o VLC, mas só quando a pessoa pede
  if (a.info && !pc?.tablet && tipo !== "arquivo" && tipo !== "meio") {
    const t = a.video.currentTime || progresso[a.v.chave]?.t || 0;
    if (!a.conv) return ligar(a, tipo === "som" ? {} : { copiar: false }, t);
    if (a.conv.op.copiar) return ligar(a, { copiar: false }, t);
  }
  const p = $(".p-painel", caixa()), nome = a.v.arquivo.caminho.split("/").pop();
  const vlc = pc?.tablet ? "" : temVLC() ? (pc ? " Se tiver o VLC, tente por ele." : " No VLC ele abre normalmente.") : " Neste aparelho, abra pelo aplicativo VLC.";
  const [t, x] = {
    formato: [pc ? "Não consegui tocar este arquivo" : "O navegador não toca este arquivo", (pc ? "Ele pode estar com defeito ou protegido." : "O formato do vídeo não é aceito aqui.") + vlc],
    meio: ["O vídeo parou no meio", "O arquivo tem um trecho com defeito. Você pode avançar além dele." + vlc],
    imagem: ["O vídeo está sem imagem", "O navegador não conhece este tipo de imagem (costuma ser H.265)." + vlc],
    som: ["Este arquivo está sem som", "O navegador não conhece este tipo de áudio (costuma ser AC-3 ou DTS)." + vlc],
    arquivo: ["Não encontrei o arquivo", pc?.tablet ? "Confira se o cartão está no tablet e tente de novo." : "O HD pode estar desconectado, ou o arquivo mudou de lugar. Conecte o HD ou atualize a biblioteca nos ajustes."]
  }[tipo];
  if (tipo !== "arquivo") a.video.pause();
  p.hidden = false; $(".girando", caixa()).hidden = true;
  p.innerHTML = `<h2>${t}</h2><p>${x}</p><p class="arquivo">${esc(nome)}</p><div class="acoes">
    ${tipo === "arquivo" || !temVLC() ? "" : `<button class="botao forte" data-p="vlc">${icone("fora")}Abrir no VLC</button>`}
    ${tipo === "som" || tipo === "meio" ? `<button class="botao" data-p="seguir">${tipo === "som" ? "Continuar sem som" : "Fechar aviso"}</button>` : tipo === "arquivo" ? "" : `<button class="botao" data-p="visto">Marcar como visto</button>`}
    <button class="botao" data-p="sair">Voltar</button></div>`;
  $("button", p).focus();
}
function contarProximo(prox) {
  const p = $(".p-painel", caixa()), eu = a; let n = 8;
  p.hidden = false; p.classList.add("canto");
  const passo = () => {
    if (a !== eu || p.hidden) return;
    if (n <= 0) return irPara(prox);
    p.innerHTML = `<p>A seguir em ${n--} s</p><h2>${esc(prox.sub)} · ${esc(prox.titulo)}</h2><div class="acoes"><button class="botao forte" data-p="prox">${icone("play")}Assistir agora</button><button class="botao" data-p="sair">Parar</button></div>`;
    setTimeout(passo, 1000);
  };
  passo();
}

/* ---------- programa de computador: VLC, só pelo botão ---------- */
let noVLC = null;                                    // { id, v }: o que está aberto lá
async function tocarNoVLC(v, t) {
  const p = caixa(), id = String(Date.now()); noVLC = { id, v };
  p.hidden = false; document.body.classList.add("tocando");
  const painel = (h, x, botoes = "") => { p.innerHTML = `<div class="p-painel"><h2>${h}</h2><p>${x}</p><p class="arquivo">${esc(v.arquivo.caminho.split("/").pop())}</p><div class="acoes">${botoes}<a class="botao" href="#/titulo/${encodeURIComponent(v.item.id)}">Voltar</a></div></div>`; $(".botao", p).focus(); };
  painel("Abrindo no VLC…", "O ponto em que você parar fica guardado aqui.");
  const l = ajustes.legenda && bib.legendas(v).find((x) => x.idioma === ajustes.legenda && !/forçada/.test(x.rotulo));
  const r = await pc.vlc(id, v.arquivo.caminho, { tempo: t, legenda: l?.caminho || null });
  if (noVLC?.id !== id) return;
  if (r === "ok") return painel("Tocando no VLC", "O ponto em que você parar fica guardado aqui.");
  noVLC = null;
  if (r === "semvlc") painel("Falta o VLC", "Ele é grátis. Instale e abra o vídeo de novo.", '<a class="botao forte" href="https://www.videolan.org/vlc/" target="_blank" rel="noopener">Baixar o VLC</a>');
  else painel("Não encontrei o arquivo", "O HD pode estar desconectado, ou o arquivo mudou de lugar.");
}
pc?.aoVLC?.(({ id, t, d, fim, saindo }) => {
  if (noVLC?.id !== id) return;
  const { v } = noVLC, acabou = fim && d > 0 && (t / d > 0.95 || d - t < 6);
  if (d > 0 && (t > 10 || acabou)) bib.anotar(v, acabou ? d : t, d);
  if (!fim) return;
  noVLC = null;
  if (location.hash !== endereco(v)) return bib.eventos.dispatchEvent(new CustomEvent("mudou"));
  const prox = acabou && !saindo && ajustes.proximo && bib.seguinte(v);
  if (prox) irPara(prox); else location.hash = "#/titulo/" + encodeURIComponent(v.item.id);
});

/** Baixa uma lista .m3u8 que aponta para o arquivo no disco; em séries, segue com os próximos episódios. */
export async function abrirNoVLC(v, t = 0) {
  if (pc) { fechar(); if (location.hash !== endereco(v)) history.pushState(null, "", endereco(v)); return tocarNoVLC(v, t || progresso[v.chave]?.t || 0); }
  if (!ajustes.caminho && !(await perguntarCaminho())) return;
  const fila = [v]; while (fila.length < 60) { const n = bib.seguinte(fila.at(-1)); if (!n) break; fila.push(n); }
  const linhas = ["#EXTM3U"];
  fila.forEach((x, i) => { linhas.push(`#EXTINF:-1,${x.item.titulo}${x.sub ? " - " + x.sub : ""}`.replace(/[\r\n]/g, " ")); if (!i && t > 5) linhas.push("#EXTVLCOPT:start-time=" + Math.floor(t)); linhas.push(urlArquivo(ajustes.caminho, x.arquivo.caminho)); });
  baixar(`${v.item.titulo} ${v.sub}`.replace(/[^\p{L}\p{N} \-]+/gu, " ").trim() + ".m3u8", linhas.join("\n") + "\n", "application/x-mpegurl");
  aviso("Lista baixada. Clique nela nos downloads do Chrome para abrir no VLC.", 7000);
}
export async function copiarCaminho(v) {
  if (pc) { try { await navigator.clipboard.writeText(await pc.caminho(v.arquivo.caminho)); aviso("Caminho copiado."); } catch { aviso("Não consegui copiar."); } return; }
  if (!ajustes.caminho && !(await perguntarCaminho())) return;
  try { await navigator.clipboard.writeText(caminhoLocal(ajustes.caminho, v.arquivo.caminho)); aviso("Caminho copiado."); } catch { aviso("O navegador não deixou copiar."); }
}
function perguntarCaminho() {
  const d = $("#caminho"); d.innerHTML = `<form method="dialog"><h2>Onde fica a pasta “${esc(bib.B.nome)}”?</h2>
    <p>O Chrome não conta ao site o endereço completo. Para o VLC achar os arquivos, cole aqui o caminho da pasta. No Windows: botão direito na pasta, “Copiar como caminho”.</p>
    <input name="c" required placeholder="D:\\Filmes" aria-label="Caminho da pasta" autocomplete="off" spellcheck="false">
    <div class="acoes"><button class="botao forte" value="ok">Salvar</button><button class="botao" value="" formnovalidate>Cancelar</button></div></form>`;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  d.returnValue = ""; d.showModal();
  return new Promise((ok) => d.addEventListener("close", () => { const c = $("input", d).value.trim().replace(/^["']|["']$/g, ""); if (d.returnValue === "ok" && c) { ajustes.caminho = c; salvarAjustes(); ok(true); } else ok(false); }, { once: true }));
}

export const endereco = (v) => `#/assistir/${encodeURIComponent(v.item.id)}/${encodeURIComponent(v.chave)}`;
const irPara = (v) => { if (v) location.replace(endereco(v)); };
function sair() { location.hash = "#/titulo/" + encodeURIComponent(a.v.item.id); }
export function fechar() {
  if (!a) { const p = caixa(); if (!p.hidden) { p.hidden = true; p.innerHTML = ""; document.body.classList.remove("tocando"); } return; }
  guardar(); clearTimeout(dorme); clearTimeout(espera); a.corte.abort(); a.conv?.fechar();
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  a.video.pause(); a.video.removeAttribute("src"); a.video.load(); if (a.url) URL.revokeObjectURL(a.url);
  a = null;
  const p = caixa(); p.hidden = true; p.innerHTML = ""; p.className = ""; document.body.classList.remove("tocando");
}
export const sairDaTelaCheia = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
