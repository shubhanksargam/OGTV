// Builds js/feeds.js from the creators in scripts/feeds.json.
// For each creator: read the public RSS feed (latest ~15 uploads), then keep videos that
// play in an embed, aren't live, are family-safe and fit the length limits.
// Uses the YouTube Data API when YT_API_KEY is set, otherwise reads each watch page.
// A creator that fails this run keeps its videos from the previous js/feeds.js.
// A source is a creator ("id": channel ID, latest ~15 uploads) or a playlist ("playlist": ID, first "take" videos).
// "match"/"skip" are case-insensitive regexes on the title, e.g. only trailers from a music label.
// "keepDays" keeps videos from earlier runs that are newer than that many days.
// "maxDays" keeps only videos uploaded in the last that many days (e.g. this week's match highlights).
// "authors": only videos uploaded by these channels (use fan-made playlists to find films, keep official uploads only).
// "videos": videos chosen by hand, in place of a channel or playlist: a list of IDs, or {ID: the title to show}.
// "year": the year a label's own list is of ("Best of 2016"), for the decade channels (scripts/decades.mjs).
// "list": "popular" reads the channel's most popular uploads instead of its latest (used for Blockbusters).
// "route": sorts each song by scripts/home.mjs (YouTube's India chart): {"south": {cat, tag, lang}, "foreign": {...}} sends
//   South Indian and foreign songs to those categories instead, null leaves them out; desi songs stay in "cat".
//   "regional": null also leaves out desi songs in a language other than Hindi, Punjabi or Urdu (Desi Pop's Reels).
//   "devotional": {cat, tag, lang} sends desi devotional songs there (Bhakti); one in a regional language is left out.
//   "desi": null leaves out every desi song (Global Hits' charts, by request: no desi song there).
// "noLangs" (a routed source): desi songs in these regional languages are left out (Desi Pop: Bhojpuri and its neighbours).
// Usage: node scripts/fetch-feeds.mjs            refresh every source
//        node scripts/fetch-feeds.mjs khel,geet  refresh only these categories (or sources, by their "src"), keep the rest as they are
import {readFile, writeFile} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {roman} from "./roman.mjs";
import {homeOf, coverOf, desiLangOf, devotionalOf, SOUTH_LABEL} from "./home.mjs";
import {BHOJPURI, BIHAR_FOLK, SOUTH_TITLE, SOUTH_AUTHOR} from "./feed-rules.mjs";
import {ERA_CATS, eraWhy} from "./era-check.mjs";
import {DECADE_CATS, isListed, sortDecades} from "./decades.mjs";
import {readKids, writeKids, kidsByApi, kidsByPage, noteKids, markKids} from "./kids.mjs";

const ROOT = new URL("..", import.meta.url);
const OUT = new URL("js/feeds.js", ROOT);
const KIDS = readKids(); // the videos made for kids (scripts/kids.mjs): those read tonight are noted, and each is marked where it is written
const {feeds, blockChannels = [], blockVideos = [], noSouthIn = [], noBhojpuriIn = [], strictNoBhojpuriIn = [], noMuslimDevotionalIn = []} = JSON.parse(await readFile(new URL("scripts/feeds.json", ROOT), "utf8"));
const BLOCKED = new Set(blockChannels.map(s => s.toLowerCase())); // uploaders never used, whichever source lists them
// Reels never air: a Short (its /shorts/ address answers instead of redirecting) or a portrait clip. Only videos of
// 3 minutes or less can be either; each is checked once and remembered in scripts/reels.json.
const REELS_FILE = new URL("scripts/reels.json", ROOT);
const reelSeen = await readFile(REELS_FILE, "utf8").then(JSON.parse).catch(() => ({}));
async function isReel(id) {
  if (id in reelSeen) return reelSeen[id];
  let reel = false;
  try {
    reel = (await fetch("https://www.youtube.com/shorts/" + id, {method: "HEAD", redirect: "manual"})).status === 200;
    if (!reel) { const h = await (await fetch("https://www.youtube.com/watch?v=" + id, {headers: {"accept-language": "en"}})).text();
      const m = h.match(/"width":(\d+),"height":(\d+)/); reel = !!m && +m[2] > +m[1] }
  } catch (e) { return false } // not known yet: let it through, check again next run
  return (reelSeen[id] = reel);
}
// South Indian songs belong on Deccan Chargers: the music categories in noSouthIn skip them (by script, language or label)
// Purvaiya plays no modern Bhojpuri (nor Santhali or Khortha) (its categories are in noBhojpuriIn); classics such as Sharda Sinha and Nadiya Ke Paar stay
const NO_BHOJPURI = new Set(noBhojpuriIn); // BHOJPURI, BIHAR_FOLK, SOUTH_TITLE, SOUTH_AUTHOR: scripts/feed-rules.mjs
// Global Hits plays no Bhojpuri at all, by request (its categories are in strictNoBhojpuriIn): not even Chhath geet, which
// Purvaiya keeps (Sharda Sinha). Its songs are judged by their title, and new ones by their YouTube tags and description
// too, as a Bhojpuri upload often names only its singer ("Daura Leke Sanghe Jata Bhatar Ho", tagged "chhath geet")
const STRICT_BHOJPURI = new Set(strictNoBhojpuriIn);
const NO_SOUTH = new Set(noSouthIn);
// A source's longest upload, in minutes: 60 unless it says; "maxMin": null is no limit (Vibe's festival songs, by request)
const maxOf = f => f.maxMin === null ? Infinity : f.maxMin ?? 60;
// Desi Pop plays no Muslim devotional songs (by request, 23 Nov 2026; its chart's devotional songs go to Bhakti): naats, nasheeds,
// qasidas, nohas, "Allah Hu"... by their titles. Not sufi or qawwali, mostly film and pop songs
const NO_MUSLIM_DEVOTIONAL = new Set(noMuslimDevotionalIn), MUSLIM_DEVOTIONAL = /\b(allah\s*h[ou]+|naats?|nasheeds?|qas[ie]e?das?|nohas?|nauha|marsiya|durood|darood|salawat|hamd|manqabat|ya nabi)\b/i;
const KEY = process.env.YT_API_KEY;
const HEADERS = {"accept-language": "en-IN,en;q=0.9", cookie: "SOCS=CAI; CONSENT=YES+1",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, {headers: HEADERS}); if (r.ok) return r.text(); throw new Error("HTTP " + r.status); }
    catch (e) { if (i >= tries) throw e; await sleep(1500 * i); }
  }
}

