/* Liga a página ao aplicativo do tablet. Tem os mesmos nomes da ponte do programa para Windows (computador/ponte.cjs), mais "tela":
   um elemento que se comporta como <video>, mas quem toca é o VLC, atrás da página. */
(() => {
  const N = globalThis.Nativo, espera = new Map(), infos = new Map(); let n = 0, atual = null, pronta = null;
  document.documentElement.classList.add("tablet");
  const pedir = (o, ...a) => new Promise((ok, erro) => { const id = ++n; espera.set(id, [ok, erro]); N.pedir(id, o, JSON.stringify(a)); });
  globalThis.mendesResposta = (id, bem, x) => { const e = espera.get(id); if (!e) return; espera.delete(id); if (bem) e[0](x); else e[1](new Error(x)); };
  const tamanhos = new Map();                        // da última leitura da pasta: evita perguntar de novo arquivo por arquivo

  function tela(el) {
    const s = { id: 0, caminho: "", t: 0, quando: 0, d: 0, tocando: false, parado: false, acabou: false, ritmo: 1, volume: 1, mudo: false, audio: -1, idioma: "", legenda: -1, atraso: 0, alvo: null, larg: 0 };
    const dizer = (nome) => el.dispatchEvent(new Event(nome)), mandar = (o, x) => { if (s.id) N.mandar(s.id, o, x); };
    const agora = () => { const t = s.tocando ? s.t + ((performance.now() - s.quando) / 1000) * s.ritmo : s.t; return Math.max(0, s.d ? Math.min(s.d, t) : t); };
    const marcar = (t) => { s.t = t; s.quando = performance.now(); };
    const nivel = () => Math.round((s.mudo ? 0 : s.volume) * 100);
    const iniciar = (t) => { s.id = ++n; s.acabou = false; s.tocando = false; s.alvo = null; s.foi = [s.audio, s.legenda]; marcar(t); atual = { id: s.id, ouvir }; N.tocar(s.id, s.caminho, t, s.audio, s.idioma, s.legenda, s.ritmo, nivel(), s.parado); };
    function ouvir(x) {
      if (x.info && (x.tipo === "abriu" || x.tipo === "faixas")) { el.info = x.info; infos.set(s.caminho, x.info); }
      if (x.tipo === "faixas") dizer("faixas");
      else if (x.tipo === "abriu") { if (x.d) s.d = x.d; s.larg = x.info?.video ? x.info.video.l || 1 : 0; if (s.audio !== s.foi[0]) mandar("audio", s.audio); if (s.legenda !== s.foi[1]) mandar("legenda", s.legenda); if (s.atraso) mandar("atraso", s.atraso); dizer("loadedmetadata"); }
      else if (x.tipo === "dura") { if (x.d > 0) s.d = x.d; }
      else if (x.tipo === "play") { marcar(s.t); s.tocando = true; s.parado = false; dizer("play"); dizer("playing"); }
      else if (x.tipo === "pause") { marcar(agora()); s.tocando = false; s.parado = true; dizer("pause"); }
      else if (x.tipo === "enche") { if (x.p >= 100) dizer("canplay"); else if (!s.parado) dizer("waiting"); }
      else if (x.tipo === "tempo") {
        if (s.alvo && Math.abs(x.t - s.alvo.t) > 4 && performance.now() < s.alvo.ate) return;       // ainda é o ponto de antes do pulo
        s.alvo = null; marcar(x.t); dizer("timeupdate");
      } else if (x.tipo === "fim") { marcar(s.d || s.t); s.tocando = false; s.acabou = true; dizer("ended"); }
      else if (x.tipo === "erro") { s.tocando = false; el.motivo = x.qual; dizer("error"); }
    }
    const ir = (t) => { t = Math.max(0, s.d ? Math.min(t, s.d - 0.5) : t); dizer("seeking"); if (s.acabou) return iniciar(t); s.alvo = { t, ate: performance.now() + 2500 }; marcar(t); mandar("ir", t); dizer("timeupdate"); };
    Object.defineProperties(el, {
      currentTime: { get: agora, set: ir }, duration: { get: () => s.d || NaN }, paused: { get: () => !s.tocando && (s.parado || s.acabou || !s.id) }, ended: { get: () => s.acabou },
      videoWidth: { get: () => s.larg }, playbackRate: { get: () => s.ritmo, set: (x) => { marcar(agora()); s.ritmo = x; mandar("ritmo", x); } },
      volume: { get: () => s.volume, set: (x) => { s.volume = x; mandar("volume", nivel()); } }, muted: { get: () => s.mudo, set: (x) => { s.mudo = x; mandar("volume", nivel()); } }
    });
    return Object.assign(el, {
      abrir(caminho, { t = 0, audio = null, idioma = "", legenda = null } = {}) { Object.assign(s, { caminho, d: 0, parado: false, audio: audio ?? -1, idioma, legenda: legenda ?? -1 }); iniciar(t); },
      async play() { if (s.acabou) iniciar(0); else mandar("play", 0); }, pause() { mandar("pause", 0); }, load() { if (atual?.id === s.id) atual = null; if (s.id) N.parar(); s.id = 0; s.tocando = false; },
      usarAudio(i) { s.audio = i; mandar("audio", i); }, usarLegenda(i) { s.legenda = i ?? -1; mandar("legenda", s.legenda); }, atrasar(x) { s.atraso = x; mandar("atraso", x); }
    });
  }
  globalThis.mendesVLC = (x) => { if (atual?.id === x.id) atual.ouvir(x); };

  globalThis.mendes = {
    tablet: true, tela, numeros: () => pedir("numeros"),
    /** O Android pode fechar o aplicativo com o seletor de pasta aberto. A pasta escolhida ali espera aqui, e o próximo "escolher" a devolve. */
    async escolhida() { pronta = await pedir("escolhida").catch(() => null); return !!pronta; },
    escolher: () => pronta ? ((p) => { pronta = null; return Promise.resolve({ nome: p }); })(pronta) : pedir("escolher").catch((e) => { if (e.message === "cancelado") return null; throw e; }),
    async listar() { const r = await pedir("listar"); tamanhos.clear(); for (const [c, t, d] of r.achados) tamanhos.set(c, { tamanho: t, data: d }); return { achados: [...tamanhos.keys()], erros: r.erros }; },
    info: async (c) => tamanhos.get(c) || pedir("info", c),
    video: async (c) => infos.get(c) || null,             // o VLC só conta as faixas quando abre o vídeo: chegam pelo elemento, em "info"
    foto: (c, l) => pedir("foto", c, l), salvar: (nome, texto) => pedir("salvar", nome, texto),
    /** Um pedaço do arquivo. O aplicativo não usa Range: o endereço já diz de onde até onde. */
    trecho: async (c, de, ate) => { const r = await fetch(`midia/${c.split("/").map(encodeURIComponent).join("/")}?de=${de}${ate === undefined ? "" : "&ate=" + ate}`); if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }
  };
  /** O botão "voltar" do tablet. Devolve false quando já está no início: aí o aplicativo sai da frente. */
  globalThis.mendesVoltar = () => {
    const d = document.querySelector("dialog[open]"), h = location.hash; if (d) { if (!d.dispatchEvent(new Event("cancel", { cancelable: true }))) return false; d.close(); return true; }
    const p = document.querySelector("#player:not([hidden])"); if (p) { const m = p.querySelector(".p-menu:not([hidden])"); if (m) p.querySelector("[data-p=menu][aria-expanded]").click(); else (p.querySelector(".p-topo [data-p=sair]") || p.querySelector("a.botao"))?.click(); return true; }
    if (!h || h === "#/" || h === "#") return false;
    if (history.length > 1) history.back(); else location.hash = "#/"; return true;
  };
})();
