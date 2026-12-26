/* Perfis: "Quem vai assistir?" e o editor de nome e avatar, no modelo do app de finanças
   (foto, personagem, emoji ou a inicial do nome, com a cor de fundo escolhida). */
import { $, $$, esc, icone, aviso } from "./util.js";
import { pegarImagem, personagens } from "./imagens.js";
import { normalizar } from "./nomes.js";
import { perfis, perfilAtual, usarPerfil, criarPerfil, excluirPerfil, salvarPerfis } from "./banco.js";

const CORES = [["Rosa", "#ff375f"], ["Vermelho", "#e5342b"], ["Laranja", "#f08c00"], ["Amarelo", "#e0b000"], ["Verde", "#28a745"], ["Menta", "#00a89f"], ["Azul", "#0a84ff"], ["Índigo", "#5e5ce6"], ["Roxo", "#a54bd8"], ["Marrom", "#94764f"], ["Grafite", "#6c6c74"]];
const EMOJIS = ["🍿", "🎬", "📺", "🎞️", "🙂", "😎", "🤓", "🥰", "😺", "🐶", "🦊", "🐼", "🦁", "🐯", "🐸", "🐵", "🦄", "🐝", "🐢", "🐬", "👻", "🤖", "👽", "🦸", "🧙", "🧛", "🐉", "🌻", "🌈", "⭐", "🔥", "⚡", "🚀", "⚽", "🏀", "🎮", "🎸", "📚", "👩", "👨", "👧", "👦", "👶", "👵", "👴"];
const nomeDe = (p) => p.nome || "Meu perfil";
export function circulo(p, classe = "") {
  const a = p.avatar || {};
  return `<span class="avatar ${classe}" style="--av:${esc(a.cor || "#a54bd8")}">${a.img?.src ? `<img src="${esc(a.img.src)}" alt="" referrerpolicy="no-referrer">` : a.emoji ? `<span class="emoji">${esc(a.emoji)}</span>` : esc([...nomeDe(p).trim()][0].toUpperCase())}</span>`;
}

let avisar = () => {};
export function botao() {
  const p = perfilAtual(), b = $("#eu"); b.innerHTML = circulo(p); b.title = nomeDe(p); b.setAttribute("aria-label", `Perfil: ${nomeDe(p)}. Trocar ou editar`);
}
/** "aoTrocar" recebe true quando os dados na tela passam a ser de outro perfil. */
export function iniciar(aoTrocar) {
  avisar = aoTrocar; botao();
  // com mais de um perfil, pergunta uma vez a cada vez que o site é aberto
  if (perfis.todos.length > 1 && sessionStorage.getItem("mendes-mtv:perfil") !== perfis.atual) escolher(true);
}
const lembrar = () => { try { sessionStorage.setItem("mendes-mtv:perfil", perfis.atual); } catch { /* segue */ } };

export function escolher(obrigatorio = false) {
  const d = $("#quem");
  d.innerHTML = `${obrigatorio ? "" : `<button class="redondo" data-q="fechar" aria-label="Fechar">${icone("fechar")}</button>`}<h1>Quem vai assistir?</h1>
    <ul>${perfis.todos.map((p) => `<li><button data-q="usar" data-id="${esc(p.id)}" ${p.id === perfis.atual && !obrigatorio ? 'aria-current="true"' : ""}>${circulo(p, "grande")}<b>${esc(nomeDe(p))}</b></button><button class="mini" data-q="editar" data-id="${esc(p.id)}" aria-label="Editar ${esc(nomeDe(p))}">${icone("lapis")}Editar</button></li>`).join("")}
    <li><button data-q="novo"><span class="avatar grande mais">${icone("mais")}</span><b>Adicionar perfil</b></button></li></ul>`;
  let escolheu = !obrigatorio;
  d.oncancel = (e) => { if (!escolheu) e.preventDefault(); };
  d.onclose = () => { if (!escolheu) d.showModal(); };     // o Chrome fecha no segundo Esc, mesmo impedido
  d.onclick = (e) => {
    const b = e.target.closest("[data-q]"); if (!b) return;
    const q = b.dataset.q, p = perfis.todos.find((x) => x.id === b.dataset.id);
    if (q === "fechar") d.close();
    else if (q === "usar") { const outro = p.id !== perfis.atual; if (outro) usarPerfil(p.id); lembrar(); escolheu = true; d.close(); botao(); avisar(outro); }
    else editar(q === "novo" ? null : p, obrigatorio);
  };
  if (!d.open) d.showModal();
}

