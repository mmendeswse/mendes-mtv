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
  assert.ok(alvo, "o aplicativo não abriu"); ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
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


const { createHash } = await import("node:crypto"); const md = () => createHash("md5").update(adb("exec-out", "screencap", "-p")).digest("hex").slice(0, 5);
const el = `document.querySelector("#player .tela")`, placar = [];
async function ver(t, quem) {
  await rodar(`() => { location.hash = "#/"; }`); await dormir(400); sh("logcat -c");
  await rodar(`async () => { const b = await import("/js/biblioteca.js"), p = await import("/js/player.js"); const it = b.B.itens.find((x) => x.titulo.startsWith("${t}")); location.hash = p.endereco(it.videos[0]); }`);
  await ate(`async () => { const n = await mendes.numeros(); return n && n.imagens > 3 && n.sons > 5; }`); await dormir(1000); const n = await numeros(), x = await tempo(), h = [md()]; const t0 = Date.now(); await dormir(500);
  do h.push(md()); while (new Set(h).size === 1 && Date.now() - t0 < 12000);
  const parou = new Set(h).size === 1, s = Math.round((Date.now() - t0) / 1000), n2 = await numeros(); placar.push(`${quem}${t}:${parou ? "PARADA" : "anda"}(${s}s ${n?.imagens}>${n2?.imagens}i ${x.toFixed(1)}s)`);
  if (parou) { foto(`parada-${quem}-${t}`); console.log(`REGISTRO ${quem}${t}\n` + sh("logcat -d -v time").split("\n").filter((x) => /VLC|libvlc|Surface|BufferQueue|BLAST|MTV|wm_|WindowManager|Choreo|gralloc|HWUI/.test(x) && !/Buffering|too late|CapabilitiesForType|control type/.test(x) && !/looking for|no .* modules|removing module|probing|trying/.test(x)).slice(0, 260).map((x) => "LOG " + x.slice(6, 210)).join("\n")); console.log(sh("dumpsys SurfaceFlinger --list | grep -i -E 'mendes|Surface'")); }
}
for (const antigo of [0, 0, 1, 0, 0, 1, 0, 0, 1, 0]) { const q = antigo ? "A" : "N"; try {
  await rodar(`() => { location.hash = "#/"; }`); await dormir(2000); await rodar(`async () => { Nativo.mandar(0, "antigo", ${antigo}); const b = await import("/js/banco.js"); for (const k in b.progresso) delete b.progresso[k]; }`); await dormir(300);
  await ver("Up", q); await rodar(`() => { ${el}.usarLegenda(3); }`); await dormir(1500); await rodar(`() => { ${el}.pause(); }`); await dormir(1200); sh("input keyevent BACK"); await dormir(800);
  for (const t of ["Heat", "Disco", "Imagem", "Dark", "Disco", "Heat", "Imagem"]) { await ver(t, q); if (t === "Disco") { await rodar(`() => { const e = ${el}; if (e) e.currentTime = 25; }`); await dormir(3000); } }
  } catch (e) { placar.push("ERRO " + String(e.message).slice(0, 200)); if (ws.readyState > 1) await ligar(false); }
  console.log("DIAG " + placar.splice(0).join(" "));
}
process.exit(1);
