// 90s Hits, 2000s Hits and 2010s Hits each play their own decade (by request, 19 Dec 2026: "2010 hits have lots of songs from 2000s,
// segregate them properly"). Their playlists are not sorted that way: one of 2010s Hits' is "Bollywood nostalgia 2007-2016", a fan's
// "2010-2015" had songs of 2004, and Tips' "90s" jukeboxes have songs of 2002 and 2013 in them. So every song goes by its own year:
//   - the checked list, scripts/song-years.json: "videos" has the year and film of each song ("2009 New York"), or why it plays on none
//     of the three ("out: a fan's upload"); "tracks" has songs by name, to judge new jukeboxes and uploads by;
//   - a song not on the list: the year its title or description gives its film, "(2014)", or the year in its source's name
//     (scripts/feeds.json: "year", a label's own "Best of 2016"); never the "Released on" or ℗ year, which is the upload's (a song of
//     2001 says 2020);
//   - a jukebox plays on 90s Hits only if its track list has no song of another decade, and most of them are known 90s songs.
// A song goes to its own decade's channel whichever source it came from. One whose year nothing shows is left out of 2000s and 2010s
// Hits (fans' playlists), and stays on 90s Hits (the labels' own 90s lists) unless a singer of today is in its credits.
// scripts/fetch-feeds.mjs applies it to every song, new and kept; scripts/check.mjs warns if one is ever on the wrong channel.
import {readFileSync} from "node:fs";
export const DECADE_CATS = new Set(["hits90", "hits2000", "hits2010"]);
const NAME = {hits90: "Bollywood 90s hits", hits2000: "Bollywood 2000s hits", hits2010: "Bollywood 2010s hits"}; // the source shown for a song that moved
const {videos, tracks} = JSON.parse(readFileSync(new URL("song-years.json", import.meta.url), "utf8"));
export const isListed = id => !!videos[id];
export const catOfYear = y => y >= 1990 && y <= 1999 ? "hits90" : y >= 2000 && y <= 2009 ? "hits2000" : y >= 2010 && y <= 2019 ? "hits2010" : "";
// A song's name as a key: spelled many ways ("Aankhon Mein Base Ho Tum", "Ankhon Me Base Ho"), so vowels are evened out and only the start counts
const plain = s => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()
  .replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1/g, "$1").replace(/ /g, "");
