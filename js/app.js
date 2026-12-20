/* ---------- UI ---------- */
// js/analytics.js refused (a privacy blocker takes files of that name): everything carries on without it. Play called
// track() halfway through and stopped there, the intro left up for good
if(typeof track!=="function") window.track=()=>{};
if(typeof reportError!=="function") window.reportError=()=>{};
const $=id=>document.getElementById(id);
// Titles, creator names and labels come from YouTube and fan playlists: escape them wherever they go into HTML
const ESC={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}, esc=t=>String(t??"").replace(/[&<>"']/g,c=>ESC[c]);
// Inside the OGTV TV app (Android TV, Fire TV): the app passes ?app=tv and tags its user agent. Sound needs no tap
// there, the app is already full screen, and the remote reaches the page through window.ogtv (end of this file).
const TV_APP=/[?&]app=tv\b/.test(location.search)||/OGTV-AndroidTV/.test(navigator.userAgent);
if(TV_APP) document.documentElement.classList.add("tv-app");
// Inside the OGTV phone app (Android phones and tablets, and iPhones (IOS), app 2.0): the app passes ?app=phone and tags its user agent. Like the
// TV app it plays the opening itself and has sound from the start (APP: either app). Unlike it, the page is a console while the
// phone is upright (the picture fading into what's on, over the record of channels; no modes) and becomes the TV app's full
// screen, with every mode, when the phone is turned sideways (phoneLook). The app's media session, picture-in-picture window and
// volume follow the page through its bridge (toApp, appState), which the app offers to ogtv.co.in only.
const PHONE_APP=!TV_APP&&(/[?&]app=phone\b/.test(location.search)||/OGTV-(Android|iOS)\//.test(navigator.userAgent)), APP=TV_APP||PHONE_APP, IOS=PHONE_APP&&/OGTV-iOS\//.test(navigator.userAgent);
if(PHONE_APP) document.documentElement.classList.add("phone-app");
if(APP) document.documentElement.classList.add("app");
function toApp(m){try{if(PHONE_APP&&window.ogtvApp) ogtvApp.postMessage(JSON.stringify(m))}catch(e){}}
function appHaptic(k){let q=k==="select"; try{q=q||muted}catch(e){} toApp({t:"haptic",k,quiet:q})} // a knob's click, a notch of the record ("notch", which also ticks in the app unless OGTV is muted), a video picked ("select"), a channel tuned: felt in the hand. A pick makes no sound (by request, 11 Dec 2026: its intro-like chime taken out; quiet, so apps already installed keep silent too)
// The TV app from 1.5 plays the opening itself, natively (it marks the page before it draws): the page shows no intro of
// its own (the app says so in its user agent), tells the app when its picture is up (ogtv.ready), and starts the channel's sound when the app's iris has
// opened (ogtv.introDone)
const NATIVE_INTRO=/OGTV-NativeIntro\//.test(navigator.userAgent)||document.documentElement.classList.contains("native-intro");
if(NATIVE_INTRO) document.documentElement.classList.add("native-intro");
// Videos YouTube refuses to play (removed, embedding turned off, or not allowed here) are never scheduled or shown again,
// so the song the guide, the record and the panel show is the one that plays (by request): those viewers' browsers were
// refused (REFUSED in js/feedmap.js, from the nightly fetch) and those this browser was refused (kept for 14 days)
const REFUSED_KEY="ogtv-refused", REFUSED_DAYS=14;
const refusedHere=()=>{try{return JSON.parse(localStorage.getItem(REFUSED_KEY)||"{}")||{}}catch(e){return {}}};
{const keep={}; for(const [id,at] of Object.entries(refusedHere())) if(Date.now()-at<REFUSED_DAYS*DAY){keep[id]=at; BAD.add(id)}
  try{localStorage.setItem(REFUSED_KEY,JSON.stringify(keep))}catch(e){}
  if(typeof REFUSED==="string") REFUSED.split(" ").forEach(id=>id&&BAD.add(id));
  cache.clear()}
function rememberRefused(id){const m=refusedHere(); m[id]=Date.now(); try{localStorage.setItem(REFUSED_KEY,JSON.stringify(m))}catch(e){}}
// Videos made for kids (by request, 20 Dec 2026): nothing is counted while one plays, on any channel (js/analytics.js uncounted). The
// feeds' carry a k; the hand-picked ones are listed in js/feedmap.js. Looked up each night (scripts/check-kids.mjs)
const KIDS=new Set(typeof FEED_MAP!=="undefined"&&FEED_MAP.kids?FEED_MAP.kids.split(" "):[]);
let playingKid=false; // the video on now is one
let cur=Math.max(0,CHANNELS.findIndex(c=>c.menu)); // OGTV opens on Latest Mix (by request, 22 Nov 2026; it was Cricket Classics)
// From start (by request, 21 Nov 2026): the programme on now plays again from its first second to its last, and then the
// channel is live again. Meanwhile the channel stays on that programme and runs `shift` behind the clock (the player's own
// position sets it, so a pause holds it where it was); everything that shows the channel shows that programme and moment
let startOver=null; // {ch, s, shift, at, leftAt}
// Flipping to other channels keeps it for 2 minutes (by request): the channel runs on behind the clock meanwhile, and
// coming back within them carries on with it; after that, or once its programme would have ended, the channel is live
const SO_AWAY=2*MIN;
function soFor(i){const so=startOver; if(!so||so.ch!==i) return null; if(so.leftAt==null) return i===cur?so:null;
  return i!==cur&&Date.now()-so.leftAt<=SO_AWAY&&tvNow()-so.shift<so.s.end?so:null} // a channel's From start, if it has one
const soOn=()=>!!soFor(cur);
const chNow=(i=cur)=>{const so=soFor(i); return so?tvNow()-so.shift:tvNow()}; // a channel's own moment
function onNow(i=cur){if(pickOn(i)) return pickSlot(); const so=soFor(i); return so?so.s:slotAt(CHANNELS[i],tvNow())} // what a channel is showing
function upNext(i=cur){const so=soFor(i), s=onNow(i); if(!s||s.live||s.menu||s.picked) return null; // a pick is followed by the list // after it: the next programme, or in From start what is live then
  return so?slotAt(CHANNELS[i],s.end+so.shift):slotAt(CHANNELS[i],s.end)}
const nextWord=()=>soOn()?"Then live":"Next";
// Latest Mix (see its section below): the list (js/latest.json) and the video picked from it, if one is playing
let LATEST=null, lxPick=null, pickN=0, lastPick=""; // pick: {ch, v, start, n}
const pickOn=(i=cur)=>!!lxPick&&lxPick.ch===i, ch0=()=>CHANNELS[cur];
const pickSlot=()=>({start:lxPick.start,end:lxPick.start+Math.max(60,lxPick.v.sec||lxPick.v.min*60)*1e3,picked:true,ch:CHANNELS[lxPick.ch],part:{label:"Latest Mix",cat:lxPick.v.cat,from:0,to:24},v:lxPick.v});
const LIST_ICON="<svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"4\" y=\"4\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13\" y=\"4\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"4\" y=\"13\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13\" y=\"13\" width=\"7\" height=\"7\" rx=\"1.5\"/></svg>";
const RESTART_ICON="<svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3.5 4.5v5h5\"/><path d=\"M4.6 14.5a8 8 0 1 0 1.9-8.3L3.5 9.5\"/><path d=\"M10.6 9.6v4.8l3.8-2.4z\"/></svg>", LIVE_ICON="<svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"1.6\"/><path d=\"M8.8 8.8a4.5 4.5 0 0 0 0 6.4M15.2 8.8a4.5 4.5 0 0 1 0 6.4M6 6a8.5 8.5 0 0 0 0 12M18 6a8.5 8.5 0 0 1 0 12\"/></svg>";
let startShown=""; // which look the From start buttons have (redrawn only when it changes) // every visit opens on Cricket Classics
// A channel from an address: its name (?ch=desi-pop, or a /<channel>/ page), a renamed channel's old name, or a number
const chFind=v=>{v=String(v||"").trim().toLowerCase(); return CHANNELS.findIndex(c=>/^\d+$/.test(v)?c.n===+v:chSlug(c)===v||(c.oldSlugs||[]).includes(v))};
{const m=document.querySelector('meta[name="ogtv-ch"]'), i=chFind(new URLSearchParams(location.search).get("ch")||(m&&m.content)); if(i>=0)cur=i}
// The address names the channel the way the channel list's links do, /<channel>/ (by request: one address per channel, no /tv/),
// so a copied link opens that channel's own page and survives renumbering. Other parameters (app=tv, debug) stay.
// An old ?ch= link still tunes, and its address is tidied the same way
function showAddress(){try{const q=new URLSearchParams(location.search); q.delete("ch"); const s=q.toString();
  history.replaceState(null,"","/"+chSlug(CHANNELS[cur])+"/"+(s?"?"+s:"")+location.hash)}catch(e){}}
if(new URLSearchParams(location.search).has("ch")) showAddress();
// The channel's own few lines at the foot of the page, and the tab's title, follow the channel as it changes in place
// (a /<channel>/ page is built with its own channel's): js/about.json, written by scripts/build-pages.mjs, read once
let ABOUT=null;
function aboutChannel(){const k=chSlug(CHANNELS[cur]);
  (ABOUT||(ABOUT=fetch("js/about.json?v="+loadedStamp("js/app.js")+"-"+loadedStamp("js/feedmap.js")).then(r=>r.ok?r.json():{}).catch(()=>({}))))
    .then(a=>{const t=a[k]; if(!t||chSlug(CHANNELS[cur])!==k) return; // a newer change has come since
      let sec=document.querySelector(".seo-intro");
      if(!sec){const dir=document.querySelector(".directory"); if(!dir) return; // the home page has none: it gets one
        sec=document.createElement("section"); sec.className="seo-intro"; sec.innerHTML="<img class=\"ch-logo\" width=\"88\" height=\"88\" decoding=\"async\"><h2></h2><p></p><p class=\"good-for\"><b>Good for:</b> <span></span></p>"; dir.before(sec)}
      sec.querySelector("h2").textContent=t.h; sec.querySelector("p").textContent=t.p; document.title=t.title;
      const lg=sec.querySelector(".ch-logo"); if(lg){lg.hidden=!t.a; if(t.a){lg.alt=t.a; lg.src="/img/logos/"+k+".png"}}
      const g=sec.querySelector(".good-for span"); if(g) g.textContent=t.g||""; sec.querySelectorAll(".ch-faq,.ch-extra").forEach(e=>e.remove())})} // what it is good for follows; the page's own channel's questions go
// A page that reloaded itself for new code (resumeMark) comes straight back to the channel it was playing, with no
// intro: the note it left in this tab is read once, and only within a minute
const RESUME=(()=>{try{const r=JSON.parse(sessionStorage.getItem("ogtv-resume")||"null"); sessionStorage.removeItem("ogtv-resume"); return r&&Date.now()-r.at<60e3?r:null}catch(e){return null}})();
if(RESUME){const i=chFind(RESUME.ch); if(i>=0) cur=i}
// Refreshed in the phone app's full screen: it comes back in the look it was in (phoneLook's fullOnce), and the looks remembered
// for next time with it. These are vars declared further down with no value, so what is set here stays
if(RESUME&&RESUME.full){fullOnce=RESUME.full.retro?"retro":"as it was"; fullVia=RESUME.full.by; maxRetro=RESUME.full.max}
// The videos come a category at a time (js/data.js): this channel's first, then the rest round the record from it
const DATA=typeof OGTV_DATA==="undefined"?null:OGTV_DATA; // null: js/catalog.js's videos alone
if(DATA) DATA.start(cur);
const isNew=v=>v.pub&&tvNow()-Date.parse(v.pub)<30*DAY; // uploaded in the last 30 days
const NEW='<i class="new" title="Uploaded in the last 30 days">NEW</i>', LIVEDOT='<i class="livedot">LIVE</i>';
const badge=s=>s.live?LIVEDOT:isNew(s.v)?NEW:"";
const onAir=s=>s.live?s.v.src+": "+s.v.t:s.v.t;
// The language a video is shown in: the songs tagged "multi" (Desi Pop and the modern classics) read Hindi, by request;
// only Deccan Chargers' own keep "Indian languages"
const langName=v=>v.lang==="multi"&&v.cat!=="deccan"?LANG_LABEL.hi:LANG_LABEL[v.lang]||"";


/* Programme guide, which is also the channel list: every channel, channel by channel, for the rest of today (at least
   the next 3 hours), in IST. Each card shows the programme at the chosen hour (Now, or an hour button) with its YouTube
   channel and description, the one after it, and opens into the channel's whole day. Tap a card's name or Watch to tune. */
const WEEKDAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const dayName=t=>{const d=new Date(t+IST); return WEEKDAYS[d.getUTCDay()]+" "+d.getUTCDate()+" "+MONTHS[d.getUTCMonth()]};
const smooth=()=>matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";
try{localStorage.removeItem("ogtv-list")}catch(e){} // the old channel panel's setting
let gAt=0, gB=0, gHours=""; // gAt: the chosen hour (0 = now); gB: where the guide ends; gHours: which hour buttons are drawn
const gOpen=new Set(), gDescOpen=new Set(); // channels whose whole day is open; descriptions shown in full
const guideEnd=now=>Math.max(istDayStart(now)+DAY,Math.floor(now/(30*MIN))*30*MIN+3*HOUR);
const unit=(c,n)=>n+" "+(c.group==="Music"||c.festival?"songs":n===1?"programme":"programmes");
// A channel's programmes from a to b: a live stream's hour blocks join into one, and the seconds left at a block's end go
function guideSlots(c,a,b){const out=[];
  for(const s of slotsBetween(c,a,b)){const last=out[out.length-1]; if(!s.live&&s.end-s.start<MIN) continue;
    if(last&&s.live&&last.live&&last.v.id===s.v.id&&last.end===s.start){last.end=s.end; continue}
    out.push({...s})}
  return out}

// YouTube's own details for a video: the channel that uploaded it and its description, from desc/<id>.json (written by
// scripts/fetch-descriptions.mjs), fetched the first time the guide shows the video
const DESC=new Map(); // id → {a: YouTube channel, d: description}, null when there is no file, "" while loading
function wantDesc(id){if(DESC.has(id)) return; DESC.set(id,"");
  fetch("desc/"+id+".json").then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{DESC.set(id,j&&typeof j==="object"?j:null); fillDesc(id)})}
const ytChannel=s=>{const d=DESC.get(s.v.id); return d&&d.a||s.v.src}; // until the file arrives, the source's own name
// The day the video went up on YouTube, at the top of its description (by request); pub is "YYYY-MM-DD" when known
const postedOn=pub=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(pub||""); return m?`Posted ${+m[3]} ${MONTHS[m[2]-1]} ${m[1]}`:""};
// A live broadcast shows when it went on air instead (by request; js/live.js since, from scripts/fetch-live.mjs), in India time
const liveSince=v=>{const t=Date.parse(v&&v.since||""); if(!t) return ""; const d=new Date(t+IST);
  return `<div class="ldesc"><p class="ldpost">Live since ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${fmt(t)}</p></div>`};
function descHtml(id,pub){const d=DESC.get(id), open=gDescOpen.has(id), p=postedOn(pub||d&&d.p), when=p?`<p class="ldpost">${p}</p>`:""; // the song list's date, else the one in the description file
  if(!d||!d.d) return when;
  return when+`<p class="ldtext${open?" open":""}">${esc(d.d)}</p>`+(d.d.length>110||d.d.includes("\n")?`<button class="ldmore" data-d="${id}" aria-expanded="${open}">${open?"Less":"More"}</button>`:"")}
const descDiv=v=>`<div class="ldesc" data-d="${v.id}" data-p="${esc(v.pub||"")}">${descHtml(v.id,v.pub)}</div>`;
function fillDesc(id){const d=DESC.get(id);
  document.querySelectorAll(`.ldesc[data-d="${id}"]`).forEach(el=>{el.innerHTML=descHtml(id,el.dataset.p)}); // in the guide and the card under the TV
  if(d&&d.a) document.querySelectorAll(`.lby[data-a="${id}"]`).forEach(el=>{el.textContent="by "+d.a})}

function renderGuide(){const now=tvNow(); gB=guideEnd(now); if(gAt&&gAt<=now) gAt=0; // a chosen hour that has come round is now
  $("gday").textContent="Today, "+dayName(now)+" · India Standard Time";
  if($("gbody").hidden) return; // minimized: its hours and channels are drawn when it opens
  renderTimes(now); renderList(now)}
// Whatever is clicked with the mouse or tapped gives the focus back straight away (by request): otherwise, on a computer,
// the next key pressed (the arrows to change channel, M, K...) draws the browser's gold focus ring round that button, the
// record or a knob, and it stays. Keyboard users (Tab, then Enter or Space) keep their focus and its ring; dialogs keep theirs.
addEventListener("click",e=>{if(e.detail===0) return; const el=document.activeElement;
  if(el&&el!==document.body&&!el.closest("dialog")&&el.matches("button,a,[tabindex]")) el.blur()});
// The guide starts minimized on every visit (by request): its heading opens and closes it, and C opens it too
function setGuideOpen(on){$("gbody").hidden=!on; $("gtoggle").setAttribute("aria-expanded",on); if(on) renderGuide()}
$("gtoggle").addEventListener("click",()=>setGuideOpen($("gbody").hidden));
// The hours left today as buttons (Now, then each full hour), with the part of the day each run starts
const DAYPART={5:"Morning",12:"Afternoon",17:"Evening",21:"Night"};
function renderTimes(now){const first=Math.floor((now+IST)/HOUR+1)*HOUR-IST, key=first+"|"+gB; if(key===gHours) return; gHours=key;
  let h=`<button class="gt gt-now" data-t="0" aria-pressed="${!gAt}">Now</button>`;
  for(let t=first;t<gB;t+=HOUR){const hr=new Date(t+IST).getUTCHours(), mid=(t+IST)%DAY===0;
    if(mid||DAYPART[hr]) h+=`<span class="gdp">${mid?"After midnight":DAYPART[hr]}</span>`;
    h+=`<button class="gt" data-t="${t}" aria-pressed="${gAt===t}">${fmt(t)}</button>`}
  $("gtimes").innerHTML=h; markTimes()}
function markTimes(){const row=$("gtimes"); row.querySelectorAll(".gt").forEach(b=>{const on=+b.dataset.t===gAt; b.setAttribute("aria-pressed",on);
  if(on&&row.scrollWidth>row.clientWidth&&(b.offsetLeft<row.scrollLeft||b.offsetLeft+b.offsetWidth>row.scrollLeft+row.clientWidth)) row.scrollLeft=b.offsetLeft-row.clientWidth/3})}

// Each channel's programme at the chosen hour and the one after; "Rest of today" opens the channel's whole day
function renderList(now){const t=gAt||now;
  let h=`<p class="lwhen">${gAt?`On at <b>${fmt(gAt)}</b> today`:"On <b>now</b>"}, channel by channel</p>`;
  CHANNELS.forEach((c,i)=>{if(c.group&&c.group!==(CHANNELS[i-1]||{}).group) h+=`<h5 class="lgroup">${esc(c.group)}</h5>`; h+=listRow(c,i,t,now)});
  redraw($("glist"),h)}
// Cards are redrawn every minute: focus and an open day's scroll survive it
function redraw(el,html){const f=document.activeElement, keep={};
  const back=f&&el.contains(f)?(f.dataset.k?`.lmore[data-k="${f.dataset.k}"]`:f.dataset.d?`.ldmore[data-d="${f.dataset.d}"]`:f.dataset.i?`.lwatch[data-i="${f.dataset.i}"]`:f.dataset.mix?`[data-mix="${f.dataset.mix}"]`:""):"";
  el.querySelectorAll(".lday").forEach(d=>keep[d.dataset.k]=d.scrollTop);
  el.innerHTML=html; el.querySelectorAll(".lday").forEach(d=>d.scrollTop=keep[d.dataset.k]||0);
  if(back){const n=el.querySelector(back); if(n) n.focus({preventScroll:true})}}
// The panel under the TV is one card: what's on (tick() fills its title, times and why; here its YouTube channel and
// description) beside the channel it's on, as in the guide, with what's next (tick() too) and the rest of its day
const gOpenNow=new Set(); // the day opens here apart from the guide's
function renderNowCard(){const c=CHANNELS[cur], now=tvNow(), day=guideSlots(c,now,gB||guideEnd(now)), s=pickOn()?pickSlot():soOn()?startOver.s:day[0]; if(!s) return;
  const id=s.v.id, open=gOpenNow.has(c.key), more=day.length>1?unit(c,day.length):""; if(!s.live&&!s.pending&&!s.menu) wantDesc(id);
  redraw($("nowCh"),`<div class="nowch"><span class="lnum">${c.n}</span><div class="lnm"><h6 class="lname">${esc(c.name)}</h6><span class="len">${esc(c.en)}</span></div></div>`);
  redraw($("nowYt"),s.pending||s.menu?"":s.live?liveSince(s.v):`<span class="lby" data-a="${id}">by ${esc(ytChannel(s))}</span>${descDiv(s.v)}`);
  redraw($("nowDay"),more?`<button class="lmore" data-k="${c.key}" aria-expanded="${open}">${open?"Hide":"Rest of today · "+more}</button>`+(open?`<ol class="lday" data-k="${c.key}">${dayList(day,now)}</ol>`:""):"")}
function listRow(c,i,t,now){const day=guideSlots(c,t,gB||guideEnd(now)), s=day[0], nx=day[1], open=gOpen.has(c.key); if(!s) return "";
  const head=`<article class="lrow${i===cur?" gcur":""}" data-ch="${i}"${i===cur?' aria-current="true"':""}>`
    +`<div class="lhead" data-i="${i}"><span class="lnum">${c.n}</span><div class="lnm"><h6 class="lname">${esc(c.name)}</h6><span class="len">${esc(c.en)}</span></div>`
    +`<button class="lwatch" data-i="${i}" aria-label="Watch ${esc(c.name)} now">${i===cur?"Watching":"Watch"}</button></div>`;
  if(s.menu){const n=LATEST?latestItems().length:0; if(PHONE_APP) return head+mixGuide(c,n,now,open); return head+`<ol class="lprogs"><li class="lat"><time></time><div><b>${n?n+" ":""}trending videos, one after another</b><small>The last two days, from OGTV's channels: pick any on the screen</small></div></li></ol></article>`} // Latest Mix: its mix (the phone app: its programme, mixGuide)
  if(s.pending) return head+`<ol class="lprogs"><li class="lat"><time></time><div><b>Tuning in…</b></div></li></ol></article>`; // its videos are on their way (js/data.js)
  const on=now>=s.start&&now<s.end, more=day.length>1?unit(c,day.length):"", id=s.v.id; if(!s.live) wantDesc(id);
  const meta=s.live?"Live stream":(on?"On now · until ":"Until ")+fmt(s.end)+" · "+Math.round((s.end-s.start)/MIN)+" min";
  return head
    +`<ol class="lprogs"><li class="lat${on?" lon":""}"><time>${s.live?"Live":fmt(s.start)}</time><div><b>${badge(s)}${esc(s.live?onAir(s):s.v.t)}</b>`
    +(s.live?"":`<span class="lby" data-a="${id}">by ${esc(ytChannel(s))}</span>`)+`<small>${meta}</small>`
    +(on&&!s.live?`<i class="lbar"><i style="width:${((now-s.start)/(s.end-s.start)*100).toFixed(1)}%"></i></i>`:"")
    +(on&&!s.live?guideStart(c,i,s):"")
    +(s.live?liveSince(s.v):descDiv(s.v))+`</div></li>`
    +(nx?`<li class="lnx"><time>${fmt(nx.start)}</time><div>${badge(nx)}${esc(onAir(nx))}${nx.live?"":` <span>· ${esc(nx.v.src)}</span>`}</div></li>`:"")+`</ol>`
    +(more?`<button class="lmore" data-k="${c.key}" aria-expanded="${open}">${open?"Hide":(gAt?fmt(gAt)+" onwards":"Rest of today")+" · "+more}</button>`:"")
    +(open&&more?`<ol class="lday" data-k="${c.key}">${dayList(day,now)}</ol>`:"")+`</article>`}
// From start in the guide (by request): the programme on now on that channel, from its beginning; for the channel
// already playing from its start, the way back live
function guideStart(c,i,s){const back=i===cur&&soOn(), ic=(back?LIVE_ICON:RESTART_ICON).replace('width="20" height="20"','width="15" height="15"');
  return `<button class="lstart" data-i="${i}" aria-pressed="${back}" aria-label="${back?"Back to live on "+esc(c.name):esc(c.name)+": "+esc(s.v.t)+", from the start"}">${ic}${back?"Go live":"From start"}</button>`}
function startFromGuide(i){if(i===cur&&soOn()){goLive(); return} if(i!==cur) tune(i); fromStart();
  const r=$("screen").getBoundingClientRect(); if(r.bottom<80||r.top>innerHeight-80) $("main-tv").scrollIntoView({behavior:smooth(),block:"start"})}
function dayList(day,now){let h="", head="";
  for(const s of day){const label=s.live?"Live":s.part.label; if(label!==head){head=label; h+=`<li class="lpart">${esc(label)}</li>`}
    h+=`<li${now>=s.start&&now<s.end?' class="lon"':""}><time>${fmt(s.start)}</time><span>${badge(s)}${esc(onAir(s))}${s.live?"":`<em>${esc(s.v.src)}</em>`}</span><small>${s.live?"":Math.round((s.end-s.start)/MIN)+" min"}</small></li>`}
  return h}
// The phone app's guide: Latest Mix's own programme (by request, 12 Dec 2026: of playing videos from the guide, "just latest mix
// should have that feature"; other channels play as scheduled, and the website has none, "not even latest mix"). Its videos in the
// order they will play from the one on now, each with the time it would start: the next as the next line, the whole mix a tap away;
// a tap on any plays it now (playMix), the console coming back
const PICK_ICON='<svg class="lplay" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 6.4v11.2L18 12z"/></svg>';
function mixQueue(now){const l=latestItems(), i=CHANNELS.findIndex(c=>c.menu); if(!l.length) return [];
  const pk=i>=0&&pickOn(i), at=l.findIndex(v=>v.id===(pk?lxPick.v.id:lastPick)), q=[]; let t=pk?pickSlot().end:now;
  for(let k=1;k<=l.length;k++){const v=l[(at+k)%l.length]; if(pk&&v.id===lxPick.v.id) continue; q.push({v,start:t}); t+=Math.max(60,v.sec||(v.min||5)*60)*1e3}
  return q}
function mixGuide(c,n,now,open){const q=mixQueue(now), nx=q[0], row=x=>` data-mix="${x.v.id}" role="button" tabindex="0" aria-label="Play now: ${esc(x.v.t)}"`;
  return `<ol class="lprogs"><li class="lat"><time></time><div><b>${n?n+" ":""}trending videos, one after another</b><small>The last two days, from OGTV's channels: tap any to play it now</small></div></li>`
    +(nx?`<li class="lnx"${row(nx)}><time>${fmt(nx.start)}</time><div>${esc(nx.v.t)} <span>· ${esc(nx.v.src)}</span></div>${PICK_ICON}</li>`:"")+`</ol>`
    +(q.length>1?`<button class="lmore" data-k="${c.key}" aria-expanded="${open}">${open?"Hide":"The whole mix · "+q.length+" videos"}</button>`:"")
    +(open&&q.length>1?`<ol class="lday" data-k="${c.key}">${q.map(x=>`<li${row(x)}><time>${fmt(x.start)}</time><span>${esc(x.v.t)}<em>${x.v.g?esc(x.v.g)+" · ":""}${esc(x.v.src)}</em></span><small>${x.v.sec?LX_FMT.dur(x.v.sec):""}</small>${PICK_ICON}</li>`).join("")}</ol>`:"")+`</article>`}
function pickFromMix(el){const id=el.dataset.mix; if(!latestItems().some(v=>v.id===id)) return; appHaptic("select"); playMix(id); closeAbout(); scrollTo({top:0,behavior:smooth()})}

// The guide marks the channel you're on; tuning moves the mark without redrawing the guide
function markGuide(){document.querySelectorAll("#guide [data-ch]").forEach(r=>{const on=+r.dataset.ch===cur; r.classList.toggle("gcur",on); on?r.setAttribute("aria-current","true"):r.removeAttribute("aria-current");
  const w=r.querySelector(".lwatch"); if(w) w.textContent=on?"Watching":"Watch"})}
// Tuning from the guide: if the TV has scrolled out of sight (a phone, far down the list), it comes back into view
function watchFromGuide(i){if(i!==cur) tune(i); const r=$("screen").getBoundingClientRect(); if(r.bottom<80||r.top>innerHeight-80) $("main-tv").scrollIntoView({behavior:smooth(),block:"start"})}
function cardClick(e){const root=e.currentTarget, mx=e.target.closest("[data-mix]"); if(mx) return pickFromMix(mx); // a video of Latest Mix's programme (the phone app's guide): now
  const fsb=e.target.closest(".lstart"); if(fsb) return startFromGuide(+fsb.dataset.i);
  const w=e.target.closest(".lwatch,.lhead"), m=e.target.closest(".lmore"), d=e.target.closest(".ldmore");
  if(w) return watchFromGuide(+w.dataset.i);
  if(d){const id=d.dataset.d; gDescOpen.has(id)?gDescOpen.delete(id):gDescOpen.add(id); fillDesc(id); const n=root.querySelector(`.ldmore[data-d="${id}"]`); if(n) n.focus({preventScroll:true}); return}
  if(!m) return;
  const k=m.dataset.k, row=m.closest(".lrow"), now=tvNow();
  if(!row){gOpenNow.has(k)?gOpenNow.delete(k):gOpenNow.add(k); renderNowCard()} // the panel under the TV
  else {const i=+row.dataset.ch; gOpen.has(k)?gOpen.delete(k):gOpen.add(k); row.outerHTML=listRow(CHANNELS[i],i,gAt||now,now)}
  root.querySelector(`.lmore[data-k="${k}"]`).focus({preventScroll:true})}
$("glist").addEventListener("click",cardClick);
$("nowPanel").addEventListener("click",cardClick);
$("glist").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("[data-mix]")){e.preventDefault(); e.stopPropagation(); pickFromMix(e.target)}}); // Latest Mix's rows are buttons to the keyboard too
// The channel list at the foot of the page links each channel's own page (for search engines, and to open in a new tab);
// a plain click there tunes in place like the guide's Watch, without loading the page again and its intro (by request)
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest('.directory a[href^="/"],.uses a[href^="/"],.for-intro a[href^="/"]');
  if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return;
  const i=chFind(a.getAttribute("href").split("/")[1]); if(i<0) return; // an unknown channel: let the link load
  e.preventDefault(); watchFromGuide(i)});
$("gtimes").addEventListener("click",e=>{const b=e.target.closest(".gt"); if(!b) return; gAt=+b.dataset.t; markTimes(); renderList(tvNow())});
// Each minute: what's on now moves on, and an hour that has come round drops off the buttons
function guideTick(){if(guideBuilt) renderGuide(); renderNowCard()}

