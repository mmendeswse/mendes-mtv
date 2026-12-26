/* MENDES MTV para o computador: a mesma página do site numa janela própria, lendo o HD direto e usando o VLC. */
const { app, BrowserWindow, session, protocol, ipcMain, dialog, shell, Menu } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { dentro, listar, entregar } = require("./arquivos.cjs"), vlc = require("./vlc.cjs");

const ORIGEM = "app://mendes", SITE = app.isPackaged ? path.join(process.resourcesPath, "site") : path.join(__dirname, "..");
if (process.env.MTV_DADOS) app.setPath("userData", process.env.MTV_DADOS);
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, allowServiceWorkers: true, stream: true } }]);

const arqConfig = () => path.join(app.getPath("userData"), "programa.json");
let config = {}, janela = null, saindo = false;    // saindo: fechou a janela com o VLC aberto
const salvar = () => { try { fs.writeFileSync(arqConfig(), JSON.stringify(config)); } catch (e) { console.warn(e); } };

function abrirJanela() {
  const { largura = 1360, altura = 860, cheia = true } = config.janela || {};
  janela = new BrowserWindow({ width: largura, height: altura, minWidth: 420, minHeight: 480, show: false, backgroundColor: "#0b0b0f", title: "MENDES MTV", icon: path.join(__dirname, "icone.png"),
    webPreferences: { preload: path.join(__dirname, "ponte.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: "no-user-gesture-required" } });
  if (cheia) janela.maximize();
  janela.once("ready-to-show", () => janela.show());
  janela.on("close", (e) => { const b = janela.getNormalBounds(); config.janela = { largura: b.width, altura: b.height, cheia: janela.isMaximized() }; salvar(); session.defaultSession.flushStorageData();
    if (vlc.tocando()) { e.preventDefault(); saindo = true; janela.hide(); }      // espera o VLC fechar, para guardar onde parou
  });
  janela.on("closed", () => { janela = null; });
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
  config.pasta = p; salvar(); return { nome: path.basename(p) || p.replace(/[\\/]+$/, "") };
});
atender("listar", () => { if (!config.pasta) throw new Error("sem pasta"); return listar(config.pasta); });
atender("info", async (c) => { const p = dentro(config.pasta, c); try { const s = await fs.promises.stat(p); return { tamanho: s.size, data: s.mtimeMs }; } catch { return null; } });
atender("caminho", (c) => dentro(config.pasta, c));
atender("vlc", async (id, c, { tempo = 0, legenda = null } = {}) => {
  const p = dentro(config.pasta, c); if (!p || !fs.existsSync(p)) return "arquivo";
  const ok = await vlc.tocar(p, { tempo: +tempo || 0, legenda: legenda && dentro(config.pasta, legenda) }, (x) => { if (janela) { janela.webContents.send("vlc", { id, ...x, saindo }); if (x.fim && !x.trocado) { if (saindo) setTimeout(() => { if (saindo) janela?.close(); }, 1500); else janela.focus(); } } });
  return ok ? "ok" : "semvlc";
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (janela) { saindo = false; janela.show(); if (janela.isMinimized()) janela.restore(); janela.focus(); } });
  app.whenReady().then(() => {
    try { config = JSON.parse(fs.readFileSync(arqConfig(), "utf8")); } catch { config = {}; }
    // o AniList pode não autorizar outras páginas a copiar as imagens; sem isto elas não poderiam ser guardadas para usar sem internet
    session.defaultSession.webRequest.onHeadersReceived({ urls: ["https://s4.anilist.co/*"] }, (r, ok) => {
      const h = Object.fromEntries(Object.entries(r.responseHeaders || {}).filter(([k]) => k.toLowerCase() !== "access-control-allow-origin")); ok({ responseHeaders: { ...h, "Access-Control-Allow-Origin": ["*"] } });
    });
    protocol.handle("app", (r) => {
      const u = new URL(r.url); if (u.host !== "mendes") return new Response("", { status: 404 });
      let c; try { c = decodeURIComponent(u.pathname.slice(1)); } catch { return new Response("", { status: 400 }); }
      const p = c.startsWith("midia/") ? dentro(config.pasta, c.slice(6)) : dentro(SITE, c || "index.html");
      return p ? entregar(p, r) : new Response("", { status: 404 });
    });
    Menu.setApplicationMenu(null); abrirJanela();
  });
  app.on("window-all-closed", () => app.quit());
}
