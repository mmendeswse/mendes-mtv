/* Roda nas duas janelas escondidas de mudanca.cjs: uma envia o que está guardado, a outra recebe e junta com o que já tem. */
import * as banco from "/js/banco.js";
import "/js/guarda.js";
const { guarda } = globalThis, { ajustes } = banco;

/** Quão nova é a ficha; com a lista de logos vale mais que a mesma ficha sem ela. */
const idade = (f) => (f.id === null ? 0 : (f.em || 0) + (f.logos ? 1 : 0));
const receber = {
  tem: async () => ({ pasta: !!(await banco.ler("pasta")), fichas: new Map([...(await banco.lerFichas())].map(([k, f]) => [k, idade(f)])), imagens: new Set(await guarda.chaves("imagens")) }),
  perfis: async ({ texto, chave }) => { banco.importar(texto); if (!ajustes.chave && chave) { ajustes.chave = chave; banco.salvarAjustes(); } },
  geral: ({ k, v }) => banco.gravar(k, v),
  ficha: ({ k, v }) => banco.gravarFicha(k, v),
  imagem: ({ k, v }) => (v.dados ? guarda.gravar("imagens", k, new Response(v.dados, { headers: { "content-type": v.tipo } })) : guarda.semImagem(k))
};
async function enviar(porta) {
  const pedir = (faz, x) => new Promise((ok, erro) => { porta.onmessage = (e) => (e.data.erro ? erro(new Error(e.data.erro)) : ok(e.data.r)); porta.postMessage({ faz, x }); });
  const la = await pedir("tem");
  await pedir("perfis", { texto: banco.exportar(), chave: ajustes.chave });
  if (!la.pasta) for (const k of ["pasta", "indice"]) { const v = await banco.ler(k); if (v) await pedir("geral", { k, v }); }
  for (const [k, v] of await banco.lerFichas()) if (!la.fichas.has(k) || (v.id !== null && idade(v) > la.fichas.get(k))) await pedir("ficha", { k, v });
  const faltam = (await guarda.chaves("imagens")).filter((k) => !la.imagens.has(k)); let feito = 0;
  for (const k of faltam) { await pedir("imagem", { k, v: await guarda.ler("imagens", k) }); if (++feito % 20 === 0) andou({ feito, total: faltam.length }); }
}
const andou = (x) => postMessage({ andou: x }, "*");
addEventListener("message", async (e) => {
  const porta = e.ports[0]; if (!porta) return;
  if (e.data === "recebe") porta.onmessage = async (m) => { try { porta.postMessage({ r: await receber[m.data.faz](m.data.x) }); } catch (x) { porta.postMessage({ erro: String(x?.message || x) }); } };
  if (e.data === "envia") try { await enviar(porta); andou({ fim: true }); } catch (x) { andou({ erro: String(x?.message || x) }); }
});
postMessage("pronta", "*");