// A channel counts as watched after 10 s on it, so flicking past doesn't inflate it
let watchTimer=0;
function countChannel(){clearTimeout(watchTimer); const c=CHANNELS[cur], count=()=>{ // during a video made for kids it waits for the next one
    if(typeof uncounted==="function"&&uncounted()){watchTimer=setTimeout(count,30e3); return} track("ch-"+String(c.n).padStart(2,"0")+"-"+c.key,c.n+" · "+c.name)};
  watchTimer=setTimeout(count,10e3)}
let lastCh=null; // the channel before this one, for the TV app remote's last-channel key
function tune(i){tuneFlip=false; held=handPaused=false; const to=(i+CHANNELS.length)%CHANNELS.length;
  if(startOver&&to!==cur){if(startOver.ch===cur&&soOn()) startOver.leftAt=Date.now(); // leaving its From start: kept 2 minutes
    else if(startOver.ch===to){if(soFor(to)){delete startOver.leftAt; startOver.at=Date.now()} else startOver=null}} // back in time: it carries on
  if(TV_APP&&to!==cur) lastCh=cur; if(to!==cur) appHaptic("tune"); cur=to; radioFor(cur); fxFor(cur); fillPicture();
  countChannel(); browse=cur; clearDigits(); markGuide();
  showAddress(); aboutChannel();
  playingKey=null; tick(); showBanner(); if($("screen").classList.contains("strip-on")) renderStrip(); knobs(); vfd();
  if(typeof dialTo==="function") dialTo(cur)} // the channel record under the TV turns to it (js/dial.js)
let digits="", digitTimer=0;
function typeDigit(d){digits+=d; clearTimeout(digitTimer); showDigits(); // "1" then "2" = channel 12; waits a moment for a second digit
  if(digits.length>=2||+digits*10>CHANNELS[CHANNELS.length-1].n){tuneNumber(+digits);digits=""}
  else digitTimer=setTimeout(()=>{tuneNumber(+digits);digits=""},900)}
function tuneNumber(n){numpad(false); const i=CHANNELS.findIndex(c=>c.n===n); if(i>=0){tune(i); if(retro) osdChannel(cur)}}
addEventListener("keydown",e=>{
  if(e.target.closest&&e.target.closest("input,select,textarea"))return;
  if($("help").open)return; // while Help is open, keys are for it (Esc closes it)
  if(!started)return; // the ident plays through (a key during it only lets the sound in)
  if(latestKey(e)) return; // Latest Mix: Enter opens the carousel of the mix
  if(isFull()&&fsKey(e)) return;
  // Like the TV remote: left/right change channel, up/down set the volume; in retro each shows the set's own readout,
  // exactly as turning the Channel or Volume knob does (setVol shows the volume itself)
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault(); tune(cur+(e.key==="ArrowRight"?1:-1)); if(retro) osdChannel(cur)}
  else if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault(); setVol((muted?0:vlev())+(e.key==="ArrowUp"?5:-5))}
  else if(/^[0-9]$/.test(e.key)) typeDigit(e.key);
  else if(e.key==="m"||e.key==="M"){toggleSound(); if(retro) osdVolume()} // as the set's Mute key
  else if((e.key===" "||e.key==="k"||e.key==="K")&&!(e.target.closest&&e.target.closest("button,a"))){e.preventDefault(); togglePause()}
  else if(e.key==="f"||e.key==="F") toggleFullscreen();
  else if(e.key==="r"||e.key==="R"){setRetro(!retro); if(retro) track("retro-on","Retro mode on")}
  else if(e.key==="a"||e.key==="A") setRadio(!radio)
  else if(e.key==="b"||e.key==="B") toggleStart()
  else if((e.key==="c"||e.key==="C")&&!isFull()){setGuideOpen(true); $("guide").scrollIntoView({behavior:smooth(),block:"start"})} // the channels are in the guide
  else if(e.key==="h"||e.key==="H"||e.key==="?") openHelp();
  else if(e.key==="Escape"&&$("room").classList.contains("pseudo-fs")) toggleFullscreen();
});

/* ---------- Intro static: covers the blank screen while a channel tunes in or buffers ---------- */
const noise=$("noise"), nctx=noise.getContext("2d"), nimg=nctx.createImageData(noise.width,noise.height);
const stillNoise=matchMedia("(prefers-reduced-motion: reduce)").matches;
let staticOn=false, staticSince=0, staticRAF=0;
// The snow always moves: every frame, or ~8 frames a second under Reduce Motion (common on iPhones, where a single
// still frame looked frozen). Its contrast is in the pixels, not a CSS filter, which iOS Safari can fail to repaint.
let noiseAt=0;
function drawNoise(ts){
  if(staticOn) staticRAF=requestAnimationFrame(drawNoise);
  if(stillNoise&&ts&&ts-noiseAt<120) return; noiseAt=ts||0;
  if(NOISE.length<12) NOISE.push(noiseFrame()); // one more frame each time, the first time static shows
  nctx.putImageData(NOISE[noiseI++%NOISE.length],0,0);
}
// The static's snow: twelve frames made once, with a fast generator writing a whole pixel at a time, then shown in turn
// (a phone drew 90,000 random numbers on every frame while a channel tuned in, the busiest seconds of start-up)
const NOISE=[]; let noiseI=0, noiseSeed=0x9e3779b9;
function noiseFrame(){const img=nctx.createImageData(nimg.width,nimg.height), px=new Uint32Array(img.data.buffer); let x=noiseSeed;
  for(let i=0;i<px.length;i++){x^=x<<13; x^=x>>>17; x^=x<<5; const v=50+(x>>>0)%200; px[i]=(0xff000000|v<<16|v<<8|v)>>>0} // grey 50-249, opaque
  noiseSeed=x; return img}
// On the TV the snow is never drawn from here. The app's WebView runs YouTube's player on this page's own thread, and on a
// Fire Stick a channel change held that thread for about 3.5 s, so the snow fell to 12-17 frames a second right when it
// shows ("the glitch in fire tv is not smooth like website", 29 Nov 2026). Instead, eight frames are drawn once, and the
// compositor shows them in turn (opacity in steps, see .nz in styles.css). It keeps its own time however busy the page is.
// Under Reduce Motion the drawn snow stays, at its slow pace.
const NZ=APP&&!stillNoise; let nzBuilt=false;
function nzBuild(){if(nzBuilt) return; nzBuilt=true; const box=document.createElement("div"); box.className="nz";
  for(let i=0;i<8;i++){const c=document.createElement("canvas"); c.width=noise.width; c.height=noise.height;
    c.getContext("2d").putImageData(noiseFrame(),0,0); c.style.animationDelay=-i*20+"ms"; box.appendChild(c)} // 20 ms each, one at a time
  noise.style.display="none"; noise.after(box)}
// TV app 1.7's opening ends on the static (by request, 29 Nov 2026: "the circular exposition will expose the glitch first
// ... the glitch will then switch over to actual glitch and video will emerge from that once it is ready"). As its iris
// starts to open the app asks for the page's own static under the clip (ogtv.introGlitch), so the hand-over at the
// clip's end is static to static. The static is held there until a moment after the hand-over (glitchHold: a picture
// that came up meanwhile waits, glitchHide), so the channel always comes up out of the static; at most 6 s if the app
// never hands over.
let glitchHold=false, glitchHide=false, glitchCap=0, glitchPainted=false, soundWithPicture=false;
function glitchGo(){clearTimeout(glitchCap); if(!glitchHold) return; glitchHold=false;
  if(glitchHide||(MODE==="yt"&&player&&player.getPlayerState&&player.getPlayerState()===1)){glitchHide=false; hideStatic()}} // the picture is playing: up it comes
function showStatic(){staticSince=Date.now(); updateStaticInfo(); if(staticOn)return; staticOn=true; $("static").hidden=false; $("screen").classList.add("glitch-fx"); staticSound.start();
  const id=$("ident"); id.style.animation="none"; void id.offsetWidth; id.style.animation=""; if(NZ) nzBuild(); else drawNoise()}
// The channel panel, over the static while tuning in: retro's own green VFD readout, or in the plain look the same
// panel full screen already shows (minimized plain has none otherwise). Full screen plain gets it from the real
// banner on every tune() already, so this element only needs to cover minimized plain. Kept current on every call
// so a channel switch mid-static still shows the channel you're tuning to, not the one you left.
// tuneFlip: YouTube refused what this tune-in was going to play, so the static names no song (just "Tuning in") until one
// actually plays, rather than flicking through the ones tried
let tuneFlip=false;
function updateStaticInfo(){const ch=CHANNELS[cur], s=onNow(), nx=upNext(), flip=tuneFlip||s.pending; // pending: its videos are on their way
  if(retro) $("staticInfo").textContent=flip?"TUNING IN":onAir(s).toUpperCase(); // the channel itself already shows on the VFD panel -- no need to repeat it here
  else if(!isFull()){const el=$("staticInfoPlain"), h=`<span class="bn-n">${ch.n}</span><div class="bn-body"><span class="bn-name">${esc(ch.name)}<em>${esc(ch.en)}</em></span>
    <span class="bn-title">${flip?"Tuning in…":(s.live?LIVEDOT:"")+esc(onAir(s))}</span>
    <span class="bn-meta">${flip?"":(s.live?"Live now":fmt(s.start)+" – "+fmt(s.end))+(nx&&!nx.pending?" · "+nextWord()+": "+esc(nx.v.t):"")}</span></div>`;
    if(el._h!==h){el._h=h; el.innerHTML=h}}} // rewritten only when it changes
function hideStatic(){if(glitchHold){glitchHide=true; return} // keep it up at least 1.2s so the logo finishes resolving
  const wait=Math.max(0,1200-(Date.now()-staticSince));
  setTimeout(()=>{if(!staticOn||Date.now()-staticSince<1200)return; staticOn=false; cancelAnimationFrame(staticRAF); $("static").hidden=true; $("screen").classList.remove("glitch-fx"); staticSound.stop();
    if(soundWithPicture){soundWithPicture=false; if(MODE==="yt"&&player&&!muted) player.setVolume(vol)} // the first start in the TV app: the sound arrives with the picture
    if(panelDue) waitSteady()},wait)} // the panel under the TV and the record, once the picture has settled

// The sound button on the picture is an icon (by request): a speaker with waves while the sound is on (press to mute), crossed
// out while it is off (press for sound); its words stay as its name for screen readers and its tooltip
const SPEAKER='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 9.6h2.6l3.6-3v10.8l-3.6-3H4.8z"/>';
function soundBtn(off){const b=$("sound"), say=off?"Turn sound on":"Mute";
  b.innerHTML=SPEAKER+(off?'<path d="M15.6 10.1l3.8 3.8M19.4 10.1l-3.8 3.8"/></svg>':'<path d="M14.8 9.3a3.8 3.8 0 0 1 0 5.4"/><path d="M17.4 6.9a7.2 7.2 0 0 1 0 10.2"/></svg>');
  b.setAttribute("aria-label",say); b.title=say+" (M)"}
/* ---------- Player: YouTube IFrame API when hosted; link-out card when embedding is blocked ---------- */
let MODE="loading", player=null, playingKey=null, playingId=null, playingEnd=0, ended=false, muted=true, skips=0, bufTimer=0;
const slotKey=(ch,s)=>s.live?ch.key+s.v.id:ch.key+s.start+s.v.id; // a live stream keeps playing across hour blocks
let ytApi=false; // YouTube's player API is here
// YouTube's player script (fetched early: index.html preloads it). The screen never links out to YouTube (by request,
// 29 Nov 2026): however long it takes, the static's glitch covers the screen until a picture plays. A failed fetch (no
// connection, a dropped one) is tried again after 3, 6, 9... s (at most every 30 s), and at once when the connection is back.
let ytTries=0, ytTimer=0, ytFailed=false;
function loadYT(){clearTimeout(ytTimer); if(ytApi) return; ytFailed=false; const n=++ytTries;
  const old=document.getElementById("www-widgetapi-script"); if(old) old.remove();
  if(window.YT&&!window.YT.Player) window.YT.loading=0; // the try before got half way: YouTube's loader runs again
  const s=document.createElement("script"); s.src="https://www.youtube.com/iframe_api";
  const fail=()=>{if(n!==ytTries||ytApi) return; ytFailed=true; s.remove(); if(navigator.onLine) ytTimer=setTimeout(loadYT,Math.min(30e3,3e3*n));
    restGo()}; // no picture can come for now (YouTube is blocked or the connection is down): the rest needn't wait for it
  s.onerror=fail; s.onload=()=>{const w=document.getElementById("www-widgetapi-script"); if(w) w.addEventListener("error",fail)}; // its second half can fail too
  document.head.appendChild(s)}
addEventListener("online",()=>{if(!ytApi&&ytFailed) loadYT()});
// The rest (the record's covers, then the other channels' lists: js/dial.js, js/data.js) come after the picture, once it has a
// little in hand (8 s loaded ahead, or 12 s after it started), so on a slow connection they don't make it stall just as it starts
let restDone=false, restLooking=false;
function restGo(){if(restDone) return; restDone=true; setArt(); if(DATA) DATA.go(); if(typeof dialGo==="function") dialGo()}
function restWhenSteady(){if(restDone||restLooking) return; restLooking=true; const t0=Date.now();
  const look=()=>{if(restDone) return; if(APP&&(!started||staticOn||Date.now()-startedAt<4e3)){setTimeout(look,1000); return} // the TV and phone apps: not under its opening or just as the picture comes out of the static
    let ahead=99; try{const d=player.getDuration(), f=player.getVideoLoadedFraction(), t=player.getCurrentTime(); if(d>0&&!onNow().live) ahead=d*f-t}catch(e){}
    if(ahead>=8||Date.now()-t0>12e3) restGo(); else setTimeout(look,1000)};
  look()}
// The retro set's 3D parts (img/set; css/styles.css, "The retro set in 3D"; by request, 19 Dec 2026), about 160 KB: never in the video's way. The
// drawn set stands in, in the same proportions, until every part it needs is here; if one doesn't come, it stays and the next call tries
// again. Called with the rest (restGo: the picture is playing, with some in hand), when retro is turned on, and before that only when
// nothing is waiting on the connection: on a first visit while the Terms are being read, or when this browser still has the parts.
// Not in the TV app: laying things over its video has cost it the picture before
const SET_V=1, SET_ALL=["bezel","vfd","knob-base","knob-turn","knob-cap","key","key-down","brand","led-on"], SET_WIDE=["cabinet","panel"], SET_TALL=["cabinet-tall","panel-under"];
let set3d=false, setBusy=false;
const setUrl=n=>"/img/set/"+n+".webp?v="+SET_V, setPart=n=>{const i=new Image(); i.fetchPriority="low"; i.src=setUrl(n); return i.decode()};
const setParts=()=>[...SET_ALL,...(matchMedia("(max-width:640px)").matches&&!$("room").classList.contains("pseudo-fs")&&!document.fullscreenElement?SET_TALL:SET_WIDE)];
function setArt(){if(set3d||setBusy||TV_APP||!retro||!(window.CSS&&CSS.supports("width","1cqw"))) return; setBusy=true;
  Promise.all(setParts().map(setPart)).then(()=>{set3d=true; document.documentElement.classList.add("set3d");
    const rest=()=>{if(!restDone){setTimeout(rest,3000); return} [...SET_WIDE,...SET_TALL,"key-red","led-off"].forEach(n=>setPart(n).catch(()=>{}))}; setTimeout(rest,3000)}) // what another shape or a press will want, when the picture can spare it
  .catch(()=>{setBusy=false})}
function setArtEarly(){if(TV_APP||!retro) return; const c=navigator.connection||{}, slow=c.saveData||/2g|3g/.test(c.effectiveType||"");
  if(needConsent){if(!slow) setArt(); return}
  fetch(setUrl("bezel"),{cache:"only-if-cached",mode:"same-origin"}).then(r=>{if(r.ok) setArt()},()=>{})} // here from the last visit (the parts come together): no download to speak of
// Shared by the player's first creation and every later recreation (see recreatePlayer): the ongoing playback events
// don't depend on how the player came to exist, only onReady differs (the first video has its own sound-permission
// dance; a recreated one just carries over the current volume).
const playerEvents={
  onStateChange:e=>{const S=YT.PlayerState; dbg("video: "+({"-1":"unstarted",0:"ended",1:"playing",2:"paused",3:"buffering",5:"cued"}[e.data]||e.data));
    clearTimeout(bufTimer); clearTimeout(stallTimer);
    if(held){if(e.data===S.PLAYING) playHeld(); return} // paused past the programme's end: a media button that reached the old video plays what is on now
    if(e.data===S.PLAYING&&picturePlaying()) handPaused=false; // whatever started it
    if(e.data===S.PLAYING){if(ended&&!handing&&atRealEnd()===false){ended=false; gapHushed=false; interlude.stop(); $("card").hidden=true} hidePauseScreen(); rejoin();remote.playing();$("set").classList.remove("idle");hideStatic(); if(subsFor!==playingId){subsFor=playingId; applySubs()} videoUp=true; restWhenSteady(); openIris(); tvGo(); if(APP&&NATIVE_INTRO) introReady(); fadeCard(); keepAwake(true); skips=0; retries=0} // captions once per video, not on every resume
    else if(e.data===S.BUFFERING){if(APP&&NATIVE_INTRO&&!started) introReady(); // the app's opening can end now: its last 6 s or so (on a Fire Stick) and YouTube's last seconds of loading go together
      if(started&&!handing&&Date.now()-resumedAt>6e3&&!(APP&&Date.now()-startedAt<8e3)) bufTimer=setTimeout(showStatic,800); // TV app: no static (with its own OGTV) for a stall just after the intro // no static while a resume catches up // a brief stall shows no static; the ident covers loading
      stallAfter(25e3)} // stuck loading (a weak or dropped connection): try again -- but not while the video is still coming in
    else if(e.data===S.UNSTARTED||e.data===S.CUED) stallAfter(12e3,()=>!needTap,"unstarted") // ready but never started (YouTube sometimes ignores the play): try the programme again -- unless the browser blocked autoplay and the picture is waiting for the viewer's tap
    else if(e.data===S.PAUSED){keepAwake(false); pausedAt=Date.now(); remote.paused(); $("set").classList.add("idle"); if(!ended&&!staticOn&&!onNow().menu) showPauseScreen()} // a backstop for pauses that don't go through pauseNow() (media keys, Bluetooth); never while static is covering a tune-in, so the two overlays can't clash
    else if(e.data===S.ENDED){if(!atRealEnd()) return; if(pickOn()){nextInMix(); return} if(soOn()){goLive(); return} if(slotAt(CHANNELS[cur],tvNow()).live) skip(); else if(tvNow()>=playingEnd-1000){playingKey=null; tick()} else {ended=true;hideStatic();showCard();keepAwake(false);try{player.mute()}catch(e){}}}},
  onError:e=>skip(e.data), onAutoplayBlocked:()=>soundRefused()};
// Runs once YouTube's script is in, however late (the static covers the screen until then)
window.onYouTubeIframeAPIReady=()=>{ytApi=true; firstPlayer()};
let firstTimer=0, firstTries=0;
// The first player is made once the API is here and the channel's videos are in (js/data.js: until then it is tuning in;
// their arrival, ogtv-data below, calls this again)
function firstPlayer(){if(!ytApi||player||pendingPlayer) return;
  const s=onNow(); if(s.pending||s.menu) return; const firstKey=pickOn()?"pick|"+lxPick.n:slotKey(CHANNELS[cur],s);
  const p=player=new YT.Player("yt",{videoId:s.v.id,playerVars:{autoplay:1,mute:1,controls:0,rel:0,playsinline:1,disablekb:1,iv_load_policy:3,...(s.live?{}:{start:Math.floor((tvNow()-s.start)/1000)})},
    events:{...playerEvents, onReady:()=>{if(player!==p) return; MODE="yt"; if(APP&&NATIVE_INTRO&&!started) introReady(); if(muted&&primed&&!started){player.setVolume(0);player.unMute(); if(APP) player.setVolume(0)} // sound allowed: open it silently, it fades up after the ident. introReady: the player is in and fetching the programme, so the app's opening can end (a first buffering began before this, on a Fire Stick, and came with no event)
              else {player.setVolume(vol);muted?player.mute():player.unMute()}
              player.playVideo();if(!muted)checkSound();$("sound").hidden=false;
              playingKey=firstKey;tick(); // reloads only if the programme changed while loading
              $("modeNote").textContent=""}}}); // no line under the TV while it plays (by request)
  // Never ready: the static stays up; while YouTube's frame is still arriving it is waited for, and only one that has loaded
  // and still isn't ready (stuck) is made again, checked after 20, 40, then every 60 s
  watchFrame(); clearTimeout(firstTimer);
  const check=()=>{firstTimer=setTimeout(()=>{if(MODE!=="loading"||player!==p) return; if(frameArriving()) return check(); dbg("player never ready: made again");
    try{p.destroy()}catch(e){} player=null; const fresh=document.createElement("div"); fresh.id="yt"; $("yt").replaceWith(fresh); firstPlayer()},Math.min(60e3,20e3*++firstTries))};
  check();
};
// A fresh YT.Player, used for every channel/programme switch instead of loadVideoById: on a browser that reports no
// hover, YouTube answers loadVideoById on an existing player by showing its own touch-style chrome (a title bar, a
// large centre pause icon, a "More videos" panel) -- persistently, not just briefly -- which OGTV has no way to
// reach into YouTube's iframe and hide (unlike the TV app's native WebView, no website is ever allowed to). A newly
// created embed doesn't trigger it: confirmed by repeatedly destroying and recreating the player across channel
// switches and finding the picture clean every time, where loadVideoById reliably showed the chrome every time.
// Until the new embed is ready its API methods don't exist, so it waits as pendingPlayer with `player` null: every
// "MODE!=="yt"||!player" guard then skips it (a key, knob or sound check in that second does nothing rather than throw).
let pendingPlayer=null;
// A browser that wants a tap on YouTube's own player before it allows sound (Brave, the in-app browsers of X,
// Instagram, WhatsApp...) would want it again from every new player: once it refuses, channels switch inside the
// same player instead (loadVideoById), so that one tap keeps the sound on every channel -- at the cost of YouTube's own
// controls showing after a switch on touch screens, which a new player avoids.
let keepPlayer=false;
// A programme that changed while the page was hidden went on in the old player (see tick): on a touch screen it is renewed
// once the page is seen again (renewDue). A stall in a hidden page is tried again when the page is seen (replayOnReturn).
let renewDue=false, replayOnReturn=false;
const HOVER=matchMedia("(hover: hover)").matches; // a mouse or trackpad: loadVideoById shows no touch chrome
function recreatePlayer(s,at=chNow()){renewDue=false;
  for(const p of [player,pendingPlayer]) if(p) try{p.destroy()}catch(e){}
  player=null;
  const fresh=document.createElement("div"); fresh.id="yt"; $("yt").replaceWith(fresh);
  const p=pendingPlayer=new YT.Player("yt",{videoId:s.v.id,playerVars:{autoplay:1,mute:1,controls:0,rel:0,playsinline:1,disablekb:1,iv_load_policy:3,...(s.live?{}:{start:Math.max(0,Math.floor((at-s.start)/1000))})},
    events:{...playerEvents, onReady:()=>{if(p!==pendingPlayer)return; player=p; pendingPlayer=null;
      player.setVolume(vol); muted?player.mute():player.unMute(); player.playVideo(); if(!muted)checkSound(); $("sound").hidden=false}}});
  watchFrame(); clearTimeout(stallTimer);
  const never=()=>{stallTimer=setTimeout(()=>{if(frameArriving()) return never(); if(!needTap) skip("stall")},15e3*(1+retries))}; never(); // never even ready (the embed didn't load): try again, allowing longer each time, and never while YouTube's frame is still arriving on a slow connection; its first state change takes over
}
// YouTube's frame for a new player: its page and scripts are large and can take a minute on a weak connection. A player isn't
// given up on while its frame is still arriving (no load event yet), only once it has loaded and still isn't ready, or after 90 s
function watchFrame(){const fr=$("yt"); if(fr&&fr.tagName==="IFRAME"&&!fr._at){fr._at=Date.now(); fr.addEventListener("load",()=>{fr._loaded=true},{once:true})}}
function frameArriving(){watchFrame(); const fr=$("yt"); return !!fr&&fr.tagName==="IFRAME"&&!fr._loaded&&Date.now()-fr._at<90e3&&navigator.onLine}
// While a channel is playing the screen stays on (Screen Wake Lock), so a phone or laptop doesn't dim and lock
// mid-programme; it is let go when playback stops. Browsers drop the lock when the tab is hidden, so it is
// taken again on return. Browsers without Wake Lock simply behave as before.
let wakeLock=null, wantAwake=false;
// Pause and play: from the page (Space or K), a TV remote, the phone's or a Bluetooth speaker's play/pause button or
// the lock screen, which all reach the video. Play is instant: it carries on exactly where it paused (seeking to the
// channel's moment made the video reload for a second or two); the channel catches up at the next programme change.
let pausedAt=0, resumedAt=0, subsFor=null;
// Paused past a programme's end (by report, 19 Dec 2026: the next one "starts abruptly, instead, it should keep the next programme at
// pause and the next audio should be heard only if someone plays that"): the channel moves on in silence (held). The programme now on
// waits, paused, on a card with its name, nothing loaded, as does the one after it, until play joins it at the channel's moment
let held=false, awayPaused=false; // awayPaused: it was paused already when the app was left (ogtv.pause, ogtv.resume)
// handPaused: paused here by the viewer, so nothing the page does by itself plays it: not the check that the browser allows sound,
// which took a pause in a programme's first second for a refusal, muted it and played on. soundDue: that check, put off until play
let handPaused=false, soundDue=false;
// Paused, and to stay so: by hand or a media button, also in Coming up next; not a pause at a video's own end (YouTube can send one
// just before "ended"), nor a browser waiting for the viewer's first tap
function tvPaused(){if(held) return true; if(!started||MODE!=="yt"||!player) return false; if(ended) return gapHushed; if(handPaused) return true; if(needTap) return false;
  try{return !!pausedAt&&player.getPlayerState()===YT.PlayerState.PAUSED&&!(atRealEnd()&&Date.now()-pausedAt<1500)}catch(e){return false}}
function holdPaused(s){const card=$("card"); held=true; handing=false; pausedAt=pausedAt||Date.now(); hidePauseScreen(); if(staticOn) hideStatic(); if(panelDue) revealPanel(); // nothing is tuning in: the panel and the record show what waits
  try{player.mute()}catch(e){} // a button that reaches YouTube's player directly plays the old video for a moment before onStateChange takes over: never heard
  clearTimeout(bannerTimer); $("screen").classList.remove("banner-on"); $("set").classList.add("idle");
  card.className="card interlude held"; card.hidden=false;
  card.innerHTML=`<span class="kicker">Paused</span><h2>${esc(onAir(s))}</h2><p>${esc(s.live?"Live now":catLabel(s.v.cat)+" · "+langName(s.v)+" · on since "+fmt(s.start))}</p>`; remote.paused()}
function playHeld(){held=handPaused=soundDue=false; rejoin(); const k=$("card").querySelector(".kicker"); if(k) k.textContent="Now playing"; // the card stays up until the picture plays, then fades (handOver)
  playingKey="held"; tick()}
// YouTube's ENDED counts only when it's this programme's video, at its end (not a stale one from the video before)
// Live streams are never seeked: YouTube starts them at the live moment, and a live stream's getDuration() here can run an
// hour ahead of the real edge (the same ABP stream, same moment: OGTV's player said 20985 s, a plain one 17305 s, both
// playing at 17390 s). Seeking to that "edge" (v275) put the player past the broadcast and Just News kept buffering
function atRealEnd(){try{const v=player.getVideoData&&player.getVideoData().video_id, d=player.getDuration(), t=player.getCurrentTime();
  return !(v&&playingId&&v!==playingId)&&!(d>0&&d-t>3)}catch(e){return true}}
function rejoin(){if(!pausedAt)return; pausedAt=0; resumedAt=Date.now()} // resumed: no static while it picks up
// Between programmes (Coming up next) pause hushes the jingle and play brings it back for the rest of the gap.
let gapHushed=false;
function tvPlaying(){try{if(MODE!=="yt"||!player||held)return false; if(ended)return !gapHushed;
  const st=player.getPlayerState(); return st===YT.PlayerState.PLAYING||st===YT.PlayerState.BUFFERING}catch(e){return false}}
// Pausing mid-programme: a flat dark wash goes over the picture the instant the real pauseVideo() call goes out,
// click-through so every way of resuming still works, and comes off the instant play resumes. The ended/interstitial
// gap already has its own card.
function showPauseScreen(){$("pauseScreen").hidden=false}
function hidePauseScreen(){$("pauseScreen").hidden=true}
function pauseNow(){if(MODE!=="yt"||!player||held)return; interlude.stop(); if(ended){gapHushed=true; remote.paused()} else {handPaused=true; clearTimeout(stallTimer); clearTimeout(bufTimer); player.pauseVideo(); pausedAt=Date.now(); showPauseScreen()}}
function playNow(){if(MODE!=="yt"||!player)return; if(held){playHeld(); return}
  if(ended){if(gapHushed){gapHushed=false; const s=slotAt(CHANNELS[cur],tvNow()); interlude.start((s.end-tvNow())/1000); remote.playing()} return}
  const wasPaused=pausedAt; hidePauseScreen(); rejoin(); handPaused=false;
  // a live stream picks up at the live moment, not where it was paused (by request): loaded again, YouTube starts it there
  if(wasPaused&&Date.now()-wasPaused>3000&&playingId&&slotAt(CHANNELS[cur],tvNow()).live){try{player.loadVideoById({videoId:playingId}); return}catch(e){}}
  player.playVideo(); if(soundDue){soundDue=false; if(!muted) checkSound()}}
function togglePause(){tvPlaying()?pauseNow():playNow()}
// ?debug: an on-screen log of the player and the media buttons, for tracking down device-specific trouble
const dbg=/[?&]debug\b/.test(location.search)?(()=>{const box=document.createElement("pre"), lines=[], t0=Date.now();
  box.style.cssText="position:fixed;left:6px;bottom:6px;z-index:999;max-width:94vw;margin:0;padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.82);color:#7fffa0;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none;text-transform:none;letter-spacing:0";
  document.body.append(box); document.addEventListener("visibilitychange",()=>log("page "+document.visibilityState));
  function log(m){lines.push(((Date.now()-t0)/1000).toFixed(1)+"s "+m); if(lines.length>16) lines.shift(); box.textContent=lines.join("\n")}
  log(navigator.userAgent.replace(/^Mozilla\/5\.0 /,"").slice(0,90)); return log})():()=>{};
