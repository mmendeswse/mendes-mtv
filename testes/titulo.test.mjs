import test from "node:test"; import assert from "node:assert/strict";
import { soNumero, tituloDe } from "../js/titulo.js";
test("o ano no lugar do nome não é nome", () => {
  for (const x of ["1988", "13/03/1977", "1977-03-13", "(1988)"]) assert.ok(soNumero(x), x);
  for (const x of ["", undefined, "Pilot", "1969 parte dois", "24 horas"]) assert.ok(!soNumero(x), x);
});
test("o nome sai da descrição, cortado onde a frase faz sentido", () => {
  const casos = {
    "Os Trapalhões entram na História e encenam a luta entre o pequenino David e o gigante Golias. No Baile da Saudade, mulher bonita não consegue seduzir.": "Os Trapalhões entram na História",
    "O que pode acontecer quando dois jogadores de futebol recém casados (Didi e Dedé), resolvem levar suas mulheres para a concentração?": "Dois jogadores de futebol recém casados",
    "Walter descobre que tem câncer e decide fabricar metanfetamina para sustentar a família.": "Walter descobre que tem câncer",
    "O Dr. House volta. Outra frase.": "O Dr. House volta",
    "Sheldon and Leonard meet Penny, who moves in across the hall that very same day.": "Sheldon and Leonard meet Penny",
    "A família viaja.": "A família viaja", "": "", " . ": ""
  };
  for (const [de, para] of Object.entries(casos)) assert.equal(tituloDe(de), para);
});
test("nunca passa do tamanho nem termina em palavra solta", () => {
  for (const s of ["Numa grande cidade nem sempre é fácil conseguir dormir durante a noite inteira por causa do barulho", "Didi, Dedé, Mussum, Zacarias, Renato, Mauro, Tião, Carlos, Roberto, Paulo e Pedro", "x".repeat(200)]) { const t = tituloDe(s); assert.ok(t && t.length <= 61, t); assert.ok(!/\s(e|de|que|a|o|para)…?$/.test(t), t); }
});