async function rss(channelId, playlist) { // a channel's latest 15 uploads, or a playlist's, with their dates
  const xml = await get("https://www.youtube.com/feeds/videos.xml?" + (playlist ? "playlist_id=" + playlist : "channel_id=" + channelId));
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1])
    .filter(e => !e.includes("/shorts/")) // the feed links Shorts as /shorts/ID
    .map(e => ({id: e.match(/<yt:videoId>([^<]+)/)[1], pub: (e.match(/<published>([^<]+)/) || [])[1]?.slice(0, 10)}));
}

// A channel's latest uploads. YouTube's RSS feeds return 404 for many channels at random, so:
// with an API key, the channel's uploads playlist through the API (no RSS at all);
// without one, RSS first, then the uploads playlist page ("UU" + the channel ID after "UC").
// "UULF…" is the same uploads list without Shorts (podcasts post dozens of clips between episodes); "UU…" is the fallback.
async function uploads(channelId, popular) {
  const lists = popular ? ["UULP" + channelId.slice(2)] : ["UULF" + channelId.slice(2), "UU" + channelId.slice(2)]; // UULP: most popular, for "the best of" a channel
  for (const list of lists) {
    try {
      if (KEY) {
        const j = JSON.parse(await get(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=30&playlistId=${list}&key=${KEY}`, 1));
        const items = (j.items || []).map(it => ({id: it.contentDetails.videoId, pub: it.contentDetails.videoPublishedAt?.slice(0, 10)}));
        if (items.length) return items;
      } else {
        const items = await playlist(list, 30);
        if (items.length) return items;
      }
    } catch {}
  }
  if (KEY) throw new Error("no uploads list");
  return rss(channelId); // last resort
}

async function playlist(listId, take) {
  const html = await get("https://www.youtube.com/playlist?list=" + listId);
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error("no playlist data");
  // The playlist page already lists each video's title and length, so playlists skip the (rate-limited) watch pages
  const out = [], seen = new Set();
  JSON.stringify(JSON.parse(m[1]), (k, v) => {
    if (k === "lockupViewModel" && v.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && !seen.has(v.contentId)) {
      seen.add(v.contentId);
      const len = (JSON.stringify(v.contentImage || {}).match(/"text":"(\d+:\d{2}(?::\d{2})?)"/) || [])[1];
      out.push({id: v.contentId, title: v.metadata?.lockupMetadataViewModel?.title?.content,
        sec: len ? len.split(":").reduce((a, b) => a * 60 + +b, 0) : 0});
    }
    if (k === "playlistVideoRenderer" && v.videoId && !seen.has(v.videoId)) { seen.add(v.videoId); out.push({id: v.videoId, title: v.title?.runs?.[0]?.text, sec: +v.lengthSeconds || 0}); }
    return v;
  });
  return out.slice(0, take);
}

// Light check for playlist videos: oEmbed answers 200 only for public videos that allow embedding
async function detailsFromPlaylist(e) {
  const r = await fetch("https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=" + e.id, {headers: HEADERS});
  if (r.status === 429 || r.status >= 500) throw new Error("oEmbed " + r.status);
  const author = r.status === 200 ? (await r.json()).author_name : "";
  return {sec: e.sec, title: e.title || "", author, ok: r.status === 200 && e.sec > 0};
}

// -> {sec, title, ok} where ok means embeddable, not live/upcoming, family-safe
async function detailsFromPage(id) {
  const html = await get("https://www.youtube.com/watch?v=" + id);
  const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});(?:var |<\/script>)/s);
  if (!m) throw new Error("no player data for " + id);
  const p = JSON.parse(m[1]), v = p.videoDetails || {}, ps = p.playabilityStatus || {}; noteKids(KIDS, id, kidsByPage(p));
  const mf = (p.microformat || {}).playerMicroformatRenderer || {};
  return {sec: +v.lengthSeconds || 0, title: v.title || "", author: v.author || "", pub: mf.publishDate?.slice(0, 10),
    tags: (v.keywords || []).join(", "), desc: v.shortDescription || "",
    ok: ps.status === "OK" && ps.playableInEmbed === true && !v.isLiveContent && !v.isUpcoming && mf.isFamilySafe !== false};
}

// YouTube's region rules for a video: playable in India unless India is blocked, or left off a list of the only countries allowed
const inIndia = rr => !rr || (rr.allowed ? rr.allowed.includes("IN") : !(rr.blocked || []).includes("IN"));
async function detailsFromApi(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const url = "https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status,snippet&key=" + KEY + "&id=" + ids.slice(i, i + 50).join(",");
    for (const it of JSON.parse(await get(url)).items || []) { noteKids(KIDS, it.id, kidsByApi(it.status)); // an upcoming or live stream has no duration yet: it gets 0 s and is dropped
      const d = (it.contentDetails.duration || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || [];
      const sec = (+d[1] || 0) * 86400 + (+d[2] || 0) * 3600 + (+d[3] || 0) * 60 + (+d[4] || 0);
      out[it.id] = {sec, title: it.snippet.title, author: it.snippet.channelTitle, pub: it.snippet.publishedAt?.slice(0, 10),
        tags: (it.snippet.tags || []).join(", "), desc: it.snippet.description || "",
        ok: it.status.embeddable && it.status.privacyStatus === "public" && it.snippet.liveBroadcastContent === "none" && !it.contentDetails.contentRating?.ytRating
          && inIndia(it.contentDetails.regionRestriction)}; // a video YouTube won't show in India would only be refused
    }
  }
  return out;
}

// "Main title | #tags | Channel" -> "Main title". Sources: "strip" takes a leading credit off (a regex), "suffix" is added
// to every title (an album's bare track names: " (Interstellar) · Hans Zimmer")
function cleanTitle(t) {
  t = t.replace(/#\S+/g, "").replace(/[\[(](?:hindi|english|full video|official video|4k|hd)[\])]/gi, "").replace(/\s+/g, " ").replace(/(\s*[|｜]\s*)+$/, "").trim();
  // "Coke Studio | Season 14 | Pasoori | Ali Sethi x Shae Gill" → "Pasoori · Ali Sethi x Shae Gill": the show's name isn't the title
  const segs = t.split(/\s*[|｜]\s*/).filter(Boolean), song = segs.filter(x => !/^(coke studio\b.*|season \d+)$/i.test(x));
  const first = t.split(/\s[|｜]\s/)[0].trim();
  // "Highlights | West Indies v Pakistan | 2nd T20" → all of it: a first part that only says what kind of video it is names no match
  if (segs.length > 1 && /^((full |extended |match )*highlights|day \d+( highlights)?|(match|game) \d+( highlights)?|\d+(st|nd|rd|th) (test|odi|t20i?)( highlights)?)$/i.test(first)) return short(segs.join(" · "));
  // "Inception Official Soundtrack | Half Remembered Dream - Hans Zimmer | WaterTower" → "Half Remembered Dream (Inception) · Hans Zimmer"
  const ost = segs.length >= 2 && segs[0].match(/^(.+?)\s+(?:official\s+)?soundtrack$/i), piece = ost && segs[1].match(/^(.+?)\s+[-–]\s+([^-–]+)$/);
  if (piece) return `${piece[1]} (${ost[1]}) · ${piece[2]}`.slice(0, 90);
  if (song.length && segs.some(x => /^coke studio/i.test(x)) && song.length < segs.length) t = song.slice(0, 2).join(" · ");
  else if (first.length >= 8) t = first;
  return short(t);
}
const short = t => t.length > 90 ? t.slice(0, 87).trimEnd() + "…" : t;
// The title shown, for a source with a filter: when the shortened one no longer says what the filter asks for ("Australia v New
// Zealand 2026-27 | First Test | Day Four Highlights" → "Australia v New Zealand 2026-27"), its next parts are kept until it does
function titleFor(f, full, match) {
  const t = f.strip ? full.replace(new RegExp(f.strip, "i"), "") : full, c = cleanTitle(t);
  if (!match || match.test(c)) return c;
  const segs = t.replace(/#\S+/g, "").replace(/\s+/g, " ").split(/\s*[|｜]\s*/).map(x => x.trim()).filter(Boolean);
  const upTo = k => segs.slice(0, k).join(" · "), MORE = /^(day|match|game|round|only|first|second|third|fourth|fifth|final|semi|\d+(st|nd|rd|th))\b|highlights/i;
  for (let k = 2; k <= segs.length && upTo(k).length <= 90; k++) if (match.test(upTo(k))) {
    while (k < segs.length && MORE.test(segs[k]) && upTo(k + 1).length <= 90) k++; // and the day or the match's number, so two days of a Test are told apart
    return upTo(k);
  }
  return c;
}
// A source's filter, as a short mark. A video let in by its full title carries it (ok, kept in scripts/feeds-state.json), so the
// final check below doesn't turn it away for what its shortened title no longer says: that lost Cricket more than half its
// matches, the Australia v New Zealand Test among them (found 13 Dec 2026, when Big Bash didn't show). A changed filter has another
// mark, and asks again
const ruleOf = f => { let h = 5381; for (const c of (f.match || "") + "\n" + (f.skip || "")) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36) };

// Which source each video came from ("<id>|<cat>": source key) lives here, not in js/feeds.js: only this script needs
// it, and leaving it out of the site's file saves every viewer ~600 KB of script to parse
const STATE = new URL("scripts/feeds-state.json", ROOT);
async function previous() {
  try {
    const src = await readFile(OUT, "utf8");
    const from = await readFile(STATE, "utf8").then(JSON.parse).catch(() => ({}));
    return JSON.parse(src.slice(src.indexOf("["), src.lastIndexOf("]") + 1)).map(v => {
      if (v.feed) return v;
      const [feed, ok] = (from[v.id + "|" + v.cat] || "").split("\t"); // the source, and the filter's mark when its short title alone wouldn't pass
      return {...v, feed: feed || undefined, ...(ok && {ok})};
    });
  } catch { return []; }
}

// Sadabahar's era rule (scripts/era-check.mjs): songs read tonight were checked as they came in (eraChecked); the kept ones are checked
// again against their stored description (desc/<id>.json, scripts/fetch-descriptions.mjs), so a rule made stricter applies to them too
const eraChecked = new Set(), eraOut = [];
const storedDesc = id => { try { return JSON.parse(readFileSync(new URL(`desc/${id}.json`, ROOT), "utf8")).d || ""; } catch { return ""; } };
const eraFails = v => ERA_CATS.has(v.cat) && !eraChecked.has(v.id) && !!eraWhy(v.t, storedDesc(v.id), v.id);
// 90s, 2000s and 2010s Hits: every song to its own decade (scripts/decades.mjs). heard: what YouTube says of those read tonight
const heard = new Map();
const sinceDays = n => new Date(Date.now() + 5.5 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
const keyOf = f => (f.id || f.playlist || "videos:" + f.src) + "|" + f.cat + (f.tag ? "|" + f.tag : "") + (f.match ? "|m" : ""); // a filtered source is distinct from the same channel unfiltered // one source can feed several categories (Star Sports: cricket, football, khel)
async function fetchFeed(f, old) {
  try {
    const entries = f.videos ? Array.isArray(f.videos) ? f.videos.map(id => ({id})) : Object.entries(f.videos).map(([id, say]) => ({id, say})) : f.playlist ? await playlist(f.playlist, f.take ?? 50) : await uploads(f.id, f.list === "popular");
    const match = f.match && new RegExp(f.match, "i"), skip = f.skip && new RegExp(f.skip, "i");
    const info = KEY ? await detailsFromApi(entries.map(e => e.id)) : {};
    if (!KEY && !f.videos) { // the uploads page and playlists have no dates; the RSS feed has them for the latest 15 (Newsroom keeps only
      // the last two days, so its videos need dates even when this runs without the API, as on a computer)
      const pubs = new Map((await rss(f.id, f.playlist).catch(() => [])).map(x => [x.id, x.pub]));
      for (const e of entries) e.pub ||= pubs.get(e.id);
    }
    const items = []; let unread = 0;
    for (const e of entries) {
      const d = KEY ? info[e.id] : await (e.title && e.sec ? detailsFromPlaylist(e) : detailsFromPage(e.id)).catch(() => (unread++, null)); // listed with title + length: no watch page needed
      if (!KEY) await sleep(300);
      if (!d || !d.ok || BLOCKED.has((d.author || "").toLowerCase())) continue;
      if (NO_SOUTH.has(f.cat) && !f.route && (SOUTH_TITLE.test(d.title) || SOUTH_AUTHOR.test(d.author || ""))) continue; // a routed source sorts its South songs later
      if (NO_BHOJPURI.has(f.cat) && BHOJPURI.test(d.title + " " + (d.author || ""))) continue;
      if (STRICT_BHOJPURI.has(f.cat)) { // the tags and description: from the API or the watch page, else read now
        const more = d.tags === undefined ? await detailsFromPage(e.id).catch(() => null) : d;
        if (BIHAR_FOLK.test(d.title) || more && (BHOJPURI.test(more.tags + " " + more.desc) || BIHAR_FOLK.test(more.tags))) continue;
      }
      if (f.authors && !f.authors.includes(d.author)) continue; // fan playlists: only official uploaders
      if (ERA_CATS.has(f.cat)) { // Sadabahar: only a song whose title and description show it is from the 60s to the 80s (scripts/era-check.mjs)
        const more = d.desc === undefined ? await detailsFromPage(e.id).catch(() => null) : d;
        const why = eraWhy(d.title, more ? more.desc || "" : "", e.id); if (why) { eraOut.push(`${e.id} ${d.title.slice(0, 50)}: ${why}`); continue; }
        eraChecked.add(e.id);
      }
      if (DECADE_CATS.has(f.cat)) { // its full title, description and uploader, for its decade (scripts/decades.mjs)
        const more = d.desc === undefined && !isListed(e.id) ? await detailsFromPage(e.id).catch(() => null) : d;
        heard.set(e.id, {title: d.title, desc: more?.desc || "", author: d.author || more?.author || ""});
      }
      const min = Math.ceil(d.sec / 60);
      if (min <= 3 && await isReel(e.id)) continue;
      if (min < (f.minMin ?? 3) || min > maxOf(f)) continue; // drops Shorts and very long uploads
      if ((match && !match.test(d.title)) || (skip && skip.test(d.title))) continue;
      if (f.maxDays && !((e.pub || d.pub || "") >= sinceDays(f.maxDays))) continue;
      // f.tagAudio: an audio-only upload ("Audio Jukebox", "(Audio)" in its full title, which the cleaned one may drop) is
      // tagged audio, for a channel to prefer (90s Hits, by request)
      const tag = f.tag || (f.tagAudio && /\baudio\b/i.test(d.title) ? "audio" : "");
      items.push({id: e.id, t: e.say ? e.say : f.retitle ? `${f.retitle} · ${items.length + 1}` : titleFor(f, d.title, match) + (f.suffix || ""), cat: f.cat, lang: f.lang, ...(tag && {tag}), min, src: f.src, pub: e.pub || d.pub, feed: keyOf(f), ok: ruleOf(f)});
    }
    // Rate-limited (HTTP 429): half or more unread means this run tells us little, so keep last run's list.
    // A few unread: keep their previous entries rather than silently dropping them.
    if (entries.length && unread * 2 >= entries.length) throw new Error(`YouTube blocked ${unread} of ${entries.length} video pages`);
    if (unread) items.push(...old.filter(v => v.feed === keyOf(f) && !items.some(x => x.id === v.id)));
    console.log(`${String(items.length).padStart(2)} / ${entries.length}  ${f.src}${unread ? ` (${unread} blocked, kept earlier)` : ""}`);
    return items;
  } catch (err) {
    const kept = old.filter(v => v.feed === keyOf(f));
    console.log(`FAILED ${f.src} (${err.message}); kept ${kept.length} from last run`);
    return kept;
  }
}

// Sources with "route" (YouTube's India chart): each song is sorted once by scripts/home.mjs and remembered in
// scripts/homes.json ("desi", "desi cover" for a song Desi Pop plays as audio only, "desi hr" for one in a regional language
// other than Hindi, Punjabi or Urdu, which a route's "regional" decides, "desi bhakti" for a devotional one, which its
// "devotional" decides, "south te", "foreign"). HOME_RULES goes up
// whenever home.mjs changes, so every song is sorted again.
const HOMES = new URL("scripts/homes.json", ROOT), HOME_RULES = 6;
const homes = await readFile(HOMES, "utf8").then(JSON.parse).catch(() => ({}));
if (homes.rules !== HOME_RULES) Object.assign(homes, {rules: HOME_RULES, videos: {}});
// What sorting needs. The watch page has it all, with the language YouTube hears (its auto-captions); the API stands in
// when the page can't be read
async function songInfo(id) {
  try {
    const m = (await get("https://www.youtube.com/watch?v=" + id, 2)).match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});(?:var |<\/script>)/s);
    const p = m && JSON.parse(m[1]), v = p?.videoDetails;
    if (v?.videoId) return {title: v.title || "", author: v.author || "", ch: v.channelId, kw: v.keywords || [], desc: v.shortDescription || "",
      lang: (p.captions?.playerCaptionsTracklistRenderer?.captionTracks || []).find(t => t.kind === "asr")?.languageCode || ""};
  } catch {}
  if (!KEY) return null;
  const s = JSON.parse(await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${KEY}`)).items?.[0]?.snippet;
  return s ? {title: s.title, author: s.channelTitle, ch: s.channelId, kw: s.tags || [], desc: s.description || "", lang: s.defaultAudioLanguage || ""} : null;
}
const countries = new Map(); // uploader -> the country its channel names ("" for none), asked once a run
function countryOf(ch) {
  if (!countries.has(ch)) countries.set(ch, (async () => KEY
    ? JSON.parse(await get(`https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${ch}&key=${KEY}`)).items?.[0]?.snippet?.country || ""
    : ((await get("https://www.youtube.com/channel/" + ch + "/about")).match(/"country":\{?"?(?:simpleText":")?([^",}]+)/) || [])[1] || "")()
    .catch(() => null)); // not known this time: the song is sorted next run
  return countries.get(ch);
}
const sorting = new Map();
function homeFor(id) {
  if (homes.videos[id]) return homes.videos[id];
  if (!sorting.has(id)) sorting.set(id, (async () => {
    const d = await songInfo(id).catch(() => null); if (!d) return null;
    const country = d.ch ? await countryOf(d.ch) : ""; if (country === null) return null;
    if (!KEY) await sleep(300);
    const home = homeOf({...d, country}), lang = home === "desi" ? desiLangOf(d) : "";
    return (homes.videos[id] = home + (lang ? " " + lang : "") + (home === "desi" && devotionalOf(d) ? " bhakti" : "") + (home === "desi" && coverOf(d) ? " cover" : ""));
  })());
  return sorting.get(id);
}
// A routed source's songs, fresh and kept alike, each to its home; if most can't be sorted (YouTube blocking), last run's list
async function routeAll(items, f, kept) {
  const found = [];
  for (const v of items) found.push(await homeFor(v.id)); // one at a time: a new song reads its watch page
  const unsorted = found.filter(h => !h).length;
  if (unsorted * 2 > items.length && kept.length) { console.log(`  could not sort ${unsorted} of ${items.length} from ${f.src}; kept last run's`); return kept }
  return items.flatMap((v, i) => {
    if (!found[i]) return [];
    if (found[i].startsWith("desi") && f.route.desi === null) return []; // a source that takes no desi song (Global Hits)
    const [home, ...more] = found[i].split(" "), cover = more.includes("cover"), devotional = more.includes("bhakti"), sub = more.find(m => m !== "cover" && m !== "bhakti"); // sub: a South language, or a desi song's regional one
    // a devotional desi song goes where the route's "devotional" says (Bhakti), unless it is in a regional language: then it is
    // left out (Bhakti keeps to Hindi); a regional song the route doesn't mention stays
    const key = home !== "desi" ? home : devotional && f.route.devotional ? (sub ? "out" : "devotional") : sub ? "regional" : "desi";
    const to = key === "desi" ? undefined : key === "out" ? null : f.route[key];
    if (to === null || home === "desi" && sub && (f.noLangs || []).includes(sub)) return []; // left out
    const {tag: _, cover: __, ...song} = v, tag = to ? to.tag : f.tag;
    return [{...song, cat: to?.cat || f.cat, lang: !to ? f.lang : sub && sub !== "multi" ? sub : to.lang || f.lang, ...(tag && {tag}), ...(cover && {cover: 1})}];
  });
}

// Festival songs are refreshed only in the 30 days before a festival (and during it); otherwise last run's are kept
const festSrc = await readFile(new URL("js/festivals.js", ROOT), "utf8");
const FESTIVALS = JSON.parse(festSrc.slice(festSrc.indexOf("["), festSrc.lastIndexOf("]") + 1));
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), DAY = 86400e3;
const inSeason = cat => FESTIVALS.some(x => x.cat === cat && today <= x.to && Date.parse(x.from) - Date.parse(today) <= 30 * DAY);

