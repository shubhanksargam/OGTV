// The phone app's two sounds for the record of channels, made here so they can be remade:
//   android/app/src/main/res/raw/rec_tick.wav    a disc passing the centre as the record turns: a 15 ms soft click
//                                                (by request, 10 Dec 2026: "minimal sound effect to the rotating record")
//   android/app/src/main/res/raw/rec_select.ogg  a channel picked: the intro's chime in miniature over a short, deep
//                                                cinematic swell (by request: "more zimmer style", "it should emulate the
//                                                intro"): a low D braam (sub, growling saws, a filter that flares and
//                                                closes), the intro's own D major add9 opening out of it, its high glint
//                                                and its hall (identOut from js/app.js), about 1.5 s with the tail
// The tick is made here in Node; the select with the Web Audio of a headless Chrome (OfflineAudioContext), as
// scripts/render-tv-intro.mjs makes the intro's chime. The app plays them quietly (SoundPool, Phone.kt), on the media volume.
// Needs Chrome and ffmpeg. Usage: node scripts/render-app-sounds.mjs
import {spawn, spawnSync} from "node:child_process";
import {readFileSync, writeFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "android/app/src/main/res/raw");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- The tick ----------
const SR = 44100;
function wav(samples) {
  const n = samples.length, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}
let seed = 12345; const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const env = (t, attack, decay) => Math.min(1, t / attack) * Math.exp(-t / decay);
// A bright, very short click (a high sine and a breath of noise, gone in 15 ms), like a detent
const tick = Array.from({length: Math.round(SR * 0.015)}, (_, i) => {
  const t = i / SR;
  return 0.55 * env(t, 0.0004, 0.0025) * Math.sin(2 * Math.PI * 2600 * t) + 0.12 * env(t, 0.0002, 0.0012) * noise();
});
writeFileSync(join(OUT, "rec_tick.wav"), wav(tick));

// ---------- The select: the intro in miniature, over a braam ----------
const app = readFileSync(join(ROOT, "js/app.js"), "utf8").replace(/\r\n/g, "\n");
const fn = name => { const a = app.indexOf(`function ${name}(`); let d = 0, i = app.indexOf("{", a); for (; i < app.length; i++) { if (app[i] === "{") d++; else if (app[i] === "}" && --d === 0) break; } return app.slice(a, i + 1); };
const SELECT = `function select(ac,t){
  const {out,verb}=identOut(ac,0.5);
  // The braam: low D saws (D1, D2 either side, A2, D3) through a soft clip for the brass's growl, a low-pass that flares open
  // and closes, and a sub under it all; struck at once and gone in about a second
  const pre=ac.createGain(); pre.gain.value=0.32;
  const shaper=ac.createWaveShaper(), curve=new Float32Array(1024); for(let i=0;i<1024;i++){const x=i/511.5-1; curve[i]=Math.tanh(2.4*x)} shaper.curve=curve;
  const blp=ac.createBiquadFilter(); blp.type="lowpass"; blp.Q.value=1.4;
  blp.frequency.setValueAtTime(90,t); blp.frequency.exponentialRampToValueAtTime(1100,t+0.08); blp.frequency.exponentialRampToValueAtTime(170,t+1.25);
  const bg=ac.createGain(); bg.gain.value=0.0001; bg.gain.setValueAtTime(0.0001,t); bg.gain.exponentialRampToValueAtTime(0.55,t+0.025); bg.gain.setTargetAtTime(0.0001,t+0.22,0.33);
  pre.connect(shaper); shaper.connect(blp); blp.connect(bg); bg.connect(out); bg.connect(verb);
  [[36.71,0],[73.42,-9],[73.42,9],[110,-6],[146.83,6]].forEach(([f,c])=>{const o=ac.createOscillator(); o.type="sawtooth"; o.frequency.value=f; o.detune.value=c; o.connect(pre); o.start(t); o.stop(t+1.7)});
  const sub=ac.createOscillator(), sg=ac.createGain(); sub.frequency.value=36.71; sg.gain.value=0.0001; sg.gain.setValueAtTime(0.0001,t);
  sg.gain.exponentialRampToValueAtTime(0.5,t+0.02); sg.gain.exponentialRampToValueAtTime(0.0001,t+1.05); sub.connect(sg); sg.connect(out); sub.start(t); sub.stop(t+1.2);
  // The intro's bloom, quicker: its D major add9 (D3 F#3 A3 E4 A4, each two detuned saws) opening out of the low end
  const lp=ac.createBiquadFilter(), pad=ac.createGain(); lp.type="lowpass"; lp.Q.value=0.8;
  lp.frequency.setValueAtTime(260,t); lp.frequency.exponentialRampToValueAtTime(2800,t+0.42); lp.frequency.exponentialRampToValueAtTime(800,t+1.5);
  pad.gain.value=0.0001; pad.gain.setValueAtTime(0.0001,t+0.03); pad.gain.exponentialRampToValueAtTime(0.11,t+0.28); pad.gain.setTargetAtTime(0.0001,t+0.65,0.3);
  lp.connect(pad); pad.connect(out); pad.connect(verb);
  [146.83,185,220,329.63,440].forEach(f=>[-7,7].forEach(c=>{const o=ac.createOscillator(); o.type="sawtooth"; o.frequency.value=f; o.detune.value=c; o.connect(lp); o.start(t); o.stop(t+1.8)}));
  // Its glint, D6, as the chord opens
  const o=ac.createOscillator(), g=ac.createGain(), at=t+0.12; o.frequency.value=1174.66; g.gain.value=0.0001; g.gain.setValueAtTime(0.0001,at);
  g.gain.exponentialRampToValueAtTime(0.035,at+0.14); g.gain.exponentialRampToValueAtTime(0.0001,at+1.05); o.connect(g); g.connect(out); g.connect(verb); o.start(t); o.stop(t+1.4);
}`;

