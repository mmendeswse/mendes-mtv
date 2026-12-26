/* Player: toca o arquivo direto do disco. Quando o Chrome não conhece o formato, abre no VLC. */
import { $, $$, esc, icone, relogio, aviso, baixar } from "./util.js";
import { ajustes, salvarAjustes, progresso } from "./banco.js";
import { decodificar, lerLegenda } from "./legendas.js";
import { urlArquivo, caminhoLocal } from "./nomes.js";
import { temVLC, pc, enderecoDe } from "./pasta.js";
import * as bib from "./biblioteca.js";
import { C, converter, converterSozinho, cancelar, naFila, podeConverter } from "./conversor.js";

let a = null;      // sessão atual: { v, url, falas, ... }
const caixa = () => $("#player");

export async function tocar(v, { doInicio = false } = {}) {
  fechar();
  if (soNoVLC(v)) return tocarNoVLC(v, doInicio ? 0 : progresso[v.chave]?.t || 0);
  const p = caixa(), it = v.item, prox = bib.seguinte(v);
  const eu = a = { v, url: "", falas: [], atraso: 0, faixas: bib.legendas(v), corte: new AbortController(), salvo: 0 };
  const sig = { signal: eu.corte.signal };
  p.hidden = false; document.body.classList.add("tocando");
  p.innerHTML = `
    <video playsinline preload="auto"></video><div class="falas" aria-live="off"></div><div class="girando" hidden></div>
    <div class="p-topo"><button class="redondo" data-p="sair" aria-label="Voltar">${icone("voltar")}</button>
      <div><strong>${esc(it.titulo)}</strong><span>${esc(it.tipo === "serie" ? `${v.sub} · ${v.titulo}` : v.sub)}</span></div></div>
    <div class="p-base"><div class="p-linha"><input class="p-tempo" type="range" min="0" max="1" step="any" value="0" aria-label="Posição"><output class="p-dica" hidden></output></div>
      <div class="p-botoes">
        <button data-p="play" aria-label="Tocar ou pausar">${icone("pausa")}</button><button data-p="re" aria-label="Voltar 10 segundos">${icone("re")}</button><button data-p="av" aria-label="Avançar 10 segundos">${icone("av")}</button>
        <button data-p="mudo" aria-label="Som">${icone("som")}</button><input class="p-volume" type="range" min="0" max="1" step="0.05" value="${+ajustes.volume}" aria-label="Volume">
        <span class="p-relogio">0:00 / 0:00</span><i class="vao"></i>
        ${prox ? `<button data-p="prox" aria-label="Próximo: ${esc(prox.titulo)}" title="Próximo: ${esc(prox.sub)}">${icone("prox")}</button>` : ""}
        <button data-p="menu" aria-label="Legendas e velocidade" aria-expanded="false">${icone("legenda")}</button>
        ${temVLC() ? `<button data-p="vlc" aria-label="Abrir no VLC" title="Abrir no VLC">${icone("fora")}</button>` : ""}
        <button data-p="pip" aria-label="Janela flutuante">${icone("janela")}</button><button data-p="tela" aria-label="Tela cheia">${icone("tela")}</button>
      </div></div>
    <div class="p-menu" hidden></div><div class="p-painel" hidden></div>`;
  const video = eu.video = $("video", p), tempo = $(".p-tempo", p);
  video.volume = Math.min(1, Math.max(0, +ajustes.volume || 0));
  $(".falas", p).style.setProperty("--fala", ajustes.tamanhoLegenda / 100);

  p.addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]");
    if (b) return comando(b.dataset.p, b);
    if (e.target === video || e.target.closest(".falas")) { if (!$(".p-menu", p).hidden) menu(false); else comando("play"); }
  }, sig);
  p.addEventListener("dblclick", (e) => { if (e.target === video) comando("tela"); }, sig);
  for (const ev of ["mousemove", "touchstart", "keydown", "focusin"]) p.addEventListener(ev, acordar, sig);
  document.addEventListener("keydown", teclado, sig);
  window.addEventListener("pagehide", guardar, sig);

  video.addEventListener("loadedmetadata", () => {
    const t = progresso[v.chave]?.t || 0;
    if (!doInicio && t > 5 && t < video.duration - 20) video.currentTime = t;
    if (!video.videoWidth) falhou("imagem");
  }, sig);
  video.addEventListener("timeupdate", () => {
    tempoNaTela();
    if (Math.abs(video.currentTime - eu.salvo) > 5) { eu.salvo = video.currentTime; guardar(); }
    // o Chrome toca em silêncio quando não conhece o áudio (AC-3, DTS)
    if (!eu.ouviu && !video.paused && video.currentTime - (eu.inicio ??= video.currentTime) > 1.5) { eu.ouviu = true; if ((pc || navigator.userAgentData) && video.webkitAudioDecodedByteCount === 0) semSom(eu); }
  }, sig);
  video.addEventListener("seeking", () => { if (!eu.ouviu) eu.inicio = undefined; }, sig);
  for (const ev of ["play", "pause"]) video.addEventListener(ev, () => { const b = $("[data-p=play]", p); if (b) b.innerHTML = icone(video.paused ? "play" : "pausa"); acordar(); if (video.paused) guardar(); }, sig);
  video.addEventListener("waiting", () => { $(".girando", p).hidden = false; }, sig);
  for (const ev of ["playing", "canplay", "error"]) video.addEventListener(ev, () => { $(".girando", p).hidden = true; }, sig);
  video.addEventListener("error", () => falhou("formato"), sig);
  video.addEventListener("ended", () => { bib.anotar(v, video.duration, video.duration); if (prox && ajustes.proximo) contarProximo(prox); else if (prox) acordar(); else sair(); }, sig);
  tempo.addEventListener("input", () => { if (video.duration) { video.currentTime = tempo.value * video.duration; tempoNaTela(); } }, sig);
  tempo.addEventListener("mousemove", (e) => { const d = $(".p-dica", p), r = tempo.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); d.hidden = !video.duration; d.textContent = relogio(f * video.duration); d.style.left = f * 100 + "%"; }, sig);
  tempo.addEventListener("mouseleave", () => { $(".p-dica", p).hidden = true; }, sig);
  $(".p-volume", p).addEventListener("input", (e) => { video.volume = ajustes.volume = +e.target.value; video.muted = false; somNaTela(); salvarAjustes(); }, sig);

  try {
    const f = await bib.arquivo(v.arquivo.caminho);
    if (a !== eu) return;
    eu.url = video.src = enderecoDe(f);     // lê aos poucos do disco, sem carregar o filme inteiro
    video.play().catch(() => {});
  } catch (e) { if (a === eu) falhou("arquivo"); return; }
  if (ajustes.legenda) { const l = eu.faixas.find((x) => x.idioma === ajustes.legenda && !/forçada/.test(x.rotulo)) || eu.faixas.find((x) => !x.idioma); if (l) await usarLegenda(l); }
  desenharFala(eu); acordar();
}

