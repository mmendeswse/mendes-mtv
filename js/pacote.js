/* O arquivo que leva capas, informações e perfis para o tablet: fica no cartão, dentro da pasta dos vídeos.
   Formato: MARCA, as imagens uma depois da outra, o índice em JSON, o tamanho do índice (8 bytes) e MARCA de novo.
   O fim só é gravado por último: um arquivo pela metade não é aceito. A chave do TMDB não vai. */
import * as banco from "./banco.js";
import "./guarda.js";
const { guarda } = globalThis;
export const NOME = "MENDES MTV.tablet";
const MARCA = new TextEncoder().encode("MTVPACK1"), PEDACO = 4 << 20;

/** Quão nova é a ficha; com a lista de logos ou traduzida vale mais que a mesma ficha sem isso. */
export const idade = (f) => (f.id === null ? 0 : (f.em || 0) + (f.logos ? 1 : 0) + (f.traduzida ? 1 : 0) + (f.mais ? 1 : 0));

/** Entrega os pedaços do arquivo a "escrever", na ordem. */
export async function montar(escrever, andar = () => {}) {
  await escrever(MARCA);
  const ks = await guarda.chaves("imagens"), imagens = []; let feito = 0;
  for (const k of ks) {
    const x = await guarda.ler("imagens", k); if (!x) continue;
    if (x.dados) { imagens.push([k, x.tipo, x.dados.byteLength]); await escrever(new Uint8Array(x.dados)); } else imagens.push([k, "", -1]);
    if (++feito % 20 === 0) andar(feito, ks.length);
  }
  const j = new TextEncoder().encode(JSON.stringify({ em: Date.now(), perfis: banco.exportar(), fichas: [...(await banco.lerFichas())], imagens }));
  await escrever(j); const fim = new Uint8Array(16); new DataView(fim.buffer).setFloat64(0, j.length); fim.set(MARCA, 8); await escrever(fim);
}
const marcado = (b, o) => MARCA.every((x, i) => b[o + i] === x);
/** O índice, ou null se o arquivo não for um pacote inteiro. arquivo: { size, slice } */
export async function indice(arquivo) {
  if (arquivo.size < 24) return null;
  const f = new Uint8Array(await arquivo.slice(arquivo.size - 16, arquivo.size).arrayBuffer()); if (f.length !== 16 || !marcado(f, 8)) return null;
  const n = new DataView(f.buffer, f.byteOffset).getFloat64(0); if (!(n > 0 && n <= arquivo.size - 24)) return null;
  const j = JSON.parse(new TextDecoder().decode(await arquivo.slice(arquivo.size - 16 - n, arquivo.size - 16).arrayBuffer()));
  return j && Array.isArray(j.fichas) && Array.isArray(j.imagens) ? j : null;
}
/** Junta ao que já existe neste aparelho; em cada item vale o mais recente. As imagens entram antes dos perfis: se parar no meio, recomeça de onde estava. */
export async function receber(arquivo, j, andar = () => {}) {
  const tem = new Set(await guarda.chaves("imagens")), la = await banco.lerFichas(); let pos = MARCA.length, bloco = null, ini = 0, feito = 0;
  for (const [k, tipo, n] of j.imagens) {
    const de = pos; if (n > 0) pos += n;
    if (!tem.has(k)) {
      if (n < 0) await guarda.semImagem(k);
      else {
        if (!bloco || de < ini || pos > ini + bloco.byteLength) { ini = de; bloco = await arquivo.slice(de, Math.min(arquivo.size, de + Math.max(n, PEDACO))).arrayBuffer(); }
        await guarda.gravar("imagens", k, new Response(bloco.slice(de - ini, pos - ini), { headers: { "content-type": tipo } }));
      }
    }
    if (++feito % 20 === 0) andar(feito, j.imagens.length);
  }
  localStorage.removeItem("mendes-mtv-quadros-conferidos");      // o pacote pode ter sido montado por uma versão que aceitava foto escura
  for (const [k, f] of j.fichas) if (!la.has(k) || (f.id !== null && idade(f) > idade(la.get(k)))) await banco.gravarFicha(k, f);
  banco.importar(j.perfis);
}
