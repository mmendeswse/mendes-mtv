/* Episódio sem descrição em nenhum guia: a data em que passou. */
/** "1977-10-16" → { titulo, sinopse } com a data por extenso, ou null. */
export function pelaData(data, lingua = "pt") {
  const d = /^\d{4}-\d\d-\d\d$/.test(data || "") ? new Date(data + "T00:00:00Z") : null; if (!d || isNaN(d)) return null;
  const x = d.toLocaleDateString(lingua === "pt" ? "pt-BR" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return lingua === "pt" ? { titulo: `Episódio de ${x}`, sinopse: `Exibido pela primeira vez em ${x}. Os guias ainda não têm a descrição deste episódio.` }
    : { titulo: `Episode of ${x}`, sinopse: `First aired on ${x}. The guides have no description for this episode yet.` };
}
