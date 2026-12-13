// Is the live site whole? On 14 Dec 2026 GitHub Pages had a slow hour (it copies a publish to its servers in about 10 seconds;
// three in a row took 4 to 10 minutes) and its servers for central India then answered 200 with nothing in it for a third of
// the pages: a blank screen, while the files here were whole. Publishing the same version again put it right. So, after every
// publish (.github/workflows/after-publish.yml), this
//   1. asks for every page as a browser does (gzip) and plainly: the two are separate copies, and each went empty on its own;
//   2. asks for some of them from India (globalping.io, free, sent nothing but the pages' addresses): GitHub's own machines are
//      elsewhere and are given other copies. It is an extra: if the service can't be reached, the rest still counts;
//   3. sees how long GitHub took to copy the files, over a minute being the sign of such an hour.
// With --repair it has GitHub publish the same version again and looks once more. Never without end: a slow publish alone is
// repeated once, and no version is published more than 4 times. If it can't be put right the run fails, and GitHub e-mails.
// By hand, only looking: node scripts/check-live.mjs
import {readFileSync} from "node:fs";
const ROOT = new URL("..", import.meta.url), read = p => readFileSync(new URL(p, ROOT), "utf8"), SITE = "https://ogtv.co.in";
const REPAIR = process.argv.includes("--repair"), {GH_TOKEN, GH_REPO, PUBLISH_RUN, PUBLISH_RESULT, PUBLISH_SHA} = process.env;
const SLOW = 60, MOST = 4, sleep = ms => new Promise(r => setTimeout(r, ms)), log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const pages = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
const files = [...new Set([...read("index.html").matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => "/" + m[1].replace(/&amp;/g, "&")))].concat("/js/latest.json", "/js/about.json", "/llms.txt", "/sitemap.xml");
const WAYS = ["gzip", "identity"], EMPTY = 100; // bytes: every one of these is far longer

async function ask(path, way) { // "" = whole, or what is wrong with it
  let why = "";
  for (let i = 0; i < 3; i++) { if (i) await sleep(4000);
    try { const r = await fetch(SITE + path, {headers: {"accept-encoding": way}, signal: AbortSignal.timeout(20e3)}), n = (await r.arrayBuffer()).byteLength;
      if (r.ok && n >= EMPTY) return ""; why = r.ok ? `empty (${n} bytes)` : `answers ${r.status}`; }
    catch (e) { why = "no answer: " + (e.cause?.code || e.name); } }
  return why;
}
async function fromHere() {
  const jobs = [...pages, ...files].flatMap(p => WAYS.map(w => [p, w])), bad = []; let next = 0;
  await Promise.all(Array.from({length: 8}, async () => { while (next < jobs.length) { const [p, w] = jobs[next++], why = await ask(p, w); if (why) bad.push(`${p} (${w}) ${why}`); } }));
  log(`from here: ${jobs.length - bad.length} of ${jobs.length} whole`); return bad;
}
async function fromIndia() { // the home page and a page that went blank always, the rest in turn; the service allows 250 an hour
  const rest = pages.filter(p => p !== "/" && p !== "/for/indian-tv/").sort(() => Math.random() - .5).slice(0, 18), bad = []; let asked = 0;
  const api = "https://api.globalping.io/v1/measurements", head = {"content-type": "application/json"};
  const one = async (path, way) => { try {
    const r = await fetch(api, {method: "POST", headers: head, signal: AbortSignal.timeout(15e3), body: JSON.stringify({type: "http", target: new URL(SITE).hostname, limit: 1, locations: [{country: "IN"}],
      measurementOptions: {protocol: "HTTPS", request: {method: "HEAD", path, headers: {"Accept-Encoding": way}}}})});
    if (!r.ok) return; const {id} = await r.json();
    for (let i = 0; i < 20; i++) { await sleep(1000); const m = await (await fetch(`${api}/${id}`, {signal: AbortSignal.timeout(15e3)})).json(); if (m.status === "in-progress") continue;
      const a = m.results?.[0], h = a?.result?.headers; if (!h || !a.result.statusCode) return; // the probe itself failed: says nothing about the site
      asked++; if (a.result.statusCode >= 400) bad.push(`${path} (${way}) answers ${a.result.statusCode} in ${a.probe.city}`);
      else if (h["content-length"] === "0" || /-0"$/.test(h.etag || "")) bad.push(`${path} (${way}) empty in ${a.probe.city}`); return; } } catch { /* the service is an extra */ } };
  const jobs = ["/", "/for/indian-tv/", ...rest].flatMap(p => WAYS.map(w => [p, w])); let next = 0;
  await Promise.all(Array.from({length: 5}, async () => { while (next < jobs.length) await one(...jobs[next++]); }));
  log(asked ? `from India: ${asked - bad.length} of ${asked} whole` : "from India: the service gave no answers this time"); return bad;
}
async function gh(path, method = "GET") { const r = await fetch(`https://api.github.com/repos/${GH_REPO}/${path}`, {method, headers: {authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json"}, signal: AbortSignal.timeout(30e3)});
  if (!r.ok) throw new Error(`GitHub answers ${r.status} to ${method} ${path}`); return r.json(); }
const builds = () => gh("pages/builds?per_page=30");
async function copied() { if (!GH_TOKEN || !PUBLISH_RUN) return 0; // seconds GitHub took to copy the files
  const d = (await gh(`actions/runs/${PUBLISH_RUN}/jobs`)).jobs.find(j => j.name === "deploy"), s = d?.completed_at ? Math.round((Date.parse(d.completed_at) - Date.parse(d.started_at)) / 1000) : 0;
  if (s) log(`GitHub copied the files in ${s} s`); return s; }

const failed = PUBLISH_RESULT === "failure"; if (failed) log("the publish itself failed");
const slow = !failed && await copied().catch(() => 0) > SLOW;
for (let round = 0; ; round++) {
  const bad = [...await fromHere(), ...await fromIndia()]; bad.slice(0, 40).forEach(b => console.log("  " + b)); if (bad.length > 40) console.log(`  and ${bad.length - 40} more`);
  const why = bad.length ? `answers not whole: ${bad.length}` : round ? "" : failed ? "the publish failed" : slow ? "GitHub was slow to copy the files" : "";
  if (!why) { log("the live site is whole"); process.exit(0); }
  if (!REPAIR) { log(why); process.exit(bad.length ? 1 : 0); }
  const list = await builds(), last = list[0], sha = PUBLISH_SHA || last.commit;
  if (last.commit !== sha || !["built", "errored"].includes(last.status)) { log(`${why}, but a newer publish is on its way: it gets its own check`); process.exit(0); }
  const times = list.filter(b => b.commit === sha).length;
  if (!bad.length && times > 1) { log(`${why}, but every page is whole and this version was already published again`); process.exit(0); }
  if (times >= MOST) { console.log(`::error::The live site is not whole (${why}) and this version has been published ${times} times: look at githubstatus.com, then run this again (Actions > After a publish)`); process.exit(1); }
  log(`${why}: publishing the same version again`); await gh("pages/builds", "POST");
  for (let i = 0; i < 90; i++) { await sleep(10e3); const b = (await builds().catch(() => [last]))[0]; if (b.created_at !== last.created_at && ["built", "errored"].includes(b.status)) { log(`published again: ${b.status}, ${Math.round(b.duration / 1000)} s`); break; } }
  await sleep(30e3); // the new copies reach the servers
}
