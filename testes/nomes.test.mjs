import test from "node:test";
import assert from "node:assert/strict";
import { interpretar, legendasDoVideo, urlArquivo, caminhoLocal, limparTitulo } from "../js/nomes.js";
import { lerLegenda, decodificar } from "../js/legendas.js";

const R = { raiz: "Filmes e Séries" };
const filme = (c, titulo, ano, op) => test("filme: " + c, () => { const r = interpretar(c, { ...R, ...op }); assert.deepEqual([r.tipo, r.titulo, r.ano], ["filme", titulo, ano]); });
const serie = (c, titulo, t, e, op) => test("série: " + c, () => { const r = interpretar(c, { ...R, ...op }); assert.deepEqual([r.tipo, r.titulo, r.temporada, r.episodios], ["serie", titulo, t, e]); });

filme("The.Matrix.1999.1080p.BluRay.x264-GRP.mkv", "The Matrix", 1999);
filme("Filmes/Blade Runner 2049 (2017).mkv", "Blade Runner 2049", 2017);
filme("Filmes/Blade Runner 2049.mkv", "Blade Runner 2049", null, { irmaos: 9 });
filme("Filmes/2012 (2009).mp4", "2012", 2009);
filme("Filmes/1917.mkv", "1917", null, { irmaos: 5 });
filme("Filmes/Cidade de Deus (2002)/filme.mkv", "Cidade de Deus", 2002);
filme("Filmes/Marvel/Iron Man (2008) [1080p].mkv", "Iron Man", 2008, { irmaos: 20 });
filme("Filmes/Titanic (1997)/Titanic CD1.avi", "Titanic", 1997, { irmaos: 2 });
filme("Filmes/E.T.The.Extra-Terrestrial.1982.720p.mkv", "ET The Extra-Terrestrial", 1982);
filme("Filmes/Star Wars Episode 4 A New Hope (1977).mkv", "Star Wars Episode 4 A New Hope", 1977);
filme("WWW.SITE.COM - Interstellar.2014.DUAL.1080p.mkv", "Interstellar", 2014);
filme("Filmes/Duna Parte 2 (2024) Dublado.mp4", "Duna Parte 2", 2024);
filme("Filmes/Shrek.mp4", "Shrek", null, { irmaos: 3 });

serie("Séries/Breaking Bad/Temporada 1/Breaking.Bad.S01E02.720p.mkv", "Breaking Bad", 1, [2]);
serie("Séries/Breaking Bad/Season 02/03 - Bit by a Dead Bee.mkv", "Breaking Bad", 2, [3]);
serie("Dark.S01E01-E02.1080p.mkv", "Dark", 1, [1, 2]);
serie("Friends/Friends 1x05.avi", "Friends", 1, [5]);
serie("Séries/Os Normais/1ª Temporada/Episódio 7.mp4", "Os Normais", 1, [7]);
serie("Séries/La Casa de Papel/Segunda Temporada/T02E04.mkv", "La Casa de Papel", 2, [4]);
serie("Séries/The.Office.US.S03.1080p.BluRay/The.Office.US.S03E10.mkv", "The Office US", 3, [10]);
serie("Séries/Friends - Season 4 (1997)/friends.s04e01.mkv", "Friends", 4, [1]);
serie("Séries/Chernobyl (2019)/Chernobyl.S01E01.mkv", "Chernobyl", 1, [1]);
serie("Animes/[Sub] Naruto - 05 [1080p].mkv", "Naruto", 1, [5]);
serie("Séries/Black Mirror/Specials/Bandersnatch.mkv", "Black Mirror", 0, []);
serie("Séries/24/S01E03.mkv", "24", 1, [3]);
serie("Temporada 1/S01E01.mkv", "Dark", 1, [1], { raiz: "Dark" });

