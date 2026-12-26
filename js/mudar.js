/* Só no programa de computador: colocar o programa no HD e copiar os vídeos do HD para o computador. Quem copia é o computador/mudanca.cjs. */
import { $, esc } from "./util.js";
import { pc } from "./pasta.js";
import * as bib from "./biblioteca.js";
import { abrirLevar } from "./tablet.js";

const RECADO = "mendes-mtv:mudanca";
export const M = { agora: "", texto: "" };           // agora: "hd", "aqui" ou "dados"
let avisar = () => {}, lugar = null;
export const aoMudar = (f) => { avisar = f; };

export const gb = (n) => (n >= 1e9 ? `${(n / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} GB` : `${Math.max(1, Math.round(n / 1e6)).toLocaleString("pt-BR")} MB`);
const ERROS = {
  semhd: "Não encontrei a pasta dos vídeos. O HD está conectado?", mesma: "Essa é a pasta de onde os vídeos seriam copiados. Escolha outra, no computador.",
  aberto: "O Windows não deixou gravar. Se o programa do HD estiver aberto, feche e tente de novo.", espaco: "O espaço acabou no meio da cópia. Libere espaço e tente de novo: ela continua de onde parou.",
  fat32: "Este cartão está em FAT32, que não aceita vídeos de mais de 4 GB. Formate o cartão como exFAT (isso apaga o que há nele) e tente de novo.",
  outro: "Não consegui terminar. Confira se o HD está conectado e tente de novo: a cópia continua de onde parou."
};
export const falha = (r) => (r.falta ? `Não cabe. A cópia precisa de ${gb(r.precisa)} e há ${gb(r.livre)} livres. Libere mais ${gb(r.falta)} ou escolha outro lugar.` : r.parou ? "Cópia parada. Para continuar, é só começar de novo." : ERROS[r.erro] || ERROS.outro);

pc?.aoMudar?.((x) => {
  M.texto = x.etapa === "contando" ? "Conferindo os vídeos e o espaço livre…" : x.etapa === "dados" ? `Levando capas, perfis e onde parou${x.total ? `: ${x.feito} de ${x.total}` : "…"}` : `${x.etapa === "programa" ? "Copiando o programa" : "Copiando os vídeos"}: ${gb(x.feito)} de ${gb(x.total)}`;
  M.parte = x.total ? x.feito / x.total : 0; M.nome = x.etapa === "midias" ? x.nome : ""; avisar();
});
export async function fazer(qual, f) {
  if (M.agora) return null;
  M.agora = qual; M.parar = false; M.texto = "Começando…"; M.parte = 0; M.nome = ""; M.recado = ""; mostrar(); avisar();
  try { return await f(); } catch (e) { console.warn(e); return { erro: "outro" }; }
  finally { M.agora = ""; M.texto = ""; lugar = null; avisar(); }
}
const recarregar = (texto) => { sessionStorage.setItem(RECADO, texto); location.reload(); };
export async function levarParaHD() {
  const r = await fazer("hd", pc.levarParaHD); if (!r) return;
  M.recado = r.ok ? `Pronto. O programa está no HD, em ${r.onde}. Lá, abra o “Mendes MTV”. Feche este programa antes.` : falha(r); mostrar();
}
export async function copiarMidias() {
  const r = await fazer("aqui", pc.copiarMidias); if (!r || r.cancelou) return mostrar();
  if (!r.ok) { M.recado = falha(r); return mostrar(); }
  await bib.usarPasta({ name: r.nome, pc: true }).catch(console.warn);
  recarregar(`Pronto. Os vídeos estão em ${r.onde}, e o programa já lê de lá. O HD ficou como estava.${r.diferentes ? ` Arquivos que já estavam na pasta com o mesmo nome e outro tamanho não foram trocados: ${r.diferentes}.` : ""}${r.dados ? "" : " Só não consegui trazer os dados do programa do HD."}`);
}
/** Traz perfis, capas e onde parou da cópia que está no HD. */
export async function trazerDados() {
  const r = await fazer("dados", pc.trazerDados); if (!r) return false;
  if (r.ok) { recarregar("Pronto. Os dados do programa do HD foram juntados aos deste computador."); return true; }
  M.recado = falha(r); mostrar(); return false;
}
export const temNoHD = async () => !!pc?.lugar && (await pc.lugar()).noHD;
/** Depois de uma mudança a página recarrega; diz se há um recado para mostrar nos ajustes. */
export function recadoGuardado() { const t = sessionStorage.getItem(RECADO); sessionStorage.removeItem(RECADO); if (t) M.recado = t; return !!t; }

