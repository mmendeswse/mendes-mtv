/* Perfis: "Quem vai assistir?" e o editor de nome e avatar, no modelo do app de finanças
   (foto, personagem, emoji ou a inicial do nome, com a cor de fundo escolhida). */
import { $, $$, esc, icone, aviso } from "./util.js";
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

/* ---------- editor ---------- */
let catalogo, relogio;
const pegarCatalogo = () => catalogo ||= fetch("dados/personagens.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { catalogo = null; throw e; });
const personagem = (x) => `<button type="button" data-img="${esc(x.u)}" data-nome="${esc(x.n)}" title="${esc(x.n)}"><img src="${esc(x.u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span>${esc(x.n)}</span></button>`;
const fila = (t, l) => `<h4>${esc(t)}</h4><div class="trilho">${l.map(personagem).join("")}</div>`;

function editar(p, obrigatorio) {
  const d = $("#editar"), novo = !p, r = { nome: p?.nome || "", avatar: structuredClone(p?.avatar || { cor: CORES[perfis.todos.length % CORES.length][1] }) };
  d.innerHTML = `<header><h2>${novo ? "Novo perfil" : "Editar perfil"}</h2><button class="redondo" data-e="fechar" aria-label="Fechar">${icone("fechar")}</button></header>
    <form class="corpo"><section class="quem-sou"><div class="previa"></div><label><span>Nome</span><input name="nome" maxlength="30" required autocomplete="off" value="${esc(r.nome)}" placeholder="Nome de quem vai assistir"></label></section>
    <section><h3>Cor de fundo</h3><div class="cores">${CORES.map(([n, c]) => `<button type="button" data-cor="${c}" style="--av:${c}" aria-label="${n}" title="${n}"></button>`).join("")}</div></section>
    <section><h3>Foto ou emoji</h3><div class="acoes"><button type="button" class="botao" data-e="foto">Escolher foto</button><button type="button" class="botao" data-e="personagens">Ver personagens</button><button type="button" class="botao" data-e="inicial">Usar a inicial do nome</button></div><div class="emojis">${EMOJIS.map((x) => `<button type="button" data-emoji="${x}">${x}</button>`).join("")}</div></section>
    <section><h3><label for="e-busca">Personagens</label></h3><input id="e-busca" type="search" placeholder="Buscar personagem ou anime" autocomplete="off"><div class="galeria" role="status">Carregando…</div></section>
    <footer><button class="botao forte">Salvar</button>${!novo && perfis.todos.length > 1 ? `<button type="button" class="botao discreto" data-e="excluir">Excluir perfil</button>` : ""}</footer></form>`;
  const previa = () => {
    $(".previa", d).innerHTML = circulo(r, "grande"); const a = r.avatar;
    $$("[data-cor], [data-emoji], [data-img]", d).forEach((b) => b.setAttribute("aria-pressed", b.dataset.cor ? b.dataset.cor === a.cor : b.dataset.emoji ? !a.img && b.dataset.emoji === a.emoji : b.dataset.nome === a.img?.nome));
  };
  const g = $(".galeria", d), mostrar = (h) => { g.innerHTML = h; previa(); };
  const populares = () => pegarCatalogo().then((c) => mostrar(fila("Mais populares", c.top) + c.series.map((s) => fila(s.t, s.l)).join(""))).catch(() => { g.textContent = "Os personagens aparecem quando houver internet."; });
  $("[name=nome]", d).oninput = (e) => { r.nome = e.target.value; previa(); };
  $("#e-busca", d).oninput = (e) => {
    const t = e.target.value.trim(); clearTimeout(relogio);
    if (t.length < 2) return populares();
    relogio = setTimeout(async () => {
      g.textContent = "Procurando…";
      try { const x = await buscarAniList(t); if (e.target.value.trim() === t) { if (x.l.length || x.anime) mostrar((x.l.length ? fila("Personagens", x.l) : "") + (x.anime ? fila(x.anime.t, x.anime.l) : "")); else g.textContent = "Nenhum personagem com esse nome."; } }
      catch { if (e.target.value.trim() === t) g.textContent = "Não consegui falar com o AniList. Tente de novo daqui a pouco."; }
    }, 450);
  };
  $("#e-busca", d).onkeydown = (e) => { if (e.key === "Enter") e.preventDefault(); };
  let vez = 0;
  d.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return; const s = b.dataset, minha = ++vez;
    if (s.cor) { r.avatar.cor = s.cor; previa(); }
    else if (s.emoji) { r.avatar = { cor: r.avatar.cor, emoji: s.emoji }; previa(); }
    else if (s.e === "personagens") $("#e-busca", d).closest("section").scrollIntoView({ behavior: "smooth" });
    else if (s.e === "inicial") { r.avatar = { cor: r.avatar.cor }; previa(); }
    else if (s.img) {
      r.avatar = { cor: r.avatar.cor, img: { src: s.img, nome: s.nome } }; previa();
      const src = await fetch(s.img, { mode: "cors", referrerPolicy: "no-referrer" }).then((x) => x.blob()).then((x) => miniatura(x, 0.18)).catch(() => s.img);   // sem cópia, fica o endereço
      if (minha === vez || r.avatar.img?.nome === s.nome) { if (r.avatar.img?.nome === s.nome) r.avatar.img.src = src; }
    }
    else if (s.e === "foto") {
      const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
      i.onchange = async () => { try { r.avatar = { cor: r.avatar.cor, img: { src: await miniatura(i.files[0], 0.4), nome: "Sua foto" } }; previa(); } catch { aviso("Não consegui abrir essa imagem."); } };
      i.click();
    }
    else if (s.e === "excluir") { $("footer", d).innerHTML = `<p>Excluir ${esc(nomeDe(p))}? A lista e o progresso deste perfil serão apagados.</p><button type="button" class="botao" data-e="confirmar">Excluir de vez</button><button type="button" class="botao discreto" data-e="manter">Manter</button>`; $("[data-e=manter]", d).focus(); }
    else if (s.e === "manter") { d.close(); }
    else if (s.e === "confirmar") { const era = p.id === perfis.atual; excluirPerfil(p.id); if (era && !obrigatorio) lembrar(); d.close(); botao(); if (era) avisar(true); escolher(obrigatorio); }
    else if (s.e === "fechar") d.close();
  };
  $("form", d).onsubmit = (e) => {
    e.preventDefault(); r.nome = r.nome.trim(); if (!r.nome) return $("[name=nome]", d).focus();
    if (novo) { if (!criarPerfil(r)) return aviso("Não há espaço no navegador para mais um perfil."); }
    else { const antes = { ...p }; Object.assign(p, r); if (!salvarPerfis()) { Object.assign(p, antes); return aviso("Não há espaço no navegador para essa imagem."); } }
    d.close(); botao(); if ($("#quem").open) escolher(obrigatorio);
  };
  d.showModal(); previa(); populares();
  if (novo || !r.nome) $("[name=nome]", d).focus();
}

async function buscarAniList(q) {
  const query = `query($q:String){c:Page(perPage:24){characters(search:$q,sort:[SEARCH_MATCH,FAVOURITES_DESC]){name{full} image{large}}} m:Page(perPage:1){media(search:$q,type:ANIME,isAdult:false,sort:[SEARCH_MATCH,POPULARITY_DESC]){title{romaji english} characters(sort:[ROLE,FAVOURITES_DESC],perPage:20){nodes{name{full} image{large}}}}}}`;
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { q } }) });
  if (!r.ok) throw new Error(r.status);
  const { data } = await r.json(), limpo = (l) => (l || []).filter((c) => c.image?.large && !/default\.(jpg|png)$/.test(c.image.large)).map((c) => ({ u: c.image.large, n: c.name.full || "" }));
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
