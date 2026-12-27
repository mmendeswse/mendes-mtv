/* Acerta os tempos de uma legenda pelas falas do vídeo. O perfil diz, a cada 0,03 s, o quanto a voz se destaca do que há em volta (quem mede é o
   computador/legendas.cjs). Aqui a legenda desliza sobre esse perfil até as falas caírem em cima das vozes. Serve para qualquer idioma. */
export const PASSO = 0.03;
/** Legendas feitas para 23,976, 24 e 25 quadros por segundo andam em velocidades diferentes. */
const VELOCIDADES = [1, 25 / 23.976, 23.976 / 25, 25 / 24, 24 / 25, 24 / 23.976, 23.976 / 24];
const LONGE = 120, MINIMO = 12;                       // procura até 2 minutos de diferença; com menos falas que isto, não dá para confirmar

/** Compara cada ponto com os segundos vizinhos: trilha alta e trilha baixa passam a pesar igual. Devolve a soma acumulada. */
function acumular(perfil, janela = 3) {
  const n = perfil.length, w = Math.round(janela / PASSO), P = new Float64Array(n + 1), Q = new Float64Array(n + 1), v = new Float64Array(n);
  for (let i = 0; i < n; i++) { P[i + 1] = P[i] + perfil[i]; Q[i + 1] = Q[i] + perfil[i] ** 2; }
  let s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n, i + w + 1), m = (P[b] - P[a]) / (b - a), d = Math.sqrt(Math.max(1e-6, (Q[b] - Q[a]) / (b - a) - m * m));
    v[i] = (perfil[i] - m) / (d + 0.3); s1 += v[i]; s2 += v[i] ** 2;
  }
  const m = s1 / n, d = Math.sqrt(Math.max(1e-9, s2 / n - m * m)), A = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) A[i + 1] = A[i] + (v[i] - m) / d;
  return A;
}
/** A legenda costuma ficar na tela mais tempo que a fala: vale o tempo de dizer o texto. */
const trecho = (f) => [f.de, Math.min(f.ate, f.de + 0.5 + 0.065 * f.html.replace(/<[^>]+>|&\w+;/g, " ").trim().length)];
const soma = (A, falas, k, o) => { const n = A.length - 1; let s = 0; for (const [a, b] of falas) { const i = Math.round((a * k + o) / PASSO), j = Math.round((b * k + o) / PASSO); s += A[j < 0 ? 0 : j > n ? n : j] - A[i < 0 ? 0 : i > n ? n : i]; } return s; };
const quadros = (falas, k) => falas.reduce((t, [a, b]) => t + (b - a) * k, 0) / PASSO;