function tempoNaTela() {
  const { video } = a, p = caixa(), f = video.duration ? video.currentTime / video.duration : 0, t = $(".p-tempo", p);
  t.value = f; t.style.setProperty("--f", f * 100 + "%"); t.setAttribute("aria-valuetext", relogio(video.currentTime));
  $(".p-relogio", p).textContent = `${relogio(video.currentTime)} / ${relogio(video.duration)}`;
}
const somNaTela = () => { $("[data-p=mudo]", caixa()).innerHTML = icone(a.video.muted || !a.video.volume ? "mudo" : "som"); };
function guardar() { const { v, video } = a || {}; if (video?.duration && isFinite(video.duration) && video.currentTime > 10) bib.anotar(v, video.currentTime, video.duration); }

let dorme;
function acordar() {
  const p = caixa(); p.classList.remove("quieto"); clearTimeout(dorme);
  dorme = setTimeout(() => { if (a && !a.video.paused && $(".p-menu", p).hidden) p.classList.add("quieto"); }, 2800);
}

function comando(c, b) {
  const { video, v } = a;
  if (c === "play") video.paused ? video.play().catch(() => {}) : video.pause();
  else if (c === "re") video.currentTime = Math.max(0, video.currentTime - 10);
  else if (c === "av") video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
  else if (c === "mudo") { video.muted = !video.muted; somNaTela(); }
  else if (c === "tela") document.fullscreenElement ? document.exitFullscreen() : caixa().requestFullscreen ? caixa().requestFullscreen().catch(() => {}) : video.webkitEnterFullscreen?.();
  else if (c === "pip") document.pictureInPictureElement ? document.exitPictureInPicture() : video.requestPictureInPicture?.().catch(() => aviso("Não foi possível abrir a janela flutuante."));
  else if (c === "menu") menu($(".p-menu", caixa()).hidden);
  else if (c === "vlc") { video.pause(); abrirNoVLC(v, video.currentTime); }
  else if (c === "prox") { guardar(); irPara(bib.seguinte(v)); }
  else if (c === "visto") { bib.marcar([v], true); sair(); }
  else if (c === "seguir") { a.segue = true; $(".p-painel", caixa()).hidden = true; }
  else if (c === "converter") (a.segue = false, converter(v)).then((ok) => { if (ok) andamento(); else aviso("Sem a permissão para gravar na pasta, não dá para criar a cópia."); }).catch((e) => { console.warn(e); aviso("O Chrome não deixou gravar nessa pasta."); });
  else if (c === "parar") { cancelar(v); falhou("som"); }
  else if (c === "sair") sair();
  else if (c === "legenda") { const l = a.faixas[b.dataset.i]; if (l) usarLegenda(l); else { a.falas = []; a.faixa = null; ajustes.legenda = ""; salvarAjustes(); } menu(true); }
  else if (c === "carregar") carregarLegenda();
  else if (c === "atraso") { a.atraso = Math.round((a.atraso + +b.dataset.n) * 10) / 10; menu(true); }
  else if (c === "tamanho") { ajustes.tamanhoLegenda = Math.min(200, Math.max(60, ajustes.tamanhoLegenda + +b.dataset.n)); $(".falas", caixa()).style.setProperty("--fala", ajustes.tamanhoLegenda / 100); salvarAjustes(); menu(true); }
  else if (c === "vel") { video.playbackRate = +b.dataset.n; menu(true); }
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
  try {
    const falas = l.falas || lerLegenda(decodificar(await (await bib.arquivo(l.caminho)).arrayBuffer()));
    if (a !== eu) return;
    if (!falas.length) throw new Error("vazia");
    a.falas = l.falas = falas; a.faixa = l; if (l.idioma) { ajustes.legenda = l.idioma; salvarAjustes(); }
  } catch { aviso("Não consegui ler essa legenda."); }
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
  const m = $(".p-menu", caixa()); m.hidden = !abrir; $("[data-p=menu]", caixa()).setAttribute("aria-expanded", abrir); acordar();
  if (!abrir) return;
  const op = (attr, texto, sim) => `<button ${attr} aria-pressed="${!!sim}">${sim ? icone("certo") : "<i></i>"}${esc(texto)}</button>`;
  m.innerHTML = `<div><h3>Legendas</h3>${op('data-p="legenda" data-i="-1"', "Desligadas", !a.faixa)}${a.faixas.map((l, i) => op(`data-p="legenda" data-i="${i}"`, l.rotulo, a.faixa === l)).join("")}
    ${op('data-p="carregar"', "Abrir um arquivo…")}</div>
    <div><h3>Ajuste da legenda</h3><p class="passo"><span>Tempo</span><button data-p="atraso" data-n="-0.5" aria-label="Adiantar a legenda">−</button><b>${a.atraso.toLocaleString("pt-BR")} s</b><button data-p="atraso" data-n="0.5" aria-label="Atrasar a legenda">+</button></p>
    <p class="passo"><span>Tamanho</span><button data-p="tamanho" data-n="-10" aria-label="Diminuir">−</button><b>${ajustes.tamanhoLegenda}%</b><button data-p="tamanho" data-n="10" aria-label="Aumentar">+</button></p>
    <h3>Velocidade</h3><p class="velocidades">${[0.75, 1, 1.25, 1.5, 2].map((x) => `<button data-p="vel" data-n="${x}" aria-pressed="${a.video.playbackRate === x}">${x.toLocaleString("pt-BR")}×</button>`).join("")}</p></div>`;
}

