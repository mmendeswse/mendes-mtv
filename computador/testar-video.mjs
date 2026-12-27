// No Windows: cria vídeos com o FFmpeg que veio no programa e confere que tocam na janela, sem o VLC, e que dá para trocar o áudio.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import assert from "node:assert/strict";
const exe = process.argv[2], ff = path.join(path.dirname(exe), "resources", "ffmpeg", "ffmpeg.exe"), base = fs.mkdtempSync(path.join(os.tmpdir(), "mtv-v-")), raiz = path.join(base, "Filmes e Séries"), dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const dbz = path.join(raiz, "Séries", "Dragão é 100% #1"), filmes = path.join(raiz, "Filmes"); for (const d of [dbz, filmes]) fs.mkdirSync(d, { recursive: true });
const V = ["-f", "lavfi", "-i", "testsrc2=s=640x480:r=24:d=60"], A = (f) => ["-f", "lavfi", "-i", `sine=${f}:d=60`], fazer = (...a) => execFileSync(ff, ["-y", "-v", "error", ...a], { stdio: "inherit" });
fs.writeFileSync(path.join(base, "l.srt"), "1\n00:00:00,000 --> 00:00:50,000\nOlá\n");
fazer(...V, ...A(440), ...A(880), "-i", path.join(base, "l.srt"), "-map", "0", "-map", "1", "-map", "2", "-map", "3", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "ac3", "-c:s", "srt", "-metadata:s:a:0", "language=jpn", "-metadata:s:a:1", "language=por", "-metadata:s:s:0", "language=por", path.join(dbz, "S01E01.mkv"));
fazer(...V, ...A(440), "-c:v", "mpeg4", "-vtag", "XVID", "-c:a", "libmp3lame", path.join(filmes, "Antigo (2001).avi"));
fazer(...V, ...A(440), "-c:v", "libx265", "-preset", "ultrafast", "-pix_fmt", "yuv420p10le", "-c:a", "dca", "-strict", "-2", path.join(filmes, "Novo (2002).mkv"));
fazer(...V, ...A(440), ...A(880), "-map", "0", "-map", "1", "-map", "2", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-metadata:s:a:0", "language=por", "-metadata:s:a:1", "language=eng", path.join(filmes, "Dublado (2003).mkv"));
const p = spawn(exe, ["--remote-debugging-port=9360", "--autoplay-policy=no-user-gesture-required"], { env: { ...process.env, MTV_DADOS: path.join(base, "dados"), MTV_PASTA: raiz }, stdio: "inherit" });
try {
  let alvo; for (let i = 0; i < 60 && !alvo; i++) { await dormir(500); try { alvo = (await (await fetch("http://127.0.0.1:9360/json")).json()).find((x) => x.type === "page" && x.url.startsWith("app://")); } catch { /* abrindo */ } }
  assert.ok(alvo, "a janela não abriu"); const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let c = 0;
  const rodar = (f) => new Promise((ok, no) => { const id = ++c, ouvir = (e) => { const m = JSON.parse(e.data); if (m.id !== id) return; ws.removeEventListener("message", ouvir); if (m.error || m.result.exceptionDetails) no(new Error(JSON.stringify(m.error || m.result.exceptionDetails))); else ok(m.result.result.value); }; ws.addEventListener("message", ouvir); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: `(${f})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
  // a janela aparece na lista antes de a página acabar de abrir, e um comando dado nessa hora se perde
  for (let i = 0; ; i++) { if (await rodar(`() => location.protocol === "app:" && document.readyState === "complete"`).catch(() => false)) break; assert.ok(i < 120, "a página não abriu"); await dormir(250); }
  const ate = async (f, seg = 25) => { for (let i = 0; i < seg * 4; i++) { const r = await rodar(f); if (r) return r; await dormir(250); } throw new Error("demorou: " + f + " | " + (await rodar(`() => document.querySelector("#player").innerText + JSON.stringify([...document.querySelectorAll("#player video")].map((v) => [v.currentTime, v.readyState, v.error?.message]))`))); };
  await ate(`() => { const b = document.querySelector("#tela [data-acao=pasta]"); b?.click(); return !!b; }`); await ate(`() => document.querySelectorAll("[data-fila=novos] .cartao").length === 4`); await rodar(`() => document.querySelector("#ajustes").close()`);
  const tocando = (t) => `() => { const v = document.querySelector("#player video"); return !!v && v.readyState > 2 && v.videoWidth > 0 && v.currentTime > ${t} && v.webkitAudioDecodedByteCount > 0 && v.src.startsWith("blob:"); }`;
  for (const n of ["Antigo", "Novo", "Dragão é 100% #1"]) {
    await rodar(`() => { location.hash = "#/"; }`); await ate(`() => { const x = document.querySelector('[data-fila=novos] .cartao[title=${JSON.stringify(n)}]'); x?.click(); return !!x; }`); await ate(`() => { const x = document.querySelector(".ficha .forte"); x?.click(); return !!x; }`);
    await ate(tocando(0.8)); await rodar(`() => { document.querySelector("#player video").currentTime = 30; }`); await ate(tocando(30.6)); console.log("tocou na janela:", n);
  }
  assert.equal(await rodar(`() => document.querySelector(".p-audio").textContent`), "Áudio: Japonês"); await ate(`() => /Olá/.test(document.querySelector(".falas").textContent)`);
  await rodar(`() => { document.querySelector(".p-audio").click(); [...document.querySelectorAll('[data-p=audio]')].find((x) => /Português/.test(x.textContent)).click(); }`); await ate(tocando(32)); assert.equal(await rodar(`() => document.querySelector(".p-audio").textContent`), "Áudio: Português");
  // vídeo comum, que a janela toca direto, com dois áudios: pergunta qual, troca e lembra
  const som = `document.querySelector(".p-audio")?.textContent`, abrir = async () => { await rodar(`() => { location.hash = "#/"; }`); await ate(`() => { const x = document.querySelector('[data-fila=novos] .cartao[title="Dublado"]'); x?.click(); return !!x; }`); await ate(`() => { const x = document.querySelector(".ficha .forte"); x?.click(); return !!x; }`); await ate(`() => document.querySelector("#player video")?.currentTime > 0.8`); };
  await abrir(); assert.equal(await rodar(`() => ${som}`), "Áudio: Português"); await rodar(`() => { [...document.querySelectorAll(".p-qual:not([hidden]) [data-p=audio]")].find((x) => /Inglês/.test(x.textContent)).click(); }`);
  await ate(tocando(1)); assert.equal(await rodar(`() => ${som}`), "Áudio: Inglês"); await abrir(); assert.equal(await rodar(`() => ${som} + document.querySelector(".p-qual").hidden`), "Áudio: Inglêstrue"); console.log("dois áudios: perguntou, trocou e lembrou");
  // mouse parado em cima do quadro: a prévia toca sozinha, mesmo com os efeitos de animação do Windows desligados
  const mandar = (method, params) => ws.send(JSON.stringify({ id: ++c, method, params })), rato = (x, y) => mandar("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  mandar("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await rodar(`() => { location.hash = "#/"; }`);
  for (const [fila, n] of [["novos", "Antigo"], ["novos", "Novo"], ["continuar", "Continuar Dragão é 100% #1"]]) {
    rato(5, 5); await ate(`() => !document.querySelector("#previa")`); const q = `document.querySelector('[data-fila=${fila}] .cartao[title=${JSON.stringify(n)}] .capa')`;
    await ate(`() => !!${q}`); await rodar(`() => ${q}.scrollIntoView({ block: "center", behavior: "instant" })`); await dormir(600);
    const [x, y] = await rodar(`() => { const r = ${q}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }`); rato(x - 3, y); rato(x, y);
    await ate(`() => { const v = document.querySelector("#previa.pronta video"); return !!v && v.videoWidth > 0 && !v.paused && v.currentTime > 0 && v.getVideoPlaybackQuality().totalVideoFrames > 20; }`); console.log("prévia com o mouse:", n);
  }
  console.log("ok: tocou tudo dentro do programa e trocou o áudio");
} finally { p.kill(); }
process.exit(0);
