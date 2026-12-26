/* Muda o programa e os vídeos de lugar: põe o programa no HD e copia os vídeos do HD para o computador.
   Só copia: nada é apagado do lugar de origem, e nenhum vídeo que já exista no destino é trocado. */
const { BrowserWindow, MessageChannelMain, session, ipcMain } = require("electron");
const fs = require("original-fs"), path = require("node:path"), { pipeline } = require("node:stream/promises"), { Transform } = require("node:stream");   // original-fs copia o app.asar como arquivo comum

const PASTA = "MENDES MTV", DADOS = "dados";
const MIDIA = /\.(mkv|mp4|m4v|webm|avi|mov|wmv|mpe?g|ts|m2ts|flv|ogv|divx|rmvb|3gp|vob|iso|ifo|bup|srt|vtt|ass|ssa|sub|idx|jpe?g|png|nfo)$/i;
const OCULTA = /^(\$|\.|System Volume Information$)/i;
const existe = (p) => { try { return fs.existsSync(p); } catch { return false; } };

/** A pasta de vídeos, mesmo que o HD tenha mudado de letra ou o programa de lugar. A amostra evita pegar outra pasta de mesmo nome. */
function acharPasta({ pasta, relativa, amostra = [] }, programa) {
  const serve = (p) => existe(p) && (!amostra.length || amostra.some((a) => existe(path.join(p, a))));
  const l = [relativa && path.resolve(programa, relativa), pasta];
  if (process.platform === "win32" && /^[a-z]:/i.test(pasta || "")) for (const x of "CDEFGHIJKLMNOPQRSTUVWXYZ") l.push(x + pasta.slice(1));
  return l.find((p) => p && serve(p)) || null;
}

async function juntar(raiz, serve, pular = []) {
  const l = [], entrar = async (dir, pre) => {
    for (const i of await fs.promises.readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, i.name);
      if (pular.includes(p)) continue;
      if (i.isDirectory()) { if (!OCULTA.test(i.name)) await entrar(p, path.join(pre, i.name)); }
      else if (i.isFile() && serve(i.name, pre)) { const s = await fs.promises.stat(p); l.push({ c: path.join(pre, i.name), n: s.size, data: s.mtime }); }
    }
  };
  await entrar(raiz, ""); return l;
}
const tamanhoDe = async (p) => { try { return (await fs.promises.stat(p)).size; } catch { return -1; } };
async function livre(p) { while (!existe(p) && path.dirname(p) !== p) p = path.dirname(p); const s = await fs.promises.statfs(p); return s.bavail * s.bsize; }

/** Cada arquivo só ganha o nome certo depois de inteiro: parar no meio não deixa vídeo pela metade, e a cópia continua de onde parou. */
async function copiar(lista, de, para, { trocar = false, sinal, aoAndar }) {
  const feitos = await Promise.all(lista.map((f) => (trocar ? -1 : tamanhoDe(path.join(para, f.c)))));
  const fila = lista.filter((_, i) => feitos[i] < 0), diferentes = lista.filter((f, i) => feitos[i] >= 0 && feitos[i] !== f.n).length;
  const total = fila.reduce((a, f) => a + f.n, 0), tem = await livre(para);
  if (tem < total + 200e6) return { falta: total + 200e6 - tem, precisa: total, livre: tem };
  let feito = 0;
  for (const f of fila) {
    const alvo = path.join(para, f.c), parte = alvo + ".mendes-parte";
    sinal?.throwIfAborted(); await fs.promises.mkdir(path.dirname(alvo), { recursive: true });
    try {
      await pipeline(fs.createReadStream(path.join(de, f.c), { highWaterMark: 1 << 20 }), new Transform({ transform(x, _, ok) { feito += x.length; aoAndar({ feito, total, nome: path.basename(f.c) }); ok(null, x); } }), fs.createWriteStream(parte), { signal: sinal });
      if ((await tamanhoDe(parte)) !== f.n) throw new Error("cópia incompleta");
      await fs.promises.utimes(parte, f.data, f.data).catch(() => {});
      await fs.promises.rename(parte, alvo);
    } catch (e) { await fs.promises.unlink(parte).catch(() => {}); throw e; }
  }
  return { diferentes, copiados: fila.length };
}
const midias = (raiz, pular) => juntar(raiz, (n) => MIDIA.test(n), pular);
const doPrograma = (dir) => juntar(dir, (n, pre) => pre || !/^unins.*\.exe$/i.test(n), [path.join(dir, DADOS)]);

/** Junta os dados de uma cópia do programa na outra (perfis, onde parou, lista, fichas, imagens). Vale o registro mais recente. */
async function passarDados(de, para, servir, aoAndar) {
  const abrir = async (dados) => {
    const s = dados ? session.fromPath(dados) : session.defaultSession;
    if (dados && !s.protocol.isProtocolHandled("app")) s.protocol.handle("app", servir);
    const j = new BrowserWindow({ show: false, webPreferences: { session: s, preload: path.join(__dirname, "ponte-mudanca.cjs"), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
    await j.loadURL("app://mendes/midia/:mudanca"); return j;       // endereço que o sw.js não atende
  };
  const janelas = []; let ouvir;
  try {
    const a = await abrir(de); janelas.push(a); const b = await abrir(para); janelas.push(b);
    const { port1, port2 } = new MessageChannelMain();
    await new Promise((ok, erro) => {
      ouvir = (e, x) => { if (e.sender !== a.webContents) return; if (x.erro) erro(new Error(x.erro)); else if (x.fim) ok(); else aoAndar(x); };
      ipcMain.on("mudanca-andou", ouvir);
      for (const j of janelas) j.webContents.once("render-process-gone", () => erro(new Error("a janela fechou")));
      b.webContents.postMessage("porta", "recebe", [port2]); a.webContents.postMessage("porta", "envia", [port1]);
    });
    b.webContents.session.flushStorageData(); await new Promise((ok) => setTimeout(ok, 1000));
  } finally { if (ouvir) ipcMain.off("mudanca-andou", ouvir); for (const j of janelas) if (!j.isDestroyed()) j.destroy(); }
}
/** FAT32 não guarda arquivo de 4 GB ou mais: experimenta antes, para não descobrir depois de uma hora copiando. */
async function aceitaGrande(dir) {
  const p = path.join(dir, "teste.mendes-parte"); await fs.promises.mkdir(dir, { recursive: true });
  try { await fs.promises.writeFile(p, ""); await fs.promises.truncate(p, 2 ** 32 + 1); return true; } catch { return false; } finally { await fs.promises.unlink(p).catch(() => {}); }
}
module.exports = { aceitaGrande, livre, PASTA, DADOS, acharPasta, copiar, midias, doPrograma, passarDados, existe };
