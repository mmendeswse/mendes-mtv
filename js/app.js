import { $, $$, esc, icone, aviso, baixar, plural, VERSAO } from "./util.js";
import { ajustes, salvarAjustes, exportar, importar } from "./banco.js";
import * as bib from "./biblioteca.js";
import * as telas from "./telas.js";
import * as player from "./player.js";
import * as previa from "./previa.js";
import * as pasta from "./pasta.js";
import * as tmdb from "./tmdb.js";
import * as perfis from "./perfis.js";
import * as mudar from "./mudar.js";
import * as tablet from "./tablet.js";
import * as legendas from "./baixar.js";
import { I, guardarTudo, aoMudar } from "./imagens.js";
import { T, traduzir, aoTraduzir } from "./traduzir.js";
import { Q, tirarQuadros, carregarQuadros, aoTirar } from "./quadros.js";
const { B } = bib, tela = $("#tela");
const filtros = {};

$("#barra .redondo").innerHTML = icone("ajustes");

/* ---------- endereços ---------- */
const rota = () => location.hash.replace(/^#\/?/, "").split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
let telaAtual = "", temporada = null, eps = { busca: "", novos: false }, rolagens = {}, posDestaque = 0;

function desenhar({ manter = false } = {}) {
  const [r, p, q] = rota(), chave = location.hash;
  if (r === "assistir") return assistir(p, q);
  player.fechar(); player.sairDaTelaCheia(); if (!manter) previa.fechar();
  const mesma = manter || telaAtual === chave, y = scrollY, filas = mesma ? Object.fromEntries($$("[data-fila]", tela).map((f) => [f.dataset.fila, $(".trilho", f).scrollLeft])) : {};
  if (!mesma) { telas.editar(); rolagens[telaAtual] = rolagemAntes; temporada = null; eps.busca = ""; }
  telaAtual = chave;
  $$("#menu a").forEach((a) => { if (a.getAttribute("href") === (r ? "#/" + r : "#/")) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  if (r !== "busca" && document.activeElement !== $("#busca")) $("#busca").value = "";
  let html, nome = "";
  const f = { ...filtros[r], rota: r };
  if (!B.itens.length) html = B.varrendo ? `<div class="bemvindo"><div><h1>Lendo a pasta…</h1><p id="andamento">Procurando vídeos em “${esc(B.nome)}”.</p></div></div>` : telas.boasVindas();
  else if (r === "filmes") html = telas.grade(nome = "Filmes", bib.daSecao("filme"), f);
  else if (r === "series") html = telas.grade(nome = "Séries", bib.daSecao("serie"), f);
  else if (r === "anime") html = telas.grade(nome = "Anime", bib.daSecao("anime"), { ...f, vazio: "Nenhum anime ou desenho por aqui. Para trazer um título, abra a página dele e use “Corrigir título”." });
  else if (r === "lista") html = telas.grade(nome = "Minha Lista", bib.minhaLista(), { ordem: "nome", vazio: "Sua lista está vazia. Abra um título e aperte “Minha Lista” para guardar aqui." });
  else if (r === "busca") html = busca(p || ""), nome = "Busca";
  else if (r === "titulo") { const it = achar(p); if (it) { html = telas.titulo(it, temporada, eps); nome = it.titulo; } else html = `<div class="pagina"><p class="vazio">Este título não está mais na pasta.</p><a class="botao" href="#/">Ir para o início</a></div>`; }
  else html = telas.inicio();
  document.title = nome ? nome + " · Mendes MTV" : "Mendes MTV";
  tela.innerHTML = html; ambiente();
  for (const [k, x] of Object.entries(filas)) { const t = $(`[data-fila="${CSS.escape(k)}"] .trilho`, tela); if (t) t.scrollLeft = x; }
  if (!mesma) { const a = $(".episodios [data-atual]", tela); if (a) a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.firstElementChild.offsetLeft; }     // a fileira já abre no episódio de agora
  scrollTo(0, mesma ? y : voltando ? rolagens[chave] || 0 : 0); voltando = false;
}
/** A página inteira pega a cor da imagem do título em destaque. */
function ambiente() {
  const i = $(".destaque .fundo img, .ficha .fundo img", tela), src = i ? i.src : "", a = $("#ambiente");
  if (a.dataset.src === src) return;
  a.dataset.src = src; a.innerHTML = src ? `<img src="${esc(src)}" alt="">` : "";
}
let voltando = false, rolagemAntes = 0;
addEventListener("popstate", () => { voltando = !clicou; clicou = false; });
let clicou = false;
addEventListener("click", (e) => { clicou = !!e.target.closest("a[href^='#']"); }, true);
addEventListener("scroll", () => { if (!document.body.classList.contains("tocando")) rolagemAntes = scrollY; $("#barra").classList.toggle("solida", scrollY > 30); }, { passive: true });
addEventListener("hashchange", () => desenhar());

// o id muda quando a ficha chega ("filme:heat:1995" → "filme-949"): procura também pelas chaves antigas
const achar = (id) => B.porId.get(id) || B.itens.find((i) => i.chaves.has(id));
const video = (chave) => { for (const i of B.itens) { const v = i.videos.find((x) => x.chave === chave); if (v) return v; } };

async function assistir(id, chave) {
  previa.fechar();
  const v = video(chave);
  if (!v) { location.replace("#/"); return; }
  telaAtual = "";
  if (!tela.innerHTML) tela.innerHTML = " ";
  if (!(await liberar())) { location.replace("#/titulo/" + encodeURIComponent(v.item.id)); return; }
  if (rota()[2] === chave) player.tocar(v);
}
/** Confere a permissão da pasta. O Chrome só mostra a pergunta logo depois de um clique. */
async function liberar() {
  if (!B.pasta) { aviso("Aponte a pasta de novo para assistir."); faixa(); return false; }
  try {
    if ((await bib.acesso(false)) === "granted" || (await bib.acesso(true)) === "granted") { faixa(); return true; }
    aviso("O Chrome precisa da sua permissão para ler a pasta.");
  } catch { aviso("Clique em “Liberar a pasta” para o Chrome pedir a permissão."); }
  faixa(); return false;
}

/* ---------- legendas em português ---------- */
legendas.aoAndar(() => $$("[data-acao=legendas]").forEach((b) => { $("span", b).textContent = telas.textoLegendas(b.dataset.lote); }));
async function baixarLegendas(it, d) {
  if (legendas.Lote.id) { const era = legendas.Lote.id; legendas.parar(); if (era === d.lote) return; return aviso("Parei a busca que estava em andamento. Clique de novo para começar esta.", 6000); }
  if (!(await legendas.estado()).tem) return abrirAjustes("legendas");
  if (!(await legendas.liberar(true))) return aviso(legendas.explicar({ tipo: "gravar" }), 7000);
  const texto = await legendas.lote(d.lote, d.t === undefined ? it.videos : it.videos.filter((v) => v.temporada === +d.t));
  if (rota()[0] === "titulo") { if (d.t !== undefined && temporada === null) temporada = +d.t; desenhar({ manter: true }); }
  aviso(texto, 9000);
}

/* ---------- prévia ---------- */
previa.iniciar((d) => { const it = achar(d.id); return it && { it, v: (d.chave && it.videos.find((x) => x.chave === d.chave)) || bib.retomar(it) }; });
previa.quandoFechar(() => { if (["", "lista"].includes(rota()[0])) desenhar({ manter: true }); });

/* ---------- busca ---------- */
function busca(texto) {
  const alvo = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const l = B.itens.filter((i) => alvo.every((p) => i.busca.includes(p)));
  return telas.grade(texto ? `Resultados para “${texto}”` : "Busca", l, { ordem: "nome", vazio: "Nada com esse nome na sua pasta. Tente parte do título, em português ou inglês, ou o nome de um ator." });
}
$("#busca").addEventListener("input", (e) => {
  const t = e.target.value.trim(), h = t ? "#/busca/" + encodeURIComponent(t) : "#/";
  if (rota()[0] === "busca") { history.replaceState(null, "", h); desenhar(); scrollTo(0, 0); } else if (t) location.hash = h;
});
addEventListener("keydown", (e) => { if (e.key === "/" && !e.target.closest("input, select, dialog") && !document.body.classList.contains("tocando")) { e.preventDefault(); $("#busca").focus(); } });

/* ---------- cliques ---------- */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-acao]"); if (!b) return;
  const d = b.dataset, it = d.id && achar(d.id), v = d.chave && video(d.chave);
  switch (d.acao) {
    case "ajustes": return abrirAjustes();
    case "chave": return abrirAjustes("chave");
    case "pasta": return trocar();
    case "perfis": return perfis.escolher();
    case "arquivos": return trocar(true);
    case "instalar": convite.prompt(); await convite.userChoice; convite = null; return abrirAjustes();
    case "liberar": if (await liberar()) atualizar(); return;
    case "atualizar": if (await liberar()) atualizar(true); return;
    case "rolar": { const t = $(".trilho", b.parentNode); return t.scrollBy({ left: d.n * t.clientWidth * 0.85, behavior: "smooth" }); }
    case "editar": telas.editar(d.filaDe); desenhar({ manter: true }); return $(`[data-fila="${d.filaDe}"] .editar`)?.focus();
    case "tirar": if (d.filaDe === "lista") bib.alternarLista(it); else { bib.tirarDoContinuar(it); aviso("Tirado da fileira. O ponto em que você parou continua guardado."); } return desenhar({ manter: true });
    case "destaque": return mudarDestaque(+d.n);
    case "lista": bib.alternarLista(it); { const r = b.classList.contains("bola"); b.outerHTML = telas.botaoLista(it, r); if (r) previa.marcar(); return; }
    case "visto": { const vs = d.t === undefined ? it.videos : it.videos.filter((x) => x.temporada === +d.t); bib.marcar(vs, b.getAttribute("aria-pressed") !== "true"); if (d.t !== undefined) temporada = +d.t; desenhar({ manter: true }); return $(`[data-acao=visto]`)?.focus({ preventScroll: true }); }
    case "visto-ep": if (!eps.busca) temporada = v.temporada; else temporada = +$("#busca-ep").dataset.t; bib.marcar([v], !bib.visto(v)); desenhar({ manter: true }); return $(`.olho[data-chave="${CSS.escape(d.chave)}"]`)?.focus({ preventScroll: true });
    case "legendas": return baixarLegendas(it, d);
    case "ordem-ep": temporada = +$("#busca-ep").dataset.t; eps.novos = !eps.novos; desenhar({ manter: true }); return $("[data-acao=ordem-ep]").focus({ preventScroll: true });
    case "vlc": return player.abrirNoVLC(v);
    case "copiar": return player.copiarCaminho(v);
    case "corrigir": return corrigir(it);
  }
});
document.addEventListener("change", (e) => {
  const s = e.target;
  if (s.dataset.filtro) { const r = rota()[0]; (filtros[r] ||= {})[s.dataset.filtro] = s.value; desenhar({ manter: true }); $(`[data-filtro=${s.dataset.filtro}]`)?.focus(); }
  else if ("temporada" in s.dataset) { temporada = +s.value; eps.busca = ""; desenhar({ manter: true }); $("[data-temporada]")?.focus(); }
});
tela.addEventListener("input", (e) => {
  const s = e.target; if (s.id !== "busca-ep") return;
  eps.busca = s.value; const l = $(".episodios .trilho"); l.innerHTML = telas.listaDeEpisodios(achar(s.dataset.id), +s.dataset.t, eps); l.scrollLeft = 0;
});
// imagem que não carrega (sem internet) dá lugar ao nome
document.addEventListener("error", (e) => {
  const i = e.target; if (i.tagName !== "IMG") return;
  if (i.closest(".nomao")) i.replaceWith(i.alt); else i.remove();
}, true);