// A few sources at a time keeps it quick without hammering YouTube
const ONLY = process.argv[2]?.split(",");
const old = await previous(), results = new Array(feeds.length);
let next = 0;
// FEEDS_PARALLEL: how many sources at a time (6); 1 spares YouTube when a run without an API key sorts many new songs
await Promise.all(Array.from({length: +process.env.FEEDS_PARALLEL || 6}, async () => {
  while (next < feeds.length) {
    const i = next++, f = feeds[i];
    const kept = old.filter(v => v.feed === keyOf(f));
    const skipNow = (ONLY && !ONLY.includes(f.cat) && !ONLY.includes(f.src)) || (f.cat.startsWith("fest-") && !inSeason(f.cat) && kept.length);
    results[i] = skipNow ? kept : await fetchFeed(f, old);
    if (!skipNow && f.keepDays) { // e.g. trailers: keep earlier finds for a while so the channel builds up
      const since = new Date(Date.now() - f.keepDays * DAY).toISOString().slice(0, 10);
      const m = f.match && new RegExp(f.match, "i"), k = f.skip && new RegExp(f.skip, "i"); // earlier finds still have to pass today's filters
      results[i].push(...kept.filter(v => (v.pub || "") >= since && !results[i].some(x => x.id === v.id) && (v.ok === ruleOf(f) || (!m || m.test(v.t)) && !(k && k.test(v.t)))));
    }
    if (!skipNow && f.route) results[i] = await routeAll(results[i], f, kept);
  }
}));
// Final check: every video, however it got here (fresh, kept from a blocked run, kept for keepDays), passes its source's current filters
const bySource = new Map(feeds.map(f => [keyOf(f), f]));
// Videos viewers' browsers were refused by YouTube (removed, embedding turned off, not allowed): js/app.js reports each
// as a "refused-<id>" event to GoatCounter. Reported twice or more in the last week, a video is left out for everyone for
// 30 days (scripts/refused.json), then tried again. js/feeds.js carries the list (REFUSED), so the hand-picked songs in
// js/catalog.js are left out too. Needs GOATCOUNTER_CODE and GOATCOUNTER_TOKEN (as scripts/traffic-watch.mjs).
const REFUSED_FILE = new URL("scripts/refused.json", ROOT), REFUSED_DAYS = 30, refusedToday = new Date().toISOString().slice(0, 10);
const refused = await readFile(REFUSED_FILE, "utf8").then(JSON.parse).catch(() => ({}));
if (process.env.GOATCOUNTER_CODE && process.env.GOATCOUNTER_TOKEN) {
  try {
    const hour = t => new Date(t).toISOString().slice(0, 13) + ":00:00Z", now = Date.now();
    const r = await fetch(`https://${process.env.GOATCOUNTER_CODE}.goatcounter.com/api/v0/stats/hits?limit=200&filter=refused-&start=${hour(now - 7 * 864e5)}&end=${hour(now)}`,
      {headers: {Authorization: "Bearer " + process.env.GOATCOUNTER_TOKEN, "Content-Type": "application/json"}});
    if (!r.ok) throw new Error("HTTP " + r.status);
    let n = 0;
    for (const h of (await r.json()).hits || []) { const m = String(h.path || "").match(/refused-([A-Za-z0-9_-]{11})$/); if (m && (h.count || 0) >= 2) { refused[m[1]] = refusedToday; n++ } }
    console.log(`refusal reports: ${n} video(s) refused twice or more in the last week`);
  } catch (e) { console.log("refusal reports not read: " + e.message) }
}
for (const [id, d] of Object.entries(refused)) if ((Date.parse(refusedToday) - Date.parse(d)) / 864e5 > REFUSED_DAYS) delete refused[id];
await writeFile(REFUSED_FILE, "{\n" + Object.keys(refused).sort().map(id => JSON.stringify(id) + ": " + JSON.stringify(refused[id])).join(",\n") + "\n}\n");
const BLOCKED_IDS = new Set([...blockVideos, ...Object.keys(refused)]);
const fitsShort = (f, v) => (!f.match || new RegExp(f.match, "i").test(v.t)) && !(f.skip && new RegExp(f.skip, "i").test(v.t)); // by the title as shown
const passes = v => { if (BLOCKED_IDS.has(v.id) || eraFails(v) || (NO_MUSLIM_DEVOTIONAL.has(v.cat) && MUSLIM_DEVOTIONAL.test(v.t)) || (NO_SOUTH.has(v.cat) && SOUTH_TITLE.test(v.t)) || (NO_BHOJPURI.has(v.cat) && BHOJPURI.test(v.t)) || (STRICT_BHOJPURI.has(v.cat) && BIHAR_FOLK.test(v.t))) return false;
  if (v.cat !== "trailers" && /\b(official )?(trailer|teaser)\b/i.test(v.t)) return false; // trailers play only on Trailers
  const f = bySource.get(v.feed); if (!f) return true;
  if (v.min < (f.minMin ?? 3) || v.min > maxOf(f)) return false; // kept videos meet today's length rules too
  return (v.ok === ruleOf(f) || fitsShort(f, v)) && !(NO_SOUTH.has(v.cat) && SOUTH_TITLE.test(v.t)) && !(NO_BHOJPURI.has(v.cat) && BHOJPURI.test(v.t))
    && !(f.maxDays && !((v.pub || "") >= sinceDays(f.maxDays))); };
