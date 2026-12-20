/* ---------- Scheduler: deterministic per IST day, so every viewer sees the same thing ---------- */
const IST = 5.5*3600e3, MIN=60e3, HOUR=3600e3, DAY=86400e3;
const istDayStart = t => Math.floor((t+IST)/DAY)*DAY - IST;
// TV time: the device clock corrected by the server's (app.js sets clockSkew), so a set whose clock is minutes
// off still shows the same moment as everyone else
let clockSkew=0; const tvNow=()=>Date.now()+clockSkew;
const fmt = t => {const d=new Date(t+IST);return String(d.getUTCHours()).padStart(2,"0")+":"+String(d.getUTCMinutes()).padStart(2,"0")};
function seeded(str){let h=1779033703^str.length;for(let i=0;i<str.length;i++){h=Math.imul(h^str.charCodeAt(i),3432918353);h=h<<13|h>>>19}
  return ()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296}}
function shuffle(arr,rnd){const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

// Videos and streams that failed to play in this browser; schedules are rebuilt without them
const AI_RE=/\bai\b|a\.i\.|artificial intelligence|midjourney|deepfake/i; // "AI cover", "AI generated" etc. all contain the word AI; "suno" is Hindi for listen, so not matched
const BAD=new Set();
function markBad(id){BAD.add(id); cache.clear()}

// Built once, so a day's schedule scans only the videos a part can play (the full catalogue is ~13,000 videos):
// the catalogue by category, kept in catalogue order so every viewer's shuffle stays the same, and each pattern compiled once
let byCat=null; const RX=new Map();
const rx=s=>s&&(RX.get(s)||RX.set(s,new RegExp(s,"i")).get(s));
function inCats(cats){
  if(!byCat){byCat=new Map(); CATALOG.forEach((v,i)=>{if(!byCat.has(v.cat)) byCat.set(v.cat,[]); byCat.get(v.cat).push(i)})}
  const list=[...new Set([].concat(cats))], idx=list.flatMap(c=>byCat.get(c)||[]);
  if(list.length>1) idx.sort((a,b)=>a-b);
  return idx.map(i=>CATALOG[i]);
}
// The categories a channel's days are made from: its parts' (and their fallbacks'), a boosted song's (boost.cat), and the
// festivals'. The page loads the videos category by category (js/data.js), and a channel's day is worked out only once
// all of its categories are in (chReady), so every viewer's day is the same; the fallbacks below stay within these
// categories for the same reason. scripts/check.mjs proves it for every channel, today and the weeks ahead.
// Festivals: Vibe weighs every festival (festivalParts), so it takes them all. A festival part (Aangan's evening aarti)
// plays the festival on that day, and Bhakti's the one on or coming within two weeks: a page works out today and
// tomorrow, so those take only the festivals from yesterday to 16 days ahead (the set is worked out afresh each day).
const iso=t=>new Date(t+IST).toISOString().slice(0,10), FEST_LIST=()=>typeof FESTIVALS==="undefined"?[]:FESTIVALS;
// Its own categories, whatever the day: the fallbacks' pool (chPool), so a day comes out the same whenever it is worked out
function baseCats(ch){if(ch._base) return ch._base; const s=new Set(), add=x=>[].concat(x==null?[]:x).forEach(c=>typeof c==="string"&&s.add(c));
  if(ch.festival){FEST_LIST().forEach(f=>s.add(f.cat)); s.add("fest-newyear"); if(typeof ch.festival==="object") add(ch.festival.party)}
  for(const p of ch.parts||[]) for(const q of [p,p.weekend,p.otherDay]) if(q){add(q.cat); add(q.alt); if(q.boost) add(q.boost.cat); (q.mix||[]).forEach(m=>add(m.cat))}
  return ch._base=[...s]}
// and the festivals its days near t can play
function chCats(ch,t=tvNow()){const day=istDayStart(t); if(ch._cats&&ch._cats.day===day) return ch._cats.list;
  const s=new Set(baseCats(ch)), near=f=>f.to>=iso(day-DAY)&&f.from<=iso(day+16*DAY);
  for(const p of ch.parts||[]){if(p.festival) FEST_LIST().filter(near).forEach(f=>s.add(f.cat));
    if(p.festivalNext) FEST_LIST().filter(f=>near(f)&&BHAKTI_FEST.test(f.cat)).forEach(f=>s.add(f.cat))}
  ch._cats={day,list:[...s]}; return ch._cats.list}
const chReady=ch=>typeof OGTV_DATA==="undefined"||OGTV_DATA.ready(ch); // all its videos are here (in Node, always)
const chPool=ch=>ch?inCats(baseCats(ch)):CATALOG; // every video of the channel's own categories
// What a channel shows while its videos are on their way: never a programme it might not play
// Latest Mix (ch.menu) has no schedule: the viewer picks what plays (js/app.js). Asked what is on, it answers with a
// "menu" slot, an hour long, which plays nothing
const menuSlot=(ch,a,b=istHour(a)+HOUR)=>({start:a,end:b,menu:true,ch,part:{label:"Trending now",cat:"",from:0,to:24},v:{id:"",t:"Latest Mix: trending now",src:"",lang:"",cat:"",min:1}});
const pendingSlot=(ch,t)=>({start:Math.floor(t/MIN)*MIN,end:Math.floor(t/MIN)*MIN+MIN,pending:true,ch,part:{label:"Tuning in",cat:"",from:0,to:24},v:{id:"",t:"Tuning in…",src:"",lang:"",cat:"",min:1}});
function pick(part,ch){
  const exc=rx(part.langExcept); // named creators allowed whatever their language
  const exT=rx(part.exclude), exS=rx(part.excludeSrc); // part.exclude / excludeSrc: titles and sources never played, not even as a fallback (Vibe's devotional songs)
  // part.days: posted in the last so many days (Newsroom, Magadh Times), else the rest. Counted back from the end of the day
  // being worked out (part._day, from buildDay), so the day is the same whenever and wherever it is worked out, and nothing
  // in it is older than that at any hour of it
  const ref=part._day!=null?part._day+DAY:tvNow(), fresh=v=>!part.days||!!v.pub&&ref-Date.parse(v.pub)<=part.days*DAY;
  const ok=v=>!BAD.has(v.id)&&(!part.strictDays||fresh(v))&&(!part.lang||v.lang===part.lang||(exc&&exc.test(v.src)))&&(!exT||!exT.test(v.t))&&(!exS||!exS.test(v.src)); // part.lang: only that language, never a fallback to others
  // part.strictDays: only the last part.days days, ever -- no older video, not even to fill (Newsroom, by request)
  const inCat=inCats(part.cat); // cat may list several categories
  const re=rx(part.match); // part.match: title must match, e.g. snack recipes
  const srcRe=rx(part.src), skipRe=rx(part.srcSkip), srcOk=v=>(!srcRe||srcRe.test(v.src))&&(!skipRe||!skipRe.test(v.src)); // part.src / srcSkip: which creators
  let pool=inCat.filter(v=>ok(v)&&srcOk(v)&&(!part.tag||v.tag===part.tag)&&(!re||re.test(v.t))&&(!part.maxMin||v.min<=part.maxMin)&&fresh(v));
  if(!pool.length&&part.days) pool=inCat.filter(v=>ok(v)&&srcOk(v)&&(!part.tag||v.tag===part.tag)&&(!re||re.test(v.t))&&(!part.maxMin||v.min<=part.maxMin));
  if(!pool.length&&part.strict&&typeof part.alt==="string") pool=inCats(part.alt).filter(ok); // part.strict: the match is a must (Bhakti's festival bhajans) -- none left, its own category, never the unmatched rest
  if(!pool.length&&re&&part.tag) pool=inCat.filter(v=>ok(v)&&srcOk(v)&&v.tag===part.tag); // e.g. no India match this week: the rest of the latest
  if(!pool.length) pool=inCat.filter(v=>ok(v)&&srcOk(v));
  if(!pool.length) pool=inCat.filter(ok);
  if(!pool.length&&typeof part.alt==="string") pool=inCats(part.alt).filter(ok); // e.g. Kids falls back to science
  if(!pool.length&&part.tag) pool=inCat.filter(ok);
  if(part.tag&&pool.length&&pool.length<6&&typeof part.alt==="string") pool=pool.concat(inCats(part.alt).filter(v=>ok(v)&&!pool.includes(v))); // an artist set still filling up: never two songs on loop
  if(!pool.length) pool=chPool(ch).filter(ok); // never leave a channel empty (its own categories: see chCats)
  // strictDays and nothing from those days (tomorrow worked out before its news is in, or a fetch that failed): the newest
  // there is, its last so many days, never the archive
  if(!pool.length&&part.strictDays&&part.days){const own=chPool(ch).filter(v=>!BAD.has(v.id)&&v.pub).sort((a,b)=>b.pub.localeCompare(a.pub)), top=own.length?Date.parse(own[0].pub):0;
    pool=own.filter(v=>top-Date.parse(v.pub)<=part.days*DAY)}
  // part.preferMin: play only long mixes when there are enough of them (fewer video loads = fewer YouTube ads)
  if(part.preferMin){const long=pool.filter(v=>v.min>=part.preferMin); if(long.length>=6) pool=long}
  // Festivals and the music channels: AI-made videos get less airtime. About two in three sit out, chosen the
  // same way for every viewer, as long as the pool has plenty of other videos
  if(part._lessAI||[].concat(part.cat).some(c=>String(c).startsWith("fest-"))){const isAI=v=>AI_RE.test(v.t)&&seeded(v.id)()<0.67, rest=pool.filter(v=>!isAI(v)); if(rest.length>=10) pool=rest}
  return pool.length?pool:chPool(ch).length?chPool(ch):CATALOG;
}
// Covered songs (Desi Pop, by request): a song with revealing, item-song or sexual visuals, or marked 18+, never shows
// its picture. It is flagged by the nightly fetch (cover: 1, on any channel) or by the channel's own rule (ch.cover: titles
// or IDs). YouTube's rules don't allow hiding its player's picture, so such a song plays as its official audio-only track
// instead, which shows only the album's cover art (v.a and v.am: the track's ID and length, found by scripts/find-audio.mjs).
// A covered song with no track is left out until it has one.
const coveredSong=(ch,v)=>v.cover===1||!!ch.cover&&((ch.cover.ids||[]).includes(v.id)||!!ch.cover.match&&rx(ch.cover.match).test(v.t));
// A channel with ch.audio (Vibe, by request, 23 Nov 2026: only audio uploads) plays every song so: as its audio-only upload
// (v.a; a song that is one already is its own). A song with none (v.an) is left out; one not looked up yet plays as it is
// until the nightly run reaches it.
const HEARD=new WeakMap(); // one stand-in per song, so a day's lists keep the same objects
function heard(ch,list){
  return list.flatMap(v=>{const cov=coveredSong(ch,v); if(v.live||!cov&&!ch.audio) return [v];
    if(!v.a||BAD.has(v.a)) return ch.audio&&!cov&&!v.an&&!v.a?[v]:[];
    let h=HEARD.get(v); if(!h) HEARD.set(v,h={...v,id:v.a,min:v.am||v.min,heard:v.id}); return [h]})}
/* Festivals: the row covering this day, if any */
function festivalOn(dayStart){const d=new Date(dayStart+IST).toISOString().slice(0,10);
  return (typeof FESTIVALS==="undefined"?[]:FESTIVALS).find(x=>x.from<=d&&d<=x.to)||null}
// A part with festival:true plays that festival's songs while one is on (e.g. Aangan's evening slot): those its row's
// match and exclude allow, if it has them (js/festivals.js)
// A part with festivalNext:true (Bhakti) follows the Hindu festival that is on, or else the next one within two weeks,
// with only its devotional songs: festival categories also hold film and party songs (Diwali's "Lamberghini"). Only
// festivals with plenty of bhajans count; Karva Chauth, Raksha Bandhan and Lohri songs are film songs and folk.
const BHAKTI_FEST=/^fest-(navratri|ram|diwali|chhath|shivratri|holi|janmashtami|ganesh)$/;
const DEVOTIONAL=String.raw`^(?!.*(?:\bdj\b|dhamaka|remix|mashup)).*(?:bhajan|aarti|aarati|\barti\b|chalisa|stuti|vandana|mantra|stotra|ashtak|\bpuja\b|pooja|pujan|bhakti|kirtan|amritwani|maiya|\bmata\b|\bdevi\b|bhagwan|chhath|lakshmi|laxmi|ganesh|ganpati|\bshiv\b|shiva|shivay|shivji|shankar|shambhu|bholenath|mahadev|\bram\b|shri ram|siya ram|krishna|kanha|shyam|radhe|hanuman|bajrang|durga|\bambe\b|jagdamba|mardini|\bbraj\b|barsana|deenanath|suraj|surya)`; // no "geet" (film songs say it too), "shiv" whole (not the singer Shivi), "ambe" whole (not "Lamberghini"), and no DJ remixes
function bhaktiFestival(dayStart){const d=new Date(dayStart+IST).toISOString().slice(0,10);
  const list=(typeof FESTIVALS==="undefined"?[]:FESTIVALS).filter(x=>BHAKTI_FEST.test(x.cat));
  const on=list.find(x=>x.from<=d&&d<=x.to); if(on) return {f:on,on:true};
  const nx=list.find(x=>x.from>d&&(Date.parse(x.from)-Date.parse(d))/DAY<=14); return nx?{f:nx,on:false}:null}
const FEST_MAX=30;
const onFestival=(p,dayStart)=>{
  if(p.festivalNext){const b=bhaktiFestival(dayStart); if(!b) return p;
    return {...p,cat:b.f.cat,match:DEVOTIONAL,strict:true,src:undefined,srcSkip:undefined,alt:p.cat,maxMin:p.maxMin||FEST_MAX,label:b.on?`${b.f.name}: bhajans & aartis`:`Coming up, ${b.f.name}: bhajans & aartis`}}
  const f=p.festival&&festivalOn(dayStart);
  return f?{...p,cat:f.cat,match:f.match,exclude:f.exclude||p.exclude,src:undefined,srcSkip:undefined,alt:p.cat,maxMin:p.maxMin||FEST_MAX,label:`${f.name} songs`}:p};
// The festival songs' sources have no time limit since Vibe went audio only (23 Nov 2026); other channels' festival hours keep one
/* Vibe (the Festivals channel): today's festival from js/festivals.js, else the next one. ch.festival {skip, exclude,
   excludeSrc, min}: the festivals it passes over, the songs it never plays (devotional ones, by request), and how many
   songs a festival needs left to be celebrated at all */
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function festivalParts(dayStart,cfg,audio){
  cfg=typeof cfg==="object"?cfg:{};
  const d=new Date(dayStart+IST).toISOString().slice(0,10), days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/DAY);
  const base={from:0,to:24,exclude:cfg.exclude,excludeSrc:cfg.excludeSrc}, skip=rx(cfg.skip), exT=rx(cfg.exclude), exS=rx(cfg.excludeSrc);
  const songs=cat=>inCats(cat).filter(v=>!BAD.has(v.id)&&!(audio&&v.an)&&(!exT||!exT.test(v.t))&&(!exS||!exS.test(v.src))).length; // audio: those it can play
  const list=(typeof FESTIVALS==="undefined"?[]:FESTIVALS).filter(x=>!(skip&&skip.test(x.cat))&&(!cfg.min||songs(x.cat)>=cfg.min));
  const party=cfg.party||"fest-newyear"; // between festivals: party songs, never devotional
  const f=list.find(x=>x.from<=d&&d<=x.to);
  if(f){const n=days(f.day,d), when=n===0?"today":n<0?`in ${-n} day${n===-1?"":"s"}`:`day ${n+1}`;
    return [{...base,cat:f.cat,alt:party,label:`${f.name} · ${when}`}]}
  const nx=list.find(x=>x.from>d);
  // cfg.ahead: how many days before its songs start a festival is played as "next up" (else weeks of Christmas songs in November)
  if(nx&&(!cfg.ahead||days(d,nx.from)<=cfg.ahead)){const [,m,dd]=nx.day.split("-"); return [{...base,cat:nx.cat,alt:party,label:`Next up: ${nx.name}, ${+dd} ${MONTHS[m-1]}`}]}
  return [{...base,cat:party,alt:"fest-newyear",label:"Party songs"}];
}
const cache=new Map();
const cutOut=(spans,holes)=>holes.reduce((acc,[a,b])=>acc.flatMap(([x,y])=>y<=a||x>=b?[[x,y]]:[...(x<a?[[x,a]]:[]),...(y>b?[[b,y]]:[])]),spans);
/* Prime time is 9 pm to 3 am on weekdays and 7 pm to 4 am on weekends (Friday and Saturday evenings), IST.
   A channel's prime block runs from its first "prime" part to midnight as written in js/channels.js (or from ch.prime).
   That block is stretched over tonight's prime window, and its overflow past midnight fills this morning's early hours,
   which belong to last night's prime time. 6 am stays fixed; the hours either side of it are fitted proportionally. */
