// Every video OGTV can play, still there and still embeddable? (By request, 19 Dec 2026.) A check of all 21,157 found 31
// deleted or made private since they were added, none with embedding turned off. A source's own videos are checked as
// scripts/fetch-feeds.mjs reads them, but those kept from earlier lists and the hand-picked ones in js/catalog.js were never
// looked at again.
// YouTube's oEmbed answers 200 only for a public video whose uploader allows embedding (401: embedding off, 403: private,
// 404: gone). It needs no key and spends none of the YouTube API's quota.
// Each night: every hand-picked video and audio-only track, and a seventh of the rest in turn, so the whole catalogue is
// looked at once a week. A video that fails twice, a minute apart, is added to scripts/refused.json as viewers' reports are:
// left out for everyone for 30 days (scripts/fetch-feeds.mjs writes the list into js/feeds.js), then looked at again.
// If an unlikely share fail (YouTube refusing GitHub's machines, say), nothing is written.
// Run before scripts/fetch-feeds.mjs (.github/workflows/refresh-feeds.yml): node scripts/check-embeds.mjs [all]
import {readFileSync, writeFileSync} from "node:fs";
const ROOT = new URL("../", import.meta.url), read = f => readFileSync(new URL(f, ROOT), "utf8"), sleep = ms => new Promise(r => setTimeout(r, ms));
const S = new Function(["catalog", "feeds", "live", "festivals", "channels"].map(f => read(`js/${f}.js`)).join("\n") + ";return {CATALOG, FEED, LIVE}")();
const feedIds = new Set(S.FEED.map(v => v.id)), day = Math.floor(Date.now() / 864e5), ALL = process.argv[2] === "all";
const hash = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const ids = new Set();
for (const v of S.CATALOG) { if (v.live) continue;
  if (ALL || !feedIds.has(v.id) || hash(v.id) % 7 === day % 7) ids.add(v.id); // hand-picked every night, the rest in turn
  if (v.a) ids.add(v.a); } // a covered song's audio-only track
const list = [...ids];
async function ask(id) {
  for (let k = 0; k < 5; k++) {
    try { const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, {headers: {"user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"}, signal: AbortSignal.timeout(15e3)});
      if (r.status === 200) return "ok"; if ([401, 403, 404].includes(r.status)) return r.status; } catch {}
    await sleep(15e3 * (k + 1)); } // throttled, or no answer: wait and ask again
  return "unknown";
}
const failed = []; let next = 0, unknown = 0; const t0 = Date.now();
await Promise.all(Array.from({length: 6}, async () => { while (next < list.length) { const id = list[next++], a = await ask(id); if (a === "unknown") unknown++; else if (a !== "ok") failed.push([id, a]); await sleep(100); } }));
const gone = []; for (const [id] of failed) { await sleep(400); if (await ask(id) !== "ok") gone.push(id); } // asked again: never on one answer
const why = {401: "embedding turned off", 403: "private", 404: "deleted"};
console.log(`checked ${list.length} videos in ${Math.round((Date.now() - t0) / 1000)} s: ${gone.length} deleted, private or not embeddable, ${unknown} without an answer`);
for (const id of gone) { const v = S.CATALOG.find(x => x.id === id || x.a === id); console.log(`  ${id} (${why[failed.find(f => f[0] === id)[1]]}) ${v ? v.cat + " · " + v.t.slice(0, 60) : ""}`); }
if (gone.length > Math.max(20, list.length * .03) || unknown > list.length * .2) { console.log("too many at once to be real: nothing written"); process.exit(0); }
const FILE = new URL("scripts/refused.json", ROOT), refused = (() => { try { return JSON.parse(read("scripts/refused.json")); } catch { return {}; } })(), today = new Date().toISOString().slice(0, 10);
for (const id of gone) refused[id] = today;
writeFileSync(FILE, "{\n" + Object.keys(refused).sort().map(id => JSON.stringify(id) + ": " + JSON.stringify(refused[id])).join(",\n") + "\n}\n");