// The phone's media buttons (Bluetooth speakers and headphones, the media notification, the lock screen).
// On computers and iPhones they go to YouTube's own player, which sets its own play and pause handlers; that works.
// On Android, Chrome lets go of a paused video's media session after a few seconds, so a speaker's play then went
// nowhere. So on Android OGTV holds the session itself: a silent 30 s track keeps playing for as long as the TV is on,
// paused or not (a track that paused along with the video was dropped too), the page tells Android whether the channel
// is playing or paused, and the buttons are answered here. The track can only start after the viewer has touched the
// page (a touch on the video counts); after 15 minutes paused it stops, and the TV is off.
const remote=(()=>{
  const ms=navigator.mediaSession;
  if(PHONE_APP) return {playing(){appState()},paused(){appState()},meta(){setTimeout(appState,0)}}; // the phone app's own media session has the buttons (one owner): it is told what plays
  if(!ms||TV_APP||!/Android/.test(navigator.userAgent)) return {playing(){},paused(){},meta(){}};
  const el=new Audio("/audio/silence.mp3?v=2"); el.loop=true; el.preload="auto"; el.setAttribute("playsinline","");
  let offTimer=0;
  function on(){clearTimeout(offTimer); if(el.paused) el.play().then(()=>dbg("track on")).catch(e=>dbg("track refused: "+e.name))}
  function state(st){ms.playbackState=st; dbg("session "+st);
    if(st==="paused") offTimer=setTimeout(()=>{el.pause(); dbg("track off: paused 15 min")},15*60e3)}
  const act=(k,fn)=>{try{ms.setActionHandler(k,fn)}catch(e){}};
  // While the track plays Chrome reports the session as playing even when the channel is paused, so a speaker's single
  // play/pause button can arrive as "pause" both ways: pause toggles, and play only ever plays.
  act("play",()=>{dbg("button: play (tv "+(tvPlaying()?"playing":"paused")+")"); on(); if(!tvPlaying()) playNow()});
  act("pause",()=>{dbg("button: pause (tv "+(tvPlaying()?"playing":"paused")+")"); on(); togglePause()});
  act("stop",()=>{dbg("button: stop"); clearTimeout(offTimer); ms.playbackState="paused"; el.pause(); pauseNow()});
  act("nexttrack",()=>{dbg("button: next"); tune(cur+1)}); act("previoustrack",()=>{dbg("button: previous"); tune(cur-1)});
  ["seekbackward","seekforward","seekto"].forEach(k=>act(k,null)); // live TV: no seeking
  ["touchend","click","keydown"].forEach(ev=>addEventListener(ev,on,true)); // the first touch lets the track start
  function meta(title,channel){try{ms.metadata=new MediaMetadata({title,artist:channel,album:"OGTV",
    artwork:[{src:"/img/apple-touch-icon.png",sizes:"180x180",type:"image/png"}]})}catch(e){}}
  return {playing(){on(); state("playing")},paused(){on(); state("paused")},meta}; // the track keeps playing either way
})();
async function keepAwake(on){wantAwake=on;
  try{if(on&&!wakeLock&&navigator.wakeLock&&document.visibilityState==="visible"){wakeLock=await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release",()=>{wakeLock=null})}
      else if(!on&&wakeLock){const l=wakeLock; wakeLock=null; await l.release()}}catch(e){wakeLock=null}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&wantAwake) keepAwake(true)});
// Why a video failed decides what happens next. Removed or not embeddable (YouTube 100, 101, 150): it is dropped
// from this browser's schedule and the next one starts. Anything else (a stall, a player hiccup) usually passes, so
// the same programme is tried again at the current moment after 5 s, 15 s and 60 s before it counts as broken.
// Offline, nothing is dropped: the programme picks up again when the connection is back.
const GONE=[100,101,150], RETRY=[5e3,15e3,60e3];
let retries=0, retryTimer=0, stallTimer=0;
// A stall is only a stall if nothing is arriving: on a slow connection the video keeps loading (its loaded share grows), so
// the wait starts over rather than throwing away what has come and starting the programme again (the static stays meanwhile)
const loadedNow=()=>{try{return player.getVideoLoadedFraction()||0}catch(e){return 0}};
function stallAfter(ms,still,code="stall"){clearTimeout(stallTimer); let was=loadedNow();
  const look=()=>{const f=loadedNow(); if(f>was){was=f; stallTimer=setTimeout(look,ms); return} if(!still||still()) skip(code)};
  stallTimer=setTimeout(look,ms)}
const replay=()=>{clearTimeout(retryTimer); playingKey=null; tick()};
function skip(code){
  clearTimeout(retryTimer); clearTimeout(stallTimer);
  if(!navigator.onLine){showStatic(); return} // the "online" listener below takes over
  track("play-error-"+(code||"ended"),"Video failed to play"+(code?" ("+code+")":""));
  if(code&&!GONE.includes(code)&&retries<(code==="unstarted"?1:RETRY.length)){showStatic(); retryTimer=setTimeout(replay,RETRY[retries++]); return} // one that never starts gets one more try, not three (a members-only video gives no error, it just never starts: 29 Nov 2026)
  if((code==="stall"||code==="unstarted")&&document.hidden){retries=0; replayOnReturn=true; return} // the page can't be seen: no song is dropped for it
  retries=0; if(soOn()){startOver=null; startBtns()} // refused for good: the channel as it is now
  if(pickOn()){if(playingId){markBad(playingId); if(GONE.includes(code)||code==="unstarted"){rememberRefused(playingId); track("refused-"+playingId,"Refused by YouTube ("+code+")")}}
    nextInMix(); return} // one in Latest Mix that won't play: the next, and this one is left out
  // Many failures in a row: something bigger is wrong (a blocker, the network). Say so, and keep trying every minute
  if(++skips>15){track("blocked","Videos not playing at all");ended=true;hideStatic();showCard("Videos aren't playing here"+(code?" (YouTube error "+code+")":"")+". An ad blocker or privacy setting may be stopping YouTube. Trying again every minute.");
    skips=12; retryTimer=setTimeout(replay,60e3); return}
  const wasLive=!!playingId&&Object.values(LIVE).some(l=>l.some(x=>x.id===playingId));
  if(playingId){markBad(playingId); // refused for good: remembered here, and reported so the nightly fetch leaves it out for everyone
    if(GONE.includes(code)||code==="unstarted"){rememberRefused(playingId); track("refused-"+playingId,"Refused by YouTube ("+code+")")}}
  if(panelDue) tuneFlip=true; // still tuning in: the static stops naming songs until one plays
  playingKey=null; tick(); renderGuide();
  if(wasLive) refreshLive(); // a broadcast ended or failed: the next live channel plays now, and the list is re-read for the channel's new stream
}
addEventListener("online",()=>{retries=0; if(MODE==="yt"&&!tvPaused()) replay()}); // paused stays paused; also while a new player is still loading (player null)
// Back in view: a programme that stalled while hidden is tried again; one that changed while hidden on a touch screen gets a
// new player, covered by the static as at any change, unless under two minutes of it are left (the next brings a new one)
document.addEventListener("visibilitychange",()=>{if(document.hidden||MODE!=="yt") return;
  if(replayOnReturn){replayOnReturn=false; renewDue=false; replay(); return}
  if(!renewDue) return; renewDue=false; if(!player||keepPlayer||ended||pausedAt) return;
  let left=Infinity; try{if(!onNow().live){const d=player.getDuration(), t=player.getCurrentTime(); if(d>0) left=(d-t)*1e3}}catch(e){} // a live stream's duration means nothing
  if(left>120e3){playingKey=null; tick()}});
function toggleSound(){if(MODE!=="yt"||!player)return;soundTapped=true;if(muted&&needTap){tapHint();return}muted=!muted;muted?player.mute():player.unMute();
  soundBtn(muted); knobs(); if(muted){interlude.stop(); staticSound.stop()}}
/* Opening ident plays through by itself: OGTV forms, the bloom sounds as the iris opens, then the channel plays and
   its sound fades in. Browsers allow sound only once the visitor has done something (or has used the site before):
   a tap, click or key at any point in the ident lets it in, without skipping; with none the ident is silent and
   the channel starts muted until the first tap or key. */
let startedAt=0, started=false, soundTapped=false, primed=false, introTimer=0, bloomTimer=0, needTap=false; // needTap: sound only after a tap on the picture (soundRefused)
const REDUCED=matchMedia("(prefers-reduced-motion: reduce)").matches;
function start(done){if(started)return; started=true; startedAt=Date.now(); clearTimeout(introTimer); phoneReveal(); setTimeout(guideLater,TV_APP?30e3:600); setTimeout(termsPop,1500); if(!RESUME) track("start","Opened"); // a resume after a reload is the same viewing
  countChannel(); const el=$("start"); if(done===true) el.hidden=true; else {el.classList.add("out"); setTimeout(()=>el.hidden=true,400); bloom()}
  if(!videoUp) showStatic(); // still tuning in: static until the picture comes
  setTimeout(()=>(window.requestIdleCallback||setTimeout)(()=>interlude.warm()),3000); // the interlude's audio engine, made ahead of time
  if(!soundTapped) soundIn(); mixWake()}
function soundIn(){if(!primed)return; // not allowed yet: unmuting would make the browser pause the video; the first tap turns it on
  if(needTap){tapHint(); return}
  if(MODE==="yt"&&player) player.setVolume(0); setSound(true); if(MODE!=="yt"||!player)return; let v=0; // fade up to the viewer's level
  if(APP&&glitchHold){player.setVolume(0); soundWithPicture=true; return} // the app's opening: as on a channel change, the sound comes with the picture (hideStatic), at once
  if(APP){player.setVolume(0); let k=0; // the TV and phone apps: the channel's sound rises gently over about 3 s as the picture takes over, slow at
    // first; counted in steps, not by the clock, so a stall (YouTube keeps a TV's page busy just then) pauses the rise rather than jumping it
    const rise=setInterval(()=>{if(!player){clearInterval(rise); return} k=Math.min(1,k+0.034); player.setVolume(Math.round(vol*k*k)); if(k>=1)clearInterval(rise)},100); return} // the programme changed mid-rise: the new player opens at the viewer's level
  const fade=setInterval(()=>{if(!player){clearInterval(fade); return} v=Math.min(vol,v+vol/10); player.setVolume(v); if(v>=vol)clearInterval(fade)},80)}
// The iris opens onto the channel already playing. Timing follows the animation itself (it can start before this
// script runs): 1.25 s after the V of OGTV settles the logo is complete; if the picture isn't up by then the ident
// holds there (rings still turning) until it is, up to 6 s more. Then the iris opens, the bloom sounds with it,
// and the ident hands over as it finishes.
let videoUp=false, logoDone=false, capped=false, opened=false;
function runIdent(){
  if(REDUCED){setTimeout(()=>{logoDone=capped=true; ask()},1300); return} // OGTV fades in first, then the line of direction
  let formed=false; const formedNow=()=>{if(formed)return; formed=true; logoDone=true; ask(); openIris(); setTimeout(()=>{capped=true; openIris(); tvGo()},TV_APP?20000:7250)}; // the TV app waits longer for its picture: handing over to the static early showed OGTV twice
  document.querySelector(".start .logo-word i:nth-child(3)").addEventListener("animationend",formedNow,{once:true});
  setTimeout(formedNow,6000)} // in case the animation never reports (a hidden tab)
function openIris(){if(opened||started||!logoDone||!pressed||!(videoUp||capped))return;
  opened=true;
  if(!videoUp) showStatic(); // a slow load (capped): the iris is about to open with no picture behind it yet (YouTube's player may not even be here) -- cover with static, never YouTube's own loading frame
  $("start").classList.add("open"); bloomTimer=setTimeout(bloom,100); introTimer=setTimeout(()=>start(true),REDUCED?600:1700)}
// Once OGTV has formed the intro asks for a press of the play button (the TV app goes straight on). The press (the
// button, a tap or click anywhere on the intro, Enter or Space) is the viewer's go-ahead for sound on every device and
// browser: the intro plays out with its music and the channel's sound fades in after it.
let asked=false, pressed=false;
// The Terms of Use and the Privacy Policy, agreed to on the first visit (by request): remembered on this device, asked again
// when TERMS_VERSION changes. The intro is as it was (by request, 23 Nov 2026): play goes straight on, and 1.5 s after the
// TV has opened the two tick boxes come up in a translucent pop-up (termsPop), the channel playing on underneath. It stays on
// top of the screen, fixed (the page doesn't scroll), and nothing in the app can be used, no tap, click or key, until both
// are ticked (by request); then it goes. The TV app, run by a remote, goes on by itself as before.
const TERMS_VERSION="1.0";
const termsAgreed=()=>{try{const t=JSON.parse(localStorage.getItem("ogtv-terms")||"null"); return !!t&&t.v===TERMS_VERSION}catch(e){return false}};
let needConsent=!TV_APP&&!termsAgreed();
const consentOk=()=>$("agreeTerms").checked&&$("agreePrivacy").checked;
if(document.readyState==="complete") setArtEarly(); else addEventListener("load",setArtEarly,{once:true}); // the set's 3D parts, if nothing else is waiting (setArt)
function termsPop(){if(!needConsent||$("termsVeil")) return;
  const veil=document.createElement("div"), pop=document.createElement("div"), c=$("startConsent"); veil.className="terms-veil"; veil.id="termsVeil";
  pop.className="terms-pop"; pop.id="termsPop"; pop.setAttribute("role","dialog"); pop.setAttribute("aria-modal","true"); pop.setAttribute("aria-labelledby","termsPopH");
  pop.innerHTML='<h2 id="termsPopH">Welcome to OGTV</h2><p>Tick both to start watching.</p>'; c.hidden=false; pop.append(c); veil.append(pop);
  (document.fullscreenElement||document.body).append(veil); document.documentElement.classList.add("terms-lock"); // the veil takes every tap and click
  requestAnimationFrame(()=>veil.classList.add("on")); setTimeout(()=>{if($("termsVeil")) $("agreeTerms").focus({preventScroll:true})},300)}
// While it is up no key reaches the app (the channel keys, M, F...): only Tab, Space and Enter on the pop-up's own boxes and links,
// and the focus can't leave it
addEventListener("keydown",e=>{const v=$("termsVeil"); if(!v) return; const inPop=e.target&&e.target.closest&&e.target.closest(".terms-pop");
  if(e.key==="Tab"){const f=[...v.querySelectorAll("input,a")], i=f.indexOf(document.activeElement); e.preventDefault(); e.stopImmediatePropagation();
    f[(i<0?0:i+(e.shiftKey?f.length-1:1))%f.length].focus({preventScroll:true}); return}
  if(!(inPop&&(e.key===" "||e.key==="Enter"))){e.preventDefault(); e.stopImmediatePropagation()}},true);
addEventListener("focusin",e=>{const v=$("termsVeil"); if(v&&!v.contains(e.target)) $("agreeTerms").focus({preventScroll:true})},true);
["agreeTerms","agreePrivacy"].forEach(id=>$(id).addEventListener("change",()=>{if(!needConsent||!consentOk()) return; needConsent=false;
  try{localStorage.setItem("ogtv-terms",JSON.stringify({v:TERMS_VERSION,at:new Date().toISOString()}))}catch(e){} track("terms-agreed","Terms and Privacy agreed");
  const v=$("termsVeil"); document.documentElement.classList.remove("terms-lock"); if(v){v.classList.remove("on"); v.style.pointerEvents="none"; setTimeout(()=>v.remove(),500)}}));
function ask(){if(asked||started)return; asked=true; $("start").classList.add("ask"); if(TV_APP){askedAt=Date.now(); prepareChime(); setTimeout(tvGo,1100)}}
// The TV app needs no press: once OGTV has formed and the channel is playing behind the intro, the intro goes on by itself
let askedAt=0, tvGoing=false;
function tvGo(){if(!TV_APP||!asked||pressed||started||tvGoing||!(videoUp||capped)||Date.now()-askedAt<1000)return; tvGoing=true; whenQuiet(pressPlay,2000)}
// Calls fn once the page has been free for half a second (five 100 ms timers on time), or after cap ms. In the second
// after the picture starts, YouTube's player keeps a TV's page busy (tasks up to 0.7 s); the exposition goes after it.
function whenQuiet(fn,cap){const t0=Date.now(); let calm=0, last=t0;
  const tick=()=>{const now=Date.now(); calm=now-last<150?calm+1:0; last=now; if(calm>=5||now-t0>cap) fn(); else setTimeout(tick,100)};
  setTimeout(tick,100)}
function pressPlay(e){if(!asked||pressed||started)return;
  if(e&&e.type==="keydown"){if(e.key!=="Enter"&&e.key!==" ")return; e.preventDefault()}
  pressed=true; primed=true; if(identAc) identAc.resume().catch(()=>{});
  if(MODE==="yt"&&player&&!needTap){player.setVolume(0); player.unMute(); if(TV_APP) player.setVolume(0)} // allowed now; fades up after the intro (the TV app sets 0 again: YouTube unmutes at 0 to 5)
  // TV app: OGTV's glow flashes up with the chime and dissolves into the channel (.tv-app rules), all off the page's
  // thread, which YouTube's player keeps busy for seconds as the picture appears; the chime runs on the audio clock
  if(TV_APP){if(MODE==="yt"&&!videoUp) showStatic(); $("start").classList.add("open"); opened=true; bloom(.05); introTimer=setTimeout(()=>start(true),1300); return}
  track("play","Play pressed"); $("start").classList.add("go"); setTimeout(openIris,350)} // the pulse leaves the ring first
$("start").addEventListener("click",pressPlay); addEventListener("keydown",pressPlay);
/* Ident sound, made with Web Audio (no files): as the iris opens, a warm D major add-9 chord blooms with a high
   glint and a hall tail. A context made now tells us whether sound is allowed yet ("running"). */
const AC=window.AudioContext||window.webkitAudioContext;
let bloomed=false, identAc=null; try{identAc=AC&&!APP?new AC():null}catch(e){} // the TV app plays its chime as a clip (below)
primed=APP&&!(PHONE_APP&&!RESUME)||!!identAc&&identAc.state==="running"; // sound allowed: the channel opens silently and fades up after the ident. The phone app opens muted, every time (by request, 13 Dec 2026): its speaker button, or the volume in full screen, turns the sound on; a refresh (RESUME) keeps it as it was
function unlock(){if(started||!identAc)return; primed=true; identAc.resume().catch(()=>{}); // a gesture during the ident
  if(MODE==="yt"&&player&&!needTap){player.setVolume(0); player.unMute()}} // allowed now; fades up after the ident
["pointerup","click","keydown"].forEach(ev=>addEventListener(ev,unlock,true)); // (taps count on release)
// Back from a reload for new code: no intro, the channel starts at once -- muted in a browser (it reloads only when
// muted, and a reloaded page has had no click; the first tap or key brings the sound as usual), the TV app as its sound was
if(RESUME){$("start").hidden=true; if(!RESUME.sound) primed=false; setTimeout(()=>start(true),0)}
else if(!NATIVE_INTRO) runIdent();
// The static's hiss and the snow's frames, ready before the static first shows (the app's own opening never calls
// prepareChime). Under the app's own opening, once the first picture is up beneath it (introReady, at the TV app remote):
// before that a Fire Stick's page thread is wanted for YouTube's player
if(TV_APP&&!NATIVE_INTRO) (window.requestIdleCallback||setTimeout)(()=>{tvHiss.make(); if(NZ) nzBuild()},{timeout:3000});
if(TV_APP&&!NATIVE_INTRO&&!RESUME) setTimeout(prepareChime,0); // ready long before the hand-over
function identOut(ac,vol){ // a limiter so nothing clips, a level, and a hall send
  const sr=ac.sampleRate, lim=ac.createDynamicsCompressor(); lim.threshold.value=-10; lim.ratio.value=12; lim.attack.value=0.002; lim.release.value=0.2; lim.connect(ac.destination);
  const out=ac.createGain(); out.gain.value=vol; out.connect(lim);
  const verb=ac.createConvolver(), ir=ac.createBuffer(2,sr*2.2,sr); // decaying stereo noise as the impulse
  for(let c=0;c<2;c++){const d=ir.getChannelData(c); for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,4)}
  verb.buffer=ir; const wet=ac.createGain(); wet.gain.value=0.3; verb.connect(wet); wet.connect(out); return {out,verb};
}
function bloom(delay=0){ // delay: seconds on the audio clock
  clearTimeout(bloomTimer); if(bloomed||!AC)return; bloomed=true;
  if(APP){if(tvChime){tvChime.currentTime=0; tvChime.play().catch(()=>{})} return}
  try{const ac=identAc&&identAc.state!=="closed"?identAc:new AC();
    const asked=performance.now(); // allowed only later (a tap after the iris) is too late for it
    ac.resume().then(()=>{if(ac.state!=="running"||performance.now()-asked>1500){ac.close();return} bloomNotes(ac,ac.currentTime+0.03+delay); setTimeout(()=>ac.close(),5000)}).catch(()=>{})}catch(e){}
}
/* TV app: a TV's browser can send live Web Audio to a low-latency output that never reaches the speakers (a Sony
   BRAVIA: silent, while the video's sound plays), so the chime is rendered once, offline, while the intro shows, and
   played as an ordinary audio clip, the way the video's sound plays */
let tvChime=null;
function prepareChime(){if(!TV_APP||tvChime||!window.OfflineAudioContext)return; tvHiss.make(); // the static's hiss too, ready for the first channel change
  try{const sr=48000, off=new OfflineAudioContext(2,Math.round(sr*3.3),sr); bloomNotes(off,0.03);
    off.startRendering().then(buf=>{tvChime=new Audio(URL.createObjectURL(wavBlob(buf))); tvChime.preload="auto"}).catch(()=>{})}catch(e){}}
function wavBlob(buf){ // 16-bit stereo PCM
  const n=buf.length, a=buf.getChannelData(0), b=buf.numberOfChannels>1?buf.getChannelData(1):a, v=new DataView(new ArrayBuffer(44+n*4));
  const str=(o,s)=>{for(let i=0;i<s.length;i++) v.setUint8(o+i,s.charCodeAt(i))}, pcm=x=>Math.max(-1,Math.min(1,x))*32767;
  str(0,"RIFF"); v.setUint32(4,36+n*4,true); str(8,"WAVE"); str(12,"fmt "); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,2,true);
  v.setUint32(24,buf.sampleRate,true); v.setUint32(28,buf.sampleRate*4,true); v.setUint16(32,4,true); v.setUint16(34,16,true); str(36,"data"); v.setUint32(40,n*4,true);
  for(let i=0;i<n;i++){v.setInt16(44+i*4,pcm(a[i]),true); v.setInt16(46+i*4,pcm(b[i]),true)}
  return new Blob([v.buffer],{type:"audio/wav"})}
function bloomNotes(ac,t){
  const {out,verb}=identOut(ac,TV_APP?1:0.4), lp=ac.createBiquadFilter(), // about 8 dB louder on a TV's speakers, where the soft level was lost (the limiter keeps it clean)
    pad=ac.createGain(); lp.type="lowpass"; lp.Q.value=0.8;
  lp.frequency.setValueAtTime(250,t); lp.frequency.exponentialRampToValueAtTime(3200,t+0.6); lp.frequency.exponentialRampToValueAtTime(900,t+2.4);
  pad.gain.value=0.0001; pad.gain.setValueAtTime(0.0001,t); pad.gain.exponentialRampToValueAtTime(0.16,t+0.35); pad.gain.setTargetAtTime(0.0001,t+1.2,0.45);
  lp.connect(pad); pad.connect(out); pad.connect(verb);
  [146.83,185,220,329.63,440].forEach(f=>[-7,7].forEach(c=>{ // D3 F#3 A3 E4 A4, each as two detuned saws
    const o=ac.createOscillator(); o.type="sawtooth"; o.frequency.value=f; o.detune.value=c; o.connect(lp); o.start(t); o.stop(t+3)}));
  [1174.66,1760].forEach((f,i)=>{const o=ac.createOscillator(), g=ac.createGain(), at=t+0.15+i*0.08; o.frequency.value=f; // glint: D6, A6
    g.gain.value=0.0001; g.gain.setValueAtTime(0.0001,at); g.gain.exponentialRampToValueAtTime(0.05,at+0.25); g.gain.exponentialRampToValueAtTime(0.0001,at+1.85);
    o.connect(g); g.connect(out); g.connect(verb); o.start(t); o.stop(t+2.2)});
}
/* ---------- Interlude: the OGTV jingle between programmes ----------
   While "Coming up next" is up, the 90 s OGTV Interlude plays (below). It fades in, fades
   out when the next programme starts, keeps quiet when muted, follows the volume, comes round again after a short
   breath if the gap is long, and plays only where the browser allows sound. */
const interlude=(()=>{
  /* The OGTV Interlude: a recorded 90 s piece (audio/interlude.mp3: the intro bloom, a felt-piano theme with Hans Zimmer
     colours, a slow last crescendo and the closing bloom; 95.7 s with its reverb tail). Every gap plays it from the
     start; a gap longer than 90 s starts it again at 90 s while the first pass's tail rings on underneath; whatever the
     gap's length, it fades out over its last seconds as the next programme arrives. It is decoded once and played
     through Web Audio, not an <audio> element: a media element on the page takes over the phone's and Bluetooth
     speakers' play/pause buttons (and the lock screen) from the video. */
  const SRC="/audio/interlude.mp3?v=1", LOOP=90;
  let ctx=null, out=null, buf=null, loading=null, srcs=[], timer=0, run=0;
  // A gap's sound paused by the browser or the phone (a phone can suspend or interrupt a page's sound on its own: by report,
  // 29 Nov 2026, long gaps went quiet partway) is taken up again at once, or when the page is seen again; ?debug logs it all
  function warm(){if(!AC)return; try{if(!ctx){ctx=new AC(); out=ctx.createGain(); out.gain.value=0; out.connect(ctx.destination)
        ctx.addEventListener("statechange",()=>{dbg("interlude sound: "+ctx.state); if(srcs.length&&ctx.state!=="running"&&!document.hidden) ctx.resume().catch(()=>{})})}
      if(ctx.state==="running"&&!srcs.length) ctx.suspend().catch(()=>{}); // nothing playing yet
      if(!buf&&!loading) loading=fetch(SRC).then(x=>x.arrayBuffer()).then(d=>new Promise((ok,no)=>ctx.decodeAudioData(d,ok,no))).then(b=>{buf=b}).catch(()=>{}).then(()=>{loading=null})}catch(e){ctx=null}}
  function start(sec){stop(true); if(!AC||muted||sec<6)return; warm(); if(!ctx)return; const me=++run; dbg("interlude: a "+Math.round(sec)+" s gap");
    Promise.all([ctx.resume(),loading]).then(()=>{if(me!==run||ctx.state!=="running"||!buf){if(me===run) dbg("interlude not played: "+(!buf?"no recording":"sound "+ctx.state)); return}
      dbg("interlude playing: the "+Math.round(buf.duration)+" s recording");
      const now=ctx.currentTime+0.05, level=Math.max(0.05,vol/100), fade=Math.min(4,sec/3), g=out.gain;
      g.cancelScheduledValues(now); g.setValueAtTime(0,now); g.linearRampToValueAtTime(level,now+0.8); // in with the bloom
      g.setValueAtTime(level,now+Math.max(0.8,sec-fade)); g.linearRampToValueAtTime(0,now+sec); // out as the next programme arrives
      for(let k=0;k*LOOP<sec;k++){const src=ctx.createBufferSource(); src.buffer=buf; src.connect(out); // from the top again at 90 s
        src.start(now+k*LOOP); src.stop(now+Math.min(sec+0.2,k*LOOP+buf.duration)); srcs.push(src)}
      timer=setTimeout(()=>{if(me===run) stop(true)},(sec+0.5)*1000)}).catch(()=>{})}
  function stop(quiet){run++; clearTimeout(timer); if(!ctx)return; const now=ctx.currentTime, g=out.gain, old=srcs; srcs=[];
    if(!quiet){g.cancelScheduledValues(now); g.setValueAtTime(g.value,now); g.linearRampToValueAtTime(0,now+1.2)} // cut short: a quick fade
    old.forEach(x=>{try{x.stop(now+(quiet?0:1.3))}catch(e){}})
    const me=run; setTimeout(()=>{if(me===run&&ctx.state==="running") ctx.suspend().catch(()=>{})},quiet?50:1500)} // silent between gaps, so the phone's play/pause goes to the video
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&ctx&&srcs.length&&ctx.state!=="running") ctx.resume().catch(()=>{})}); // back in view mid-gap
  return {start,stop:()=>{if(srcs.length) dbg("interlude stopped"); stop(false)},warm};
})();
/* The static's sound, in retro mode only: a soft, high "no signal". A steady hiss with a faint steady whistle under it, constant for as
   long as the static stays up; it fades out quickly as the picture returns. Quiet, silent when muted, follows the
   volume, and plays only where the browser allows sound. */
const staticSound=(()=>{
  let ac=null, out=null;
  function start(){stop(); if(muted||!started||document.hidden)return;
    if(APP){if(TV_APP?(retro?fxLevel<4:!radio):retro&&fxLevel<4) tvHiss.start(); return} // the TV hisses in the normal look too (by request, 29 Nov 2026), not in Quiet or Radio; the phone app as the website, from the clip
    if(!AC||!retro||fxLevel>=4)return; // on the website only the retro TV hisses, and not in its Quiet mode, nor unseen
    try{const a=ac=new AC(); a.resume().then(()=>{if(a!==ac)return; if(a.state!=="running"){a.close(); ac=null; return}
      const sr=a.sampleRate, t=a.currentTime+0.02, noise=a.createBuffer(1,sr*2,sr), d=noise.getChannelData(0);
      for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
      const o=out=a.createGain(); o.gain.value=0.6*Math.max(0.05,vol/70); o.connect(a.destination);
      const hiss=a.createBufferSource(), hp=a.createBiquadFilter(), lp=a.createBiquadFilter(), g=a.createGain();
      hiss.buffer=noise; hiss.loop=true; hp.type="highpass"; hp.frequency.value=1200;
      lp.type="lowpass"; lp.frequency.value=7000;
      g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.06,t+0.03); // in at once, then steady
      hiss.connect(hp); hp.connect(lp); lp.connect(g); g.connect(o); hiss.start(t);
      const w=a.createOscillator(), wg=a.createGain(); w.frequency.value=2600; // the whistle, steady under the hiss
      wg.gain.setValueAtTime(0.0001,t); wg.gain.exponentialRampToValueAtTime(0.008,t+0.04);
      w.connect(wg); wg.connect(o); w.start(t)}).catch(()=>{})}catch(e){}}
  function stop(){if(APP) tvHiss.stop(); const a=ac, o=out; ac=out=null; if(!a)return;
    try{if(o){o.gain.cancelScheduledValues(a.currentTime); o.gain.setValueAtTime(o.gain.value,a.currentTime); o.gain.setTargetAtTime(0,a.currentTime,0.12)}}catch(e){}
    setTimeout(()=>a.close().catch(()=>{}),800)}
  return {start,stop};
})();
document.addEventListener("visibilitychange",()=>{if(document.hidden) staticSound.stop(); else if(staticOn) staticSound.start()}); // the static is heard only while it can be seen
/* The TV app's hiss: the same sound (the hiss through its filters, the whistle under it) played as an ordinary audio clip,
   because a TV's browser can send live Web Audio to an output that never reaches the speakers (see the chime). Twice the
   website's level, for a TV's speakers, and it follows the volume. A 10 s clip, at 24 kHz (the hiss stops at 7 kHz): a
   Fire Stick paused about 0.3 s each time a loop came round, and a channel change there takes 6-7 s, so the loop's end is
   seldom reached. A file (audio/tv-hiss.ogg, 52 KB, rendered from this same recipe by the scratch script render-hiss.mjs:
   band-passed noise at 0.06, 1200-7000 Hz, a 2600 Hz whistle at 0.008, all at 0.6 x 100/70 x 2), not made on the page:
   making it took about 0.6 s of a Fire Stick's page thread just as the first picture was being made (29 Nov 2026). */
