// Sadabahar is "evergreen hits of the 60s, 70s & 80s" (category geet), and on 18 Dec 2026 it played King's "High Hukku": Tips had
// put it, and songs from Crew (2024), in its own "80s hits" playlists. "This should never happen" (by request, 19 Dec 2026). So a
// playlist's name is not taken on trust: a song plays on Sadabahar only if its title and YouTube description show it belongs there:
//   - no sign of a new release: an @handle or "ft." in the title, a remix, reprise, mashup, lo-fi, cover or unplugged version, or
//     a singer or composer of the 1990s onwards in its credits (those who had begun in the 1980s, Anu Malik say, are let by when the
//     details name a film of the time, "Karamdaata (1986)", and no later year);
//   - and proof of its time: a year from 1945 to 1989 (the label's © and ℗ lines aside, which give the upload's year), or else
//     the era's singers, composers or stars with no year from 1990 on (a 1990s song by an older singer stays out: 90s Hits has it).
// A song on the checked list (scripts/song-years.json: its film's year, found by hand) goes by that year alone: Qayamat Se Qayamat Tak's
// songs are Udit Narayan's, and from 1988.
// scripts/fetch-feeds.mjs applies it to every geet song, new and kept, and scripts/check.mjs warns if one ever slips in.
import {readFileSync} from "node:fs";
const LISTED = JSON.parse(readFileSync(new URL("song-years.json", import.meta.url), "utf8")).videos;
export const ERA_CATS = new Set(["geet"]);
const NEW_TITLE = /@\w|\bft\.|\bfeat\b|\bremix|\brecreat|\breprise|\bmash-?up|\blo-?fi\b|\bcover\b|\bunplugged|\breloaded\b|\b2\.0\b|\bnew version/i;
const MODERN = /\b(king|badshah|honey singh|yo yo|neha kakkar|tony kakkar|jubin|arijit|guru randhawa|asees kaur|b praak|darshan raval|dhvani|sachet|parampara|tanishk|payal dev|armaan malik|nikhita|shweta sharda|diljit|ap dhillon|karan aujla|vishal mishra|stebin|mika singh|raftaar|divine|emiway|mohit chauhan|atif aslam|sonu nigam|shaan|sunidhi|shreya ghoshal|neeti mohan|jonita|meet bros|amaal mallik|vishal[- ]shekhar|pritam|amit trivedi|himesh|jatin[- ]lalit|sajid[- ]wajid|a\.? ?r\.? rahman)\b/i;
const FROM_80S = /\b(anu malik|nadeem|kumar sanu|udit narayan|abhijeet)\b/i, OLD_FILM = /\((19[4-8]\d)\)/;
const OLD = /kishore|lata|rafi|mukesh|asha bho|manna dey|hemant kumar|talat|geeta dutt|suman kalyanpur|r\.? ?d\.? ?burman|s\.? ?d\.? ?burman|laxmikant|lakshmikant|kalyanji|shankar[- ]?jaikishan|madan mohan|o\.? ?p\.? ?nayyar|naushad|roshan|\bravi\b|bappi lahiri|usha mangeshkar|mahendra kapoor|shailendra singh|amit kumar|suresh wadkar|khayyam|chitragupta|salil chowdhury|usha khanna|jaidev|ramchandra|shamshad|mohammed aziz|shabbir kumar|yesudas|hemlata|vani jairam|bhupinder|jagjit|sudha malhotra|mubarak begum|raj kapoor|dev anand|dilip kumar|rajesh khanna|amitabh|dharmendra|jeetendra|shammi kapoor|manoj kumar|sunil dutt|shashi kapoor|rishi kapoor|vinod khanna|rajendra kumar|feroz khan|sanjeev kumar|guru dutt|biswajit|joy mukherjee|waheeda|nargis|madhubala|meena kumari|vyjayanthi|vyjantimala|mumtaz|sharmila|hema malini|rekha|zeenat|parveen babi|asha parekh|saira banu|nutan|mala sinha|sadhana|neetu singh|moushumi|jaya bha/i;
const yearsOf = s => (s.replace(/(℗|©|\(c\)|\(p\)|copyright)[^\n]{0,60}/gi, "").match(/\b(19[4-9]\d|20[0-3]\d)\b/g) || []).map(Number);
// -> "" if it belongs on Sadabahar, else why not
export function eraWhy(title = "", desc = "", id = "") {
  const y0 = parseInt(LISTED[id]); if (y0 >= 1900) return y0 >= 1945 && y0 <= 1989 ? "" : "from " + LISTED[id];
  const credits = (desc.match(/(?:singers?|vocals?|music|composers?|lyrics|lyricist|artists?|starring|cast|featuring)\s*[:\-–][^\n]{0,100}/gi) || []).join(" ");
  if (NEW_TITLE.test(title)) return "a new release (title: " + title.match(NEW_TITLE)[0] + ")";
  const m = (title + " " + credits).match(MODERN); if (m) return "a singer or composer of the 1990s on (" + m[0] + ")";
  const ys = yearsOf(title + "\n" + desc), early = ys.some(y => y >= 1945 && y <= 1989), late = ys.filter(y => y >= 1990);
  const n = (title + " " + credits).match(FROM_80S); if (n && !(OLD_FILM.test(title + " " + desc) && !late.length)) return "a singer or composer of the 1990s on (" + n[0] + ")";
  if (early) return "";
  if (OLD.test(title + " " + desc) && !late.length) return "";
  return late.length ? "from " + Math.min(...late) : "nothing shows it is from the 60s, 70s or 80s";
}