function procurar(A, falas) {
  const r = []; let s1 = 0, s2 = 0;
  for (const k of VELOCIDADES) { const raiz = Math.sqrt(quadros(falas, k)); for (let o = -LONGE; o <= LONGE; o += PASSO * 2) { const s = soma(A, falas, k, o) / raiz; r.push([s, k, o]); s1 += s; s2 += s * s; } }
  const m = s1 / r.length, d = Math.sqrt(Math.max(1e-9, s2 / r.length - m * m)), z = (x) => (x - m) / d;
  const b = r.reduce((x, y) => (y[0] > x[0] ? y : x)), meio = falas[falas.length >> 1][0];
  // o segundo lugar conta só se for mesmo outro encaixe, e não o vizinho do primeiro
  const outro = r.reduce((x, y) => (y[0] > x && Math.abs(y[2] + y[1] * meio - b[2] - b[1] * meio) > 3 ? y[0] : x), -Infinity);
  return { k: b[1], o: b[2], z: z(b[0]), z2: z(outro), nota: (s, n) => z(s / Math.sqrt(n)) };
}
/** Versões com cortes ou intervalos diferentes: a diferença muda no meio do vídeo. Divide em trechos, mas só quando o ganho é claro. */
function emTrechos(A, falas, g) {
  const os = []; for (let o = -60; o <= 60; o += PASSO * 2) os.push(g.o + o);
  const n = os.length, pena = 16 * Math.sqrt((quadros(falas, g.k) / falas.length) * 6), de = []; let antes = new Float64Array(n);
  falas.forEach((f, x) => {
    let mi = 0; for (let i = 1; i < n; i++) if (antes[i] > antes[mi]) mi = i;
    // um corte cai quase sempre num silêncio, e não entre duas falas seguidas
    const muda = x ? antes[mi] - pena * (f[0] - falas[x - 1][1] > 4 ? 0.95 : 1) : -Infinity, agora = new Float64Array(n), veio = new Int32Array(n), so = [f];
    for (let i = 0; i < n; i++) { veio[i] = antes[i] >= muda ? i : mi; agora[i] = Math.max(antes[i], muda) + soma(A, so, g.k, os[i]); }
    antes = agora; de.push(veio);
  });
  let i = 0; for (let j = 1; j < n; j++) if (antes[j] > antes[i]) i = j;
  const qual = []; for (let x = falas.length - 1; x >= 0; x--) { qual[x] = i; i = de[x][i]; }
  const partes = []; falas.forEach((f, x) => { if (!x || qual[x] !== qual[x - 1]) partes.push({ i: x, o: os[qual[x]], falas: [] }); partes.at(-1).falas.push(f); });
  return partes;
}
const afinar = (A, falas, k, o) => { let m = [-Infinity, o]; for (let x = -0.24; x <= 0.241; x += PASSO) { const s = soma(A, falas, k, o + x); if (s > m[0]) m = [s, o + x]; } return m[1]; };

/** Devolve { certo, falas, partes }. certo = false: as falas não combinam com o vídeo (outro filme, outra versão) ou não há como confirmar. */
export function sincronizar(perfil, falas) {
  const nao = { certo: false, falas, partes: [] }, dur = perfil.length * PASSO; if (falas.length < MINIMO || dur < 60) return nao;
  const t = falas.map(trecho).filter(([a, b]) => b > a), A = acumular(perfil), g = procurar(A, t);
  let partes = [{ i: 0, o: g.o, falas: t }], certo = g.z >= 5 && g.z >= g.z2 * 1.3;
  if (t.length >= 24 && g.z >= 3.5) {
    const p = emTrechos(A, t, g);
    if (p.length > 1 && p.length <= 8 && p.every((x) => x.falas.length >= 6 && g.nota(soma(A, x.falas, g.k, x.o), quadros(x.falas, g.k)) >= 4.5)) { partes = p; certo = true; }
  }
  if (!certo) return { ...nao, z: g.z, z2: g.z2 };
  for (const p of partes) p.o = afinar(A, p.falas, g.k, p.o);
  const inicio = partes.map((p) => p.falas[0][0]), novas = [];
  for (const f of falas) {
    let x = 0; while (x + 1 < partes.length && f.de >= inicio[x + 1]) x++;
    const de = f.de * g.k + partes[x].o, ate = f.ate * g.k + partes[x].o; if (ate <= 0.1 || de >= dur) continue;
    novas.push({ ...f, de: Math.max(0, de), ate, x });
  }
  for (let i = 1; i < novas.length; i++) if (novas[i].x !== novas[i - 1].x) novas[i - 1].ate = Math.max(novas[i - 1].de + 0.1, Math.min(novas[i - 1].ate, novas[i].de));
  // quase tudo tem de caber no vídeo: senão é a legenda de uma versão maior
  if (novas.length < falas.length * 0.9) return { ...nao, z: g.z, z2: g.z2 };
  return { certo: true, falas: novas.map(({ x, ...f }) => f), partes: partes.map((p) => ({ i: p.i, o: +p.o.toFixed(2) })), k: g.k, z: g.z, z2: g.z2 };
}
