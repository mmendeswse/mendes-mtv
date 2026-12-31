import test from "node:test"; import assert from "node:assert/strict";
import { anoDosNomes, temporadaDoAno } from "../js/casar.js"; import { geral } from "../js/exibido.js";
const n = (...l) => l.map((nome, i) => ({ e: i + 1, nome })), T = { 1: 1977, 5: 1981, 7: 1983, 12: 1988, 16: 1992, 18: 1995 };
test("o ano nos arquivos diz qual é a temporada do guia", () => {
  assert.equal(anoDosNomes(n("1988", "1988")), 1988); assert.equal(anoDosNomes(n("(1988)")), 1988); for (const l of [n("1988", "1989"), n("1988", ""), n("Piloto"), []]) assert.equal(anoDosNomes(l), 0);
  assert.deepEqual([[1, 1988], [5, 1992], [7, 1995], [1, 1977], [1, 2001]].map(([t, a]) => temporadaDoAno(T, t, a)), [12, 16, 18, 1, 1]);
  assert.equal(temporadaDoAno({ 1: 2000, 2: 2001, 3: 2001 }, 1, 2001), 1);
});
test("sem descrição em nenhum guia, uma geral, só com o que se sabe", () => {
  const x = { sobre: "As aventuras do quarteto", serie: "Os Trapalhões", temporada: 1, episodio: 11 };
  assert.deepEqual(geral({ ...x, ano: "1988" }), { titulo: "", sinopse: "As aventuras do quarteto. Episódio de 1988." });
  assert.deepEqual(geral({ ...x, ano: "1995", data: "1995-05-28" }), { titulo: "Episódio de 28 de maio de 1995", sinopse: "As aventuras do quarteto. Episódio exibido em 28 de maio de 1995." });
  assert.equal(geral({ ...x, data: "1995-05-28" }, "en").titulo, "Episode of May 28, 1995"); assert.equal(geral({ ...x, sobre: "", data: "1977-99-99" }).sinopse, "Episódio 11 da temporada 1 de Os Trapalhões.");
  assert.equal(geral({ ...x }).sinopse, "As aventuras do quarteto."); assert.ok(geral({ ...x, sobre: "Uma frase curta que abre a sinopse da série. " + "Outra bem comprida ".repeat(30) }).sinopse.length < 60);
});