const tvHiss=(()=>{
  let el=null, want=false, fade=0;
  function make(){if(el)return; el=new Audio("audio/tv-hiss.ogg?v=1"); el.loop=true; el.preload="auto"}
  function start(){want=true; clearInterval(fade); if(!el) make(); el.volume=Math.min(1,Math.max(0.05,vol/70)*0.7); el.currentTime=0; el.play().catch(()=>{})}
  function stop(){want=false; if(!el||el.paused) return; clearInterval(fade); // out over about 150 ms, as the picture returns
    fade=setInterval(()=>{if(!el) return; el.volume=Math.max(0,el.volume-0.25*el.volume-0.01); if(el.volume<=0.01){clearInterval(fade); el.pause()}},25)}
  return {make,start,stop};
})();
function setSound(on,force){if(on&&needTap&&!force){tapHint(); return} muted=!on; soundBtn(muted); knobs(); if(MODE!=="yt"||!player)return;
  if(muted){player.mute(); interlude.stop(); staticSound.stop(); return} if(held) return; player.unMute(); if(tvPaused()&&!force){soundDue=true; return} player.playVideo(); checkSound()} // paused: the sound is on for when it plays
function checkSound(tries=0,asks=0,p=player){ // refused (muted again or paused by the browser): carry on muted, picture first
  setTimeout(()=>{if(MODE!=="yt"||!player||muted||p!==player)return; // a newer player has its own check
    if(held) return; if(handPaused){soundDue=true; return} // the viewer's own pause is no refusal: checked once it plays
    // A hidden page (another tab or app in front) is never judged: the browser may hold a new video back until it is
    // seen, and calling that a refusal muted the next programme for good. The sound stays on; it's checked on return.
    if(document.hidden){soundOnReturn=true; return}
    const st=player.getPlayerState();
    // The TV app always allows sound: a player that is still loading is asked again, and the TV never goes quiet by itself
    if(APP){if(player.isMuted()&&tries<15){player.unMute(); if(!started) player.setVolume(0); checkSound(tries+1,0,p)} return}
    // Not started yet: still loading, or YouTube's own ad before the programme (the player says "unstarted" for as long
    // as the ad runs, often past 11 s). Not a refusal -- a refusing browser says so (onAutoplayBlocked) or pauses the
    // video -- so it's looked at again until the programme plays; a player that never starts is the stall watchdog's.
    // Judging "unstarted" a refusal muted channel flips: at 900 ms every time, and at 11 s now and then on the live site.
    // Only after nearly a minute, longer than any ad, is it taken for a browser that blocks sound without saying so.
    if((st===YT.PlayerState.UNSTARTED||st===YT.PlayerState.BUFFERING||st===YT.PlayerState.CUED)&&tries<60){checkSound(tries+1,asks,p); return}
    // A new player can still report the mute it was made with for a moment after unMute(): playing but "muted" is asked
    // again (a browser that refuses pauses the video, or YouTube reports it) before it counts as a refusal
    if(player.isMuted()&&st===YT.PlayerState.PLAYING&&asks<3){player.unMute(); checkSound(tries,asks+1,p); return}
    if(player.isMuted()||st===YT.PlayerState.PAUSED||st===YT.PlayerState.UNSTARTED){muted=true; keepPlayer=true; player.mute(); player.playVideo(); soundBtn(true); knobs()
      if(st===YT.PlayerState.PAUSED&&!APP) tapMode(true)} // paused on unmuting: this browser wants a tap on the picture
    else if(needTap) tapMode(false)},900)}
/* Some browsers let a video make sound only after a tap on the video itself: the built-in browsers of apps such as X,
   Instagram and WhatsApp (Android WebViews), where OGTV's Sound button, knob and keys can't turn it on. YouTube tells
   the page when the browser refuses (onAutoplayBlocked): the channel carries on muted, picture first, the layers over
   the picture let taps through to it, and "Tap the picture for sound" shows. Such a tap counts inside YouTube's player
   for a few seconds, and the sound is turned on within them; after that it is allowed for every programme. */
function soundRefused(){dbg("sound refused: waiting for a tap on the picture"); if(APP||MODE!=="yt"||!player)return;
  if(document.hidden){soundOnReturn=true; return} // not judged while the page can't be seen (see checkSound)
  muted=true; keepPlayer=true; player.mute(); player.playVideo(); soundBtn(true); knobs(); tapMode(true); if(started) tapHint()}
// Back in view after a sound check was put off: the sound is asked for again, and judged now
let soundOnReturn=false;
document.addEventListener("visibilitychange",()=>{if(document.hidden||!soundOnReturn)return; soundOnReturn=false;
  if(MODE==="yt"&&player&&!muted&&!needTap){if(held) return; player.unMute(); if(tvPaused()){soundDue=true; return} player.playVideo(); checkSound()}});
function tapMode(on){needTap=on; $("screen").classList.toggle("tap-sound",on); $("tapHint").hidden=!on}
function tapHint(){tapMode(true); const h=$("tapHint"); h.classList.remove("pulse"); void h.offsetWidth; h.classList.add("pulse")}
// A tap inside YouTube's player takes the focus into it, so the page sees its own window lose focus
addEventListener("blur",()=>setTimeout(()=>{const f=player&&player.getIframe&&player.getIframe();
  if(!needTap||!f||document.activeElement!==f)return; dbg("tap on the picture: sound on");
  soundTapped=true; player.setVolume(vol); setSound(true,true); f.blur()},0)); // focus back, so a second tap is seen too
// Sound refused after the ident: the first tap or key turns it on (during the ident, the ident handles it)
let soundTapAt=0;
// (Sound controls and the M key are left to toggle it themselves; turning it on here as well switched it straight off)
const SOUND_CONTROLS="#sound,#keyMute,#knobVol";
["pointerdown","keydown"].forEach(ev=>addEventListener(ev,e=>{if(!started||soundTapped||PHONE_APP)return; // the phone app is muted because it opens so, not because sound was refused: no other tap turns it on
  if(e.key==="m"||e.key==="M"||(e.target.closest&&e.target.closest(SOUND_CONTROLS)))return;
  soundTapped=true; if(muted){soundTapAt=Date.now(); setSound(true)}},true));
$("sound").addEventListener("click",toggleSound);
/* Full screen the TV (with its overlays). iPhone Safari can't fullscreen an element, so the screen fills the window instead. */
// In retro mode full screen shows the whole TV set, which works just as it does in the page; otherwise the screen alone
// Full screen always takes the whole TV area ("room"). In retro mode it shows the TV set; otherwise the bare
// screen fills it (as .pseudo-fs) with the channel strip and banner. Turning retro on or off while full
// screen just swaps the two looks. Without element full screen (iPhone) the room fills the window instead.
function toggleFullscreen(){
  if(PHONE_APP&&window.ogtvApp){appTurn(!roomFull()); return} // the phone app turns the phone: sideways is full screen (phoneLook)
  const room=$("room"), fsEl=document.fullscreenElement||document.webkitFullscreenElement;
  if(fsEl){(document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
  if(room.classList.contains("pseudo-fs")){room.classList.remove("pseudo-fs"); onFullscreenChange(); return}
  const req=room.requestFullscreen||room.webkitRequestFullscreen;
  if(req){const r=req.call(room);
    if(r&&r.then) r.then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock("landscape").catch(()=>{})).catch(()=>{})} // phones: turn to landscape where allowed
  else {room.classList.add("pseudo-fs"); onFullscreenChange()}
  track("fullscreen","Full screen");
}
// The phone app's full-screen button (by request, 11 Dec 2026: the plain look showed for a moment before the retro set). While
// the phone turns, Android stretches the page's last picture (the console's, its picture edge to edge) over the new shape until
// the page draws again. So a dark cover goes over first, the turn is asked for once the cover is drawn, and it lifts once the
// new look is in and the turn's sizes have settled (or after 1.6 s, never left dark)
let turnT=0;
// The cover: up at once; it lifts once the look `to` is in and the turn's sizes have settled, or after `cap` ms at the most.
// Also for the turn the app makes by itself (ogtv.maximize)
function turnCover(to,cap){const h=document.documentElement; if(h.classList.contains("turning")) return false;
  if(!$("turnCover")){const c=document.createElement("div"); c.className="turn-cover"; c.id="turnCover"; c.setAttribute("aria-hidden","true"); document.body.append(c)}
  const done=()=>{clearTimeout(turnT); removeEventListener("resize",seen); h.classList.remove("turning")};
  const seen=()=>{if(lookNow!==to) return; clearTimeout(turnT); turnT=setTimeout(done,220)}; // after phoneLook's own resize listener
  h.classList.add("turning"); addEventListener("resize",seen); clearTimeout(turnT); turnT=setTimeout(done,cap); return true}
function appTurn(on){if(turnCover(on?"full":"console",1600)) requestAnimationFrame(()=>requestAnimationFrame(()=>toApp({t:"full",on})))}
$("fs").addEventListener("click",toggleFullscreen);
$("maximize").addEventListener("click",toggleFullscreen);

/* ---------- Full-screen TV mode ----------
   Banner on every channel change; a strip of all channels (mouse near the bottom, tap, or left/right; Enter tunes);
   controls and cursor fade after a few idle seconds. */
const isFull=()=>$("screen").classList.contains("pseudo-fs"); // the plain full-screen look (strip, banner, digits)
const roomFull=()=>(document.fullscreenElement||document.webkitFullscreenElement)===$("room")||$("room").classList.contains("pseudo-fs"); // full screen in either look
let browse=cur, uiTimer=0, bannerTimer=0, digitsTimer=0;
function wakeUI(strip){mixWake();
  if(!isFull())return; const sc=$("screen");
  sc.classList.remove("fs-idle"); if(strip&&!sc.classList.contains("strip-on")){sc.classList.add("strip-on"); renderStrip(false)}
  clearTimeout(uiTimer);
  uiTimer=setTimeout(function idle(){if(inMix()||inRow()){uiTimer=setTimeout(idle,2000); return} sc.classList.remove("strip-on"); if(isFull()) sc.classList.add("fs-idle"); browse=cur},sc.classList.contains("strip-on")?7000:3000); // held while the remote is in Latest Mix's videos or on the buttons
}
// The small TV's Mute and Full screen buttons fade away when the mouse rests on the picture or leaves it, and after a tap,
// as they do in full screen (by request); a move or a tap on the picture, or the keyboard's focus, brings them back. On a
// phone the tap that brings them back does only that (as in full screen), it doesn't also pause
let smallTimer=0, idleTap=false;
function wakeSmall(wait=3000){const sc=$("screen"); clearTimeout(smallTimer); mixWake(); if(isFull()) return; sc.classList.remove("ui-idle");
  smallTimer=setTimeout(function idle(){if(isFull()) return; if(document.querySelector("#lxStrip:hover,.lxs-a:hover")){smallTimer=setTimeout(idle,1000); return} sc.classList.add("ui-idle")},wait)} // not while the mouse is on Latest Mix's row: that would slide it down from under a click (css)
$("screen").addEventListener("pointerdown",e=>{if(e.target.closest("#lxStrip")) return; if(e.pointerType!=="mouse"&&!e.target.closest("button")) mixQuiet=false; idleTap=e.pointerType!=="mouse"&&($("screen").classList.contains("ui-idle")||CHANNELS[cur].menu&&!mixOpen()); wakeSmall()},{passive:true});
$("screen").addEventListener("pointermove",e=>{if(e.pointerType==="mouse"&&!e.target.closest("#lxStrip,.lxs-a")) wakeSmall()},{passive:true}); // on Latest Mix's row, the buttons stay away and the row where it is (css: it slides down once they fade)
$("screen").addEventListener("mouseleave",()=>wakeSmall(800));
$("screen").addEventListener("focusin",()=>wakeSmall());
wakeSmall();
// The strip is an endless loop: three copies of the channel row side by side. The focused card is always
// the copy nearest the middle of the view, so moving past the last channel carries on into the next copy's channel 1 in
// the same direction (and left of 1 into the last). Once the strip is still, the view jumps by one copy to keep
// its middle inside the middle copy (same picture), so there is always more strip on both sides.
let settleTimer=0, stripMoving=false; // stripMoving: the strip is gliding to a card; the loop handler waits
const stripCard=(copy,i)=>$("strip").querySelector(`.sc[data-copy="${copy}"][data-i="${i}"]`);
const copyWidth=()=>{const a=stripCard(0,0), b=stripCard(1,0); return a&&b?b.offsetLeft-a.offsetLeft:0};
const stripMid=()=>{const st=$("strip"), a=stripCard(0,0); // middle of the view, measured from copy 0's first card
  return a?st.scrollLeft+st.clientWidth/2-(a.getBoundingClientRect().left-st.getBoundingClientRect().left+st.scrollLeft):0};
function renderStrip(smooth=true){
  const now=tvNow(), strip=$("strip"), mid=stripMid(), w=copyWidth();
  const row=copy=>CHANNELS.map((c,i)=>{const s=onNow(i), t=chNow(i), pct=s.live?100:s.pending||s.menu?0:Math.round((t-s.start)/(s.end-s.start)*100);
    const head=c.group&&c.group!==(CHANNELS[i-1]||{}).group?`<span class="sc-group" aria-hidden="true">${esc(c.group)}</span>`:"";
    return `${head}<button class="sc${i===cur?" on":""}${i===browse?" focus":""}" role="listitem" data-copy="${copy}" data-i="${i}" aria-label="${c.n} ${esc(c.name)}: ${esc(onAir(s))}"${copy!==1?' tabindex="-1" aria-hidden="true"':""}>
      <span class="sc-n">${c.n}</span><span class="sc-name">${esc(c.name)}</span><span class="sc-now">${s.live?LIVEDOT:""}${esc(s.v.t)}</span>
      <span class="sc-bar"><i style="width:${pct}%"></i></span></button>`}).join("");
  strip.innerHTML=row(0)+row(1)+row(2);
  // the copy of the focused channel closest to where the view is now
  let copy=1; if(w){const x=stripCard(1,browse).offsetLeft-stripCard(0,0).offsetLeft;
    copy=[0,1,2].reduce((b,k)=>Math.abs(x+(k-1)*w-mid)<Math.abs(x+(b-1)*w-mid)?k:b,1)}
  const f=stripCard(copy,browse); stripMoving=true;
  if(f) f.scrollIntoView({inline:"center",block:"nearest",behavior:smooth?"smooth":"auto"});
  clearTimeout(settleTimer); settleTimer=setTimeout(()=>{stripMoving=false; settleStrip()},smooth?700:30);
  if(APP&&started) schedSync(); // the next 3 hours follow the list
}
function settleStrip(){ // keep the middle of the view inside the middle copy, without any visible change
  const strip=$("strip"), w=copyWidth(), mid=stripMid(); if(!w)return;
  if(mid<w) strip.scrollLeft+=w; else if(mid>=2*w) strip.scrollLeft-=w;
}
function showBanner(){
  if(!isFull())return;
  const c=CHANNELS[cur], s=onNow(), nx=upNext();
  $("banner").innerHTML=`<span class="bn-n">${c.n}</span><div class="bn-body"><span class="bn-name">${esc(c.name)}<em>${esc(c.en)}</em></span>
    <span class="bn-title">${s.live?LIVEDOT:""}${esc(onAir(s))}</span>
    <span class="bn-meta">${s.pending||s.menu?"":s.live?"Live now":(soOn()?"From the start · ":"")+fmt(s.start)+" – "+fmt(s.end)}${nx&&!nx.pending?" · "+nextWord()+": "+esc(nx.v.t):""}</span></div>`;
  const sc=$("screen"); sc.classList.add("banner-on"); clearTimeout(bannerTimer);
  bannerTimer=setTimeout(()=>sc.classList.remove("banner-on"),4500);
}
function showDigits(){const last=CHANNELS[CHANNELS.length-1].n, typed=digits+(digits.length<2&&+digits*10<=last?"_":"");
  if(retro){tvOsd(`<b>CH ${typed}</b>`); return} // the set's readout, as the Channel knob previews while it turns
  if(!isFull())return;
  $("digits").textContent=typed; $("screen").classList.add("digits-on");
  clearTimeout(digitsTimer); digitsTimer=setTimeout(clearDigits,1500)}
function clearDigits(){$("screen").classList.remove("digits-on")}
function fsKey(e){ // keys that only mean something in full screen
  const sc=$("screen");
  if((e.key==="ArrowLeft"||e.key==="ArrowRight")&&sc.classList.contains("strip-on")){e.preventDefault(); const right=e.key==="ArrowRight"; // the strip is open (opened by a click, or by the TV app's remote): still browse it, not change channel outright
    browse=(browse+(right?1:-1)+CHANNELS.length)%CHANNELS.length; wakeUI(true); renderStrip(); return true}
  if(e.key==="Enter"&&sc.classList.contains("strip-on")){e.preventDefault(); tune(browse); wakeUI(true); return true}
  wakeUI(false); return false;
}
$("strip").addEventListener("click",e=>{const b=e.target.closest(".sc"); if(b){tune(+b.dataset.i); wakeUI(true)}});
// Swiping or scrolling: when the view nears either end, shift it by one copy so the row never runs out
$("strip").addEventListener("scroll",()=>{if(!stripMoving) settleStrip()},{passive:true}); // same picture, one copy over
// Any sliding through the strip (scroll, swipe, wheel, touch, hover) keeps it open until 7 s after it stops. Only while
// it is open: closed, it can't be touched, and the end of its own smooth scroll to the channel browsed had opened it
// again just after Back closed it (the TV remote, 29 Nov 2026)
["mousemove","scroll","wheel","touchstart","touchmove","pointerdown"].forEach(ev=>$("strip").addEventListener(ev,()=>{if(stripOn()) wakeUI(true)},{passive:true}));
// Hover opens the strip only on moving INTO the bottom area, so a click that closed it isn't undone by the next jiggle
let inBottom=false;
$("fsCatch").addEventListener("mousemove",e=>{const r=$("screen").getBoundingClientRect(), now=e.clientY>r.top+r.height*.8;
  wakeUI(now&&!inBottom); inBottom=now});
function closeStrip(){const sc=$("screen"); sc.classList.remove("strip-on"); browse=cur; inBottom=true; wakeUI(false)}
// Swipes on phones and tablets, across the picture (in full screen or in the page) or the retro TV's tube: left is the
// next channel, right the one before; short movements stay taps. In full screen, sliding up or down sets the volume as the
// finger moves, as a video player's does (by request, 11 Dec 2026: the old up/down swipe, one jump of 10 per swipe, felt
// erratic: on a phone's 15 notches it moved one notch or two, a slow slide did nothing and a slanted one changed channel).
// Up is louder, three quarters of the picture's height is the whole range, and the level shows as it changes (the set's
// readout in retro, as its knobs do). Which way a touch goes is settled once, at its first 14 px. Channel swipes are timed
// by the touches themselves: just after a switch the page is busy and a quick swipe can reach these handlers late.
// The phone app's full screen hides Android's bars, and a swipe in from the edge where one is hidden brings it back for a
// moment. Android hands the page that same swipe too, so it changed the channel as well (by report, 12 Dec 2026: "if I swipe up
// the screen near bottom to bring back navigation buttons, it changes the channel too": held sideways, a phone's foot, with its
// navigation bar, is the screen's right or left edge). A touch that starts in such an edge's strip and heads inward is left to
// Android: no channel, no volume, no knob turned. The app says where its bars hide and how deep (ogtv.edges, CSS px); until it
// does (an app from before), every edge keeps a narrow strip
var appEdges={l:28,t:28,r:28,b:28};
function sysSwipe(x,y,dx,dy){if(!PHONE_APP||lookNow!=="full") return false; const e=appEdges;
  return Math.abs(dx)>=Math.abs(dy)?(dx>0&&x<e.l)||(dx<0&&x>innerWidth-e.r):(dy>0&&y<e.t)||(dy<0&&y>innerHeight-e.b)}
// In the phone app's full screen a glide down from the top third refreshes OGTV, as a pull does in the console (by request, 13 Dec
// 2026: "the full screen in app does not have the refresh feature enabled ... by gliding downwards"); lower down, or upwards, the
// same slide is the volume
const pullZone=y=>PHONE_APP&&lookNow==="full"&&y<innerHeight/3;
function swipeSurf(el){if(!el)return; let x0=0,y0=0,t0=0,axis=null,v0=0,vTick=null;
  const full=()=>roomFull()||$("room").classList.contains("pseudo-fs");
  const turned=()=>full()&&retro&&matchMedia("(orientation:portrait)").matches; // the set lies on its side (rotated 90°): read the swipe along it
  const along=t=>{const dx=t.clientX-x0, dy=t.clientY-y0; return turned()?[dy,-dx]:[dx,dy]};
  const sys=t=>sysSwipe(x0,y0,t.clientX-x0,t.clientY-y0); // on the screen itself, whichever way the set lies
  el.addEventListener("touchstart",e=>{const t=e.touches[0]; x0=t.clientX; y0=t.clientY; t0=e.timeStamp; axis=null; v0=muted?0:vlev(); vTick=null},{passive:true});
  el.addEventListener("touchmove",e=>{if(e.touches.length>1||(e.target.closest&&e.target.closest("#lxStrip"))) return; const [dx,dy]=along(e.touches[0]);
    if(!axis){if(Math.max(Math.abs(dx),Math.abs(dy))<14) return; axis=dy>0&&dy>=Math.abs(dx)&&pullZone(y0)?"pull":sys(e.touches[0])?"sys":Math.abs(dx)>Math.abs(dy)?"across":full()?"vol":"page"} // in the page, up and down scroll it; "sys": Android's bar coming back
    if(axis==="pull"){e.preventDefault(); return} // the refresh has it (the phone app, below)
    if(axis!=="vol") return; e.preventDefault();
    const r=el.getBoundingClientRect(), span=(turned()?r.width:r.height)*.75||300, v=Math.max(0,Math.min(100,Math.round(v0-dy/span*100)));
    if(v===Math.round(muted?0:vlev())) return; const n=Math.round(v/10); if(vTick!==null&&n!==vTick) appHaptic("tick"); vTick=n; setVol(v)},{passive:false}); // setVol shows the level, as the Volume knob does
  el.addEventListener("touchend",e=>{if(e.target.closest&&e.target.closest("#lxStrip")) return; // a swipe along Latest Mix's carousel scrolls it, not the channel
    if(axis==="vol"){e.preventDefault(); return} // the volume followed the finger
    if(axis==="pull"){e.preventDefault(); return}
    if(axis==="sys"||!axis&&sys(e.changedTouches[0])) return; // Android's bar came back: that is all the swipe did
    const [dx,dy]=along(e.changedTouches[0]); if(e.timeStamp-t0>800||Math.max(Math.abs(dx),Math.abs(dy))<45) return;
    if(Math.abs(dx)>Math.abs(dy)){e.preventDefault(); tune(cur+(dx<0?1:-1)); if(retro) osdChannel(cur); else showBanner()}
    else if(!axis&&full()){e.preventDefault(); setVol((muted?0:vlev())+(dy<0?10:-10))}},{passive:false})} // a flick too quick for any move between: a step, as before
// Also on .static and .card: both sit above fsCatch/tapCatch while a glitch or "Coming up next" is showing, so without
// their own listener a swipe during either would be swallowed instead of changing channel.
swipeSurf($("fsCatch")); swipeSurf(document.querySelector(".crt-glass")); swipeSurf($("tapCatch")); swipeSurf($("static")); swipeSurf($("card"));
// iPhone Safari can't put a page in true full screen; once per visit, say how: add OGTV to the Home Screen
if(!APP&&/iPhone|iPod/.test(navigator.userAgent)&&!(navigator.standalone||matchMedia("(display-mode: standalone)").matches)){
  let shown=false; try{shown=sessionStorage.getItem("ogtv-ios-tip")==="1"}catch(e){}
  if(!shown) setTimeout(()=>{const tip=document.createElement("button"); tip.className="ios-tip"; tip.type="button";
    tip.innerHTML="For true full screen, tap <b>Share</b> then <b>Add to Home Screen</b>. Swipe to change channel.";
    tip.addEventListener("click",()=>tip.remove()); document.body.appendChild(tip); setTimeout(()=>tip.remove(),9000);
    try{sessionStorage.setItem("ogtv-ios-tip","1")}catch(e){}},6500)}
// Full screen shows the whole programme, 16:9, with black at the sides of a wider screen (a phone) or over and under it on a taller
// one. Two fingers spread on the picture enlarge it until it covers the screen, and pinched bring it back, as in YouTube's own app (by
// request, 13 Dec 2026: "make default video as default and make it true full screen if someone glides it as youtube does it"), in the
// plain look and the retro set; on a computer, the trackpad's pinch, or Ctrl and the wheel. The picture follows the fingers. It holds
// over channel changes until full screen is left, so each full screen starts with the whole picture. Enlarged, a phone loses about a
// tenth off the top and the foot (which also takes off the black strips many programmes have of their own); sport loses it all at the
// top, its score being at the foot.
// Nothing to enlarge where the shapes already match, in Radio, or on a screen so long or square that a quarter of the picture would go
let filled=false, pinch=null;
function fillScale(){const sc=$("screen"), k=sc.clientWidth/sc.clientHeight/(16/9); return roomFull()&&!radio&&k>.8&&k<1.36&&Math.abs(k-1)>.008?Math.max(k,1/k):1}
function fillPicture(z){if(!roomFull()) filled=false; const sc=$("screen"), max=fillScale(), at=z===undefined?(filled?max:1):z, on=max>1&&(filled||z!==undefined);
  sc.classList.toggle("fill",on); if(!on) return; const low=CHANNELS[cur]&&CHANNELS[cur].group==="Sports"?.5:0; // how far the trim moves from the foot to the top
  sc.style.setProperty("--fill-z",at.toFixed(4)); sc.style.setProperty("--fill-y",sc.clientWidth/sc.clientHeight>16/9?(-low*(at-1)*100).toFixed(2)+"%":"0%")}
function setFilled(on){const was=filled; filled=on&&fillScale()>1; fillPicture(filled?undefined:1); if(!filled) setTimeout(()=>{if(!filled&&!pinch) fillPicture()},320); // it settles back to its own size first, then lets go
  if(was===filled) return; appHaptic("tune"); let n=$("fillNote"); if(!n){n=document.createElement("div"); n.className="fill-note"; n.id="fillNote"; n.setAttribute("role","status"); $("screen").append(n)}
  n.textContent=filled?"Filling the screen":"Whole picture"; n.classList.remove("on"); void n.offsetWidth; n.classList.add("on")}
{const gap=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY), rm=$("room"), on={capture:true,passive:false};
  rm.addEventListener("touchstart",e=>{if(e.touches.length===2&&roomFull()&&!pinch) pinch={d:Math.max(20,gap(e)),max:fillScale(),from:filled,z:0}},{capture:true,passive:true});
  rm.addEventListener("touchmove",e=>{if(!pinch) return; e.preventDefault(); e.stopPropagation(); if(e.touches.length<2||pinch.max<=1) return; // two fingers are never a swipe, a volume slide or a refresh
    const r=gap(e)/pinch.d, lo=1, hi=pinch.max, raw=(pinch.from?hi:lo)*r; pinch.z=raw>hi?hi+(Math.min(raw,hi*2)-hi)*.06:raw<lo?lo-(lo-Math.max(raw,.4))*.06:raw;
    $("screen").classList.add("pinching"); fillPicture(pinch.z)},on);
  const end=e=>{if(!pinch) return; e.stopPropagation(); if(e.cancelable) e.preventDefault(); if(e.touches.length) return; const p=pinch; pinch=null; $("screen").classList.remove("pinching"); if(!p.z) return;
    const part=(p.z-1)/(p.max-1); setFilled(p.from?part>.7:part>.3)}; // a third of the way is enough, either way
  rm.addEventListener("touchend",end,on); rm.addEventListener("touchcancel",end,on);
  let w=0, wT=0; rm.addEventListener("wheel",e=>{if(!e.ctrlKey||!roomFull()) return; e.preventDefault(); clearTimeout(wT); wT=setTimeout(()=>w=0,250); w-=e.deltaY; if(Math.abs(w)>18&&w>0!==filled){setFilled(w>0); w=0}},{passive:false})}
