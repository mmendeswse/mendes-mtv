/* Desenha as telas. Tudo que vem de arquivo ou do TMDB passa por esc(). */
import { esc, icone, duracao, plural } from "./util.js";
import { imagem } from "./tmdb.js";
import { ajustes } from "./banco.js";
import { suportado, aceitaPasta, temVLC, pc } from "./pasta.js";
import * as bib from "./biblioteca.js";
import { endereco } from "./player.js";
import { quadro, fotoRuim } from "./quadros.js";
import { somLigado } from "./previa.js";
import { temPasta, temLegenda, Lote } from "./baixar.js";
const { B } = bib;

const link = (it) => "#/titulo/" + encodeURIComponent(it.id);
const cor = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const capaTexto = (t) => `<span class="semcapa" style="--h:${cor(t)}">${esc(t)}</span>`;
const foto = (src, alt = "", extra = "") => `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" ${extra}>`;
/* Imagem do TMDB; sem ela, a foto tirada do vídeo; sem as duas, o que houver do título. */
const fundoDe = (it) => imagem(it.fundo, "w1280") || quadro(it.videos[0]) || imagem(it.videos[0]?.foto, "w300");
const capaDe = (it) => imagem(it.poster, "w500") || quadro(it.videos[0]) || imagem(it.videos[0]?.foto, "w300");
const fotoDe = (v) => (fotoRuim(v.foto) ? quadro(v) || (fotoRuim(v.foto) === "faixas" ? imagem(v.foto, "w300") : "") : imagem(v.foto, "w300") || quadro(v)) || imagem(v.item.fundo, "w1280") || imagem(v.item.poster, "w500");
const quantos = (it) => (it.tipo === "serie" ? plural(it.temporadas.filter(Boolean).length || 1, "temporada", "temporadas") : duracao(it.minutos));
const seloParte = (it) => (it.colecao ? `<span class="parte">Parte ${it.colecao.parte} de ${it.colecao.partes.length}</span>` : "");
const barra = (f) => (f > 0 && f < 1 ? `<span class="barra"><i style="width:${Math.max(3, f * 100)}%"></i></span>` : "");

