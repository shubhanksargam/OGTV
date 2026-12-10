// Renders the TV app's intro clip and chime from the website's own intro (index.html markup, css/styles.css, the
// chime code in js/app.js), so the Android TV app can play them natively: smooth at 60 fps whatever the page is doing.
//   android/app/src/main/res/raw/ogtv_intro.mp4   OGTV forms out of blur and colour fringes, holds formed (a 20 s still:
//                                                  the app jumps on from it as soon as the page has loaded), then the play
//                                                  mark appears in the O, the press flashes and pulses, and the website's
//                                                  iris opens onto the static: the TV's own static (its snow, the Steady
//                                                  filter's scanlines and dark edges, the OGTV mark), made from the page's
//                                                  markup, styles and snow code, so the app can hand over to the page's
//                                                  live static without a seam and the channel comes up out of it
//                                                  (by request, 29 Nov 2026). 1920x1080, 60 fps, no audio.
//   android/app/src/main/res/raw/ogtv_chime.ogg   the intro chime, played by the app as its iris opens
// IntroView jumps from the still to STILL_TO_MS once the page has loaded and tells the page at IRIS_MS; keep its constants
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
const T_GO = T_ASK + 1000;   // the play mark has settled: the press (class .go)
const T_IRIS = T_GO + 350;   // the website opens its iris 350 ms after the press (class .open)
// The phone app's upright cut (node scripts/render-tv-intro.mjs portrait, app 2.0): the same opening at a phone's shape,
// 900x2000, ending as the iris starts (IntroView opens the iris itself, onto the console), with its last frame as a picture
// (drawable-nodpi/ogtv_intro_portrait_end.jpg) for that iris; the chime is the TV clip's
const PORTRAIT = process.argv.includes("portrait");
const T_END = PORTRAIT ? T_IRIS : T_IRIS + 1750; // the iris (0.1 s late, 1.5 s long) is open and the static has filled the screen a moment
const T_STILL = 20000;       // the hold: OGTV formed, still, at most this long (the app jumps on as soon as the page has loaded)
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FFMPEG = process.env.FFMPEG || "ffmpeg";

const app = readFileSync(join(ROOT, "js/app.js"), "utf8").replace(/\r\n/g, "\n");
const fn = name => { const a = app.indexOf(`function ${name}(`); let d = 0, i = app.indexOf("{", a); for (; i < app.length; i++) { if (app[i] === "{") d++; else if (app[i] === "}" && --d === 0) break; } return app.slice(a, i + 1); };

// The intro alone, over the TV's static as the page shows it in full screen (the TV app's normal look): their SVG defs
// and markup from index.html, the site's stylesheet and fonts. No line of direction ("Press play to tune in"): the TV
// app needs no press. The intro stays the website's (its iris), so only the static's screen is marked as the TV's.
const html = readFileSync(join(ROOT, "index.html"), "utf8").replace(/\r\n/g, "\n");
const defs = html.match(/<svg width="0" height="0"[\s\S]*?<\/svg>/)[0];
const line = start => { const l = html.split("\n").find(l => l.trim().startsWith(start)); if (!l) throw new Error("index.html: " + start); return l.trim(); };
const start = line('<div class="start" id="start">');
const vhs = line('<div class="vhs"'), stat = line('<div class="static" id="static"').replace(" hidden>", ">");
const fonts = (html.match(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/) || [""])[0]; // the site's fonts are its own now, in css/styles.css
const page = `<!doctype html><html><head><meta charset="utf-8">${fonts}<link rel="stylesheet" href="/css/styles.css">
<style>html,body{margin:0;background:#000;overflow:hidden}.ask-line{display:none!important}</style></head><body>${defs}
<div class="tv-app"><div class="screen pseudo-fs glitch-fx">${vhs}${stat}</div></div>${start}</body></html>`;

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

// The TV page's layout: 960x540 CSS pixels at 2x, so OGTV and the static have the size they have on the TV (upright: a
// phone's, 450x1000, the website's own intro as a phone shows it)
await send("Emulation.setDeviceMetricsOverride", PORTRAIT ? {width: 450, height: 1000, deviceScaleFactor: 2, mobile: true}
  : {width: 960, height: 540, deviceScaleFactor: 2, mobile: false});
await send("Page.enable");
await send("Page.navigate", {url: `http://127.0.0.1:${port}/`});
await sleep(1500);
await evaluate("document.fonts.ready.then(()=>true)");
// The static's snow, made by the page's own code (noiseFrame, nzBuild): eight frames shown in turn
await evaluate(`(()=>{const noise=document.getElementById("noise"), nctx=noise.getContext("2d"), nimg={width:noise.width,height:noise.height};
  let noiseSeed=0x9e3779b9, nzBuilt=false; ${fn("noiseFrame")} ${fn("nzBuild")} nzBuild(); return document.querySelectorAll(".nz canvas").length})()`);