if(window.ResizeObserver) new ResizeObserver(()=>{if(!pinch) fillPicture()}).observe($("screen"));
function onFullscreenChange(){const sc=$("screen"); fillPicture(); document.documentElement.classList.toggle("room-full",roomFull()); setOn(); if(retro) vfd(); // the page beneath the full-window TV isn't drawn (css: .room-full). The set's readout measured again at its new size (vfd)
  $("keyFs").textContent=roomFull()?"Exit full screen":"Full screen";
  sc.classList.toggle("pseudo-fs",roomFull()&&!retro); // plain look: the bare screen fills the room
  if(!roomFull()) try{screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch(e){}
  if(isFull()){browse=cur; showBanner(); wakeUI(false); sc.classList.remove("ui-idle")}
  else {clearTimeout(uiTimer); clearTimeout(bannerTimer); sc.classList.remove("strip-on","banner-on","fs-idle","digits-on"); wakeSmall()}} // back to normal view: its buttons show, then fade
document.addEventListener("fullscreenchange",onFullscreenChange);
document.addEventListener("webkitfullscreenchange",onFullscreenChange);
/* Retro camcorder look, remembered per browser */
let retro=!APP; try{localStorage.removeItem("ogtv-retro"); const s=sessionStorage.getItem("ogtv-retro"); retro=TV_APP?s==="1":PHONE_APP?false:s!=="0"}catch(e){} // every visit and channel page opens in retro, the TV app in the plain look; a change lasts for this tab (or app session) only
// The TV set, with its panel of knobs and keys: the retro look's (the phone app's console, upright, has none: phoneLook)
function setOn(){$("set").classList.toggle("on",retro)}
function setRetro(on){retro=on; if(!on) staticSound.stop(); if(!on&&radio&&radioKind(cur)!=="music") applyRadio(false); $("main-tv").classList.toggle("retro-on",on); $("screen").classList.toggle("retro",on); setOn(); knobs(); if(on){vfd(); if(restDone) setArt()} $("retro").setAttribute("aria-pressed",on); $("retroFs").setAttribute("aria-pressed",on);
  try{sessionStorage.setItem("ogtv-retro",on?"1":"0")}catch(e){} osd(); if(staticOn) updateStaticInfo(); // turning retro on mid-tune-in: fill it in, not a blank green box
  if(on){if(radio) setFx(FX_RADIO); else setFx(fxStart())} // the knob shows Radio exactly when Radio is on; otherwise where it stands for this channel, its effects with it (after Normal the old ones stayed on)
  if(roomFull()) onFullscreenChange()} // already full screen: stay full screen, in the other look
function osd(){if(!retro)return; const d=new Date(tvNow()+IST), p=n=>String(n).padStart(2,"0");
  $("osdTime").textContent=`${MONTHS[d.getUTCMonth()].toUpperCase()} ${p(d.getUTCDate())} ${d.getUTCFullYear()}
${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`}
// The TV set's knobs turn like real ones: drag round, scroll, or arrow keys when focused. Channel steps
// through the dial and tunes where you let go (a plain click is the next channel); volume sets the level
// 0–100 as you turn (a plain click is sound on or off). A green on-screen readout shows where you are.
const TAG_NAMES={kishore:"Kishore Kumar",mukesh:"Mukesh",lata:"Lata Mangeshkar",rafi:"Mohammed Rafi","60s":"the 60s","70s":"the 70s","80s":"the 80s",bulletin:"DD bulletins",roundup:"the day's roundup",reports:"ground reports",updates:"latest updates",analysis:"analysis",deep:"deep dives",coke:"Coke Studio",inst:"instrumental",vocal:"vocal",dd:"Doordarshan",mytho:"mythology",auto:"cars & bikes",explain:"explainers",
  india:"India",world:"world",deep:"deep dives",learn:"learning",review:"reviews",scenic:"scenic",walk:"walks",sports:"sports fitness",army:"army training",soviet:"Soviet-style training",kahani:"kahaniyan",kavi:"kavi sammelan",mushaira:"mushaira",sitcom:"family sitcoms",olympic:"the Games",kbc:"KBC",dailybrief:"The Daily Brief",zmarkets:"Markets by Zerodha",firstsports:"First Sports",latest:"latest highlights",talent:"Hustle & I-Popstar",vantagenew:"Vantage, latest",vantage:"Vantage",palki:"Palki Sharma",fpshows:"Firstpost shows",igr:"IGR",trending:"trending",voices:"voices",stars:"stars",indie:"indie",chart:"charts",worldcharts:"world charts",alltime:"all-time hits",telugu:"Telugu",tamil:"Tamil",malayalam:"Malayalam",kannada:"Kannada",classic:"classics",ashtak:"Hanuman Ashtak",mrityunjay:"Mahamrityunjay Mantra",chalisa:"Hanuman Chalisa",punjabi:"Punjabi",dhh:"desi hip-hop",rap:"rap",rock:"rock",phonk:"phonk",tourism:"tourism",heritage:"heritage",food:"food",folk:"folk",prime:"India's big moments",f1:"F1 & MotoGP",tennis:"tennis",fixtures:"international fixtures",more:"golf, cycling & swimming",workout:"workouts",yoga:"yoga",news:"news"}; // how a part's tag reads in "On air because"
let vol=70; try{const v=+localStorage.getItem("ogtv-vol"); if(v>0&&v<=100) vol=v}catch(e){}
// The phone app: one volume, the phone's own, as on a real set. The Volume knob shows and sets it (the app says where it is:
// appVol), the phone's volume keys turn the knob, and the player itself stays at full
let appVol=null; if(PHONE_APP) vol=100;
const vlev=()=>PHONE_APP&&appVol!==null?appVol:vol;
const CH_STEP=360*5/CHANNELS.length, VOL_DEG=2.7, VOL_MIN=-135; // all the channels take five turns of the knob; volume sweeps -135° (silent) to +135° (full)
// The Channel knob's angle keeps counting as it turns, so each change moves it the short way round (never a spin back)
let chIdx=cur, chAngle=cur*CH_STEP;
function chRot(){const n=CHANNELS.length; let d=((cur-chIdx)%n+n)%n; if(d>n/2) d-=n; chAngle+=d*CH_STEP; chIdx=cur; return chAngle}
let osdTimer=0;
function tvOsd(html){const o=$("tvOsd"); o.innerHTML=html; o.classList.add("on"); clearTimeout(osdTimer); osdTimer=setTimeout(()=>o.classList.remove("on"),1600)}
const osdChannel=i=>tvOsd(`<b>CH ${String(CHANNELS[i].n).padStart(2,"0")}</b> ${esc(CHANNELS[i].name.toUpperCase())}`);
const osdVolume=()=>tvOsd(`<b>VOLUME</b> <span class="vbars">${"<i></i>".repeat(Math.round((muted?0:vlev())/5))}</span> ${muted?"MUTE":vlev()}`);
// The panel's display: channel number in big digits, name in the pixel font; long names scroll
// The set's channel readout: a name too long for it slides along, as a VFD's does. Measured whenever the set comes into view or
// changes size (setRetro, onFullscreenChange, a resize), not only on a change of channel: the phone app opens as its console,
// where the set isn't drawn, so the measure came out 0 and a long name was cut in full screen ("LATEST MI", by report 12 Dec 2026)
let vfdT=0; addEventListener("resize",()=>{clearTimeout(vfdT); vfdT=setTimeout(()=>{if(retro) vfd()},250)});
function vfd(){const c=CHANNELS[cur], name=$("vfdName"), box=name.parentElement, txt=c.name.toUpperCase();
  $("vfdN").textContent=String(c.n).padStart(2,"0");
  if(name.textContent!==txt){name.textContent=txt; box.classList.remove("scroll"); name.style.removeProperty("--dist")} // another channel: its name from the start
  requestAnimationFrame(()=>{const over=name.scrollWidth-box.clientWidth, d=over>2?-(over+8)+"px":"";
    if(d===name.style.getPropertyValue("--dist")&&box.classList.contains("scroll")===!!d) return; // measured as before: a slide under way carries on (a phone browser's address bar, coming and going as the page scrolls, resizes it)
    box.classList.remove("scroll"); name.style.removeProperty("--dist");
    if(d){void box.offsetWidth; name.style.setProperty("--dist",d); name.style.setProperty("--dur",Math.max(4,over/14)+"s"); box.classList.add("scroll")}})}
function knobs(){$("keyMute").setAttribute("aria-pressed",muted); $("keyMute").textContent=muted?"Sound":"Mute"; $("knobCh").style.setProperty("--rot",chRot()+"deg"); $("knobVol").style.setProperty("--rot",(VOL_MIN+(muted?0:vlev())*VOL_DEG)+"deg")}
function setVol(v){if(PHONE_APP&&appVol!==null){appVol=Math.max(0,Math.min(100,Math.round(v))); toApp({t:"vol",v:appVol}); if(appVol>0&&muted) setSound(true); else knobs(); osdVolume(); return}
  vol=Math.max(0,Math.min(100,Math.round(v))); try{localStorage.setItem("ogtv-vol",vol)}catch(e){}
  if(MODE==="yt"&&player) player.setVolume(vol);
  if(vol===0&&!muted) setSound(false); else if(vol>0&&muted) setSound(true); else knobs();
  osdVolume()}
// Drag a knob round its centre; onTurn gets the total degrees turned so far, onDone when let go. A press without turning is a click:
// onClick gets 1 (up) or -1 (down): the pointer moves one step towards where you click, clockwise (up) for a click just
// clockwise of it, anticlockwise (down) for one just anticlockwise. It's measured from where the pointer really is on
// screen, so it works the same at any angle and on a set turned on its side.
function turnable(el,{onTurn,onDone,onClick}){
  let start=null;
  const ang=e=>{const r=el.getBoundingClientRect(); return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI};
  el.addEventListener("pointerdown",e=>{e.preventDefault(); el.setPointerCapture(e.pointerId); const r=el.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2, q=el.querySelector("i").getBoundingClientRect();
    const toward=(Math.atan2(e.clientY-cy,e.clientX-cx)-Math.atan2(q.top+q.height/2-cy,q.left+q.width/2-cx))*180/Math.PI;
    start={a:ang(e),last:ang(e),turned:0,x:e.clientX,y:e.clientY,moved:false,side:((toward%360+540)%360-180)>=0?1:-1}; el.classList.add("turning")});
  el.addEventListener("pointermove",e=>{if(!start||start.sys)return; const a=ang(e); let d=a-start.last; if(d>180)d-=360; if(d<-180)d+=360;
    start.last=a; start.turned+=d;
    if(!start.moved&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>5){start.moved=true; if(sysSwipe(start.x,start.y,e.clientX-start.x,e.clientY-start.y)){start.sys=true; return}} // a swipe in from the edge, bringing Android's bar back (sysSwipe): not a turn
    if(start.moved) onTurn(start.turned)});
  const end=()=>{if(!start)return; const st=start; start=null; el.classList.remove("turning"); if(st.sys) return knobs(); st.moved?onDone(st.turned):onClick(st.side)};
  el.addEventListener("pointerup",end); el.addEventListener("pointercancel",end);
}
let chPreview=0;
turnable($("knobCh"),{
  onTurn:d=>{$("knobCh").style.setProperty("--rot",(chAngle+d)+"deg"); const p=(cur+Math.round(d/CH_STEP)+CHANNELS.length*10)%CHANNELS.length; if(p!==chPreview) appHaptic("tick"); chPreview=p; osdChannel(chPreview)},
  onDone:()=>{chPreview!==cur?tune(chPreview):knobs()},
  onClick:side=>{if(!started) start(); tune(cur+side); osdChannel(cur)}});
let volAtStart=vol, volTick=null;
$("knobVol").addEventListener("pointerdown",()=>{volAtStart=muted?0:vlev(); volTick=null});
turnable($("knobVol"),{
  onTurn:d=>{const v=volAtStart+d/VOL_DEG, n=Math.round(v/5); if(n!==volTick){if(volTick!==null) appHaptic("tick"); volTick=n} setVol(v)},
  onDone:()=>{},
  onClick:side=>{if(!started) start(); if(side<0){if(!muted) setVol(vlev()-10); else osdVolume()} else setVol((muted?0:vlev())+10)}}); // muted counts as 0, so up is always one step
$("knobCh").addEventListener("wheel",e=>{e.preventDefault(); tune(cur+(e.deltaY>0?1:-1)); osdChannel(cur)},{passive:false});
$("knobVol").addEventListener("wheel",e=>{e.preventDefault(); setVol((muted?0:vlev())+(e.deltaY>0?-5:5))},{passive:false});
$("knobCh").addEventListener("keydown",e=>{const k=e.key; if(!/^Arrow/.test(k)) return; e.preventDefault(); e.stopPropagation();
  tune(cur+(k==="ArrowRight"||k==="ArrowUp"?1:-1)); osdChannel(cur)});
$("knobVol").addEventListener("keydown",e=>{const k=e.key; if(!/^Arrow/.test(k)) return; e.preventDefault(); e.stopPropagation();
  setVol((muted?0:vlev())+(k==="ArrowRight"||k==="ArrowUp"?5:-5))});
$("retro").addEventListener("click",()=>{setRetro(!retro); if(retro) track("retro-on","Retro mode on")});
$("retroFs").addEventListener("click",()=>{setRetro(!retro); if(retro) track("retro-on","Retro mode on"); wakeUI(false)});
/* Help: everything about using OGTV, in a dialog from the button beside Retro mode (or H). Its topics jump within it */
const help=$("help");
function openHelp(){if(help.open) return; helpLinks(); try{help.showModal()}catch(e){help.setAttribute("open","")} help.scrollTop=0; track("help","Help opened")}
// Help's jumps point at this very page (its address now, the channel's), not "#h-…" alone, which the page's <base href="/">
// made the home page: should a tap ever get past the handler below, it only moves within the page, never reloads it or, in
// the phone app, opens the browser (by request, 11 Dec 2026)
function helpLinks(){const here=location.pathname+location.search;
  help.querySelectorAll('a[href^="#"],a[data-jump]').forEach(a=>{if(!a.dataset.jump) a.dataset.jump=a.getAttribute("href"); a.setAttribute("href",here+a.dataset.jump)})}
const closeHelp=()=>{try{help.close()}catch(e){help.removeAttribute("open")}};
["helpBtn","helpFs","keyHelp"].forEach(id=>$(id).addEventListener("click",openHelp)); // the header, beside Retro mode in full screen, the TV set
$("helpClose").addEventListener("click",closeHelp);
help.addEventListener("click",e=>{if(e.target===help) closeHelp()}); // a click on the dimmed page around it
help.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("a[data-jump]"); if(!a) return; e.preventDefault(); // every jump within Help (its contents and the links in its text): the page's <base href="/"> made "#h-latest" a link to the home page, which reloaded the website and opened the phone app's links in the browser (11 Dec 2026)
  const t=help.querySelector(a.dataset.jump); if(t) help.scrollTo({top:t.offsetTop-help.querySelector(".help-top").offsetHeight-6,behavior:smooth()})});
/* Subtitles: the CC button didn't reliably work, so it's off the page for now -- always off, reapplied as each video
   starts in case YouTube or the browser tries to turn its captions on by itself. */
function applySubs(){if(MODE!=="yt"||!player)return;
  try{player.setOption("captions","track",{}); player.unloadModule("captions")}catch(e){}}
// The TV set's push keys: the same controls as the on-screen buttons, which step aside while the set is showing
$("keyFs").addEventListener("click",toggleFullscreen);
$("home").addEventListener("click",()=>{if(!roomFull()) toggleFullscreen()}); // Home is full screen in the current look (retro by default)
/* Retro's mode knob, where Exit retro was. Each setting peels off one more effect: Full (all of it), Steady (no tracking
   band sweeping down), Tinted (the tape colour and contrast but no lines or grain), Clean (no VCR effects at all), Quiet
   (no static hiss on channel changes), Radio (Quiet, with the radio screen: see Radio below), Normal (retro off;
   in full screen that swaps to the plain full-screen look). Every visit and reload starts at Tinted, and on the sports
   channels at Clean (fxStart). */
const FX_NAMES=["Full","Steady","Tinted","Clean","Quiet","Radio","Normal"], FX_DEG=[-90,-60,-30,0,30,60,90], FX_OFF=6, FX_RADIO=5;
let radio=false, radioAuto=false, radioChoice=RESUME&&RESUME.radio||{}; // Radio mode (below), declared before the knob reads it; the rest: Radio on music channels by default (radioFor)
// Where the knob starts: Tinted; Clean on the sports channels (by request, 15 Dec 2026: "the default mode in all the sports channels
// should be clean", "in normal mode too": in the normal look their picture has no tape colour either, css .clear; the knowledge
// channels were asked for and then left out), and everywhere in the TV app (no effects on the picture, which a TV redraws slowly).
// Turned by hand, the setting holds for that kind of channel, sport or the rest, for the visit
const CLEAR_GROUPS=["Sports"], fxKind=i=>CHANNELS[i]&&CLEAR_GROUPS.includes(CHANNELS[i].group)?CHANNELS[i].group:"rest", fxChoice={};
const fxStart=(i=cur)=>{const k=fxKind(i); return k in fxChoice?fxChoice[k]:TV_APP||k!=="rest"?3:2};
function fxFor(i){$("screen").classList.toggle("clear",fxKind(i)!=="rest"); if(!radio&&fxLevel!==fxStart(i)) setFx(fxStart(i))} // at every change of channel, after Radio's turn (radioFor)
function turnFx(n){n=Math.max(0,Math.min(FX_OFF,n)); if(n<FX_RADIO) fxChoice[fxKind(cur)]=n; setFx(n,true)} // by hand
let fxLevel=fxStart();
function showFx(n){$("knobMode").title="Mode: "+FX_NAMES[n]; $("knobMode").style.setProperty("--rot",FX_DEG[n]+"deg")}
function setFx(n,osdToo){n=Math.max(0,Math.min(FX_OFF,n)); if(osdToo) tvOsd(`<b>MODE</b> ${FX_NAMES[n].toUpperCase()}`);
  if(n===FX_OFF){delete fxChoice[fxKind(cur)]; fxLevel=fxStart(); showFx(fxLevel); setRetro(false); return} // back at the start setting next time; a music channel stays a radio in the normal look, any other channel goes back to its picture (setRetro; by request, 29 Nov 2026)
  fxLevel=n;
  const sc=$("screen"); sc.classList.toggle("fx-steady",n>=1); sc.classList.toggle("fx-nolines",n>=2); sc.classList.toggle("fx-clean",n>=3);
  if(n>=4) staticSound.stop(); showFx(n);
  if(retro&&(n===FX_RADIO)!==radio) applyRadio(n===FX_RADIO)} // the knob at Radio is Radio on
let fxPreview=0;
turnable($("knobMode"),{
  onTurn:d=>{const f=Math.max(0,Math.min(FX_OFF,fxLevel+Math.round(d/30))); if(f!==fxPreview) appHaptic("tick"); fxPreview=f; $("knobMode").style.setProperty("--rot",FX_DEG[fxPreview]+"deg"); tvOsd(`<b>MODE</b> ${FX_NAMES[fxPreview].toUpperCase()}`)},
  onDone:()=>turnFx(fxPreview),
  onClick:side=>turnFx(fxLevel+side)});
$("knobMode").addEventListener("wheel",e=>{e.preventDefault(); turnFx(fxLevel+(e.deltaY>0?1:-1))},{passive:false});
$("knobMode").addEventListener("keydown",e=>{const k=e.key; if(!/^Arrow/.test(k)) return; e.preventDefault(); e.stopPropagation();
  turnFx(fxLevel+(k==="ArrowRight"||k==="ArrowUp"?1:-1))});
setFx(fxLevel);
/* ---------- Radio (by request) ----------
   The sound of whatever is on, with the TV's screen as a radio's face in the interlude's style: the channel, the song or
   programme, who made it, its time and what's next, and a turning record. YouTube's player keeps playing in a
   window on it: in full screen, large, on the left (13 Dec 2026); in the page 200 x 200, the smallest YouTube allows: YouTube's rules don't
   allow hiding the picture or covering the player (the user chose this over hiding it, 21 Nov). On the retro TV, Radio
   is a setting of the Mode knob, between Quiet and Normal. Every visit starts with it off (by request). */
function renderRadio(){if(!radio) return; const ch=CHANNELS[cur], now=chNow(), s=onNow(); if(!s) return; const nx=s.pending?null:upNext();
  const by=s.live||s.pending||s.menu?"":ytChannel(s), el=$("radioScreen");
  const h=`<span class="rd-kicker">Radio · ${ch.n} ${esc(ch.name)}</span><h2 class="rd-title">${s.live?LIVEDOT:""}${esc(onAir(s))}</h2>`
    +`<p class="rd-by">${esc(/^YouTube Charts/.test(by)?ch.en:by)}${by?" · ":""}${s.pending||s.menu?"":s.live?"Live":fmt(s.start)+" – "+fmt(s.end)}</p>`
    +`<span class="rd-play"><span class="vinyl rd-disc" aria-hidden="true"><i class="vinyl-grooves"></i><i class="vinyl-sweep"></i><i class="vinyl-label"></i><i class="dk-hole"></i></span><i class="rd-bar"><i id="rdBar"></i></i></span>`
    +(nx?`<p class="rd-next">${soOn()?"Then live":"Next at "+fmt(nx.start)} · ${esc(onAir(nx))}</p>`:"");
  $("screen").classList.toggle("rd-art",!s.pending&&!s.live&&(!!ch.audio||!!s.v.heard||/ - Topic$/i.test(by))); // a song's audio track ("… - Topic"): its cover is square (css, full screen)
  if(el._h!==h){el._h=h; el.innerHTML=h} // rewritten only when it changes
  const b=$("rdBar"); if(b) b.style.width=s.live?"100%":s.pending||s.menu?"0%":Math.max(0,Math.min(100,(now-s.start)/(s.end-s.start)*100)).toFixed(1)+"%"}
function applyRadio(on){radio=on; $("screen").classList.toggle("radio",on); fillPicture(); ["radio","radioFs"].forEach(id=>$(id).setAttribute("aria-pressed",on));
  if(!radioAuto) radioChoice[radioKind(cur)]=on; // turned on or off by hand: that holds for this kind of channel for the rest of the visit
  if(on){renderRadio(); track("radio-on","Radio on")}}
function setRadio(on){if(retro) setFx(on?FX_RADIO:fxStart(),true); else applyRadio(on)} // on the retro TV the Mode knob turns: to Radio, or back to where it stood or starts (by request)
// Radio is the default on music channels (by request, 29 Nov 2026): tuning to one (or opening OGTV on one) turns it on, and
// tuning to any other channel turns it off again, the retro TV's Mode knob going back to where it was. Turning Radio on or off
// by hand holds for that kind of channel (music, or the rest) for the rest of the visit.
const radioKind=i=>CHANNELS[i]&&CHANNELS[i].group==="Music"?"music":"tv";
function radioFor(i){const k=radioKind(i), want=(!PHONE_APP||lookNow==="full")&&(k in radioChoice?radioChoice[k]:k==="music"&&!TV_APP); if(want===radio) return; // the TV app shows every channel's picture unless Radio is chosen (by request, 29 Nov 2026)
  radioAuto=true;
  try{if(retro) setFx(want?FX_RADIO:fxStart(i)); else applyRadio(want)}
  finally{radioAuto=false}}
$("radio").addEventListener("click",()=>setRadio(!radio));
// From start, and back live (see startOver at the top)
function fromStart(){const s=slotAt(CHANNELS[cur],tvNow()); if(MODE!=="yt"||!s||s.live||s.pending||s.menu) return; // a live broadcast is never seeked
  if(!started) return;
  startOver={ch:cur, s, shift:tvNow()-s.start, at:Date.now()}; pausedAt=0; track("from-start","From start: "+CHANNELS[cur].name);
  playingKey=null; tick(); showBanner(); if(retro) tvOsd("<b>FROM START</b>"); if(guideBuilt) renderGuide()}
function goLive(){if(!soOn()) return; startOver=null; playingKey=null; tick(); showBanner(); if(retro) tvOsd("<b>LIVE</b>"); if(guideBuilt) renderGuide()}
const toggleStart=()=>CHANNELS[cur].menu?toggleMix():soOn()?goLive():fromStart(); // on Latest Mix, the carousel of the mix
function startBtns(){const pk=pickOn(), on=soOn(), s=on||pk?null:slotAt(CHANNELS[cur],tvNow()), can=pk||on||MODE==="yt"&&!!s&&!s.live&&!s.pending&&!s.menu, live=!!(s&&s.live), k=pk+"|"+on+"|"+can+"|"+live+"|"+(pk&&mixPinned); if(k===startShown) return; startShown=k; // live: a telecast has no start to go to, so the button goes rather than stand there greyed (by report, 13 Dec 2026)
  for(const [id,w] of [["startBtn",20],["startFs",22]]){const b=$(id); b.setAttribute("aria-pressed",on||pk&&mixPinned); b.disabled=!can; b.hidden=live;
    b.innerHTML=(pk?LIST_ICON:on?LIVE_ICON:RESTART_ICON).replace(/width="20" height="20"/,`width="${w}" height="${w}"`);
    b.setAttribute("aria-label",pk?"The mix":on?"Back to live":"From start"); b.title=pk?"The mix: the videos to pick from (B)":on?"Back to live (B)":"From start: this programme from its beginning (B)"}
  const kb=$("keyStart"); kb.setAttribute("aria-pressed",on||pk); kb.disabled=!can; kb.textContent=pk?"The mix":on?"Go live":"From start"}
$("startBtn").addEventListener("click",toggleStart);
$("startFs").addEventListener("click",()=>{toggleStart(); wakeUI(false)});
$("keyStart").addEventListener("click",toggleStart);
$("radioFs").addEventListener("click",()=>{setRadio(!radio); wakeUI(false)});
$("keyMute").addEventListener("click",()=>{if(!started) start(); if(MODE==="yt"&&player){toggleSound(); osdVolume()}});
setRetro(retro); vfd();
try{localStorage.removeItem("ogtv-radio")}catch(e){} // nothing about Radio is remembered between visits (this once was)
if(document.querySelector('meta[name="ogtv-mode"][content="radio"]')) setRadio(true); // the radio page (/for/indian-radio/) opens as a radio
else radioFor(cur); // otherwise Radio if OGTV opens on a music channel (radioFor above)
fxFor(cur); // and Clean if it opens on a sports channel
// The site opens straight into full screen (the plain look, or the TV set if retro is on for this tab): it fills
// the window at once, and the first tap or key makes it true full screen (browsers only allow that after the
// visitor does something). Exit full screen leaves it.
function autoFull(){
  if(PHONE_APP){phoneLook(); addEventListener("resize",phoneLook); return} // the phone app: the console upright, full screen sideways
  if(!TV_APP&&matchMedia("(pointer:coarse) and (hover:none)").matches) return; // phones and tablets open in the normal view; Maximize is a tap away
  if(document.fullscreenElement||document.webkitFullscreenElement) return; const room=$("room"); room.classList.add("pseudo-fs"); onFullscreenChange(); // the page may have opened so already (index.html's boot line: no jump), the rest follows here
  if(TV_APP) return; // the app is full screen already
  const up=e=>{removeEventListener("click",up,true); removeEventListener("keydown",up,true);
    if(!room.classList.contains("pseudo-fs")||(e.target.closest&&e.target.closest("#keyFs,#knobMode,#fs,#home,#helpFs,#keyHelp"))||e.key==="Escape") return;
    const req=room.requestFullscreen||room.webkitRequestFullscreen; if(!req) return;
    if(!started){const w=setInterval(()=>{if(!started)return; clearInterval(w); // full screen sits above the intro, so it waits for the iris
      if(navigator.userActivation&&!navigator.userActivation.isActive){addEventListener("click",up,true); addEventListener("keydown",up,true); return} goFull()},100); return}
    goFull()};
  const goFull=()=>{if(!room.classList.contains("pseudo-fs"))return; fullAskedAt=Date.now(); const r=(room.requestFullscreen||room.webkitRequestFullscreen).call(room);
    if(r&&r.then) r.then(()=>{room.classList.remove("pseudo-fs"); if(screen.orientation&&screen.orientation.lock) screen.orientation.lock("landscape").catch(()=>{})}).catch(()=>{})};
  addEventListener("click",up,true); addEventListener("keydown",up,true);
}
autoFull();
// In the TV on the page a tap on the picture pauses or plays, as YouTube's own tap did; the picture itself no longer
// takes touches, so YouTube's double-tap skip (±10 s) is gone. No double tap does anything: a quick second tap is
// ignored, and the tap that turns the sound on doesn't also pause.
let lastTap=0, fullAskedAt=0;
$("tapCatch").addEventListener("click",()=>{if(idleTap){idleTap=false; return} const now=Date.now(); if(now-lastTap<400||now-soundTapAt<800) return; lastTap=now; togglePause()});
// Full screen in the plain look: a click pauses or plays too, except the click that made it true full screen or turned
// the sound on, and except while the channel strip is open (that click just closes it, so browsing doesn't pause)
$("fsCatch").addEventListener("click",()=>{if($("screen").classList.contains("strip-on")){closeStrip(); return}
  const now=Date.now(); if(now-lastTap<400||now-soundTapAt<800||now-fullAskedAt<600) return; lastTap=now;
  if(matchMedia("(hover:none) and (pointer:coarse)").matches){wakeUI(true); return} // a phone or tablet has no mouse to bring up the channel strip: a tap does (by request), with the buttons, Pause among them
  togglePause()});
// Maximized: Pause/Play sits with the full-screen buttons, and in retro mode a tap on the tube pauses or plays (not the
// click that turned on true full screen). The button follows the channel, however it was paused or played.
const PAUSE_ICON='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 6.2v11.6M14.8 6.2v11.6"/></svg>', PLAY_ICON='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 6.4v11.2L18 12z"/></svg>'; // ultra minimal, as all the icons (by request)
function playIcon(on){const b=$("pauseFs"); b.innerHTML=on?PAUSE_ICON:PLAY_ICON; b.setAttribute("aria-label",on?"Pause":"Play"); b.title=on?"Pause (K)":"Play (K)"}
{const p0=remote.playing,p1=remote.paused; remote.playing=()=>{p0(); playIcon(true)}; remote.paused=()=>{p1(); playIcon(false)}}
$("pauseFs").addEventListener("click",()=>{togglePause(); wakeUI(false)});
document.querySelector(".crt-glass").addEventListener("click",()=>{if(!retro||Date.now()-fullAskedAt<600) return; const now=Date.now(); if(now-lastTap<400) return; lastTap=now; togglePause()});

// After Coming up next the new programme isn't announced with static: the card stays up while it loads, then fades
// away once the picture is playing (or after 8 s at most), so the programme appears from behind it.
let handing=false, handTimer=0;
function handOver(){handing=true; clearTimeout(handTimer); handTimer=setTimeout(()=>{if(handing&&!picturePlaying()){showStatic(); hidePanel()} fadeCard()},8000)} // still not playing (a slow connection): the static takes over from the card, never YouTube's own loading frame
function picturePlaying(){try{return !!player&&player.getPlayerState()===YT.PlayerState.PLAYING}catch(e){return false}}
function fadeCard(){if(!handing)return; handing=false; clearTimeout(handTimer); const c=$("card"); c.classList.add("fading");
  setTimeout(()=>{if(!c.classList.contains("fading"))return; c.hidden=true; c.classList.remove("fading")},850)}
function showCard(msg){
  const now=tvNow(), ch=CHANNELS[cur], s=pickOn()?pickSlot():slotAt(ch,now); if(s.pending||s.menu) return; const nx=s.picked?s:slotAt(ch,s.end);
  handing=false; const card=$("card"); card.hidden=false; card.classList.remove("fading","held");
  card.classList.toggle("interlude",MODE==="yt"&&!msg); // fades up with the jingle's bloom
  if(MODE==="yt"){ // interstitial between programmes
    if(!msg){clearTimeout(bannerTimer); $("screen").classList.remove("banner-on"); $("set").classList.add("idle")} // the TV's red light is off between programmes // the channel banner never covers Coming up next
    if(!msg) interlude.start((s.end-now)/1000); // the jingle fills the gap
    card.innerHTML=`<span class="kicker">${msg?"Programme unavailable":"Coming up next"}</span>
      <h2>${esc(onAir(nx))}</h2><p>${esc(msg||catLabel(nx.v.cat)+" · "+langName(nx.v)+" · starts at "+fmt(nx.start))}</p>
      <span class="count" id="count"></span>`;
  }
}

// Desi Pop's covered songs play as their audio-only tracks: the scheduler swaps them in (heard, js/scheduler.js)
// The panel under the TV (what's on) and the channel record appear only once the picture is steady (by request): they go
// while the static's glitch covers a change of channel or programme, and come back when the programme has played
// unbroken for 1.2 s after the static clears (waitSteady). So a video YouTube starts and then gives up on (the next one
// is tried) never brings them back early, only for them to go again. If no picture comes within 15 s, they come back anyway.
const STEADY=1200;
let panelDue=false, panelTimer=0, steadyTimer=0;
function hidePanel(){panelDue=true; clearTimeout(steadyTimer); $("nowPanel").classList.add("tuning"); clearTimeout(panelTimer); panelTimer=setTimeout(revealPanel,15e3);
  if(typeof dialBusy==="function") dialBusy(true)} // the channel record below: a spinning disc meanwhile (js/dial.js)