/** O começo do quadro: um link ou, com a fileira em edição, o botão que o tira dela. */
const abre = (it, classe, destino, tirar) => (tirar ? `<button class="cartao ${classe} tirar" data-acao="tirar" data-fila-de="${tirar}" data-id="${esc(it.id)}" aria-label="Tirar ${esc(it.titulo)} desta fileira"` : `<a class="cartao ${classe}" href="${destino}" data-id="${esc(it.id)}"`);
const fecha = (tirar) => (tirar ? "</button>" : "</a>"), xis = (tirar) => (tirar ? `<span class="xis">${icone("fechar")}</span>` : "");
export function cartao(it, tirar = "") {
  const f = it.tipo === "filme" ? Math.max(0, ...it.videos.map(bib.fracao)) : 0;
  return `${abre(it, "", link(it), tirar)} title="${esc(it.titulo)}">
    <span class="capa">${capaDe(it) ? foto(capaDe(it)) : capaTexto(it.titulo)}${seloParte(it)}${bib.terminou(it) ? `<span class="visto" title="Visto">${icone("certo")}</span>` : ""}${barra(f)}${xis(tirar)}</span>
    <span class="nome">${esc(it.titulo)}</span><span class="info">${[it.ano, quantos(it)].filter(Boolean).join(" · ")}</span>${fecha(tirar)}`;
}
/** "1h 32min restantes", a duração de quem ainda não começou, ou "". */
const falta = (v) => { const f = bib.fracao(v), d = bib.tamanho(v); return !d ? "" : f > 0 && f < 1 ? duracao(Math.max(1, Math.round((d * (1 - f)) / 60))) + " restantes" : duracao(Math.max(1, Math.round(d / 60))); };
const codigoDe = (v) => v.sub.replace(":", " ");
/** A imagem de um quadro deitado e o nome do título sobre ela. */
const arte = (it, img, tag) => { const q = it.quadro; return !q ? [foto(img), nomeGrande(it, tag)] : [foto(imagem(q.c, "w1280"), it.titulo) + (q.marca ? `<span class="selo-programa">${foto(imagem(q.marca, "w500"))}</span>` : ""), ""]; };
/** Quadro deitado de "Continuar assistindo": o clique já toca. */
function cartaoLargo({ item: it, video: v }, tirar) {
  const img = fundoDe(it) || fotoDe(v);
  return `${abre(it, "largo", endereco(v), tirar)} data-chave="${esc(v.chave)}" title="${tirar ? "" : "Continuar "}${esc(it.titulo)}">
    <span class="capa">${img || it.quadro ? arte(it, img, "span").join("") : capaTexto(it.titulo)}${seloParte(it)}${barra(bib.fracao(v))}${xis(tirar)}</span>
    <span class="nome">${esc(it.titulo)}</span><span class="info">${[codigoDe(v), falta(v)].filter(Boolean).map(esc).join(" · ")}</span>${fecha(tirar)}`;
}
let editando = "";
/** Liga ou desliga a edição de uma fileira; sem nome, desliga. */
export const editar = (id = "") => { editando = editando === id ? "" : id; };
function fileira(id, titulo, itens, { tudo = "", edita = false } = {}) {
  if (!itens.length) { if (editando === id) editando = ""; return ""; }
  const sim = edita && editando === id;
  return `<section class="fileira${sim ? " editando" : ""}" data-fila="${esc(id)}"><header><h2>${esc(titulo)}</h2>${tudo ? `<a href="${tudo}">Ver tudo</a>` : ""}${sim ? `<span class="ajuda">Clique no que quer tirar.</span>` : ""}${edita ? `<button class="editar${sim ? " botao" : " redondo"}" data-acao="editar" data-fila-de="${id}" ${sim ? "" : `aria-label="Editar a fileira ${esc(titulo)}" title="Editar"`}>${sim ? "Pronto" : icone("lapis")}</button>` : ""}</header>
    <div class="trilho">${itens.slice(0, 30).map((x) => (x.item ? cartaoLargo : cartao)(x, sim ? id : "")).join("")}</div>
    <button class="seta esq" data-acao="rolar" data-n="-1" aria-label="Voltar" tabindex="-1">${icone("esq")}</button><button class="seta dir" data-acao="rolar" data-n="1" aria-label="Avançar" tabindex="-1">${icone("dir")}</button></section>`;
}

