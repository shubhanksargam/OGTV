/* ---------- The channel record (by request) ----------
   Above the panel under the TV (what's on now) is a record, of which only the bottom segment shows: black vinyl with its grooves and
   a gold rim, and every channel round its rim, all 360 degrees of it, each a small disc with the cover of what's on it
   now. The channel you're on sits at the bottom centre; its neighbours rise away along the rim on either side, smaller
   the further they are. Turning the record (drag or swipe across it, a trackpad's sideways scroll, or ← → once it has
   focus) browses the channels: the one at the centre shows what's on it, as the full-screen strip does, with Watch.
   A tap on a channel's disc watches it, and the record turns to it. Left alone for 15 s, it turns back to the channel
   you're on. It moves only while it turns, and only by transforms (kind to a phone's GPU). */
(()=>{
const dial=document.getElementById("dial"); if(!dial) return;
const ring=dial.querySelector(".dial-ring"), info=document.getElementById("dialInfo");
const N=CHANNELS.length, STEP=2*Math.PI/N, IDLE=15e3;
const still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const wrapD=d=>((d%N)+N*1.5)%N-N/2;            // a distance round the record, -N/2 to N/2 channels
const at=p=>((Math.round(p)%N)+N)%N;            // the channel at a position
const LIFT=54; // room under the centre disc for its number and name, above the rim
let W=0, H=0, D=100, r=700, pos=cur, target=cur, raf=0, drag=null, dragged=false, idle=0, wheelT=0, shown=-1, busy=false, pending=null, changeT=0;
// The record itself is painted once onto a canvas the size of the panel (drawRecord), so nothing about it has to be
// painted again while the TV is busy tuning in; and the little spinning record for tuning in sits on its own layer
const cv=document.createElement("canvas"); cv.className="dial-record"; cv.setAttribute("aria-hidden","true");
dial.querySelector(".dial-record").replaceWith(cv);
// Each segment of channels has its own shade of vinyl (by request), on a second canvas over the grooves that turns with
// the record: News red, Knowledge teal, Sports green, Lifestyle amber, Entertainment blue, Music violet
const tc=document.createElement("canvas"); tc.className="dial-record dial-tint"; tc.setAttribute("aria-hidden","true"); cv.after(tc);
const TINT={Latest:"214,174,96",News:"229,72,58",Knowledge:"63,184,168",Sports:"70,180,90",Lifestyle:"242,160,61",Entertainment:"79,124,240",Music:"163,92,240"};
let geo=null, tintAt=null;
// Each channel's own cover (by request, 29 Nov 2026): a small picture drawn here, in the black and white of the programmes'
// covers, so no disc is ever blank. It is there from the first paint, with nothing to fetch; the programme's own YouTube
// picture comes only after the TV's picture is playing (dialGo) and fades in over it once loaded (one that won't load leaves
// it be). A subject for the channel, lit from the top left, on its segment's texture; made when its disc first comes round.
const XY=(cx,cy,r,a)=>{a*=Math.PI/180; return [cx+r*Math.cos(a),cy+r*Math.sin(a)]};
const P=(cx,cy,r,a)=>XY(cx,cy,r,a).map(v=>v.toFixed(1)).join(" ");
const poly=(n,r,cx=50,cy=50,a0=-90,r2=r)=>"M"+Array.from({length:r2===r?n:n*2},(_,k)=>r2===r?P(cx,cy,r,a0+k*360/n):P(cx,cy,k%2?r2:r,a0+k*180/n)).join("L")+"Z";
const rays=(cx,cy,r1,r2,angles)=>angles.map(a=>"M"+P(cx,cy,r1,a)+"L"+P(cx,cy,r2,a)).join("");
const F='fill="currentColor"', FO=o=>'fill="currentColor" fill-opacity="'+o+'"', SW=w=>'stroke-width="'+w+'"';
const bars=(x0,step,base,hs,mid)=>hs.map((h,k)=>{const x=x0+k*step; return mid?"M"+x+" "+(50-h/2)+"V"+(50+h/2):"M"+x+" "+base+"V"+(base-h)}).join("");
const MOTIF={
  latest:'<circle cx="50" cy="50" r="33"/><path d="M38 28L74 50L38 72Z" '+FO(.22)+'/>',
  livenews:'<path d="'+["M38 38A17 17 0 0 0 38 62","M62 38A17 17 0 0 1 62 62","M30.9 30.9A27 27 0 0 0 30.9 69.1","M69.1 30.9A27 27 0 0 1 69.1 69.1","M23.8 23.8A37 37 0 0 0 23.8 76.2","M76.2 23.8A37 37 0 0 1 76.2 76.2"].join("")+'"/><path d="M50 52L41 86M50 52L59 86M44 76H56"/>',
  khabar:'<rect x="39" y="14" width="22" height="40" rx="11" '+FO(.2)+'/><path d="M30 46V50A20 20 0 0 0 70 50V46M50 70V82M38 84H62"/>',
  magadh:'<rect x="20" y="22" width="60" height="56" rx="3" '+FO(.12)+'/><path d="M28 32H72" '+SW(5)+'/><path d="M28 44H45M28 52H45M28 60H45M28 68H45M55 44H72M55 52H72M55 60H72M55 68H72" '+SW(2)+'/>',
  news:'<circle cx="50" cy="50" r="32" '+FO(.12)+'/><ellipse cx="50" cy="50" rx="13" ry="32"/><path d="M18 50H82M22.3 34H77.7M22.3 66H77.7"/>',
  gyaan:'<path d="M50 30Q36 22 17 26V72Q36 68 50 76Z" '+FO(.15)+'/><path d="M50 30Q64 22 83 26V72Q64 68 50 76Z" '+FO(.15)+'/><path d="M24 36Q34 33 42 36M24 44Q34 41 42 44M24 52Q34 49 42 52M24 60Q34 57 42 60M58 36Q66 33 76 36M58 44Q66 41 76 44M58 52Q66 49 76 52M58 60Q66 57 76 60" '+SW(1.8)+'/>',
  vigyan:'<ellipse cx="50" cy="50" rx="35" ry="12"/><ellipse cx="50" cy="50" rx="35" ry="12" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="35" ry="12" transform="rotate(120 50 50)"/><circle cx="85" cy="50" r="3.5" '+F+'/><circle cx="32.5" cy="19.7" r="3.5" '+F+'/><circle cx="32.5" cy="80.3" r="3.5" '+F+'/>',
  curious:'<path d="M35 34Q35 17 50 17Q67 17 67 32Q67 42 57 47Q50 51 50 60" '+SW(7)+'/><circle cx="50" cy="76" r="5.5" '+F+' stroke="none"/>',
  data:'<path d="M17 79H83"/><rect x="22" y="60" width="10" height="19" rx="1.5" '+FO(.3)+'/><rect x="37" y="46" width="10" height="33" rx="1.5" '+FO(.3)+'/><rect x="52" y="35" width="10" height="44" rx="1.5" '+FO(.3)+'/><rect x="67" y="22" width="10" height="57" rx="1.5" '+FO(.3)+'/>',
  classroom:'<path d="M16 42L50 26L84 42L50 58Z" '+FO(.25)+'/><path d="M30 50V64Q50 76 70 64V50M84 42V62"/><circle cx="84" cy="66" r="3.5" '+F+'/>',
  dsd:'<path d="M26 28H50A22 22 0 0 1 50 72H26Z" '+FO(.15)+'/><path d="M12 39H26M12 61H26M72 50H88"/>',
  tech:'<rect x="30" y="30" width="40" height="40" rx="4" '+FO(.15)+'/><path d="M39 30V19M50 30V19M61 30V19M39 70V81M50 70V81M61 70V81M30 39H19M30 50H19M30 61H19M70 39H81M70 50H81M70 61H81"/>',
  paisa:'<path d="M18 20V80H84"/><path d="M24 70L40 52L52 61L75 32" '+SW(4)+'/><path d="M63 31L76 30L76 43" '+SW(4)+'/>',
  baatcheet:'<path d="M18 22H56Q62 22 62 28V44Q62 50 56 50H32L22 58V50H18Q12 50 12 44V28Q12 22 18 22Z"/><path d="M44 48H82Q88 48 88 54V70Q88 76 82 76H78V84L68 76H44Q38 76 38 70V54Q38 48 44 48Z" '+FO(.25)+'/><circle cx="26" cy="36" r="2.5" '+F+'/><circle cx="36" cy="36" r="2.5" '+F+'/><circle cx="46" cy="36" r="2.5" '+F+'/>',
  niche:'<circle cx="50" cy="50" r="31"/><path d="M50 19L58 50L50 81L42 50Z"/><path d="M50 19L58 50H42Z" '+F+'/><path d="M50 9V14M50 86V91M9 50H14M86 50H91"/>',
  cricket:'<g transform="rotate(-35 50 50)"><rect x="42" y="12" width="16" height="52" rx="6" '+FO(.22)+'/><path d="M50 64V86" '+SW(5)+'/></g><circle cx="76" cy="72" r="7.5" '+F+'/>',
  classics:'<path d="M37 30V80M50 30V80M63 30V80" '+SW(4.5)+'/><path d="M36 25H49M51 25H64" '+SW(3)+'/><path d="M22 84H78"/><circle cx="78" cy="68" r="6" '+F+'/>',
  khel:'<path d="M34 12L45 48M66 12L55 48" '+SW(5)+'/><circle cx="50" cy="66" r="16" '+FO(.2)+'/><path d="'+poly(5,8,50,66,-90,3.4)+'" '+F+' stroke="none"/>',
  football:'<circle cx="50" cy="50" r="31" '+FO(.1)+'/><path d="'+poly(5,9)+'" '+F+'/>'+[0,1,2,3,4].map(k=>{const a=-90+k*72, [x,y]=XY(50,50,24,a); return '<path d="'+poly(5,6.5,x,y,a+180)+'" '+F+'/><path d="M'+P(50,50,9,a)+"L"+P(50,50,18,a)+'"/>'}).join(""),
  worldsport:'<path d="M34 20H66V34Q66 54 50 56Q34 54 34 34Z" '+FO(.22)+'/><path d="M34 26H26Q22 26 22 31Q22 42 34 44M66 26H74Q78 26 78 31Q78 42 66 44M50 56V68"/><path d="M38 68H62V78H38Z" '+FO(.3)+'/>',
  sehat:'<path d="M10 52H31L37 40L45 66L54 24L61 52H90" '+SW(3.6)+'/>',
  rasoi:'<path d="M20 56H80Q78 78 50 80Q22 78 20 56Z" '+FO(.25)+'/><path d="M38 46Q32 38 38 30Q44 22 38 14M50 46Q44 38 50 30Q56 22 50 14M62 46Q56 38 62 30Q68 22 62 14"/>',
  safar:'<path d="M10 76L36 36L50 56L62 40L90 76Z" '+FO(.22)+'/><path d="M30 45L36 36L42 45"/><circle cx="72" cy="24" r="7"/>',
  bachche:'<path d="'+poly(5,35,50,53,-90,15)+'" '+FO(.22)+'/><path d="'+poly(4,5,20,22,0,1.5)+poly(4,4,82,24,0,1.2)+'" '+F+' stroke="none"/>',
  aangan:'<path d="M15 48L50 20L85 48"/><path d="M25 42V80H75V42" '+FO(.12)+'/><rect x="43" y="60" width="14" height="20" '+FO(.3)+'/><path d="M64 30V20H71V36"/>',
  hasya:'<circle cx="50" cy="50" r="32" '+FO(.12)+'/><circle cx="38" cy="39" r="3.8" '+F+'/><circle cx="62" cy="39" r="3.8" '+F+'/><path d="M32 57Q50 77 68 57"/>',
  bihar:'<path d="M10 62H90"/><path d="M30 62A20 20 0 0 1 70 62" '+FO(.25)+'/><path d="'+rays(50,62,26,35,[-165,-135,-105,-75,-45,-15])+'"/><path d="M42 62L26 90M47 62L42 90M53 62L58 90M58 62L74 90" '+SW(1.8)+'/>',
  fiction:'<rect x="20" y="44" width="60" height="34" rx="3" '+FO(.15)+'/><path d="M20 44L17 32L77 21L80 33Z" '+FO(.3)+'/><path d="M29 30L34 41M43 27L48 39M57 25L62 37M71 22L75 34M20 56H80" '+SW(2.4)+'/>',
  retro:'<circle cx="50" cy="50" r="33" '+FO(.12)+'/>'+[0,60,120,180,240,300].map(a=>{const [x,y]=XY(50,50,20.5,a-90); return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="7"/>'}).join(""),
  premium:'<g transform="rotate(-18 50 50)"><rect x="32" y="4" width="36" height="92" '+FO(.15)+'/><path d="M32 36H68M32 64H68"/><path d="'+[10,18,26,34,42,50,58,66,74,82,90].map(y=>"M36 "+y+"h3M61 "+y+"h3").join("")+'" '+SW(3.2)+'/></g>',
  southgems:'<path d="M27 38L39 23H61L73 38L50 79Z" '+FO(.2)+'/><path d="M27 38H73M39 23L45 38L50 79L55 38L61 23" '+SW(2.2)+'/>',
  select:'<path d="M50 79C24 61 15 44 23 31C31 19 46 22 50 33C54 22 69 19 77 31C85 44 76 61 50 79Z" '+FO(.22)+'/>',
  bollywood:'<ellipse cx="32" cy="70" rx="8.5" ry="6.5" transform="rotate(-20 32 70)" '+F+'/><ellipse cx="66" cy="62" rx="8.5" ry="6.5" transform="rotate(-20 66 62)" '+F+'/><path d="M40 67V26M74 59V18"/><path d="M40 26L74 18" '+SW(7)+'/><path d="M40 35L74 27" '+SW(4)+'/>',
  drive:'<circle cx="50" cy="50" r="32"/><circle cx="50" cy="50" r="25" stroke-opacity=".45"/><path d="M18 50Q34 45 41 50M82 50Q66 45 59 50M50 59V82" '+SW(5.5)+'/>',
  festival:'<path d="'+bars(20,10,78,[20,38,28,50,34,44,22])+'" '+SW(6)+'/><path d="'+poly(4,5,78,20,0,1.5)+'" '+F+' stroke="none"/>',
  hits2010:'<rect x="32" y="13" width="36" height="74" rx="7" '+FO(.12)+'/><rect x="36.5" y="25" width="27" height="48" rx="2" stroke-opacity=".55"/><path d="M45 19H55"/><circle cx="50" cy="80" r="2.8"/>',
  hits2000:'<circle cx="50" cy="50" r="33" '+FO(.14)+'/><circle cx="50" cy="50" r="14"/><path d="M28.5 36A25 25 0 0 1 42 25.5M71.5 64A25 25 0 0 1 58 74.5" stroke-opacity=".75"/>',
  hits90:'<rect x="13" y="25" width="74" height="50" rx="5" '+FO(.12)+'/><rect x="23" y="33" width="54" height="23" rx="3"/><circle cx="36" cy="44.5" r="6"/><circle cx="64" cy="44.5" r="6"/><path d="M27 75L31 64H69L73 75"/>',
  deccan:'<rect x="27" y="12" width="46" height="76" rx="5" '+FO(.12)+'/><circle cx="50" cy="29" r="7"/><circle cx="50" cy="61" r="16"/><circle cx="50" cy="61" r="5.5" '+F+'/>',
  anthems:'<path d="M30 21L12 74H44ZM70 21L56 74H88Z" '+FO(.24)+' stroke="none"/><circle cx="30" cy="20" r="5.5" '+F+'/><circle cx="70" cy="20" r="5.5" '+F+'/>'+[19,31,43,57,69,81].map(x=>'<circle cx="'+x+'" cy="80" r="4.2" '+F+' stroke="none"/>').join("")+'<path d="M24 78L18 62M38 77L40 61M62 77L60 61M76 78L82 62" '+SW(2.6)+'/>',
  english:'<path d="M24 60V50A26 26 0 0 1 76 50V60"/><rect x="17" y="54" width="15" height="25" rx="5.5" '+FO(.35)+'/><rect x="68" y="54" width="15" height="25" rx="5.5" '+FO(.35)+'/>',
  gym:'<g transform="rotate(-28 50 50)"><path d="M30 50H70" '+SW(5)+'/><rect x="21" y="33" width="10" height="34" rx="2" '+FO(.35)+'/><rect x="69" y="33" width="10" height="34" rx="2" '+FO(.35)+'/><rect x="13" y="40" width="8" height="20" rx="2"/><rect x="79" y="40" width="8" height="20" rx="2"/></g>',
  punjabi:'<path d="M22 36Q50 28 78 36V64Q50 72 22 64Z" '+FO(.15)+'/><ellipse cx="22" cy="50" rx="6" ry="14" '+FO(.3)+'/><ellipse cx="78" cy="50" rx="6" ry="14" '+FO(.3)+'/><path d="M28 37L36 63L44 35L52 65L60 35L68 63" '+SW(2)+'/><path d="M66 22L88 10" '+SW(3.5)+'/>',
  raag:'<circle cx="33" cy="68" r="17" '+FO(.22)+'/><path d="M44 57L80 19" '+SW(7)+'/><path d="M30 72L84 15" '+SW(1.2)+'/><circle cx="82" cy="17" r="5"/><path d="M68 24L63 19M74 30L69 25" '+SW(2.2)+'/>',
  geet:'<path d="M46 55L68 17A17 17 0 0 1 88 40Z" '+FO(.22)+'/><rect x="16" y="61" width="46" height="20" rx="2" '+FO(.2)+'/><path d="M11 61H66M46 55V61"/>',
  bhakti:'<path d="M18 58Q50 86 82 58L90 53Q76 60 50 60Q32 60 18 58Z" '+FO(.3)+'/><path d="M50 14Q65 32 57 45Q50 52 43 45Q35 32 50 14Z" '+FO(.45)+'/>',
  sargam:'<path d="'+bars(16,6,0,[6,12,22,32,20,38,28,44,24,34,18,26,12,6],true)+'" '+SW(3.4)+'/>'
};
const TEX={
  Latest:'<path d="'+Array.from({length:12},(_,k)=>"M50 50L"+P(50,50,75,k*30-5)+"L"+P(50,50,75,k*30+5)+"Z").join("")+'" fill="#fff" fill-opacity=".05"/>',
  News:'<rect width="100" height="100" fill="url(#dkTN)"/>', Knowledge:'<rect width="100" height="100" fill="url(#dkTK)"/>',
  Sports:'<rect width="100" height="100" fill="url(#dkTS)"/>', Lifestyle:'<rect width="100" height="100" fill="url(#dkTL)"/>',
  Entertainment:'<rect width="100" height="100" fill="url(#dkTE)"/>',
  Music:'<g fill="none" stroke="#fff" stroke-opacity=".07">'+[14,22,30,38,46].map(r=>'<circle cx="50" cy="50" r="'+r+'"/>').join("")+'</g>'};
dial.insertAdjacentHTML("beforeend",'<svg class="dk-defs" aria-hidden="true" focusable="false"><defs>'
  +'<radialGradient id="dkBg" cx=".3" cy=".25" r=".95"><stop offset="0" stop-color="#7d7882"/><stop offset=".5" stop-color="#37333c"/><stop offset="1" stop-color="#111014"/></radialGradient>'
  +'<radialGradient id="dkSpot"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
  +'<radialGradient id="dkVig"><stop offset=".6" stop-opacity="0"/><stop offset="1" stop-opacity=".6"/></radialGradient>'
  +'<pattern id="dkTN" width="100" height="4" patternUnits="userSpaceOnUse"><rect width="100" height="1.3" fill="#fff" fill-opacity=".07"/></pattern>'
  +'<pattern id="dkTK" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width=".6"/></pattern>'
  +'<pattern id="dkTS" width="20" height="100" patternUnits="userSpaceOnUse"><rect width="10" height="100" fill="#fff" fill-opacity=".05"/></pattern>'
  +'<pattern id="dkTL" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1" fill="#fff" fill-opacity=".1"/></pattern>'
  +'<pattern id="dkTE" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.2" height="7" fill="#fff" fill-opacity=".06"/></pattern>'
  +'</defs></svg>');
function cover(i){const c=CHANNELS[i], m=MOTIF[c.key]||MOTIF.latest;
  return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><rect width="100" height="100" fill="url(#dkBg)"/>'+(TEX[c.group]||"")
    +'<circle cx="50" cy="50" r="40" fill="url(#dkSpot)"/><g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">'
    +'<g transform="translate(1.2 2)" color="#000" opacity=".45">'+m+'</g><g color="#efeae0">'+m+'</g></g><rect width="100" height="100" fill="url(#dkVig)"/></svg>'}
dial.insertAdjacentHTML("beforeend",`<div class="dial-load" aria-hidden="true"><span class="vinyl dial-spin"><i class="vinyl-grooves"></i><i class="vinyl-sweep"></i><i class="vinyl-label"></i><i class="dk-hole"></i></span><span>Tuning in</span></div>`);

const items=CHANNELS.map((c,i)=>{const b=document.createElement("button");
  b.type="button"; b.className="dk"+(c.name.length>13?" long":""); b.dataset.i=i; b.tabIndex=-1; b.setAttribute("aria-label",`Watch ${c.n} ${c.name}`); // long: its name needs room on a phone (css)
  b.innerHTML=`<span class="dk-disc"><i class="dk-art"></i><img alt="" decoding="async" draggable="false"><i class="dk-gloss"></i><i class="dk-hole"></i></span>`
    +`<span class="dk-n">${c.n}</span><span class="dk-name">${esc(c.name)}</span>`;
  b.style.visibility="hidden"; // hidden until placed (render): a disc first seen where it belongs, never moved into place
  const img=b.querySelector("img"); img.addEventListener("load",()=>{img.classList.add("in"); nearCheck()}); // the programme's picture over the channel's own cover
  img.addEventListener("error",()=>{img.classList.remove("in"); img.removeAttribute("src"); nearCheck()}); // won't load: the channel's cover stays
  ring.appendChild(b); return {b, img, art:b.querySelector(".dk-art"), id:"", vis:false}});

// Sizes: the discs' circle is wide enough that neighbours don't overlap; the record's rim is the panel's foot
function measure(){W=dial.clientWidth; H=dial.clientHeight; if(!W) return false;
  D=W<560?84:108; r=Math.max(W<560?520:720, W*.85);
  dial.style.setProperty("--d",D+"px"); drawRecord(r+D/2+LIFT-6, H-D/2-LIFT-r); return true}
// The bottom segment of the record: black vinyl, its grooves (only the rings that show), the smooth lead-in by the edge,
// the light lying on it either side of the centre, and the gold rim. At most 2 device pixels per pixel, to spare memory.
function drawRecord(R,cy){const dpr=Math.min(2,window.devicePixelRatio||1), g=cv.getContext("2d"), cx=W/2, TAU=Math.PI*2;
  cv.width=tc.width=Math.round(W*dpr); cv.height=tc.height=Math.round(H*dpr); geo={R,cy,dpr}; tintAt=null; if(!g) return;
  g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
  const ring=(rad,w,style)=>{g.lineWidth=w; g.strokeStyle=style; g.beginPath(); g.arc(cx,cy,rad,0,TAU); g.stroke()};
  g.save(); g.beginPath(); g.arc(cx,cy,R,0,TAU); g.clip();
  const base=g.createRadialGradient(cx,cy,0,cx,cy,R); base.addColorStop(0,"#17131c"); base.addColorStop(.62,"#17131c"); base.addColorStop(1,"#0b090e");
  g.fillStyle=base; g.fillRect(0,0,W,H);
  for(let rad=Math.max(1,Math.floor((-cy-4)/3)*3)+.5; rad<R-30; rad+=3) ring(rad,1,"rgba(255,255,255,.05)"); // grooves
  g.fillStyle="rgba(255,255,255,.06)"; g.beginPath(); g.arc(cx,cy,R-12,0,TAU); g.arc(cx,cy,R-29,0,TAU,true); g.fill(); // lead-in
  if(g.createConicGradient){const l=g.createConicGradient(-Math.PI/2,cx,cy), d=x=>x/360; // light that stays put as it turns
    [[0,"rgba(255,236,214,0)"],[d(146),"rgba(255,236,214,0)"],[d(158),"rgba(255,236,214,.09)"],[d(170),"rgba(255,236,214,0)"],
     [d(190),"rgba(255,236,214,0)"],[d(203),"rgba(255,236,214,.12)"],[d(216),"rgba(255,236,214,0)"],[1,"rgba(255,236,214,0)"]].forEach(([o,c])=>l.addColorStop(o,c));
    g.fillStyle=l; g.fillRect(0,0,W,H)}
  g.restore();
  ring(R+.5,1,"rgba(242,160,61,.55)"); ring(R+3.5,5,"#0c0a10"); ring(R+6.5,1,"rgba(242,160,61,.22)")} // the rim
// The segments' shades where the record now is: one sweep of colour round it (each channel its segment's colour, blending
// over a sliver where segments meet), strongest by the rim and fading towards the centre. Redrawn only when it turns.
function drawTint(){if(!geo||tintAt===pos) return; tintAt=pos;
  const g=tc.getContext("2d"); if(!g) return; const {R,cy,dpr}=geo, cx=W/2;
  g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H); if(!g.createConicGradient) return; // older browsers: plain black vinyl
  const half=.5/N, blend=.12/N, col=i=>TINT[CHANNELS[i].group]||TINT.Lifestyle, stops=[];
  for(let i=0;i<N;i++){const f=(pos-i)/N; for(const x of [f-half+blend,f+half-blend]) stops.push([((x%1)+1)%1,col(i)])} // 0 = bottom centre, going left
  stops.sort((a,b)=>a[0]-b[0]);
  const sweep=g.createConicGradient(Math.PI/2,cx,cy), edge=col(at(pos));
  sweep.addColorStop(0,`rgba(${edge},.2)`); stops.forEach(([f,c])=>sweep.addColorStop(f,`rgba(${c},.2)`)); sweep.addColorStop(1,`rgba(${edge},.2)`);
  g.save(); g.beginPath(); g.arc(cx,cy,R,0,Math.PI*2); g.clip(); g.fillStyle=sweep; g.fillRect(0,0,W,H);
  const fade=g.createRadialGradient(cx,cy,Math.max(0,-cy-10),cx,cy,R); fade.addColorStop(0,"rgba(0,0,0,.25)"); fade.addColorStop(1,"rgba(0,0,0,1)");
  g.globalCompositeOperation="destination-in"; g.fillStyle=fade; g.fillRect(0,0,W,H); g.restore()}
// The cover of what's on a channel now (the programme's YouTube picture), fetched once the disc first comes round
function art(i){if(!artOn) return; const s=onNow(i), it=items[i]; if(!s||s.pending) return; // pending: its videos are on their way (js/data.js)
  const id=s.menu?((latestItems()[0]||{}).id||""):s.v.id; if(!id||it.id===id) return; // Latest Mix: its list's first video
  it.id=id; it.img.setAttribute("fetchpriority",Math.abs(wrapD(i-pos))<=3?"high":"low"); it.img.src=`https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`}
// The order things come in on opening (by request, 29 Nov 2026): the TV's picture first; once it plays (dialGo, from js/app.js;
// or at once if YouTube can't be reached, or after 60 s at most) the covers in sight, nearest first; once those are in, the other channels' lists (far)
let artOn=false, farWait=true;
window.dialGo=()=>{if(artOn) return; artOn=true; setTimeout(farGo,10e3);
  if(!busy) items.map((it,i)=>i).filter(i=>items[i].vis).sort((a,b)=>Math.abs(wrapD(a-pos))-Math.abs(wrapD(b-pos))).forEach(art);
  nearCheck()};
setTimeout(()=>window.dialGo(),60e3);
function farGo(){if(!farWait) return; farWait=false; if(typeof OGTV_DATA!=="undefined"&&OGTV_DATA&&OGTV_DATA.far) OGTV_DATA.far()}
function nearCheck(){if(!farWait||!artOn) return; // every disc in sight has its programme and its picture is in (or has failed)
  for(let i=0;i<N;i++){const it=items[i]; if(!it.vis) continue; const s=onNow(i); if(!s||s.pending||it.id&&!it.img.complete) return}
  farGo()}
function render(){if(!W) return; // not measured yet (or out of sight): the observer places it all when it is laid out
  const cx=W/2, cy=H-D/2-LIFT-r, mid=at(pos);
  for(let i=0;i<N;i++){const it=items[i], d=wrapD(i-pos), a=d*STEP, ad=Math.abs(d), x=r*Math.sin(a);
    const vis=ad<5.5&&Math.abs(x)<W/2+D;
    if(vis!==it.vis){it.b.style.visibility=vis?"":"hidden"; it.vis=vis}
    if(!vis) continue;
    if(!it.art.firstChild) it.art.innerHTML=cover(i);
    if(!it.id) art(i);
    const s=Math.max(.5,1-.13*ad);
    it.b.style.transform=`translate3d(${(cx+x).toFixed(1)}px,${(cy+r*Math.cos(a)).toFixed(1)}px,0) scale(${s.toFixed(3)})`;
    it.b.style.opacity=ad<3.5?"":Math.max(0,(5.5-ad)/2).toFixed(2);
    it.b.style.zIndex=100-Math.round(ad*10);
    it.img.style.transform=it.art.style.transform=`rotate(${(-a*180/Math.PI).toFixed(1)}deg)`; // the cover turns with the record
    it.b.classList.toggle("near",ad<1.5); it.b.classList.toggle("mid",i===mid)}
  if(mid!==shown) showInfo(mid);
  drawTint(); nearCheck()}
// What's on the channel at the centre, as the full-screen strip shows it
const infoKey=i=>{const s=onNow(i); return i+"|"+(s?s.v.id+s.start:"")+"|"+(i===cur)+"|"+!!soFor(i)};
function showInfo(i){shown=i; info._k=infoKey(i); const c=CHANNELS[i], now=chNow(i), s=onNow(i); if(!s) return;
  const pct=s.live?100:s.pending||s.menu?0:Math.max(0,Math.min(100,Math.round((now-s.start)/(s.end-s.start)*100)));
  info.innerHTML=`<span class="di-k">${c.n} · ${esc(c.group||"")}${i===cur?(soOn()?" · <b>From the start</b>":" · <b>Watching</b>"):soFor(i)?" · From the start":""}</span>`
    +`<span class="di-name">${esc(c.name)}</span><span class="di-title">${s.live?LIVEDOT:""}${esc(onAir(s))}</span>`
    +`<span class="di-meta"><span>${s.live?"Live":s.menu?(LATEST?latestItems().length+" trending":""):s.pending?"":fmt(s.start)+" – "+fmt(s.end)}</span><i class="di-bar"><i style="width:${pct}%"></i></i>`
    +(i===cur?"":`<button class="dial-watch" type="button" data-i="${i}">Watch</button>`)+`</span>`}

// Turning: the record glides to its target channel, easing in the last stretch
function glide(){if(!raf) raf=requestAnimationFrame(step)}
function step(){raf=0; const diff=target-pos;
  if(still()||Math.abs(diff)<.003){pos=target; render(); return}
  pos+=diff*.16; render(); raf=requestAnimationFrame(step)}
function turnTo(t){target=t; glide()}
function poke(){clearTimeout(idle); idle=setTimeout(()=>{if(!drag&&at(target)!==cur) dialTo(cur)},IDLE)}
function watch(i){poke(); if(i!==cur) tune(i); else dialTo(cur)} // tune() turns the record (dialTo)
// The record turns to a channel the shortest way round (tune() calls this for every channel change); while the channel
// is still tuning in, the turn waits for a steady picture (dialBusy)
function turnToChannel(i){const base=Math.round(target); items.forEach((it,k)=>it.b.classList.toggle("cur",k===cur)); shown=-1; turnTo(base+wrapD(i-base))}
window.dialTo=i=>{if(busy){pending=i; return} turnToChannel(i)};
// While a channel or programme tunes in (the static's glitch: hidePanel in app.js), the discs and the words step away and
// a small record spins at the centre; nothing on the record changes as YouTube works through what will play, and the
// record itself stays as painted. Once the picture is steady (revealPanel) it all comes back as things now are,
// already turned to the channel.
window.dialBusy=on=>{if(on===busy) return; busy=on;
  if(on){dial.classList.add("loading"); return}
  items.forEach((it,i)=>{if(it.id) art(i)}); shown=-1;
  if(pending!==null){const i=pending, base=Math.round(target); pending=null; cancelAnimationFrame(raf); raf=0;
    items.forEach((it,k)=>it.b.classList.toggle("cur",k===cur)); pos=target=base+wrapD(i-base)} // no turn to watch: it was away
  render(); dial.classList.remove("loading"); warmThen()};

dial.addEventListener("pointerdown",e=>{if(e.button!==0||e.target.closest(".dial-watch")) return;
  cancelAnimationFrame(raf); raf=0; dragged=false;
  drag={x:e.clientX, y:e.clientY, p:pos, id:e.pointerId, on:false, pts:[[performance.now(),e.clientX]]}});
dial.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id) return; const dx=e.clientX-drag.x;
  if(!drag.on){if(Math.abs(dx)<6) return;
    if(Math.abs(e.clientY-drag.y)>Math.abs(dx)){drag=null; glide(); return} // a scroll down the page, not a turn
    drag.on=true; dial.setPointerCapture(e.pointerId); dial.classList.add("turning")}
  pos=drag.p-dx/(r*STEP); drag.pts.push([performance.now(),e.clientX]); if(drag.pts.length>6) drag.pts.shift(); render(); poke()});
