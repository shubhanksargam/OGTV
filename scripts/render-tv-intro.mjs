// Renders the TV app's intro clip and chime from the website's own intro (index.html markup, css/styles.css, the
// chime code in js/app.js), so the Android TV app can play them natively: smooth at 60 fps whatever the page is doing.
//   android/app/src/main/res/raw/ogtv_intro.mp4   OGTV forms out of blur and colour fringes, holds formed (a 20 s still:
//                                                  the app jumps on from it as soon as the channel's picture is up), then
//                                                  the play mark appears in the O and the press flash and pulse play
//                                                  (1920x1080, 60 fps, no audio). The app pauses nothing and draws
//                                                  nothing over it, so it is smooth however busy the page loading keeps
//                                                  the processor, and the play mark shows once.
//   android/app/src/main/res/drawable-nodpi/ogtv_intro_end.jpg
//                                                  the clip's last frame, taken from the clip itself so it matches: the
//                                                  app shows it as the clip ends and it grows and dissolves into the
//                                                  channel (one full-screen layer over the video, easy for a TV).
//   android/app/src/main/res/raw/ogtv_chime.ogg   the intro chime, played by the app as its iris opens
// IntroView jumps from the still to STILL_TO_MS once the channel's picture is up; keep its constants (and the logo's place)
// in step with what is printed at the end.
// Needs Chrome and ffmpeg. Usage: node scripts/render-tv-intro.mjs
import {createServer} from "node:http";
import {spawn, spawnSync} from "node:child_process";
import {readFileSync, writeFileSync, mkdirSync, rmSync, existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, extname} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "android/app/src/main/res/raw");
const FPS = 60;
const T_ASK = 2360;          // OGTV has formed (the V's animation ends): the play mark starts to appear (class .ask)
const T_GO = T_ASK + 1000;   // the play mark has settled: the press (class .go), where the app holds until the picture is up
const T_IRIS = T_GO + 350;   // the website opens its iris 350 ms after the press
const T_END = T_GO + 900;    // the press's flash and pulse are over: the app hands over to the channel from here
const T_STILL = 20000;       // the hold: OGTV formed, still, at most this long (the app jumps on as soon as the picture is up)
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FFMPEG = process.env.FFMPEG || "ffmpeg";

// The intro alone: its SVG defs and markup from index.html, the site's stylesheet and fonts. No line of direction
// ("Press play to tune in"): the TV app needs no press.
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const defs = html.match(/<svg width="0" height="0"[\s\S]*?<\/svg>/)[0];
const start = html.split("\n").find(l => l.startsWith('<div class="start" id="start">'));
const fonts = (html.match(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/) || [""])[0]; // the site's fonts are its own now, in css/styles.css
const page = `<!doctype html><html><head><meta charset="utf-8">${fonts}<link rel="stylesheet" href="/css/styles.css">
<style>html,body{margin:0;background:#000;overflow:hidden}.ask-line{display:none!important}</style></head><body>${defs}${start}</body></html>`;

const types = {".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2"};
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/") { res.writeHead(200, {"content-type": "text/html"}); return res.end(page); }
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {"content-type": types[extname(file)] || "application/octet-stream"}); res.end(readFileSync(file));
}).listen(0);
const port = server.address().port;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const dbg = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "ogtv-intro-" + dbg)}`,
  "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars", "--no-first-run", "about:blank"], {stdio: "ignore"});
let targets; for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
const send = (m, p = {}) => new Promise((ok, no) => { const i = ++id; pending.set(i, {ok, no}); ws.send(JSON.stringify({id: i, method: m, params: p})); });
ws.onmessage = e => { const m = JSON.parse(e.data); const p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); } };
const evaluate = async expression => { const r = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };

// The TV page's layout: 960x540 CSS pixels at 2x, so OGTV has the size it has on the TV
await send("Emulation.setDeviceMetricsOverride", {width: 960, height: 540, deviceScaleFactor: 2, mobile: false});
await send("Page.enable");
await send("Page.navigate", {url: `http://127.0.0.1:${port}/`});
await sleep(1500);
await evaluate("document.fonts.ready.then(()=>true)");

// Every animation is paused and set to the exact time of each frame. Animations started by a class (.ask, .go, .open)
// count from the moment that class goes on, as they do on the website.
await evaluate(`window.__seek=t=>{const s=document.getElementById("start");
  if(t>=${T_ASK}) s.classList.add("ask"); if(t>=${T_GO}) s.classList.add("go"); // no .open: the app hands over to the channel itself (its iris was the website's, onto black)
  const go=new Set(["pb-pulse","pb-flash","pb-out"]), ask=new Set(["pb-tri","pb-screen","standby","ask-text"]), open=new Set(["iris-open","iris-edge","hud-out"]);
  for(const a of document.getAnimations()){const n=a.animationName||""; const t0=open.has(n)?${T_IRIS}:go.has(n)?${T_GO}:ask.has(n)?${T_ASK}:0;
    a.pause(); a.currentTime=Math.max(0,t-t0)}
  return document.getAnimations().length}`);