const dbg = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "ogtv-sounds-" + dbg)}`, "--no-first-run", "about:blank"], {stdio: "ignore"});
let targets; for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (targets.find(t => t.type === "page")) break; } catch {} await sleep(250); }
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); const p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); } };
const send = (m, p = {}) => new Promise((ok, no) => { const i = ++id; pending.set(i, {ok, no}); ws.send(JSON.stringify({id: i, method: m, params: p})); });
const r = await send("Runtime.evaluate", {awaitPromise: true, returnByValue: true, expression: `(async()=>{${fn("identOut")} ${SELECT}
  const sr=48000, off=new OfflineAudioContext(2,Math.round(sr*1.9),sr); select(off,0.01); const b=await off.startRendering();
  const n=b.length, l=b.getChannelData(0), r=b.getChannelData(1), out=new Int16Array(n*2);
  for(let i=0;i<n;i++){out[i*2]=Math.max(-1,Math.min(1,l[i]))*32767; out[i*2+1]=Math.max(-1,Math.min(1,r[i]))*32767}
  let s=""; const u=new Uint8Array(out.buffer); for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s)})()`});
if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
ws.close(); chrome.kill();
const pcm = join(tmpdir(), "ogtv-select.raw"); writeFileSync(pcm, Buffer.from(r.result.value, "base64"));
// A short fade at the very end, so the hall's tail never stops on a click
const ff = spawnSync(FFMPEG, ["-v", "error", "-y", "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", pcm, "-af", "afade=t=out:st=1.65:d=0.25", "-c:a", "libvorbis", "-q:a", "6", join(OUT, "rec_select.ogg")], {stdio: "inherit"});
if (ff.status) throw new Error("ffmpeg failed");
rmSync(join(OUT, "rec_select.wav"), {force: true}); // the first, plain tock (one name per sound: res/raw takes no two of the same)
console.log(`wrote rec_tick.wav (${tick.length} samples) and rec_select.ogg (1.9 s)`);
process.exit(0);
