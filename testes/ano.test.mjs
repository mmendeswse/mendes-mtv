import test from "node:test"; import assert from "node:assert/strict";
import { anoDosNomes, temporadaDoAno } from "../js/casar.js"; import { pelaData } from "../js/exibido.js";
const n = (...l) => l.map((nome, i) => ({ e: i + 1, nome })), T = { 1: 1977, 5: 1981, 7: 1983, 12: 1988, 16: 1992, 18: 1995 };
test("o ano nos arquivos diz qual é a temporada do guia", () => {
  assert.equal(anoDosNomes(n("1988", "1988")), 1988); assert.equal(anoDosNomes(n("(1988)")), 1988); for (const l of [n("1988", "1989"), n("1988", ""), n("Piloto"), []]) assert.equal(anoDosNomes(l), 0);
  assert.deepEqual([[1, 1988], [5, 1992], [7, 1995], [1, 1977], [1, 2001]].map(([t, a]) => temporadaDoAno(T, t, a)), [12, 16, 18, 1, 1]);
  assert.equal(temporadaDoAno({ 1: 2000, 2: 2001, 3: 2001 }, 1, 2001), 1);
});
test("sem descrição em nenhum guia, a data em que passou", () => {
  assert.equal(pelaData("1995-05-28").titulo, "Episódio de 28 de maio de 1995"); assert.equal(pelaData("1995-05-28", "en").titulo, "Episode of May 28, 1995"); for (const x of ["", undefined, "1977", "1977-99-99"]) assert.equal(pelaData(x), null);
});