// Every animation is paused and set to the exact time of each frame. Animations started by a class (.ask, .go, .open)
// count from the moment that class goes on, as they do on the website; the snow's run from the start.
await evaluate(`window.__seek=t=>{const s=document.getElementById("start");
  if(t>=${T_ASK}) s.classList.add("ask"); if(t>=${T_GO}) s.classList.add("go"); if(t>=${T_IRIS}) s.classList.add("open");
  const go=new Set(["pb-pulse","pb-flash","pb-out"]), ask=new Set(["pb-tri","pb-screen","standby","ask-text"]), open=new Set(["iris-open","iris-edge","hud-out"]);
  for(const a of document.getAnimations()){const n=a.animationName||""; const t0=open.has(n)?${T_IRIS}:go.has(n)?${T_GO}:ask.has(n)?${T_ASK}:0;
    a.pause(); a.currentTime=n==="nz"?Math.floor(t/20)*20+10:Math.max(0,t-t0)} // the snow at the middle of one of its 20 ms frames (at a frame's very edge none showed)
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
const wav = PORTRAIT ? "" : await evaluate(`(async()=>{const TV_APP=true; ${fn("identOut")} ${fn("bloomNotes")}
  const sr=48000, off=new OfflineAudioContext(2,Math.round(sr*3.4),sr); bloomNotes(off,0.02); const b=await off.startRendering();
  const n=b.length, l=b.getChannelData(0), r=b.getChannelData(1), out=new Int16Array(n*2);
  for(let i=0;i<n;i++){out[i*2]=Math.max(-1,Math.min(1,l[i]))*32767; out[i*2+1]=Math.max(-1,Math.min(1,r[i]))*32767}
  let s=""; const u=new Uint8Array(out.buffer); for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s)})()`);
const pcm = join(tmpdir(), "ogtv-chime.raw"); writeFileSync(pcm, Buffer.from(wav, "base64"));
ws.close(); chrome.kill(); server.close();

mkdirSync(OUT, {recursive: true});
const ff = args => { const r = spawnSync(FFMPEG, ["-v", "error", "-y", ...args], {stdio: "inherit"}); if (r.status) throw new Error("ffmpeg failed"); };
// The clip: the frames up to OGTV formed, that frame held T_STILL, then the rest (a key frame where the rest begins, so
// the app's jump lands on it exactly, even on old TVs that can only seek to key frames). The snow is noise, which no
// encoder can shrink much: from the iris on, the frames are kept at a lower quality (it is a moving blur of grey dots
// either way), so the clip stays small and within what a TV's decoder takes easily.
const kAsk = Math.round(T_ASK * FPS / 1000), kIris = Math.round(T_IRIS * FPS / 1000), dt = 1 / FPS, list = [];
for (let k = 0; k <= total; k++) list.push(`file '${join(frames, `f${String(k).padStart(4, "0")}.png`).replace(/\\/g, "/")}'`, `duration ${k === kAsk ? T_STILL / 1000 + dt : dt}`);
list.push(list[list.length - 2]); // the concat reader needs the last file named again
const listFile = join(tmpdir(), "ogtv-intro-list.txt"); writeFileSync(listFile, list.join("\n") + "\n");
const at = k => Math.round(k * 1000 / FPS + (k > kAsk ? T_STILL : 0)); // a frame's time in the clip
const stillFrom = at(kAsk), stillTo = at(kAsk + 1), irisAt = at(kIris), clipEnd = at(total);
const outFrame = Math.round(irisAt * FPS / 1000); // the iris's first frame, counted in the clip's own frames
if (PORTRAIT) { // no snow in it, and its last frame for the app's own iris
  ff(["-f", "concat", "-safe", "0", "-i", listFile, "-vf", `fps=${FPS},format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "16",
    "-profile:v", "high", "-level", "4.2", "-force_key_frames", String(stillTo / 1000), "-movflags", "+faststart", join(OUT, "ogtv_intro_portrait.mp4")]);
  const nodpi = join(ROOT, "android/app/src/main/res/drawable-nodpi"); mkdirSync(nodpi, {recursive: true});
  ff(["-i", join(frames, `f${String(total).padStart(4, "0")}.png`), "-q:v", "3", join(nodpi, "ogtv_intro_portrait_end.jpg")]);
  console.log(`\nwrote ogtv_intro_portrait.mp4 (${(clipEnd / 1000).toFixed(2)} s with its still) and drawable-nodpi/ogtv_intro_portrait_end.jpg`);
  console.log(`IntroView: STILL_FROM_MS = ${stillFrom}, STILL_TO_MS = ${stillTo}, IRIS_MS = ${irisAt} (the TV clip's must match)`);
  process.exit(0);
}
ff(["-f", "concat", "-safe", "0", "-i", listFile, "-vf", `fps=${FPS},format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "16",
  "-x264-params", `zones=${outFrame},${Math.round(clipEnd * FPS / 1000) + 5},crf=${process.env.SNOW_CRF || 30}`,
  "-profile:v", "high", "-level", "4.2", "-force_key_frames", String(stillTo / 1000), "-movflags", "+faststart", join(OUT, "ogtv_intro.mp4")]);
ff(["-f", "s16le", "-ar", "48000", "-ac", "2", "-i", pcm, "-c:a", "libvorbis", "-q:a", "6", join(OUT, "ogtv_chime.ogg")]);
// The old hand-over picture (the clip now ends on the static, which the page takes over)
rmSync(join(ROOT, "android/app/src/main/res/drawable-nodpi/ogtv_intro_end.jpg"), {force: true});

console.log(`\nwrote ogtv_intro.mp4 (${(clipEnd / 1000).toFixed(2)} s with its still) and ogtv_chime.ogg`);
console.log(`IntroView: STILL_FROM_MS = ${stillFrom}, STILL_TO_MS = ${stillTo}, IRIS_MS = ${irisAt}; the clip ends at ${clipEnd} ms`);
process.exit(0);
