import test from "node:test"; import assert from "node:assert/strict";
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { emSequencia } = await import("../js/biblioteca.js");
const f = (titulo, c, parte) => ({ titulo, ficha: { colecao: c || null }, colecao: c ? { parte } : null }), nomes = (l) => emSequencia(l).map((x) => x.titulo);
test("filmes da mesma sequência ficam juntos e na ordem", () => {
  assert.deepEqual(nomes([f("Heat"), f("Hellbound: Hellraiser II", 9, 2), f("Hellboy", 7, 1), f("Hellraiser", 9, 1), f("Hellraiser III", 9, 3), f("Her")]), ["Heat", "Hellraiser", "Hellbound: Hellraiser II", "Hellraiser III", "Hellboy", "Her"]);
});
test("sem sequência, a ordem não muda, e a lista de quem chamou fica como estava", () => {
  const l = [f("B"), { titulo: "Dark", ficha: null, colecao: null }, f("A")], c = [f("II", 1, 2), f("I", 1, 1)]; assert.deepEqual(nomes(l), ["B", "Dark", "A"]); emSequencia(c); assert.equal(c[0].titulo, "II"); assert.deepEqual(emSequencia([]), []);
});
