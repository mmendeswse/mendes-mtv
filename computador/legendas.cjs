/* Legendas em português: fala com o OpenSubtitles, mede onde há voz no vídeo e grava a legenda ao lado dele. Nunca troca um arquivo que já existe.
   Quem escolhe a legenda e acerta os tempos é a página (js/baixar.js e js/sincronia.js). */
const fs = require("node:fs"), path = require("node:path");
const API = process.env.MTV_LEGENDAS || "https://api.opensubtitles.com/api/v1", DO_SERVICO = (h) => /(^|\.)opensubtitles\.com$/.test(h);
class Falha extends Error { constructor(tipo, mais) { super(tipo); this.tipo = tipo; this.mais = mais; } }

/** A “impressão digital” que o OpenSubtitles usa: tamanho mais a soma dos primeiros e dos últimos 64 KB. */
async function digital(arquivo) {
  const h = await fs.promises.open(arquivo, "r");
  try {
    const n = (await h.stat()).size, P = 65536; if (n < P * 2) return "";
    let s = BigInt(n); const b = Buffer.alloc(P);
    for (const pos of [0, n - P]) { const { bytesRead } = await h.read(b, 0, P, pos); if (bytesRead < P) return ""; for (let i = 0; i < P; i += 8) s = BigInt.asUintN(64, s + b.readBigUInt64LE(i)); }
    return s.toString(16).padStart(16, "0");
  } finally { await h.close(); }
}

/** pedir: o fetch do programa. conta: () => ({ chave, usuario, senha }). */
function servico(pedir, conta, versao) {
  let ficha = null;                                  // entrada na conta: { de, token, base }
  const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function api(rota, { corpo, token, base = API, vez = 0 } = {}) {
    const { chave } = conta(); if (!chave) throw new Falha("semchave");
    let r, x; try {
      r = await pedir(base + rota, { method: corpo ? "POST" : "GET", signal: AbortSignal.timeout(30000), body: corpo && JSON.stringify(corpo),
        headers: { "Api-Key": chave, "User-Agent": `MendesMTV v${versao}`, Accept: "application/json", "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) } });
      x = await r.json().catch(() => ({}));
    } catch (e) { throw new Falha("rede", e.message); }
    if (r.ok) return x;
    if ((r.status === 429 || r.status >= 500) && vez < 2) { await dormir(process.env.MTV_LEGENDAS ? 50 : 1500 * (vez + 1)); return api(rota, { corpo, token, base, vez: vez + 1 }); }
    const m = String(x.message || x.errors || "");
    if (x.remaining !== undefined || r.status === 407 || /quota|allowed \d+/i.test(m)) throw new Falha("limite", x.reset_time_utc || "");
    throw new Falha(r.status === 403 ? "chave" : [400, 401, 406].includes(r.status) ? "conta" : r.status === 429 ? "espera" : "servico", r.status);
  }
  async function entrar(deNovo) {
    const { chave, usuario, senha } = conta(), de = [chave, usuario, senha].join("\n"); if (!usuario || !senha) return {};
    if (!deNovo && ficha?.de === de && Date.now() - ficha.em < 12 * 36e5) return ficha;
    const r = await api("/login", { corpo: { username: usuario, password: senha } }); let base = API;
    try { const u = new URL(/^https?:/.test(r.base_url) ? r.base_url : "https://" + r.base_url); if (!process.env.MTV_LEGENDAS && u.protocol === "https:" && DO_SERVICO(u.host)) base = `https://${u.host}/api/v1`; } catch { /* fica no endereço comum */ }
    return (ficha = { de, em: Date.now(), token: r.token, base, limite: r.user?.allowed_downloads });
  }
  /** O serviço pede os nomes em minúsculas e em ordem. */
  const procurar = (q) => api("/subtitles?" + new URLSearchParams(Object.entries({ ...q, languages: "pt-br,pt-pt" }).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v).toLowerCase()]).sort(([a], [b]) => (a < b ? -1 : 1))));
  const resumo = ({ attributes: x = {} }) => { const f = x.feature_details || {}; return { id: x.files?.[0]?.file_id, partes: x.files?.length || 0, lingua: String(x.language || "").toLowerCase(), hash: !!x.moviehash_match, nome: [x.release, x.files?.[0]?.file_name].filter(Boolean).join(" "), baixadas: x.download_count || 0,
    confiavel: !!x.from_trusted, maquina: !!(x.machine_translated || x.ai_translated), surdos: !!x.hearing_impaired, soEstrangeiro: !!x.foreign_parts_only, tmdb: f.parent_tmdb_id || f.tmdb_id || null, t: f.season_number ?? null, e: f.episode_number ?? null }; };
  return {
    async testar() { const f = await entrar(true); if (!f.token) await procurar({ tmdb_id: 949 }); return { limite: f.limite ?? null }; },
    async buscar(arquivo, perguntas) {
      const hash = arquivo ? await digital(arquivo).catch(() => "") : "", l = new Map();
      for (const q of [...(hash ? [{ moviehash: hash }] : []), ...perguntas]) for (const d of (await procurar(q)).data || []) { const x = resumo(d); if (!q.moviehash) x.hash = false; if (x.id && !l.get(x.id)?.hash) l.set(x.id, x); }
      return [...l.values()];
    },
    async baixar(id) {
      const pedirLink = async (f) => api("/download", { corpo: { file_id: id, sub_format: "srt" }, token: f.token, base: f.base });
      let r; try { r = await pedirLink(await entrar()); } catch (e) { if (e.tipo !== "conta" || !ficha) throw e; r = await pedirLink(await entrar(true)); }     // a entrada vence depois de um dia
      const u = new URL(r.link); if (!process.env.MTV_LEGENDAS && (u.protocol !== "https:" || !DO_SERVICO(u.host))) throw new Falha("servico", "link");
      let b; try { const x = await pedir(u.href, { signal: AbortSignal.timeout(30000) }); if (!x.ok) throw new Error(x.status); b = await x.arrayBuffer(); } catch (e) { throw new Falha("rede", e.message); }
      if (b.byteLength > 5e6) throw new Falha("servico", "tamanho");
      return { dados: b, restam: r.remaining ?? null };
    }
  };
}

