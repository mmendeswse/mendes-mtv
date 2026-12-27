/* MENDES MTV para o computador: a mesma página do site numa janela própria, lendo o HD direto e usando o VLC. */
const { app, BrowserWindow, session, protocol, ipcMain, dialog, shell, Menu, powerSaveBlocker, safeStorage, net } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { dentro, listar, entregar } = require("./arquivos.cjs"), vlc = require("./vlc.cjs"), mudanca = require("./mudanca.cjs"), converter = require("./converter.cjs"), legendas = require("./legendas.cjs");

const ORIGEM = "app://mendes", SITE = app.isPackaged ? path.join(process.resourcesPath, "site") : path.join(__dirname, "..");
// PROGRAMA: a pasta do MENDES MTV.exe. Com uma pasta "dados" ao lado, é a cópia que mora no HD: tudo fica guardado ali
const PROGRAMA = process.env.MTV_PROGRAMA || path.dirname(process.execPath), PORTATIL = (app.isPackaged || !!process.env.MTV_PROGRAMA) && mudanca.existe(path.join(PROGRAMA, mudanca.DADOS));
if (process.env.MTV_DADOS || PORTATIL) app.setPath("userData", process.env.MTV_DADOS || path.join(PROGRAMA, mudanca.DADOS));
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, allowServiceWorkers: true, stream: true } }]);

const arqConfig = () => path.join(app.getPath("userData"), "programa.json");
let config = {}, janela = null, saindo = false;    // saindo: fechou a janela com o VLC aberto
const salvar = () => { try { fs.writeFileSync(arqConfig(), JSON.stringify(config)); } catch (e) { console.warn(e); } };

const nomeDe = (p) => path.basename(p) || p.replace(/[\\/]+$/, "");
function usarPasta(p) { const r = path.relative(PROGRAMA, p); config.pasta = p; config.amostra = []; config.relativa = PORTATIL && !path.isAbsolute(r) ? r : ""; salvar(); }
/** Acha de novo a pasta quando o HD muda de letra, ou o programa muda de computador. */
function procurarPasta() {
  const p = config.pasta && mudanca.acharPasta(config, PROGRAMA); if (!p) return false;
  if (p !== config.pasta) { const { amostra } = config; usarPasta(p); config.amostra = amostra; salvar(); }
  return true;
}