const weekendEve=d=>{const w=new Date(d+IST).getUTCDay(); return w===5||w===6};
const primeFrom=ch=>ch.prime!=null?ch.prime:(ch.parts.find(p=>/prime/i.test(p.label))||{}).from;
function primeWarp(ch,dayStart){const P=ch.festival||ch.group==="News"?null:primeFrom(ch); // news keeps its fixed bulletin times
  if(P==null||P<=0||P>=24) return null;
  const start=weekendEve(dayStart)?19:21, tail=weekendEve(dayStart-DAY)?4:3, len=24-start+tail;
  const M=P>6?6:0; // 6 am stays put, so mornings and daytime keep their times; only the night and evening move
  return h=>h>=P?start+(h-P)*len/(24-P):h>=M?M+(h-M)*(start-M)/(P-M):tail+h*(M-tail)/M}
// The hours (in day-relative IST hours) a part occupies today; a stretch past midnight wraps to the morning
function partSpans(warp,p){if(!warp) return [[p.from,p.to]];
  const a=warp(p.from), b=warp(p.to);
  return b<=24?[[a,b]]:a>=24?[[a-24,b-24]]:[[a,24],[0,b-24]]}
// part.fixed: a show at a set clock time every day (e.g. Firstsports at 11 pm); the prime-time stretch never moves it.
// The parts around it close the gap before stretching, then the fixed show is laid over the result.
function layout(parts,warp){
  const flex=parts.filter(p=>!p.fixed).sort((x,y)=>x.from-y.from).map((p,i,a)=>({p,from:i?p.from:0,to:i<a.length-1?a[i+1].from:24}));
  return [...flex.map(x=>({p:x.p,spans:partSpans(warp,{from:x.from,to:x.to}),flex:true})),
          ...parts.filter(p=>p.fixed).map(p=>({p,spans:[[p.from,p.to]]}))]}
