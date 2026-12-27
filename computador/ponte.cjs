/* O que a página pode pedir ao programa. Só caminhos dentro da pasta escolhida. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("mendes", {
  escolher: () => ipcRenderer.invoke("escolher"),
  listar: () => ipcRenderer.invoke("listar"),
  info: (c) => ipcRenderer.invoke("info", c),
  caminho: (c) => ipcRenderer.invoke("caminho", c),
  video: (c) => ipcRenderer.invoke("video", c),
  vlc: (id, c, op) => ipcRenderer.invoke("vlc", id, c, op),
  lugar: () => ipcRenderer.invoke("lugar"),
  levarParaHD: () => ipcRenderer.invoke("levarParaHD"),
  trazerDados: () => ipcRenderer.invoke("trazerDados"),
  copiarMidias: () => ipcRenderer.invoke("copiarMidias"),
  cartao: () => ipcRenderer.invoke("cartao"),
  copiarParaCartao: (l) => ipcRenderer.invoke("copiarParaCartao", l),
  pacote: (o, x) => ipcRenderer.invoke("pacote", o, x),
  pararMudanca: () => ipcRenderer.invoke("pararMudanca"),
  abrirDoHD: () => ipcRenderer.invoke("abrirDoHD"),
  aoMudar: (f) => { ipcRenderer.on("mudanca", (_, x) => f(x)); },
  legendas: (o, ...x) => ipcRenderer.invoke("legendas", o, ...x),
  aoOuvir: (f) => { ipcRenderer.on("legenda", (_, x) => f(x)); },
  aoVLC: (f) => { ipcRenderer.on("vlc", (_, x) => f(x)); }
});
