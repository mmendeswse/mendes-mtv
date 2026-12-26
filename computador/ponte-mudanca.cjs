/* Janela escondida que passa os dados de uma cópia do programa para a outra (mudanca.cjs). */
const { ipcRenderer } = require("electron");
const pronta = new Promise((ok) => addEventListener("message", (e) => { if (e.data === "pronta") ok(); }));
ipcRenderer.on("porta", async (e, papel) => { const p = e.ports; await pronta; window.postMessage(papel, "*", p); });
addEventListener("message", (e) => { if (e.data?.andou) ipcRenderer.send("mudanca-andou", e.data.andou); });