// part.newest: the latest episode first, then the one before (a daily show), instead of a shuffle
const newestFirst=pool=>pool.map((v,i)=>[v,i]).sort((a,b)=>(b[0].pub||"").localeCompare(a[0].pub||"")||a[1]-b[1]).map(x=>x[0]);
function buildDay(ch,dayStart){if(ch.menu) return []; // Latest Mix: no day to work out
  const k=ch.key+"|"+dayStart; if(cache.has(k)) return cache.get(k);
  // a set left on for weeks keeps only yesterday onwards
  if(cache.size>CHANNELS.length*4){const keep=istDayStart(tvNow())-DAY; for(const key of cache.keys()) if(+key.split("|")[1]<keep) cache.delete(key)}
  const slots=[], warp=primeWarp(ch,dayStart);
  const wkend=[0,6].includes(new Date(dayStart+IST).getUTCDay()); // p.weekend: Saturday and Sunday take those settings
  const odd=Math.round(dayStart/DAY)%2===1; // p.otherDay: every other day takes those settings
  const parts=ch.festival?festivalParts(dayStart,ch.festival,ch.audio):ch.parts.map(p=>onFestival(wkend&&p.weekend?{...p,...p.weekend}:odd&&p.otherDay?{...p,...p.otherDay}:p,dayStart));
  const fixed=parts.filter(p=>p.fixed).map(p=>[dayStart+p.from*HOUR,dayStart+p.to*HOUR]);
  // p.boost {id, tag or src, every}: that song, or those songs in turn, every so many (boost.cat: the category a song by
  // its id is in, when it isn't one of the channel's own, so it comes with the channel: chCats). Several parts with the same boost
  // share one run through it a day, in that day's shuffled order, so its songs come round in turn and none repeats early
  const boostRuns=new Map();
  layout(parts,warp).forEach(({p,spans,flex})=>{const pi=parts.indexOf(p);
    let pool=heard(ch,pick({...p,_day:dayStart,...(ch.festival||ch.group==="Music"||ch.key==="bhakti"?{_lessAI:true}:{})},ch)); const rnd=seeded(k+"|"+pi);
    // p.loop ("2026-11-23T06:00", IST): one programme on and on, by request (Digital System Design): its videos in their order,
    // end to end from that moment, across midnight, the first again after the last. Where it is at any moment is worked out
    // from that moment, so each day picks up exactly where the day before left off: the video on at midnight belongs to the
    // day it began (its slot runs over, so it plays on without a break; slotAt and slotsBetween look there) and the next one
    // opens the day. For a whole day's part (0 to 24)
    if(p.loop){const L=pool.filter(v=>v.min>0), T=L.reduce((a,v)=>a+v.min*MIN,0); if(L.length){
      const from=dayStart+p.from*HOUR, to=dayStart+p.to*HOUR; let x=((from-Date.parse(p.loop+(p.loop.length===10?"T00:00":"")+":00+05:30"))%T+T)%T, j=0;
      while(x>=L[j].min*MIN){x-=L[j].min*MIN; j++} // L[j] is on as the day starts, x into it
      let t=from-x; if(x>0){t+=L[j].min*MIN; j=(j+1)%L.length} // begun the day before: that day's
      while(t<to){const v=L[j]; slots.push({start:t,end:t+v.min*MIN,v,part:p,ch}); t+=v.min*MIN; j=(j+1)%L.length}
      return}}
    if(!pool.length) pool=heard(ch,chPool(ch).filter(v=>!BAD.has(v.id))); // every song it had was covered with no track (never in practice)
    const perDay=Math.max(1,Math.round((p.to-p.from)*60/(pool.reduce((t,v)=>t+v.min,0)/pool.length||30))), at=Math.round(dayStart/DAY)*perDay%pool.length;
    // p.daily {src, match, label}: the part opens each day with the next of these, in turn (Classics' 2 pm Satyajit Ray film, by request,
    // 19 Dec 2026): those of the channel's videos whose source (src) or title (match) says so, one copy of each film, in an order that
    // is the same for everyone and every day, so each comes round once before any comes again. Not again later the same day
    let daily=null, dailyPart=null; if(p.daily){const sx=rx(p.daily.src), mx=rx(p.daily.match), seen=new Set(), key=v=>String(v.t).toLowerCase().replace(/[^a-z]/g,"").slice(0,10);
      const L=shuffle(heard(ch,chPool(ch).filter(v=>!BAD.has(v.id)&&(sx&&sx.test(v.src||"")||mx&&mx.test(v.t)))).filter(v=>!seen.has(key(v))&&seen.add(key(v))).sort((a,b)=>a.id<b.id?-1:1),seeded(ch.key+"|daily|"+pi));
      if(L.length){daily=L[Math.round(dayStart/DAY)%L.length]; dailyPart={...p,label:p.daily.label||p.label}}}
    const fresh=()=>(p.newest?newestFirst(pool):p.inOrder?pool.slice(at).concat(pool.slice(0,at)):shuffle(pool,rnd)).filter(v=>v!==daily); // p.inOrder: lesson after lesson, carrying on each day
    let order=fresh(), i=0, n=0;
    let run=null;
    if(p.boost){const b=p.boost, cats=[].concat(p.cat), re=rx(b.src), bk=b.id||JSON.stringify([b.tag,b.src,cats]);
      run=boostRuns.get(bk);
      if(!run){const list=heard(ch,chPool(ch).filter(v=>!BAD.has(v.id)&&(b.id?v.id===b.id:cats.includes(v.cat)&&(re?re.test(v.src):v.tag===b.tag)))).filter((v,j,a)=>a.findIndex(x=>x.id===v.id)===j); // a song by its ID: from the channel's categories (boost.cat names another)
        boostRuns.set(bk,run={list:shuffle(list,seeded(k+"|boost|"+bk)),at:0})}
      if(!run.list.length) run=null}
    // p.mix [{tag or notTag, src or match, w}]: several sets played together (Select). Each takes its turn by weight (w, else the square
    // root of its size), spread evenly through the day; within a set the songs come in a shuffled run, none twice before the
    // rest have played. Songs in no set don't play; if no set has any, the part plays its pool as usual
    let mixNext=null;
    // m.cat: a set from another category, not the part's own pool (Global Hits takes Select's songs by foreign artists:
    // m.home "foreign", js/catalog.js)
    if(p.mix){const sets=p.mix.map((m,j)=>{const ms=rx(m.src), mt=rx(m.match), from=m.cat?heard(ch,inCats(m.cat).filter(v=>!BAD.has(v.id))):pool,
        l=from.filter(v=>(!m.tag||v.tag===m.tag)&&(!m.notTag||v.tag!==m.notTag)&&(!m.home||v.home===m.home)&&(!ms||ms.test(v.src))&&(!mt||mt.test(v.t)));
        // m.once: its share is never so big that one of its songs comes round twice in the part's hours (a small set
        // preferred: 90s Hits' audio uploads)
        const sh=m.once&&m.share?Math.min(m.share,l.reduce((a,v)=>a+v.min,0)/((p.to-p.from)*60)):m.share;
        return {l,w:m.w||Math.sqrt(l.length),share:sh,len:l.reduce((a,v)=>a+v.min,0)/(l.length||1),r:seeded(k+"|"+pi+"|mix"+j),o:[],at:0,c:0}}).filter(s=>s.l.length);
      // m.share: that set's part of the airtime (Select's Spotify songs, 0.5 = 12 h a day, by request); the turn weight is
      // worked out from the songs' lengths, and the other sets share the rest as before
      const fixed=sets.filter(s=>s.share>0&&s.share<1), rest=sets.filter(s=>!fixed.includes(s)), R=rest.reduce((a,s)=>a+s.w*s.len,0), S=fixed.reduce((a,s)=>a+s.share,0);
      if(fixed.length&&rest.length&&S<1) fixed.forEach(s=>{s.w=s.share*R/((1-S)*s.len)});
      const W=sets.reduce((a,s)=>a+s.w,0);
      if(sets.length) mixNext=()=>{let b=null; for(const s of sets){s.c+=s.w; if(!b||s.c>b.c) b=s} b.c-=W; // smooth weighted round-robin
        if(b.at>=b.o.length){const last=b.o[b.o.length-1]; b.o=shuffle(b.l,b.r); b.at=0; if(b.o.length>2&&b.o[0]===last) b.o.push(b.o.shift())} // a new run never opens with the song just played
        return b.o[b.at++]}}
    for(const [from,to] of spans){
      let t=dayStart+from*HOUR; const end=dayStart+to*HOUR;
      while(t<end){
        if(!mixNext&&i>=order.length){order=fresh();i=0}
        const first=!!daily&&!slots.some(s=>s.v===daily), v=first?daily:run&&++n%p.boost.every===0?run.list[run.at++%run.list.length]:mixNext?mixNext():order[i++], e=Math.min(t+v.min*MIN,end), part=first?dailyPart:p;
        if(!flex) slots.push({start:t,end:e,v,part,ch});
        else for(const [a,b] of cutOut([[t,e]],fixed)) slots.push({start:a,end:b,v,part,ch}); // around the fixed shows
        t=e;
      }
    }
  });
  slots.sort((x,y)=>x.start-y.start);
  cache.set(k,slots); return slots;
}

