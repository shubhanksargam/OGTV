// The app's no-connection screen (android/.../OfflineView.kt) shows OGTV's own retro TV with static in its tube and OGTV's ident
// faint in the static (by request, 12 Dec 2026: "the correct logo of ogtv in the glitch screen ... and ogtv retro tv in the screen
// too"). Both are made here from the website itself, its markup, styles and fonts, so they are the site's and can be made again:
//   android/app/src/main/res/drawable-nodpi/offline_set.webp    the retro set (walnut cabinet, tube, brass panel with OGTV's
//                                                               badge, its readout saying NO SIGNAL, the three knobs; the keys
//                                                               left out), its tube black, on a see-through ground with its shadow
//   android/app/src/main/res/drawable-nodpi/offline_ident.png   OGTV's ident as the static shows it (index.html #ogmark and the
//                                                               logo's GTV in Unbounded), charcoal, its dot red
// The app draws the static itself, inside the tube: where the tube lies in the set's picture is printed at the end, for the
// TUBE constants in OfflineView.kt. Needs Chrome. Usage: node scripts/render-offline-art.mjs
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {readFileSync, writeFileSync, mkdirSync, existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, extname} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "android/app/src/main/res/drawable-nodpi");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

// The site, served as it is
const types = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"};
const server = createServer((req, res) => {
  let path = decodeURIComponent(req.url.split("?")[0]); if (path.endsWith("/")) path += "index.html";
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {"content-type": types[extname(file)] || "application/octet-stream"}); res.end(readFileSync(file));
}).listen(0);
const port = server.address().port;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const dbg = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "ogtv-offline-" + dbg)}`,
  "--hide-scrollbars", "--no-first-run", "about:blank"], {stdio: "ignore"});
let targets; for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
const send = (m, p = {}) => new Promise((ok, no) => { const i = ++id; pending.set(i, {ok, no}); ws.send(JSON.stringify({id: i, method: m, params: p})); });
ws.onmessage = e => { const m = JSON.parse(e.data); const p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); } };
const evaluate = async expression => { const r = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const capture = async (clip, format) => Buffer.from((await send("Page.captureScreenshot", {format, ...(format === "webp" ? {quality: 92} : {}), clip: {...clip, scale: 1}})).data, "base64"); // inside the window: beyond it, Chrome dropped the 2x and the see-through ground

// The website in a computer's window, at 2x: its retro set as a visitor sees it in the page
await send("Emulation.setDeviceMetricsOverride", {width: 1100, height: 760, deviceScaleFactor: 2, mobile: false});
await send("Emulation.setDefaultBackgroundColorOverride", {color: {r: 0, g: 0, b: 0, a: 0}});
await send("Page.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {source: `try{localStorage.setItem("ogtv-terms",JSON.stringify({v:"1.0",at:new Date().toISOString()}))}catch(e){}`});
await send("Page.navigate", {url: `http://127.0.0.1:${port}/`});
await sleep(6000);
await evaluate("document.fonts.ready.then(()=>true)");
// The set alone: no intro over it, nothing in its tube, its keys away; the room see-through, so only the set and its shadow show
await evaluate(`(()=>{const s=document.getElementById("start"); if(s) s.remove(); document.querySelectorAll(".terms-veil").forEach(v=>v.remove());
  const r=document.getElementById("room"); if(r.classList.contains("pseudo-fs")){r.classList.remove("pseudo-fs"); onFullscreenChange()} if(!retro) setRetro(true);
  const st=document.createElement("style"); st.textContent="html,body,.room,.wrap,.main,.tv,#main-tv,.set-face{background:transparent!important}"
    +"#screen{background:#000!important}#screen>*{visibility:hidden!important}.set-panel .keys{visibility:hidden!important}"
    +"header.top,#maximize{visibility:hidden!important}.set,.set *{transition:none!important;animation:none!important}"; // #maximize: the line under the TV
  document.head.append(st);
  document.getElementById("vfdN").textContent="--"; const n=document.getElementById("vfdName"); n.textContent="NO SIGNAL"; n.parentElement.classList.remove("scroll"); n.style.removeProperty("--dist");
  scrollTo(0,0); return true})()`);
await sleep(600);
const geo = await evaluate(`(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(), set=q("#set"), scr=q("#screen"), name=document.getElementById("vfdName");
  return {set:{x:set.left,y:set.top,w:set.width,h:set.height}, scr:{x:scr.left,y:scr.top,w:scr.width,h:scr.height},
    vfdFits:name.scrollWidth<=name.parentElement.clientWidth+1, radius:getComputedStyle(document.getElementById("screen")).borderRadius}})()`);
if (!geo.vfdFits) console.warn("warning: NO SIGNAL doesn't fit the readout; it is cut in the picture");
// Room round the set for its legs and its shadow (0 34px 60px -28px: it falls mostly below)
const pad = {l: 20, t: 8, r: 20, b: 72};
const clip = {x: geo.set.x - pad.l, y: geo.set.y - pad.t, width: geo.set.w + pad.l + pad.r, height: geo.set.h + pad.t + pad.b};
mkdirSync(OUT, {recursive: true});
const setPic = await capture(clip, "webp");
writeFileSync(join(OUT, "offline_set.webp"), setPic);

// The ident: the static's own (charcoal, its dot red), large
await evaluate(`(()=>{const d=document.createElement("div"); d.id="identArt"; d.style.cssText="position:fixed;left:0;top:0;padding:0;margin:0;font-size:220px;line-height:1;z-index:2147483647;background:transparent";
  d.innerHTML='<span class="logo" style="color:#3b3942"><svg class="logo-mark" viewBox="0 0 150 120" style="color:#3b3942" aria-hidden="true"><use href="#ogmark"></use></svg><span class="logo-word" style="color:#3b3942">GTV</span></span>';
  document.body.append(d); const st=document.createElement("style"); st.textContent="body>*:not(#identArt){display:none!important}"; document.head.append(st); return true})()`); // the ident alone
await sleep(300);
const ir = await evaluate(`(()=>{const r=document.querySelector("#identArt .logo").getBoundingClientRect(); return {x:Math.floor(r.left),y:Math.floor(r.top),w:Math.ceil(r.width)+2,h:Math.ceil(r.height)+2}})()`);
writeFileSync(join(OUT, "offline_ident.png"), await capture({x: ir.x, y: ir.y, width: ir.w, height: ir.h}, "png"));
ws.close(); chrome.kill(); server.close();

const f = v => v.toFixed(4) + "f";
console.log(`offline_set.webp: ${clip.width * 2}x${clip.height * 2}, ${Math.round(setPic.length / 1024)} KB; offline_ident.png: ${ir.w * 2}x${ir.h * 2}`);
console.log(`the tube in the set's picture (OfflineView.kt TUBE): left ${f((geo.scr.x - clip.x) / clip.width)}, top ${f((geo.scr.y - clip.y) / clip.height)}, right ${f((geo.scr.x + geo.scr.w - clip.x) / clip.width)}, bottom ${f((geo.scr.y + geo.scr.h - clip.y) / clip.height)}; its corners: ${geo.radius}`);
