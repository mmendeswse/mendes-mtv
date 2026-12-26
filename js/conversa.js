/* No programa: mostra no <video> o que o computador/converter.cjs vai convertendo. O vídeo mantém a duração e os tempos do arquivo original. */
const TIPO = (c) => `video/mp4; codecs="${c}"`;
/** Imagens que a janela sabe mostrar sem converter. */
export function entende(v) {
  if (v.codec === "h264") return v.pix === "yuv420p" || v.pix === "yuvj420p";
  const c = { hevc: v.pix === "yuv420p10le" ? "hvc1.2.4.L153.B0" : v.pix === "yuv420p" ? "hvc1.1.6.L153.B0" : "", av1: "av01.0.08M.08", vp9: "vp09.00.40.08" }[v.codec];
  return !!c && MediaSource.isTypeSupported(TIPO(c));
}
const hex = (x) => x.toString(16).padStart(2, "0");
/** Lê no começo do MP4 o nome exato dos formatos, que o MediaSource exige. null: ainda falta chegar um pedaço. */
export function formatos(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), nome = (i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  let i = 0; for (;;) { if (i + 8 > b.length) return null; const n = d.getUint32(i); if (n < 8) return ""; if (nome(i + 4) === "moov") { if (i + n > b.length) return null; break; } i += n; }
  const fim = i + d.getUint32(i), acha = (x) => { for (let k = i; k < fim - 4; k++) if (nome(k) === x) return k + 4; return 0; }, r = []; let p;
  if ((p = acha("avcC"))) r.push("avc1." + hex(b[p + 1]) + hex(b[p + 2]) + hex(b[p + 3]));
  else if ((p = acha("hvcC"))) {
    const compat = d.getUint32(p + 2); let inv = 0; for (let k = 0; k < 32; k++) if ((compat >>> k) & 1) inv |= 1 << (31 - k);
    const extra = [...b.subarray(p + 6, p + 12)]; while (extra.length && !extra.at(-1)) extra.pop();
    r.push(["hvc1", ["", "A", "B", "C"][b[p + 1] >> 6] + (b[p + 1] & 31), (inv >>> 0).toString(16), (b[p + 1] & 32 ? "H" : "L") + b[p + 12], ...extra.map((x) => x.toString(16))].join("."));
  } else if ((p = acha("av1C"))) r.push(`av01.${b[p + 1] >> 5}.${String(b[p + 1] & 31).padStart(2, "0")}${b[p + 2] & 128 ? "H" : "M"}.${b[p + 2] & 64 ? "10" : "08"}`);
  else if ((p = acha("vpcC"))) r.push(`vp09.${[b[p + 4], b[p + 5], b[p + 6] >> 4].map((x) => String(x).padStart(2, "0")).join(".")}`);
  if (acha("mp4a")) r.push("mp4a.40.2");
  return r.join(",");
}
const espera = (alvo, ev) => new Promise((ok) => alvo.addEventListener(ev, ok, { once: true }));

