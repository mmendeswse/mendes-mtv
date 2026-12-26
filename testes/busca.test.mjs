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
