/* Episódio sem descrição em nenhum guia: um nome com a data em que passou e uma descrição geral, só com o que se sabe da série. */
const TEXTOS = {
  pt: { local: "pt-BR", nome: (x) => `Episódio de ${x}`, dia: (x) => `Episódio exibido em ${x}.`, ano: (x) => `Episódio de ${x}.`, so: (s, t, e) => `Episódio ${e} da ${t ? `temporada ${t}` : "parte de especiais"} de ${s}.` },
  en: { local: "en-US", nome: (x) => `Episode of ${x}`, dia: (x) => `Aired on ${x}.`, ano: (x) => `Episode from ${x}.`, so: (s, t, e) => `Episode ${e} of ${t ? `season ${t}` : "the specials"} of ${s}.` }
};
/** data: "1995-05-28" ou ""; ano: o que está no arquivo; sobre: a sinopse da série. Devolve { titulo: "" sem a data, sinopse }. */
export function geral({ data, ano, sobre, serie, temporada, episodio }, lingua = "pt") {
  const T = TEXTOS[lingua] || TEXTOS.pt, d = /^\d{4}-\d\d-\d\d$/.test(data || "") ? new Date(data + "T00:00:00Z") : null;
  const x = d && !isNaN(d) ? d.toLocaleDateString(T.local, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
  // a sinopse da série pode ser longa: bastam as primeiras frases
  let s = (sobre || "").replace(/\s+/g, " ").trim(); if (s.length > 220) s = (/^.{40,220}?[.!?](?=\s)/.exec(s) || [""])[0]; if (s && !/[.!?…]$/.test(s)) s += ".";
  return { titulo: x ? T.nome(x) : "", sinopse: [s, x ? T.dia(x) : ano ? T.ano(ano) : s ? "" : T.so(serie, temporada, episodio)].filter(Boolean).join(" ") };
}
