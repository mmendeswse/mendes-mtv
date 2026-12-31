export const VERSAO = "1.3.13";
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const relogio = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
export const duracao = (min) => (!min ? "" : min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? " " + (min % 60) + "min" : ""}` : `${min}min`);
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

let tempo;
export function aviso(texto, ms = 4500) {
  const a = $("#aviso"); a.textContent = texto; a.classList.add("aberto");
  // um <dialog> aberto fica por cima de tudo: o aviso vai para dentro dele
  (document.fullscreenElement || $("dialog[open]") || document.body).append(a);
  clearTimeout(tempo); tempo = setTimeout(() => a.classList.remove("aberto"), ms);
}
export function baixar(nome, conteudo, tipo) {
  if (globalThis.mendes?.salvar) return mendes.salvar(nome, conteudo).then((ok) => ok && aviso("Guardado."), () => aviso("Não consegui guardar o arquivo."));
  const u = URL.createObjectURL(new Blob([conteudo], { type: tipo })), a = document.createElement("a");
  a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}

const ICONES = {
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none"/>', pausa: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500h0"/>', mais: '<path d="M12 5v14M5 12h14"/>', certo: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', busca: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  voltar: '<path d="M19 12H5m6-6-6 6 6 6"/>', fechar: '<path d="m6 6 12 12M18 6 6 18"/>', esq: '<path d="m15 5-7 7 7 7"/>', dir: '<path d="m9 5 7 7-7 7"/>',
  pasta: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', som: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.500z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mudo: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z"/><path d="m16 9.5 5 5m0-5-5 5"/>', tela: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  legenda: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 11h4m3 0h3M7 15h7m3 0h0"/>', prox: '<path d="M5 5v14l10-7zM18 5v14"/>', janela: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 12h6v4h-6z" fill="currentColor"/>',
  re: '<path d="M4 12a8 8 0 1 0 2.5-5.800M4 4v4.500h4.5"/>', av: '<path d="M20 12a8 8 0 1 1-2.5-5.800M20 4v4.500h-4.5"/>', fora: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', olho: '<path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', ordem: '<path d="M7 5v14m0 0-3-3m3 3 3-3M13 7h7M13 12h5M13 17h3"/>', copiar: '<rect x="8" y="8" width="12" height="12" rx="2.500"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', lapis: '<path d="m4 20 1-4L16 5l3 3L8 19zM14 7l3 3"/>'
};
export const icone = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;
