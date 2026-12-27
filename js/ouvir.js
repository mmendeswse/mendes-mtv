/* Worker do js/servico.js: ouve o vídeo do HD com o FFmpeg que roda no navegador (assets/ouvir). Nada sai do aparelho e nada é gravado.
   No programa, quem faz isto é o computador/converter.cjs. */
import criar from "../assets/ouvir/ffmpeg-core.js";
import { medidor } from "./opensubtitles.js";

async function abrir() {
  const r = await fetch(new URL("../assets/ouvir/ffmpeg-core.wasm.z", import.meta.url)); if (!r.ok) throw new Error("ffmpeg " + r.status);
  // este pacote só aceita o endereço do .wasm depois de um "#"
  const wasmURL = URL.createObjectURL(await new Response(r.body.pipeThrough(new DecompressionStream("gzip")), { headers: { "content-type": "application/wasm" } }).blob());
  try { return await criar({ mainScriptUrlOrBlob: "#" + btoa(JSON.stringify({ wasmURL })) }); } finally { URL.revokeObjectURL(wasmURL); }
}
self.onmessage = async ({ data: arquivo }) => {
  try {
    const M = await abrir(), F = M.FS, m = medidor(); let texto = "", vez = 0, dur = 0;
    F.mkdir("/v"); F.mount(F.filesystems.WORKERFS, { blobs: [{ name: "video", data: arquivo }] }, "/v");
    M.setLogger((x) => { if (texto.length < 60000) texto += x.message + "\n"; });
    M.exec("-hide_banner", "-i", "/v/video");
    const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(texto); if (d) dur = +d[1] * 3600 + +d[2] * 60 + +d[3];
    const sons = [...texto.matchAll(/Stream #0:(\d+)[^\n]*?: Audio: ([^\n]*)/g)].map(([, i, x]) => ({ i, x })), a = sons.find((s) => /\(default\)/.test(s.x)) || sons[0];
    if (!a) return postMessage({ perfil: null });
    // o som vai direto para a conta, sem ocupar a memória com o filme inteiro
    const dev = F.makedev(64, 7); F.registerDevice(dev, { open: (s) => { s.seekable = false; }, close() {}, read: () => 0, write(_, b, de, n) { m.por(new Uint8Array(b.buffer, b.byteOffset + de, n).slice()); if (dur && Date.now() - vez > 500) { vez = Date.now(); postMessage({ parte: Math.min(1, m.segundos / dur) }); } return n; } }); F.mkdev("/voz", dev);
    // no 5.1, as falas ficam no canal do meio
    const cod = M.exec("-v", "error", "-vn", "-sn", "-dn", "-i", "/v/video", "-map", `0:${a.i}`, "-af", `${/, [567]\.\d/.test(a.x) ? "pan=stereo|c0=FC|c1=FC," : ""}aresample=8000:async=1:first_pts=0`, "-ac", "2", "-f", "s16le", "/voz");
    if (cod && m.segundos < dur * 0.9) { console.warn("ffmpeg:", texto.slice(-800)); return postMessage({ perfil: null }); }
    postMessage({ perfil: m.fim() });
  } catch (e) { postMessage({ erro: String(e?.message || e) }); }
};
