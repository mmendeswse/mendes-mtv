// No Windows: põe o programa num HD de mentira (exFAT), troca a letra do HD, abre de lá, e depois copia os vídeos para um "computador novo".
// Uso: node testar-hd.mjs "…\MENDES MTV.exe" X Y      (X: letra atual do disco; Y: letra livre)
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import assert from "node:assert/strict";
const [exe, X, Y] = process.argv.slice(2), base = fs.mkdtempSync(path.join(os.tmpdir(), "mtv-hd-")), dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NOME = "Filmes e Séries", pasta = `${X}:\\${NOME}`;
fs.mkdirSync(path.join(pasta, "Séries", "Dark"), { recursive: true });
fs.writeFileSync(path.join(pasta, "Heat (1995).mkv"), Buffer.alloc(5e6, 7)); fs.writeFileSync(path.join(pasta, "Séries", "Dark", "Dark #1 100% é.S01E01.avi"), "x");
let porta = 9340;
async function abrir(prog, env) {
  const n = ++porta, limpo = { ...process.env, MTV_OUTRO_DISCO: "1", ...env }, p = spawn(prog, [`--remote-debugging-port=${n}`], { env: limpo, stdio: "inherit" });
  let alvo; for (let i = 0; i < 90 && !alvo; i++) { await dormir(500); try { alvo = (await (await fetch(`http://127.0.0.1:${n}/json`)).json()).find((x) => x.type === "page" && x.url.startsWith("app://")); } catch { /* abrindo */ } }
  assert.ok(alvo, "a janela não abriu");
  const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let c = 0;
  const rodar = (f) => new Promise((ok, no) => { const id = ++c, ouvir = (e) => { const m = JSON.parse(e.data); if (m.id !== id) return; ws.removeEventListener("message", ouvir); if (m.error || m.result.exceptionDetails) no(new Error(JSON.stringify(m.error || m.result.exceptionDetails))); else ok(m.result.result.value); }; ws.addEventListener("message", ouvir); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: `(${f})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
  // a janela aparece na lista antes de a página acabar de abrir, e um comando dado nessa hora se perde
  for (let i = 0; ; i++) { if (await rodar(`() => location.protocol === "app:" && document.readyState === "complete"`).catch(() => false)) break; assert.ok(i < 120, "a página não abriu"); await dormir(250); }
  const ate = async (f, seg = 60) => { for (let i = 0; i < seg * 4; i++) { try { const r = await rodar(f); if (r) return r; } catch { /* recarregando */ } await dormir(250); } throw new Error("demorou: " + f + " | " + (await rodar(`() => document.body.innerText.slice(0, 1500)`))); };
  const fechar = async () => { const saiu = new Promise((ok) => p.once("exit", ok)); await rodar(`() => { setTimeout(() => close(), 50); }`); await Promise.race([saiu, dormir(15000)]); if (p.exitCode === null) p.kill(); await dormir(1500); };
  return { rodar, ate, fechar };
}
const escolher = `() => { const b = document.querySelector("#tela [data-acao=pasta]"); b?.click(); return !!b; }`, texto = (t) => `() => (document.querySelector("#a-mudar")?.textContent || "").includes(${JSON.stringify(t)}) && document.querySelector("#a-mudar").textContent`;
const estado = `async () => { const b = await import("/js/banco.js"); return { chave: b.ajustes.chave, prog: localStorage["mendes-mtv:progresso"] || "", imagem: (await guarda.ler("imagens", "w500/teste.jpg"))?.dados?.byteLength || 0, cartoes: [...document.querySelectorAll("[data-fila=novos] .cartao")].map((x) => x.title).sort(), trecho: (await (await fetch("midia/Heat%20(1995).mkv", { headers: { Range: "bytes=3-5" } })).arrayBuffer()).byteLength }; }`;

let j = await abrir(exe, { MTV_DADOS: path.join(base, "pc1"), MTV_PASTA: pasta });
await j.ate(escolher); await j.ate(`() => document.querySelector("[data-mudar=hd]")`.replace("=> ", "=> !!"));
await j.rodar(`async () => { const b = await import("/js/banco.js"); b.ajustes.chave = "CHAVE"; b.salvarAjustes(); localStorage["mendes-mtv:progresso"] = JSON.stringify({ "filme:heat:1995": { t: 77, d: 100, v: false, q: 5 } }); await guarda.gravar("imagens", "w500/teste.jpg", new Response(new Uint8Array(12345), { headers: { "content-type": "image/jpeg" } })); document.querySelector("[data-mudar=hd]").click(); }`);
console.log(await j.ate(`() => { const t = document.querySelector("#a-mudar > p")?.textContent || ""; return /^(Pronto|Não|O )/.test(t) && t; }`, 180)); await j.fechar();
const noHD = (l) => `${l}:\\MENDES MTV\\MENDES MTV.exe`; assert.ok(fs.existsSync(noHD(X)), "o programa não foi para o HD");

const roteiro = path.join(base, "letra.txt"); fs.writeFileSync(roteiro, `select volume ${X}\r\nremove letter=${X}\r\nassign letter=${Y}\r\n`); execFileSync("diskpart", ["/s", roteiro], { stdio: "inherit" });
assert.ok(!fs.existsSync(pasta) && fs.existsSync(noHD(Y)), "a letra não mudou");
j = await abrir(noHD(Y), {}); await j.ate(`() => document.querySelectorAll("[data-fila=novos] .cartao").length === 2`); let e = await j.rodar(estado); console.log("do HD:", e);
assert.equal(e.chave, "CHAVE"); assert.match(e.prog, /77/); assert.equal(e.imagem, 12345); assert.deepEqual(e.cartoes, ["Dark", "Heat"]); assert.equal(e.trecho, 3);
assert.equal((await j.rodar(`() => mendes.lugar()`)).portatil, true); await j.fechar();

const videos = path.join(base, "Vídeos"); fs.mkdirSync(videos);
j = await abrir(exe, { MTV_DADOS: path.join(base, "pc2"), MTV_PASTA: `${Y}:\\${NOME}`, MTV_DESTINO: videos });
await j.ate(escolher); await j.ate(texto("foram juntados")); await j.rodar(`() => document.querySelector("[data-mudar=aqui]").click()`);
console.log(await j.ate(texto("Os vídeos estão em"), 120)); e = await j.rodar(estado); console.log("computador novo:", e);
assert.equal(e.chave, "CHAVE"); assert.match(e.prog, /77/); assert.equal(e.imagem, 12345); assert.deepEqual(e.cartoes, ["Dark", "Heat"]);
assert.equal(fs.statSync(path.join(videos, NOME, "Heat (1995).mkv")).size, 5e6); assert.ok(fs.existsSync(path.join(videos, NOME, "Séries", "Dark", "Dark #1 100% é.S01E01.avi"))); assert.ok(fs.existsSync(`${Y}:\\${NOME}\\Heat (1995).mkv`));
await j.fechar(); console.log("ok: HD e computador"); process.exit(0);
