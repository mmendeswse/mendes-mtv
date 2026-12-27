import test from "node:test"; import assert from "node:assert/strict";
import { alinharTemporada, corrida, emLinha, noOutroGuia, partir, generico } from "../js/casar.js";
// Liga da Justiça, temporada 1: o TMDB junta as três partes do primeiro episódio e conta 24; os arquivos e o TVmaze contam 26
const PARES = [["In Blackest Night", "Na Noite Mais Escura"], ["The Enemy Below", "Inimigo Submarino"], ["Paradise Lost", "Paraíso Perdido"], ["War World", "Planeta Arena"], ["The Brave and the Bold", "Corajosos e Ousados"], ["Fury", "Fúria"], ["Legends", "Lendas"], ["Injustice for All", "Injustiça Para Todos"], ["A Knight of Shadows", "Um Cavaleiro das Sombras"], ["Metamorphosis", "Metamorfose"]];
const ing = [1, 2, 3].map((p) => `Secret Origins (${p})`), tmdb = { 1: { en: { titulo: "Secret Origins" }, pt: { titulo: "Origens secretas" } } }; let n = 2;
for (const [en, pt] of PARES) for (const p of [1, 2]) { ing.push(`${en} (${p})`); tmdb[n++] = { en: { titulo: `${en} (${p})` }, pt: { titulo: `${pt} - Parte ${p}` } }; }
for (const p of [1, 2, 3]) { ing.push(`The Savage Time (${p})`); tmdb[n++] = { en: { titulo: `The Savage Time (${p})` }, pt: { titulo: `Nos Tempos de Savage - Parte ${p}` } }; }
const maze = Object.fromEntries(ing.map((t, i) => [i + 1, { en: { titulo: t, sinopse: "x" } }]));
const certo = (r) => { for (let e = 1; e <= 26; e++) assert.deepEqual(r.get(e), e < 4 ? { n: 1, parte: e } : { n: e - 2, parte: 0 }, "E" + e); };

test("a contagem do arquivo é outra: vale o nome", () => {
  assert.equal(Object.keys(tmdb).length, 24); certo(alinharTemporada(ing.map((nome, i) => ({ e: i + 1, nome })), tmdb));
  certo(alinharTemporada(ing.map((t, i) => ({ e: i + 1, nome: t.replace(/ \((\d)\)$/, " Part $1") })), tmdb));
});
test("arquivo sem nome segue os vizinhos; sem nome nenhum, usa a contagem do outro guia", () => {
  certo(alinharTemporada(ing.map((t, i) => ({ e: i + 1, nome: [8, 9, 24, 25].includes(i) ? "" : t })), tmdb));
  certo(alinharTemporada(ing.map((t, i) => ({ e: i + 1, nome: "" })), tmdb, maze));
});
test("na contagem comum nada muda", () => {
  const eps = { 1: { en: { titulo: "Pilot" }, pt: { titulo: "Piloto" } }, 2: { en: { titulo: "Episode 2" }, pt: { titulo: "Episódio 2" } }, 3: { en: { titulo: "Pilot" }, pt: { titulo: "Outro" } } };
  const r = alinharTemporada([{ e: 1, nome: "" }, { e: 2, nome: "WEB-DL qualquer" }, { e: 3, nome: "Pilot" }, { e: 4, nome: "Novo" }], eps);
  assert.deepEqual([...r].sort((a, b) => a[0] - b[0]).map(([e, x]) => [e, x.n]), [[1, 1], [2, 2], [3, 3], [4, null]]);
  assert.equal(alinharTemporada([{ e: 1, nome: "x" }], undefined).get(1).n, null);
});
test("o outro guia: pelo nome, ou pelo número só quando a contagem é a mesma", () => {
  assert.equal(noOutroGuia({ e: 25, nome: "The Savage Time (2)" }, null, tmdb, maze), 25);
  assert.equal(noOutroGuia({ e: 5, nome: "" }, tmdb[5], tmdb, maze), 7);
  assert.equal(noOutroGuia({ e: 5, nome: "Nome que ninguém tem" }, {}, tmdb, maze), null);
  assert.equal(noOutroGuia({ e: 26, nome: "" }, null, tmdb, maze), 26);
  assert.equal(noOutroGuia({ e: 1, nome: "" }, null, {}, undefined), null);
});
test("partes e nomes genéricos", () => {
  assert.deepEqual(partir("The Savage Time - Part II"), { base: "the savage time", parte: 2 }); assert.deepEqual(partir("Apollo 13"), { base: "apollo 13", parte: 0 });
  assert.ok(generico("Episódio 3")); assert.ok(!generico("O episódio 3 e meio"));
});
test("numeração corrida: a lista inteira vira uma só", () => {
  const n = (k) => Object.fromEntries(Array.from({ length: k }, (_, i) => [i + 1, { v: k * 100 + i + 1 }])), l = emLinha({ 0: n(5), 1: n(39), 2: n(35), 3: n(33) });
  assert.equal(Object.keys(l).length, 107); assert.equal(l[39].v, 3939); assert.equal(l[40].v, 3501); assert.equal(l[107].v, 3333);
  assert.deepEqual(Object.keys(emLinha({ 1: { 1: 1, 2: 1 }, 2: { 3: 1, 4: 1 } })), ["1", "2", "3", "4"]);
  assert.ok(corrida([1], [1, 120], 39)); assert.ok(corrida([0, 1], [291], 39));
  assert.ok(!corrida([1], [26], 24)); assert.ok(!corrida([1, 2], [120], 39)); assert.ok(!corrida([1], [3], 0));
});