/* Live channels play the first stream in js/live.js that is on air; otherwise their parts are the fallback */
const LIVE_PART={label:"Live now",cat:"live",from:0,to:24};
function liveStream(ch,t){
  if(!ch.live||typeof LIVE==="undefined") return null;
  const on=(LIVE[ch.live]||[]).filter(x=>!BAD.has(x.id));
  // ch.liveAt [[from,to,"Source"],…]: the same news channel at the same hour every day, when it is live
  const h=t==null?null:new Date(t+IST).getUTCHours(), want=ch.liveAt&&h!=null&&ch.liveAt.find(([a,b])=>h>=a&&h<b);
  return (want&&on.find(x=>x.src===want[2]))||on[0]||null;
}
// The hour of India's clock a moment is in (IST is UTC+5:30, so a UTC hour runs from half past to half past): live
// blocks follow it, as a channel's live hours (liveNow) do, so the guide shows live exactly when the channel is live
const istHour=t=>Math.floor((t+IST)/HOUR)*HOUR-IST;
function liveSlot(ch,L,t){const a=istHour(t); // shown in the guide as hour-long blocks
  return {start:a,end:a+HOUR,live:true,part:LIVE_PART,ch,v:{id:L.id,t:L.t,src:L.src,lang:L.lang,cat:"live",min:60,since:L.since}}} // since: when it went on air