/* ---------- editar avatar: a mesma tela do app de finanças ---------- */
let relogio;
/** Sem internet, a busca olha só os personagens que vêm com o site. */
async function buscarAqui(t) {
  const c = await personagens(), q = normalizar(t), vistos = new Set();
  const l = [...c.top, ...c.series.flatMap((x) => x.l)].filter((x) => normalizar(x.n).includes(q) && !vistos.has(x.u) && vistos.add(x.u)), a = c.series.find((x) => normalizar(`${x.t} ${x.original || ""}`).includes(q));
  return { l, anime: a ? { t: a.t, l: a.l } : null };
}
/** Avatar que ficou só com o endereço da internet: guarda a cópia assim que der. */
export async function guardarAvatares() {
  for (const p of perfis.todos) {
    const i = p.avatar?.img; if (!i?.src?.startsWith("https:")) continue;
    try { const src = await miniatura(await pegarImagem(i.src), 0.18); if (p.avatar.img === i) { i.url ||= i.src; i.src = src; salvarPerfis(); botao(); } } catch { /* tenta de novo da próxima vez */ }
  }
}
const op = (dados, dentro, nome = "", classe = "") => `<button type="button" class="av-op ${classe}" ${dados}><span class="av-img">${dentro}</span>${nome ? `<span class="av-nome">${esc(nome)}</span>` : ""}</button>`;
const personagem = (x) => op(`data-img="${esc(x.u)}" data-nome="${esc(x.n)}" data-link="${esc(x.l || "")}" title="${esc(x.n)}"`, `<img src="${esc(x.u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`, x.n);
const grade = (l) => `<div class="av-grade">${l.map(personagem).join("")}</div>`;
const secao = (t, h) => `<section class="av-secao"><h3>${t}</h3>${h}</section>`;
const FOTO = "Sua foto", chaveDe = (a) => (a.img ? "i:" + (a.img.url || a.img.nome + a.img.src.length) : a.emoji ? "e:" + a.emoji : "inicial");

