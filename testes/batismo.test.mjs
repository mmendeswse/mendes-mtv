import test from "node:test"; import assert from "node:assert/strict";
import { batizar } from "../js/batismo.js";
test("um nome por episódio, sem repetir, em todas as temporadas", () => {
  for (const comedia of [true, false]) {
    const usados = new Set(["Piloto"]), l = []; for (let t = 1; t <= 7; t++) for (let e = 1; e <= 41; e++) l.push(batizar({ descricao: "", temporada: t, episodio: e, comedia }, usados));
    assert.equal(new Set(l).size, 287); assert.ok(l.every((x) => x.length <= 45 && !/\d|Episódio/.test(x)));
  }
});
test("com descrição, o nome é do assunto dela, sem copiar o texto", () => {
  const n = (descricao, episodio = 1, usados) => batizar({ descricao, temporada: 1, episodio, comedia: true }, usados);
  const d = "Didi aproveita uma folga na Marinha para enganar o cunhado."; assert.ok(["Mar à Vista", "Marujos de Primeira Viagem", "Homem ao Mar", "Rumo ao Desconhecido"].includes(n(d))); assert.ok(!d.includes(n(d)));
  const u = new Set(), l = Array.from({ length: 9 }, (_, i) => n("Um fantasma aparece.", i + 1, u)); assert.equal(new Set(l).size, 9);
  assert.equal(n(d), n(d)); assert.equal(batizar({ descricao: "x", noGuia: { id: 31581, t: 13, n: 1 }, temporada: 2, episodio: 1 }), "Os Leitores de Pensamento");
});
test("quando os nomes acabam, ainda há nome", () => { const u = new Set(); for (let i = 1; i < 500; i++) assert.ok(batizar({ descricao: "", temporada: 1, episodio: i }, u)); });