// ch.liveHours ([[from,to],…] in IST hours): live only then; the rest of the day plays the channel's parts
const liveNow=(ch,t)=>!ch.liveHours||ch.liveHours.some(([a,b])=>{const h=new Date(t+IST).getUTCHours(); return h>=a&&h<b});
function slotAt(ch,t){if(ch.menu) return menuSlot(ch,istHour(t)); const L=liveStream(ch,t); if(L&&liveNow(ch,t)) return liveSlot(ch,L,t); // a live stream needs no list
  if(!chReady(ch)) return pendingSlot(ch,t); // its videos are still on their way
  const at=s=>t>=s.start&&t<s.end; // a loop's video on at midnight is the day before's (p.loop)
  return buildDay(ch,istDayStart(t)).find(at)||loops(ch)&&buildDay(ch,istDayStart(t)-DAY).find(at)||gapSlot(ch,t)}
const loops=ch=>!!ch.parts&&ch.parts.some(p=>p.loop);
// Only if a channel's parts leave an hour uncovered (a slip in channels.js): play something rather than break the page
function gapSlot(ch,t){const a=Math.floor(t/HOUR)*HOUR, pool=chPool(ch).filter(v=>!BAD.has(v.id)), v=pool[seeded(ch.key+a)()*pool.length|0]||CATALOG[0];
  return {start:a,end:a+HOUR,v,part:{label:ch.en||ch.name,cat:v.cat,from:0,to:24},ch}}
function slotsBetween(ch,a,b){if(ch.menu) return [menuSlot(ch,a,b)]; const out=[], L=liveStream(ch);
  if(L&&!ch.liveHours){for(let t=istHour(a);t<b;t+=HOUR) out.push(liveSlot(ch,liveStream(ch,t)||L,t)); return out}
  if(!chReady(ch)) return [pendingSlot(ch,a)]; // its videos are still on their way
  let d=istDayStart(a)-(loops(ch)?DAY:0);while(d<b){ // a loop: the day before's last video may run into these hours
    for(const s of buildDay(ch,d)) if(s.end>a&&s.start<b&&!(L&&liveNow(ch,s.start))) out.push(s); d+=DAY}
  if(L) for(let t=istHour(a);t<b;t+=HOUR) if(liveNow(ch,t)) out.push(liveSlot(ch,liveStream(ch,t)||L,t));
  return out.sort((x,y)=>x.start-y.start)}
