// Which of OGTV's videos are made for kids? (By request, 20 Dec 2026; what it is for: scripts/kids.mjs.) New videos are looked up as
// scripts/fetch-feeds.mjs and scripts/fetch-latest.mjs read them. Here, each night: every hand-picked video and audio-only track, and a
// seventh of the rest in turn, since a creator can change it later, and YouTube wants what its API said asked again within 30 days. The
// first time, or with "all", every video.
// 50 videos a request, one unit of the API's 10,000 a day: about 75 units a night, 420 for all.
// Without YT_API_KEY, as on a computer, it reads watch pages instead: at most KIDS_PAGES (300), of the categories named.
// If an unlikely share come back as made for kids, nothing is written: OGTV would stop counting everything.
// It marks the videos in js/feeds.js; scripts/fetch-feeds.mjs, which runs next, keeps the marks (.github/workflows/refresh-feeds.yml): node scripts/check-kids.mjs [all | category,category]
import {readFileSync} from "node:fs";
import {readKids, writeKids, kidsByApi, kidsByPage, noteKids, markFeeds} from "./kids.mjs";
const ROOT = new URL("../", import.meta.url), read = f => readFileSync(new URL(f, ROOT), "utf8"), sleep = ms => new Promise(r => setTimeout(r, ms));
const KEY = process.env.YT_API_KEY, ARG = process.argv[2] || "", list = readKids(), before = new Set(list.kids);
const S = new Function(["catalog", "feeds", "live", "festivals", "channels"].map(f => read(`js/${f}.js`)).join("\n") + ";return {CATALOG, FEED}")();
const CATS = ARG && ARG !== "all" ? new Set(ARG.split(",")) : null, ALL = !CATS && (ARG === "all" || !list.all);
if (!KEY && !CATS) { console.log("no YT_API_KEY: name the categories to look up, for example: node scripts/check-kids.mjs vigyan,bachche"); process.exit(0); }
const feedIds = new Set(S.FEED.map(v => v.id)), day = Math.floor(Date.now() / 864e5), hash = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const ids = new Set(), every = new Set(), catOf = new Map();
for (const v of S.CATALOG) { if (v.live) continue;
  const now = CATS ? CATS.has(v.cat) : ALL || !feedIds.has(v.id) || hash(v.id) % 7 === day % 7; // hand-picked every night, the rest in turn
  for (const id of [v.id, v.a]) if (id) { every.add(id); if (!catOf.has(id)) catOf.set(id, v.cat); if (now) ids.add(id); } }

const said = new Map(); let asked = 0, cut = "";
async function api(some) {
  for (let k = 0; ; k++) {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=status&maxResults=50&id=${some.join(",")}&key=${KEY}`, {signal: AbortSignal.timeout(20e3)}).catch(() => null); asked++;
    if (r?.ok) { for (const it of (await r.json()).items || []) said.set(it.id, kidsByApi(it.status)); return; } // one that is gone isn't among them: its mark stays as it was
    if (r?.status === 403 || k >= 3) throw new Error(r ? "HTTP " + r.status : "no answer"); // 403: the day's units are used up
    await sleep(2000 * (k + 1));
  }
}
async function page(id) {
  const h = {"accept-language": "en", cookie: "SOCS=CAI; CONSENT=YES+1", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"}; asked++;
  const r = await fetch("https://www.youtube.com/watch?v=" + id, {headers: h, signal: AbortSignal.timeout(20e3)}); if (r.status === 429) { cut = "YouTube refuses this computer more pages for now"; return; }
  const m = (await r.text()).match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});(?:var |<\/script>)/s);
  said.set(id, m ? kidsByPage(JSON.parse(m[1])) : null); await sleep(400);
}
const todo = KEY ? [...ids] : [...ids].slice(0, +process.env.KIDS_PAGES || 300);
try {
  if (KEY) for (let i = 0; i < todo.length; i += 50) await api(todo.slice(i, i + 50));
  else { let next = 0; await Promise.all(Array.from({length: 3}, async () => { while (next < todo.length && !cut) { const id = todo[next++]; await page(id).catch(() => said.set(id, null)); } })); }
} catch (e) { cut = e.message; } // what was learned before it is kept; the rest comes another night

const kids = [...said].filter(([, is]) => is).map(([id]) => id), silent = todo.length - [...said.values()].filter(x => x !== null).length;
const outside = kids.filter(id => catOf.get(id) !== "bachche").length; // the children's own category is meant to be
if (outside > Math.max(50, said.size * .3) && !CATS) { console.log(`${outside} of ${said.size} made for kids: too many to be real, nothing written`); process.exit(0); }
for (const [id, is] of said) noteKids(list, id, is);
for (const id of list.kids) if (!every.has(id)) list.kids.delete(id); // no longer on OGTV
if (ALL && !cut && said.size) list.all = new Date().toISOString().slice(0, 10);
writeKids(list); const marked = markFeeds(list);
const per = new Map(); for (const id of list.kids) per.set(catOf.get(id), (per.get(catOf.get(id)) || 0) + 1);
console.log(`looked up ${said.size} of ${todo.length} videos in ${asked} requests${cut ? ` (stopped: ${cut})` : ""}: ${kids.length} made for kids, ${silent} without an answer`);
console.log(`the list: ${list.kids.size} of ${every.size} videos (${[...list.kids].filter(id => !before.has(id)).length} new, ${[...before].filter(id => !list.kids.has(id)).length} taken off; ${marked} marks changed in js/feeds.js); by category: ${[...per].sort((a, b) => b[1] - a[1]).map(([c, n]) => c + " " + n).join(", ") || "none"}`);