function mudarDestaque(n) { const s = $(".destaque"); if (!s) return; posDestaque = n; s.outerHTML = telas.destaque(n); ambiente(); }
setInterval(() => {
  const s = $(".destaque");
  if (!s || document.hidden || scrollY > 300 || s.matches(":hover, :focus-within") || $("dialog[open]") || document.body.classList.contains("tocando") || matchMedia("(prefers-reduced-motion: reduce)").matches || s.dataset.total < 2) return;
  mudarDestaque((posDestaque + 1) % s.dataset.total);
}, 9000);

/* ---------- pasta ---------- */
async function trocar(soltos = false) {
  try {
    const antes = B.nome, novo = !B.fichas.size; await bib.trocarPasta(soltos);
    if (antes && antes !== B.nome) { ajustes.caminho = ""; salvarAjustes(); }
    $("#ajustes").close?.(); aviso(`${plural(B.arquivos.length, "vídeo encontrado", "vídeos encontrados")} em “${B.nome}”.`);
    // programa novo no computador, HD que já tem o programa: traz os dados de lá
    if (novo && (await mudar.temNoHD())) { abrirAjustes(); if (await mudar.trazerDados()) return; }
    if (await tablet.conferirPacote()) return;
    if (!ajustes.chave && !pasta.pc?.tablet) abrirAjustes("chave");
  } catch (e) {
    if (e.name === "AbortError") return;
    if (e.message === "lugar") return aviso("Escolha uma pasta do cartão ou do próprio tablet.");
    aviso(e.message === "semvideos" ? "Não achei vídeos nessa pasta. Escolha a pasta que contém os filmes e as séries." : "Não consegui ler essa pasta. Tente de novo ou escolha outra.");
  }
  faixa(); desenhar({ manter: true });
}
async function atualizar(contar = false) {
  try {
    const r = await bib.atualizar(); semHD = false; if (await tablet.conferirPacote()) return;
    if (contar && r) { aviso(r.novos ? plural(r.novos, "vídeo novo", "vídeos novos") + "." : "Tudo em dia: nenhum vídeo novo."); bib.completar({ tudo: true }); }
  } catch { semHD = true; }
  faixa();
}
let semHD = false;
async function faixa() {
  const f = $("#faixa"); let h = "";
  if (!B.pasta && B.itens.length && !B.varrendo) h = `<span>Para assistir, aponte de novo onde estão as mídias.</span>${pasta.suportado() || pasta.aceitaPasta() ? `<button class="mini" data-acao="pasta">Escolher a pasta</button>` : ""}${pasta.suportado() ? "" : `<button class="mini" data-acao="arquivos">Escolher arquivos</button>`}`;
  if (B.pasta && !B.varrendo) {
    const p = await bib.acesso(false).catch(() => "prompt");
    if (p !== "granted") h = `<span>O Chrome precisa da sua permissão para ler “${esc(B.nome)}”. Escolha “Permitir em todas as visitas” para não perguntar mais.</span><button class="mini" data-acao="liberar">Liberar a pasta</button>`;
    else if (semHD) h = `<span>Não encontrei “${esc(B.nome)}”. ${pasta.pc?.tablet ? "O cartão está no tablet?" : "O HD está conectado?"}</span><button class="mini" data-acao="liberar">Tentar de novo</button><button class="mini" data-acao="pasta">Trocar a pasta</button>`;
  }
  if (!h && B.itens.length && B.parou === "chave") h = `<span>O TMDB recusou a sua chave.</span><button class="mini" data-acao="chave">Conferir a chave</button>`;
  if (!h && B.itens.length && !ajustes.chave && pasta.pc?.tablet) h = B.itens.some((x) => x.ficha) ? "" : "<span>Este cartão não tem as capas. No programa do Windows, use “Levar para o tablet”, em Ajustes.</span>";
  else if (!h && B.itens.length && !ajustes.chave) h = `<span>Faltam as capas e as sinopses: elas vêm com a sua chave do TMDB.</span><button class="mini" data-acao="chave">Colocar a chave</button>`;
  f.innerHTML = h; f.hidden = !h;
}

