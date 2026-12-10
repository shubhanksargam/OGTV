// The phone app's sound for the record of channels, made here so it can be remade:
//   android/app/src/main/res/raw/rec_tick.wav    a disc passing the centre as the record turns: a 15 ms soft click
//                                                (by request, 10 Dec 2026: "minimal sound effect to the rotating record")
// A second sound, rec_select.ogg (a disc or video picked: the intro's chime in miniature over a low braam, rendered here
// in a headless Chrome), was taken out by request on 11 Dec 2026; git history has its maker.
// The app plays the tick quietly (SoundPool, Phone.kt), on the media volume. Usage: node scripts/render-app-sounds.mjs
import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "android/app/src/main/res/raw");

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

console.log(`wrote rec_tick.wav (${tick.length} samples)`);
