/* Faz o site abrir sem internet, com as imagens das fichas.
   Arquivos do site: rede primeiro (sempre a versão nova), cópia guardada se não houver rede ou se ela travar.
   Imagens do TMDB: cópia guardada primeiro. Quem baixa todas de uma vez é o js/imagens.js.
   "quadro/…" são as fotos tiradas dos próprios vídeos (js/quadros.js); esse endereço não existe na internet. */
importScripts("js/guarda.js");
const ARQUIVOS = ["./", "css/estilo.css", "manifest.json", "favicon.svg", "assets/fonts/gabarito.woff2", "assets/icon-192.png", "apple-touch-icon.png", "dados/personagens.json",
  ...["app", "util", "banco", "nomes", "legendas", "pasta", "tmdb", "biblioteca", "telas", "player", "perfis", "guarda", "imagens", "quadros", "mudar", "conversa", "faixas", "previa", "pacote", "tablet", "traduzir", "tradutor", "casar", "titulo", "batismo", "exibido", "tvmaze", "sincronia", "baixar", "servico", "opensubtitles", "ouvir"].map((x) => `js/${x}.js`)];
const caminho = (a) => new URL(a, self.registration.scope).pathname, INICIO = () => caminho("./");

async function guardarSite(soFalta) {
  const tem = new Set(soFalta ? await guarda.chaves("site") : []);
  await Promise.all(ARQUIVOS.filter((a) => !tem.has(caminho(a))).map(async (a) => {
    const r = await fetch(caminho(a), { cache: "no-cache" });
    if (!r.ok) throw new Error(a + " " + r.status);
    await guarda.gravar("site", caminho(a), r);
  }));
}
self.addEventListener("install", (e) => e.waitUntil(guardarSite().then(() => self.skipWaiting())));
// só apaga os caches da versão antiga deste site; os outros apps dividem o mesmo espaço
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("mendes-mtv-")).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "conferir") e.waitUntil(guardarSite(true).catch(() => {})); });

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  // o fetch() da página (js/imagens.js) vai direto à rede; aqui só entram as <img>
  if (u.hostname === "image.tmdb.org") { if (r.destination === "image") e.respondWith(imagem(e, r)); return; }
  if (u.hostname === "s4.anilist.co" && (location.protocol === "app:" || location.hostname === "appassets.androidplatform.net")) { if (r.destination === "image") e.respondWith(imagem(e, r)); return; }   // só no programa e no aplicativo do tablet
  if (u.origin === location.origin && u.pathname.startsWith(caminho("midia/"))) return;     // vídeos do HD, no programa de computador
  if (u.origin === location.origin && u.pathname.startsWith(caminho("quadro/"))) return e.respondWith(guarda.ler("imagens", u.pathname.slice(INICIO().length)).then((x) => guarda.resposta(x) || Response.error(), () => Response.error()));
  if (u.origin === location.origin && u.pathname.startsWith(INICIO())) e.respondWith(site(e, r, r.mode === "navigate" ? INICIO() : u.pathname));
});
async function imagem(e, r) {
  const k = guarda.chaveImagem(r.url), g = guarda.resposta(await guarda.ler("imagens", k).catch(() => null));
  if (g) return g;
  try {
    const n = await fetch(r.url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
    if (n.ok && !k.startsWith("w92/")) e.waitUntil(guarda.gravar("imagens", k, n.clone()).catch(() => {}));
    return n;
  } catch { return Response.error(); }
}
async function site(e, r, k) {
  const copia = async () => guarda.resposta(await guarda.ler("site", k).catch(() => null));
  const rede = fetch(r.mode === "navigate" ? r.url : r, { cache: "no-cache" }).then((n) => {
    if (n.ok) e.waitUntil(guarda.gravar("site", k, n.clone()).catch(() => {}));
    return n;
  });
  rede.catch(() => {});
  const demora = new Promise((ok) => setTimeout(ok, 4000)).then(copia);     // Wi-Fi ligado, mas sem internet
  try { return (await Promise.race([rede, demora])) || (await rede); }
  catch (x) { const g = await copia(); if (g) return g; throw x; }
}
