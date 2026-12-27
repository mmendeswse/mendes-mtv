/* Worker do js/traduzir.js: carrega o tradutor do Firefox (assets/tradutor) e traduz do inglês para o português neste aparelho. */
const DE = new URL("../assets/tradutor/", self.location);
const FUNCOES = { int8_prepare_a: "int8PrepareAFallback", int8_prepare_b: "int8PrepareBFallback", int8_prepare_b_from_transposed: "int8PrepareBFromTransposedFallback",
  int8_prepare_b_from_quantized_transposed: "int8PrepareBFromQuantizedTransposedFallback", int8_prepare_bias: "int8PrepareBiasFallback",
  int8_multiply_and_add_bias: "int8MultiplyAndAddBiasFallback", int8_select_columns_of_b: "int8SelectColumnsOfBFallback" };
const CONFIG = { "beam-size": 1, normalize: "1.0", "word-penalty": 0, "cpu-threads": 0, "gemm-precision": "int8shiftAlphaAll", "skip-cost": true, alignment: "soft", quiet: true, "quiet-translation": true,
  "max-length-break": 128, "mini-batch-words": 1024, workspace: 128, "max-length-factor": "2.0" };

async function abrir(nome) {
  const r = await fetch(new URL(nome, DE)); if (!r.ok) throw new Error(nome + " " + r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
let pronto;
const preparar = () => pronto ||= (async () => {
  const [wasm, modelo, lexico, vocab] = await Promise.all(["bergamot.wasm.z", "modelo.z", "lexico.z", "vocab.z"].map(abrir));
  const M = await new Promise((ok, erro) => {
    self.Module = {
      instantiateWasm(info, aceitar) {
        const wasm_gemm = Object.fromEntries(Object.entries(FUNCOES).map(([k, f]) => [k, (...a) => self.Module.asm[f](...a)]));
        WebAssembly.instantiate(wasm, { ...info, wasm_gemm }).then(({ instance }) => aceitar(instance)).catch(erro);
        return {};
      },
      onRuntimeInitialized: () => ok(self.Module)
    };
    importScripts(new URL("bergamot.js", DE));
  });
  const memoria = (b, passo) => { const m = new M.AlignedMemory(b.byteLength, passo); m.getByteArrayView().set(new Int8Array(b)); return m; };
  const vs = new M.AlignedMemoryList(); vs.push_back(memoria(vocab, 64));
  const t = new M.TranslationModel(Object.entries(CONFIG).map(([k, v]) => `${k}: ${v}\n`).join(""), memoria(modelo, 256), memoria(lexico, 64), vs, null);
  return { M, t, servico: new M.BlockingService({ cacheSize: 0 }) };
})();
self.onmessage = async (e) => {
  try {
    const { M, t, servico } = await preparar(), ent = new M.VectorString(), ops = new M.VectorResponseOptions();
    for (const x of e.data) { ent.push_back(x); ops.push_back({ alignment: false, html: false, qualityScores: false }); }
    const r = servico.translate(t, ent, ops), l = []; for (let i = 0; i < r.size(); i++) l.push(r.get(i).getTranslatedText());
    r.delete(); ent.delete(); ops.delete(); self.postMessage({ textos: l });
  } catch (x) { self.postMessage({ erro: String(x?.message || x) }); }
};