function revealPanel(){panelDue=false; tuneFlip=false; clearTimeout(panelTimer); clearTimeout(steadyTimer); $("nowPanel").classList.remove("tuning"); if(typeof dialBusy==="function") dialBusy(false)}
function waitSteady(){clearTimeout(steadyTimer); let since=0;
  const look=()=>{if(!panelDue||staticOn) return; // the static is back: when it clears again, this starts over
    let on=false; try{on=player.getPlayerState()===YT.PlayerState.PLAYING}catch(e){}
    since=on?since||Date.now():0;
    if(since&&Date.now()-since>=STEADY) revealPanel(); else steadyTimer=setTimeout(look,200)};
  look()}
function tick(){
  if(startOver&&startOver.ch!==cur&&!soFor(startOver.ch)){startOver=null; if(typeof dialRefresh==="function") dialRefresh()} // away too long, or its programme is over: that channel is live again
  const so=soOn()?startOver:null;
  if(so&&MODE==="yt"&&player&&playingKey==="so|"+slotKey(CHANNELS[cur],so.s)&&Date.now()-so.at>2500) try{ // the player's own position sets the channel's moment
    const st=player.getPlayerState(); if(player.getVideoData().video_id===so.s.v.id&&(st===YT.PlayerState.PLAYING||st===YT.PlayerState.PAUSED)) so.shift=tvNow()-(so.s.start+player.getCurrentTime()*1e3)}catch(e){}
  if(so&&tvNow()-so.shift>so.s.end+90e3){goLive(); return} // a backstop: its end never came
  const pk=pickOn();
  if(pk&&MODE==="yt"&&player&&playingKey==="pick|"+lxPick.n) try{ // the player's own position is the pick's moment, through pauses too
    const st=player.getPlayerState(); if(player.getVideoData().video_id===lxPick.v.id&&(st===YT.PlayerState.PLAYING||st===YT.PlayerState.PAUSED)) lxPick.start=tvNow()-player.getCurrentTime()*1e3}catch(e){}
  if(lxPick&&lxPick.ch!==cur) lxPick=null; // Latest Mix left: back there, it carries on with the next
  if(!ch0().menu&&mixOpen()) hideMix();
  if(pk&&tvNow()>pickSlot().end+90e3){nextInMix(); return} // a backstop: its end never came
  const real=tvNow(), now=chNow(), ch=CHANNELS[cur], s=pk?pickSlot():so?so.s:slotAt(ch,now);
  if(s.pending){tuningIn(ch,real); return} // its videos are still on their way (js/data.js)
  if(s.menu){menuIn(ch,real); return} // Latest Mix, nothing playing yet: its top video
  const nx=pk?null:so?upNext():slotAt(ch,s.end), key=pk?"pick|"+lxPick.n:(so?"so|":"")+slotKey(ch,s);
  if(ended&&!handing&&MODE==="yt"&&player){try{if(player.getPlayerState()===YT.PlayerState.PLAYING&&!atRealEnd()){ended=false; gapHushed=false; interlude.stop(); $("card").hidden=true; if(!muted) player.unMute()}}catch(e){}}
  let finishing=false; // the programme before is still on its last seconds (it started late): let it end first
  if(key!==playingKey&&playingKey&&!ended&&MODE==="yt"&&player&&now-playingEnd<30e3){try{finishing=player.getPlayerState()===YT.PlayerState.PLAYING&&player.getVideoData().video_id===playingId&&player.getDuration()-player.getCurrentTime()<=30}catch(e){}}
  $("clock").innerHTML=fmt(real)+"<small>IST</small>"; osd(); // the real time, also while a programme plays from its start
  $("chanbug").textContent=ch.n+" · "+ch.name;
  if(key!==playingKey&&!finishing){
    const hold=!!playingKey&&!/^(pending\||held$)/.test(playingKey)&&tvPaused(); // paused: the next programme waits too (holdPaused)
    if(playingKey&&!hold&&playingKey!=="held"&&reloadNow()&&!pk){resumeMark(); location.reload(); return} // never in place of a video just picked
    if(playingKey&&DATA&&DATA.staged()){swapFeed(); return tick()}
    if(/^pending\|/.test(playingKey||"")) tuneFlip=false; // its videos have come: the static names what plays
    const card=$("card"), handover=!!playingKey&&!card.hidden&&card.classList.contains("interlude"); // the programme follows Coming up next
    playingKey=key; playingId=s.v.id; playingKid=!!s.v.k||KIDS.has(s.v.id); playingEnd=s.end; ended=false; gapHushed=false; interlude.stop(); remote.meta(onAir(s),ch.n+" · "+ch.name); // next programme: the jingle fades out
    if(hold) holdPaused(s);
    else if(MODE==="yt"){held=handPaused=false; hidePauseScreen(); if(handover) handOver(); else {handing=false;card.hidden=true;showStatic(); hidePanel()} // always cover the switch -- harmless and invisible if the intro splash is still up, but closes any gap if it isn't
      // A hidden page (another tab or app in front, or a phone's screen off) keeps its player for the next programme, on
      // every device: the browser lets a player that is already playing carry on with sound, where a new one is held back,
      // silent, until the page is seen (on a phone too: by report, 23 Nov 2026, Brave played only the static's glitch and
      // never the next song). A touch screen then shows YouTube's own controls (see recreatePlayer): renewed on return.
      if((keepPlayer||document.hidden)&&player){player.loadVideoById(s.live?{videoId:s.v.id}:{videoId:s.v.id,startSeconds:Math.max(0,Math.floor((now-s.start)/1000))}); if(muted)player.mute(); else player.unMute(); if(document.hidden&&!keepPlayer&&!HOVER) renewDue=true}
      else recreatePlayer(s,now)}
    $("nowTitle").textContent=onAir(s);
    const hh=h=>String(Math.floor(h)%24).padStart(2,"0")+":"+String(Math.round(h%1*60)).padStart(2,"0"); // 6.5 → 06:30
    const hours=s.part.from===0&&s.part.to===24?"":`: ${hh(s.part.from)}–${hh(s.part.to)}`; // all-day blocks need no hours
    $("why").innerHTML=`<span>On air because</span><span class="chip">${esc(s.part.label)}${hours}</span>`
      +(s.live?"":`<span class="chip">${esc(catLabel(s.part.cat))}${s.part.tag?" · "+esc(TAG_NAMES[s.part.tag]||s.part.tag):""}${s.part.maxMin?" · under "+s.part.maxMin+" min":""}</span>`)
      +(ch.live&&!s.live&&liveNow(ch,now)?`<span class="chip">Nothing live right now</span>`:"");
    if(ch.live&&!s.live&&liveNow(ch,now)&&started) track("live-none-"+ch.live,ch.name+": nothing live");
    if(!so) $("next").innerHTML=s.live?`Live from <b>${esc(s.v.src)}</b>`:s.picked?(mixNext()?`Next in the mix: ${esc(mixNext().t)}`:""):nx.pending?"":`Next at <b>${fmt(nx.start)}</b>: ${esc(onAir(nx))}`;
    renderNowCard(); if(typeof dialRefresh==="function") dialRefresh(); // the record shows what is really on, after a skip too
  }
  if(so){const h=`Then live: ${esc(onAir(nx))}`; if($("next")._h!==h) $("next").innerHTML=$("next")._h=h} else $("next")._h="";
  $("nowTime").textContent=s.live?`LIVE · ${langName(s.v)}`:s.picked?`Latest Mix · ${LX_FMT.dur(s.v.sec)} · ${langName(s.v)}`:`${so?"From the start · ":""}${fmt(s.start)} – ${fmt(s.end)} · ${langName(s.v)}`;
  $("nowBar").style.width=s.live?"100%":((now-s.start)/(s.end-s.start)*100).toFixed(1)+"%";
  if(MODE==="yt"&&ended){const c=$("count");if(c){const r=Math.ceil((s.end-now)/1000);c.textContent=Math.floor(r/60)+":"+String(r%60).padStart(2,"0")}}
  if(radio) renderRadio(); // the radio's face keeps up: its progress each second, the programme when it changes
  startBtns();
}
// A channel whose videos are still on their way (js/data.js, which fetches its files first): the static and "Tuning in", as
// at any change of channel, until they come (ogtv-data, below); the channel before is paused under it
function tuningIn(ch,real){
  $("clock").innerHTML=fmt(real)+"<small>IST</small>"; osd(); $("chanbug").textContent=ch.n+" · "+ch.name;
  if(DATA) DATA.need(cur);
  if(MODE==="yt"&&player) try{if(player.getPlayerState()===YT.PlayerState.PLAYING) player.pauseVideo()}catch(e){}
  if(started&&!staticOn){showStatic(); hidePanel()}
  const key="pending|"+ch.key; if(playingKey===key) return;
  playingKey=key; playingId=null; playingKid=false; playingEnd=0; ended=false; gapHushed=false; tuneFlip=true;
  clearTimeout(stallTimer); clearTimeout(bufTimer); clearTimeout(retryTimer); interlude.stop(); $("card").hidden=true; hidePauseScreen();
  $("nowTitle").textContent="Tuning in…"; $("why").innerHTML=""; $("next").innerHTML=$("next")._h=""; $("nowTime").textContent=""; $("nowBar").style.width="0%";
  updateStaticInfo(); renderNowCard(); startBtns(); if(radio) renderRadio()}

// About section numbers come from the data, so they stay right as channels and creators change
$("aboutChannels").textContent=CHANNELS.length;
const countCreators=()=>{$("aboutCreators").textContent=new Set(CATALOG.map(v=>v.src)).size};
if(DATA) DATA.all.then(countCreators); else countCreators(); // once every list is in (until then the page's own count stands)
// The clock and the guide run for days on a TV: an error in one tick is reported and the next tick carries on
const guarded=(f,name)=>()=>{try{f()}catch(e){reportError(name,e&&e.message)}};
/* ---------- Latest Mix (channel 1 and OGTV's first, by request, 22 Nov 2026) ----------
   Always playing (by request): tuning in plays the top trending video of the last two days on OGTV's YouTube channels
   (js/latest.json, from scripts/fetch-latest.mjs every hour: by views per hour, the same number from each category),
   from its start, then the next and so on down the list (after the last, the first again); one that won't play is
   passed over. Over the picture, a carousel of the mix, words only (no pictures, by request), category by category, the
   one playing marked: it comes up on tuning in and whenever the picture is touched or the mouse moves over it, and goes
   after a few seconds untouched. Enter (the remote's OK) opens it at the one playing, ← → move, ↑ ↓ jump a category,
   Enter plays, Esc (Back) closes it; outside it ← → change channel as everywhere. The From start button is "The mix" here (B). */
const LX_FMT={views:n=>n>=1e7?Math.round(n/1e6)+"M":n>=1e6?(n/1e6).toFixed(1).replace(/\.0$/,"")+"M":n>=1e4?Math.round(n/1e3)+"K":n>=1e3?(n/1e3).toFixed(1).replace(/\.0$/,"")+"K":String(n||0),
  ago:t=>{const h=(tvNow()-Date.parse(t))/HOUR; if(h<1) return Math.max(1,Math.round(h*60))+" min ago"; if(h<24){const n=Math.round(h); return n+(n===1?" hour":" hours")+" ago"} const d=Math.round(h/24); return d===1?"yesterday":d+" days ago"},
  dur:s=>{s=Math.round(s||0); const h=s/3600|0, m=(s%3600)/60|0, x=s%60; return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(x).padStart(2,"0")}};
let latestLoading=false;
async function loadLatest(){if(latestLoading) return; latestLoading=true;
  try{const r=await fetch("js/latest.json?t="+Date.now(),{cache:"no-store"}); if(!r.ok) throw new Error("HTTP "+r.status);
    const j=await r.json(); if(!j||!Array.isArray(j.items)) throw new Error("no list");
    LATEST={at:j.at, got:Date.now(), n:j.n, items:j.items.filter(v=>v&&/^[\w-]{11}$/.test(v.id)&&v.t)};
    if(CHANNELS[cur].menu&&!pickOn()){playingKey=null; tick()} // Latest Mix was waiting for it: it plays now, first (the player is made sooner)
    renderMix(); if(typeof dialRefresh==="function") dialRefresh(); if(guideBuilt) renderGuide();}
  catch(e){setTimeout(loadLatest,60e3)} // tried again in a minute
  finally{latestLoading=false}}
// The mix, in trending order: in each category its first videos this browser can play (a spare fills in for one it was
// refused), the same number from each (by request): the list's n, or fewer if a category hasn't that many playable. A
// category with none playable at all is left out, rather than empty the rest
function latestItems(){if(!LATEST) return [];
  const ok=LATEST.items.filter(v=>!BAD.has(v.id)), by=new Map(); for(const v of ok){if(!by.has(v.g)) by.set(v.g,[]); by.get(v.g).push(v)}
  const n=Math.min(LATEST.n||Infinity,...[...by.values()].map(l=>l.length)), keep=new Set([...by.values()].flatMap(l=>l.slice(0,n)));
  return ok.filter(v=>keep.has(v))}
const LX_GROUPS=()=>[...new Set(CHANNELS.filter(c=>!c.menu).map(c=>c.group))];
// What plays: a video of the mix, from its start (auto: the next one by itself)
function playMix(id,auto){const v=latestItems().find(x=>x.id===id), i=CHANNELS.findIndex(c=>c.menu); if(!v||i<0) return;
  lxPick={ch:i, v:{...v}, start:tvNow(), n:++pickN}; lastPick=id; playingEnd=0; playingKid=!!v.k||KIDS.has(v.id); if(!auto) track("latest-pick","Latest Mix: a video picked");
  if(cur!==i) tune(i); else {playingKey=null; tick()}
  if(!player&&!pendingPlayer) firstPlayer(); startBtns(); renderMix(true)}
const mixNext=()=>{const l=latestItems(); if(!l.length) return null; return l[(l.findIndex(v=>v.id===lastPick)+1)%l.length]};
function nextInMix(){const v=mixNext(); if(v) playMix(v.id,true); else {lxPick=null; playingKey=null; tick()}}
// The carousel
let mixTimer=0, mixPinned=false; // pinned by "The mix" (B): up, without fading, until pressed again or Esc / Back
let mixQuiet=false; // put away by hand: no wake brings it back until the mouse leaves the picture, a tap on it or a tune-in
const mixOpen=()=>$("screen").classList.contains("lxs-on");
const inMix=()=>$("lxStrip").contains(document.activeElement)&&document.activeElement.classList.contains("lxs-c");
function renderMix(force){const el=$("lxStrip"); if(!el||(!force&&inMix())) return; // not while the keyboard is in it, unless asked
  if(!mixOpen()) return; // nor while it is put away: showMix draws it as it comes up. It cost a Fire Stick about 0.9 s (two drawings, each laying out the page) just as the first picture was being made
  const had=inMix()?document.activeElement.dataset.id:"", x=el.scrollLeft;
  const list=latestItems(), groups=LX_GROUPS(), playing=pickOn()?lxPick.v.id:"";
  const ordered=groups.flatMap(g=>list.filter(v=>v.g===g)).concat(list.filter(v=>!groups.includes(v.g))); let last=null;
  el.innerHTML=ordered.length?ordered.map(v=>{const head=v.g&&v.g!==last?`<span class="lxs-g" aria-hidden="true">${esc(v.g)}</span>`:""; last=v.g; const on=v.id===playing;
    return head+`<button class="lxs-c${on?" on":""}" type="button" role="listitem" data-id="${v.id}" data-g="${esc(v.g||"")}"${on?' aria-current="true"':""} aria-label="${esc(v.t)}, ${esc(v.src)}${on?", playing":""}">`
      +`<span class="lxs-t">${esc(v.t)}</span><span class="lxs-by">${on?"<b>Playing</b> · ":""}${esc(v.src)}</span><span class="lxs-m">${LX_FMT.views(v.views)} views · ${LX_FMT.ago(v.pub)}${v.sec?" · "+LX_FMT.dur(v.sec):""}</span></button>`}).join("")
    :`<p class="lxs-empty">${LATEST?"Nothing in the mix right now.":"Loading the mix…"}</p>`;
  el.scrollLeft=x; if(had){const b=el.querySelector(`.lxs-c[data-id="${had}"]`); if(b) b.focus({preventScroll:true})}}
const mixCards=()=>[...$("lxStrip").querySelectorAll(".lxs-c")];
// The row's height, for the full-screen buttons that sit above it (styles: --lxs-h); it changes with the screen's size
if(window.ResizeObserver) new ResizeObserver(()=>$("screen").style.setProperty("--lxs-h",$("lxStrip").offsetHeight+"px")).observe($("lxStrip"));
function mixTo(b,focus){if(!b) return; if(focus) b.focus({preventScroll:true}); const el=$("lxStrip"); el.scrollTo({left:b.offsetLeft-(el.clientWidth-b.offsetWidth)/2,behavior:focus?smooth():"auto"})}
// Up for a while (6 s, or as long as the keyboard or the pointer is in it); on Latest Mix only
function showMix(ms=6000){if(!CHANNELS[cur].menu) return; const sc=$("screen"), was=mixOpen(); sc.classList.add("lxs-on");
  if(!was&&!inMix()){renderMix(true); mixTo($("lxStrip").querySelector(".lxs-c.on"))} startBtns(); // never rebuilt under the remote (it lost its place on a Fire Stick)
  clearTimeout(mixTimer); mixTimer=setTimeout(function idle(){if(mixPinned||inMix()||inRow()||document.querySelector("#lxStrip:hover,.lxs-a:hover")){mixTimer=setTimeout(idle,2000); return} hideMix()},ms)} // up while the remote is on the buttons above it too
function hideMix(byHand){clearTimeout(mixTimer); mixPinned=false; if(byHand) mixQuiet=true; if(inMix()) document.activeElement.blur(); $("screen").classList.remove("lxs-on"); startBtns()}
function openMix(){mixQuiet=false; showMix(); mixTo($("lxStrip").querySelector(".lxs-c.on")||mixCards()[0],true)}
// The button's press wakes the carousel before its click arrives (a tap's pointerdown, the mouse over the picture), so
// the click goes by the pin, not by whether it is up: one up by itself is pinned, a pinned one put away
const toggleMix=()=>{if(mixPinned) return hideMix(true); mixQuiet=false; mixPinned=true; openMix(); startBtns()};
// ← → the next one; ↑ ↓ the first of the category before or after
function mixMove(dir){const a=document.activeElement, was=a&&a.dataset&&a.dataset.id; showMix(); const cards=mixCards(); let at=cards.indexOf(a); if(at<0&&was) at=cards.findIndex(c=>c.dataset.id===was); if(!cards.length) return; // the cards are read after showMix, and the one in hand found by its video, so a rebuild never loses the place
  if(at<0) return mixTo(cards[0],true);
  if(dir==="left"||dir==="right") return mixTo(cards[Math.max(0,Math.min(cards.length-1,at+(dir==="right"?1:-1)))],true);
  const g=cards[at].dataset.g, firsts=cards.filter((c,i)=>!i||c.dataset.g!==cards[i-1].dataset.g), here=firsts.findIndex(c=>c.dataset.g===g);
  mixTo(firsts[Math.max(0,Math.min(firsts.length-1,here+(dir==="down"?1:-1)))],true)}
$("lxStrip").addEventListener("click",e=>{const b=e.target.closest(".lxs-c"); if(!b) return; showMix(3000); if(b.dataset.id!==(pickOn()?lxPick.v.id:"")) playMix(b.dataset.id)});
$("lxStrip").addEventListener("keydown",e=>{const d={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down"}[e.key];
  if(d){e.preventDefault(); e.stopPropagation(); mixMove(d)}
  else if(e.key==="Escape"){e.preventDefault(); e.stopPropagation(); hideMix(true)}
  else if((e.key==="Enter"||e.key===" ")&&inMix()){e.preventDefault(); e.stopPropagation(); document.activeElement.click()}});
$("lxStrip").addEventListener("pointermove",()=>showMix(),{passive:true});
// With a mouse (by report, 14 Dec 2026: on a laptop there was "no way to move through the latest mix videos": three or four of some
// seventy show, and neither the wheel nor anything on the screen moved them): an arrow at each end, a screenful at a time; the wheel,
// in full screen only (in the page it scrolls the page); or the row dragged along. Fingers and remotes have their own ways
{const el=$("lxStrip"), end=()=>el.scrollWidth-el.clientWidth; let goal=0, goalT=0;
  const by=(d,how)=>{const n=Date.now(), from=n-goalT<500?goal:el.scrollLeft; goal=Math.max(0,Math.min(end(),from+d)); goalT=n; el.scrollTo({left:goal,behavior:how})}; // quick presses add up, rather than start over from where the row has got to
  const ends=()=>{$("lxPrev").disabled=el.scrollLeft<4; $("lxNext").disabled=el.scrollLeft>end()-4};
  for(const [id,d] of [["lxPrev",-1],["lxNext",1]]){const b=$(id); b.addEventListener("mousedown",e=>e.preventDefault()); b.addEventListener("click",()=>{showMix(); by(d*Math.max(160,el.clientWidth-120),smooth())})} // the arrow keys stay the channels': a press doesn't take the focus
  el.addEventListener("scroll",ends,{passive:true}); if(window.ResizeObserver) new ResizeObserver(ends).observe(el);
  el.addEventListener("wheel",e=>{if(!roomFull()||e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)) return; e.preventDefault(); showMix(); by(e.deltaY*(e.deltaMode===1?40:1)*1.8,Math.abs(e.deltaY)>60||e.deltaMode===1?smooth():"auto")},{passive:false});
  let x0=null, s0=0, dragged=false; el.addEventListener("pointerdown",e=>{dragged=false; x0=e.pointerType==="mouse"&&e.button===0?e.clientX:null; s0=el.scrollLeft});
  el.addEventListener("pointermove",e=>{if(x0===null) return; if(!(e.buttons&1)){x0=null; return} const dx=e.clientX-x0; if(!dragged){if(Math.abs(dx)<6) return; dragged=true; el.classList.add("drag"); el.setPointerCapture(e.pointerId)} goalT=0; el.scrollLeft=s0-dx});
  const drop=()=>{x0=null; el.classList.remove("drag"); if(dragged&&inMix()) document.activeElement.blur()}; el.addEventListener("pointerup",drop); el.addEventListener("pointercancel",drop);
  el.addEventListener("click",e=>{if(dragged){dragged=false; e.preventDefault(); e.stopPropagation()}},true)} // a drag picks nothing
$("screen").addEventListener("mouseleave",()=>{mixQuiet=false}); // after wakeSmall's own mouseleave, so leaving doesn't bring it up
// Enter (OK) opens it, at the one playing, when nothing else has the focus
function latestKey(e){if(!CHANNELS[cur].menu||e.key!=="Enter"||inMix()||stripOn()) return false; // the channel list open: Enter tunes to the channel it shows (it opened the mix, so no channel could be chosen from Latest Mix)
  const a=document.activeElement; if(a&&a!==document.body&&a.matches("button,a,input,[tabindex]")) return false;
  e.preventDefault(); openMix(); return true}
// Latest Mix with nothing playing yet: the top video straight away (or the one after the last played); until the list
// comes, it tunes in
function mixWake(){if(started&&mixReady&&CHANNELS[cur].menu&&!mixQuiet) showMix()}
function menuIn(ch,real){const list=latestItems();
  // a fresh start opens on Sports (by request): its top video, Indian cricket first; then down the trending list
  if(list.length){const i=list.findIndex(v=>v.id===lastPick); playMix((i<0?list.find(v=>v.g==="Sports")||list[0]:list[(i+1)%list.length]).id,true); mixQuiet=false; mixWake(); return}
  tuningIn(ch,real); if(!LATEST) loadLatest()}
setTimeout(()=>{if(!LATEST) loadLatest()},CHANNELS[cur].menu?0:9000); // its first video's cover is the record's disc for it
setInterval(()=>{if(CHANNELS[cur].menu&&!document.hidden) loadLatest()},10*MIN);
var mixReady=true; // a var: read (as undefined) before this line without an error

tick(); loadYT(); // the guide is built after the intro (guideLater), so the intro has the phone to itself
setInterval(guarded(tick,"tick"),1000);
// More channels' videos are in (js/data.js): the channel tuning in plays, and everything showing other channels catches up
addEventListener("ogtv-data",guarded(()=>{firstPlayer(); tick(); renderNowCard(); startBtns();
  if(guideBuilt) renderGuide(); if($("screen").classList.contains("strip-on")) renderStrip(false)},"data"));
// Watch-time milestones while the page is visible: how long people stay
let watchedSec=0; const MILESTONES={300:"5m",900:"15m",1800:"30m",3600:"60m",7200:"2h"};
setInterval(()=>{if(!started||document.hidden||typeof uncounted==="function"&&uncounted())return; watchedSec+=15; const m=MILESTONES[watchedSec]; if(m) track("watch-"+m,"Watched "+m)},15e3);
setInterval(guarded(guideTick,"guide"),60e3);

// Live streams start and stop all day. The live list is re-read every 10 minutes, so a set left on picks up a
// stream that went on air after it was switched on (a channel whose stream changed retunes on the next tick)
async function refreshLive(){
  try{const r=await fetch("js/live.json?t="+Date.now(),{cache:"no-store"}); if(!r.ok) return; const j=await r.json();
    if(!j||typeof j!=="object"||JSON.stringify(j)===JSON.stringify(LIVE)) return;
    for(const k of Object.keys(LIVE)) delete LIVE[k]; Object.assign(LIVE,j); renderGuide()}catch(e){}}
setInterval(refreshLive,10*MIN);
// A new version of the site goes in at the next change of programme, so the viewer only sees a normal programme change.
// New song lists (js/feedmap.js: the hourly news, the nightly music) are swapped in place, with no reload: a page that
// reloads itself has had no click yet, and a browser holds its sound back, so a set left playing in a tab came back
// muted. New code reloads the page: always in the TV app (it always has sound); in a browser only after 30 minutes
// untouched and when no sound would be lost (muted, or never started).
const stamp=(html,f)=>(html.match(new RegExp(f.replace(/\./g,"\\.")+"\\?v=([^\"']+)"))||[])[1];
const loadedStamp=f=>{const el=document.querySelector(`script[src^="${f}?"]`); return el?stamp(el.outerHTML,f):""};
let newCode=false, feedStamp=loadedStamp("js/feedmap.js"), lastTouch=Date.now();
["pointerdown","keydown"].forEach(ev=>addEventListener(ev,()=>{lastTouch=Date.now()},true));
// The lists of videos (js/feedmap.js, naming each category's file) are compared too: only the categories that changed are
// fetched (js/data.js, stage), and swapped in at the next change of programme (swapFeed, from tick)
async function checkVersion(){
  try{const html=await (await fetch("index.html?t="+Date.now(),{cache:"no-store"})).text(), code=stamp(html,"js/app.js"), feeds=stamp(html,"js/feedmap.js");
    newCode=!!code&&code!==loadedStamp("js/app.js");
    if(DATA&&feeds&&feeds!==feedStamp){const t=await (await fetch("js/feedmap.js?v="+feeds)).text(), at=t.indexOf("FEED_MAP");
      DATA.stage(JSON.parse(t.slice(t.indexOf("{",at),t.lastIndexOf("}")+1))); feedStamp=feeds}}catch(e){}}
setInterval(checkVersion,HOUR);
// Today's schedules are worked out again from the new lists (the same for every viewer); this moment's programme is taken from them
function swapFeed(){if(DATA.apply()){cache.clear(); renderGuide()}}
const reloadNow=()=>newCode&&(TV_APP||Date.now()-lastTouch>30*MIN&&(muted||!started));
// The reloaded page comes straight back to this channel, playing (RESUME, near the top): a note in this tab's session
// storage. A viewer still on the intro gets the intro again.
function resumeMark(){if(!started)return; try{sessionStorage.setItem("ogtv-resume",JSON.stringify({at:Date.now(),ch:chSlug(CHANNELS[cur]),sound:!muted,...(PHONE_APP&&{radio:radioChoice}),...(PHONE_APP&&lookNow==="full"&&{full:{retro,by:fullBy,max:maxRetro,filled}})}))}catch(e){}}
// The server's clock (the Date header) is the reference: a device more than 3 s off plays on the corrected clock
async function syncClock(){
  try{const t0=Date.now(), r=await fetch("robots.txt?t="+t0,{method:"HEAD",cache:"no-store"}), t1=Date.now(), d=Date.parse(r.headers.get("date"));
    if(!d) return; const off=d+500-(t0+t1)/2, was=clockSkew; // the header has whole seconds: +500 ms is its middle
    clockSkew=Math.abs(off)>3e3?Math.round(off):0;
    if(Math.abs(clockSkew-was)>5e3){track("clock-skew","Device clock off by "+Math.round(off/1000)+" s"); if(MODE==="yt"&&player) replay(); renderGuide()}}catch(e){}}
syncClock(); setInterval(syncClock,HOUR);

/* ---------- TV app remote ----------
   The app turns each remote key into ogtv.remote(name), and the remote works like a TV's: left/right and the channel
   keys change channel (right is the next number); ⏪ plays what's on from its start and ⏩ goes back to live, in every
   look (on Latest Mix: the video from its start, and the next video); up/down set the volume (the app moves the TV's own
   volume and sends "unmute"; where the TV's volume is fixed, as on a stick, it sends volup/voldown and OGTV's own
   volume moves). OK opens the channel list in the plain look (left/right browse it, OK tunes) and shows the channel
   in the retro set, on every channel (on Latest Mix too, by request, 29 Nov 2026: OK again on Latest Mix itself opens the
   mix's videos to pick from); Info shows what's on; the last-channel key goes back to the channel before; play and pause do
   that; Menu turns the Mode knob one setting per press (from Normal: Clean, Quiet, Full, Steady, Tinted, Normal) and the red
   key swaps retro and plain; digits tune as on the keyboard. "up"/"down" are channel keys from app 1.0.
   The plain look has the website's full-screen buttons above the channel list (Retro, Help, Radio, From start; Pause on
   the right): up from the list moves onto them, left/right along them, OK presses one, down goes back to the list. On
   Latest Mix its videos sit between the list and the buttons (by request), and up and down go through the three in that
   order. Help is about the remote: up/down read on, Back or OK closes it.
   remote("back") returns false when there is nothing to close, and the app then offers to exit. */