const selos = (it) => `<p class="selos">${it.nota ? `<b class="nota" title="Nota no TMDB">★ ${it.nota.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</b>` : ""}${[it.ano, quantos(it)].filter(Boolean).map((x) => `<span>${x}</span>`).join("")}${it.colecao ? `<span class="sequencia">Parte ${it.colecao.parte} de ${it.colecao.partes.length}</span>` : ""}${it.classificacao ? `<span class="idade i${esc(it.classificacao.replace(/\W/g, ""))}" title="Classificação indicativa">${esc(it.classificacao)}</span>` : ""}</p>`;
const nomeGrande = (it, tag) => `<${tag} class="nomao">${it.logo ? `<img src="${esc(imagem(it.logo, "w500"))}" alt="${esc(it.titulo)}">` : esc(it.titulo)}</${tag}>`;
export function botaoAssistir(it) {
  const v = bib.retomar(it), f = bib.fracao(v), comecou = f > 0 && f < 1;
  const t = it.tipo === "serie" ? `${comecou ? "Continuar" : "Assistir"} ${v.sub}` : comecou ? "Continuar" : "Assistir";
  return `<a class="botao forte" href="${endereco(v)}">${icone("play")}${esc(t)}</a>`;
}
/** redondo: só o sinal, como no cartão da prévia. */
export const botaoLista = (it, redondo = false) => { const s = bib.naLista(it); if (redondo) return `<button class="botao bola" data-acao="lista" data-id="${esc(it.id)}" aria-pressed="${s}" aria-label="Minha Lista" title="${s ? "Tirar da Minha Lista" : "Pôr na Minha Lista"}">${icone(s ? "certo" : "mais")}</button>`; return `<button class="botao" data-acao="lista" data-id="${esc(it.id)}" aria-pressed="${s}">${icone(s ? "certo" : "mais")}Minha Lista</button>`; };

/** O que está passando, por cima do vídeo pausado (js/player.js). segundos: a duração do arquivo aberto. */
export function pausado(v, segundos) {
  const it = v.item, serie = it.tipo === "serie", min = Math.round((segundos > 0 && isFinite(segundos) ? segundos : bib.tamanho(v)) / 60) || (serie ? 0 : it.minutos), texto = (serie && !v.soData && v.sinopse) || it.sinopse;
  const linha = [it.ano, min ? duracao(min) : ""].filter(Boolean).map((x) => `<span>${x}</span>`).join("") + (it.nota ? `<b class="nota">★ ${it.nota.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</b>` : "") + (it.classificacao ? `<span class="idade i${esc(it.classificacao.replace(/\W/g, ""))}">${esc(it.classificacao)}</span>` : "");
  return `${nomeGrande(it, "h2")}${serie ? `<p class="qual"><b>${esc(codigoDe(v))}</b> ${esc(v.titulo)}</p>` : ""}${linha ? `<p class="selos">${linha}</p>` : ""}${texto ? `<p class="sinopse">${esc(texto)}</p>` : ""}`;
}

/* ---------- cartão que cresce com o mouse (js/previa.js) ---------- */
export function previa(it, v, destino) {
  const serie = it.tipo === "serie", f = bib.fracao(v), comecou = f > 0 && f < 1, tempo = falta(v), img = serie && !it.fundo ? fotoDe(v) : fundoDe(it) || fotoDe(v);
  const linha = serie ? `<b>${esc(codigoDe(v))}</b>${v.titulo ? ` “${esc(v.titulo)}”` : ""}` : [it.ano, ...it.generos.slice(0, 2)].filter(Boolean).map(esc).join(" · ") || esc(v.sub);
  return `<div class="pv-tela"><a href="${esc(destino)}" tabindex="-1" aria-label="${esc(it.titulo)}">${img || it.quadro ? arte(it, img, "div")[0] : capaTexto(it.titulo)}</a>${it.estudio ? `<span class="pv-estudio">${esc(it.estudio)}</span>` : ""}${it.quadro ? "" : nomeGrande(it, "div")}
      <div class="pv-meio"><button data-pv="re" aria-label="Voltar 10 segundos">${icone("re")}</button><button data-pv="play" aria-label="Tocar ou pausar a prévia">${icone("play")}</button><button data-pv="av" aria-label="Avançar 10 segundos">${icone("av")}</button></div>
      <button class="pv-som" data-pv="som" aria-label="Som da prévia">${icone(somLigado() ? "som" : "mudo")}</button></div>
    <div class="pv-texto">${linha ? `<p class="pv-linha">${linha}</p>` : ""}
      ${comecou ? `<div class="pv-falta"><span class="pv-barra"><i style="width:${Math.max(3, f * 100)}%"></i></span><span>${tempo}</span></div>` : tempo ? `<p class="pv-falta">${tempo}</p>` : ""}
      <div class="pv-botoes"><a class="botao claro" href="${endereco(v)}">${icone("play")}${comecou ? "Continuar" : "Assistir"}</a><a class="botao" href="${link(it)}">${icone("info")}Mais informações</a>${botaoLista(it, true)}</div></div>`;
}

/* ---------- início ---------- */
let destaques = [];
export function escolherDestaques() {
  const ok = B.itens.filter((i) => i.fundo && i.sinopse), novos = ok.filter((i) => !bib.terminou(i));
  const l = novos.length >= 3 ? novos : ok, d = [...l].sort(() => Math.random() - 0.5).slice(0, 5);
  destaques = d.map((i) => i.id);
}
export function destaque(n) {
  const l = destaques.map((i) => B.porId.get(i)).filter(Boolean), it = l[n % l.length];
  if (!it) return "";
  return `<section class="destaque" data-n="${n % l.length}" data-total="${l.length}"><div class="fundo"><img src="${esc(imagem(it.fundo, "w1280"))}" alt="" fetchpriority="high"></div>
    <div class="texto">${nomeGrande(it, "h1")}${selos(it)}<p class="sinopse">${esc(it.sinopse)}</p><div class="acoes">${botaoAssistir(it)}<a class="botao" href="${link(it)}">Detalhes</a></div></div>
    ${l.length > 1 ? `<div class="pontos">${l.map((x, i) => `<button data-acao="destaque" data-n="${i}" aria-label="Destaque ${i + 1}: ${esc(x.titulo)}" aria-current="${x === it}"></button>`).join("")}</div>` : ""}</section>`;
}
export function inicio() {
  if (!destaques.some((i) => B.porId.has(i))) escolherDestaques();
  const filmes = bib.daSecao("filme"), series = bib.daSecao("serie"), resto = B.itens.filter((i) => !i.anime), novos = bib.emSequencia([...B.itens].sort((a, b) => b.adicionado - a.adicionado));
  const nota = (l) => bib.emSequencia([...l].sort((a, b) => b.nota - a.nota || b.adicionado - a.adicionado));
  return (destaque(0) || `<div class="respiro"></div>`) + `<div class="fileiras">` +
    fileira("continuar", "Continuar assistindo", bib.continuar(), { edita: true }) +
    fileira("lista", "Minha Lista", bib.minhaLista(), { tudo: "#/lista", edita: true }) +
    fileira("novos", "Adicionados recentemente", novos) +
    fileira("filmes", "Filmes", nota(filmes), { tudo: "#/filmes" }) + fileira("series", "Séries", nota(series), { tudo: "#/series" }) + fileira("anime", "Anime", nota(bib.daSecao("anime")), { tudo: "#/anime" }) +
    bib.generos(resto).filter(([, n]) => n >= 4).slice(0, 12).map(([g]) => fileira("g-" + g, g, nota(resto.filter((i) => i.generos.includes(g))))).join("") + "</div>" + rodape();
}
export const rodape = () => `<footer class="rodape">Fichas e imagens do <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.</footer>`;

/* ---------- listas ---------- */
export function grade(titulo, itens, { genero = "", ordem = "nome", rota = "", vazio = "Nada por aqui ainda." } = {}) {
  const gs = bib.generos(itens).map(([g]) => g).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const l = genero ? itens.filter((i) => i.generos.includes(genero)) : itens;
  const por = { nome: null, novos: (a, b) => b.adicionado - a.adicionado, ano: (a, b) => (b.ano || 0) - (a.ano || 0), nota: (a, b) => b.nota - a.nota }[ordem], pronta = !por ? l : ordem === "ano" ? [...l].sort(por) : bib.emSequencia([...l].sort(por));
  const op = (v, t, s) => `<option value="${esc(v)}" ${v === s ? "selected" : ""}>${esc(t)}</option>`;
  return `<div class="pagina"><header class="cabeca"><h1>${esc(titulo)}</h1><span class="conta">${l.length}</span>${rota ? `<div class="filtros">
    ${gs.length ? `<select data-filtro="genero" aria-label="Gênero">${op("", "Todos os gêneros", genero)}${gs.map((g) => op(g, g, genero)).join("")}</select>` : ""}
    <select data-filtro="ordem" aria-label="Ordenar por">${op("nome", "De A a Z", ordem)}${op("novos", "Mais recentes no HD", ordem)}${op("ano", "Ano de lançamento", ordem)}${op("nota", "Melhores notas", ordem)}</select></div>` : ""}</header>
    ${pronta.length ? `<div class="grade">${pronta.map((x) => cartao(x)).join("")}</div>` : `<p class="vazio">${esc(vazio)}</p>`}</div>${rodape()}`;
}

/* ---------- título ---------- */
export const textoLegendas = (id) => (Lote.id === id ? `${Lote.total > 1 ? `${Lote.feito + 1} de ${Lote.total}: ` : ""}${Lote.texto} · Parar` : "Baixar legendas");
/** Só no programa, e só quando falta legenda em português ao lado de algum vídeo. */
const botaoLegendas = (it, t) => { const id = t === undefined ? it.id : `${it.id}|${t}`, vs = t === undefined ? it.videos : it.videos.filter((v) => v.temporada === t); return !temPasta() || (Lote.id !== id && vs.every(temLegenda)) ? "" : `<button class="botao" data-acao="legendas" data-lote="${esc(id)}" data-id="${esc(it.id)}" ${t === undefined ? "" : `data-t="${t}"`} title="Procurar legendas em português e guardar ao lado dos vídeos">${icone("legenda")}<span>${esc(textoLegendas(id))}</span></button>`; };
/** eps: { busca, novos } da fileira de episódios. */
export function titulo(it, temporada, eps = {}) {
  const serie = it.tipo === "serie", t = serie ? (it.temporadas.includes(temporada) ? temporada : bib.retomar(it).temporada) : null;
  const viu = !serie && bib.terminou(it);
  return `<article class="ficha"><div class="fundo">${fundoDe(it) ? `<img src="${esc(fundoDe(it))}" alt="">` : ""}</div>
    <div class="topo"><div class="capa">${capaDe(it) ? foto(capaDe(it)) : capaTexto(it.titulo)}</div><div class="texto">
      ${nomeGrande(it, "h1")}${selos(it)}${it.generos.length ? `<p class="generos">${it.generos.map(esc).join(" · ")}</p>` : ""}
      ${it.slogan ? `<p class="slogan">${esc(it.slogan)}</p>` : ""}<p class="sinopse" ${it.sinopseReserva ? `lang="${ajustes.sinopses === "pt" ? "en" : "pt"}"` : ""}>${esc(it.sinopse || (it.ficha ? "O TMDB ainda não tem sinopse deste título." : ajustes.chave ? "Este título não foi encontrado no TMDB. Use “Corrigir título” para procurar pelo nome certo." : "Falta a sua chave do TMDB. Abra a engrenagem, no alto à direita, para ver onde pegar e onde colar."))}</p>
      <div class="acoes">${botaoAssistir(it)}${botaoLista(it)}
        ${serie ? "" : `<button class="botao" data-acao="visto" data-id="${esc(it.id)}" aria-pressed="${viu}">${viu ? icone("certo") : ""}${viu ? "Visto" : "Marcar como visto"}</button>${botaoLegendas(it)}`}
        <button class="botao discreto" data-acao="corrigir" data-id="${esc(it.id)}">${icone("lapis")}Corrigir título</button></div>
      ${it.ficha?.por?.length ? `<p class="equipe"><span>${serie ? "Criação" : "Direção"}</span> ${it.ficha.por.map(esc).join(", ")}</p>` : ""}</div></div>
    ${serie ? episodios(it, t, eps) : `<section class="arquivos"><h2>${it.videos.length > 1 ? "Arquivos" : "Arquivo"}</h2>${it.videos.map((v) => linhaArquivo(v, it.videos.length > 1)).join("")}</section>`}
    ${sequencia(it)}
    ${it.ficha?.elenco?.length ? `<section class="elenco"><h2>Elenco</h2><div class="trilho">${it.ficha.elenco.map((c) => `<figure>${c.foto ? foto(imagem(c.foto, "w185")) : `<span class="semfoto">${esc(c.nome[0] || "")}</span>`}<figcaption><b>${esc(c.nome)}</b><span>${esc(c.papel)}</span></figcaption></figure>`).join("")}</div></section>` : ""}
  </article>${rodape()}`;
}
/** A coleção inteira, na ordem de lançamento: o que há no HD abre, o que falta aparece apagado. */
function sequencia(it) {
  if (!it.colecao) return "";
  const { nome, parte, partes } = it.colecao;
  return `<section class="colecao"><header><h2>Ordem para assistir</h2><span class="conta">${esc(nome)}</span></header><ol class="trilho">${partes.map((p, i) => {
    const tem = B.porId.get("filme-" + p.id), aqui = i + 1 === parte, viu = tem && bib.terminou(tem), capa = imagem(p.poster, "w500");
    const dentro = `<span class="capa">${capa ? foto(capa) : capaTexto(p.titulo)}<span class="ordem">${i + 1}</span>${viu ? `<span class="visto" title="Visto">${icone("certo")}</span>` : ""}</span><span class="nome">${esc(p.titulo)}</span><span class="info">${[p.ano, !tem ? "Não está no HD" : aqui ? "Você está aqui" : viu ? "Visto" : ""].filter(Boolean).join(" · ")}</span>`;
    return `<li>${tem && !aqui ? `<a class="cartao" href="${link(tem)}">${dentro}</a>` : `<div class="cartao ${tem ? "" : "falta"}" ${aqui ? 'aria-current="true"' : ""}>${dentro}</div>`}</li>`;
  }).join("")}</ol></section>`;
}
const opcoesArquivo = (v) => !temVLC() ? "" : `<button class="mini" data-acao="vlc" data-chave="${esc(v.chave)}">${icone("fora")}Abrir no VLC</button><button class="mini" data-acao="copiar" data-chave="${esc(v.chave)}">Copiar caminho</button>`;
function linhaArquivo(v, varios) {
  return `<div class="linha">${varios ? `<a class="mini" href="${endereco(v)}">${icone("play")}${esc(v.sub || "Assistir")}</a>` : ""}<span class="arquivo">${esc(v.arquivo.caminho.split("/").join(" › "))}</span>${opcoesArquivo(v)}</div>`;
}
function episodios(it, t, { busca = "", novos = false }) {
  const eps = it.videos.filter((v) => v.temporada === t), viu = eps.every(bib.visto), varias = it.temporadas.length > 1, ordem = novos ? "Mais novos" : "Mais antigos";
  return `<section class="episodios" data-fila="${esc(`ep-${it.id}-${t}-${novos}`)}"><header>${varias ? `<h2 class="so-leitor">Episódios</h2><span class="qual-temporada"><select data-temporada aria-label="Temporada">${it.temporadas.map((n) => `<option value="${n}" ${n === t ? "selected" : ""}>${bib.nomeTemporada(n)}</option>`).join("")}</select>${icone("dir")}</span>` : `<h2>${bib.nomeTemporada(t)}</h2>`}
    <div class="ferramentas"><label class="procura">${icone("busca")}<input type="search" id="busca-ep" data-id="${esc(it.id)}" data-t="${t}" value="${esc(busca)}" placeholder="Buscar episódios" aria-label="Buscar episódios" autocomplete="off"></label>
      <button class="botao" data-acao="ordem-ep" title="Mudar a ordem dos episódios" aria-label="Ordem: ${ordem.toLowerCase()} primeiro">${icone("ordem")}${ordem}</button>${botaoLegendas(it, t)}
      <button class="botao" data-acao="visto" data-id="${esc(it.id)}" data-t="${t}" aria-pressed="${viu}" title="${viu ? "Desmarcar a temporada" : "Marcar a temporada toda"}">${icone(viu ? "certo" : "olho")}${viu ? "Temporada vista" : "Marcar como visto"}</button></div></header>
    <div class="trilhos${eps.length > 3 ? " anda" : ""}"><ol class="trilho">${listaDeEpisodios(it, t, { busca, novos })}</ol>
      <button class="seta esq" data-acao="rolar" data-n="-1" aria-label="Voltar" tabindex="-1">${icone("esq")}</button><button class="seta dir" data-acao="rolar" data-n="1" aria-label="Avançar" tabindex="-1">${icone("dir")}</button></div></section>`;
}
const chato = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Os quadros da temporada; com uma busca, os de todas as temporadas que combinam com ela (nome, sinopse ou número). */
export function listaDeEpisodios(it, t, { busca = "", novos = false } = {}) {
  const q = chato(busca.trim()), num = /^(?:e|ep|episodio)?\s*(\d+)$/.exec(q)?.[1], atual = bib.retomar(it);
  const l = it.videos.filter((v) => (q ? (num && +num === v.episodio) || chato(v.titulo).includes(q) || (!num && chato(v.sinopse || "").includes(q)) : v.temporada === t));
  if (novos) l.reverse();
  return l.map((v) => episodio(v, v === atual, q && it.temporadas.length > 1)).join("") || `<li class="nenhum">Nenhum episódio com “${esc(busca.trim())}”.</li>`;
}
function episodio(v, atual, comTemporada) {
  const viu = bib.visto(v), k = esc(v.chave), min = Math.round(bib.tamanho(v) / 60), n = v.numero ? "E" + v.numero : "", selo = comTemporada ? [`T${v.temporada}`, n].filter(Boolean).join(" ") : n;
  return `<li class="${viu ? "viu" : ""}" ${atual ? "data-atual" : ""}><div class="quadro"><a href="${endereco(v)}" aria-label="Assistir ${esc([selo, v.titulo].filter(Boolean).join(", "))}">${fotoDe(v) ? foto(fotoDe(v)) : `<span class="numero">${esc(v.numero || "•")}</span>`}<span class="tocar">${icone("play")}</span></a>
      ${selo ? `<span class="selo-ep">${esc(selo)}</span>` : ""}<button class="olho" data-acao="visto-ep" data-chave="${k}" aria-pressed="${viu}" aria-label="Marcar ${esc(v.titulo)} como visto" title="${viu ? "Visto. Clique para desmarcar" : "Marcar como visto"}">${icone("olho")}</button>
      ${temVLC() ? `<span class="opcoes"><button data-acao="vlc" data-chave="${k}" aria-label="Abrir no VLC" title="Abrir no VLC">${icone("fora")}</button><button data-acao="copiar" data-chave="${k}" aria-label="Copiar caminho" title="Copiar caminho">${icone("copiar")}</button></span>` : ""}${min ? `<span class="tempo">${duracao(min)}</span>` : ""}${barra(bib.fracao(v))}</div>
    <h3><a href="${endereco(v)}" title="${esc(v.titulo)}">${esc(v.titulo)}</a></h3>${v.sinopse ? `<p title="${esc(v.sinopse)}">${esc(v.sinopse)}</p>` : ""}</li>`;
}

/* ---------- começo ---------- */
export function boasVindas() {
  if (pc?.tablet) return `<div class="bemvindo"><div><h1>Seu cinema cabe num cartão.</h1>
    <p>Coloque o cartão no tablet e escolha a pasta dos filmes e das séries. As capas, as sinopses e os perfis vêm junto no cartão, e tudo funciona sem internet.</p>
    <div class="acoes"><button class="botao forte" data-acao="pasta">${icone("pasta")}Escolher a pasta</button></div>
    <p>Na tela que abrir, entre na pasta dos vídeos, toque em <b>Usar esta pasta</b> e depois em <b>Permitir</b>. É só na primeira vez.</p>
    <p class="nota-pe">Para preparar o cartão, no programa do Windows: Ajustes, HD e computador, Levar para o tablet.</p></div></div>`;
  const guarda = suportado();
  return `<div class="bemvindo"><div><h1>Seu cinema fica no seu HD.</h1>
    <p>Escolha a pasta onde estão os filmes e as séries. O MENDES MTV monta a coleção com capas, sinopses e episódios, e toca os vídeos direto do aparelho.</p>
    <div class="acoes">${guarda || aceitaPasta() ? `<button class="botao forte" data-acao="pasta">${icone("pasta")}Escolher a pasta</button>` : ""}${guarda ? "" : `<button class="botao" data-acao="arquivos">Escolher arquivos</button>`}${ajustes.chave ? "" : `<button class="botao" data-acao="chave">Colocar a chave do TMDB</button>`}</div>
    ${ajustes.chave ? "" : `<p>A chave do TMDB é um código grátis que traz as capas e as sinopses. O botão acima mostra onde pegar e onde colar.</p>`}
    <p class="nota-pe">Nenhum vídeo sai do seu aparelho. Só o nome de cada título vai para a busca do TMDB, e só se você colocar uma chave.${guarda ? "" : " Neste navegador, você aponta a pasta de novo a cada vez que abrir; a coleção e o progresso ficam guardados."}</p></div></div>`;
}
