/* Abre o arquivo no VLC do computador e acompanha onde a pessoa está, para o "Continuar" funcionar igual. */
const fs = require("node:fs"), path = require("node:path"), net = require("node:net"), { spawn, execFile } = require("node:child_process"), { pathToFileURL } = require("node:url"), { randomBytes } = require("node:crypto");

/** Um VLC portátil na pasta do programa ("VLC", "vlc-3.0.21", "VLCPortable"), para computadores sem VLC. */
function portatil() {
  const dir = process.env.MTV_PROGRAMA || path.dirname(process.execPath); let l = [];
  try { l = fs.readdirSync(dir).filter((n) => /^vlc/i.test(n)); } catch { /* sem acesso */ }
  return l.flatMap((n) => [path.join(dir, n, "vlc.exe"), path.join(dir, n, "App", "vlc", "vlc.exe")]);
}
async function achar() {
  const l = [process.env.MTV_VLC];
  if (process.platform === "win32") {
    for (const p of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.ProgramW6432]) if (p) l.push(path.join(p, "VideoLAN", "VLC", "vlc.exe"));
    for (const k of ["HKLM\\SOFTWARE\\VideoLAN\\VLC", "HKLM\\SOFTWARE\\WOW6432Node\\VideoLAN\\VLC"]) {
      const r = await new Promise((ok) => execFile("reg", ["query", k, "/v", "InstallDir"], { windowsHide: true }, (e, x) => ok(e ? "" : x)));
      const m = /REG_SZ\s+(.+?)\s*$/m.exec(r); if (m) l.push(path.join(m[1], "vlc.exe"));
    }
  } else l.push("/usr/bin/vlc", "/Applications/VLC.app/Contents/MacOS/VLC");
  l.push(...portatil());
  return l.find((p) => p && fs.existsSync(p)) || null;
}
const portaLivre = () => new Promise((ok, erro) => { const s = net.createServer().once("error", erro).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

let atual = null;
/** aoAndar recebe { t, d } a cada 2 s e { fim: true, t, d } quando o VLC fecha. */
async function tocar(arquivo, { tempo = 0, legenda = null } = {}, aoAndar) {
  const exe = await achar(); if (!exe) return false;
  if (atual) { atual.trocado = true; atual.kill(); }
  const porta = await portaLivre(), senha = randomBytes(12).toString("hex");
  const dvd = /[\\/]VIDEO_TS[\\/]VTS_\d+_1\.VOB$/i.test(arquivo), alvo = dvd ? pathToFileURL(path.dirname(arquivo)).href.replace(/^file:/, "dvd:") : arquivo;
  const op = ["--fullscreen", "--play-and-exit", "--no-one-instance", "--no-video-title-show", "--extraintf=http", "--http-host=127.0.0.1", `--http-port=${porta}`, `--http-password=${senha}`];
  if (tempo > 5 && !dvd) op.push(`--start-time=${Math.floor(tempo)}`);
  if (legenda) op.push(`--sub-file=${legenda}`);
  const p = atual = spawn(exe, [...op, ...(process.env.MTV_VLC_OPCOES || "").split(" ").filter(Boolean), "--", alvo], { stdio: "ignore" });
  const abriu = await new Promise((ok) => { p.once("spawn", () => ok(true)); p.once("error", () => ok(false)); });
  if (!abriu) { atual = null; return false; }
  let ultimo = { t: 0, d: 0 };
  const cab = { Authorization: "Basic " + Buffer.from(":" + senha).toString("base64") };
  const relogio = setInterval(async () => {
    try {
      const s = await (await fetch(`http://127.0.0.1:${porta}/requests/status.json`, { headers: cab, signal: AbortSignal.timeout(1500) })).json();
      if (s.length > 0 && s.state !== "stopped" && !(dvd && s.length < 600)) { ultimo = { t: s.time, d: s.length }; aoAndar(ultimo); }   // no DVD, os menus não contam
    } catch { /* o VLC ainda está abrindo, ou já fechou */ }
  }, 2000);
  p.once("exit", () => { clearInterval(relogio); if (atual === p) atual = null; aoAndar({ ...ultimo, fim: true, trocado: !!p.trocado }); });
  return true;
}
module.exports = { achar, tocar, tocando: () => !!atual };