// Movie channels: the same film from two studios (e.g. HD and 4K uploads) plays once; the earlier source wins
const filmKey = v => v.t.toLowerCase().replace(/\(.*?\)|\[.*?\]|\{.*?\}/g, "").split(/full|hindi|movie|film|\||-|4k|hd|comedy|action|horror|drama|romantic|thriller|superhit|blockbuster/)[0].replace(/[^a-z0-9]/g, "");
// A song routed onto another channel comes last, so that channel's own copy (with its creator and tag) is the one kept
const routed = v => { const f = bySource.get(v.feed); return !!f?.route && v.cat !== f.cat };
const decades = sortDecades(results.flat(), v => heard.get(v.id) || null, bySource); // every song to its own decade's channel
const flat = decades.items, ordered = [...flat.filter(v => !routed(v)), ...flat.filter(routed)];
// Three or more videos of a category with the same title (a daily bulletin) are told apart by their date, added once: a
// video kept from an earlier run comes with the date that run gave it, so every date is taken off first (it was added
// again on each run before, piling up "· 20 Nov 2026 · 20 Nov 2026 · ...")
const DATED = /( · \d{1,2} [A-Z][a-z]{2} \d{4})+$/;
for (const v of ordered) v.t = v.t.replace(DATED, "");
const sameTitle = {}; for (const v of ordered) { const k = v.cat + "|" + v.t.toLowerCase(); sameTitle[k] = (sameTitle[k] || 0) + 1 }
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
for (const v of ordered) if (sameTitle[v.cat + "|" + v.t.toLowerCase()] >= 3 && v.pub) v.t += ` · ${+v.pub.slice(8, 10)} ${MONTHS[+v.pub.slice(5, 7) - 1]} ${v.pub.slice(0, 4)}`;
const seen = new Set(), items = ordered.filter(passes).filter(v => {
  const k = ["premium", "retro", "masters"].includes(v.cat) && filmKey(v).length > 3 ? "film:" + v.cat + filmKey(v) : v.id + v.cat; // a song may be on two channels
  return !seen.has(k) && seen.add(k);
})
  .map(v => ({...v, t: roman(v.t).replace(/[<>]/g, "").trim()})) // titles in Latin script only, never markup
  .filter(v => v.t); // a title with nothing left in Latin script would show blank