let ultimo = 0;
bib.eventos.addEventListener("mudou", () => { if (rota()[0] !== "assistir") desenhar({ manter: true }); if ($("#ajustes").open) estadoAjustes(); });
bib.eventos.addEventListener("varrendo", (e) => { const a = $("#andamento"); if (a) a.textContent = `${plural(e.detail, "vídeo encontrado", "vídeos encontrados")} até agora.`; });
function redesenharSePuder(ja) {
  // as capas vão aparecendo, sem atrapalhar quem já está mexendo
  if (rota()[0] === "assistir" || previa.aberta() || (!ja && (Date.now() - ultimo < 2500 || tela.contains(document.activeElement) || $(".trilho:hover")))) return false;
  ultimo = Date.now(); desenhar({ manter: true }); return true;
}
bib.eventos.addEventListener("ficha", () => { if (Date.now() - ultimo >= 2500) { bib.montar(); redesenharSePuder(); } });
bib.eventos.addEventListener("parou", (e) => { if (e.detail === "rede") aviso("Sem conexão com o TMDB. As fichas que faltam serão buscadas na próxima visita."); faixa(); });
function trabalho() {
  const p = B.buscando, i = $("#trabalho"); i.hidden = !mudar.M.agora && !p && !B.varrendo && !(I.baixando && I.tem < I.total) && !(Q.tirando && Q.total) && !T.agora;
  i.textContent = mudar.M.agora ? mudar.M.texto : p ? `Buscando fichas: ${p.feito} de ${p.total}` : B.varrendo ? "Lendo a pasta…" : I.baixando && I.tem < I.total ? `Guardando imagens: ${I.tem} de ${I.total}` : Q.tirando && Q.total ? `Tirando fotos dos vídeos: ${Q.feito} de ${Q.total}` : `Traduzindo: ${T.feito} de ${T.total}`;
}
/* Depois das fichas, guarda todas as imagens: da próxima vez o site abre igual, mesmo sem internet. */
bib.eventos.addEventListener("completo", (e) => { guardarTudo(B.itens).then(() => tirarQuadros()); tirarQuadros(e.detail); traduzir(aberto); if (pasta.pc) perfis.guardarAvatares(); });
let relogio = 0;
const andou = () => { relogio ||= setTimeout(() => { relogio = 0; trabalho(); if ($("#ajustes").open) estadoAjustes(); }, 200); };
const aberto = () => (rota()[0] === "titulo" ? achar(rota()[1])?.id : "") || "";
function mudarLingua(qual, l) { ajustes[qual] = l; salvarAjustes(); bib.montar(); if (rota()[0] !== "assistir") desenhar({ manter: true }); traduzir(aberto); }
aoMudar(andou); aoTraduzir(andou); mudar.aoMudar(andou);
let novas = false;
aoTirar((nova) => {
  andou(); novas ||= nova;
  if (novas && redesenharSePuder(!Q.tirando)) novas = false;
});
addEventListener("online", () => { if (B.itens.length) bib.completar(); });
bib.eventos.addEventListener("estado", () => {
  trabalho();
  if ($("#ajustes").open) estadoAjustes();
  if (B.varrendo && !B.itens.length && rota()[0] !== "assistir") desenhar({ manter: true });
});