const stripOn=()=>$("screen").classList.contains("strip-on");
const press=key=>document.body.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true}));
function step(d){tune(cur+d); if(retro) osdChannel(cur)}
const MENU_FX=[3,4,FX_RADIO,0,1,2,FX_OFF]; // Menu from Normal: Clean, Quiet, Radio, Full, Steady, Tinted, then Normal again
function nowInfo(){if(retro) osdChannel(cur); else {showBanner(); wakeUI(false)}}
const channelList=()=>isFull()?wakeUI(true):nowInfo(); // the retro set has no channel list
/* ---------- The TV app's next 3 hours (by request, 30 Nov 2026: "just like amazon prime's trivia appearing on the left
   side of screen, the programme status for the next 3 hrs should appear in ogtv as well") ----------
   Down the left of the picture in the plain look: while the channel list is up, of the channel the list is on (it follows
   the list), and while paused, of the channel playing. Not in the retro set (it has no list) nor in Radio (its own screen
   says what's on and next). What's on, its times and how far in; then each programme from its start, as many as fit;
   the rest as one line (its blocks, how many, till when). A live stream is one line; in From start, what is live after
   it; on Latest Mix, the videos coming up in the mix. Drawn again as the list moves (a moment after it rests), when a
   channel's videos arrive, and every 30 s while it is up. */
var SCHED_SPAN=3*HOUR, schedFor=-1, schedTimer=0, schedDraw=0, schedRoom=""; // vars: renderStrip asks for it, and can run before this part of the script has
function schedItems(i){const ch=CHANNELS[i], now=tvNow(), end=now+SCHED_SPAN;
  if(ch.menu){const list=latestItems(); if(!list.length) return {empty:LATEST?"Nothing in the mix right now.":"Loading the mix…"};
    const dur=v=>Math.max(60,v.sec||(v.min||1)*60)*1e3, on=pickOn(i); let at, t;
    if(on){at=list.findIndex(v=>v.id===lxPick.v.id); t=lxPick.start}
    else {const j=list.findIndex(v=>v.id===lastPick); at=j<0?list.findIndex(v=>v.g==="Sports"):(j+1)%list.length; t=now} // as it would start (menuIn)
    if(at<0) at=0; const items=[];
    for(let k=0;k<list.length&&t<end;k++){const v=list[(at+k)%list.length], d=dur(v);
      items.push({start:t,end:t+d,title:v.t,by:v.src,group:v.g,pct:k===0&&on?Math.max(0,Math.min(100,(now-t)/d*100)):null}); t+=d}
    return {items,first:on?"Now":"First"}}
  const s=onNow(i); if(s.pending){if(DATA) DATA.need(i); return {empty:"Loading the schedule…"}}
  const so=soFor(i), t=chNow(i), live=x=>({start:x.start,end:x.end,title:onAir(x),live:true,id:x.v.id,group:"Live"});
  const first=s.live?live(s):{start:s.start,end:s.end,title:s.v.t,by:ytChannel(s),group:s.part&&s.part.label,from:!!so,pct:Math.max(0,Math.min(100,(t-s.start)/(s.end-s.start)*100))};
  const t0=so?now+(s.end-t):s.end, items=[first]; // after it: the channel's next programme, or in From start what is live then
  for(const x of slotsBetween(ch,t0,end)){if(x.end<=t0||x.pending) continue; const last=items[items.length-1];
    if(x.live&&last.live&&last.id===x.v.id){last.end=x.end; continue} // a live stream's hours, one line
    items.push(x.live?live(x):{start:x.start,end:x.end,title:x.v.t,group:x.part&&x.part.label})}
  return {items,first:"Now",then:so?t0:0}}
function renderSched(i){const el=$("sched"); if(!el) return; schedFor=i; const ch=CHANNELS[i], r=schedItems(i), now=tvNow();
  const head=`<p class="sd-head"><span class="sd-k">Next 3 hours</span><span class="sd-ch"><b>${ch.n}</b>${esc(ch.name)}</span></p>`;
  if(r.empty){el.innerHTML=head+`<p class="sd-empty">${esc(r.empty)}</p>`; return}
  const [a,...rest]=r.items, end=now+SCHED_SPAN;
  const meta=a.live?"Live"+(a.end<end?" till "+fmt(a.end):""):fmt(a.start)+" – "+fmt(a.end)+(a.from?" · From the start":"")+(a.by?" · "+esc(a.by):"");
  const nowRow=`<li class="sd-now"><time>${r.first}</time><div><span class="sd-t">${a.live?LIVEDOT:""}${esc(a.title)}</span><span class="sd-m">${meta}</span>${a.pct!=null?`<span class="sd-bar"><i style="width:${a.pct.toFixed(1)}%"></i></span>`:""}</div></li>`;
  const row=(x,k)=>`<li><time>${fmt(k===0&&r.then?r.then:x.start)}</time><div><span class="sd-t">${x.live?LIVEDOT:""}${esc(x.title)}</span>${k===0&&r.then?`<span class="sd-m">${nextWord()}</span>`:x.live&&x.end<end?`<span class="sd-m">till ${fmt(x.end)}</span>`:""}</div></li>`;
  const more=xs=>{const g=[...new Set(xs.map(x=>x.group).filter(Boolean))], n=xs.length;
    return `<li class="sd-more"><time>${fmt(xs[0].start)}</time><div><span class="sd-t">${g.length?"Then: "+esc(g.slice(0,2).join(", "))+(g.length>2?"…":""):"Then"}</span><span class="sd-m">${n} more · till ${fmt(xs[n-1].end)}</span></div></li>`};
  const draw=k=>{el.innerHTML=head+`<ol class="sd-list">${nowRow}${rest.slice(0,k).map(row).join("")}${k<rest.length?more(rest.slice(k)):""}</ol>`};
  let k=Math.min(rest.length,7); draw(k); while(k>0&&el.scrollHeight>el.clientHeight+1) draw(--k)} // as many as fit above the buttons
// Whether it is up, and of which channel: called on every change of the screen's look, the pause and the list's place
function schedSync(){if(!APP) return; const sc=$("screen"), list=stripOn(), on=sc.classList.contains("sched-on");
  const want=!PHONE_APP&&started&&isFull()&&!radio&&!retro&&(list||!$("pauseScreen").hidden), i=list?browse:cur; // not in the phone app's full screen (by request): its programme guide is a page of its own (guide., the console's foot)
  if(!want){if(on) sc.classList.remove("sched-on"); clearInterval(schedTimer); schedTimer=0; clearTimeout(schedDraw); return} // (classList.add or remove re-sets the attribute even unchanged, and the watcher below would run again)
  const room=list+"|"+sc.classList.contains("lxs-on")+"|"+sc.style.getPropertyValue("--lxs-h"); // the room it has, above the buttons: drawn again when it changes (it counts the rows that fit)
  clearTimeout(schedDraw); if(!on||schedFor<0||room!==schedRoom){schedRoom=room; renderSched(i)} else if(schedFor!==i) schedDraw=setTimeout(()=>renderSched(i),140); // moving along the list: drawn once it rests
  if(!on) sc.classList.add("sched-on");
  if(!schedTimer) schedTimer=setInterval(()=>{if(sc.classList.contains("sched-on")) renderSched(schedFor)},30e3)}
if(APP){const w=new MutationObserver(schedSync); w.observe($("screen"),{attributes:true,attributeFilter:["class","style"]}); w.observe($("pauseScreen"),{attributes:true,attributeFilter:["hidden"]});
  addEventListener("ogtv-data",()=>{if($("screen").classList.contains("sched-on")) renderSched(schedFor)})}
// The full-screen buttons' row, left to right (Pause at the far right), and the remote's place in it. Functions and
// vars, not consts: wakeUI asks inRow() and can run before this part of the script has
var rowLast="", ROW_IDS=["retroFs","helpFs","radioFs","startFs","pauseFs"];
function rowBtns(){return ROW_IDS.map(id=>$(id)).filter(b=>b&&!b.disabled&&b.offsetParent!==null)}
function inRow(){const a=document.activeElement; return !!a&&!!ROW_IDS&&ROW_IDS.includes(a.id)}
function rowEnter(){wakeUI(true); const bs=rowBtns(), b=bs.find(x=>x.id===rowLast)||bs.find(x=>x.id==="startFs")||bs[0]; if(b) b.focus({preventScroll:true})}
function rowMove(d){const bs=rowBtns(), at=bs.indexOf(document.activeElement), b=bs[Math.max(0,Math.min(bs.length-1,at+d))]; if(b){b.focus({preventScroll:true}); rowLast=b.id} wakeUI(true)}
function rowLeave(){if(inRow()) document.activeElement.blur()}
function rowPress(){const b=document.activeElement; rowLast=b.id; b.click(); if(retro) rowLeave(); else if(inRow()) wakeUI(true)} // Retro: the set has no row
// Into Latest Mix's videos (from the list below them or the buttons above), at the one playing; false while they are
// still loading (a fresh start), when the remote goes on past them: it had had nothing to land on there, slipped back
// into the channel list unseen, and right then OK tuned to Just News
function mixGo(){if(!latestItems().length){showMix(3000); return false}
  rowLeave(); openMix(); if(!inMix()){renderMix(true); mixTo(mixCards()[0],true)} return inMix()}
// ⏪ and ⏩ in every look (by request, 29 Nov 2026: "the user should be able to watch the video from start too, in all
// modes"): ⏪ the programme on now from its beginning (pressed again, from the beginning again); on Latest Mix the video
// playing, from its beginning. ⏩ back to live from there; on Latest Mix the next video. A live broadcast is always at its
// live moment, so they only say so
function tvSay(osd){if(retro) tvOsd(`<b>${osd}</b>`); else showBanner()}
function tvFromStart(){if(pickOn()){playMix(lxPick.v.id,true); tvSay("FROM START"); return}
  const s=slotAt(CHANNELS[cur],tvNow()); if(MODE!=="yt"||!s||s.live||s.pending||s.menu){tvSay("LIVE"); return}
  fromStart()}
function tvForward(){if(soOn()) goLive(); else if(pickOn()){nextInMix(); tvSay("NEXT")} else tvSay("LIVE")}
window.ogtv={
  remote(k){
    if(k==="back"&&PHONE_APP&&!$("help").open&&aboutOpen()){closeAbout(); return true} // the phone app's About page: Back comes back to the console
    if($("help").open){if(k==="back"||k==="ok"){closeHelp(); if(inRow()) wakeUI(true)} return true} // Help: Back or OK closes it, back onto the buttons
    if(k==="back"){if(inRow()){rowLeave(); closeStrip(); return true} if(stripOn()){closeStrip(); return true} if(mixOpen()){hideMix(true); return true} return false}
    if(!started) return true; // the ident plays through
    if(/^[0-9]$/.test(k)){press(k); return true}
    if(inMix()&&["left","right","up","down","ok","ff","rew"].includes(k)){wakeUI(stripOn()); if(k==="ok") document.activeElement.click(); else mixMove({ff:"down",rew:"up"}[k]||k); return true} // in Latest Mix's carousel (⏩ ⏪: the next or last category)
    if(inRow()&&(k==="left"||k==="right"||k==="ok")){if(k==="ok") rowPress(); else rowMove(k==="right"?1:-1); return true} // along the buttons; OK presses one
    if(stripOn()&&k==="ok"&&browse===cur&&CHANNELS[cur].menu){if(!latestItems().length){showMix(3000); wakeUI(true); return true} closeStrip(); openMix(); return true} // OK on Latest Mix itself in the channel list: its videos to pick from (still loading: the list stays)
    if(stripOn()&&(k==="left"||k==="right"||k==="ok")){press({left:"ArrowLeft",right:"ArrowRight",ok:"Enter"}[k]); if(k==="ok") closeStrip(); return true} // browsing the channel list; OK tunes and closes it
    switch(k){
      case "right": case "chup": case "up": step(1); break;
      case "left": case "chdown": case "down": step(-1); break;
      case "rew": tvFromStart(); break;
      case "ff": tvForward(); break;
      case "volup": setVol((muted?0:vol)+5); break; // setVol shows the level and turns the sound on above 0
      case "voldown": setVol((muted?0:vol)-5); break;
      case "unmute": if(muted) setSound(true); break;
      case "mute": toggleSound(); if(retro) osdVolume(); break;
      case "ok": case "list": channelList(); break;
      case "info": nowInfo(); break;
      case "last": if(lastCh!==null) step(lastCh-cur); break;
      case "menu": {const i=MENU_FX.indexOf(retro?fxLevel:FX_OFF), n=MENU_FX.at((i+1)%MENU_FX.length); // the Mode knob, one setting per press
        if(n===FX_OFF) setFx(FX_OFF,true); else {if(!retro) setRetro(true); turnFx(n)} break}
      case "red": setRetro(!retro); if(retro) track("retro-on","Retro mode on"); break;
      case "playpause": togglePause(); break;
      case "play": playNow(); break;
      case "pause": pauseNow(); break;
      default: return false;
    }
    return true;
  },
  // The D-pad's up and down (app 1.6 asks here first, and sets the volume when this returns false). With the channel
  // list up they move between the rows stacked above it, as the website draws them: the list, on Latest Mix its videos
  // (left/right browse them, OK plays one), and the full-screen buttons at the top (by request, 29 Nov 2026: the buttons
  // above the mix's videos). In Help they read on. Anywhere else they stay the volume.
  nav(k){if(!started) return false;
    const h=$("help"); if(h.open){h.scrollBy({top:k==="down"?140:-140,behavior:smooth()}); return true}
    if(inMix()){if(k==="down"){document.activeElement.blur(); channelList()} else rowEnter(); return true}
    if(inRow()){if(k==="down"&&!(CHANNELS[cur].menu&&mixGo())){rowLeave(); channelList()} return true} // up on the buttons: already at the top
    if(k==="up"&&stripOn()){if(!(CHANNELS[cur].menu&&mixGo())) rowEnter(); return true}
    return false},
  pause(){awayPaused=tvPaused(); if(MODE==="yt"&&player) player.pauseVideo(); pausedAt=Date.now(); keepAwake(false)}, // the app went to the background
  resume(){if(awayPaused){awayPaused=false; tick(); return} playingKey=null; tick()}, // back in front: rejoin the programme at this moment, or stay paused if it was paused before
  ready(){return videoUp}, // the app's intro waits for the picture (it has its own time limit)
  introDone(){const g=glitchHold; if(!started) start(true); // the app's iris is open: the channel's sound rises
    if(g){staticSince=Date.now(); const id=$("ident"); id.style.animation="none"; void id.offsetWidth; id.style.animation=""; // app 1.7: the page's static, as on a channel change (by request, 30 Nov 2026):
      if(staticOn) staticSound.start(); nowInfo(); clearTimeout(glitchCap); glitchCap=setTimeout(glitchGo,1200)}}, // the ident forming, the hiss, the channel's banner; the picture after 1.2 s at the least, with its sound
  glitchUp(){return glitchPainted||started}, // app 1.7: the static has been painted, so the clip can give way to it (a second of black otherwise, on a Fire Stick)
  // The phone app (2.0): its picture-in-picture window shows the picture alone (phoneLook); the phone's volume, as the
  // retro set's Volume knob shows it in full screen; and what the app is, for Help
  pip(on){document.documentElement.classList.toggle("pip",!!on); if(on){if(help.open) closeHelp(); numpad(false); if(stripOn()) closeStrip()} phoneLook(); appState(); return true},
  // Turned up while OGTV is muted, its sound comes on (by request, 13 Dec 2026: "if someone increases the volume button from
  // phone, that should unmute the app"). Not when the number went up by itself (quiet: headphones or a speaker came or went, each
  // with a volume of its own, or OGTV is out of sight) nor in the small window over another app, whose volume it then is. Turning it
  // down leaves OGTV muted
  sysVol(v,quiet){const was=appVol; appVol=Math.max(0,Math.min(100,Math.round(+v||0))); if(!quiet&&was!==null&&appVol>was&&muted&&started&&!document.hidden&&lookNow!=="pip") setSound(true); knobs(); return true},
  app(info){appInfo(info||{}); return true},
  // The picture-in-picture window opened out with its Maximize (by request, 12 Dec 2026): the app turns the phone sideways, and the
  // picture comes up in Maximize's look (fullNext: the plain look, a music channel as its Radio, unless the retro set was chosen in
  // a full screen Maximize opened). Dark while it turns, as the full-screen button's turn is (turnCover)
  maximize(){fullNext(maxRetro?"retro":"plain","max"); turnCover("full",2500); return true},
  // Where Android's hidden bars come back from in full screen, and how deep (CSS px): see sysSwipe
  edges(e){e=e||{}; appEdges={l:+e.l||0,t:+e.t||0,r:+e.r||0,b:+e.b||0}; return true},
};
// App 1.7's opening holds OGTV formed until the page is ready, which it reads from ogtv.introGlitch being there, and then
// opens its iris onto the page's static, out of which the picture comes. Since app.js 363 the page is ready only once
// YouTube's player is in and fetching the first programme beneath the opening (its onReady; or its first buffering or
// playing, whichever comes first; by request, 30 Nov 2026: "There should not be any lag from startup to the first channel's video being played"):
// the opening's last seconds (the play mark, the press, the iris: about 6 s on a Fire Stick, whose page thread YouTube
// keeps full) then go along with YouTube's last seconds of loading, and the static is a short way into the picture, not
// 10-15 s of waiting for it. Readiness at page load had the iris open long before; at playing, it made the picture later
// still. The snow's frames and the hiss are made then too. At most 15 s after the page started (the clip's own still runs
// out about 7 s after that). The page's static then plays out as a channel change does (introDone).
function glitchIn(){if(started) return true; glitchHold=true; clearTimeout(glitchCap); glitchCap=setTimeout(glitchGo,6000); showStatic();
  requestAnimationFrame(()=>requestAnimationFrame(()=>glitchPainted=true)); return true} // its iris is opening onto the static
function introReady(){if(!window.ogtv||ogtv.introGlitch) return; if(NZ) nzBuild(); tvHiss.make(); ogtv.introGlitch=glitchIn}
if(APP&&NATIVE_INTRO&&!RESUME) setTimeout(introReady,15e3);
if(TV_APP) track("app-tv-start","TV app opened");
if(PHONE_APP) track("app-phone-start","Phone app opened");
/* ---------- The phone app ---------- */
// What the app's media session, notification and picture-in-picture window show: sent whenever it changes
var appLast; // var with no value: autoFull (above) calls phoneLook, and so appState, before this line runs (a value here would undo it)
function appState(){if(!PHONE_APP||!CHANNELS[cur]) return; const c=CHANNELS[cur];
  const m={t:"state",n:c.n,name:c.name,slug:chSlug(c),title:$("nowTitle").textContent||"",id:playingId||"",playing:started&&tvPlaying(),radio,retro,full:roomFull(),started,music:radioKind(cur)==="music",look:lookNow,...(IOS?{muted}:{})}; // muted: an iPhone lets an app go on out of sight only while it can be heard
  const s=JSON.stringify(m); if(s!==appLast){appLast=s; toApp(m); heroUpdate()}}
if(PHONE_APP) setInterval(()=>{if(started) phoneReveal(); heroUpdate(); appState()},1000); // phoneReveal: the app can mark the page (intro-wait) a moment after OGTV has started, on a refresh; its dark cover never stays over a channel that is on
// The phone app's three looks (by request, 10 Dec 2026). Upright, the console: the picture across the top, fading into the dark
// under the channel and what's on, Netflix-like, with the record of channels coming up below it; no retro set, no knobs, no
// modes. Sideways on a phone, the TV app's full screen with every mode (Retro, Radio, the Mode knob), as they were last left
// there. And the picture-in-picture window: the picture alone. A tablet (600 px and more both ways) keeps the console
// Sideways on a phone; never a window too small for it (leaving picture-in-picture, the page keeps the window's small size for a
// moment, which read as a phone sideways)
function phoneWide(){return matchMedia("(orientation:landscape) and (max-height:599px) and (min-width:480px)").matches}
var lookNow, fullIn, fullOnce, fullOnceT, fullVia, fullBy, maxRetro; // vars with no value: autoFull (above) calls phoneLook before this line runs (a value here would undo it). fullIn: the look this full screen opened in (only a look chosen there is remembered). fullOnce/fullVia: the look the next full screen opens in, that time only, and what asked for it (fullNext); fullBy: what opened this one. maxRetro: Maximize's look (see fullNext)
// Which look full screen opens in depends on what opened it: turning the phone, always the plain look (by request, 13 Dec 2026: "if
// autorotate is on in app, it switches to retro in landscape. it should switch to normal full screen"; a music channel as its Radio);
// OGTV's logo on the console, always the retro set (12 Dec 2026), whatever was chosen last; Maximize (the console's full-screen button,
// and the picture-in-picture window's), the plain look until the retro set is chosen in a full screen Maximize opened, and back to
// plain when the plain look is chosen there again (a change made in one the logo opened leaves Maximize as it was)
function fullNext(look,via){fullOnce=look; fullVia=via; clearTimeout(fullOnceT); fullOnceT=setTimeout(()=>{fullOnce=null},5000)}
function phoneLook(){if(!PHONE_APP) return; const h=document.documentElement, look=h.classList.contains("pip")?"pip":phoneWide()?"full":"console";
  if(look===lookNow) return; const first=!lookNow; if(lookNow==="full"&&retro!==fullIn&&fullBy==="max") maxRetro=retro; lookNow=look; if(look!=="console") closeAbout(); else scrollTo(0,0); // About is the console's; upright again, the console from its top (not the card under it)
  $("room").classList.toggle("pseudo-fs",look!=="console"); h.classList.toggle("phone-console",look==="console");
  const once=look==="full"?fullOnce:null; if(once){fullOnce=null; clearTimeout(fullOnceT)} if(look==="full") fullBy=once?fullVia:"turn";
  const want=look==="full"&&once==="retro"; if(look==="full"){fullIn=want; if(RESUME&&first&&RESUME.full) filled=!!RESUME.full.filled} // a refresh keeps the picture enlarged too
  if(look==="full"&&!(RESUME&&first)) radioChoice={}; // each full screen starts afresh: a music channel as its Radio, however it was opened (by request, 12 and 13 Dec 2026), any other as its picture. Radio turned off (or on) by hand holds for that full screen; kept for the visit, as on the website, it was off for days, the app staying open. A refresh keeps it
  radioAuto=true; try{if(retro!==want) setRetro(want); radioFor(cur)}finally{radioAuto=false}
  onFullscreenChange(); heroUpdate(true); appState()}
// The console's words over the fading picture: the channel, what's on, its times and maker, and what's next. They rise in as a
// channel comes in (after its static), the record turning with them; after 6 s the lesser lines fade, leaving more of the
// picture, and a touch on the picture brings them back
var heroKey, heroCalm; // no values, as above
function heroUpdate(force){const hero=$("hero"); if(!hero||lookNow!=="console") return; const c=CHANNELS[cur], tuning=!started||$("nowPanel").classList.contains("tuning");
  const title=tuning?"":$("nowTitle").textContent, key=cur+"|"+title; hero.classList.toggle("tuning",tuning);
  if(key!==heroKey||force){heroKey=key; $("heroN").textContent=String(c.n).padStart(2,"0"); $("heroName").textContent=c.name; $("heroTitle").textContent=title;
    hero.classList.remove("in"); void hero.offsetWidth; if(!tuning) hero.classList.add("in"); heroWake(); if(typeof mixThreadSync==="function") mixThreadSync()} // the channel changed: Latest Mix's thread comes or goes
  const by=$("nowYt").querySelector(".lby"), s=onNow();
  $("heroBy").textContent=by?by.textContent:""; $("heroTime").textContent=s&&s.live?"Live":$("nowTime").textContent;
  $("heroBar").style.width=$("nowBar").style.width||"0%"; $("heroNext").textContent=$("next").textContent; hero.classList.toggle("live",!!(s&&s.live));
  const behind=soOn(), paused=started&&!tuning&&!tvPlaying(); // the icons gold only when on: From start while behind the live moment. Tuning in isn't a pause
  $("hkSound").toggleAttribute("data-off",muted); $("hkSound").setAttribute("aria-label",muted?"Sound on":"Sound off");
  $("hkPause").toggleAttribute("data-off",paused); $("hkPause").setAttribute("aria-label",paused?"Play":"Pause");
  $("hkStart").setAttribute("aria-pressed",String(behind)); $("hkStart").setAttribute("aria-label",behind?"Back to live":"From start")}
function heroWake(){const h=$("hero"), f=$("cfade"); if(!h) return; h.classList.remove("calm"); if(f) f.classList.remove("calm"); clearTimeout(heroCalm);
  heroCalm=setTimeout(()=>{h.classList.add("calm"); if(f) f.classList.add("calm")},6000)}
// The console's entrance as the app's opening dissolves (by request, 11 Dec 2026: Netflix-like, everything in time). Dark until
// the page starts (html.intro-wait, which the app sets before anything is drawn); then the picture comes up out of the dark,
// the words rise one after another, then the controls and the record, Latest Mix's thread, and the foot row, a beat apart, as
// the channel's sound rises (soundIn). Each animates only from its start (one keyframe), to however it is meant to look then
// (a line hidden while tuning in stays hidden), and leaves nothing behind, so a channel change or a turn later is as ever.
// The one keyframe needs its offset 0: alone, a keyframe is the animation's end (everything faded out, then came back)
function phoneReveal(){const h=document.documentElement; if(!PHONE_APP||!h.classList.contains("intro-wait")) return;
  h.classList.remove("intro-wait"); heroUpdate(true); if(!h.animate) return;
  const E="cubic-bezier(.2,.8,.2,1)", y=REDUCED?0:1, from=(el,delay,duration,dy,easing=E)=>{if(el) el.animate([{offset:0,opacity:0,transform:`translateY(${dy*y}px)`}],{delay,duration,easing,fill:"backwards"})};
  const rv=$("rvb"); if(rv) rv.animate([{offset:0,opacity:1}],{delay:250,duration:1300,easing:"cubic-bezier(.4,0,.2,1)",fill:"backwards"}); // the picture, out of the dark
  document.querySelectorAll("#hero .hero-text>*").forEach((el,i)=>from(el,750+i*80,850,14));
  from(document.querySelector("#hero .hero-keys"),1080,800,12); from($("dial"),1150,1100,56);
  from(document.querySelector(".mthread-a"),1450,900,0,"ease"); from(document.querySelector(".cbrand"),1550,1000,8)}
if(PHONE_APP) setTimeout(phoneReveal,25e3); // never left dark: the app's opening is over by 15 s at the most
// Latest Mix's thread (by request, 10 Dec 2026): a very thin film strip of the mix's videos round the record, like a camera
// roll, turned on its own (a drag, a flick), wrapping round. Each frame passing the middle ticks as the record's discs do; a
// tap plays that video from its start, from whatever channel is on (playMix tunes to Latest Mix). The middle frame is in
// colour; the video playing is marked as the record marks its channel, and left
// alone the thread goes back to it, the short way round. Frames are made only for what is in sight, and only moved (transform)
function mixThread(){const band=$("mThread"), line=band&&band.querySelector(".mt-line"); if(!band) return;
  const PITCH=40, FW=34, FH=20, GAP=34; // px between frames along the thread; a frame's size; its distance below the record's rim
  let items=[], key="", pos=0, target=0, raf=0, drag=null, idle=0, notchAt=null, spun=false, away=false, lastPid="";
  const pool=[];
  const order=()=>{const l=latestItems(), g=LX_GROUPS(); return g.flatMap(x=>l.filter(v=>v.g===x)).concat(l.filter(v=>!g.includes(v.g)))}; // as the mix's own list
  const playingId=()=>CHANNELS[cur]&&CHANNELS[cur].menu&&pickOn()?lxPick.v.id:"";
  // The thread's circle: the record's own (its centre above the record, js/dial.js dialGeo), a little wider than its rim, so
  // it runs parallel to the rim's gold edge (by request), under it. Before the record is drawn, about where it will be
  function arc(w){const g=typeof dialGeo==="function"&&dialGeo(), d=$("dial");
    if(g&&d){const dr=d.getBoundingClientRect(), br=band.getBoundingClientRect(); return {r:g.R+GAP, cx:dr.left-br.left+g.W/2, cy:dr.top-br.top+g.cy}}
    const r=Math.max(w<560?520:720,w*.85)+150; return {r, cx:w/2, cy:62-r}}
  const nearest=p=>{const n=items.length, b=Math.round(target); let d=((p-b)%n+n)%n; if(d>n/2) d-=n; return b+d};
  function draw(){const n=items.length; band.classList.toggle("empty",!n); if(!n) return;
    const w=band.clientWidth, {r,cx,cy}=arc(w), step=PITCH/r, half=Math.ceil(Math.asin(Math.min(1,(Math.max(cx,w-cx)+FW)/r))/step)+1, need=2*half+1, pid=playingId();
    while(pool.length<need){const b=document.createElement("button"); b.type="button"; b.className="mt-f"; b.innerHTML='<img alt="" decoding="async">'; band.append(b); pool.push(b)}
    const base=Math.round(pos);
    pool.forEach((b,k)=>{if(k>=need){b.hidden=true; return} const o=k-half, i=((base+o)%n+n)%n, v=items[i], a=(base+o-pos)*step, mid=Math.abs(base+o-pos)<.5;
      b.hidden=false; b.style.transform=`translate(${(cx+r*Math.sin(a)-FW/2).toFixed(1)}px,${(cy+r*Math.cos(a)-FH/2).toFixed(1)}px) rotate(${(-a*180/Math.PI).toFixed(2)}deg)${mid?" scale(1.3)":""}`; // round the bottom of the circle, tilted with it
      b.classList.toggle("c",mid); b.classList.toggle("on",v.id===pid); if(b.dataset.id!==v.id){b.dataset.id=v.id; b.firstChild.src=`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`; b.setAttribute("aria-label",v.t)}});
    const yL=cy+Math.sqrt(Math.max(0,r*r-cx*cx)), yR=cy+Math.sqrt(Math.max(0,r*r-(w-cx)*(w-cx)));
    line.firstChild.setAttribute("d",`M0 ${yL.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${w} ${yR.toFixed(1)}`); // the thread itself
    peek()} // the middle frame's words in the console's place, while the thread is turned (below)
  function glide(){if(raf) return; raf=requestAnimationFrame(function go(){raf=0; const d=target-pos; if(Math.abs(d)<.002){pos=target; spun=false; draw(); return} pos+=d*.18; notch(); draw(); raf=requestAnimationFrame(go)})}
  function notch(){const k=Math.round(pos); if(k!==notchAt){if(notchAt!==null&&(drag||spun)) appHaptic("notch"); notchAt=k}}
  function poke(){away=true; clearTimeout(idle); idle=setTimeout(()=>{away=false; home()},15e3)}
  function home(){const p=items.findIndex(v=>v.id===playingId()); if(p>=0&&!drag){target=nearest(p); glide()}} // back to the video playing
  // The middle frame in the console's words, as the record's disc at its centre is (by request, 12 Dec 2026: "the video details of
  // the current video in the thread should reflect in the main description as it does for the channel discs"): turned by hand to
  // another video than the one playing, its category, title, maker, views, age and length take the words' place, with Watch; back
  // at the video playing (by hand, a pick, or 15 s after), the console's own words. Turning the thread sends the record home and
  // the record's turn the thread, so the two never speak at once
  const info=document.createElement("div"); info.className="dial-info mix-info"; info.id="mixInfo"; info._id=""; if($("hero")) $("hero").append(info);
  info.addEventListener("click",e=>{const w=e.target.closest(".dial-watch"); if(!w) return; appHaptic("select"); lastPid=w.dataset.id; playMix(w.dataset.id); peek()});
  function peek(){const n=items.length, v=n&&(away||drag)?items[((Math.round(pos)%n)+n)%n]:null, id=v&&v.id!==playingId()?v.id:""; if(info._id===id) return; info._id=id;
    info.innerHTML=id?`<span class="di-k">Latest Mix · ${esc(v.g||"")}</span><span class="di-name">${esc(v.t)}</span>`
      +`<span class="di-meta"><span>${esc(v.src||"")}${v.views?" · "+LX_FMT.views(v.views)+" views":""}${v.pub?" · "+LX_FMT.ago(v.pub):""}${v.sec?" · "+LX_FMT.dur(v.sec):""}</span><button class="dial-watch" type="button" data-id="${esc(v.id)}">Watch</button></span>`:""}
  const quiet=()=>{if(!away) return; away=false; clearTimeout(idle); home(); peek()}; // the record turned: the thread goes home
  if($("dial")) $("dial").addEventListener("pointerdown",quiet,{passive:true});
  band.addEventListener("pointerdown",e=>{e.stopPropagation(); if(!items.length) return; cancelAnimationFrame(raf); raf=0; drag={x:e.clientX,p:pos,id:e.pointerId,on:false,pts:[[performance.now(),e.clientX]]};
    if(typeof dialTo==="function"&&$("dialInfo").querySelector(".dial-watch")) dialTo(cur)}); // the record turned away: home, its words go
  band.addEventListener("pointermove",e=>{e.stopPropagation(); if(!drag||e.pointerId!==drag.id) return; const dx=e.clientX-drag.x;
    if(!drag.on){if(Math.abs(dx)<5) return; drag.on=true; band.setPointerCapture(e.pointerId)}
    pos=target=drag.p-dx/PITCH; notch(); draw(); poke(); drag.pts.push([performance.now(),e.clientX]); if(drag.pts.length>6) drag.pts.shift()});
  band.addEventListener("pointerup",e=>{e.stopPropagation(); const d=drag; drag=null; if(!d) return;
    if(!d.on){const f=e.target.closest&&e.target.closest(".mt-f"); if(f&&f.dataset.id){appHaptic("select"); playMix(f.dataset.id); lastPid=f.dataset.id;
      target=nearest(items.findIndex(v=>v.id===f.dataset.id)); glide(); poke()} return}
    const [t0,x0]=d.pts[0], [t1,x1]=d.pts[d.pts.length-1], v=(x1-x0)/Math.max(16,t1-t0); spun=true; target=Math.round(pos-v*260/PITCH); glide(); poke()}); // a flick carries on
  band.addEventListener("pointercancel",e=>{e.stopPropagation(); drag=null; target=Math.round(pos); glide()});
  ["click","touchstart","touchmove","touchend"].forEach(t=>band.addEventListener(t,e=>e.stopPropagation(),{passive:true})); // not the record's
  // Only while Latest Mix is on (by request): it rises in as the channel comes, at the video playing, and fades away on any other
  function sync(){const on=!!(CHANNELS[cur]&&CHANNELS[cur].menu); if(band.classList.contains("on")===on) return; band.classList.toggle("on",on);
    if(on){away=false; clearTimeout(idle); lastPid=""; refresh()} else {drag=null; away=false; clearTimeout(idle); peek()}} // gone with the channel: its words too
  window.mixThreadSync=sync;
  function refresh(){sync(); const l=order(), k=l.map(v=>v.id).join(); if(k!==key){const keep=items[((Math.round(pos)%(items.length||1))+(items.length||1))%(items.length||1)];
      key=k; items=l; const p=keep?items.findIndex(v=>v.id===keep.id):-1; pos=target=p>=0?p:Math.max(0,items.findIndex(v=>v.id===playingId())); draw()}
    const pid=playingId(); if(pid&&pid!==lastPid){lastPid=pid; if(!away) home()} // the mix moved on to its next video: the thread follows, unless in hand
    else if(!raf&&!drag) draw()}
  if(!LATEST&&typeof loadLatest==="function") loadLatest();
  setInterval(refresh,1500); if(window.ResizeObserver) new ResizeObserver(draw).observe(band); refresh()}