/* ---------- quando não dá para tocar aqui ---------- */
/** O som não toca aqui: converte sozinho e, quando a cópia fica pronta, o vídeo recomeça com som (ver aoConverter em app.js). */
async function semSom(eu) {
  if (pc) return falhou("som");
  eu.video.pause();
  if (!naFila(eu.v)) await converterSozinho(eu.v);
  if (a === eu) falhou("som");
}
/** Mostra no painel quanto já foi convertido deste vídeo. */
export function andamento() {
  if (!a || !naFila(a.v)) return;
  const p = $(".p-painel", caixa()), n = Math.floor(C.fracao * 100), texto = C.atual?.chave === a.v.chave ? n + "%" : "Na fila";
  if ($("[data-andamento]", p)) { $("[data-andamento]", p).textContent = texto; $("progress", p).value = C.fracao; return; }
  if (a.segue) return;                             // continua vendo sem som
  p.hidden = false;
  p.innerHTML = `<h2>Convertendo o som</h2><p>O navegador não toca o som deste arquivo, então estou criando uma cópia com som ao lado do original. Quando terminar, o vídeo começa sozinho. Só não feche esta aba.</p><p class="converte"><progress max="1" value="${C.fracao}"></progress><b data-andamento>${texto}</b></p>
    <div class="acoes"><button class="botao" data-p="sair">Voltar</button>${temVLC() ? `<button class="botao" data-p="vlc">${icone("fora")}Abrir no VLC</button>` : ""}<button class="botao discreto" data-p="parar">Cancelar</button></div>`;
}
export const tocandoAgora = () => a?.v;
export const somFalhou = () => falhou("som");
function falhou(tipo) {
  if (!a) return;
  // no programa, o que a janela não toca vai sozinho para o VLC, e da próxima vez vai direto
  if (pc && tipo !== "arquivo") { const { v, video } = a; lembrarVLC(v); const t = video.currentTime || 0; fechar(); return tocarNoVLC(v, t > 10 ? t : progresso[v.chave]?.t || 0); }
  if (tipo === "som" && naFila(a.v)) { a.video.pause(); return andamento(); }
  const p = $(".p-painel", caixa()), nome = a.v.arquivo.caminho.split("/").pop();
  const vlc = temVLC() ? " No VLC ele abre normalmente." : " Neste aparelho, abra pelo aplicativo VLC.";
  const [t, x] = {
    formato: ["O navegador não toca este arquivo", "O formato do vídeo não é aceito aqui." + vlc],
    imagem: ["O vídeo está sem imagem", "O navegador não conhece este tipo de imagem (costuma ser H.265)." + vlc],
    som: ["Este arquivo está sem som", "O navegador não conhece este tipo de áudio (costuma ser AC-3 ou DTS)." + vlc + (podeConverter() ? " Ou o site cria uma cópia com som ao lado do original: o Chrome pede sua permissão e, se você escolher “Permitir em todas as visitas”, as próximas são automáticas." : "")],
    arquivo: ["Não encontrei o arquivo", "O HD pode estar desconectado, ou o arquivo mudou de lugar. Conecte o HD ou atualize a biblioteca nos ajustes."]
  }[tipo];
  if (tipo !== "arquivo") a.video.pause();
  p.hidden = false; $(".girando", caixa()).hidden = true;
  p.innerHTML = `<h2>${t}</h2><p>${x}</p><p class="arquivo">${esc(nome)}</p><div class="acoes">
    ${tipo === "som" && podeConverter() ? `<button class="botao forte" data-p="converter">${icone("som")}Converter o som</button>` : ""}
    ${tipo === "arquivo" || !temVLC() ? "" : `<button class="botao ${tipo === "som" && podeConverter() ? "" : "forte"}" data-p="vlc">${icone("fora")}Abrir no VLC</button>`}
    ${tipo === "som" ? `<button class="botao" data-p="seguir">Continuar sem som</button>` : tipo === "arquivo" ? "" : `<button class="botao" data-p="visto">Marcar como visto</button>`}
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

/* ---------- programa de computador: VLC ---------- */
const SO_VLC = /\.(avi|vob|iso|wmv|mpe?g|flv|divx|rmvb|m2ts|ts|3gp)$/i, K = "mendes-mtv:vlc";
const lembrados = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
const lembrarVLC = (v) => { try { localStorage.setItem(K, JSON.stringify({ ...lembrados(), [v.arquivo.caminho]: 1 })); } catch { /* pergunta de novo da próxima vez */ } };
const soNoVLC = (v) => !!pc && (SO_VLC.test(v.arquivo.caminho) || !!lembrados()[v.arquivo.caminho]);
let noVLC = null;                                    // { id, v }: o que está aberto lá
async function tocarNoVLC(v, t) {
  const p = caixa(), id = String(Date.now()); noVLC = { id, v };
  p.hidden = false; document.body.classList.add("tocando");
  const painel = (h, x, botoes = "") => { p.innerHTML = `<div class="p-painel"><h2>${h}</h2><p>${x}</p><p class="arquivo">${esc(v.arquivo.caminho.split("/").pop())}</p><div class="acoes">${botoes}<a class="botao" href="#/titulo/${encodeURIComponent(v.item.id)}">Voltar</a></div></div>`; $(".botao", p).focus(); };
  painel("Abrindo no VLC…", "O site não toca este formato, então ele abre no VLC. O ponto em que você parar fica guardado aqui.");
  const l = ajustes.legenda && bib.legendas(v).find((x) => x.idioma === ajustes.legenda && !/forçada/.test(x.rotulo));
  const r = await pc.vlc(id, v.arquivo.caminho, { tempo: t, legenda: l?.caminho || null });
  if (noVLC?.id !== id) return;
  if (r === "ok") return painel("Tocando no VLC", "O ponto em que você parar fica guardado aqui.");
  noVLC = null;
  if (r === "semvlc") painel("Falta o VLC", "Este formato precisa do VLC, que é grátis. Instale e abra o vídeo de novo.", '<a class="botao forte" href="https://www.videolan.org/vlc/" target="_blank" rel="noopener">Baixar o VLC</a>');
  else painel("Não encontrei o arquivo", "O HD pode estar desconectado, ou o arquivo mudou de lugar.");
}
pc?.aoVLC(({ id, t, d, fim }) => {
  if (noVLC?.id !== id) return;
  const { v } = noVLC, acabou = fim && d > 0 && (t / d > 0.95 || d - t < 6);
  if (d > 0 && (t > 10 || acabou)) bib.anotar(v, acabou ? d : t, d);
  if (!fim) return;
  noVLC = null;
  if (location.hash !== endereco(v)) return bib.eventos.dispatchEvent(new CustomEvent("mudou"));
  const prox = acabou && ajustes.proximo && bib.seguinte(v);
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
  guardar(); clearTimeout(dorme); a.corte.abort();
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  a.video.pause(); a.video.removeAttribute("src"); a.video.load(); if (a.url) URL.revokeObjectURL(a.url);
  a = null;
  const p = caixa(); p.hidden = true; p.innerHTML = ""; p.className = ""; document.body.classList.remove("tocando");
}
export const sairDaTelaCheia = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