function letGo(){if(!drag) return; const d=drag; drag=null; dial.classList.remove("turning");
  if(!d.on){glide(); return}
  dragged=true; setTimeout(()=>{dragged=false},0); // the click that ends a turn isn't a tap
  const [t0,x0]=d.pts[0], [t1,x1]=d.pts[d.pts.length-1], v=(x1-x0)/Math.max(16,t1-t0); // px per ms: a flick carries on
  turnTo(Math.round(pos-v*220/(r*STEP)))}
dial.addEventListener("pointerup",letGo); dial.addEventListener("pointercancel",letGo);
dial.addEventListener("click",e=>{if(dragged) return;
  const w=e.target.closest(".dial-watch"); if(w) return watch(+w.dataset.i);
  const b=e.target.closest(".dk"); if(b) watch(+b.dataset.i)});
dial.addEventListener("wheel",e=>{if(Math.abs(e.deltaX)<=Math.abs(e.deltaY)) return; // only sideways: the page still scrolls
  e.preventDefault(); cancelAnimationFrame(raf); raf=0; pos+=e.deltaX/(r*STEP); target=Math.round(pos); render(); poke();
  clearTimeout(wheelT); wheelT=setTimeout(glide,140)},{passive:false});
dial.addEventListener("keydown",e=>{ // with the record in focus, ← → turn it (the page's own ← → change channel outright)
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault(); e.stopPropagation(); poke(); turnTo(Math.round(target)+(e.key==="ArrowRight"?1:-1))}
  else if((e.key==="Enter"||e.key===" ")&&e.target===dial){e.preventDefault(); e.stopPropagation(); watch(at(target))}});