const frames = join(tmpdir(), "ogtv-intro-frames"); rmSync(frames, {recursive: true, force: true}); mkdirSync(frames);
const total = Math.round(T_END / 1000 * FPS);
for (let f = 0; f <= total; f++) {
  await evaluate(`__seek(${(f * 1000 / FPS).toFixed(3)})`);
  await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))");
  const {data} = await send("Page.captureScreenshot", {format: "png"});
  writeFileSync(join(frames, `f${String(f).padStart(4, "0")}.png`), Buffer.from(data, "base64"));
  if (f % 60 === 0) process.stdout.write(`frame ${f}/${total}\r`);
}

// The chime: the website's own bloom (identOut and bloomNotes from js/app.js) at the TV app's level, rendered offline
const app = readFileSync(join(ROOT, "js/app.js"), "utf8");
const fn = name => { const a = app.indexOf(`function ${name}(`); let d = 0, i = app.indexOf("{", a); for (; i < app.length; i++) { if (app[i] === "{") d++; else if (app[i] === "}" && --d === 0) break; } return app.slice(a, i + 1); };
const wav = await evaluate(`(async()=>{const TV_APP=true; ${fn("identOut")} ${fn("bloomNotes")}
  const sr=48000, off=new OfflineAudioContext(2,Math.round(sr*3.4),sr); bloomNotes(off,0.02); const b=await off.startRendering();
  const n=b.length, l=b.getChannelData(0), r=b.getChannelData(1), out=new Int16Array(n*2);
  for(let i=0;i<n;i++){out[i*2]=Math.max(-1,Math.min(1,l[i]))*32767; out[i*2+1]=Math.max(-1,Math.min(1,r[i]))*32767}
  let s=""; const u=new Uint8Array(out.buffer); for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s)})()`);
const pcm = join(tmpdir(), "ogtv-chime.raw"); writeFileSync(pcm, Buffer.from(wav, "base64"));
ws.close(); chrome.kill(); server.close();

mkdirSync(OUT, {recursive: true});
const ff = args => { const r = spawnSync(FFMPEG, ["-v", "error", "-y", ...args], {stdio: "inherit"}); if (r.status) throw new Error("ffmpeg failed"); };
// The clip: the frames up to OGTV formed, that frame held T_STILL, then the rest (a key frame where the rest begins, so
// the app's jump lands on it exactly, even on old TVs that can only seek to key frames)
const kAsk = Math.round(T_ASK * FPS / 1000), dt = 1 / FPS, list = [];
for (let k = 0; k <= total; k++) list.push(`file '${join(frames, `f${String(k).padStart(4, "0")}.png`).replace(/\\/g, "/")}'`, `duration ${k === kAsk ? T_STILL / 1000 + dt : dt}`);
list.push(list[list.length - 2]); // the concat reader needs the last file named again
const listFile = join(tmpdir(), "ogtv-intro-list.txt"); writeFileSync(listFile, list.join("\n") + "\n");
const stillFrom = Math.round(kAsk * 1000 / FPS), stillTo = Math.round((kAsk + 1) * 1000 / FPS + T_STILL), clipEnd = Math.round(total * 1000 / FPS + T_STILL);
ff(["-f", "concat", "-safe", "0", "-i", listFile, "-vf", `fps=${FPS},format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "16",
  "-profile:v", "high", "-level", "4.2", "-force_key_frames", String(stillTo / 1000), "-movflags", "+faststart", join(OUT, "ogtv_intro.mp4")]);
// The hand-over picture: the clip's last frame, from the clip
const DRAW = join(ROOT, "android/app/src/main/res/drawable-nodpi"); mkdirSync(DRAW, {recursive: true});
for (const old of ["ogtv_intro_bg.jpg", "ogtv_intro_logo.png"]) rmSync(join(DRAW, old), {force: true});
ff(["-sseof", "-0.05", "-i", join(OUT, "ogtv_intro.mp4"), "-frames:v", "1", "-q:v", "2", join(DRAW, "ogtv_intro_end.jpg")]);

console.log(`\nwrote ogtv_intro.mp4 (${(clipEnd / 1000).toFixed(2)} s with its still), ogtv_chime.ogg and ogtv_intro_end.jpg`);
console.log(`IntroView: STILL_FROM_MS = ${stillFrom}, STILL_TO_MS = ${stillTo}; the clip ends at ${clipEnd} ms`);
process.exit(0);