test("arquivo sem nome útil usa outra opção para buscar", () => {
  assert.deepEqual(interpretar("Séries/BB/bb.s01e01.mkv", R).alternativas, []);
  assert.deepEqual(interpretar("Séries/GoT/Game.of.Thrones.S01E01.mkv", R).alternativas, ["Game of Thrones"]);
});
test("id do TMDB no nome", () => assert.equal(limparTitulo("Heat (1995) {tmdb-949}").tmdb, 949));
test("legendas", () => {
  const l = ["F/A/A.pt-BR.srt", "F/A/A.en.srt", "F/B.srt", "S/x.S01E02.srt", "F/A/Subs/2_English.srt"];
  assert.deepEqual(legendasDoVideo("F/A/A.mkv", l).map((x) => x.rotulo), ["Português", "Inglês", "Inglês 2"]);
  assert.deepEqual(legendasDoVideo("S/Show.S01E02.1080p.mkv", l, 9).map((x) => x.caminho), ["S/x.S01E02.srt"]);
  assert.deepEqual(legendasDoVideo("S/Show.S01E03.mkv", l, 9), []);
});
test("caminhos do Windows para o VLC", () => {
  assert.equal(urlArquivo("D:\\Filmes e Séries\\", "Ação/A #1.mkv"), "file:///D:/Filmes%20e%20S%C3%A9ries/A%C3%A7%C3%A3o/A%20%231.mkv");
  assert.equal(urlArquivo("\\\\NAS\\videos", "a.mkv"), "file://NAS/videos/a.mkv");
  assert.equal(caminhoLocal("D:\\Filmes e Séries", "A/b.mkv"), "D:\\Filmes e Séries\\A\\b.mkv");
});
test("srt, ass e acentos antigos", () => {
  const f = lerLegenda("1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Olá</i> <script>x\r\nmundo\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,000\r\nFim");
  assert.equal(f.length, 2); assert.equal(f[0].de, 1.5); assert.equal(f[0].html, "<i>Olá</i> x<br>mundo");
  const a = lerLegenda("[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:02.50,0:00:04.00,D,,0,0,0,,{\\an8}Oi, tudo\\Nbem");
  assert.deepEqual(a, [{ de: 2.5, ate: 4, html: "Oi, tudo<br>bem" }]);
  assert.equal(decodificar(new Uint8Array([0x4f, 0x6c, 0xe1]).buffer), "Olá");
});

test("cópia com som convertido fica no lugar do original", async () => {
  const { nomeDaCopia, trocarPorCopias } = await import("../js/nomes.js");
  assert.equal(nomeDaCopia("Filmes/Heat (1995).mkv"), "Filmes/Heat (1995) [AAC].mkv");
  assert.equal(nomeDaCopia("a/b.c/Heat.1995.MP4"), "a/b.c/Heat.1995 [AAC].mp4");
  assert.equal(nomeDaCopia("Show.ts"), "Show [AAC].mkv");
  const r = trocarPorCopias([{ caminho: "a/Heat.ts", data: 5 }, { caminho: "a/Heat [AAC].mkv", data: 9 }, { caminho: "b/Heat.ts", data: 1 }, { caminho: "So [AAC].mkv", data: 2 }]);
  assert.deepEqual(r, [{ caminho: "a/Heat [AAC].mkv", data: 5, original: "a/Heat.ts" }, { caminho: "b/Heat.ts", data: 1, original: "b/Heat.ts" }, { caminho: "So [AAC].mkv", data: 2, original: "So.mkv" }]);
});

test("DVD na pasta VIDEO_TS vira um vídeo só, com o nome da pasta", async () => {
  const { juntarDVD, nomeDoDVD } = await import("../js/nomes.js"), d = "Filmes/Heat (1995)/VIDEO_TS/";
  assert.deepEqual(juntarDVD([d + "VIDEO_TS.VOB", d + "VTS_01_0.VOB", d + "VTS_01_1.VOB", d + "VTS_02_0.VOB", d + "VTS_02_1.VOB", d + "VTS_02_2.VOB", "a.iso"]), [d + "VTS_02_1.VOB", "a.iso"]);
  const r = interpretar(nomeDoDVD(d + "VTS_02_1.VOB", "x"), { ...R, irmaos: 1 });
  assert.deepEqual([r.tipo, r.titulo, r.ano], ["filme", "Heat", 1995]);
});