function editar(p, obrigatorio) {
  const d = $("#editar"), novo = !p, r = { nome: p?.nome || "", avatar: structuredClone(p?.avatar || {}) };
  r.avatar.cor ||= novo ? CORES[perfis.todos.length % CORES.length][1] : "#a54bd8";
  const estado = () => JSON.stringify([r.nome.trim(), r.avatar.cor, chaveDe(r.avatar)]), antes = estado();
  let foto = r.avatar.img?.nome === FOTO ? r.avatar.img : null, salvando = false;
  d.innerHTML = `<header class="av-barra"><button class="av-voltar" data-e="fechar" aria-label="Voltar">${icone("esq")}</button><h2>${novo ? "Novo perfil" : "Editar avatar"}</h2><button class="av-pronto" data-e="pronto">Pronto</button></header>
    <div class="av-corpo"><div class="av-topo"></div><div class="av-conteudo">
    ${secao('<label for="e-nome">Seu nome</label>', `<div class="av-busca"><input id="e-nome" name="nome" maxlength="30" autocomplete="off" value="${esc(r.nome)}" placeholder="Como quer ser chamado"></div>`)}
    ${secao("Sua foto", '<div class="av-grade av-foto"></div>')}
    ${secao('<label for="e-busca">Buscar</label>', `<div class="av-busca">${icone("busca")}<input id="e-busca" type="search" placeholder="Personagem ou anime, ex.: Luffy, Frieren, Naruto" autocomplete="off" enterkeyhint="search"></div><div class="av-achados" role="status"></div>`)}
    <div class="av-galeria"></div>
    ${secao("Emojis", `<div class="av-grade av-emojis">${op('data-e="inicial" aria-label="Inicial do nome"', "")}${EMOJIS.map((x) => op(`data-emoji="${x}"`, x)).join("")}</div>`)}
    ${secao("Cor de fundo", `<div class="av-cores">${CORES.map(([n, c]) => `<button type="button" data-cor="${c}" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join("")}</div>`)}
    ${!novo && perfis.todos.length > 1 ? `<div class="av-excluir"><button type="button" class="botao discreto" data-e="excluir">Excluir perfil</button></div>` : ""}
    <p class="av-rodape">Personagens: <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a>. O avatar vai junto no backup.</p></div></div>
    <div class="av-confirmar" aria-live="polite" inert><span class="av-mini"></span><span class="av-escolha"></span><button class="botao forte" data-e="pronto">Usar</button></div>`;
  const inicial = () => [...(r.nome.trim() || "Meu perfil")][0].toUpperCase();
  const marcar = () => {
    const a = r.avatar;
    $$("[data-cor], [data-emoji], [data-img], [data-e=inicial], [data-e=usar-foto]", d).forEach((b) => { const s = b.dataset; b.setAttribute("aria-pressed", s.cor ? s.cor === a.cor : s.emoji ? !a.img && s.emoji === a.emoji : s.img ? s.img === a.img?.url || (!a.img?.url && s.nome === a.img?.nome) : s.e === "inicial" ? !a.img && !a.emoji : a.img === foto); });
  };
  const previa = () => {
    const a = r.avatar, t = $(".av-topo", d), mudou = estado() !== antes, anime = a.img && a.img.nome !== FOTO;
    t.style.setProperty("--av-bg", a.img?.src ? `url("${a.img.src.replace(/["\\\n]/g, encodeURIComponent)}")` : "none"); d.style.setProperty("--av", a.cor);
    t.innerHTML = `<div class="av-fundo"></div>${circulo(r, "gigante")}${anime && a.img.nome ? `<small>${esc(a.img.nome)} · AniList${a.img.link ? ` · <a href="${esc(a.img.link)}" target="_blank" rel="noopener">fonte</a>` : ""}</small>` : ""}`;
    $("[data-e=inicial] .av-img", d).textContent = inicial();
    $(".av-pronto", d).disabled = !mudou; const b = $(".av-confirmar", d); b.classList.toggle("on", mudou); b.inert = !mudou;
    if (mudou) { $(".av-mini", d).innerHTML = circulo(r); $(".av-escolha", d).innerHTML = `<b>${esc(a.img ? a.img.nome : a.emoji ? "Emoji " + a.emoji : "Inicial do nome")}</b><small>toque em Usar para salvar</small>`; }
    marcar();
  };
  const verFoto = () => { $(".av-foto", d).innerHTML = `<button type="button" class="av-op" data-e="foto"><span class="av-img av-enviar"><span>📷</span><small>Escolher foto</small></span></button>${foto ? op('data-e="usar-foto"', `<img src="${esc(foto.src)}" alt="">`, FOTO) : ""}`; };
  const achados = (h) => { $(".av-achados", d).innerHTML = h; marcar(); }, dica = (t) => achados(`<p class="av-dica">${t}</p>`), DICA = "Digite o nome de um personagem ou de um anime.";
  $("#e-nome", d).oninput = (e) => { r.nome = e.target.value; previa(); };
  $("#e-busca", d).oninput = (e) => {
    const t = e.target.value.trim(), vale = () => e.target.isConnected && e.target.value.trim() === t; clearTimeout(relogio);
    if (t.length < 2) return dica(DICA);
    relogio = setTimeout(async () => {
      dica("Procurando…");
      let x, so = "";
      try { x = await buscarAniList(t); } catch { so = '<p class="av-dica">Sem o AniList agora: estes são os personagens que já vêm com o site.</p>'; x = await buscarAqui(t).catch(() => ({ l: [] })); }
      if (vale()) { if (x.l.length || x.anime) achados(so + (x.l.length ? grade(x.l) : "") + (x.anime ? `<h3 class="av-sub">Personagens de ${esc(x.anime.t)}</h3>${grade(x.anime.l)}` : "")); else dica(so ? "Nenhum personagem guardado com esse nome. Com internet, a busca procura em todo o AniList." : "Nenhum personagem com esse nome."); }
    }, 450);
  };
  d.addEventListener("error", (e) => { if (e.target.matches?.(".av-op img")) e.target.closest(".av-op").hidden = true; }, { capture: true, signal: (d.fim = new AbortController()).signal });
  d.onclose = () => d.fim.abort();
  const concluir = async () => {
    if (salvando) return; r.nome = r.nome.trim();
    if (!r.nome) { aviso("Escreva o nome do perfil."); return $("#e-nome", d).focus(); }
    const i = r.avatar.img; salvando = true;
    if (i && !i.src.startsWith("data:")) {       // guarda uma cópia, para aparecer sem internet
      $$("[data-e=pronto]", d).forEach((b) => { b.disabled = true; b.textContent = "Salvando…"; });
      i.src = await pegarImagem(i.src).then((x) => miniatura(x, 0.18)).catch(() => i.src);
      if (!d.open) return;                       // fechou sem esperar: não salva
      $$("[data-e=pronto]", d).forEach((b, n) => { b.disabled = false; b.textContent = n ? "Usar" : "Pronto"; });
    }
    salvando = false;
    if (novo) { if (!criarPerfil(r)) return aviso("Não há espaço no navegador para mais um perfil."); }
    else { const era = { ...p }; Object.assign(p, r); if (!salvarPerfis()) { Object.assign(p, era); return aviso("Não há espaço no navegador para essa imagem."); } }
    d.close(); botao(); if ($("#quem").open) escolher(obrigatorio);
  };
  $("#e-nome", d).onkeydown = (e) => { if (e.key === "Enter" && estado() !== antes) concluir(); };
  d.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return; const s = b.dataset, cor = r.avatar.cor;
    if (s.e === "fechar" || s.e === "manter") return d.close();
    if (salvando) return;
    if (s.cor) { r.avatar.cor = s.cor; previa(); }
    else if (s.emoji) { r.avatar = { cor, emoji: s.emoji }; previa(); }
    else if (s.img) { r.avatar = { cor, img: { src: s.img, url: s.img, nome: s.nome, link: s.link } }; previa(); }
    else if (s.e === "inicial") { r.avatar = { cor }; previa(); }
    else if (s.e === "usar-foto") { r.avatar = { cor, img: foto }; previa(); }
    else if (s.e === "pronto") concluir();
    else if (s.e === "foto") {
      const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
      i.onchange = async () => { try { foto = { src: await miniatura(i.files[0], 0.4), nome: FOTO }; r.avatar = { cor: r.avatar.cor, img: foto }; verFoto(); previa(); } catch { aviso("Não consegui abrir essa imagem."); } };
      i.click();
    }
    else if (s.e === "excluir") { $(".av-excluir", d).innerHTML = `<p>Excluir ${esc(nomeDe(p))}? A lista e o progresso deste perfil serão apagados.</p><button type="button" class="botao" data-e="confirmar">Excluir de vez</button><button type="button" class="botao discreto" data-e="manter">Manter</button>`; $("[data-e=manter]", d).focus(); }
    else if (s.e === "confirmar") { const era = p.id === perfis.atual; excluirPerfil(p.id); if (era && !obrigatorio) lembrar(); d.close(); botao(); if (era) avisar(true); escolher(obrigatorio); }
  };
  verFoto(); dica(DICA); d.showModal(); $(".av-corpo", d).scrollTop = 0; previa();
  const g = $(".av-galeria", d);
  personagens().then((c) => { if (!g.isConnected) return; g.innerHTML = secao("Mais populares", grade(c.top)) + c.series.map((x) => secao(esc(x.t), grade(x.l))).join(""); marcar(); }).catch(() => { g.innerHTML = secao("Mais populares", '<p class="av-dica">Os personagens aparecem quando houver internet.</p>'); });
  if (novo || !r.nome) $("#e-nome", d).focus(); else $(".av-voltar", d).focus();
}

