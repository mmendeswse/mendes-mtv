/* Nome para o episódio que não tem nome em lugar nenhum: o começo da descrição dele, cortado onde a frase ainda faz sentido. Tudo no aparelho. */
const MAXIMO = 60, MINIMO = 14;
/** Só o ano, uma data ou um número no lugar do nome, como em "T01E11 - 1988": não é nome. */
export const soNumero = (x) => /^[\s\d.,/()\-–]+$/.test(x || "");
// a primeira frase, sem confundir "Dr. Fulano" com um fim
const frase = (s) => { const m = /^.*?[^\s.](?<!\b(?:dr|dra|sr|sra|srta|prof|profa|st|mr|mrs|ms|[A-Z]))[.!?…]+(?=[\s"”']|$)/iu.exec(s); return m ? m[0] : s; };
const COMECOS = [
  /^(?:n[eo]ste|no|in this) (?:epis[oó]dio|programa|cap[ií]tulo|episode)[^,]{0,30},\s*/i,
  /^(?:o que (?:pode )?(?:acontecer?|ocorrer?)|what happens) (?:quando|se|when|if)\s+/i,
  /^(?:quando|when)\s+(?=[^,]+$)/i, /^e (?=\S)/i, /^[-–—•\s"“”']+/
];
// onde dá para parar, do corte mais limpo ao menos
const CORTES = [
  /\s*[,;:—–](?=\s)|\s+[-•](?=\s)/g,
  /\s+(?:e|mas|quando|enquanto|porque|pois|para|após|depois|até|onde|sem|and|but|when|while|after|because|until|where|so|to)(?=\s)/gi,
  /\s+(?:que|com|ao|aos|à|às|durante|por|pelo|pela|numa?|em|no|na|nos|nas|dentro|who|that|which|with|during|at|in|on|by|for)(?=\s)/gi
];
const SOLTAS = /(?:\s|^)[\s,;:—–-]*(?:e|ou|mas|que|quando|para|pra|com|sem|por|pelos?|pelas?|de|d[oa]s?|em|n[oa]s?|num|numa|ao|aos|às?|a|os?|as|uma?|uns|umas|seus?|suas?|se|não|mais|muito|é|são|está|foi|ser|ter|tem|vai|vão|and|or|but|that|when|to|with|without|by|of|in|on|at|the|an|his|her|their|is|are|as|for|who|from)$/i;
/** "Didi e Mussum" ou "O marido" ainda não dizem nada: precisa sobrar mais do que o começo. */
const serve = (x) => x.length >= MINIMO && x.split(/\s+/).length >= 3 && !SOLTAS.test(" " + x) && (x.match(/\(/g) || []).length === (x.match(/\)/g) || []).length;
export function tituloDe(sinopse) {
  let s = frase((sinopse || "").replace(/\s+/g, " ").replace(/\s*[([][^)\]]*[)\]]/g, "").trim());
  for (const c of COMECOS) s = s.replace(c, "");
  s = s.replace(/[\s.!?…,;:"”“]+$/g, "").replace(/["“”]/g, ""); if (!s) return "";
  const grande = (x) => x[0].toUpperCase() + x.slice(1);
  if (s.length <= MAXIMO) return grande(s);
  for (const re of CORTES) {
    const l = [...s.slice(0, MAXIMO + 1).matchAll(re)].map((m) => s.slice(0, m.index)).filter(serve);
    // "Didi, Dedé" é uma lista de nomes, não uma frase; "Até um bondoso" fica pela metade
    const bom = l.filter((x) => /(?:^|\s)\p{Ll}{4,}/u.test(x) && !/,\s+(?:e\s+)?\p{Lu}\S*(?:\s+\p{Lu}\S*)*$/u.test(x) && !(re === CORTES[0] && /^até\s/i.test(x))).at(-1); if (bom && (re !== CORTES[2] || bom.length > 20)) return grande(bom);
  }
  let r = s.slice(0, MAXIMO).replace(/\s+\S*$/, ""); while (SOLTAS.test(r)) r = r.replace(SOLTAS, "");
  return r ? grande(r) + "…" : "";
}
