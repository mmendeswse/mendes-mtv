/* Descrições de episódios que o TMDB não tem, do TVmaze (dados CC BY-SA). Só o código público da série vai na pergunta; os textos vêm em inglês. */
const API = "https://api.tvmaze.com";
async function pedir(rota) {
  for (let i = 0; ; i++) {
    const r = await fetch(API + rota, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000) });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (i >= 3) throw new Error("TVmaze " + r.status);
    await new Promise((ok) => setTimeout(ok, r.status === 429 ? 5000 : 1500 * (i + 1)));
  }
}
const limpo = (html) => (html ? new DOMParser().parseFromString(html, "text/html").body.textContent.replace(/\s+/g, " ").trim() : "");
/** ids: { tvdb, imdb } → o número da série no TVmaze, ou null. */
export async function serie({ tvdb, imdb }) {
  const s = (tvdb && (await pedir("/lookup/shows?thetvdb=" + encodeURIComponent(tvdb)))) || (imdb && (await pedir("/lookup/shows?imdb=" + encodeURIComponent(imdb))));
  return s?.id || null;
}
/** { temporada: { número: { en: { titulo, sinopse } } } } */
export async function episodios(id) {
  const r = {};
  for (const e of (await pedir(`/shows/${id}/episodes`)) || []) if (e.number) (r[e.season] ||= {})[e.number] = { en: { titulo: e.name || "", sinopse: limpo(e.summary) } };
  return r;
}