// Measured and painted when the page lays the record out (the observer's first call, right after layout and before the
// first paint), not while this script runs: reading its size here made the browser lay out the whole page early, and the
// observer then painted the record a second time at the same size. After that, only a real change of size repaints it.
// Placing the discs fills in what's on at the centre, which can change the record's height: then it is measured and
// placed again at once, still before that paint, so nothing on it ever moves once seen
items[cur].b.classList.add("cur");
new ResizeObserver(()=>{if(W&&dial.clientWidth===W&&dial.clientHeight===H) return;
  for(let k=0;k<3&&measure();k++){render(); if(dial.clientWidth===W&&dial.clientHeight===H) break}}).observe(dial);
// Real time, as the programme guide: the covers and the centre change the moment a programme ends on any channel (the
// soonest end of all, looked up again after each change; tick() calls this too, so a skipped programme doesn't linger),
// and the centre's progress bar moves every second. Nothing changes while a channel tunes in.
window.dialRefresh=()=>{if(busy) return; items.forEach((it,i)=>{if(it.id||CHANNELS[i].menu) art(i)}); const i=at(pos); if(!drag&&info._k!==infoKey(i)) showInfo(i)};
function nextChange(){clearTimeout(changeT); const now=tvNow(); let soon=now+60e3;
  for(const c of CHANNELS){const s=slotAt(c,now); if(s&&!s.live&&!s.pending&&!s.menu&&s.end>now&&s.end<soon) soon=s.end}
  changeT=setTimeout(()=>{dialRefresh(); warmThen()},soon-now+100)}
