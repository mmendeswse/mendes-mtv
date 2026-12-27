import test from "node:test"; import assert from "node:assert/strict";
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ||= { body: { classList: { contains: () => false } } };
const { faltaEm } = await import("../js/traduzir.js");
const ep = (pt, en, ptS = "", enS = "") => ({ pt: { titulo: pt, sinopse: ptS }, en: { titulo: en, sinopse: enS } });
test("pede só o que falta em português", () => {
  assert.deepEqual(faltaEm(ep("Episódio 2", "All the Marbles", "", "Sam returns."), true), { titulo: "All the Marbles", sinopse: "Sam returns." });
  assert.deepEqual(faltaEm(ep("Todas as Fichas", "All the Marbles", "Sam volta.", "Sam returns."), true), {});
  assert.deepEqual(faltaEm(ep("Episódio 2", "Episode 2"), true), {});
  assert.deepEqual(faltaEm(undefined, true), {});
});
test("inglês repetido no campo em português conta como falta; nome próprio e português repetido, não", () => {
  assert.deepEqual(faltaEm(ep("All the Marbles", "All the Marbles", "Sam returns.", "Sam returns."), true), { titulo: "All the Marbles", sinopse: "Sam returns." });
  assert.deepEqual(faltaEm(ep("Ozymandias", "Ozymandias"), true), {});
  assert.deepEqual(faltaEm(ep("A Volta dos Heróis", "A Volta dos Heróis", "Ele não quer voltar.", "Ele não quer voltar."), true), {});
});
test("não traduz duas vezes, nem o nome do filme ou da série", () => {
  assert.deepEqual(faltaEm({ ...ep("Episódio 2", "All the Marbles", "", "Sam returns."), pt2: { titulo: "Todos os mármores", sinopse: "" } }, true), {});
  assert.deepEqual(faltaEm(ep("", "Heat", "", "A thief."), false), { sinopse: "A thief." });
});