// A covered song's audio-only track, on each of its entries: a (its ID) and am (its length in minutes), from
// scripts/audio.json, which scripts/find-audio.mjs keeps (it runs next, and adds the tracks of newly covered songs)
const tracks = await readFile(new URL("scripts/audio.json", ROOT), "utf8").then(JSON.parse).catch(() => ({}));
// and an (1) on a song looked up with none, which a channel that plays only audio uploads leaves out (Vibe)
const withTrack = v => { const t = tracks[v.id]; return t?.a ? {...v, a: t.a, am: Math.ceil(t.sec / 60)} : t && (t.none || t.no) ? {...v, an: 1} : v };
// Grouped by category (each where it first appears, in its own order): the page fetches js/feeds.js a category at a time
// (js/c/, from scripts/build-pages.mjs) and puts the categories back together in this order (js/data.js), so the catalogue it
// builds, and with it every channel's day, is the one built from this file
const catAt = new Map(); for (const v of items) if (!catAt.has(v.cat)) catAt.set(v.cat, catAt.size);
const grouped = items.map((v, i) => [v, i]).sort((x, y) => catAt.get(x[0].cat) - catAt.get(y[0].cat) || x[1] - y[1]).map(x => x[0]);
const body = "/* Generated by scripts/fetch-feeds.mjs from scripts/feeds.json. Do not edit by hand. */\n"
  + "const FEED = [\n" + grouped.map(({feed, ok: _ok, a: _a, am: _am, an: _an, k: _k, ...v}) => JSON.stringify(markKids(KIDS, withTrack(v)))).join(",\n") + "\n];\n"
  // a hand-picked js/catalog.js entry stands in for the feed's copy in its own category only (Select shares songs with Drive)
  + "(have => CATALOG.push(...FEED.filter(f => !have.has(f.id + \"|\" + f.cat))))(new Set(CATALOG.map(c => c.id + \"|\" + c.cat)));\n"
  // videos viewers were refused (scripts/refused.json): never scheduled (the page has them from js/feedmap.js, which
  // scripts/build-pages.mjs copies them into); a string, as this script reads FEED from the first "[" to the last "]"
  + "const REFUSED = " + JSON.stringify(Object.keys(refused).sort().join(" ")) + ";\n";