async function buscarAniList(q) {
  const query = `query($q:String){c:Page(perPage:24){characters(search:$q,sort:[SEARCH_MATCH,FAVOURITES_DESC]){name{full} image{large} siteUrl}} m:Page(perPage:1){media(search:$q,type:ANIME,isAdult:false,sort:[SEARCH_MATCH,POPULARITY_DESC]){title{romaji english} characters(sort:[ROLE,FAVOURITES_DESC],perPage:20){nodes{name{full} image{large} siteUrl}}}}}`;
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { q } }) });
  if (!r.ok) throw new Error(r.status);
  const { data } = await r.json(), limpo = (l) => (l || []).filter((c) => c.image?.large && !/default\.(jpg|png)$/.test(c.image.large)).map((c) => ({ u: c.image.large, n: c.name.full || "", l: c.siteUrl || "" }));
  const m = data.m.media[0], l = m ? limpo(m.characters.nodes) : [];
  return { l: limpo(data.c.characters), anime: l.length ? { t: m.title.english || m.title.romaji, l } : null };
}
/** Reduz para 256 px e guarda junto do perfil: aparece sem internet e vai no backup. */
async function miniatura(blob, altura) {
  const i = await createImageBitmap(blob), T = 256, lado = Math.min(i.width, i.height), c = document.createElement("canvas"); c.width = c.height = T;
  const g = c.getContext("2d"); g.fillStyle = "#1c1c1e"; g.fillRect(0, 0, T, T);
  g.drawImage(i, (i.width - lado) / 2, Math.max(0, Math.min(i.height - lado, i.height * altura - lado / 2)), lado, lado, 0, 0, T, T);
  return c.toDataURL("image/jpeg", 0.86);
}
