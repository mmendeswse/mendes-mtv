/* Toca dentro da janela o que ela não entende (AVI, DVD, ISO, H.265, AC-3, DTS) e troca de áudio: o FFmpeg que vem junto lê o arquivo e
   entrega, na hora, um MP4 em pedaços. Nada é gravado em disco. A página que recebe é a js/conversa.js. */
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { Readable } = require("node:stream"), dvd = require("./dvd.cjs");

const EXE = [process.env.MTV_FFMPEG, process.resourcesPath && path.join(process.resourcesPath, "ffmpeg", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg")].find((p) => p && fs.existsSync(p)) || "ffmpeg";
const rodar = (args, entrada) => {
  const p = spawn(EXE, ["-hide_banner", "-nostdin", ...args], { stdio: [entrada ? "pipe" : "ignore", "pipe", "pipe"], windowsHide: true });
  p.erros = ""; p.stderr.on("data", (x) => { p.erros = (p.erros + x).slice(-60000); }); p.on("error", (e) => { p.erros += e.message; });
  if (entrada) { p.stdin.on("error", () => {}); entrada.on("error", () => p.stdin.destroy()); entrada.pipe(p.stdin); p.once("close", () => entrada.destroy()); }
  return p;
};
const ate = (p, ms) => new Promise((ok) => { let s = ""; const t = setTimeout(() => p.kill("SIGKILL"), ms); p.stdout.on("data", (x) => { s += x; }); p.once("close", () => { clearTimeout(t); ok(s); }); p.once("error", () => { clearTimeout(t); ok(s); }); });
const segundos = (s) => { const m = /(\d+):(\d+):([\d.]+)/.exec(s || ""); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };

/** Entende o relatório do "ffmpeg -i". */
function interpretar(t) {
  const r = { formato: /^Input #0, (.+?), from/m.exec(t)?.[1] || "", dur: segundos(/Duration: ([\d:.]+)/.exec(t)?.[1]), video: null, audios: [], legendas: [] }; let atual = null;
  for (const l of t.split(/\r?\n/)) {
    if (/^(Output #|Stream mapping)/.test(l)) break;
    const m = /^\s+Stream #0:(\d+)(?:\[0x([0-9a-f]+)\])?(?:\(([\w-]+)\))?: (Video|Audio|Subtitle): (\w+)(.*)$/.exec(l);
    if (m) {
      const [, i, id, idioma, tipo, codec, x] = m; atual = { i: +i, id: id ? parseInt(id, 16) : null, idioma: idioma && idioma !== "und" ? idioma : "", codec, titulo: "", padrao: /\(default\)/.test(x), forcada: /\(forced\)/.test(x) };
      if (tipo === "Video") { const d = /\b(\d{2,5})x(\d{2,5})\b/.exec(x); if (!r.video && d && !/attached pic/.test(x)) r.video = Object.assign(atual, { pix: /\b(yuv\w+|gray\w*|gbr\w+|rgb\w+|bgr\w+|pal8|nv12)\b/.exec(x)?.[1] || "", l: +d[1], a: +d[2] }); }
      else if (tipo === "Audio") { const c = /\b(mono|stereo|\d\.\d)\b/.exec(x)?.[1]; r.audios.push(Object.assign(atual, { canais: c === "mono" ? "mono" : c === "stereo" ? "estéreo" : c || "", taxa: +/(\d+) Hz/.exec(x)?.[1] || 0 })); }
      else r.legendas.push(Object.assign(atual, { imagem: /^(hdmv_pgs|dvd_sub|dvb_sub|xsub)/.test(codec) }));
    } else if (atual && /^\s+title\s+: /.test(l)) atual.titulo = l.replace(/^\s+title\s+: /, "").trim().slice(0, 80);
  }
  return r;
}
const guardados = new Map();                         // arquivo → { info, d }
async function abrir(arquivo) {
  const s = await fs.promises.stat(arquivo), k = `${arquivo}|${s.size}|${s.mtimeMs}`; if (guardados.has(k)) return guardados.get(k);
  let d = null, info;
  if (dvd.ehDVD(arquivo)) {
    d = await dvd.abrirDVD(arquivo); if (!d) throw new Error("dvd");
    const p = rodar(["-probesize", "30M", "-analyzeduration", "20M", "-f", "mpeg", "-i", "pipe:0"], dvd.lerDesde(d, dvd.ondeFica(d, Math.min(60, d.dur / 10)).byte)); await ate(p, 30000);
    info = { ...interpretar(p.erros), dur: d.dur, dvd: true, legendas: [] };
    info.audios = info.audios.filter((a) => a.taxa).sort((a, b) => a.id - b.id).map((a) => ({ ...a, idioma: a.idioma || d.audios[a.id & 7] || "" }));
  } else { const p = rodar(["-i", arquivo]); await ate(p, 30000); info = interpretar(p.erros); }
  if (!info.video) { console.warn("ffmpeg:", info, arquivo); throw new Error("vídeo"); }
  const r = { info, d }; if (guardados.size > 50) guardados.clear(); guardados.set(k, r); return r;
}
/** A cópia sem converter só pode começar num quadro-chave: acha o anterior a t. */
async function quadroChave(arquivo, i, t) {
  if (t <= 0) return 0;
  const s = await ate(rodar(["-v", "error", "-noaccurate_seek", "-ss", String(t), "-copyts", "-start_at_zero", "-i", arquivo, "-map", `0:${i}`, "-c", "copy", "-frames:v", "1", "-f", "framecrc", "-"]), 15000);
  const tb = /#tb 0: (\d+)\/(\d+)/.exec(s), l = /^0,\s*-?\d+,\s*(-?\d+),/m.exec(s); if (!tb || !l) return null;
  return Math.max(0, (+l[1] * +tb[1]) / +tb[2]);
}
let vivo = null, vez = 0; const extras = new Set();
const parar = () => { vez++; vivo?.kill("SIGKILL"); vivo = null; for (const p of extras) p.kill("SIGKILL"); };
/** t: segundos; audio: número da faixa; copiar: 1 se a janela já entende a imagem; queimar: legenda em imagem para desenhar por cima. */
async function tocar(arquivo, { t = 0, audio = null, copiar = false, queimar = null }) {
  const minha = ++vez, { info, d } = await abrir(arquivo), v = info.video, args = ["-v", "error"]; let inicio = Math.max(0, t), entrada = null;
  if (queimar !== null || d) copiar = false;
  if (copiar) { const q = await quadroChave(arquivo, v.i, t); if (q === null) copiar = false; else inicio = Math.min(q, t); }
  if (d) { const o = dvd.ondeFica(d, t); inicio = o.t; entrada = dvd.lerDesde(d, o.byte); args.push("-probesize", "20M", "-analyzeduration", "10M", "-fflags", "+genpts", "-f", "mpeg", "-i", "pipe:0"); }
  else { if (copiar && t > 0) args.push("-noaccurate_seek"); if (t > 0) args.push("-ss", String(copiar ? t : inicio)); args.push(...(copiar ? [] : ["-hwaccel", "auto"]), "-fflags", "+genpts", "-i", arquivo); }
  // no DVD a ordem das faixas muda de um ponto para outro: vale o número de identificação
  const faixa = (x) => (d && x.id ? `0:i:${x.id}` : `0:${x.i}`), a = info.audios.find((x) => x.i === audio) || info.audios[0], l = info.legendas.find((x) => x.i === queimar && x.imagem);
  const larg = Math.min(1920, v.l), filtro = `yadif=deint=interlaced,scale='trunc(min(${larg},iw*if(gt(sar,0),sar,1))/2)*2':'trunc(ow/dar/2)*2',setsar=1,format=yuv420p`;
  if (copiar) args.push("-map", faixa(v), "-c:v", "copy", ...(v.codec === "hevc" ? ["-tag:v", "hvc1"] : []));
  else {
    if (l) args.push("-filter_complex", `[${faixa(l)}][${faixa(v)}]scale2ref=w=iw:h=ow/mdar[s][b];[b][s]overlay=(W-w)/2:H-h:eof_action=pass,${filtro}[v]`, "-map", "[v]"); else args.push("-map", faixa(v), "-vf", filtro);
    args.push("-c:v", "libx264", "-preset", v.l * v.a > 1e6 ? "superfast" : "veryfast", "-crf", "20", "-maxrate", "12M", "-bufsize", "12M", "-g", "48", "-profile:v", "high", "-pix_fmt", "yuv420p", "-fps_mode", "vfr");
  }
  if (a) args.push("-map", faixa(a) + "?", "-c:a", "aac", "-b:a", "192k", "-ac", "2", "-ar", "48000", "-af", "aresample=async=1:min_hard_comp=0.1");
  args.push("-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1", "-avoid_negative_ts", "make_zero", "-max_muxing_queue_size", "4096", "-f", "mp4", "-movflags", "empty_moov+default_base_moof+frag_keyframe+negative_cts_offsets", "pipe:1");
  if (minha !== vez) { entrada?.destroy(); return new Response("", { status: 409 }); }       // já pediram outro vídeo enquanto este era preparado
  vivo?.kill("SIGKILL"); return entregar(vivo = rodar(args, entrada), { "content-type": "video/mp4", "x-inicio": String(inicio), "x-copia": copiar ? "1" : "" });
}
/** Legenda de texto de dentro do arquivo, em SRT. Chega aos poucos: o arquivo é lido inteiro. */
async function legenda(arquivo, i) { const p = rodar(["-v", "error", "-i", arquivo, "-map", `0:${i}`, "-c:s", "srt", "-flush_packets", "1", "-f", "srt", "pipe:1"]); extras.add(p); p.once("close", () => extras.delete(p)); return entregar(p, { "content-type": "text/plain; charset=utf-8" }); }
/** Ouve o vídeo inteiro, sem a imagem, para saber onde há voz. No 5.1, as falas ficam no canal do meio. */
async function voz(arquivo, medidor, aoAndar) {
  const { info, d } = await abrir(arquivo), a = info.audios.find((x) => x.padrao) || info.audios[0]; if (!a) return null;
  const som = `${/^[567]\.\d/.test(a.canais) ? "pan=stereo|c0=FC|c1=FC," : ""}aresample=8000:async=1:first_pts=0`;
  const p = rodar(["-v", "error", ...(d ? ["-probesize", "20M", "-analyzeduration", "10M", "-fflags", "+genpts", "-f", "mpeg", "-i", "pipe:0"] : ["-vn", "-sn", "-dn", "-i", arquivo]), "-map", d && a.id ? `0:i:${a.id}` : `0:${a.i}`, "-af", som, "-ac", "2", "-f", "s16le", "pipe:1"], d ? dvd.lerDesde(d, 0) : null);
  extras.add(p); try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* segue na prioridade comum */ }
  p.stdout.on("data", (x) => { medidor.por(x); aoAndar(info.dur ? Math.min(1, medidor.segundos / info.dur) : 0); });
  const cod = await new Promise((ok) => { p.once("close", ok); p.once("error", () => ok(-1)); }); extras.delete(p);
  if (p.killed) throw new Error("parou"); if (cod && medidor.segundos < info.dur * 0.9) { console.warn("ffmpeg:", p.erros.slice(-800)); return null; }
  return medidor.fim();
}
const pararVoz = () => { for (const p of extras) if (p.spawnargs.includes("s16le")) p.kill("SIGKILL"); };
async function entregar(p, headers) {
  const ok = await new Promise((r) => { p.stdout.once("readable", () => r(p.stdout.readableLength > 0)); p.once("close", () => r(false)); p.once("error", () => r(false)); });
  if (!ok) { if (p.erros) console.warn("ffmpeg:", p.erros.slice(-1500)); return new Response("", { status: 500 }); }
  p.stdout.once("close", () => { if (p.exitCode === null) p.kill("SIGKILL"); });
  return new Response(Readable.toWeb(p.stdout), { headers });
}
module.exports = { info: async (a) => (await abrir(a)).info, tocar, legenda, voz, pararVoz, parar, interpretar };