/* ---------- instalar como aplicativo ---------- */
let convite = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); convite = e; });
function instalacao() {
  if (pasta.pc) return "";
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) return "";
  const apple = /iPad|iPhone/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (/Android/.test(navigator.userAgent)) return tablet.convite;
  return `<section><h3>Instalar como aplicativo</h3>${convite ? `<button class="botao" data-acao="instalar">Instalar o Mendes MTV</button>` : `<p>${apple ? "No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”." : "No Chrome ou no Edge, use o ícone de instalar no fim da barra de endereço, ou o menu do navegador."}</p>`}<p class="ajuda">Ele ganha ícone próprio e abre sem internet.${apple ? " O aplicativo guarda os dados separado do Safari: cole a chave e escolha a pasta dentro dele." : ""}</p></section>${pasta.temVLC() ? `<section><h3>Programa para Windows</h3><p>É este mesmo site instalado no computador. Ele toca o que o navegador não toca, como AVI, DVD, ISO, som AC-3 e DTS, e deixa escolher o áudio.</p><div class="acoes"><a class="botao" href="https://github.com/mmendeswse/mendes-mtv/releases/latest/download/MENDES-MTV-Instalador.exe">Baixar o instalador</a></div><p class="ajuda">Para levar perfis, lista e onde parou, baixe o backup aqui e restaure lá. No programa, cole a chave do TMDB uma vez.</p></section>${tablet.convite}` : ""}`;
}