/** op: { audio, copiar, queimar }. aoFalhar é chamado se nada chegar ou se a janela recusar o que chegou. */
export function converter(video, caminho, info, op, inicio, aoFalhar) {
  const ms = new MediaSource(), url = URL.createObjectURL(ms); let sb = null, vez = 0, corte = null, fechado = false, relogio = 0;
  const livre = async () => { while (sb?.updating) await espera(sb, "updateend"); };
  const temEm = (t) => { for (let i = 0; i < video.buffered.length; i++) if (video.buffered.start(i) - 0.15 <= t && t < video.buffered.end(i) - 0.05) return i; return -1; };
  const nafrente = () => { const i = temEm(video.currentTime); return i < 0 ? 0 : video.buffered.end(i) - video.currentTime; };
  async function por(x) {
    for (let k = 0; ; k++) {
      await livre();
      try { sb.appendBuffer(x); await livre(); return; }
      catch (e) {
        if (e.name !== "QuotaExceededError" || k > 200) throw e;           // memória cheia: solta o que já passou e espera andar
        if (video.currentTime > 12) { sb.remove(0, video.currentTime - 10); await livre(); }
        await new Promise((ok) => setTimeout(ok, 500));
      }
    }
  }
  async function carregar(t) {
    const minha = ++vez; corte?.abort(); corte = new AbortController(); const ainda = () => minha === vez && !fechado;
    try {
      const q = new URLSearchParams({ c: caminho, t: t.toFixed(3), v: op.copiar ? 1 : "" }); if (op.audio != null) q.set("a", op.audio); if (op.queimar != null) q.set("q", op.queimar);
      const r = await fetch("midia/:vivo?" + q, { signal: corte.signal }); if (!r.ok) throw new Error("conversão");
      if (!ainda()) return;
      const comeco = +r.headers.get("x-inicio") || 0, leitor = r.body.getReader(); let junto = new Uint8Array(0), pronto = false;
      for (;;) {
        const { done, value } = await leitor.read(); if (!ainda()) return leitor.cancel().catch(() => {});
        if (done) break;
        let x = value;
        if (!pronto) {
          const n = new Uint8Array(junto.length + x.length); n.set(junto); n.set(x, junto.length); junto = x = n;
          const f = formatos(n); if (f === null) continue;
          const tipo = TIPO(f); if (!f || !MediaSource.isTypeSupported(tipo)) throw new Error("formato " + f);
          await livre(); if (!ainda()) return;
          if (!sb) { sb = ms.addSourceBuffer(tipo); if (info.dur) ms.duration = info.dur; }
          else { if (ms.readyState === "open") sb.abort(); sb.timestampOffset = 0; sb.changeType(tipo); if (video.buffered.length) { sb.remove(0, Infinity); await livre(); } if (!ainda()) return; if (info.dur) ms.duration = Math.max(info.dur, video.currentTime); }
          sb.timestampOffset = comeco; pronto = true;
        }
        for (let i = 0; i < x.length; i += 1 << 20) { await por(x.slice(i, i + (1 << 20))); if (!ainda()) return leitor.cancel().catch(() => {}); }
        // o relógio do arquivo pode começar um pouco depois do ponto pedido
        if (video.buffered.length && temEm(video.currentTime) < 0) { const b = video.buffered.start(0); if (b > video.currentTime && b - video.currentTime < 12) video.currentTime = b + 0.05; }
        while (ainda() && nafrente() > 90) await new Promise((ok) => setTimeout(ok, 1000));       // já há bastante: o conversor espera
      }
      if (!pronto) throw new Error("vazio");
      await livre(); if (ainda() && ms.readyState === "open") ms.endOfStream();
    } catch (e) { if (ainda()) { console.warn(e); aoFalhar(e); } }
  }
  const pular = () => { clearTimeout(relogio); if (temEm(video.currentTime) >= 0) return; vez++; corte?.abort(); relogio = setTimeout(() => { if (!fechado) carregar(video.currentTime); }, 180); };
  video.src = url;
  espera(ms, "sourceopen").then(() => { if (fechado) return; if (info.dur) ms.duration = info.dur; if (inicio > 0) video.currentTime = inicio; video.addEventListener("seeking", pular); carregar(inicio); });
  return {
    url,
    mudar(x) { Object.assign(op, x); clearTimeout(relogio); return carregar(video.currentTime); },
    get op() { return op; },
    chegouAoFim: () => !info.dur || video.currentTime > info.dur * 0.85 || info.dur - video.currentTime < 60,
    fechar() { fechado = true; clearTimeout(relogio); corte?.abort(); video.removeEventListener("seeking", pular); }
  };
}

/* ---------- nomes das faixas ---------- */
const CURTO = { por: "pt", pob: "pt", ptb: "pt", eng: "en", jpn: "ja", spa: "es", fre: "fr", fra: "fr", ger: "de", deu: "de", ita: "it", kor: "ko", chi: "zh", zho: "zh", rus: "ru", ara: "ar", dut: "nl", nld: "nl", swe: "sv", dan: "da", nor: "no", fin: "fi", pol: "pl", tur: "tr", hin: "hi", cze: "cs", ces: "cs", gre: "el", ell: "el", rum: "ro", ron: "ro", hun: "hu", heb: "he", tha: "th", ukr: "uk" };
export const idiomaDe = (f) => CURTO[f.idioma] || f.idioma?.split("-")[0].toLowerCase() || (/portugu|dublad|brasil|\bpt[- ]?br\b/i.test(f.titulo) ? "pt" : /japan|japon/i.test(f.titulo) ? "ja" : /engl|ingl/i.test(f.titulo) ? "en" : "");
const nomeIdioma = (c) => { try { const n = new Intl.DisplayNames("pt-BR", { type: "language" }).of(c); return n && n !== c ? n[0].toUpperCase() + n.slice(1) : ""; } catch { return ""; } };
export function nomear(faixas, original, prefixo) {
  const l = faixas.map((f, n) => { const c = idiomaDe(f), i = nomeIdioma(c); return { ...f, idioma: c, rotulo: (i || f.titulo || `${prefixo} ${n + 1}`) + (original && c === original ? " (original)" : "") }; });
  return l.map((f) => (l.filter((x) => x.rotulo === f.rotulo).length > 1 ? { ...f, rotulo: [f.rotulo, f.titulo && f.titulo !== f.rotulo ? f.titulo : f.canais || `${prefixo} ${l.indexOf(f) + 1}`].join(" · ") } : f));
}
