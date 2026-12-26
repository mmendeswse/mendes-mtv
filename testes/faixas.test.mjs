import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { lerAudios, comAudio } from "../js/faixas.js";
import { nomear } from "../js/conversa.js";
const { interpretar } = createRequire(import.meta.url)("../computador/converter.cjs");

const e = (id, ...c) => { const d = c.flat(9); return [...id, 0x40 | (d.length >> 8), d.length & 255, ...d]; }, t = (s) => [...new TextEncoder().encode(s)];
const faixa = (tipo, codec, lingua, nome) => e([0xae], e([0x83], tipo), e([0x86], t(codec)), e([0x22, 0xb5, 0x9c], t(lingua)), e([0x53, 0x6e], t(nome)));
test("MKV: lê os áudios e esconde os que não foram escolhidos", async () => {
  const f = new Blob([Uint8Array.from([...e([0x1a, 0x45, 0xdf, 0xa3], 1, 2), ...e([0x18, 0x53, 0x80, 0x67], e([0xec], 0, 0), e([0x16, 0x54, 0xae, 0x6b], faixa(1, "V_VP8", "und", ""), faixa(2, "A_AAC", "por", "Dublado"), faixa(2, "A_AC3", "eng", "")))])]);
  const l = await lerAudios(f); assert.deepEqual(nomear(l, "en", "Áudio").map((x) => x.rotulo), ["Português", "Inglês (original)"]);
  const novo = comAudio(f, l, l[1]); assert.equal(novo.size, f.size); assert.deepEqual((await lerAudios(novo)).map((x) => x.codec), ["A_AC3"]);
});
test("arquivo estranho não quebra", async () => { assert.deepEqual(await lerAudios(new Blob(["lixo qualquer aqui"])), []); });
test("programa: idioma escrito como pt-BR", () => {
  const r = interpretar("Input #0, matroska,webm, from 'x':\n  Duration: 00:10:00.00\n  Stream #0:0: Video: h264, yuv420p, 1280x720\n  Stream #0:1(pt-BR): Audio: aac, 48000 Hz, stereo (default)\n  Stream #0:2(eng): Audio: ac3, 48000 Hz, 5.1\n");
  assert.deepEqual(nomear(r.audios, "en", "Áudio").map((x) => x.rotulo), ["Português", "Inglês (original)"]);
});
