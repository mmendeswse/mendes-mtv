/* Roda fora da tela, em dois papéis:
   "ffmpeg"  lê o original do HD aos pedaços e converte só o som para AAC (a imagem é copiada como está);
   "gravador" escreve a cópia no HD.
   Nada fica inteiro na memória. O FFmpeg não sabe esperar o disco, então o gravador anota quanto já escreveu
   num arquivinho interno do navegador, e o FFmpeg faz uma pausa quando está muito na frente. */
const MB = 1048576, LEITURA = 8 * MB, PEDACO = 4 * MB, FOLGA = 192 * MB;
self.onmessage = (e) => { const d = e.data; if (d.papel === "ffmpeg") converter(d); else if (d.papel === "gravador") gravador(d); else if (d.papel === "desistir") desistir(); };
let desistir = () => {};

async function contador(nome) {
  try { const r = await navigator.storage.getDirectory(); return await (await r.getFileHandle(nome, { create: true })).createSyncAccessHandle({ mode: "readwrite-unsafe" }); }
  catch { return null; }                             // navegador mais antigo: segue sem a pausa
}

/* ---------- gravador ---------- */
async function gravador({ porta, destino, conta }) {
  let saida, vez = Promise.resolve(), feito = 0, erro = null; const c = await contador(conta);
  const anotar = () => c?.write(new Float64Array([feito]), { at: 0 });
  anotar();
  try { saida = await destino.createWritable(); } catch (e) { return self.postMessage({ erro: e.name }); }
  const falhou = async (e) => { if (erro) return; erro = e; await saida.abort().catch(() => {}); c?.close(); self.postMessage({ erro: e.name }); };
  porta.onmessage = ({ data: d }) => {
    vez = vez.then(async () => {
      if (erro) return;
      if (d.dados) { await saida.write({ type: "write", position: d.em, data: d.dados }); feito += d.dados.byteLength; anotar(); }
      else if (d.fim) { await saida.close(); c?.close(); self.postMessage({ pronto: true }); }
    }).catch(falhou);
  };
  desistir = async () => { if (erro) return; erro = new Error(); await saida.abort().catch(() => {}); self.postMessage({ desistiu: true }); };
  self.postMessage({ aberto: true });
}

/* ---------- ffmpeg ---------- */
let sinal; const dormir = (ms) => { try { sinal ||= new Int32Array(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer); Atomics.wait(sinal, 0, 0, ms); } catch { const t = Date.now() + ms; while (Date.now() < t); } };

async function converter({ arquivo, porta, formato, conta }) {
  const linhas = [];
  try {
    importScripts("ffmpeg-core.js");
    const f = await createFFmpegCore({ locateFile: (n) => new URL(n, self.location.href).href }), FS = f.FS, c = await contador(conta);
    f.setLogger(({ message }) => { linhas.push(message); if (linhas.length > 40) linhas.shift(); });
    let ultimo = 0; f.setProgress(({ progress }) => { if (Date.now() - ultimo > 400) { ultimo = Date.now(); self.postMessage({ fracao: Math.min(1, Math.max(0, progress || 0)) }); } });

    // entrada: um arquivo cujo conteúdo vem do HD, 8 MB por vez
    const leitor = new FileReaderSync(); let ini = -1, bloco = null;
    FS.writeFile("/entrada", new Uint8Array(0));
    const e = FS.lookupPath("/entrada").node; e.usedBytes = arquivo.size;
    e.stream_ops = { ...e.stream_ops, read(_, memoria, onde, quantos, pos) {
      if (pos >= arquivo.size) return 0;
      if (!bloco || pos < ini || pos >= ini + bloco.length) { ini = pos; bloco = new Uint8Array(leitor.readAsArrayBuffer(arquivo.slice(pos, pos + LEITURA))); }
      const x = bloco.subarray(pos - ini, pos - ini + quantos); memoria.set(x, onde); return x.length;
    } };

    // saída: junta o que é seguido em pedaços de 4 MB e manda para o gravador
    const nome = "/saida." + formato, lido = new Float64Array(1); let buf = new Uint8Array(PEDACO), n = 0, em = 0, mandado = 0;
    const soltar = () => {
      if (!n) return;
      const dados = n === PEDACO ? buf : buf.slice(0, n); porta.postMessage({ dados, em }, [dados.buffer]); mandado += n; em += n;
      if (dados === buf) buf = new Uint8Array(PEDACO); n = 0;
      while (c && c.read(lido, { at: 0 }) && mandado - lido[0] > FOLGA) dormir(20);
    };
    FS.writeFile(nome, new Uint8Array(0));
    const s = FS.lookupPath(nome).node;
    s.stream_ops = { ...s.stream_ops, write(_, memoria, onde, quantos, pos) {
      if (pos !== em + n) { soltar(); em = pos; }
      for (let i = 0; i < quantos;) { const k = Math.min(quantos - i, PEDACO - n); buf.set(memoria.subarray(onde + i, onde + i + k), n); n += k; i += k; if (n === PEDACO) soltar(); }
      s.usedBytes = Math.max(s.usedBytes, pos + quantos); s.mtime = s.ctime = Date.now(); return quantos;
    } };

    const extras = formato === "mp4" ? [] : ["-map", "0:s?", "-map", "0:t?"];
    f.exec("-hide_banner", "-nostdin", "-y", "-i", "/entrada", "-map", "0:V:0", "-map", "0:a", ...extras, "-c", "copy", "-c:a", "aac", "-b:a", "192k", "-ac", "2", nome);
    if (f.ret !== 0 || !s.usedBytes) throw new Error("ffmpeg " + f.ret);
    soltar(); c?.close(); porta.postMessage({ fim: true });
  } catch (x) { self.postMessage({ erro: String(x?.message || x), detalhe: linhas.slice(-8).join("\n") }); }
}
