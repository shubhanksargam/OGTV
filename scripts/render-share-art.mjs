// The pictures other sites show for OGTV, drawn from the site's own logo (index.html #ogmark), fonts and channel count, so
// they can be made again whenever the count changes (13 Dec 2026: the sharing picture still said 40 channels when there were 47):
//   img/og.png     1200x630, what a shared link shows (og:image). The channel count is also written inside the file, where
//                  scripts/check.mjs reads it to warn when the picture is out of date
//   favicon.ico    16, 32 and 48 px, from img/favicon.svg: browsers are given the SVG; other tools ask for /favicon.ico
//   img/share/<channel>.png   1200x630, each channel's own (14 Dec 2026): its logo, name and a line, OGTV's logo under them. All of
//                  it in the middle 630, as ChatGPT shows a page's picture cropped to a square
//   img/logos/<channel>.svg, .png   each channel's logo alone, square (the page, the record's discs, the page's data)
// Needs Chrome. Usage: node scripts/render-share-art.mjs [channels: the channels' only | site: og.png and the icon only], then raise
// the ?v= of what changed in scripts/build-pages.mjs (og.png, ART_V) and run that
import {spawn} from "node:child_process";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {crc32} from "node:zlib";
import {fileURLToPath} from "node:url";
import {LOGOS, logoSvg} from "./channel-logos.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const {CHANNELS, chSlug} = new Function(readFileSync(join(ROOT, "js/channels.js"), "utf8") + ";return {CHANNELS, chSlug}")(), count = CHANNELS.length, only = process.argv[2];
const defs = readFileSync(join(ROOT, "index.html"), "utf8").match(/<svg width="0"[^>]*><defs><mask id="ogcut"[\s\S]*?<\/defs><\/svg>/)[0];
const font = f => `url(data:font/woff2;base64,${readFileSync(join(ROOT, "fonts", f)).toString("base64")}) format("woff2")`;
const icon = `data:image/svg+xml;base64,${readFileSync(join(ROOT, "img/favicon.svg")).toString("base64")}`;

