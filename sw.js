/* Deixa o site abrir sem internet e guarda as capas já vistas.
   Arquivos do site: rede primeiro (sempre a versão nova), cópia guardada se não houver rede.
   Capas do TMDB: cópia guardada primeiro. Os caches têm o prefixo "mendes-mtv-" porque os outros
   apps do mesmo endereço github.io dividem o mesmo espaço: nunca apague os que não são daqui. */
const SITE = "mendes-mtv-site-v1", CAPAS = "mendes-mtv-capas";
const ARQUIVOS = ["./", "css/estilo.css", "manifest.json", "favicon.svg", "assets/fonts/gabarito.woff2", "assets/icon-192.png", "apple-touch-icon.png", "dados/personagens.json",
  ...["app", "util", "banco", "nomes", "legendas", "pasta", "tmdb", "biblioteca", "telas", "player", "perfis"].map((x) => `js/${x}.js`)];

self.addEventListener("install", (e) => e.waitUntil(caches.open(SITE).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: "no-cache" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("mendes-mtv-") && k !== SITE && k !== CAPAS).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  if (u.hostname === "image.tmdb.org") return e.respondWith(capa(r));
  if (u.origin === location.origin) e.respondWith(site(r));
});
async function capa(r) {
  const c = await caches.open(CAPAS), g = await c.match(r.url);
  if (g) return g;
  try {
    const n = await fetch(r.url, { mode: "cors", credentials: "omit" });
    if (n.ok) c.put(r.url, n.clone()).catch(() => {});
    return n;
  } catch { return fetch(r); }
}
async function site(r) {
  const c = await caches.open(SITE), pagina = r.mode === "navigate";
  try {
    const n = await fetch(pagina ? r.url : r, { cache: "no-cache" });
    if (n.ok) c.put(pagina ? "./" : r, n.clone()).catch(() => {});
    return n;
  } catch (x) { const g = await c.match(pagina ? "./" : r, { ignoreSearch: true }); if (g) return g; throw x; }
}