/* ---------- ajustes ---------- */
function abrirAjustes(foco) {
  const d = $("#ajustes"), op = (n, l) => `<span class="escolha" role="group">${l.map(([v, t]) => `<label><input type="radio" name="${n}" value="${v}" ${ajustes[n] === v ? "checked" : ""}><span>${t}</span></label>`).join("")}</span>`;
  const separado = ajustes.titulos !== ajustes.sinopses;
  d.innerHTML = `<header><h2>Ajustes</h2><button class="redondo" data-fechar aria-label="Fechar">${icone("fechar")}</button></header><div class="corpo">
    <section id="a-lingua"><h3>Idioma deste perfil</h3><p class="par"><span>Nomes e sinopses</span><span class="escolha" role="group" aria-label="Nomes e sinopses">${[["pt", "Português"], ["en", "Inglês"]].map(([v, t]) => `<label><input type="radio" name="lingua" value="${v}" ${!separado && ajustes.sinopses === v ? "checked" : ""}><span>${t}</span></label>`).join("")}</span></p>
      <details class="ajuda" ${separado ? "open" : ""}><summary>Escolher separado</summary><p class="par"><span>Nomes dos filmes e das séries</span>${op("titulos", [["pt", "Português"], ["en", "Inglês"], ["original", "Original"]])}</p><p class="par"><span>Episódios e sinopses</span>${op("sinopses", [["pt", "Português"], ["en", "Inglês"]])}</p></details>
      <p class="ajuda">O que só existe em inglês é traduzido aqui mesmo, sem enviar nada para fora.</p></section>
    <section><h3>Pasta dos vídeos</h3><p id="a-pasta"></p><div class="acoes"><button class="botao" data-acao="pasta">${icone("pasta")}${B.pasta ? "Trocar a pasta" : "Escolher a pasta"}</button>${pasta.suportado() ? "" : `<button class="botao" data-acao="arquivos">Escolher arquivos</button>`}${B.pasta && !B.pasta.mapa ? `<button class="botao" data-acao="atualizar">Procurar novidades</button>` : ""}</div>
      <p class="ajuda">${pasta.pc?.tablet ? "Trocou de cartão? Escolha a pasta de novo." : "Mudou de HD ou de computador? Escolha a pasta no lugar novo."} Capas, progresso e lista continuam valendo se os nomes forem os mesmos.</p></section>
    ${mudar.secao()}${tablet.secao()}
    <section><h3><label for="a-chave">Chave do TMDB</label></h3><form id="f-chave"><input id="a-chave" type="password" value="${esc(ajustes.chave)}" autocomplete="off" spellcheck="false" placeholder="Cole aqui a chave da API"><button class="botao forte">Salvar</button></form><p id="a-resposta" role="status"></p>
      <details class="ajuda" ${ajustes.chave || pasta.pc?.tablet ? "" : "open"}><summary>Onde pego a chave?</summary><ol>
        <li>Entre no <a href="https://www.themoviedb.org/login" target="_blank" rel="noopener">TMDB</a> ou <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">crie uma conta grátis</a> e confirme o e-mail.</li>
        <li>Abra a <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">página da API</a>. Se ainda não tiver chave, peça uma para uso pessoal e preencha o formulário.</li>
        <li>Copie a “Chave da API” (API Key), um código de 32 letras e números.</li>
        <li>Cole no campo acima e aperte Salvar. As capas começam a aparecer sozinhas.</li></ol></details>
      <p class="ajuda">${pasta.pc?.tablet ? "Só é preciso para buscar, com internet, capas de títulos que não vieram no cartão. A chave fica só neste tablet." : pasta.pc ? "A chave fica só neste programa." : "A chave fica só neste navegador. Em outro computador, cole de novo."}</p></section>
    <section><h3>Reprodução</h3><label class="par"><span>Tocar o próximo episódio sozinho</span><input type="checkbox" id="a-proximo" ${ajustes.proximo ? "checked" : ""}></label>
      ${pasta.pc ? `<p class="ajuda">Todos os formatos tocam dentro do programa. Quando o vídeo tem mais de um áudio, escolha qual ouvir no botão “Áudio”, no canto do vídeo. A escolha vale para a série toda.</p>` : pasta.temVLC() ? `<label class="campo" for="a-caminho">Caminho completo da pasta, para abrir no VLC</label><input id="a-caminho" value="${esc(ajustes.caminho)}" placeholder="D:\\Filmes" autocomplete="off" spellcheck="false">
      <p class="ajuda">O Chrome não toca alguns formatos (AVI, som AC-3 e DTS). Para esses, o site baixa uma lista que o <a href="https://www.videolan.org/vlc/" target="_blank" rel="noopener">VLC</a> abre.</p>` : ""}</section>
    ${legendas.temBusca() ? `<section id="a-legendas"><h3>Legendas em português</h3><p id="l-estado" role="status"></p>
      <form id="f-legendas"><label class="campo" for="l-chave">Chave do OpenSubtitles</label><input id="l-chave" type="password" autocomplete="off" spellcheck="false"><label class="campo" for="l-usuario">Usuário</label><input id="l-usuario" autocomplete="off" spellcheck="false"><label class="campo" for="l-senha">Senha</label><input id="l-senha" type="password" autocomplete="off"><div class="acoes"><button class="botao forte">Salvar e testar</button><button type="button" class="botao" id="l-tirar" hidden>Tirar a conta</button></div></form><p id="l-resposta" role="status"></p>
      <details class="ajuda" id="l-como"><summary>Onde pego a chave?</summary><ol>
        <li><a href="https://www.opensubtitles.com" target="_blank" rel="noopener">Crie uma conta grátis no OpenSubtitles.com</a> (Sign Up, no alto à direita) e confirme o e-mail.</li>
        <li>Abra a <a href="https://www.opensubtitles.com/en/consumers" target="_blank" rel="noopener">página das chaves</a> (API consumers) e crie uma, com o nome que quiser.</li>
        <li>Copie a chave (API Key) e cole no campo acima.</li>
        <li>Preencha o usuário e a senha dessa conta e aperte Salvar e testar.</li></ol></details>
      <label class="par"><span>Buscar sozinho ao abrir um vídeo em outro idioma</span><input type="checkbox" id="l-sozinho" ${ajustes.buscarLegenda ? "checked" : ""}></label>
      <p class="ajuda">A legenda é conferida com as falas do vídeo, os tempos são acertados e ela fica gravada ao lado do vídeo. A conta grátis tem um limite de legendas por dia. ${pasta.pc ? "Chave e senha ficam cifradas neste computador e não vão no backup nem na cópia do HD: lá, coloque de novo." : `${pasta.suportado() ? "Na primeira vez, o Chrome pergunta se o site pode editar a pasta: é para gravar a legenda, e nada seu é alterado." : "Este navegador não deixa gravar na pasta: a legenda aparece no player, e dá para baixar o arquivo."} Chave e senha ficam cifradas neste navegador e não vão no backup.`}</p></section>` : ""}
    <section><h3>Usar sem internet</h3><p id="a-copia"></p><p class="ajuda">O TMDB só é procurado quando um título ainda não tem informação. Se ele não tiver a imagem, o site tira uma foto do próprio vídeo. Depois disso, capas, fotos, sinopses, a lista e o ponto em que cada perfil parou ficam neste aparelho${pasta.pc ? ", junto com os personagens dos avatares" : ""}.</p></section>
    ${instalacao()}
    <section><h3>Levar para outro computador</h3><div class="acoes"><button class="botao" id="a-exportar">Baixar backup</button><button class="botao" id="a-importar">Restaurar backup</button></div><p class="ajuda">Guarda todos os perfis, com progresso, lista e idiomas, e as correções. A chave do TMDB não vai no arquivo.</p></section>
    <section class="sobre"><h3>Privacidade</h3><p>Os vídeos nunca saem do aparelho. ${legendas.temBusca() ? `${pasta.pc ? "" : "O site lê a pasta com permissão de leitura e só pede para gravar quando você busca legendas. "}Nenhum arquivo seu é alterado: na pasta dos vídeos, ${pasta.pc ? "o programa" : "ele"} só acrescenta as legendas que baixar. Para achar uma legenda, vão para o OpenSubtitles o código do título (ou o nome), o número do episódio e uma impressão digital do arquivo, que não permite ver o vídeo.` : "O site só tem permissão de leitura."} Para achar capas e sinopses, o nome e o ano de cada título vão para a busca do TMDB. Quando falta a descrição de um episódio, o código público da série vai para o <a href="https://www.tvmaze.com" target="_blank" rel="noopener">TVmaze</a>. Se você procurar um personagem para o avatar, o que digitar vai para o AniList.</p><p>Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Parte das descrições de episódios vem do TVmaze (CC BY-SA). MENDES MTV ${VERSAO}.</p></section></div>`;
  estadoAjustes(); if (!d.open) d.showModal();
  mostrarLegendas(); if (foco === "legendas") $("#a-legendas")?.scrollIntoView({ block: "start" });
  if (foco === "chave") { $("#a-chave").focus(); $("#a-chave").closest("section").scrollIntoView({ block: "center" }); }
}
function estadoAjustes() {
  const s = B.itens.filter((i) => i.tipo === "serie").length, sem = B.itens.filter((i) => !i.ficha).length;
  const falta = I.total - I.tem, ainda = plural(falta, "imagem", "imagens");
  $("#a-copia").textContent = !B.itens.length ? "Escolha a pasta para começar." : B.buscando ? "As imagens são guardadas depois das fichas." : I.baixando ? `Guardando imagens: ${I.tem} de ${I.total}. Deixe o site aberto até terminar.`
    : !I.total || !B.itens.some((x) => x.ficha) ? "As capas e as sinopses ainda não foram buscadas. Cole a chave do TMDB e deixe o site buscar uma vez, com internet." : !falta ? `Tudo guardado: ${plural(I.total, "imagem", "imagens")}. ${Q.tirando && Q.total ? `Tirando fotos dos vídeos sem imagem: ${Q.feito} de ${Q.total}.` : "Pode usar sem internet."}`
    : I.parou === "espaco" ? `Faltou espaço no aparelho para ${ainda}. Libere espaço e abra de novo.` : !ajustes.chave && pasta.pc?.tablet ? `${plural(I.tem, "imagem guardada", "imagens guardadas")}. Pode usar sem internet.` : `Falta guardar ${ainda}. Continua sozinho quando houver internet.`;
  mudar.mostrar();
  $("#a-pasta").textContent = B.varrendo ? "Lendo a pasta…" : !B.itens.length ? "Nenhuma pasta escolhida." : `“${B.nome}”: ${plural(B.itens.length - s, "filme", "filmes")} e ${plural(s, "série", "séries")}, ${plural(B.arquivos.length, "vídeo", "vídeos")}.${B.buscando ? ` Buscando fichas: ${B.buscando.feito} de ${B.buscando.total}.` : ajustes.chave && sem ? ` ${plural(sem, "título", "títulos")} sem ficha.` : ""}`;
}
async function mostrarLegendas() {
  if (!legendas.temBusca()) return; const s = await legendas.estado(); if (!$("#l-estado")) return;
  $("#l-estado").textContent = s.tem ? `Pronto para buscar${s.usuario ? `, com a conta ${s.usuario}` : ", sem conta. Com usuário e senha, o limite por dia é maior"}.` : "Para buscar legendas, é preciso uma conta grátis no OpenSubtitles.";
  $("#l-chave").placeholder = s.tem ? "Chave guardada" : "Cole aqui a chave"; $("#l-senha").placeholder = s.usuario ? "Senha guardada" : ""; $("#l-usuario").value = s.usuario; $("#l-tirar").hidden = !s.tem; $("#l-como").open = !s.tem;
}
async function salvarLegendas() {
  const r = $("#l-resposta"); r.className = ""; r.textContent = "Conferindo…";
  try {
    const x = await legendas.salvarConta({ chave: $("#l-chave").value.trim(), usuario: $("#l-usuario").value.trim(), senha: $("#l-senha").value });
    $("#l-chave").value = $("#l-senha").value = ""; r.className = "bom"; r.textContent = `Tudo certo.${x.limite ? ` Esta conta baixa até ${x.limite} legendas por dia.` : ""}${x.guardou ? "" : pasta.pc ? " Este computador não deixou guardar a senha: ela vale até fechar o programa." : " Este navegador não deixou guardar a senha: ela vale até fechar o site."}`; mostrarLegendas();
  } catch (x) { r.className = "ruim"; r.textContent = legendas.explicar(x); }
}
$("#ajustes").addEventListener("submit", async (e) => {
  e.preventDefault(); if (e.target.id === "f-legendas") return salvarLegendas();
  const c = $("#a-chave").value.trim(), r = $("#a-resposta"); r.className = "";
  if (!c) { ajustes.chave = ""; salvarAjustes(); r.textContent = "Chave removida."; faixa(); return; }
  r.textContent = "Conferindo…";
  try {
    await tmdb.testarChave(c); ajustes.chave = c; salvarAjustes(); B.parou = ""; r.className = "bom"; r.textContent = B.itens.length ? "Chave aceita. As capas já estão chegando." : "Chave aceita."; faixa(); bib.completar();
  } catch (x) { r.className = "ruim"; r.textContent = x.tipo === "chave" ? "O TMDB recusou essa chave. Copie de novo, sem espaços." : "Não consegui falar com o TMDB. Confira a internet e tente de novo."; }
});
$("#ajustes").addEventListener("change", (e) => {
  const i = e.target;
  if (i.type === "radio") {
    if (i.name === "lingua") ajustes.titulos = i.value;
    mudarLingua(i.name === "lingua" ? "sinopses" : i.name, i.value);
    $$("#a-lingua input").forEach((x) => { x.checked = x.name === "lingua" ? ajustes.titulos === ajustes.sinopses && x.value === ajustes.sinopses : x.value === ajustes[x.name]; });
  }
  else if (i.id === "a-proximo") { ajustes.proximo = i.checked; salvarAjustes(); }
  else if (i.id === "l-sozinho") { ajustes.buscarLegenda = i.checked; salvarAjustes(); }
  else if (i.id === "a-caminho") { ajustes.caminho = i.value.trim().replace(/^["']|["']$/g, ""); salvarAjustes(); }
});
$("#ajustes").addEventListener("click", (e) => {
  if (e.target.id === "l-tirar") legendas.tirarConta().then(() => { $("#l-resposta").textContent = "Conta tirada deste computador."; mostrarLegendas(); });
  if (e.target.id === "a-exportar") baixar(`mendes-mtv-backup-${new Date().toLocaleDateString("sv")}.json`, exportar(), "application/json");
  if (e.target.id === "a-importar") {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json";
    i.onchange = async () => { try { importar(await i.files[0].text()); perfis.botao(); bib.montar(); bib.completar(); desenhar({ manter: true }); abrirAjustes(); aviso("Backup restaurado."); } catch (x) { console.warn(x); aviso("Esse arquivo não é um backup do MENDES MTV."); } };
    i.click();
  }
});
$$("dialog:not(#quem)").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); }));

