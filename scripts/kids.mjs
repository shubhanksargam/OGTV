// Videos made for kids (by request, 20 Dec 2026). YouTube's Developer Policies (III.E.4) ask every site that embeds its videos to look up
// which are, and to turn tracking off around them: OGTV counts nothing while one plays, on any channel (js/analytics.js uncounted).
// The list is scripts/kids.json: scripts/check-kids.mjs looks videos up each night, and scripts/fetch-feeds.mjs those it reads. "all" is the
// day every video was last looked up in one go ("" never).
import {readFileSync, writeFileSync} from "node:fs";
const ROOT = new URL("../", import.meta.url), FILE = new URL("scripts/kids.json", ROOT);

export function readKids() {
  try { const j = JSON.parse(readFileSync(FILE, "utf8")); return {all: j.all || "", kids: new Set(j.kids)}; } catch { return {all: "", kids: new Set()}; }
}
export function writeKids({all, kids}) { // one to a line, sorted: a night's change is a few lines
  writeFileSync(FILE, `{"all": ${JSON.stringify(all)}, "kids": [\n${[...kids].sort().map(id => JSON.stringify(id)).join(",\n")}\n]}\n`);
}
// What YouTube says of a video: true or false, or null when it doesn't say
export const kidsByApi = status => typeof status?.madeForKids === "boolean" ? status.madeForKids : null;
// ...without a key, from its watch page: the small corner player keeps a video made for kids only while it is paused
export const kidsByPage = player => { const m = player?.playabilityStatus?.miniplayer?.miniplayerRenderer?.playbackMode; return !m ? null : m === "PLAYBACK_MODE_PAUSED_ONLY"; };
export function noteKids(list, id, is) { if (is === true) list.kids.add(id); else if (is === false) list.kids.delete(id); }
// The mark on a video's entry (js/feeds.js, js/c/): k, when it or its audio-only track is made for kids
export const markKids = (list, v) => list.kids.has(v.id) || v.a && list.kids.has(v.a) ? {...v, k: 1} : v;
// The marks in js/feeds.js, put in step with the list: only the lines whose mark changes are touched. How many
export function markFeeds(list) {
  const F = new URL("js/feeds.js", ROOT), src = readFileSync(F, "utf8"), eol = src.includes("\r\n") ? "\r\n" : "\n"; let n = 0;
  const lines = src.split(eol).map(l => { const m = l.match(/^(\{.*\})(,?)$/); if (!m) return l; const {k, ...v} = JSON.parse(m[1]), w = markKids(list, v);
    if (!!k === !!w.k) return l; n++; return JSON.stringify(w) + m[2]; });
  if (n) writeFileSync(F, lines.join(eol)); return n;
}
// The hand-picked ones (js/catalog.js, which no script writes), for the page: in js/feedmap.js, as the refused are
export function handKids() {
  const {kids} = readKids(), CATALOG = new Function(readFileSync(new URL("js/catalog.js", ROOT), "utf8") + ";return CATALOG")();
  return [...new Set(CATALOG.filter(v => kids.has(v.id) || v.a && kids.has(v.a)).map(v => v.id))].sort().join(" ");
}