const nameOf = s => s.replace(/^\s*a\.? ?r\.? ?rahman\s*[-–:]\s*/i, "").replace(/\b(full|video|song|official|lyrical|hd|4k|8k|audio|title|track|female|male|duet|sad|version|part\s*-?\s*i+)\b/gi, " ");
export const songKey = s => plain(nameOf((s.split(/\s[-–|·]\s|[|·:([]/).find(x => plain(nameOf(x)).length > 3) || s))).slice(0, 13);
const OTHER = Object.entries(tracks.other).map(([name, y]) => [songKey(name), y]), NINETIES = new Set(tracks.nineties.map(songKey));
// a song of another decade by its name: the whole name for a short one ("Hai Dil"), else how it starts
const otherYear = name => { const k = songKey(name), m = OTHER.find(([o]) => k === o || o.length >= 8 && k.startsWith(o)); return m && !NINETIES.has(k) ? m[1] : 0; };
// "05:08 Ghoonghat Ki Aad Se", "00:00:05 - Daddy Se Puchh Lena - Guddu" -> the names
const tracksIn = desc => desc.split("\n").filter(l => /\d{1,2}:\d{2}/.test(l)).map(l => l.replace(/https?:\S+/g, "").replace(/\(?\d{1,2}(:\d{2}){1,3}\)?/g, "").replace(/^[\s\-–|.]+|[\s\-–|.]+$/g, "")).filter(l => l && l.length <= 80);
const TODAY = /\b(atif aslam|arijit|jubin|neha kakkar|badshah|honey singh|darshan raval|armaan malik|vishal mishra|tanishk|sachin[- ]jigar|amaal mallik|mithoon|mohit chauhan|ankit tiwari|b praak|guru randhawa|dhvani|asees|stebin|sachet|parampara|payal dev)\b/i;
const OFFICIAL = /( - topic|vevo)$|^(t-series|yrf|sony ?music|tips|zee music|shemaroo|saregama|eros now|ultra|venus|goldmines|rajshri|dharma|ishtar|bollywood classics|90's gaane|pop chartbusters|universal music|red chillies|excel movies|times music|speed records|pnc media|vishesh films|shibani kashyap)/i;
function yearIn(title, desc) { // the year its film came out, when the title or description says so
  const text = (title + "\n" + desc).split("\n").filter(l => !/released on|℗|©|copyright/i.test(l)).join("\n"), ys = [];
  for (const m of text.matchAll(/\((19[5-9]\d|20[0-2]\d)\)/g)) ys.push(+m[1]);
  for (const m of text.matchAll(/\b(19[5-9]\d|20[0-2]\d)\s+(?:(?:hindi|bollywood|superhit|blockbuster|romantic)\s+){0,2}(?:movie|film)\b/gi)) ys.push(+m[1]);
  for (const m of text.matchAll(/\breleased (?:in|on)\s+(?:\d{1,2}\s+)?(?:[a-z]+\s+)?(19[5-9]\d|20[0-2]\d)\b/gi)) ys.push(+m[1]);
  const at = new Set(ys.map(y => Math.floor(y / 10))); return at.size === 1 ? Math.min(...ys) : 0;
}
// Where a song plays: {cat, year, why}; cat "" is none of the three. v: {id, t, cat, min}; more: {title, desc, author} as YouTube has
// them, for a song not on the list yet; f: its source
export function decadeOf(v, more = {}, f = {}) {
  const listed = videos[v.id], title = more.title || v.t, desc = more.desc || "";
  if (listed) { if (/^out\b/.test(listed)) return {cat: "", why: listed}; const year = parseInt(listed); return year < 100 ? {cat: "hits90", year: 0} : {cat: catOfYear(year), year, why: "from " + listed}; }
  if (v.cat !== "hits90" && more.author && !OFFICIAL.test(more.author)) return {cat: "", why: "not an official upload (" + more.author + ")"};
  if (v.min >= 12) { // a jukebox
    const T = tracksIn(desc), other = T.filter(otherYear), known = T.filter(t => NINETIES.has(songKey(t)));
    if (v.cat !== "hits90") return {cat: "", why: "a jukebox"};
    return other.length ? {cat: "", why: `a jukebox with ${other.slice(0, 3).join(", ")}`} : T.length < 2 || known.length < T.length * .75 ? {cat: "", why: "a jukebox whose songs aren't all known to be from the 90s"} : {cat: "hits90", year: 0};
  }
  // by its name alone only on the labels' 90s lists: "Tere Liye" is also another film's
  const year = f.year || yearIn(title, desc) || (v.cat === "hits90" && otherYear(title)); if (year) return {cat: catOfYear(year), year, why: "from " + year};
  if (v.cat !== "hits90") return {cat: "", why: "nothing shows its year"};
  const m = (title + " " + desc.split("\n").filter(l => /singer|music|composer|vocal|sung/i.test(l)).join(" ")).match(TODAY);
  return m ? {cat: "", why: "a singer or composer of today (" + m[0] + ")"} : {cat: "hits90", year: 0};
}
// Each song to its own decade's channel. items: the feed's songs; more(v): what is known of a song read tonight, or null for a kept one,
// which is moved only by the checked list. A song that moves isn't added where its channel already has it under another upload
export function sortDecades(items, more, bySource) {
  const out = [], moved = [], own = new Set(), log = [];
  for (const v of items) { if (!DECADE_CATS.has(v.cat)) { out.push(v); continue; }
    const m = more(v), f = bySource.get(v.feed) || {}, home = f.cat && DECADE_CATS.has(f.cat) ? f.cat : v.cat, d = !m && !videos[v.id] ? {cat: v.cat, year: 0} : decadeOf({...v, cat: home}, m || {}, f);
    if (!d.cat) { log.push(`${v.id} ${v.t.slice(0, 44)}: ${d.why}`); continue; }
    if (d.cat === home) { out.push(v.cat === home ? v : {...v, cat: home, src: f.src}); if (d.year) own.add(d.cat + songKey(v.t) + d.year); }
    else moved.push([v, d]); }
  for (const [v, d] of moved) { const k = d.cat + songKey(v.t) + d.year; if (own.has(k)) { log.push(`${v.id} ${v.t.slice(0, 44)}: ${d.cat} has the song already`); continue; } own.add(k);
    const {tag: _, ...song} = v; out.push({...song, cat: d.cat, src: NAME[d.cat]}); log.push(`${v.id} ${v.t.slice(0, 44)}: ${d.why}, to ${d.cat}`); }
  return {items: out, log};
}