export const secao = () => (pc?.lugar ? `<section id="a-mudar"></section>` : "");
export async function mostrar() {
  const s = $("#a-mudar"); if (!s) return;
  if (M.agora) {
    if (!$("progress", s)) s.innerHTML = `<h3>HD e computador</h3><p id="m-texto" role="status"></p><progress max="1"></progress><p class="ajuda" id="m-nome"></p>${M.agora === "dados" ? "" : `<div class="acoes"><button class="botao" data-mudar="parar">Parar</button></div>`}`;
    $("#m-texto", s).textContent = M.texto; $("#m-nome", s).textContent = M.nome || ""; if (M.parte) $("progress", s).value = M.parte; else $("progress", s).removeAttribute("value"); return;
  }
  const l = lugar ||= await pc.lugar(); if (M.agora || !s.isConnected) return;
  const botao = (q, t) => `<button class="botao" data-mudar="${q}">${t}</button>`;
  s.innerHTML = `<h3>HD e computador</h3>${M.recado ? `<p role="status">${esc(M.recado)}</p>` : ""}
    ${l.portatil ? `<p>Este programa guarda tudo ao lado dele, em ${esc(l.programa)}. Leve a pasta inteira para onde quiser.</p>` : ""}
    ${!l.destino ? "<p>Escolha primeiro a pasta dos vídeos.</p>" : l.junto ? `<p>O programa e os vídeos estão no mesmo disco.</p><div class="acoes">${botao("tablet", "Levar para o tablet")}</div>` : `<div class="acoes">${botao("hd", l.noHD ? "Atualizar o programa do HD" : "Colocar o programa no HD")}${botao("aqui", "Copiar tudo para este computador")}${l.noHD ? botao("dados", "Trazer os dados do HD") + botao("abrir", "Fechar e abrir o do HD") : ""}${botao("tablet", "Levar para o tablet")}</div>
    <p class="ajuda">No HD, o programa fica em ${esc(l.destino)} e abre em qualquer Windows, sem instalar, com capas, perfis, chave do TMDB e onde parou. Copiar para o computador não apaga nada do HD.</p>`}
    ${l.destino ? `<p class="ajuda">Levar para o tablet prepara um cartão de memória com as capas, as informações, os perfis e os vídeos que você escolher, para ver sem internet no <a href="https://github.com/mmendeswse/mendes-mtv/releases/latest/download/MENDES-MTV-Tablet.apk" target="_blank" rel="noopener">aplicativo para tablet Android</a>.</p>` : ""}
    ${l.portatil && l.junto ? `<p class="ajuda">Para ter os vídeos no computador, <a href="https://github.com/mmendeswse/mendes-mtv/releases/latest/download/MENDES-MTV-Instalador.exe" target="_blank" rel="noopener">instale o programa nele</a>, escolha a pasta do HD e use “Copiar tudo para este computador”.</p>` : ""}`;
}
document.addEventListener("click", async (e) => {
  const q = e.target.closest("[data-mudar]")?.dataset.mudar; if (!q) return;
  if (q === "hd") levarParaHD(); else if (q === "aqui") copiarMidias(); else if (q === "dados") trazerDados(); else if (q === "parar") { M.parar = true; pc.pararMudanca(); } else if (q === "tablet") abrirLevar();
  else if (q === "abrir" && !(await pc.abrirDoHD())) { M.recado = ERROS.semhd; lugar = null; mostrar(); }
});
