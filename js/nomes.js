/* Entende os nomes de arquivos e pastas: o que é filme, o que é série, temporada,
   episódio, ano. Não usa nada do navegador, para poder ser testado no Node. */

export const EH_VIDEO = /\.(mkv|mp4|m4v|webm|avi|mov|wmv|mpe?g|ts|m2ts|flv|ogv|divx|rmvb|3gp|vob|iso)$/i;
export const EH_LEGENDA = /\.(srt|vtt|ass|ssa)$/i;

const PASTA_IGNORADA = /^(\.|\$|@)|^(system volume information|samples?|extras?|featurettes?|trailers?|behind the scenes|deleted scenes|bonus|making of)$/i;
const ARQUIVO_IGNORADO = /^\._|(^|[\s._-])(sample|trailer|teaser)$/i;

const DE_FILMES = new Set(["filmes", "filme", "movies", "movie", "cinema"]);
const DE_SERIES = new Set(["series", "serie", "seriados", "tv", "tv shows", "shows", "animes", "anime", "novelas", "minisseries"]);
const GENERICAS = new Set(["filmes e series", "series e filmes", "videos", "video", "downloads", "desenhos", "documentarios",
  "infantil", "dublado", "dublados", "legendado", "legendados", "nacional", "nacionais", "4k", "hd", "assistidos", "novos", "arquivos escolhidos"]);

const RUIDO = /(?:^|[\s(\-])(\d{3,4}[pi]|4k|uhd|blu ?ray|b[dr]rip|web ?(?:dl|rip)|hdtv|hdrip|hdcam|dvd(?:rip|scr|r)?|[xh] ?26[45]|hevc|xvid|divx|aac|ac3|e?ac3|dts|ddp? ?5 ?1|10 ?bits?|remux|dual ?[aá]udio|multi ?audio|dublado|legendado|remastered|remasterizado|extended|unrated|director'?s cut|proper|repack|hdr(?:10)?|complete series|complete|s[eé]rie completa|completa)(?=$|[\s)\-])/i;

export const normalizar = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const semExtensao = (n) => n.replace(/\.[^.]{2,5}$/, "");

/* DVD copiado para o HD: a pasta VIDEO_TS inteira conta como um vídeo só, com o nome da pasta de cima. */
const DVD = /(?:^|\/)VIDEO_TS\/VTS_(\d+)_(\d)\.VOB$/i;
export function juntarDVD(videos) {
  const dvds = new Map(), resto = [];
  for (const c of videos) {
    const m = DVD.exec(c); if (!m) { if (!/(^|\/)VIDEO_TS\//i.test(c)) resto.push(c); continue; }
    const dir = c.slice(0, c.lastIndexOf("/")); if (!dvds.has(dir)) dvds.set(dir, {});
    if (m[2] !== "0") (dvds.get(dir)[m[1]] ||= []).push(c);                // _0 é o menu
  }
  for (const partes of dvds.values()) { const maior = Object.values(partes).sort((a, b) => b.length - a.length)[0]; if (maior) resto.push(maior.sort()[0]); }
  return resto.sort();
}
export const nomeDoDVD = (c, raiz) => { if (!DVD.test(c)) return c; const p = c.split("/").slice(0, -2), n = p.at(-1) || raiz || "DVD"; return [...p, n + ".vob"].join("/"); };

/* Cópia com o som convertido: "Filme [AAC].mkv" ao lado de "Filme.mkv" (o programa do Windows usa o mesmo nome). */
const COPIA = / \[AAC\](?=\.[^./]{2,5}$)/;
export const ehCopia = (c) => COPIA.test(c);
export const semCopia = (c) => c.replace(COPIA, "");
export const nomeDaCopia = (c) => `${semExtensao(semCopia(c))} [AAC].${/\.(mp4|m4v|mov)$/i.test(c) ? "mp4" : "mkv"}`;
/** Onde existe a cópia, ela fica no lugar do original; o nome continua sendo lido do original. */
export function trocarPorCopias(arquivos) {
  const base = (c) => semExtensao(semCopia(c)).toLowerCase(), copias = new Set(arquivos.filter((a) => ehCopia(a.caminho)).map((a) => base(a.caminho)));
  const datas = new Map(arquivos.filter((a) => !ehCopia(a.caminho)).map((a) => [base(a.caminho), a]));
  return arquivos.filter((a) => ehCopia(a.caminho) || !copias.has(base(a.caminho))).map((a) => { const o = ehCopia(a.caminho) && datas.get(base(a.caminho)); return { ...a, original: o ? o.caminho : semCopia(a.caminho), data: o ? o.data : a.data }; });
}
export const pastaIgnorada = (n) => PASTA_IGNORADA.test(n.trim());
export const arquivoIgnorado = (n) => ARQUIVO_IGNORADO.test(semExtensao(n));

const ehGenerica = (n) => { const k = normalizar(n); return DE_FILMES.has(k) || DE_SERIES.has(k) || GENERICAS.has(k); };
const ORDINAIS = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, setima: 7, oitava: 8, nona: 9, decima: 10 };

/** Tira pontos, qualidade, grupo e ano: "The.Matrix.1999.1080p" → { titulo: "The Matrix", ano: 1999 } */
export function limparTitulo(bruto) {
  let s = String(bruto || "");
  const tmdb = /[[{(]tmdb(?:id)?[-= ]?(\d+)[\]})]/i.exec(s);
  s = s.replace(/^\s*[[(]?www\.[^\s\]]+?\.[a-z]{2,4}[\])]?\s*-?\s*/i, "")
    .replace(/\[([^\]]*)\]/g, (_, d) => (/^(19|20)\d{2}$/.test(d.trim()) ? ` (${d.trim()}) ` : " "))
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\b(?:[A-Z]\.){2,}/g, (m) => m.replace(/\./g, "") + " ")
    .replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  const limite = new Date().getFullYear() + 1;
  let fim = s.length, ano = null;
  const ruido = RUIDO.exec(s);
  if (ruido && ruido.index > 0) fim = ruido.index;
  for (const m of s.matchAll(/(^|[\s(\-])((?:19|20)\d{2})(?=$|[\s)\-])/g)) {
    if (m.index === 0 && !m[1]) continue;           // "2012", "1917": o número é o nome
    if (+m[2] > limite) continue;                   // "Blade Runner 2049"
    ano = +m[2];
    var posAno = m.index;
  }
  if (ano) fim = Math.min(fim, posAno);
  const titulo = s.slice(0, fim).replace(/[\s\-–(,]+$/, "").replace(/^[\s\-–)]+/, "").trim();
  return { titulo: titulo || s, ano, tmdb: tmdb ? +tmdb[1] : null };
}

