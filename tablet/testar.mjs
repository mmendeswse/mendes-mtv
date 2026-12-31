// Usa o aplicativo num tablet simulado: cartão de memória, modo avião, seletor de pasta do Android e o VLC tocando os formatos difíceis.
// Uso: node tablet/testar.mjs app-debug.apk      (com adb e ffmpeg no caminho e um aparelho ligado)
import { execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import assert from "node:assert/strict";
const apk = process.argv[2], T = fs.mkdtempSync(path.join(os.tmpdir(), "tab-")), PASTA = "Filmes e Séries", P = path.join(T, PASTA), TELAS = "tablet/telas", APP = "io.github.mmendeswse.mendesmtv";
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), adb = (...a) => execFileSync("adb", a, { maxBuffer: 1 << 28 }), sh = (c) => adb("shell", c).toString();
const ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: "inherit" });
fs.mkdirSync(TELAS, { recursive: true }); fs.mkdirSync(path.join(P, "Dark"), { recursive: true }); fs.mkdirSync(path.join(P, "Disco", "VIDEO_TS"), { recursive: true });
let nf = 0; const foto = (n) => { const b = adb("exec-out", "screencap", "-p"); fs.writeFileSync(`${TELAS}/${String(++nf).padStart(2, "0")}-${n}.png`, b); return b; };

/* ---------- vídeos e o pacote do cartão ---------- */
const quadros = (s, d = 40) => ["-f", "lavfi", "-i", `testsrc2=s=${s}:r=24:d=${d}`], V = quadros("1280x720"), A = (f, d = 40) => ["-f", "lavfi", "-i", `sine=f=${f}:d=${d}`];
ff(...V, ...A(440), "-c:v", "mpeg4", "-q:v", "5", "-c:a", "libmp3lame", path.join(P, "Heat (1995).avi"));
fs.writeFileSync(path.join(T, "l.srt"), Array.from({ length: 109 }, (_, i) => `${i + 1}\n00:0${Math.floor(i / 60)}:${String(i % 60).padStart(2, "0")},100 --> 00:0${Math.floor(i / 60)}:${String(i % 60).padStart(2, "0")},950\nLEGENDA DE DENTRO ${i}\n`).join("\n"));
ff(...quadros("640x360", 110), ...A(440, 110), ...A(880, 110), "-i", path.join(T, "l.srt"), "-map", "0:v", "-map", "1:a", "-map", "2:a", "-map", "3:s", "-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "log-level=error", "-c:a:0", "dca", "-strict", "-2", "-c:a:1", "ac3", "-ac", "2", "-c:s", "srt",
  "-metadata:s:a:0", "language=eng", "-metadata:s:a:1", "language=por", "-metadata:s:s:0", "language=eng", path.join(P, "Up (2009).mkv"));
fs.writeFileSync(path.join(P, "Up (2009).pt-BR.srt"), "1\n00:00:00,500 --> 00:01:49,000\nLegenda do cartão\n");
for (const e of [1, 2]) ff(...V, ...A(440), "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-t", "20", path.join(P, "Dark", `Dark S01E0${e} 100% #é.mp4`));
const vob = path.join(T, "d.vob"); ff(...V, ...A(440), "-target", "ntsc-dvd", vob); const dvd = fs.readFileSync(vob), meio = Math.floor(dvd.length / 4096) * 2048;
fs.writeFileSync(path.join(P, "Disco", "VIDEO_TS", "VTS_01_1.VOB"), dvd.subarray(0, meio)); fs.writeFileSync(path.join(P, "Disco", "VIDEO_TS", "VTS_01_2.VOB"), dvd.subarray(meio));
execFileSync("genisoimage", ["-quiet", "-o", path.join(P, "Imagem (2001).iso"), path.join(P, "Disco")]);
const capa = path.join(T, "c.png"); ff("-f", "lavfi", "-i", "color=red:s=500x750:d=1", "-frames:v", "1", capa); const img = fs.readFileSync(capa), M = Buffer.from("MTVPACK1");
const l = (t) => ({ titulo: t, sinopse: "Sinopse que veio no cartão.", poster: "/capa.jpg", slogan: "", logo: "" });
const indice = Buffer.from(JSON.stringify({ em: Date.now(), imagens: [["w500/capa.jpg", "image/png", img.length]], fichas: [["filme:up:2009", { id: 14160, tipo: "filme", em: Date.now(), busca: 2, pt: l("Up: Altas Aventuras"), en: l("Up"), original: "Up", ano: 2009, generos: ["Aventura"], elenco: [], por: [], logos: [], estudio: "", idioma: "en", colecao: null, fundo: "" }]],
  perfis: JSON.stringify({ app: "mendes-mtv", versao: 2, correcoes: {}, visuais: {}, perfis: [{ nome: "Ana", avatar: { cor: "#a54bd8" }, gostos: {}, progresso: { "filme:up:2009": { t: 12, d: 110, v: false, q: 5 } }, lista: { "filme:up:2009": 5 }, audios: {} }] }) }));
