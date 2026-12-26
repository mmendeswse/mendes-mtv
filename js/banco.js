/* Guarda no navegador: a permissão da pasta, a lista de arquivos e as fichas do TMDB (IndexedDB);
   ajustes, progresso e lista pessoal (localStorage). Tudo com o prefixo "mendes-mtv", porque os
   outros apps do mesmo endereço github.io dividem o mesmo armazenamento. */
let bd;
const abrir = () => bd ||= new Promise((ok, erro) => {
  const p = indexedDB.open("mendes-mtv", 1);
  p.onupgradeneeded = () => { p.result.createObjectStore("geral"); p.result.createObjectStore("fichas"); };
  p.onsuccess = () => ok(p.result); p.onerror = () => erro(p.error);
});
const pedir = async (loja, modo, f) => { const t = (await abrir()).transaction(loja, modo), r = f(t.objectStore(loja)); return new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error); }); };
export const ler = (k) => pedir("geral", "readonly", (s) => s.get(k));
export const gravar = (k, v) => pedir("geral", "readwrite", (s) => s.put(v, k));
export const gravarFicha = (k, v) => pedir("fichas", "readwrite", (s) => s.put(v, k));
export async function lerFichas() {
  const t = (await abrir()).transaction("fichas", "readonly").objectStore("fichas"), a = t.getAllKeys(), b = t.getAll();
  await new Promise((ok, erro) => { b.onsuccess = ok; b.onerror = () => erro(b.error); });
  return new Map(a.result.map((k, i) => [k, b.result[i]]));
}

const P = "mendes-mtv:";
const lerLS = (k, padrao) => { try { return { ...padrao, ...JSON.parse(localStorage.getItem(P + k) || "{}") }; } catch { return { ...padrao }; } };
export const ajustes = lerLS("ajustes", { chave: "", titulos: "en", sinopses: "pt", caminho: "", proximo: true, legenda: "pt", tamanhoLegenda: 100, volume: 1 });
export const progresso = lerLS("progresso", {});
export const lista = lerLS("lista", {});
export const correcoes = lerLS("correcoes", {});     // grupo → id certo no TMDB
const salvar = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { console.warn(e); } };
export const salvarAjustes = () => salvar("ajustes", ajustes);
export const salvarProgresso = () => salvar("progresso", progresso);
export const salvarLista = () => salvar("lista", lista);
export const salvarCorrecoes = () => salvar("correcoes", correcoes);

export function exportar() {
  const { chave, volume, ...a } = ajustes;            // a chave do TMDB não vai no arquivo
  return JSON.stringify({ app: "mendes-mtv", versao: 1, data: new Date().toISOString(), ajustes: a, progresso, lista, correcoes }, null, 1);
}
const objeto = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
export function importar(texto) {
  const d = JSON.parse(texto);
  if (d?.app !== "mendes-mtv") throw new Error("não é um backup do MENDES MTV");
  const { chave, ...a } = objeto(d.ajustes);
  for (const k of Object.keys(a)) if (k in ajustes && typeof a[k] === typeof ajustes[k]) ajustes[k] = a[k];
  // junta: em cada item vale o registro mais recente
  for (const [k, v] of Object.entries(objeto(d.progresso))) if (v && typeof v === "object" && (!progresso[k] || (progresso[k].q || 0) < (v.q || 0))) progresso[k] = { t: +v.t || 0, d: +v.d || 0, v: !!v.v, q: +v.q || 0 };
  for (const [k, v] of Object.entries(objeto(d.lista))) lista[k] ||= +v || Date.now();
  for (const [k, v] of Object.entries(objeto(d.correcoes))) if (+v) correcoes[k] = +v;
  salvarAjustes(); salvarProgresso(); salvarLista(); salvarCorrecoes();
}
