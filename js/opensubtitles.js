/* A conversa com o OpenSubtitles e a medida das vozes: o mesmo código no programa (computador/legendas.cjs) e no site (js/servico.js). */
const DO_SERVICO = (h) => /(^|\.)opensubtitles\.com$/.test(h);
export class Falha extends Error { constructor(tipo, mais) { super(tipo); this.tipo = tipo; this.mais = mais; } }

/** A “impressão digital” que o OpenSubtitles usa: tamanho mais a soma dos primeiros e dos últimos 64 KB. ler(de, quantos) devolve os bytes. */
export async function digital(n, ler) {
  const P = 65536; if (n < P * 2) return ""; let s = BigInt(n);
  for (const pos of [0, n - P]) { const b = await ler(pos, P); if (b.byteLength < P) return ""; const v = new DataView(b.buffer, b.byteOffset, P); for (let i = 0; i < P; i += 8) s = BigInt.asUintN(64, s + v.getBigUint64(i, true)); }
  return s.toString(16).padStart(16, "0");
}

/** pedir: o fetch. conta: () => ({ chave, usuario, senha }). digital: (vídeo) => a impressão digital. teste: endereço de mentira, só nos testes do programa. */
export function servico({ pedir, conta, versao, digital, teste = "", navegador = false }) {
  const API = teste || "https://api.opensubtitles.com/api/v1";
  let ficha = null;                                  // entrada na conta: { de, token, base }
  const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function api(rota, { corpo, token, base = API, vez = 0 } = {}) {
    const { chave } = await conta(); if (!chave) throw new Falha("semchave");
    let r, x; try {
      r = await pedir(base + rota, { method: corpo ? "POST" : "GET", signal: AbortSignal.timeout(30000), body: corpo && JSON.stringify(corpo),
        headers: { "Api-Key": chave, [navegador ? "X-User-Agent" : "User-Agent"]: `MendesMTV v${versao}`, Accept: "application/json", "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) } });
      x = await r.json().catch(() => ({}));
    } catch (e) { throw new Falha("rede", e.message); }
    if (r.ok) return x;
    if ((r.status === 429 || r.status >= 500) && vez < 2) { await dormir(teste ? 50 : 1500 * (vez + 1)); return api(rota, { corpo, token, base, vez: vez + 1 }); }
    const m = String(x.message || x.errors || "");
    if (x.remaining !== undefined || r.status === 407 || /quota|allowed \d+/i.test(m)) throw new Falha("limite", x.reset_time_utc || "");
    throw new Falha(r.status === 403 ? "chave" : [400, 401, 406].includes(r.status) ? "conta" : r.status === 429 ? "espera" : "servico", r.status);
  }
  async function entrar(deNovo) {
    const { chave, usuario, senha } = await conta(), de = [chave, usuario, senha].join("\n"); if (!usuario || !senha) return {};
    if (!deNovo && ficha?.de === de && Date.now() - ficha.em < 12 * 36e5) return ficha;
    const r = await api("/login", { corpo: { username: usuario, password: senha } }); let base = API;
    try { const u = new URL(/^https?:/.test(r.base_url) ? r.base_url : "https://" + r.base_url); if (!teste && u.protocol === "https:" && DO_SERVICO(u.host)) base = `https://${u.host}/api/v1`; } catch { /* fica no endereço comum */ }
    return (ficha = { de, em: Date.now(), token: r.token, base, limite: r.user?.allowed_downloads });
  }
  /** O serviço pede os nomes em minúsculas e em ordem. */
  const procurar = (q) => api("/subtitles?" + new URLSearchParams(Object.entries({ ...q, languages: "pt-br,pt-pt" }).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v).toLowerCase()]).sort(([a], [b]) => (a < b ? -1 : 1))));
  const resumo = ({ attributes: x = {} }) => { const f = x.feature_details || {}; return { id: x.files?.[0]?.file_id, partes: x.files?.length || 0, lingua: String(x.language || "").toLowerCase(), hash: !!x.moviehash_match, nome: [x.release, x.files?.[0]?.file_name].filter(Boolean).join(" "), baixadas: x.download_count || 0,
    confiavel: !!x.from_trusted, maquina: !!(x.machine_translated || x.ai_translated), surdos: !!x.hearing_impaired, soEstrangeiro: !!x.foreign_parts_only, tmdb: f.parent_tmdb_id || f.tmdb_id || null, t: f.season_number ?? null, e: f.episode_number ?? null }; };
  return {
    async testar() { const f = await entrar(true); if (!f.token) await procurar({ tmdb_id: 949 }); return { limite: f.limite ?? null }; },
    async buscar(video, perguntas) {
      const hash = video ? await digital(video).catch(() => "") : "", l = new Map();
      for (const q of [...(hash ? [{ moviehash: hash }] : []), ...perguntas]) for (const d of (await procurar(q)).data || []) { const x = resumo(d); if (!q.moviehash) x.hash = false; if (x.id && !l.get(x.id)?.hash) l.set(x.id, x); }
      return [...l.values()];
    },
    async baixar(id) {
      const pedirLink = async (f) => api("/download", { corpo: { file_id: id, sub_format: "srt" }, token: f.token, base: f.base });
      let r; try { r = await pedirLink(await entrar()); } catch (e) {
        if (!ficha || !(e.tipo === "conta" || (navegador && e.tipo === "rede"))) throw e;
        r = await pedirLink(e.tipo === "rede" ? {} : await entrar(true));        // a entrada vence depois de um dia; e há navegador que não deixa mandá-la para outro endereço
      }
      const u = new URL(r.link); if (!teste && (u.protocol !== "https:" || !DO_SERVICO(u.host))) throw new Falha("servico", "link");
      let b; try { const x = await pedir(u.href, { signal: AbortSignal.timeout(30000) }); if (!x.ok) throw new Error(x.status); b = await x.arrayBuffer(); } catch (e) { throw new Falha(navegador ? "bloqueado" : "rede", e.message); }
      if (b.byteLength > 5e6) throw new Falha("servico", "tamanho");
      return { dados: b, restam: r.remaining ?? null };
    }
  };
}

/** Vai recebendo o som (8 kHz, dois canais) e devolve, a cada 0,03 s, a força da voz: o que está no meio, menos o que está só nos lados. */
export function medidor() {
  const N = 240, saida = []; let resto = new Uint8Array(0), y = 0, x1 = 0, z = 0, w1 = 0;
  return {
    por(b) {
      let t = b; if (resto.length) { t = new Uint8Array(resto.length + b.length); t.set(resto); t.set(b, resto.length); }
      const q = Math.floor(t.length / (N * 4)), v = new DataView(t.buffer, t.byteOffset, t.length);
      for (let i = 0, p = 0; i < q; i++) {
        let e = 0, d = 0;
        for (let j = 0; j < N; j++, p += 4) { const l = v.getInt16(p, true), r = v.getInt16(p + 2, true), m = (l + r) / 2, s = (l - r) / 2; y = 0.85 * (y + m - x1); x1 = m; z = 0.85 * (z + s - w1); w1 = s; e += y * y; d += z * z; }
        saida.push(Math.log(Math.max(0, e - 3 * d) / N + 100));
      }
      resto = t.slice(q * N * 4);
    },
    get segundos() { return saida.length * 0.03; },
    fim: () => Float32Array.from(saida)
  };
}