await writeFile(OUT, body); writeKids(KIDS);
await writeFile(REELS_FILE, JSON.stringify(reelSeen) + "\n");
await writeFile(STATE, "{\n" + items.map(v => { const f = bySource.get(v.feed); return JSON.stringify(v.id + "|" + v.cat) + ": " + JSON.stringify(v.feed && v.ok && f && v.ok === ruleOf(f) && !fitsShort(f, v) ? v.feed + "\t" + v.ok : v.feed) }).join(",\n") + "\n}\n");
const onRouted = new Set(ordered.filter(v => bySource.get(v.feed)?.route).map(v => v.id)); // songs off every routed list are forgotten
await writeFile(HOMES, `{"rules": ${HOME_RULES}, "videos": {\n` + Object.keys(homes.videos).filter(id => onRouted.has(id)).sort()
  .map(id => JSON.stringify(id) + ": " + JSON.stringify(homes.videos[id])).join(",\n") + "\n}}\n");
if (eraOut.length) console.log(`Sadabahar's era rule turned away ${eraOut.length}:\n  ` + eraOut.join("\n  "));
if (decades.log.length) console.log(`Sorted by decade, ${decades.log.length} songs moved or left out:\n  ` + decades.log.join("\n  "));
console.log(`${items.length} videos written to js/feeds.js`);