function abrirJanela() {
  const { largura = 1360, altura = 860, cheia = true } = config.janela || {};
  janela = new BrowserWindow({ width: largura, height: altura, minWidth: 420, minHeight: 480, show: false, backgroundColor: "#0b0b0f", title: "Mendes MTV", icon: path.join(__dirname, "icone.png"),
    webPreferences: { preload: path.join(__dirname, "ponte.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: "no-user-gesture-required" } });
  if (cheia) janela.maximize();
  janela.once("ready-to-show", () => janela.show());
  janela.on("close", (e) => {
    if (mudando && dialog.showMessageBoxSync(janela, { type: "question", message: "A cópia ainda não terminou.", detail: "Se fechar agora, ela para. Na próxima vez, continua com o que falta.", buttons: ["Continuar copiando", "Fechar assim mesmo"], cancelId: 0, noLink: true }) === 0) return e.preventDefault();
    mudando?.abort();
    const b = janela.getNormalBounds(); config.janela = { largura: b.width, altura: b.height, cheia: janela.isMaximized() }; salvar(); session.defaultSession.flushStorageData();
    if (vlc.tocando()) { e.preventDefault(); saindo = true; janela.hide(); }      // espera o VLC fechar, para guardar onde parou
  });
  janela.on("closed", () => { janela = null; converter.parar(); });
  janela.webContents.on("did-start-loading", converter.parar);
  const fora = (u) => { if (/^https:\/\//.test(u)) shell.openExternal(u); };
  janela.webContents.setWindowOpenHandler(({ url }) => { fora(url); return { action: "deny" }; });
  janela.webContents.on("will-navigate", (e, u) => { if (!u.startsWith(ORIGEM + "/")) { e.preventDefault(); fora(u); } });
  janela.webContents.on("before-input-event", (e, k) => {
    if (k.type !== "keyDown") return;
    if (k.key === "F11") janela.setFullScreen(!janela.isFullScreen());
    if (k.key === "F5") janela.webContents.reload();
  });
  janela.loadURL(ORIGEM + "/index.html");
}

const daPagina = (e) => e.senderFrame?.url.startsWith(ORIGEM + "/");
const atender = (nome, f) => ipcMain.handle(nome, (e, ...a) => { if (!daPagina(e)) throw new Error("recusado"); return f(...a); });
atender("escolher", async () => {
  const r = process.env.MTV_PASTA ? { filePaths: [process.env.MTV_PASTA] } : await dialog.showOpenDialog(janela, { title: "Escolha a pasta dos filmes e das séries", defaultPath: config.pasta, properties: ["openDirectory"] });
  const p = r.filePaths[0]; if (!p) return null;
  usarPasta(p); return { nome: nomeDe(p) };
});
atender("listar", async () => {
  if (!config.pasta) throw new Error("sem pasta"); procurarPasta();
  const r = await listar(config.pasta), n = r.achados.length;
  if (n) { config.amostra = [...new Set(Array.from({ length: 12 }, (_, i) => r.achados[Math.floor((i * n) / 12)]))]; salvar(); }
  return r;
});
atender("info", async (c) => { const p = dentro(config.pasta, c); try { const s = await fs.promises.stat(p); return { tamanho: s.size, data: s.mtimeMs }; } catch { return null; } });
atender("caminho", (c) => dentro(config.pasta, c));
atender("video", async (c) => { const p = dentro(config.pasta, c); try { return p && (await converter.info(p)); } catch (e) { console.warn(e.message); return null; } });
atender("vlc", async (id, c, { tempo = 0, legenda = null } = {}) => {
  const p = dentro(config.pasta, c); if (!p || !fs.existsSync(p)) return "arquivo";
  const ok = await vlc.tocar(p, { tempo: +tempo || 0, legenda: legenda && dentro(config.pasta, legenda) }, (x) => { if (janela) { janela.webContents.send("vlc", { id, ...x, saindo }); if (x.fim && !x.trocado) { if (saindo) setTimeout(() => { if (saindo) janela?.close(); }, 1500); else janela.focus(); } } });
  return ok ? "ok" : "semvlc";
});

/* ---------- legendas em português ---------- */
let conta = null, perfilVoz = null;                  // conta: { chave, usuario, senha }; perfilVoz: o último vídeo ouvido
/** A chave e a senha ficam cifradas pelo Windows: só abrem neste computador, com este usuário. */
function lerConta() {
  if (!conta) try { conta = config.legendas ? JSON.parse(safeStorage.decryptString(Buffer.from(config.legendas, "base64"))) : {}; } catch { conta = {}; }
  return conta;
}
function guardarConta(c) {
  conta = c; delete config.legendas; let guardou = true;
  if (c.chave) { guardou = safeStorage.isEncryptionAvailable(); if (guardou) config.legendas = safeStorage.encryptString(JSON.stringify(c)).toString("base64"); }
  salvar(); return guardou;
}
let ligado = null; const servicoLegendas = () => (ligado ||= legendas.servico(SITE, { pedir: (u, o) => net.fetch(u, o), conta: lerConta, versao: app.getVersion() }));
const L = {
  estado: () => { const { chave, usuario } = lerConta(); return { tem: !!chave, usuario: usuario || "" }; },
  conta: async ({ chave = "", usuario = "", senha = "" }) => {
    const S = await servicoLegendas(), antes = lerConta(), nova = { chave: chave || antes.chave || "", usuario, senha: senha || (usuario === antes.usuario ? antes.senha : "") || "" };
    if (!nova.chave) throw new S.Falha("semchave"); if (/[^\x21-\x7e]/.test(nova.chave)) throw new S.Falha("chave"); if (usuario && !nova.senha) throw new S.Falha("semsenha");
    conta = nova; try { const r = await S.testar(); return { ...r, guardou: guardarConta(nova) }; } catch (e) { conta = antes; throw e; }
  },
  sair: () => { guardarConta({}); },
  buscar: async (c, perguntas) => { const p = dentro(config.pasta, c); if (!p) throw new Error("caminho"); const l = await (await servicoLegendas()).buscar(/\.(vob|ifo|iso)$/i.test(p) ? "" : p, perguntas), ja = new Set(config.baixadas?.[c]); return l.filter((x) => !ja.has(x.id)); },
  baixar: async (id) => (await servicoLegendas()).baixar(id),
  usada: (c, id) => { ((config.baixadas ||= {})[c] ||= []).push(id); salvar(); },        // guardada ou recusada: não gasta outro download com ela
  voz: async (c) => {
    const p = dentro(config.pasta, c); if (!p) throw new Error("caminho"); if (perfilVoz?.c === p) return perfilVoz.f; let ultimo = 0;
    const f = await converter.voz(p, (await servicoLegendas()).medidor(), (x) => { if (Date.now() - ultimo > 500) { ultimo = Date.now(); janela?.webContents.send("legenda", { c, parte: x }); } });
    if (f) perfilVoz = { c: p, f }; return f;
  },
  gravar: async (c, texto) => { const p = dentro(config.pasta, c); if (!p || !fs.existsSync(p)) throw new Error("caminho"); return comBarra(path.relative(path.resolve(config.pasta), await legendas.gravar(p, texto))); },
  parar: () => converter.pararVoz()
};
atender("legendas", async (o, ...x) => {
  if (!Object.hasOwn(L, o)) throw new Error("recusado");
  try { return { ok: await L[o](...x) }; }
  catch (e) { if (!e.tipo) console.warn(e); return { erro: e.tipo || (e.code === "ENOSPC" ? "espaco" : ["EPERM", "EACCES", "EROFS", "EBUSY"].includes(e.code) ? "gravar" : e.message === "parou" ? "parou" : "outro"), mais: e.mais }; }
});

/* ---------- HD e computador ---------- */
let mudando = null;                                  // AbortController da cópia em andamento
const mesmoDisco = (a, b) => { try { return !process.env.MTV_OUTRO_DISCO && fs.statSync(a).dev === fs.statSync(b).dev; } catch { return false; } };
const noHD = () => path.join(path.dirname(path.resolve(config.pasta)), mudanca.PASTA);        // ao lado da pasta dos vídeos
const temNoHD = () => !!config.pasta && path.resolve(noHD()) !== path.resolve(PROGRAMA) && mudanca.existe(path.join(noHD(), mudanca.DADOS, "programa.json"));
atender("lugar", () => ({ portatil: PORTATIL, programa: PROGRAMA, junto: !!config.pasta && mesmoDisco(PROGRAMA, config.pasta), noHD: temNoHD(), destino: config.pasta ? noHD() : "" }));
async function mudar(f) {
  if (mudando) throw new Error("ocupado");
  const c = mudando = new AbortController(), acordado = powerSaveBlocker.start("prevent-app-suspension"); let ultimo = 0;
  const andar = (etapa) => (x) => { if (Date.now() - ultimo > 250) { ultimo = Date.now(); janela?.webContents.send("mudanca", { etapa, ...x }); } };
  try { return await f(c.signal, andar); }
  catch (e) { if (c.signal.aborted) return { parou: true }; console.warn(e); return { erro: /EBUSY|EPERM|LOCK|locked/i.test(String(e)) ? "aberto" : e.code === "ENOSPC" ? "espaco" : "outro" }; }
  finally { mudando = null; powerSaveBlocker.stop(acordado); }
}
atender("levarParaHD", () => mudar(async (sinal, andar) => {
  if (!procurarPasta()) return { erro: "semhd" };
  const para = noHD(), dados = path.join(para, mudanca.DADOS); if (path.resolve(para) === path.resolve(PROGRAMA)) return { erro: "outro" };
  const r = await mudanca.copiar(await mudanca.doPrograma(PROGRAMA), PROGRAMA, para, { trocar: true, sinal, aoAndar: andar("programa") }); if (r.falta) return r;
  fs.mkdirSync(dados, { recursive: true }); session.defaultSession.flushStorageData();
  await mudanca.passarDados(null, dados, servir, andar("dados"));
  const arq = path.join(dados, "programa.json"); let la = {}; try { la = JSON.parse(fs.readFileSync(arq, "utf8")); } catch { /* primeira vez */ }
  fs.writeFileSync(arq, JSON.stringify({ ...la, pasta: config.pasta, relativa: path.relative(para, config.pasta), amostra: config.amostra }));
  return { ok: true, onde: para };
}));
const trazer = async (andar) => { if (!temNoHD()) return false; await mudanca.passarDados(path.join(noHD(), mudanca.DADOS), null, servir, andar("dados")); return true; };
atender("trazerDados", () => mudar(async (_, andar) => ({ ok: await trazer(andar) })));
atender("copiarMidias", async () => {
  if (mudando) throw new Error("ocupado");
  if (!procurarPasta()) return { erro: "semhd" };
  const r = process.env.MTV_DESTINO ? { filePaths: [process.env.MTV_DESTINO] } : await dialog.showOpenDialog(janela, { title: "Onde guardar os filmes e as séries neste computador?", defaultPath: app.getPath("videos"), buttonLabel: "Copiar para cá", properties: ["openDirectory", "createDirectory"] });
  if (!r.filePaths[0]) return { cancelou: true };
  const de = path.resolve(config.pasta), nome = path.basename(de) || "Filmes e Séries", para = path.join(r.filePaths[0], nome);
  if (path.resolve(para) === de || dentro(de, para)) return { erro: "mesma" };
  return mudar(async (sinal, andar) => {
    andar("contando")({});
    const c = await mudanca.copiar(await mudanca.midias(de, [noHD()]), de, para, { sinal, aoAndar: andar("midias") }); if (c.falta) return c;
    let dados = true; try { await trazer(andar); } catch (e) { console.warn(e); dados = false; }       // os vídeos já estão aqui: não perde a cópia por causa dos dados
    usarPasta(para); return { ok: true, nome, onde: para, dados, ...c };
  });
});
/* ---------- cartão para o tablet ---------- */
let cartao = null, pacote = null;                    // cartao: { para, lista }; pacote: o arquivo das capas, enquanto é gravado
const comBarra = (c) => c.split(path.sep).join("/"), tentar = async (f) => { try { return (await f()) || {}; } catch (e) { console.warn(e); return { erro: e.code === "ENOSPC" ? "espaco" : ["EBUSY", "EPERM", "EACCES", "EROFS"].includes(e.code) ? "aberto" : "outro" }; } };
atender("cartao", async () => {
  if (mudando) throw new Error("ocupado");
  if (!procurarPasta()) return { erro: "semhd" };
  const r = process.env.MTV_CARTAO ? { filePaths: [process.env.MTV_CARTAO] } : await dialog.showOpenDialog(janela, { title: "Escolha o cartão de memória", buttonLabel: "Usar este cartão", properties: ["openDirectory", "createDirectory"] });
  const p = r.filePaths[0]; if (!p) return null;
  // o Android não deixa apontar para a raiz do cartão: os vídeos ficam sempre numa pasta
  const de = path.resolve(config.pasta), nome = path.basename(de) || "Filmes e Séries", para = path.basename(p) === nome ? path.resolve(p) : path.join(p, nome);
  if (para === de || dentro(de, para) || dentro(para, de)) return { erro: "mesma" };
  return tentar(async () => {
    const lista = await mudanca.midias(de, [noHD()]), la = mudanca.existe(para) ? await mudanca.midias(para) : []; cartao = { de, para, lista };
    return { onde: para, livre: await mudanca.livre(para), aqui: lista.map((f) => [comBarra(f.c), f.n]), la: la.map((f) => comBarra(f.c)) };
  });
});
atender("copiarParaCartao", (l) => mudar(async (sinal, andar) => {
  const quer = new Set(l), lista = cartao.lista.filter((f) => quer.has(comBarra(f.c)));
  if (lista.some((f) => f.n >= 2 ** 32) && !(await mudanca.aceitaGrande(cartao.para))) return { erro: "fat32" };
  const c = await mudanca.copiar(lista, cartao.de, cartao.para, { sinal, aoAndar: andar("midias") }); return c.falta ? c : { ok: true, ...c };
}));
atender("pacote", (o, x) => tentar(async () => {
  if (o === "abrir") {
    await pacote?.h.close().catch(() => {}); pacote = null; if (x !== path.basename(x)) throw new Error("nome");
    await fs.promises.mkdir(cartao.para, { recursive: true }); const alvo = path.join(cartao.para, x); pacote = { alvo, h: await fs.promises.open(alvo + ".mendes-parte", "w") };
  } else if (o === "escrever") await pacote.h.writeFile(x);
  else {
    const { h, alvo } = pacote; pacote = null; if (o === "fechar") await h.sync(); await h.close();
    if (o === "fechar") await fs.promises.rename(alvo + ".mendes-parte", alvo); else await fs.promises.unlink(alvo + ".mendes-parte");
  }
}));
atender("pararMudanca", () => mudando?.abort());
atender("abrirDoHD", () => { const exe = path.join(noHD(), path.basename(process.execPath)); if (!temNoHD() || !mudanca.existe(exe)) return false; app.relaunch({ execPath: exe, args: [] }); app.quit(); return true; });

function servir(r) {
  const u = new URL(r.url); if (u.host !== "mendes") return new Response("", { status: 404 });
  let c; try { c = decodeURIComponent(u.pathname.slice(1)); } catch { return new Response("", { status: 400 }); }
  if (c === "midia/:mudanca") return new Response('<!DOCTYPE html><script type="module" src="/midia/:mudanca.js"></script>', { headers: { "content-type": "text/html" } });
  if (c === "midia/:mudanca.js") return entregar(path.join(__dirname, "mudanca.js"), r);
  if (c === "midia/:vivo" || c === "midia/:legenda") {       // o que a janela não entende, convertido na hora
    const q = u.searchParams, n = (k) => (q.get(k) ? +q.get(k) : null), arq = dentro(config.pasta, q.get("c") || ""); if (!arq) return new Response("", { status: 404 });
    return (c === "midia/:legenda" ? converter.legenda(arq, n("i") || 0) : converter.tocar(arq, { t: n("t") || 0, audio: n("a"), copiar: q.get("v") === "1", queimar: n("q") })).catch((e) => { console.warn(e.message); return new Response("", { status: 500 }); });
  }
  const p = c.startsWith("midia/") ? dentro(config.pasta, c.slice(6)) : dentro(SITE, c || "index.html");
  return p ? entregar(p, r) : new Response("", { status: 404 });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (janela) { saindo = false; janela.show(); if (janela.isMinimized()) janela.restore(); janela.focus(); } });
  app.whenReady().then(() => {
    try { config = JSON.parse(fs.readFileSync(arqConfig(), "utf8")); } catch { config = {}; }
    // o AniList pode não autorizar outras páginas a copiar as imagens; sem isto elas não poderiam ser guardadas para usar sem internet
    session.defaultSession.webRequest.onHeadersReceived({ urls: ["https://s4.anilist.co/*"] }, (r, ok) => {
      const h = Object.fromEntries(Object.entries(r.responseHeaders || {}).filter(([k]) => k.toLowerCase() !== "access-control-allow-origin")); ok({ responseHeaders: { ...h, "Access-Control-Allow-Origin": ["*"] } });
    });
    procurarPasta(); protocol.handle("app", servir);
    Menu.setApplicationMenu(null); abrirJanela();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", converter.parar);
}
