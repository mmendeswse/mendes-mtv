// Para os testes: um OpenSubtitles de mentira e um som com “falas” em horas conhecidas.
import http from "node:http"; import fs from "node:fs";
/** Falas em tempos irregulares, sempre as mesmas. */
export function falas(n, semente = 7) { let s = semente * 7919, x = 4; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, l = []; for (let i = 0; i < n; i++) { const d = 1 + r() * 2.5; l.push([x, x + d]); x += d + 0.4 + (r() < 0.25 ? r() * 9 : r() * 1.5); } return l; }
const hora = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
export const srt = (l, texto = "Fala de teste número") => l.map(([a, b], i) => `${i + 1}\n${hora(a)} --> ${hora(b)}\n${`${texto} ${i + 1} `.padEnd((b - a) * 14, "a")}\n`).join("\n");
/** WAV mono de 16 kHz: chiado o tempo todo e um tom mais forte durante as falas. */
export function wav(arquivo, l, dur) {
  const N = 16000 * dur, b = Buffer.alloc(44 + N * 2); b.write("RIFF"); b.writeUInt32LE(36 + N * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(N * 2, 40);
  let s = 1; for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; b.writeInt16LE(Math.round((s / 2147483647 - 0.5) * 1500), 44 + i * 2); }
  for (const [de, ate] of l) for (let i = Math.round(de * 16000); i < Math.min(N, ate * 16000); i++) b.writeInt16LE(b.readInt16LE(44 + i * 2) + Math.round(6000 * Math.sin(i * 0.25) * (0.6 + 0.4 * Math.sin(i / 1200))), 44 + i * 2);
  fs.writeFileSync(arquivo, b);
}
/** achados: (consulta) => lista de { id, hash?, lingua?, nome?... }; textos: id → srt. */
export async function servidor({ achados, textos, limite = 20 }) {
  const pedidos = []; let feitos = 0, base;
  const s = http.createServer((q, r) => {
    let corpo = ""; q.on("data", (x) => { corpo += x; }); q.on("end", () => {
      const u = new URL(q.url, base), dizer = (c, x) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(x)); }; pedidos.push({ rota: u.pathname, q: Object.fromEntries(u.searchParams), busca: u.search, corpo: corpo && JSON.parse(corpo), cab: q.headers });
      if (u.pathname.startsWith("/arquivo/")) { r.writeHead(200); return r.end(textos[u.pathname.split("/")[2]]); }
      if (q.headers["api-key"] !== "chave-boa") return dizer(403, { message: "You cannot consume this service" });
      if (u.pathname === "/login") return JSON.parse(corpo).password === "senha-boa" ? dizer(200, { user: { allowed_downloads: limite }, token: "ficha", base_url: "api.opensubtitles.com", status: 200 }) : dizer(401, { message: "Error, invalid username/password", status: 401 });
      if (u.pathname === "/subtitles") return dizer(200, { data: achados(Object.fromEntries(u.searchParams)).map((x) => ({ attributes: { language: x.lingua || "pt-BR", download_count: x.baixadas || 0, moviehash_match: !!x.hash, release: x.nome || "", machine_translated: !!x.maquina, files: Array.from({ length: x.partes || 1 }, () => ({ file_id: x.id, file_name: x.nome || "" })) } })) });
      if (u.pathname === "/download") { if (feitos >= limite) return dizer(406, { requests: feitos + 1, remaining: -1, message: `You have downloaded your allowed ${limite} subtitles for 24h.`, reset_time_utc: new Date(Date.now() + 36e5).toISOString() }); feitos++; return dizer(200, { link: `${base}/arquivo/${JSON.parse(corpo).file_id}`, remaining: limite - feitos }); }
      dizer(404, {});
    });
  });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${s.address().port}`;
  return { base, pedidos, fechar: () => s.close() };
}
