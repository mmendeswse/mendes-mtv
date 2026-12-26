/* O que a página pode pedir ao programa. Só caminhos dentro da pasta escolhida. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("mendes", {
  escolher: () => ipcRenderer.invoke("escolher"),
  listar: () => ipcRenderer.invoke("listar"),
  info: (c) => ipcRenderer.invoke("info", c),
  caminho: (c) => ipcRenderer.invoke("caminho", c),
  vlc: (id, c, op) => ipcRenderer.invoke("vlc", id, c, op),
  aoVLC: (f) => { ipcRenderer.on("vlc", (_, x) => f(x)); }
});