/** Vai recebendo o som (8 kHz, dois canais) e devolve, a cada 0,03 s, a força da voz: o que está no meio, menos o que está só nos lados. */
function medidor() {
  const N = 240, saida = []; let resto = Buffer.alloc(0), y = 0, x1 = 0, z = 0, w1 = 0;
  return {
    por(b) {
      const t = resto.length ? Buffer.concat([resto, b]) : b, q = Math.floor(t.length / (N * 4));
      for (let i = 0, p = 0; i < q; i++) {
        let e = 0, d = 0;
        for (let j = 0; j < N; j++, p += 4) { const l = t.readInt16LE(p), r = t.readInt16LE(p + 2), m = (l + r) / 2, s = (l - r) / 2; y = 0.85 * (y + m - x1); x1 = m; z = 0.85 * (z + s - w1); w1 = s; e += y * y; d += z * z; }
        saida.push(Math.log(Math.max(0, e - 3 * d) / N + 100));
      }
      resto = Buffer.from(t.subarray(q * N * 4));
    },
    get segundos() { return saida.length * 0.03; },
    fim: () => Float32Array.from(saida)
  };
}

/** Grava ao lado do vídeo, com o mesmo nome. Se já houver uma, a nova ganha um número. */
async function gravar(video, texto) {
  const base = path.join(path.dirname(video), path.basename(video, path.extname(video))) + ".pt-BR";
  for (let n = 1; n < 50; n++) {
    const alvo = `${base}${n > 1 ? "." + n : ""}.srt`; let h;
    try { h = await fs.promises.open(alvo, "wx"); } catch (e) { if (e.code === "EEXIST") continue; throw e; }
    try { await h.writeFile("\ufeff" + texto); await h.close(); return alvo; } catch (e) { await h.close().catch(() => {}); await fs.promises.unlink(alvo).catch(() => {}); throw e; }
  }
  throw new Error("muitas");
}
module.exports = { servico, medidor, gravar, digital, Falha };