// Every channel's day is worked out a channel or two at a time while the page is idle (each takes a few milliseconds on
// a phone; all 44 at once held the page up for most of a second), then the covers come round and the next change is
// looked up: at start-up, as more channels' videos come in (js/data.js), after a tune-in and at each change
const whenIdle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:3000}):f=>setTimeout(()=>{const end=performance.now()+12; f({timeRemaining:()=>Math.max(0,end-performance.now())})},60);
let warming=false, again=false;
function warmThen(){if(warming){again=true; return} warming=true; again=false; let i=0; const now=tvNow();
  const step=dl=>{do slotAt(CHANNELS[i++],now); while(i<N&&dl.timeRemaining()>8);
    if(i<N) return whenIdle(step);
    warming=false; if(again) return warmThen();
    if(!busy){render(); dialRefresh()} nextChange()};
  whenIdle(step)}
warmThen();
addEventListener("ogtv-data",warmThen);
setInterval(()=>{if(busy||document.hidden) return; const i=at(pos), s=onNow(i), now=chNow(i), b=info.querySelector(".di-bar i");
  if(b&&s&&!s.live&&!s.pending&&!s.menu) b.style.width=Math.max(0,Math.min(100,(now-s.start)/(s.end-s.start)*100)).toFixed(1)+"%"},1000);
})();