/** "Temporada 2", "Season 02", "S01", "2ª Temporada", "Breaking Bad S01 1080p" → { n, titulo } ou null */
export function temporadaDaPasta(nome) {
  const s = nome.replace(/[._]+/g, " ").trim();
  if (/^(especiais|specials?|ovas?)$/i.test(s)) return { n: 0, titulo: "" };
  let m = /^(?:season|temporada|temp|s|t)\s*-?\s*(\d{1,2})$/i.exec(s);
  if (m) return { n: +m[1], titulo: "" };
  m = /(.*?)(\d{1,2})\s*[ªºa°]?\s*temporada\b/i.exec(s);
  if (m) return { n: +m[2], titulo: m[1].replace(/[\s\-–(]+$/, "") };
  m = /(.*?)\b(\p{L}+)\s+temporada\b/iu.exec(s);
  if (m && ORDINAIS[normalizar(m[2])]) return { n: ORDINAIS[normalizar(m[2])], titulo: m[1].replace(/[\s\-–(]+$/, "") };
  m = /(.*?)(?:^|[\s\-(])(?:season|temporada)\s*(\d{1,2})\b/i.exec(s) || /(.*?)(?:^|[\s\-(])s(\d{2})(?=$|[\s)\-])/i.exec(s);
  if (m) return { n: +m[2], titulo: m[1].replace(/[\s\-–(]+$/, "") };
  return null;
}

/** Procura temporada e episódio no nome. "contexto" diz se já sabemos que é série. */
export function episodioDoNome(base, { serie = false, filme = false } = {}) {
  let m = /(^|[^a-z0-9])[st](\d{1,2})[\s._-]*(?:ep|e|x)[\s._-]*(\d{1,3})((?:[\s._-]*(?:ep|e)\d{1,3}|-\d{1,3}(?![\dp]))*)/i.exec(base);
  if (m) {
    const eps = [+m[3], ...[...m[4].matchAll(/\d+/g)].map((x) => +x[0])];
    if (eps.length === 2 && eps[1] - eps[0] > 1 && eps[1] - eps[0] < 6) for (let i = eps[0] + 1; i < eps[1]; i++) eps.push(i);
    return { temporada: +m[2], episodios: [...new Set(eps)].sort((a, b) => a - b), antes: base.slice(0, m.index), depois: base.slice(m.index + m[0].length) };
  }
  m = /(^|[\s._\-[(])(\d{1,2})x(?!26[45])(\d{2,3})(?!\d)/i.exec(base);
  if (m) return { temporada: +m[2], episodios: [+m[3]], antes: base.slice(0, m.index), depois: base.slice(m.index + m[0].length) };
  m = /(?:season|temporada)[\s._-]*(\d{1,2}).*?(?:epis[oó]dio|episode|ep|cap[ií]tulo|cap)[\s._-]*(\d{1,3})/i.exec(base.normalize("NFC"));
  if (m) return { temporada: +m[1], episodios: [+m[2]], antes: base.slice(0, m.index), depois: "" };
  if (filme) return null;
  m = /^\[[^\]]+\]\s*(.+?)\s+-\s+(\d{1,4})(?:v\d)?(?=$|[\s[(])/.exec(base);
  if (m) return { temporada: null, episodios: [+m[2]], antes: m[1], depois: "" };
  m = /(^|[\s._-])(?:epis[oó]dio|episode|ep|cap[ií]tulo|cap)[\s._-]*(\d{1,4})(?!\d)/i.exec(base.normalize("NFC"));
  if (m && (serie || !limparTitulo(base).ano)) return { temporada: null, episodios: [+m[2]], antes: base.slice(0, m.index), depois: base.slice(m.index + m[0].length) };
  if (!serie) return null;
  m = /^(?:e)?(\d{1,3})(?=$|[\s._\-)])/i.exec(base) || /\s-\s(\d{1,3})(?=$|[\s._-])/.exec(base) || /[\s._-](\d{1,3})$/.exec(base);
  if (m) return { temporada: null, episodios: [+m[1]], antes: m.index ? base.slice(0, m.index) : "", depois: base.slice(m.index + m[0].length) };
  return null;
}

/** "caminho" é relativo à pasta escolhida, com "/". "irmaos" = quantos vídeos há na mesma pasta. */
export function interpretar(caminho, { raiz = "", irmaos = 1 } = {}) {
  const partes = caminho.split("/");
  const nome = partes.pop();
  const base = semExtensao(nome).normalize("NFC");
  const chaves = [raiz, ...partes].map(normalizar);
  let serie = false, filme = false;
  for (const k of chaves) { if (DE_SERIES.has(k)) { serie = true; filme = false; } else if (DE_FILMES.has(k)) { filme = true; serie = false; } }

  // sobe da pasta do arquivo até a primeira que tenha um nome de verdade
  let temporadaPasta = null, tituloPasta = "";
  for (let i = partes.length - 1; i >= 0; i--) {
    const t = temporadaDaPasta(partes[i]);
    if (t) { if (temporadaPasta === null) temporadaPasta = t.n; if (t.titulo) { tituloPasta = t.titulo; break; } continue; }
    if (!ehGenerica(partes[i])) tituloPasta = partes[i];
    break;
  }
  if (!tituloPasta && raiz && !ehGenerica(raiz) && (temporadaPasta !== null || !partes.length)) var soRaiz = raiz;

  const emSerie = serie || temporadaPasta !== null;
  const ep = episodioDoNome(base, { serie: emSerie, filme: filme && temporadaPasta === null });
  if (ep || emSerie) {
    const doArquivo = ep && ep.antes.replace(/[\s._\-[(]+/g, "") ? limparTitulo(ep.antes) : null;
    const daPasta = tituloPasta ? limparTitulo(tituloPasta) : null;
    const principal = daPasta || doArquivo || limparTitulo(soRaiz || base);
    const extra = ep ? limparTitulo(ep.depois.replace(/^[\s._\-\])]+/, "")).titulo : "";
    return {
      tipo: "serie", titulo: principal.titulo, ano: principal.ano, tmdb: principal.tmdb,
      temporada: ep && ep.temporada !== null ? ep.temporada : temporadaPasta ?? 1,
      episodios: ep ? ep.episodios : [], nomeEpisodio: ep ? (RUIDO.test(" " + extra) ? "" : extra) : limparTitulo(base).titulo,
      alternativas: doArquivo && daPasta && normalizar(doArquivo.titulo) !== normalizar(daPasta.titulo) ? [doArquivo.titulo] : [],
      grupo: chaveGrupo("serie", principal.titulo, principal.ano)
    };
  }

  const disco = /[\s._-]+(?:cd|dis[ck])[\s._-]*(\d)\b/i.exec(base);
  const doArquivo = limparTitulo(disco ? base.replace(disco[0], " ") : base);
  const daPasta = tituloPasta ? limparTitulo(tituloPasta) : null;
  const usaPasta = daPasta && !doArquivo.ano && irmaos <= (disco ? 4 : 1);
  const p = usaPasta ? daPasta : doArquivo, outra = usaPasta ? doArquivo : daPasta;
  return {
    tipo: "filme", titulo: p.titulo, ano: p.ano, tmdb: doArquivo.tmdb || (irmaos === 1 && daPasta ? daPasta.tmdb : null),
    parte: disco ? +disco[1] : null, versao: etiquetas(base),
    alternativas: outra && irmaos <= 2 && normalizar(outra.titulo) !== normalizar(p.titulo) ? [outra.titulo] : [],
    grupo: chaveGrupo("filme", p.titulo, p.ano)
  };
}

export const chaveGrupo = (tipo, titulo, ano) => `${tipo}:${normalizar(titulo) || titulo}:${ano || ""}`;

export function etiquetas(base) {
  const s = base.replace(/[._]+/g, " "), r = [];
  const q = /\b(2160|1080|720|480)p\b/i.exec(s); if (q) r.push(q[1] === "2160" ? "4K" : q[1] + "p"); else if (/\b(4k|uhd)\b/i.test(s)) r.push("4K");
  if (/\bdual\b/i.test(s)) r.push("Dual áudio"); else if (/\b(dublado|dub)\b/i.test(s)) r.push("Dublado"); else if (/\b(legendado|leg)\b/i.test(s)) r.push("Legendado");
  if (/\b(extended|estendida)\b/i.test(s)) r.push("Versão estendida");
  return r.join(" · ");
}

const IDIOMAS = [
  [/(^|[\s._\-[(])(pt[\s._-]?br|pob|portuguese[\s._-]*\(?bra?z?i?l?i?a?n?\)?|brazilian|portugu[eê]s|por|pt)(?=$|[\s._\-\])])/i, "pt", "Português"],
  [/(^|[\s._\-[(])(eng?|english|ingl[eê]s)(?=$|[\s._\-\])])/i, "en", "Inglês"],
  [/(^|[\s._\-[(])(spa?|es|spanish|espa[nñ]ol|espanhol)(?=$|[\s._\-\])])/i, "es", "Espanhol"]
];
/** Legendas que servem para um vídeo: mesmo nome (ou única na pasta/subpasta "Subs"). */
export function legendasDoVideo(video, legendas, irmaos = 1) {
  const pasta = video.split("/").slice(0, -1).join("/"), base = normalizar(semExtensao(video.split("/").pop()));
  const achadas = [];
  for (const l of legendas) {
    const seg = l.split("/"), nome = semExtensao(seg.pop()), dir = seg.join("/");
    const perto = dir === pasta || (dir.startsWith(pasta ? pasta + "/" : "") && /(^|\/)(subs?|subtitles|legendas?)(\/|$)/i.test(dir.slice(pasta.length)));
    if (!perto) continue;
    const n = normalizar(nome), mesmoNome = n === base || n.startsWith(base + " ") || seg.some((x) => normalizar(x) === base);
    let mesmoEp = false;
    if (!mesmoNome) {
      const a = episodioDoNome(semExtensao(video.split("/").pop()), { filme: true }), b = episodioDoNome(nome, { filme: true });
      mesmoEp = !!(a && b && a.temporada === b.temporada && a.episodios[0] === b.episodios[0]);
    }
    if (!mesmoNome && !mesmoEp && irmaos > 1) continue;
    const resto = mesmoNome && n !== base && n.startsWith(base) ? nome.slice(-Math.max(4, nome.length - semExtensao(video.split("/").pop()).length)) : nome;
    const i = IDIOMAS.find(([re]) => re.test(resto));
    achadas.push({ caminho: l, idioma: i ? i[1] : "", rotulo: (i ? i[2] : "Legenda") + (/forced|for[cç]ad/i.test(nome) ? " (forçada)" : "") });
  }
  const conta = {};
  for (const a of achadas) { conta[a.rotulo] = (conta[a.rotulo] || 0) + 1; if (conta[a.rotulo] > 1) a.rotulo += " " + conta[a.rotulo]; }
  return achadas;
}

/** Endereço file:// para o VLC, a partir do caminho completo da pasta no computador. */
export function urlArquivo(baseLocal, relativo) {
  const b = baseLocal.trim().replace(/^["']|["']$/g, "").replace(/\\/g, "/").replace(/\/+$/, "");
  const cod = (p) => p.split("/").map((x, i) => (i === 0 && /^[a-z]:$/i.test(x) ? x : encodeURIComponent(x))).join("/");
  const inteiro = b + "/" + relativo;
  if (inteiro.startsWith("//")) return "file://" + cod(inteiro.slice(2));
  return "file://" + (inteiro.startsWith("/") ? "" : "/") + cod(inteiro);
}
export const caminhoLocal = (baseLocal, relativo) => {
  const b = baseLocal.trim().replace(/^["']|["']$/g, "").replace(/[\\/]+$/, ""), barra = b.startsWith("/") ? "/" : "\\";
  return b + barra + relativo.split("/").join(barra);
};
