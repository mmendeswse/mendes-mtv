import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createRequire } from "node:module";
import { digital } from "../js/opensubtitles.js"; import { sincronizar, PASSO } from "../js/sincronia.js"; import { lerLegenda, escreverLegenda } from "../js/legendas.js"; import { legendasDoVideo } from "../js/nomes.js";
import { falas, srt, servidor } from "../computador/servidor-falso.mjs";
const perfilDe = (l, dur) => { let s = 3; const p = Float32Array.from({ length: Math.round(dur / PASSO) }, () => 6 + ((s = (s * 16807) % 2147483647) / 2147483647) * 2); for (const [a, b] of l) for (let i = Math.round(a / PASSO); i < b / PASSO && i < p.length; i++) p[i] += 2; return p; };
const certas = falas(150), DUR = certas.at(-1)[1] + 60, perfil = perfilDe(certas, DUR), mudar = (f) => lerLegenda(srt(certas.map(([a, b]) => [f(a), f(b)])));
const erro = (r) => Math.max(...r.falas.map((f, i) => Math.abs(f.de - certas[i][0])));

test("acerta legenda adiantada, atrasada e em outra velocidade", () => {
  for (const f of [(x) => x, (x) => x + 41.3, (x) => (x * 23.976) / 25 + 2, (x) => (x * 25) / 23.976 + 7]) { const r = sincronizar(perfil, mudar(f)); assert.ok(r.certo); assert.equal(r.falas.length, 150); assert.ok(erro(r) < 0.2, String(erro(r))); }
});
test("acerta quando a versão tem um intervalo a mais no meio", () => { const r = sincronizar(perfil, mudar((x) => (x > 200 ? x + 7 : x + 1))); assert.ok(r.certo); assert.equal(r.partes.length, 2); assert.ok(erro(r) < 0.2, String(erro(r))); });
test("recusa a legenda de outro vídeo", () => { for (const s of [11, 23, 31, 47]) assert.equal(sincronizar(perfil, lerLegenda(srt(falas(150, s)))).certo, false); assert.equal(sincronizar(perfil, mudar((x) => x).slice(0, 8)).certo, false); });
test("escreve e lê de volta a mesma legenda", () => { const l = lerLegenda("1\n00:00:01,500 --> 01:00:02,040\n<i>Olá & tchau</i>\n— 3 < 4\n"), x = escreverLegenda(l); assert.match(x, /00:00:01,500 --> 01:00:02,040\r\n<i>Olá & tchau<\/i>\r\n— 3 < 4/); assert.deepEqual(lerLegenda(x), l); });

const s = await servidor({ limite: 2, textos: { 1: srt(certas) }, achados: (q) => (q.moviehash ? [{ id: 9, hash: true }] : [{ id: 1, nome: "Heat.1995" }, { id: 9 }]) }); process.env.MTV_LEGENDAS = s.base; test.after(() => s.fechar());
const L = createRequire(import.meta.url)("../computador/legendas.cjs"), SITE = path.resolve(import.meta.dirname, ".."), pasta = fs.mkdtempSync(path.join(os.tmpdir(), "mtv-l-")); test.after(() => fs.rmSync(pasta, { recursive: true }));
const dig = (a) => { const b = fs.readFileSync(a); return digital(b.length, async (de, n) => b.subarray(de, de + n)); };
test("impressão digital igual à do OpenSubtitles", async () => {
  const a = path.join(pasta, "a.mkv"), b = Buffer.alloc(200000); b.writeBigUInt64LE(5n, 0); b.writeBigUInt64LE(0xffffffffffffffffn, 8); b.writeBigUInt64LE(7n, b.length - 8); fs.writeFileSync(a, b);
  assert.equal(await dig(a), (200000n + 5n - 1n + 7n).toString(16).padStart(16, "0")); fs.writeFileSync(a, "x"); assert.equal(await dig(a), "");
});
test("busca, entra na conta, baixa e respeita o limite do dia", async () => {
  let conta = { chave: "chave-boa", usuario: "eu", senha: "senha-boa" }; const v = path.join(pasta, "v.mkv"), o = await L.servico(SITE, { pedir: fetch, conta: () => conta, versao: "1" }); fs.writeFileSync(v, Buffer.alloc(200000));
  assert.deepEqual(await o.testar(), { limite: 2 }); const l = await o.buscar(v, [{ parent_tmdb_id: 70523, season_number: 1, episode_number: 2 }]); assert.deepEqual(l.map((x) => [x.id, x.hash, x.lingua]), [[9, true, "pt-br"], [1, false, "pt-br"]]);
  assert.equal(s.pedidos.at(-1).busca, "?episode_number=2&languages=pt-br%2Cpt-pt&parent_tmdb_id=70523&season_number=1");
  assert.equal(lerLegenda(new TextDecoder().decode((await o.baixar(1)).dados)).length, 150); assert.equal(s.pedidos.find((x) => x.rota === "/download").cab.authorization, "Bearer ficha"); assert.equal(s.pedidos.at(-1).cab["api-key"], undefined);
  await o.baixar(1); await assert.rejects(o.baixar(1), (e) => e.tipo === "limite" && !isNaN(new Date(e.mais)));
  conta = { chave: "ruim" }; await assert.rejects(o.testar(), { tipo: "chave" }); conta = { chave: "chave-boa", usuario: "eu", senha: "x" }; await assert.rejects(o.testar(), { tipo: "conta" }); conta = {}; await assert.rejects(o.testar(), { tipo: "semchave" });
});
test("grava ao lado do vídeo sem trocar nada que já exista", async () => {
  const v = path.join(pasta, "Dark.S01E01.mkv"); const um = await L.gravar(v, "um"), dois = await L.gravar(v, "dois"); assert.equal(path.basename(um), "Dark.S01E01.pt-BR.srt"); assert.equal(path.basename(dois), "Dark.S01E01.pt-BR.2.srt"); assert.equal(fs.readFileSync(um, "utf8"), "\ufeffum");
  assert.deepEqual(legendasDoVideo("S/Dark.S01E01.mkv", ["S/Dark.S01E01.pt-BR.2.srt", "S/Dark.S01E01.pt-BR.srt"], 5).map((x) => x.idioma), ["pt", "pt"]);
});
