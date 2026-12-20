/* ---------- Analytics: GoatCounter (no cookies, no personal data) ----------
   Set GC_CODE to your GoatCounter site code (the "ogtv" in ogtv.goatcounter.com). Empty = no tracking. */
const GC_CODE = "shubhank";

window.goatcounter = {no_onload: true}; // we count the visit ourselves, without the ?ch= query
const LANDING = location.pathname; // the page the visit opened on, before tuning rewrites the address to /<channel>/
// Nothing is counted on the children's channel (by request, 20 Dec 2026), not even that its page was opened: YouTube's rules (Developer
// Policies, III.E.4) want no tracking around videos made for kids. A visit that begins there is counted from the first other channel
// on, and GoatCounter isn't fetched before that. Nor is anything counted while a video made for kids plays on another channel (playingKid,
// js/app.js)
const UNCOUNTED = ["bachche"], OPENS_ON = (document.querySelector('meta[name="ogtv-ch"]')||{}).content||"";
function uncounted(){try{return playingKid||UNCOUNTED.includes(CHANNELS[cur].key)}catch(e){return UNCOUNTED.includes(OPENS_ON)}} // before js/app.js has a channel (cur), the page's own
function track(name, title){ // events show up as paths in the GoatCounter dashboard
  if(!GC_CODE||uncounted()) return; loadCounter();
  const send=()=>window.goatcounter.count({path:name, title:title||name, event:true});
  window.goatcounter.count ? send() : (window.__gcQueue=window.__gcQueue||[]).push(send);
}
let counterAsked=false;
function loadCounter(){ if(counterAsked) return; counterAsked=true;
  // a fixed version with its hash, so the browser refuses the script if the CDN ever serves anything else
  const s=document.createElement("script"); s.async=true; s.src="https://gc.zgo.at/count.v4.js";
  s.integrity="sha384-nRw6qfbWyJha9LhsOtSb2YJDyZdKvvCFh0fJYlkquSFjUxp9FVNugbfy8q1jdxI+"; s.crossOrigin="anonymous";
  s.dataset.goatcounter=`https://${GC_CODE}.goatcounter.com/count`;
  // the visit is counted by page: "/" or a /<channel>/ landing page
  s.onload=()=>{if(!UNCOUNTED.includes(OPENS_ON)) window.goatcounter.count({path:LANDING, title:document.title}); (window.__gcQueue||[]).forEach(f=>f()); window.__gcQueue=[]};
  document.head.appendChild(s);
}
if(GC_CODE&&!UNCOUNTED.includes(OPENS_ON)) loadCounter();
// Script errors show up in the dashboard as js-error-… events (at most 5 a visit), so a broken screen doesn't go unnoticed
let errorsSent=0;
function reportError(kind,msg){if(errorsSent++>=5)return; try{track("js-error-"+kind,String(msg||"unknown").slice(0,150))}catch(e){}}
addEventListener("error",e=>reportError("script",(e.message||"")+" @ "+String(e.filename||"").split("/").pop()+":"+(e.lineno||0)));
addEventListener("unhandledrejection",e=>reportError("promise",e.reason&&e.reason.message||e.reason));