/* ---------- corrigir título ---------- */
function corrigir(it) {
  const f = it.ficha, d = $("#corrigir"), v = { titulo: it.titulo, poster: it.poster, logo: it.visual.logo || "", anime: it.anime };
  const nomes = f ? [["Português", f.pt.titulo, f.pt.poster], ["Inglês", f.en.titulo, f.en.poster], ["Original", f.original, ""]].filter((x, i, l) => x[1] && l.findIndex((y) => y[1] === x[1]) === i) : [];
  d.innerHTML = `<header><h2>Corrigir título</h2><button class="redondo" data-fechar aria-label="Fechar">${icone("fechar")}</button></header><div class="corpo">
    <form id="c-visual"><h3><label for="c-nome">Nome, capa e logo</label></h3><input id="c-nome" maxlength="120" autocomplete="off" value="${esc(it.titulo)}" placeholder="${esc(it.automatico.titulo)}">
      ${nomes.length ? `<div class="c-nomes">${nomes.map(([l, t, p]) => `<button type="button" class="botao" data-nome="${esc(t)}" data-poster="${esc(p)}"><small>${l}</small>${esc(t)}</button>`).join("")}</div>` : ""}
      ${f ? '<div class="c-capas" role="group" aria-label="Capas"></div><p class="ajuda" id="c-aviso" role="status"></p>' : ""}
      <h3>Logo</h3><p class="ajuda">Aparece no lugar do nome, na página do título.</p><div class="c-logos" role="group" aria-label="Logos"></div>
      <h3>Mostrar em</h3><div class="c-nomes c-secao" role="group" aria-label="Mostrar em"><button type="button" class="botao" data-secao="">${it.tipo === "serie" ? "Séries" : "Filmes"}</button><button type="button" class="botao" data-secao="1">Anime</button></div>
      <div class="acoes"><button class="botao forte">Salvar</button>${it.visual.titulo || it.visual.poster || it.visual.logo || "anime" in it.visual ? '<button type="button" class="botao" data-auto>Voltar ao automático</button>' : ""}</div></form>
    <section><h3>Não é este título?</h3>${ajustes.chave ? `<form id="c-busca"><input type="search" value="${esc(it.info.titulo)}" aria-label="Nome no TMDB"><button class="botao">Procurar</button></form><div class="achados" role="status"></div>` : '<p>Para procurar outro, coloque sua chave do TMDB nos ajustes.</p>'}</section></div>`;
  const nome = $("#c-nome", d), marcar = () => {
    $$("[data-capa]", d).forEach((b) => b.setAttribute("aria-pressed", b.dataset.capa === v.poster)); $$("[data-nome]", d).forEach((b) => b.setAttribute("aria-pressed", b.dataset.nome === v.titulo)); $$("[data-secao]", d).forEach((b) => b.setAttribute("aria-pressed", !!b.dataset.secao === v.anime));
  };
  let todas = [], meu = v.logo.startsWith("data:") ? v.logo : "";
  const logos = () => {
    const l = [...new Set([it.automatico.logo, meu, v.logo !== "nenhum" && v.logo, ...(f?.logos || []).map((x) => x.c)].filter(Boolean))].slice(0, 24), atual = v.logo || it.automatico.logo || "nenhum";
    $(".c-logos", d).innerHTML = l.map((c, i) => `<button type="button" data-logo="${esc(c)}" aria-label="Logo ${i + 1}" aria-pressed="${c === atual}"><img src="${esc(tmdb.imagem(c, "w500"))}" alt="" loading="lazy"></button>`).join("") + `<button type="button" data-logo="nenhum" aria-pressed="${atual === "nenhum"}">Nome escrito</button><button type="button" data-meu>${icone("pasta")}${pasta.pc?.tablet ? "Imagem do tablet…" : "Imagem do computador…"}</button>`;
  };
  logos();
  const capas = (l) => {
    if (!f) return; todas = [...new Set([it.poster, f.pt.poster, f.en.poster, ...todas, ...l].filter(Boolean))];
    // as fichas guardam a w500, que aparece sem internet; as outras vêm menores
    const tem = [it.poster, f.pt.poster, f.en.poster]; $(".c-capas", d).innerHTML = todas.map((p, i) => `<button type="button" data-capa="${esc(p)}" aria-label="Capa ${i + 1}"><img src="${esc(tmdb.imagem(p, tem.includes(p) ? "w500" : "w185"))}" alt="" loading="lazy"></button>`).join(""); marcar();
  };
  const salvar = (x) => {
    const n = bib.mudarVisual(it, x); if (!n) return aviso("Não há espaço no navegador para guardar.");
    d.close(); desenhar({ manter: true }); aviso(x.titulo ? "Guardado." : "Tudo automático de novo.");
  };
  nome.oninput = () => { v.titulo = nome.value.trim(); marcar(); };
  $("#c-visual", d).onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.logo) { v.logo = b.dataset.logo === it.automatico.logo ? "" : b.dataset.logo; return logos(); }
    if ("meu" in b.dataset) return logoDoComputador().then((x) => { if (x) { meu = v.logo = x; logos(); } }, () => aviso("Não consegui ler essa imagem."));
    if ("secao" in b.dataset) { v.anime = !!b.dataset.secao; return marcar(); }
    if (b.dataset.capa) v.poster = b.dataset.capa;
    else if (b.dataset.nome) { nome.value = v.titulo = b.dataset.nome; if (b.dataset.poster) v.poster = b.dataset.poster; }
    else if ("auto" in b.dataset) return salvar({});
    marcar();
  };
  $("#c-visual", d).onsubmit = (e) => { e.preventDefault(); salvar({ ...v, titulo: v.titulo || it.automatico.titulo }); };
  capas([]); marcar();
  if (f && ajustes.chave) { $("#c-aviso", d).textContent = "Buscando mais capas…"; tmdb.capas(it.tipo, f.id, f.idioma).then((l) => { if (!$("#c-visual", d)?.contains(nome)) return; capas(l); $("#c-aviso", d).textContent = ""; }).catch(() => { if (nome.isConnected) $("#c-aviso", d).textContent = "Mais capas aparecem quando houver internet."; }); }
  if (ajustes.chave) procurarTitulo(it, d);
  d.showModal();
}
/** Diminui a imagem escolhida e devolve como "data:", que cabe junto dos outros dados e vai no backup. */
const logoDoComputador = () => new Promise((ok, erro) => {
  const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.id = "campo-logo"; i.hidden = true; document.body.append(i);
  i.oncancel = () => { i.remove(); ok(null); };
  i.onchange = async () => {
    try {
      const url = await new Promise((r, n) => { const l = new FileReader(); l.onload = () => r(l.result); l.onerror = n; l.readAsDataURL(i.files[0]); }), g = new Image(); g.src = url; await g.decode();
      const w = g.naturalWidth || 500, h = g.naturalHeight || 200, c = document.createElement("canvas");
      for (const lado of [500, 380, 280, 200]) {
        const e = Math.min(1, lado / w, (lado * 0.6) / h); c.width = Math.max(1, Math.round(w * e)); c.height = Math.max(1, Math.round(h * e)); c.getContext("2d").drawImage(g, 0, 0, c.width, c.height);
        const x = c.toDataURL("image/webp", 0.85); if (x.length < 60000 || lado === 200) return ok(x);
      }
    } catch (e) { erro(e); } finally { i.remove(); }
  };
  i.click();
});
function procurarTitulo(it, d) {
  const l = $(".achados", d), procurar = async () => {
    l.textContent = "Procurando…";
    try {
      const t = $("#c-busca input", d).value.trim(), listas = await Promise.all((it.tipo === "serie" ? ["serie", "filme"] : ["filme", "serie"]).map((x) => tmdb.buscar(x, t)));
      const r = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => listas.map((x) => x[i]).filter(Boolean));     // filmes e séries intercalados
      l.innerHTML = r.length ? r.map((x) => `<button data-certo="${+x.id}" data-tipo="${x.tipo}">${x.poster ? `<img src="${esc(tmdb.imagem(x.poster, "w92"))}" alt="">` : "<i></i>"}<span><b>${esc(x.titulo)}</b><small>${esc([x.tipo === "serie" ? "Série" : "Filme", x.ano, x.titulo !== x.original && x.original].filter(Boolean).join(" · "))}</small></span></button>`).join("") : "Nada encontrado. Tente o nome original ou só parte dele.";
    } catch (e) { l.textContent = e.message + "."; }
  };
  $("#c-busca", d).onsubmit = (e) => { e.preventDefault(); procurar(); };
  l.onclick = async (e) => {
    const b = e.target.closest("[data-certo]"); if (!b) return;
    l.textContent = "Trocando a ficha…";
    try { const novo = await bib.corrigir(it, b.dataset.tipo, +b.dataset.certo); d.close(); location.replace("#/titulo/" + encodeURIComponent(novo.id)); aviso("Ficha trocada."); } catch (x) { l.textContent = (x.tipo ? x.message : "Não consegui trocar") + "."; }
  };
  procurar();
}

