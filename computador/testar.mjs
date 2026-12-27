// Abre o programa instalado e confere, pela porta de depuração, que a página carregou, lê a pasta e entrega trechos de vídeo.
import { spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import assert from "node:assert/strict";
const base = fs.mkdtempSync(path.join(os.tmpdir(), "mtv-")), pasta = path.join(base, "Filmes e Séries");
fs.mkdirSync(path.join(pasta, "Séries", "Dark"), { recursive: true });
fs.writeFileSync(path.join(pasta, "Heat (1995).mkv"), "0123456789"); fs.writeFileSync(path.join(pasta, "Séries", "Dark", "Dark #1 100% é.S01E01.avi"), "x");
const p = spawn(process.argv[2], ["--remote-debugging-port=9333", ...process.argv.slice(3)], { env: { ...process.env, MTV_DADOS: path.join(base, "dados"), MTV_PASTA: pasta }, stdio: "inherit" });
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
try {
  let alvo; for (let i = 0; i < 60 && !alvo; i++) { await dormir(500); try { alvo = (await (await fetch("http://127.0.0.1:9333/json")).json()).find((x) => x.type === "page" && x.url.startsWith("app://")); } catch { /* abrindo */ } }
  assert.ok(alvo, "a janela não abriu");
  const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0; const rodar = (f) => new Promise((ok, no) => { const id = ++n; ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id !== id) return; const r = m.result; if (m.error || r.exceptionDetails) no(new Error(JSON.stringify(m.error || r.exceptionDetails))); else ok(r.result.value); }); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: `(${f})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
  // a janela aparece na lista antes de a página acabar de abrir, e um comando dado nessa hora se perde
  for (let i = 0; ; i++) { if (await rodar(`() => location.protocol === "app:" && document.readyState === "complete"`).catch(() => false)) break; assert.ok(i < 120, "a página não abriu"); await dormir(250); }
  await rodar(`async () => { for (let i = 0; i < 40 && !document.querySelector("[data-acao=pasta]"); i++) await new Promise((r) => setTimeout(r, 250)); document.querySelector("[data-acao=pasta]").click(); for (let i = 0; i < 40 && !document.querySelector(".cartao"); i++) await new Promise((r) => setTimeout(r, 250)); }`);
  const r = await rodar(`async () => ({ titulo: document.title, cartoes: [...document.querySelectorAll('[data-fila=novos] .cartao')].map((x) => x.title).sort(), trecho: await (await fetch("midia/Heat%20(1995).mkv", { headers: { Range: "bytes=3-5" } })).text(), fora: (await fetch("midia/..%5C..%5Csegredo.txt")).status, sw: !!(await navigator.serviceWorker.ready), arquivo: await mendes.info("Séries/Dark/Dark #1 100% é.S01E01.avi") })`);
  console.log(r);
  assert.equal(r.titulo, "Mendes MTV"); assert.deepEqual(r.cartoes, ["Dark", "Heat"]); assert.equal(r.trecho, "345"); assert.equal(r.fora, 404); assert.ok(r.sw); assert.equal(r.arquivo.tamanho, 1);
  const t = await rodar(`() => new Promise((ok, no) => { const w = new Worker("js/tradutor.js"); w.onmessage = (e) => { w.terminate(); e.data.erro ? no(new Error(e.data.erro)) : ok(e.data.textos[0]); }; w.onerror = (e) => no(new Error(e.message || "tradutor")); w.postMessage(["A detective returns home to protect his family."]); })`); console.log(t); assert.match(t, /família/);       // traduz sem internet
  console.log("ok: o programa abriu e leu a pasta");
} finally { p.kill(); }
process.exit(0);