const share = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Unbounded;font-weight:300 700;src:${font("unbounded-latin.woff2")}}
@font-face{font-family:Mukta;font-weight:700;src:${font("mukta-700-latin.woff2")}}
@font-face{font-family:Mukta;font-weight:500;src:${font("mukta-500-latin.woff2")}}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 42%,#221c30 0,#14111c 55%,#0b0a0f 100%);color:#f6f0e4;text-align:center}
.logo{position:absolute;left:278px;top:112px;display:inline-flex;align-items:center;gap:.1em;font:700 174px/1 Unbounded;letter-spacing:-.045em}
.logo svg{width:1.05em;height:.84em;color:#f2a03d}
p{position:absolute;left:0;right:0;margin:0;font-family:Mukta;line-height:1}
.a{top:358px;font-size:44px;font-weight:700}.b{top:448px;font-size:29px;font-weight:500;color:#b3a999}
</style>${defs}<div class="logo"><svg viewBox="0 0 150 120"><use href="#ogmark"/></svg><span>GTV</span></div>
<p class="a">Premium Indian TV</p><p class="b">News · Cricket · Bollywood · Music · Comedy · Podcasts · ${count} Channels</p>`;

// A channel's sharing picture. The name is as large as fits the middle square
const esc = s => s.replace(/&/g, "&amp;");
const channelShare = name => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Unbounded;font-weight:300 700;src:${font("unbounded-latin.woff2")}}
@font-face{font-family:Mukta;font-weight:500;src:${font("mukta-500-latin.woff2")}}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:#0b0a0e;color:#f6efe3;text-align:center}
.mark{position:absolute;left:490px;top:52px;width:220px;height:220px}
.name{position:absolute;left:0;right:0;top:296px;height:92px;display:flex;align-items:center;justify-content:center;font:500 84px/1 Unbounded;letter-spacing:-.015em;white-space:nowrap}
.line{position:absolute;left:0;right:0;top:404px;height:42px;margin:0;font:500 33px/42px Mukta;color:#d8cfc0;white-space:nowrap}.line.b{top:448px;font-size:28px;color:#a0968a}
.logo{position:absolute;left:0;right:0;top:536px;display:flex;justify-content:center;align-items:center;gap:.1em;font:700 42px/1 Unbounded;letter-spacing:-.045em}
.logo svg{width:1.05em;height:.84em;color:#f2a03d}
</style>${defs}${logoSvg(name, "m", {ground: "", part: 1}).replace("<svg ", '<svg class="mark" ')}<div class="name"><span id="n">${esc(name)}</span></div>
<p class="line"><span id="l">${esc(LOGOS[name].line)}</span></p><p class="line b">Free, always on</p><div class="logo"><svg viewBox="0 0 150 120"><use href="#ogmark"/></svg><span>GTV</span></div>`;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const dbg = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "ogtv-share-" + dbg)}`,
  "--hide-scrollbars", "--no-first-run", "--disable-lcd-text", "about:blank"], {stdio: "ignore"});
try {
  let targets; for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); break; } catch { await sleep(250); } }
  const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pending = new Map();
  const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pending.set(i, {ok, no}); ws.send(JSON.stringify({id: i, method, params})); });
  ws.onmessage = e => { const m = JSON.parse(e.data), p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); } };
  const frame = (await send("Page.getFrameTree")).frameTree.frame.id;
  const shoot = async (html, width, height, fit = "") => {
    await send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: 1, mobile: false});
    await send("Page.setDocumentContent", {frameId: frame, html});
    await send("Runtime.evaluate", {expression: "document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode()))).then(()=>{" + fit + "})", awaitPromise: true});
    await sleep(fit ? 40 : 200);
    return Buffer.from((await send("Page.captureScreenshot", {format: "png", clip: {x: 0, y: 0, width, height, scale: 1}})).data, "base64");
  };

  if (only !== "site") {
    for (const d of ["img/logos", "img/share"]) mkdirSync(join(ROOT, d), {recursive: true});
    const FIT = "for(const [i,z] of [['n',84],['l',33]]){const n=document.getElementById(i),w=n.getBoundingClientRect().width;if(w>590)n.parentNode.style.fontSize=z*590/w+'px'}"; let bytes = 0, made = 0;
    for (const c of CHANNELS) { if (!LOGOS[c.name]) { console.warn(`no logo for ${c.name} (scripts/channel-logos.mjs)`); continue; }
      const s = chSlug(c), svg = logoSvg(c.name, s), big = await shoot(channelShare(c.name), 1200, 630, FIT), square = await shoot(`<!doctype html><style>body{margin:0}svg{display:block;width:512px}</style>${svg}`, 512, 512, "0");
      writeFileSync(join(ROOT, `img/logos/${s}.svg`), svg + "\n"); writeFileSync(join(ROOT, `img/logos/${s}.png`), square); writeFileSync(join(ROOT, `img/share/${s}.png`), big); bytes += big.length + square.length + svg.length; made++; }
    console.log(`img/logos, img/share: ${made} channels, ${Math.round(bytes / 1024)} KB in all`);
  }
  if (only === "channels") { ws.close(); chrome.kill(); process.exit(0); }

  // the sharing picture, with the count as a text note after the PNG's header (8 bytes of signature, 25 of IHDR)
  const png = await shoot(share, 1200, 630);
  const body = Buffer.from(`tEXtComment\0ogtv-channels=${count};`, "latin1"), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(body.length - 4); crc.writeUInt32BE(crc32(body));
  writeFileSync(join(ROOT, "img/og.png"), Buffer.concat([png.subarray(0, 33), len, body, crc, png.subarray(33)]));

  // the icon: each size drawn on its own, put together as an .ico of PNGs
  await send("Emulation.setDefaultBackgroundColorOverride", {color: {r: 0, g: 0, b: 0, a: 0}});
  const sizes = [16, 32, 48], pics = [];
  for (const s of sizes) pics.push(await shoot(`<!doctype html><style>body{margin:0}img{display:block}</style><img src="${icon}" width="${s}" height="${s}">`, s, s));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let at = head.length;
  sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = s; head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(pics[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += pics[i].length; });
  writeFileSync(join(ROOT, "favicon.ico"), Buffer.concat([head, ...pics]));
  ws.close();
  console.log(`img/og.png: ${count} channels, ${Math.round(png.length / 1024)} KB; favicon.ico: ${sizes.join(", ")} px, ${at} bytes`);
} finally { chrome.kill(); }
