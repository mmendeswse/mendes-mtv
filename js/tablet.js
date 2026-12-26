/* Levar para o tablet: no programa do Windows, prepara o cartão; no aplicativo do tablet, traz do cartão as capas, as informações e os perfis. */
import { $, $$, esc, icone, aviso, plural } from "./util.js";
import * as banco from "./banco.js";
import { pc } from "./pasta.js";
import * as bib from "./biblioteca.js";
import { NOME, montar, indice, receber } from "./pacote.js";
import { M, fazer, falha, gb, mostrar } from "./mudar.js";

const APK = "https://github.com/mmendeswse/mendes-mtv/releases/latest/download/MENDES-MTV-Tablet.apk";
export const convite = `<section><h3>Aplicativo para tablet Android</h3><p>Toca os vídeos de um cartão de memória, em qualquer formato e sem internet, com as mesmas capas e perfis.</p><div class="acoes"><a class="botao" href="${APK}">Baixar o aplicativo</a></div><p class="ajuda">O cartão é preparado no programa do Windows: Ajustes, HD e computador, Levar para o tablet.</p></section>`;

/* ---------- no tablet ---------- */
let veio = null;                                     // data do pacote já trazido
export const secao = () => { if (!pc?.tablet) return ""; ler(); return `<section><h3>Capas e informações do cartão</h3><p id="a-cartao" role="status"></p><p class="ajuda">Para trazer títulos novos, use de novo “Levar para o tablet” no programa do Windows, com o cartão no computador. O ponto em que você parou neste tablet não se perde.</p></section>`; };
async function ler() {
  veio = (await banco.ler("cartao").catch(() => null)) || null;
  const p = $("#a-cartao"); if (p) p.textContent = veio ? `Trazidas do computador em ${new Date(veio).toLocaleDateString("pt-BR")}.` : "Este cartão ainda não trouxe nada do computador.";
}
/** Se o cartão tem um pacote mais novo, traz e recarrega a página. */
export async function conferirPacote() {
  if (!pc?.tablet || M.agora) return false;
  try {
    if (!(await pc.info(NOME))) return false;
    const f = await bib.arquivo(NOME), j = await indice(f); if (!j || (await banco.ler("cartao")) === j.em) return false;
    const r = await fazer("cartao", async () => { await receber(f, j, (x, n) => { M.texto = `Trazendo capas e informações do cartão: ${x} de ${n}`; andou(); }); await banco.gravar("cartao", j.em); return { ok: true }; });
    if (!r?.ok) { aviso("Não consegui trazer todas as capas do cartão. Confira o espaço livre do tablet e abra de novo.", 9000); return false; }
    location.reload(); return true;
  } catch (e) { console.warn(e); return false; }
}
const andou = () => { const t = $("#trabalho"); if (t) { t.hidden = false; t.textContent = M.texto; } };

