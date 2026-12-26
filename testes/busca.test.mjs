import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { identificar } = await import("../js/tmdb.js");
const { imagensDe } = await import("../js/imagens.js");

const tmdb = (dados) => { const rotas = []; globalThis.fetch = async (u) => { const p = new URL(u).pathname; rotas.push(p); return new Response(JSON.stringify({ results: dados[p.split("/").pop()] || [] })); }; return rotas; };
const trapalhoes = { id: 31581, name: "Os Trapalhões", original_name: "Os Trapalhões", first_air_date: "1977-03-13", poster_path: "/x.jpg" };

test("nome não achado em filmes é procurado em séries", async () => {
  tmdb({ tv: [trapalhoes] });
  assert.deepEqual(await identificar("filme", { titulo: "The Bunglers", ano: null }), { id: 31581, tipo: "serie" });
});
test("nome não achado em séries é procurado em filmes", async () => {
  tmdb({ movie: [{ id: 603, title: "Matrix", original_title: "The Matrix", release_date: "1999-03-31" }] });
  assert.deepEqual(await identificar("serie", { titulo: "The Matrix", ano: null }), { id: 603, tipo: "filme" });
});
test("achou no tipo certo: não procura no outro", async () => {
  const rotas = tmdb({ tv: [trapalhoes], movie: [{ id: 1, title: "The Bunglers" }] });
  assert.deepEqual(await identificar("serie", { titulo: "The Bunglers", ano: null }), { id: 31581, tipo: "serie" });
  assert.ok(rotas.every((r) => r.endsWith("/tv")));
});
test("lista de imagens: sem repetir, capas primeiro, só episódios que existem no HD", () => {
  const l = imagensDe([{ tipo: "serie", ficha: { en: { poster: "/a.jpg", logo: "" }, pt: { poster: "/a.jpg", logo: "/l.png" }, fundo: "/f.jpg", elenco: [{ foto: "/e.jpg" }, { foto: "" }] }, videos: [{ foto: "/s1.jpg" }, { foto: "" }] }, { tipo: "filme", ficha: null, videos: [] }]);
  assert.deepEqual(l.map((u) => u.replace("https://image.tmdb.org/t/p", "")), ["/w500/a.jpg", "/w500/l.png", "/w1280/f.jpg", "/w300/s1.jpg", "/w185/e.jpg"]);
});
test("coleção: ordem de lançamento, sem o que ainda não saiu", async () => {
  const p = (id, d, title) => ({ id, release_date: d, title, original_title: title });
  globalThis.fetch = async (u) => { const pt = new URL(u).searchParams.get("language") === "pt-BR"; return new Response(JSON.stringify({ name: pt ? "De Volta para o Futuro: Coleção" : "Back to the Future Collection", parts: [p(3, "1990-05-25", "C"), p(1, "1985-07-03", pt ? "A pt" : "A"), p(9, "", "X"), p(8, "2999-01-01", "Y"), p(2, "1989-11-22", "B")] })); };
  const { colecao } = await import("../js/tmdb.js"), c = await colecao(264);
  assert.deepEqual([c.pt, c.en, c.partes.map((x) => x.id), c.partes[0].pt.titulo, c.partes[0].en.titulo], ["De Volta para o Futuro", "Back to the Future", [1, 2, 3], "A pt", "A"]);
});
test("Chaves: vale o nome em português, e a série mais conhecida entre as de mesmo nome", async () => {
  tmdb({ tv: [{ id: 9, name: "Chaves", original_name: "Chaves", poster_path: "/x.jpg", vote_count: 0 }, { id: 47, name: "Chaves", original_name: "El Chavo del Ocho", poster_path: "/x.jpg", vote_count: 1500 }], movie: [{ id: 5, title: "Chaves da Liberdade", original_title: "Keys", poster_path: "/x.jpg" }] });
  assert.deepEqual(await identificar("serie", { titulo: "Chaves", ano: null }), { id: 47, tipo: "serie" });
  assert.deepEqual(await identificar("filme", { titulo: "Chaves", ano: null }), { id: 47, tipo: "serie" });
});
test("capas: as brasileiras primeiro", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ posters: [{ iso_639_1: "es", file_path: "/es.jpg" }, { iso_639_1: null, file_path: "/n.jpg" }, { iso_639_1: "pt", iso_3166_1: "PT", file_path: "/pt.jpg" }, { iso_639_1: "pt", iso_3166_1: "BR", file_path: "/br.jpg" }, { iso_639_1: "en", file_path: "/en.jpg" }] }));
  const { capas } = await import("../js/tmdb.js"); assert.deepEqual(await capas("serie", 47, "es"), ["/br.jpg", "/pt.jpg", "/en.jpg", "/es.jpg", "/n.jpg"]);
});
test("logos: todas as línguas, SVG vira PNG, brasileiros primeiro", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ logos: [{ iso_639_1: "ja", file_path: "/ja.svg" }, { iso_639_1: "pt", iso_3166_1: "PT", file_path: "/pt.png" }, { iso_639_1: "pt", iso_3166_1: "BR", file_path: "/br.png" }, { iso_639_1: null, file_path: "/n.png" }] }));
  const { logos } = await import("../js/tmdb.js"); assert.deepEqual(await logos("serie", 12971), [{ c: "/br.png", l: "pt" }, { c: "/ja.png", l: "ja" }, { c: "/pt.png", l: "pt" }, { c: "/n.png", l: "" }]);
});
