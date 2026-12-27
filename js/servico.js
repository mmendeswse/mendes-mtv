/* As legendas em português no site: faz no navegador o que o programa faz no computador/principal.cjs. As respostas têm a mesma forma: { ok } ou { erro, mais }. */
import * as banco from "./banco.js";
import * as bib from "./biblioteca.js";
import { gravarAoLado } from "./pasta.js";
import { servico, digital, Falha } from "./opensubtitles.js";
import { VERSAO } from "./util.js";

let conta = null, ultimo = null, ouvindo = null, avisar = () => {};
export const aoOuvir = (f) => { avisar = f; };
const DVD = /\.(vob|ifo|iso)$/i;
/** Chave e senha cifradas com uma chave do próprio navegador, que nem esta página consegue copiar. */
async function lerConta() {
  if (!conta) try { const x = await banco.ler("legendas"); conta = x ? JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, x.k, x.d))) : {}; } catch { conta = {}; }
  return conta;
}
async function guardarConta(c) {
  conta = c;
  try {
    if (!c.chave) { await banco.gravar("legendas", null); return true; }
    const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]), iv = crypto.getRandomValues(new Uint8Array(12));
    await banco.gravar("legendas", { k, iv, d: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(c))) }); return true;
  } catch (e) { console.warn(e); return false; }
}
const S = servico({ pedir: (u, o) => fetch(u, { ...o, credentials: "omit", referrerPolicy: "no-referrer" }), conta: lerConta, versao: VERSAO, navegador: true, digital: (f) => digital(f.size, async (de, n) => new Uint8Array(await f.slice(de, de + n).arrayBuffer())) });
const usadas = async () => (await banco.ler("legendas-usadas").catch(() => null)) || {};
const ouvir = (c, arquivo) => new Promise((ok, erro) => {
  const w = new Worker("js/ouvir.js", { type: "module" }), fim = (f, x) => { w.terminate(); if (ouvindo?.w === w) ouvindo = null; f(x); };
  ouvindo = { w, parar: () => fim(erro, new Falha("parou")) };
  w.onmessage = ({ data: x }) => { if ("parte" in x) avisar({ c, parte: x.parte }); else if (x.erro) { console.warn(x.erro); fim(ok, null); } else fim(ok, x.perfil); };
  w.onerror = (e) => { console.warn(e.message); fim(ok, null); };
  w.postMessage(arquivo);
});
const L = {
  async estado() { const { chave, usuario } = await lerConta(); return { tem: !!chave, usuario: usuario || "" }; },
  async conta({ chave = "", usuario = "", senha = "" }) {
    const antes = await lerConta(), nova = { chave: chave || antes.chave || "", usuario, senha: senha || (usuario === antes.usuario ? antes.senha : "") || "" };
    if (!nova.chave) throw new Falha("semchave"); if (/[^\x21-\x7e]/.test(nova.chave)) throw new Falha("chave"); if (usuario && !nova.senha) throw new Falha("semsenha");
    conta = nova; try { const r = await S.testar(); return { ...r, guardou: await guardarConta(nova) }; } catch (e) { conta = antes; throw e; }
  },
  sair: () => guardarConta({}),
  async buscar(c, perguntas) { const ja = new Set((await usadas())[c]); return (await S.buscar(DVD.test(c) ? null : await bib.arquivo(c), perguntas)).filter((x) => !ja.has(x.id)); },
  baixar: (id) => S.baixar(id),
  async usada(c, id) { const u = await usadas(); (u[c] ||= []).push(id); await banco.gravar("legendas-usadas", u); },
  async voz(c) { if (DVD.test(c)) return null; if (ultimo?.c === c) return ultimo.f; const f = await ouvir(c, await bib.arquivo(c)); if (f) ultimo = { c, f }; return f; },
  gravar: (c, texto) => gravarAoLado(bib.B.pasta, c, texto),
  parar: () => ouvindo?.parar()
};
export async function legendas(o, ...x) {
  try { return { ok: await L[o](...x) }; }
  catch (e) { if (!e.tipo) console.warn(e); return { erro: e.tipo || (e.name === "QuotaExceededError" ? "espaco" : ["NotAllowedError", "NoModificationAllowedError", "InvalidStateError"].includes(e.name) ? "gravar" : "outro"), mais: e.mais }; }
}