const fim = Buffer.alloc(8); fim.writeDoubleBE(indice.length); fs.writeFileSync(path.join(P, "MENDES MTV.tablet"), Buffer.concat([M, img, indice, fim, M]));

/* ---------- o tablet ---------- */
adb("install", "-r", "-g", apk);
let cartao; for (let i = 0; i < 60 && !cartao; i++) { cartao = /public:\S+ mounted ([0-9A-F]{4}-[0-9A-F]{4})/.exec(sh("sm list-volumes all"))?.[1]; if (!cartao) await dormir(1000); }
assert.ok(cartao, "sem cartão no tablet simulado: " + sh("sm list-volumes all")); console.log("cartão:", cartao);
adb("push", P, `/storage/${cartao}/`); sh("cmd connectivity airplane-mode enable"); sh("logcat -c"); sh("settings put global hide_error_dialogs 1; settings put secure immersive_mode_confirmations confirmed"); sh("settings put system user_rotation 0; settings put system accelerometer_rotation 0");
const pid = () => { try { return sh(`pidof ${APP}`).trim(); } catch { return ""; } };
process.on("exit", (n) => { if (n) try { console.log(sh("logcat -d -v time -b main,system,events,crash").split("\n").filter((x) => /mendesmtv|MTV|lowmemory|lmkd|AndroidRuntime|DEBUG|chromium.*(ERROR|FATAL)/.test(x)).slice(-120).join("\n")); } catch { /* sem tablet */ } });
let ws, c = 0;
async function ligar(abrir = true) {
  if (abrir) sh(`am start -W -n ${APP}/.Principal`); ws?.close(); let alvo;
  for (let i = 0; i < 80 && !alvo; i++) { await dormir(500); try { const pid = sh(`pidof ${APP}`).trim(); adb("forward", "tcp:9555", `localabstract:webview_devtools_remote_${pid}`); alvo = (await (await fetch("http://127.0.0.1:9555/json")).json()).find((x) => x.type === "page" && x.url.includes("appassets")); } catch { /* abrindo */ } }
  assert.ok(alvo, "o aplicativo não abriu"); ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; ws.onclose = () => no(new Error("a página caiu")); });
}
const rodar = (f) => new Promise((ok, no) => { const id = ++c, ouvir = (e) => { const m = JSON.parse(e.data); if (m.id !== id) return; ws.removeEventListener("message", ouvir); if (m.error || m.result.exceptionDetails) no(new Error(JSON.stringify(m.error || m.result.exceptionDetails))); else ok(m.result.result.value); }; ws.addEventListener("message", ouvir); ws.addEventListener("close", () => no(new Error("a página caiu")), { once: true }); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: `(${f})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const ate = async (f, seg = 40) => { let erro; for (let i = 0; i < seg * 4; i++) { try { const r = await rodar(f); if (r) return r; } catch (e) { erro = e; if (ws.readyState > 1) { console.log("  a página caiu: ligando de novo"); await ligar(false); } } await dormir(250); } foto("parou"); throw new Error(`demorou: ${f} | ${erro?.message || ""} | ${await rodar("() => document.body.innerText.slice(0, 900)").catch(() => "")}`); };
/** Toca no que está escrito na tela do Android (o seletor de pasta não é da página). */
async function tocarEm(re, seg = 30, antes = null) {       // antes: o toque anterior, repetido se a tela não saiu do lugar
  let x = ""; for (let i = 0; i < seg; i++) {
    try { sh("uiautomator dump /data/local/tmp/t.xml"); x = sh("cat /data/local/tmp/t.xml"); } catch { /* tela mudando */ }
    const quer = /isn&apos;t responding|isn't responding/.test(x) ? /^Wait$/ : re;       // o Android simulado é lento e às vezes reclama dele mesmo
    for (const n of x.match(/<node [^>]*>/g) || []) { const t = /text="([^"]*)"/.exec(n)[1], b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); if (quer.test(t) && !/enabled="false"/.test(n) && b) { sh(`input tap ${(+b[1] + +b[3]) >> 1} ${(+b[2] + +b[4]) >> 1}`); console.log("  toquei em:", t); await dormir(1500); if (quer === re) return; break; } }
    if (antes && i % 5 === 4 && quer === re) { console.log("  de novo:", antes); await tocarEm(antes, 3).catch(() => {}); }
    await dormir(1000);
  }
  foto("sem-botao"); throw new Error(`não achei ${re}: ${(x.match(/text="[^"]+"/g) || []).join(" ")}`);
}
/** Pontos brancos na faixa de baixo do vídeo, sem os botões: só a legenda é branca nestes vídeos. */
const claros = (png) => { const f = path.join(T, "f.png"); fs.writeFileSync(f, png); const b = execFileSync("ffmpeg", ["-v", "error", "-i", f, "-vf", "crop=iw*0.4:ih*0.24:iw*0.3:ih*0.66,scale=400:-1", "-pix_fmt", "gray", "-f", "rawvideo", "-"], { maxBuffer: 1 << 26 }); return b.reduce((n, x) => n + (x > 235), 0); };
const numeros = () => rodar("() => mendes.numeros()"), tempo = () => rodar(`() => document.querySelector("#player .tela").currentTime`);
async function assistir(titulo, ep = 0) {
  await rodar(`() => { location.hash = "#/"; }`); await dormir(400);
  await rodar(`async () => { const b = await import("/js/biblioteca.js"), p = await import("/js/player.js"); const it = b.B.itens.find((x) => x.titulo.startsWith(${JSON.stringify(titulo)})); if (!it) throw new Error(b.B.itens.map((x) => x.titulo).join()); location.hash = p.endereco(it.videos[${ep}]); }`);
  await ate(`() => document.querySelector("#player .tela")?.currentTime > 2 && !document.querySelector("#player .tela").paused`);
  // retomando do meio, o tempo já passa de 2 antes da primeira imagem: espera a contagem, não o relógio
  await ate(`async () => { const n = await mendes.numeros(); return n && n.imagens > 3 && n.sons > 5; }`); await dormir(1000); const n = await numeros(), t = await tempo(), info = await rodar(`() => { const x = document.querySelector("#player .tela"); return { d: x.duration, l: x.videoWidth, painel: document.querySelector(".p-painel").hidden }; }`);
  const a = foto(titulo.replace(/\W+/g, "-")); let b = a, voltas = 0; const inicio = Date.now();
  // sem placa de vídeo, o simulador às vezes segura a imagem alguns segundos; parada por 15 s já é defeito
  while (a.equals(b) && Date.now() - inicio < 15000) { await dormir(700); if (voltas++) nf--; b = foto(titulo.replace(/\W+/g, "-") + "-depois"); } if (voltas > 1) console.log(`  a imagem demorou ${Math.round((Date.now() - inicio) / 1000)} s para mudar`); console.log(titulo, n, t, info);
  assert.ok(n.imagens > 3, `${titulo}: sem imagem`); assert.ok(n.sons > 5, `${titulo}: sem som`); assert.ok(info.painel, "apareceu um erro"); assert.ok(!a.equals(b), "a tela não mudou"); return { t, ...info };
}

await ligar(); console.log(await rodar("() => navigator.userAgent")); await ate(`() => !!document.querySelector(".bemvindo")`); foto("boas-vindas");
await rodar(`() => { document.querySelector("#tela [data-acao=pasta]").click(); }`); await dormir(3000); foto("seletor");
// tablet com pouca memória: o Android fecha o aplicativo enquanto a pessoa escolhe a pasta
for (let i = 0; i < 20 && pid(); i++) { sh(`am kill ${APP}`); await dormir(500); } assert.equal(pid(), "", "o aplicativo não fechou"); console.log("  aplicativo fechado com o seletor aberto");
await tocarEm(/^Filmes e Séries$/); await tocarEm(/^(use this folder|usar esta pasta)$/i, 40, /^Filmes e Séries$/); await tocarEm(/^(allow|permitir)$/i, 40, /^(use this folder|usar esta pasta)$/i); await ligar(false);
await ate(`() => document.querySelector("#eu")?.textContent.trim() === "A" && document.querySelectorAll("#tela .cartao").length >= 5`, 60); await dormir(2500); foto("inicio");
const s = await rodar(`async () => { const b = await import("/js/biblioteca.js"), i = [...document.querySelectorAll("#tela .cartao img")]; return { itens: b.B.itens.map((x) => x.titulo), capas: i.filter((x) => /capa.jpg/.test(x.src) && x.naturalWidth === 500).length, lista: b.minhaLista().length, filas: [...document.querySelectorAll("[data-fila]")].map((x) => x.dataset.fila), rede: navigator.onLine, faixa: document.querySelector("#faixa").textContent }; }`);
console.log(s); assert.equal(s.itens.length, 5); assert.ok(s.capas > 0, "a capa do cartão não apareceu"); assert.equal(s.lista, 1); assert.ok(s.filas.includes("continuar")); assert.equal(s.rede, false, "não estava sem internet");

const t0 = Date.now(), traduzido = await rodar(`() => new Promise((ok, no) => { const w = new Worker("/js/tradutor.js"); w.onmessage = (e) => { w.terminate(); e.data.erro ? no(new Error(e.data.erro)) : ok(e.data.textos[0]); }; w.onerror = (e) => no(new Error(e.message || "tradutor")); w.postMessage(["A detective returns home to protect his family."]); })`); console.log("tradutor:", traduzido, Date.now() - t0, "ms"); assert.match(traduzido, /família/);

let r = await assistir("Up"); assert.ok(r.t > 13, "não continuou de onde parou"); assert.ok(Math.abs(r.d - 110) < 2);          // H.265 com DTS e AC-3
const audios = await rodar(`() => [...document.querySelectorAll(".p-qual button")].map((x) => x.textContent)`); console.log(audios); assert.equal(audios.length, 2);
const antes = (await numeros()).audio; await rodar(`() => { [...document.querySelectorAll(".p-qual button")].find((x) => /Português/.test(x.textContent)).click(); }`); await dormir(1500); const depois = await numeros(); assert.notEqual(depois.audio, antes, "não trocou o áudio");
assert.match(await rodar(`() => document.querySelector(".falas").textContent`), /Legenda do cartão/); foto("legenda-do-cartao");
await rodar(`() => { document.querySelector(".p-botoes [data-p=menu][aria-label]").click(); [...document.querySelectorAll(".p-faixas button")].find((x) => /do vídeo/.test(x.textContent)).click(); document.querySelector(".p-botoes [data-p=menu][aria-label]").click(); }`); await dormir(1500);
assert.ok((await numeros()).legenda >= 0, "a legenda de dentro não ligou"); await dormir(2500); let brancos = 0; for (let i = 0; i < 3; i++) { brancos = Math.max(brancos, claros(foto("legenda-de-dentro"))); await dormir(400); } console.log("pontos brancos da legenda:", brancos); assert.ok(brancos > 60, "a legenda de dentro não apareceu");
await rodar(`() => { document.querySelector("#player .tela").currentTime = 60; }`); await dormir(2500); let t = await tempo(); console.log("pulou para", t); assert.ok(t > 60 && t < 66);
await rodar(`() => { document.querySelector("[data-p=play]").click(); }`); await dormir(1200); t = await tempo(); await dormir(1200); assert.equal(await tempo(), t, "não pausou");
// pausado por dois minutos: mostra o que está passando, com a tela acesa mesmo que o tablet a apague em 30 s
sh("settings put global stay_on_while_plugged_in 0; settings put system screen_off_timeout 30000");
await ate(`() => document.querySelector("#player").classList.contains("parado")`, 150); await dormir(1500); foto("pausado"); const parado = await rodar(`() => document.querySelector(".p-parado").innerText`); console.log(parado.replace(/\s+/g, " "));
assert.match(sh("dumpsys power"), /mWakefulness=Awake/, "a tela apagou"); assert.match(parado, /2009[\s\S]*2min[\s\S]*Sinopse que veio no cartão/);
sh(`input tap ${sh("wm size").match(/(\d+)x(\d+)/).slice(1).sort((x, y) => y - x).map((x) => x >> 1).join(" ")}`); await dormir(800); assert.deepEqual(await rodar(`() => { const p = document.querySelector("#player"); return [p.classList.contains("parado"), p.classList.contains("quieto"), document.querySelector("#player .tela").paused]; }`), [false, false, true], "o toque não tirou as informações");
sh("settings put system screen_off_timeout 1800000");
sh("input keyevent BACK"); await ate(`() => document.querySelector("#player").hidden`); await dormir(2500); foto("voltou");
r = await assistir("Up"); assert.equal(await rodar(`() => document.querySelector(".p-audio").textContent`), "Áudio: Português"); assert.equal(await rodar(`() => document.querySelector(".p-qual").hidden`), true); assert.equal((await numeros()).audio, depois.audio, "não lembrou o áudio"); sh("input keyevent BACK"); await dormir(800);
await assistir("Heat"); r = await assistir("Disco"); await rodar(`() => { document.querySelector("#player .tela").currentTime = 25; }`); await dormir(3000); t = await tempo(); console.log("DVD pulou para", t); assert.ok(t > 22 && t < 32); assert.ok((await numeros()).imagens > 3); await assistir("Imagem");
r = await assistir("Dark"); await rodar(`() => { document.querySelector("#player .tela").currentTime = 17; }`); await ate(`() => /E2/.test(document.querySelector(".p-painel:not([hidden]) h2")?.textContent || "")`); foto("a-seguir");
await ate(`() => /assistir.*2$/.test(decodeURIComponent(location.hash)) && document.querySelector("#player .tela")?.currentTime > 1`, 30);
// sair do aplicativo no meio pausa e guarda
await rodar(`() => { document.querySelector("#player .tela").currentTime = 12; }`); await dormir(1500); sh("input keyevent HOME"); await dormir(2500); sh(`am force-stop ${APP}`);
await ligar(); await ate(`() => document.querySelectorAll("#tela .cartao").length >= 5`); const p = await rodar(`() => JSON.parse(localStorage["mendes-mtv:progresso"])`); console.log(p);
assert.ok(Object.entries(p).some(([k, x]) => /dark/.test(k) && x.t >= 11), "não guardou onde parou"); assert.ok(p["filme:up:2009"].t > 60); await assistir("Heat");      // a permissão da pasta continua
sh("input keyevent BACK"); await dormir(500); const quebras = sh(`logcat -d -b crash`); assert.ok(!quebras.includes(APP), quebras);
sh(`sm unmount $(sm list-volumes public | cut -d' ' -f1)`); await dormir(3000); sh(`am force-stop ${APP}`); await ligar(); await ate(`() => /O cartão está no tablet/.test(document.querySelector("#faixa").textContent)`); foto("sem-cartao");
assert.ok((await rodar(`() => document.querySelectorAll("#tela .cartao").length`)) >= 5, "a coleção sumiu sem o cartão"); console.log("ok: tablet"); process.exit(0);