/* ---------- no Windows ---------- */
let cartao = null, linhas = [];                      // cartao: { onde, livre, aqui: Map, la: Set }
/** Tudo que vai junto com estes vídeos: as outras versões, as legendas e, no DVD, a pasta inteira. */
function arquivosDe(videos) {
  const s = new Set();
  for (const v of videos) {
    for (const a of v.versoes || [v.arquivo]) {
      const dvd = /^(.*\/)?VIDEO_TS\//i.exec(a.caminho)?.[0];
      if (dvd) for (const c of cartao.aqui.keys()) { if (c.startsWith(dvd)) s.add(c); } else s.add(a.caminho);
    }
    for (const l of bib.legendas(v)) s.add(l.caminho);
  }
  return [...s].filter((c) => cartao.aqui.has(c));
}
function fazerLinhas() {
  linhas = [];
  for (const it of bib.B.itens) for (const t of it.tipo === "serie" ? it.temporadas : [null]) {
    const vs = t === null ? it.videos : it.videos.filter((v) => v.temporada === t), arquivos = arquivosDe(vs); if (!arquivos.length) continue;
    const faltam = arquivos.filter((c) => !cartao.la.has(c));
    linhas.push({ titulo: it.titulo, sub: t === null ? it.ano || "" : `${bib.nomeTemporada(t)} · ${plural(vs.length, "episódio", "episódios")}`, busca: it.busca, arquivos, total: faltam.reduce((n, c) => n + cartao.aqui.get(c), 0), la: !faltam.length, sim: false });
  }
}
export async function abrirLevar() {
  const r = await pc.cartao().catch((e) => { console.warn(e); return { erro: "outro" }; }); if (!r) return;
  if (r.erro) { M.recado = falha(r); return mostrar(); }
  cartao = { ...r, aqui: new Map(r.aqui), la: new Set(r.la) }; fazerLinhas();
  const d = $("#levar");
  d.innerHTML = `<header><h2>Levar para o tablet</h2><button class="redondo" data-fechar aria-label="Fechar">${icone("fechar")}</button></header><div class="corpo">
    <p>As capas, as informações e os perfis vão sempre. Marque os vídeos que quer copiar para <b>${esc(cartao.onde)}</b>.</p>
    <div class="l-topo"><input type="search" placeholder="Procurar" aria-label="Procurar título"><button class="botao" data-tudo>Marcar tudo</button></div>
    <div class="l-lista"></div><p class="l-conta" role="status"></p>
    <div class="acoes"><button class="botao forte" data-ir></button><button class="botao" data-fechar>Cancelar</button></div>
    <p class="ajuda">Nada é apagado, nem do HD nem do cartão. Se você mesmo já copiou os vídeos, deixe tudo desmarcado.</p></div>`;
  const vistas = () => { const q = $("input[type=search]", d).value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); return linhas.filter((l) => !q || l.busca.includes(q)); };
  const listar = () => { $(".l-lista", d).innerHTML = vistas().map((l) => `<label><input type="checkbox" data-l="${linhas.indexOf(l)}" ${l.sim || l.la ? "checked" : ""} ${l.la ? "disabled" : ""}><span>${esc(l.titulo)}<small>${esc(l.sub)}</small></span><b>${l.la ? "já está" : gb(l.total)}</b></label>`).join("") || "<p>Nada com esse nome.</p>"; contar(); };
  const contar = () => {
    const l = linhas.filter((x) => x.sim), n = l.reduce((a, x) => a + x.total, 0), falta = n + 300e6 - cartao.livre;
    $(".l-conta", d).textContent = falta > 0 ? `Não cabe: ${gb(n)} escolhidos e ${gb(cartao.livre)} livres. Desmarque ${gb(falta)}.` : `${n ? `${gb(n)} para copiar.` : "Nenhum vídeo marcado."} O cartão tem ${gb(cartao.livre)} livres.`;
    const b = $("[data-ir]", d); b.disabled = falta > 0; b.textContent = n ? "Copiar para o cartão" : "Levar só capas e informações";
    $("[data-tudo]", d).textContent = vistas().every((x) => x.sim || x.la) ? "Desmarcar tudo" : "Marcar tudo";
  };
  d.oninput = (e) => { if (e.target.type === "search") listar(); else { linhas[e.target.dataset.l].sim = e.target.checked; contar(); } };
  $("[data-tudo]", d).onclick = () => { const v = vistas(), sim = !v.every((x) => x.sim || x.la); for (const x of v) if (!x.la) x.sim = sim; listar(); };
  $("[data-ir]", d).onclick = () => { d.close(); levar([...new Set(linhas.filter((x) => x.sim).flatMap((x) => x.arquivos))]); };
  listar(); d.showModal();
}
async function levar(lista) {
  const { onde } = cartao;
  const r = await fazer("tablet", async () => {
    // primeiro as informações, que são pequenas: mesmo que a cópia dos vídeos pare, o cartão já serve
    const p = await pc.pacote("abrir", NOME); if (p.erro) return p;
    try {
      let falhou = null, junto = [], n = 0;
      const soltar = async () => { if (!junto.length) return; const b = new Uint8Array(n); let i = 0; for (const x of junto) { b.set(x, i); i += x.length; } junto = []; n = 0; const g = await pc.pacote("escrever", b); if (g.erro) { falhou = g; throw new Error(g.erro); } };
      try { await montar(async (b) => { if (M.parar) { falhou = { parou: true }; throw new Error("parou"); } junto.push(b); n += b.length; if (n > 2 << 20) await soltar(); }, (x, t) => { M.texto = `Levando capas e informações: ${x} de ${t}`; M.parte = x / t; mostrar(); }); await soltar(); }
      catch (e) { await pc.pacote("desistir"); if (falhou) return falhou; throw e; }
      const f = await pc.pacote("fechar"); if (f.erro) return f;
    } catch (e) { console.warn(e); return { erro: "outro" }; }
    return lista.length ? pc.copiarParaCartao(lista) : { ok: true, copiados: 0 };
  });
  if (!r) return;
  M.recado = r.ok ? `Pronto. ${r.copiados ? `${plural(r.copiados, "arquivo copiado", "arquivos copiados")}. ` : ""}Tire o cartão com segurança e coloque no tablet. No aplicativo, escolha a pasta “${onde.split(/[\\/]/).pop()}”.${r.diferentes ? ` Arquivos com o mesmo nome e outro tamanho não foram trocados: ${r.diferentes}.` : ""}` : falha(r);
  mostrar();
}
document.addEventListener("click", (e) => { if (e.target.closest("#levar [data-fechar]")) $("#levar").close(); });