// The number pad (a remote's number keys): tap the channel's number, then a channel's
function numpad(on){const p=$("numpad"); if(!p) return; if(on===undefined) on=p.hidden; if(p.hidden===!on) return; p.hidden=!on; if(on) appHaptic("tick")}
// Share (the phone app, and the website too, by request): the channel's own address, which opens on that channel (in the
// app where it is installed). The app has Android's share sheet; a browser its own where it has one (phones, and most
// computers); anywhere else the address is copied, and "Link copied" says so
function shareNow(){const c=CHANNELS[cur], title=$("nowTitle").textContent||"", url=`https://ogtv.co.in/${chSlug(c)}/`, text=c.name+(title&&!/^Tuning in/.test(title)?": "+title:"");
  track("share","Shared "+c.name);
  if(PHONE_APP&&window.ogtvApp) return toApp({t:"share",url,title:text});
  if(navigator.share) return navigator.share({title:"OGTV · "+c.name,text,url}).catch(e=>{if(e&&e.name!=="AbortError") copyLink(url)}); // AbortError: the sheet was closed
  copyLink(url)}
function copyLink(url){const done=()=>shareNote("Link copied"), old=()=>{const a=document.createElement("textarea"); a.value=url; a.setAttribute("readonly",""); a.style.cssText="position:fixed;opacity:0";
    document.body.append(a); a.select(); let ok=false; try{ok=document.execCommand("copy")}catch(e){} a.remove(); ok?done():shareNote(url)};
  try{navigator.clipboard.writeText(url).then(done,old)}catch(e){old()}}
let noteTimer=0;
function shareNote(t){let n=$("shareNote"); if(!n){n=document.createElement("div"); n.id="shareNote"; n.className="share-note"; n.setAttribute("role","status")}
  (document.fullscreenElement||document.webkitFullscreenElement||document.body).append(n); n.textContent=t; n.classList.add("on");
  clearTimeout(noteTimer); noteTimer=setTimeout(()=>n.classList.remove("on"),2200)}
if($("shareBtn")) $("shareBtn").addEventListener("click",shareNow);
if($("keyShare")) $("keyShare").addEventListener("click",shareNow); // the retro set's panel, in full screen
if($("shareFs")) $("shareFs").addEventListener("click",()=>{shareNow(); wakeUI(false)});
// What the app is (its version, whether it plays on with the screen off) and its settings, in Help
function appInfo(i){const a=$("appAbout"); if(!a) return; const home=!!i.home;
  document.querySelectorAll(".h-store").forEach(e=>e.hidden=home); document.querySelectorAll(".h-home").forEach(e=>e.hidden=!home);
  $("setOpening").checked=i.opening!==false; $("setBgRow").hidden=!home; $("setBg").checked=i.bg!==false;
  if(typeof i.vol==="number"){appVol=i.vol; knobs()}
  a.innerHTML=`OGTV app ${esc(i.ver||"")}${home?" (home build)":""} · <a href="/terms/">Terms of Use</a> · <a href="/privacy/">Privacy Policy</a> · privacy@ogtv.co.in`}
if(PHONE_APP){
  const hero=document.createElement("section"); hero.className="hero"; hero.id="hero"; hero.setAttribute("aria-label","Now on OGTV");
  hero.innerHTML=`<div class="hero-text"><button type="button" class="hero-ch" id="heroCh" aria-label="Channel number pad"><b id="heroN"></b><span id="heroName"></span><i class="hero-live">Live</i></button>
    <h2 class="hero-title" id="heroTitle"></h2><div class="hero-meta hero-sub"><span id="heroTime"></span><span id="heroBy"></span></div>
    <i class="hero-bar"><i id="heroBar"></i></i><p class="hero-next hero-sub" id="heroNext"></p></div>
    <div class="hero-keys" role="toolbar" aria-label="Controls">
    <button type="button" id="hkSound" aria-label="Sound"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 9.6h2.6l3.6-3v10.8l-3.6-3H4.8z"/><path class="i-on" d="M14.9 9.4a3.7 3.7 0 0 1 0 5.2M17.3 7.2a6.9 6.9 0 0 1 0 9.6"/><path class="i-off" d="M15.6 10.1l3.8 3.8M19.4 10.1l-3.8 3.8"/></svg></button><button type="button" id="hkPause" aria-label="Play or pause"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="i-on" d="M9.2 6.2v11.6M14.8 6.2v11.6"/><path class="i-off" d="M8.6 6.3v11.4l9.1-5.7z"/></svg></button>
    <button type="button" id="hkStart" aria-label="From start"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 4.5v5h5"/><path d="M4.6 14.5a8 8 0 1 0 1.9-8.3L3.5 9.5"/><path d="M10.6 9.6v4.8l3.8-2.4z"/></svg></button><button type="button" id="hkFull" aria-label="Full screen"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 9V4.6H9M15 4.6h4.4V9M19.4 15v4.4H15M9 19.4H4.6V15"/></svg></button>
    <button type="button" id="hkShare" aria-label="Share this channel"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 14.5V4"/><path d="M8 7.6 12 3.8l4 3.8"/><path d="M7.2 10.5H6a1.8 1.8 0 0 0-1.8 1.8v6.2A1.8 1.8 0 0 0 6 20.3h12a1.8 1.8 0 0 0 1.8-1.8v-6.2a1.8 1.8 0 0 0-1.8-1.8h-1.2"/></svg></button><button type="button" id="hkHelp" aria-label="Help and settings"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.3"/><path d="M10 9.9a2.05 2.05 0 1 1 2.85 1.9c-.5.24-.85.62-.85 1.2v.3"/><path d="M12 16.3v.1"/></svg></button></div>`;
  $("room").after(hero);
  const lb=document.createElement("div"); lb.className="cbrand"; // the console's foot (by request): About on the left, OGTV's logo in the middle, the programme guide on the right
  lb.innerHTML='<button type="button" class="cb-about" id="aboutBtn" aria-label="About">about</button><button type="button" class="logo cb-logo" id="cbLogo" aria-label="Full screen, the retro set"><svg class="logo-mark" viewBox="0 0 150 120" aria-hidden="true"><use href="#ogmark"></use></svg><span class="logo-word" aria-hidden="true">GTV</span></button><button type="button" class="cb-about cb-guide" id="guideBtn" aria-label="Programme guide">guide</button>'; $("dial").after(lb);
  const th=document.createElement("div"); th.className="mthread-a"; // Latest Mix's thread under the record, by OGTV's logo (mixThread; by request, moved from above it)
  th.innerHTML='<div class="mthread" id="mThread" role="group" aria-label="Latest Mix: its videos, turned on their own"><svg class="mt-line" aria-hidden="true"><path/></svg></div>';
  lb.before(th); mixThread();
  const cf=document.createElement("div"); cf.className="cfade"; cf.id="cfade"; cf.setAttribute("aria-hidden","true"); $("yt").after(cf); // the picture's fade (css: .cfade), next to the player: the static, later, covers it
  const rv=document.createElement("div"); rv.className="rvb"; rv.id="rvb"; rv.setAttribute("aria-hidden","true"); $("screen").append(rv); // the dark the picture comes up out of (phoneReveal)
  // Turning the record to another channel puts that channel's words (what's on it, with Watch) where the console's words are,
  // over the picture still playing; the record goes back to the channel on after a while, and its words with it
  const di=$("dialInfo"); hero.append(di); di.addEventListener("click",e=>{const w=e.target.closest(".dial-watch"); if(w){appHaptic("select"); tune(+w.dataset.i)}});
  const key=(id,fn)=>$(id).addEventListener("click",()=>{appHaptic("tick"); if(!started) return; fn(); heroUpdate(); heroWake()});
  key("hkSound",()=>{toggleSound()}); key("hkPause",togglePause); key("hkStart",()=>{soOn()?tvForward():tvFromStart()});
  key("hkFull",()=>{if(lookNow==="console") fullNext(maxRetro?"retro":"plain","max"); toggleFullscreen()}); key("hkShare",shareNow); // Maximize: its own look (fullNext)
  // OGTV's logo at the foot: full screen in the retro set (by request, 11 Dec 2026), always (12 Dec 2026: "even if someone switches
  // to normal from there afterwards"; fullNext). The phone turns sideways (toggleFullscreen)
  $("cbLogo").addEventListener("click",e=>{e.currentTarget.blur(); appHaptic("tick"); if(!started||lookNow!=="console") return; fullNext("retro","logo"); toggleFullscreen()}); // blur: back upright, the logo shows no trace of the tap
  $("hkHelp").addEventListener("click",openHelp);
  $("screen").addEventListener("click",()=>{if(lookNow==="console") heroWake()});
  const pad=document.createElement("div"); pad.className="numpad"; pad.id="numpad"; pad.hidden=true; pad.setAttribute("role","group"); pad.setAttribute("aria-label","Channel number");
  pad.innerHTML=[1,2,3,4,5,6,7,8,9].map(d=>`<button type="button" data-d="${d}">${d}</button>`).join("")+'<button type="button" class="np-x" aria-label="Close">×</button><button type="button" data-d="0">0</button><span class="np-typed" id="npTyped"></span>';
  document.body.append(pad);
  pad.addEventListener("click",e=>{const b=e.target.closest("button"); if(!b) return; if(!b.dataset.d){numpad(false); return} appHaptic("tick"); if(!started) return; typeDigit(b.dataset.d); $("npTyped").textContent=digits?"CH "+digits:""});
  $("heroCh").addEventListener("click",()=>{if(started){$("npTyped").textContent=""; numpad()}});
  addEventListener("pointerdown",e=>{if(!pad.hidden&&!e.target.closest("#numpad,#heroCh")) numpad(false)},true);
  // How to use the app: in Help, and in the About page's guide
  const GUIDE=`<ul class="ab-list">
    <li><b>Change channel:</b> swipe across the picture, or turn the record under it and tap a disc or Watch. Tap the channel's number for a number pad.</li>
    <li><b>Programme guide:</b> guide, at the foot of the screen: what's on every channel, now or at any hour today. Watch tunes to it.</li>
    <li><b>Full screen:</b> turn the phone sideways, or the full-screen button. There you have the channel list (tap the picture) and every look: Retro with its knobs, Radio and the rest. Turn the phone upright again for the console.</li>
    <li><b>Fill the screen:</b> in full screen, spread two fingers on the picture and it covers the whole screen. Pinch them together for the whole picture again.</li>
    <li><b>Refresh:</b> glide down from the top of the picture, upright or in full screen, until the gold ring closes. In full screen, the same slide lower down is the volume.</li>
    <li><b>From the start:</b> the circular arrow plays the programme on now from its beginning; it turns gold while you are behind, and a tap goes back to live.</li>
    <li><b>Volume:</b> the phone's volume keys (in full screen, the retro TV's Volume knob is the same volume). OGTV opens muted: turn the volume up, or tap the speaker button, for its sound. The speaker button silences it again.</li>
    ${IOS?`<li class="h-store"><b>Leaving the app:</b> OGTV pauses when you open another app or lock the iPhone, and picks up live when you come back.</li>
    <li class="h-home" hidden><b>Leaving the app:</b> with its sound on, OGTV carries on as sound over your other apps and with the iPhone locked. The lock screen pauses it and changes channel.</li>
    <li><b>Headphones and Bluetooth:</b> play and pause.</li>`
    :`<li class="h-store"><b>Leaving the app:</b> the picture carries on in a small window over your other apps, with previous, pause and next. Close the window to stop. With the screen off, OGTV pauses, and picks up live when you come back.</li>
    <li class="h-home" hidden><b>Leaving the app:</b> a channel with a picture carries on in a small window; music carries on as sound, with the screen off too. The notification pauses it and changes channel.</li>
    <li><b>Headphones and Bluetooth:</b> play and pause, and next and previous change channel.</li>`}
    <li><b>Share:</b> sends the channel's address; it opens the app on that channel, or the website.</li></ul>`;
  const hs=document.createElement("section"); hs.className="h-phone"; hs.id="h-phone";
  hs.innerHTML=`<h3>The OGTV app</h3><p>Every channel is always on, so you join each programme where it is, like real TV.</p>${GUIDE}<p>The app's settings, the channels, the Terms of Use and the Privacy Policy are in About, at the foot of the screen.</p>`;
  help.insertBefore(hs,$("h-start"));
  // The About page (by request, 10 Dec 2026): the app, a guide, the channels with what's on, the Terms of Use and the Privacy
  // Policy, over the console. The picture goes on in a small window at the foot, as small as YouTube allows a player (200 px
  // tall); a tap on it, the back arrow, or Back comes back to the console. The legal pages are the site's own (/terms/,
  // /privacy/), read once into the page, so there is one text of each
  const ab=document.createElement("section"); ab.className="about-page"; ab.id="aboutPage"; ab.hidden=true; ab.setAttribute("aria-label","About OGTV");
  ab.innerHTML=`<header class="ab-top"><button type="button" class="ab-back" id="aboutBack" aria-label="Back to OGTV"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></button>
    <span class="logo" aria-hidden="true"><svg class="logo-mark" viewBox="0 0 150 120"><use href="#ogmark"></use></svg><span class="logo-word">GTV</span></span></header>
    <nav class="ab-nav" aria-label="About">${[["app","The app"],["guide","Guide"],["channels","Channels"],["terms","Terms"],["privacy","Privacy"]].map(([k,t])=>`<a href="#ab-${k}" data-k="${k}">${t}</a>`).join("")}</nav>
    <section class="ab-sec" id="ab-app"><h2>TV that's always on</h2>
      <p>OGTV is free TV made from official YouTube uploads: 47 channels of news, knowledge, sports, lifestyle, entertainment and music, in Hindi and English. Every channel runs to a schedule, so everyone watching sees the same moment and you join each programme where it is, like real TV. There is nothing to sign up for.</p>
      <p>It opens on Latest Mix: the last two days' trending videos from every channel, one after another.</p>
      <h3>The app</h3>
      <p>Held upright, the picture, what's on, the record of channels, and the programme guide a tap away. Turned sideways, full screen, with the channel list and the retro TV with its knobs.${IOS?"":" Leave the app and the picture plays on in a small window."}</p>
      <div class="h-set"><label><input type="checkbox" id="setOpening"> Play the opening when OGTV starts</label><label id="setBgRow" hidden><input type="checkbox" id="setBg"> Keep playing with the ${IOS?"iPhone locked (from the next start)":"screen off"}</label></div>
      <p class="h-about" id="appAbout"></p>
      <div class="ab-social" aria-label="OGTV elsewhere"><a href="https://www.instagram.com/ogtv.co.in/" target="_blank" rel="noopener" aria-label="OGTV on Instagram" title="OGTV on Instagram"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><path d="M16.6 7.4h.01"/></svg></a><a href="https://x.com/ogtvindia" target="_blank" rel="noopener" aria-label="OGTV on X" title="OGTV on X"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.8h3.7l10.3 14.4h-3.7z"/><path d="M18.6 4.8l-5.5 6.2M10.9 13.2l-5.5 6"/></svg></a></div></section>
    <section class="ab-sec" id="ab-guide"><h2>Guide</h2>${GUIDE}</section>
    <section class="ab-sec" id="ab-channels"><h2>Channels</h2><p class="ab-note">What's on now. Tap one to watch it.</p><div id="abChannels"></div></section>
    <section class="ab-sec ab-legal" id="ab-terms"><h2>Terms of Use</h2><div id="abTerms"><p class="ab-note">Loading…</p></div></section>
    <section class="ab-sec ab-legal" id="ab-privacy"><h2>Privacy Policy</h2><div id="abPrivacy"><p class="ab-note">Loading…</p></div></section>`;
  document.body.append(ab);
  // The programme guide (by request, 11 Dec 2026): a page of its own, as About is, from guide. at the console's foot, the picture
  // going on in the small window. It is the site's own guide (its hours, the channels' days, Watch), moved into the page and open
  const gp=document.createElement("section"); gp.className="about-page guide-page"; gp.id="guidePage"; gp.hidden=true; gp.setAttribute("aria-label","Programme guide");
  gp.innerHTML=`<header class="ab-top"><button type="button" class="ab-back" id="guideBack" aria-label="Back to OGTV"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></button><h2 class="gp-h">Programme guide</h2></header>`;
  gp.append($("guide")); document.body.append(gp);
  $("guideBtn").addEventListener("click",()=>{appHaptic("tick"); openAbout("guidePage")});
  $("guideBack").addEventListener("click",closeAbout);
  gp.addEventListener("click",e=>{if(e.target.closest(".lwatch,.lhead,.lstart")){appHaptic("select"); setTimeout(closeAbout,0)}}); // Watch (or From start): it tunes (the guide's own handler), and the console comes back
  // The card under the console (by request, 11 Dec 2026): scrolled to, below the console's one screen, the website's panel under
  // the TV: the channel, what's on (its times, its YouTube channel and description, why it's on), what's next and the rest of
  // its day, then the whole programme guide a tap away. The panel itself is moved here, so it is the one the website keeps up
  const cc=document.createElement("section"); cc.className="ccard"; cc.id="ccard"; cc.setAttribute("aria-label","What's on, in full");
  cc.innerHTML='<button type="button" class="cc-guide" id="ccGuide">Programme guide<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg></button>'
    +'<p class="cc-by">by Shubhank Sargam</p>'; // at the card's foot (by request, 12 Dec 2026)
  cc.prepend($("nowPanel")); $("main-tv").after(cc);
  // Pull to refresh (by request, 12 Dec 2026: "refresh the app if one swipes from the top like browser"; made anew 13 Dec 2026, the
  // first, a round arrow, "does not look premium ... it should feel premium too"): in the console, at its top, the whole console
  // comes down under the finger, giving less the further it goes, and in the room it leaves one of OGTV's records turns with the
  // pull while a hairline of gold closes round it. Closed, it is felt (a tick in the hand) and lit; let go there, the record spins
  // on, the console and its sound fade into the dark, and OGTV loads again on the channel it was on (resumeMark), coming up as it
  // does when it opens (phoneReveal). Let go sooner, all of it glides back. In full screen the same, from the top third of the
  // picture (pullZone), the whole screen coming down; from the very edge, where Android's bars are brought back, only on a longer
  // pull. Not over About, the guide, Help or the Terms; a sideways start (the record, the thread) is never a pull
  {const SLOP=8, R=28, GLIDE="cubic-bezier(.22,1,.36,1)"; let FAR=130, tv=$("main-tv"), y0=null, x0=0, d=0, raf=0, armed=false, going=false; const el=$("ptr"), root=document.documentElement;
    const PICTURE="#fsCatch,.crt-glass,#tapCatch,#static,#card"; // the surfaces a swipe changes channel on (swipeSurf)
    const can=t=>!going&&!$("help").open&&!$("termsVeil")&&(lookNow==="console"?!aboutOpen()&&scrollY<=0:pullZone(t.clientY)&&!!t.target.closest&&!!t.target.closest(PICTURE));
    const give=v=>150*(1-Math.exp(-v/190)); // how far the console comes down for a pull of v: 74 px when the ring closes, never past 150
    const place=(o,p)=>{if(!REDUCED) tv.style.transform=o?`translate3d(0,${o.toFixed(1)}px,0)`:""; el.style.transform=`translate3d(-50%,${(o/2-R).toFixed(1)}px,0) scale(${(.72+.28*p).toFixed(3)})`};
    const draw=()=>{raf=0; if(y0===null) return; const p=Math.min(1,d/FAR); place(give(d),p); el.style.opacity=Math.max(0,Math.min(1,(d-16)/60)).toFixed(2);
      el.style.setProperty("--p",(p*100).toFixed(1)); el.lastChild.style.transform=`rotate(${(d*1.7).toFixed(1)}deg)`;
      if(p>=1!==armed){armed=p>=1; el.classList.toggle("go",armed); appHaptic(armed?"tune":"tick")}};
    const ease=ms=>{const t=`transform ${ms}ms ${GLIDE}`; tv.style.transition=`${t},opacity .42s ease`; el.style.transition=`${t},opacity ${Math.round(ms*.6)}ms ease`};
    const still=()=>{tv.style.transition=""; el.style.transition=""; el.classList.remove("spin")}; // .pulling (css): the page snaps to the console, and would follow it down
    const back=()=>{y0=null; cancelAnimationFrame(raf); raf=0; armed=false; if(!d) return; d=0; ease(560); el.classList.remove("go"); place(0,0); el.style.opacity="0"; setTimeout(()=>{if(y0===null&&!going){still(); root.classList.remove("pulling")}},580)};
    const refresh=()=>{going=true; y0=null; cancelAnimationFrame(raf); resumeMark(); ease(420); place(96,1); el.style.opacity="1"; el.classList.add("spin"); appHaptic("tick");
      setTimeout(()=>{root.classList.add("refreshing"); if(!muted&&player){let v=10; const t=setInterval(()=>{try{player.setVolume(Math.max(0,--v)*10)}catch(e){} if(v<=0) clearInterval(t)},36)}},560);
      setTimeout(()=>location.reload(),1040)};
    // An iPhone's own scrolling takes a finger for itself within a moment, and the page is then told no more of it (a pull was lost
    // so now and then, 13 Dec 2026): there the console claims a pull down at its first move (not passive)
    const on=IOS?$("main-tv"):window, how={passive:!IOS};
    on.addEventListener("touchstart",e=>{if(y0!==null){back(); return} if(e.touches.length!==1||!can(e.touches[0])) return;
      tv=$(lookNow==="full"?"room":"main-tv"); FAR=lookNow==="full"&&e.touches[0].clientY<appEdges.t?Math.max(130,innerHeight*.5):130; y0=e.touches[0].clientY; x0=e.touches[0].clientX; d=0},how);
    on.addEventListener("touchmove",e=>{if(y0===null) return; const t=e.touches[0], dy=t.clientY-y0, dx=t.clientX-x0;
      if(IOS&&e.cancelable&&(d||dy>0&&dy>=Math.abs(dx))) e.preventDefault();
      if(!d&&(dy<=SLOP||Math.abs(dx)>dy)){if(dy<-SLOP||Math.abs(dx)>12) y0=null; return} // up, or sideways: not a pull. Up by more than a tremble: a finger's first move, a third of a pixel up, ended the pull on iPhones (Android's browser keeps such moves to itself; found 13 Dec 2026)
      if(lookNow==="console"&&scrollY>0){back(); return}
      if(!d){still(); root.classList.add("pulling")} d=Math.max(.1,dy-SLOP); if(!raf) raf=requestAnimationFrame(draw)},how);
    on.addEventListener("touchend",()=>{if(y0===null) return; d>=FAR?refresh():back()},{passive:true});
    on.addEventListener("touchcancel",back,{passive:true});
    // At its top the console scrolls only down, so a pull, and a pull taken back, is the finger's alone (css: .down)
    addEventListener("scroll",()=>root.classList.toggle("down",scrollY>1),{passive:true});
    // The page starts dark but for the record, spinning on where the last one left it (index.html, css .phone-on: the plain page
    // showed for a moment before this script ran). Back from a refresh it fades as the console comes up; otherwise it goes at once
    const gone=()=>{still(); el.style.cssText=""}; root.classList.add("phone-on");
    if(RESUME){el.style.transition="opacity .7s ease .15s"; requestAnimationFrame(()=>requestAnimationFrame(()=>{el.style.opacity="0"})); setTimeout(()=>{if(y0===null&&!going) gone()},950)} else gone()}
  $("ccGuide").addEventListener("click",()=>{appHaptic("tick"); openAbout("guidePage")});
  $("setOpening").addEventListener("change",e=>toApp({t:"set",k:"opening",v:e.target.checked}));
  $("setBg").addEventListener("change",e=>toApp({t:"set",k:"bg",v:e.target.checked}));
  $("aboutBtn").addEventListener("click",()=>{appHaptic("tick"); openAbout()});
  $("aboutBack").addEventListener("click",closeAbout);
  $("room").addEventListener("click",e=>{if(aboutOpen()){e.preventDefault(); e.stopPropagation(); closeAbout()}},true); // the small window: back to the console
  ab.addEventListener("click",e=>{const c=e.target.closest(".ab-ch"); if(c){appHaptic("select"); closeAbout(); tune(+c.dataset.i); return}
    const a=e.target.closest("a"); if(!a) return; const h=a.getAttribute("href")||"";
    const to=h.startsWith("#ab-")?h.slice(1):/^\/terms\/?/.test(h)?"ab-terms":/^\/privacy\/?/.test(h)?"ab-privacy":""; // the page's own sections, and the legal pages' links to each other
    if(to){e.preventDefault(); $(to).scrollIntoView({behavior:smooth(),block:"start"})}});
}
function aboutOpen(){return document.documentElement.classList.contains("about-open")}
// About and the programme guide: pages over the console, the picture in the small window (html.about-open), one at a time
function openAbout(page="aboutPage"){if(!PHONE_APP||aboutOpen()) return; numpad(false);
  if(page==="aboutPage"){renderAboutChannels(); loadLegal(); track("about","About opened")} else {guideLater(); setGuideOpen(true); track("guide","Programme guide opened")}
  document.documentElement.classList.add("about-open"); const p=$(page); p.hidden=false; p.scrollTop=0}
function closeAbout(){if(!aboutOpen()) return; document.documentElement.classList.remove("about-open"); ["aboutPage","guidePage"].forEach(id=>{const p=$(id); if(p) p.hidden=true}); heroWake()}
// The channels, by kind, with what is on each now (where its programmes are loaded; otherwise what it is)
function renderAboutChannels(){let g=""; $("abChannels").innerHTML=CHANNELS.map((c,i)=>{const s=onNow(i), on=s&&!s.pending&&!s.menu?onAir(s):c.en||"";
  return (c.group!==g?(g=c.group,`<h3>${esc(g)}</h3>`):"")+`<button type="button" class="ab-ch${i===cur?" on":""}" data-i="${i}"><b>${c.n}</b><span><em>${esc(c.name)}</em><small>${esc(on)}</small></span></button>`}).join("")}
var legalRead; // the Terms and the Privacy Policy, read once from the site's own pages
function loadLegal(){if(legalRead) return; legalRead=true;
  [["/terms/","abTerms"],["/privacy/","abPrivacy"]].forEach(([u,id])=>fetch(u).then(r=>r.ok?r.text():Promise.reject()).then(t=>{
    const m=new DOMParser().parseFromString(t,"text/html").querySelector("main.legal"); if(!m) throw 0; const h=m.querySelector("h1"); if(h) h.remove();
    m.querySelectorAll("script,style,iframe").forEach(e=>e.remove()); $(id).innerHTML=m.innerHTML})
    .catch(()=>{legalRead=false; $(id).innerHTML=`<p class="ab-note">Couldn't load it just now. It is also at ogtv.co.in${u}.</p>`}))}
// The programme guide is built once the intro has handed over (or after 12 s if no one presses play)
let guideBuilt=false;
function guideLater(){if(guideBuilt)return; guideBuilt=true; renderGuide()}
setTimeout(guideLater,TV_APP?45e3:12000); // the TV app never shows the guide: not while its first picture is being made