/* ---------- começo ---------- */
try { await bib.carregar(); await carregarQuadros(); } catch (e) { console.warn(e); aviso("O navegador não deixou guardar dados. Saia da janela anônima para usar o MENDES MTV."); }
perfis.iniciar((mudou) => {
  if (!mudou) return;
  traduzir(aberto);
  for (const k of Object.keys(filtros)) delete filtros[k];
  temporada = null; bib.montar(); telas.escolherDestaques();
  if (rota()[0] && rota()[0] !== "assistir") location.hash = "#/"; else desenhar();
  if ($("#ajustes").open) abrirAjustes();
});
if ($("#quem").open && rota()[0] === "assistir") history.replaceState(null, "", "#/");   // não toca nada antes de saber quem é
desenhar(); await faixa();
if (await pasta.pc?.escolhida?.()) await trocar();
else if (B.pasta && (await bib.acesso(false).catch(() => "")) === "granted") atualizar(); else if (B.itens.length) bib.completar();
if (B.itens.length) navigator.storage?.persist?.();     // pede ao navegador para não apagar o que foi guardado
navigator.serviceWorker?.addEventListener("controllerchange", () => { if (rota()[0] !== "assistir") desenhar({ manter: true }); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready).then((r) => r.active.postMessage("conferir")).catch(() => {});
if (mudar.recadoGuardado()) { abrirAjustes(); $("#a-mudar")?.scrollIntoView({ block: "center" }); }
