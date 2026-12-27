/* Cópias guardadas no aparelho, para abrir sem internet: os arquivos do site e as imagens das fichas.
   Usado pela página (import) e pelo sw.js (importScripts), por isso não tem "export".
   Fica no IndexedDB, e não no Cache Storage, porque outros apps do mesmo endereço github.io apagam
   os caches que não conhecem quando se atualizam. */
globalThis.guarda = (() => {
  let bd;
  const abrir = () => bd ||= new Promise((ok, erro) => {
    const p = indexedDB.open("mendes-mtv-copias", 1);
    p.onupgradeneeded = () => { p.result.createObjectStore("site"); p.result.createObjectStore("imagens"); };
    p.onsuccess = () => { p.result.onclose = () => { bd = null; }; ok(p.result); };
    p.onerror = () => { bd = null; erro(p.error); };
  });
  const pedir = async (loja, modo, f) => {
    const t = (await abrir()).transaction(loja, modo), r = f(t.objectStore(loja));
    return new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error); });
  };
  return {
    ler: (loja, k) => pedir(loja, "readonly", (s) => s.get(k)),
    chaves: (loja) => pedir(loja, "readonly", (s) => s.getAllKeys()),
    async gravar(loja, k, resposta) {
      const x = { tipo: resposta.headers.get("content-type") || "", dados: await resposta.arrayBuffer() };
      await pedir(loja, "readwrite", (s) => s.put(x, k));
    },
    apagar: (loja, k) => pedir(loja, "readwrite", (s) => s.delete(k)),
    semImagem: (k) => pedir("imagens", "readwrite", (s) => s.put({ vazia: true }, k)),   // o TMDB não tem mais: não insiste
    resposta: (x) => (x?.dados ? new Response(x.dados, { headers: { "content-type": x.tipo } }) : null),
    chaveImagem: (u) => new URL(u).pathname.replace(/^\/t\/p\//, "")
  };
})();
