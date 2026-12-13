// The channels' logos (by request, 14 Dec 2026: "design premium logos for all 47 channels"). One family, taken from the dot of
// OGTV's own logo: a bold, simple mark in warm white on near-black with exactly one gold dot, always the same size, which has a
// job of its own in each (Cricket's ball, Bhakti's flame, Purvaiya's sun). The red dot stays OGTV's alone, and its logo is never
// changed. No colour but these, no gradients. Where the user had chosen a channel's picture, its logo follows it (Discover's fin,
// Deccan Chargers' sunglasses: no real person's likeness, and no bull, the old cricket team's).
//   what: the mark in words (the picture's description)   line: what is written on its sharing picture: no person's, show's or
//   broadcaster's name, since it stands beside OGTV's logo   art: the drawing, on a grid of 120 x 120
// scripts/render-share-art.mjs draws the files: img/logos/<channel>.svg and .png, img/share/<channel>.png. A new or renamed
// channel needs an entry here by its name (scripts/check.mjs warns); until then its page has OGTV's own picture.
const W = 12;
const s = (d, w = W, x = "") => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const f = (d, x = "") => `<path d="${d}" fill="currentColor" ${x}/>`;
const r = (x, y, w, h, q = 8, e = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="currentColor" ${e}/>`;
const ring = (x, y, R, w = W, e = "") => `<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="currentColor" stroke-width="${w}" ${e}/>`;
const disc = (x, y, R) => `<circle cx="${x}" cy="${y}" r="${R}" fill="currentColor"/>`;
const dot = (x, y, R = 10) => `<circle class="dot" cx="${x}" cy="${y}" r="${R}" fill="#f2a03d"/>`;
let uid = 0; // shapes with pieces cut out of them
const cut = (inner, holes) => { const id = "c" + (++uid); return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><rect width="120" height="120" fill="#fff"/><g fill="#000" stroke="#000" stroke-width="0">${holes}</g></mask><g mask="url(#${id})">${inner}</g>` };
const hc = (x, y, R) => `<circle cx="${x}" cy="${y}" r="${R}"/>`, hp = (d, w) => `<path d="${d}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, hf = d => `<path d="${d}"/>`;
const rot = (a, g, x = 60, y = 60) => `<g transform="rotate(${a} ${x} ${y})">${g}</g>`;
const arc = (x, y, R, a, b) => { const p = t => [x + R * Math.cos(t * Math.PI / 180), y + R * Math.sin(t * Math.PI / 180)].map(v => +v.toFixed(2)).join(" "); return `M${p(a)}A${R} ${R} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${p(b)}` };

export const LOGOS = {
  "Latest Mix": {what: "Four tiles, the newest in gold", line: "The last two days' trending videos, back to back",
    art: r(17, 17, 39, 39, 9) + r(17, 64, 39, 39, 9) + r(64, 64, 39, 39, 9) + dot(83.5, 36.5)},
  "Just News": {what: "On air, round the clock", line: "News round the clock, in Hindi & English",
    art: s(arc(60, 60, 25, 130, 230)) + s(arc(60, 60, 25, -50, 50)) + s(arc(60, 60, 45, 135, 225)) + s(arc(60, 60, 45, -45, 45)) + dot(60, 60)},
  "Khabar": {what: "The front page", line: "Hindi news, reports & explainers",
    art: s("M36 20H84A12 12 0 0 1 96 32V88A12 12 0 0 1 84 100H36A12 12 0 0 1 24 88V32A12 12 0 0 1 36 20Z") + dot(46, 44) + s("M67 44H77", 9) + s("M42 65H78", 9) + s("M42 81H64", 9)},
  "Magadh Times": {what: "Patna's Golghar and its stair", line: "Bihar & Jharkhand news from the last two days",
    art: cut(f("M14 104C14 66 34 38 60 38C86 38 106 66 106 104Z"), hp("M4 88Q62 90 104 54", 7) + hp("M24 56Q58 66 92 36", 7)) + dot(60, 19)},
  "Newsroom": {what: "The world, written in lines", line: "World news & analysis from the last two days",
    art: `<clipPath id="nr"><circle cx="60" cy="60" r="47"/></clipPath><g clip-path="url(#nr)">${[13, 33, 73, 93].map(y => r(0, y, 120, 13, 0)).join("")}${r(0, 53, 73, 14, 0)}</g>` + dot(92, 60)},
  "Gyaan": {what: "An open book and its light", line: "History, space & explainers",
    art: s("M60 101C50 92 36 88 18 88V44C36 44 50 49 60 60C70 49 84 44 102 44V88C84 88 70 92 60 101Z") + s("M60 60V98") + dot(60, 25)},
  "Discover": {what: "A fin at sunrise", line: "Science experiments & explainers",
    art: f("M30 80C50 74 56 44 84 20C80 46 84 66 98 80Z") + s("M14 99Q25.5 89 37 99T60 99T83 99T106 99", 10) + dot(30, 38)},
  "Curious": {what: "The question", line: "Science & maths, explained",
    art: s("M35 43A25 25 0 1 1 73 64C64 70 60 73 60 80", 14) + dot(60, 102)},
  "India in Data": {what: "Rising bars; the last is an i", line: "India in maps, numbers & infrastructure",
    art: r(16, 74, 24, 32, 6) + r(48, 56, 24, 50, 6) + r(80, 38, 24, 68, 6) + dot(92, 20)},
  "Classroom": {what: "The scholar's cap and its tassel", line: "Data & AI engineering, UPSC & lectures",
    art: f("M60 20L112 44L60 68L8 44Z", 'stroke="currentColor" stroke-width="4" stroke-linejoin="round"') + f("M30 64L60 78L90 64V84C80 96 40 96 30 84Z") + s("M102 47V76", 6) + dot(102, 90)},
  "Digital System Design": {what: "An AND gate, its output high", line: "A full course on digital logic, lecture after lecture",
    art: s("M32 28H52A32 32 0 0 1 52 92H32Z") + s("M8 45H28", 10) + s("M8 75H28", 10) + dot(107, 60)},
  "Tech": {what: "A chip, live at the core", line: "Gadgets, explainers, cars & bikes",
    art: `<rect x="32" y="32" width="56" height="56" rx="10" fill="none" stroke="currentColor" stroke-width="12"/>` + [46, 74].map(p => s(`M${p} 12V32`, 10) + s(`M${p} 88V108`, 10) + s(`M12 ${p}H32`, 10) + s(`M88 ${p}H108`, 10)).join("") + dot(60, 60)},
  "Paisa": {what: "The rupee, and a coin to spare", line: "Money, markets & investing",
    art: s("M30 20H88") + s("M30 43H88") + s("M30 20H48A23 23 0 0 1 48 66H32L70 104") + dot(94, 94)},
  "Baatcheet": {what: "A long talk, still going", line: "Podcasts & long interviews",
    art: s("M38 20H82A24 24 0 0 1 106 44V56A24 24 0 0 1 82 80H56L34 100V80A24 24 0 0 1 14 56V44A24 24 0 0 1 38 20Z") + disc(36, 50, 7) + disc(56, 50, 7) + dot(79, 50)},
  "Niche": {what: "A rare thing in a jharokha", line: "Rare, offbeat & curious",
    art: s("M22 106V58C22 44 34 38 44 31C52 25 57 20 60 13C63 20 68 25 76 31C86 38 98 44 98 58V106") + s("M46 102H74") + dot(60, 70)},
  "Cricket": {what: "Bat and ball", line: "Today's highlights, India first",
    art: rot(45, f("M55 14A5 5 0 0 1 65 14V38L72 48V104A8 8 0 0 1 64 112H56A8 8 0 0 1 48 104V48L55 38Z") ) + dot(96, 88)},
  "Khel": {what: "A raider at full stretch", line: "Kabaddi, hockey, badminton & more Indian sport",
    art: s("M66 47L48 70L74 80L66 106") + s("M48 70L34 90L12 90") + s("M66 47L88 60L106 48") + s("M62 46L38 42L24 56") + dot(80, 25)},
  "Cricket Classics": {what: "Bails in the air", line: "World Cups & great finishes",
    art: r(26, 46, 13, 62, 5) + r(53.5, 46, 13, 62, 5) + r(81, 46, 13, 62, 5) + s("M32 31H56", 10) + rot(-28, s("M70 26H92", 10), 81, 26) + dot(24, 12)},
  "Football": {what: "Top corner", line: "This week's football, match after match",
    art: s("M14 98V26H106V98") + cut(`<clipPath id="net"><path d="M20 32H100V98H20Z"/></clipPath><g clip-path="url(#net)">${[-40, -18, 4, 26, 48, 70, 92, 114, 136].map(x => s(`M${x} 20L${x + 80} 100`, 4) + s(`M${x} 20L${x - 80} 100`, 4)).join("")}</g>`, hc(82, 50, 17)) + dot(82, 50)},
  "International Sports": {what: "The world's cup", line: "Tennis, motorsport, basketball & world sport",
    art: cut(f("M32 14H88V42A28 28 0 0 1 32 42Z"), hc(60, 40, 15)) + s("M30 24H15V32A18 18 0 0 0 33 50", 8) + s("M90 24H105V32A18 18 0 0 1 87 50", 8) + s("M60 72V92") + s("M38 102H82") + dot(60, 40)},
  "Sehat": {what: "Arms up, and a heart", line: "Fitness, yoga & healthy living",
    art: s("M47 24A24 24 0 0 0 22 63L60 102L98 63A24 24 0 0 0 73 24") + dot(60, 46)},
  "Rasoi": {what: "The pot, its lid on", line: "Recipes, all day",
    art: f("M20 58H100V70A34 34 0 0 1 66 104H54A34 34 0 0 1 20 70Z") + s("M8 66H14", 10) + s("M106 66H112", 10) + f("M26 50C30 36 44 32 60 32C76 32 90 36 94 50Z") + dot(60, 17)},
  "Safar": {what: "The road and where it leads", line: "Travel, India & the world",
    art: s("M66 20H46A20 20 0 0 0 46 60H74A20 20 0 0 1 74 100H24") + dot(92, 20)},
  "Bachche": {what: "A phirki in the wind", line: "Stories, rhymes & science for children",
    art: cut([45, 135, 225, 315].map(a => rot(a, f("M60 1A23 23 0 0 1 60 47Z"), 60, 47)).join(""), hc(60, 47, 15)) + s("M60 83V114", 8) + dot(60, 47)},
  "Aangan": {what: "A home, open to the sky", line: "Family TV, old favourites & mushaira",
    art: s("M43 35L18 56V102H102V56L77 35") + dot(60, 22) + s("M48 102V82A12 12 0 0 1 72 82V102", 9)},
  "Comedy": {what: "A wink and a grin", line: "Stand-up, sketches & shows",
    art: f("M18 60H102A42 42 0 0 1 18 60Z", 'stroke="currentColor" stroke-width="4" stroke-linejoin="round"') + s("M24 42Q38 24 52 42", 10) + dot(82, 34)},
  "Purvaiya": {what: "The east wind, the sun behind it", line: "News, legends & vlogs from Bihar & Jharkhand",
    art: s("M12 48H60A15 15 0 1 0 45 33") + s("M12 70H92A15 15 0 1 1 77 85") + s("M12 92H48") + dot(99, 36)},
  "Fiction": {what: "Through the keyhole", line: "Web series, short films & TV classics",
    art: cut(r(24, 10, 72, 100, 36), hc(60, 48, 17) + hf("M52 58H68L76 90H44Z")) + dot(60, 48)},
  "Retro Movies": {what: "The reel", line: "Classic Hindi films",
    art: cut(disc(60, 56, 46), [0, 72, 144, 216, 288].map(a => `<circle cx="${60 + 30 * Math.sin(a * Math.PI / 180)}" cy="${56 - 30 * Math.cos(a * Math.PI / 180)}" r="9"/>`).join("") + hc(60, 56, 14.5)) + s("M60 106H108", 8) + dot(60, 56)},
  "Classics": {what: "The festival laurel", line: "Great films from India & the world",
    art: [0, 1].map(m => `<g${m ? ' transform="matrix(-1 0 0 1 120 0)"' : ""}>${[[100, 0], [128, 1], [156, 1], [184, 1], [212, 1], [238, 1]].map(([a, k]) => { const x = 60 + 42 * Math.cos(a * Math.PI / 180), y = 60 + 42 * Math.sin(a * Math.PI / 180), t = `translate(${x.toFixed(1)} ${y.toFixed(1)})`; const leaf = (d, l, w) => `<path d="M0 0C${w} ${-l * .3} ${w} ${-l * .7} 0 ${-l}C${-w} ${-l * .7} ${-w} ${-l * .3} 0 0Z" fill="currentColor" transform="${t} rotate(${a - 180 + d})"/>`; return k ? leaf(-28, 23, 8.5) : "" }).join("")}${s(arc(60, 60, 42, 100, 232), 4)}</g>`).join("") + dot(60, 58)},
  "South Gems": {what: "A cut stone and its glint", line: "Acclaimed South Indian films, in Hindi",
    art: s("M34 32H78L100 56L56 104L12 56Z", 10) + s("M14 56H98", 8) + s("M38 58L56 98L74 58", 8) + dot(102, 22)},
  "Select": {what: "The one you chose", line: "Hand-picked favourites",
    art: ring(60, 60, 42, 13) + dot(60, 60)},
  "Desi Pop": {what: "The paisley", line: "This week's trending songs & modern classics",
    art: cut(f("M14 74C14 38 40 10 74 10C96 10 108 28 100 46C94 36 83 36 81 46C80 54 88 61 88 74A37 37 0 0 1 14 74Z"), hc(51, 74, 18)) + dot(51, 74)},
  "Drive": {what: "The open highway", line: "Road-trip songs",
    art: cut(f("M47 44H73L108 106H12Z", 'stroke="currentColor" stroke-width="4" stroke-linejoin="round"'), hf("M57.5 44H62.5L63.5 56H56.5Z M55.5 65H64.5L66 81H54Z M53 90H67L69 112H51Z")) + dot(60, 22)},
  "Vibe": {what: "Hands up: a V, dancing", line: "Dance & party hits, desi & global",
    art: s("M20 26L60 100L100 26", 15) + dot(60, 36)},
  "2010s Hits": {what: "The tens", line: "Bollywood, 2010 to 2019",
    art: s("M22 43L40 30V90", 10.5) + `<rect x="61" y="30" width="40" height="60" rx="20" fill="none" stroke="currentColor" stroke-width="10.5"/>` + dot(81, 60)},
  "2000s Hits": {what: "The two-thousands", line: "Bollywood, 2000 to 2009",
    art: `<rect x="12" y="30" width="40" height="60" rx="20" fill="none" stroke="currentColor" stroke-width="10.5"/><rect x="68" y="30" width="40" height="60" rx="20" fill="none" stroke="currentColor" stroke-width="10.5"/>` + dot(88, 60)},
  "90s Hits": {what: "The nineties", line: "Bollywood, 1990 to 1999",
    art: `<rect x="12" y="30" width="40" height="38" rx="19" fill="none" stroke="currentColor" stroke-width="10.5"/>` + s("M52 49V66A24 24 0 0 1 28 90H23", 10.5) + `<rect x="68" y="30" width="40" height="60" rx="20" fill="none" stroke="currentColor" stroke-width="10.5"/>` + dot(88, 60)},
  "Deccan Chargers": {what: "The superstar's shades", line: "South Indian bangers & melodies",
    art: cut(f("M6 38A4 4 0 0 1 10 34H110A4 4 0 0 1 114 38V46L109 50L106 70A18 18 0 0 1 88 86H82A16 16 0 0 1 66 72L63 54A3 3 0 0 0 57 54L54 72A16 16 0 0 1 38 86H32A18 18 0 0 1 14 70L11 50L6 46Z"), hc(86, 60, 15)) + dot(86, 60)},
  "Anthems": {what: "The mic, and the first note", line: "Big-chorus pop & rock",
    art: rot(45, cut(disc(60, 42, 25), hp("M30 52H90", 5)) + f("M43.5 73H76.5L69.5 120A5 5 0 0 1 64.5 124H55.5A5 5 0 0 1 50.5 120Z"), 60, 64) + dot(103, 17)},
  "Global Hits": {what: "A world with a hit in orbit", line: "The world's biggest songs",
    art: cut(rot(-24, cut(s("M10 60A50 16 0 0 1 60 44", 8), hc(60, 60, 37))) + cut(disc(60, 60, 31), `<g transform="rotate(-24 60 60)"><path d="M10 60A50 16 0 0 0 110 60" fill="none" stroke-width="19"/></g>`) + rot(-24, s("M10 60A50 16 0 0 0 110 60", 8)), hc(105.7, 39.7, 15)) + dot(105.7, 39.7)},
  "Gym": {what: "The kettlebell", line: "Rap, rock, phonk & Punjabi bangers",
    art: cut(disc(60, 74, 34) + r(40, 94, 40, 14, 4), hc(60, 74, 15)) + s("M40 50L34 28A10 10 0 0 1 44 15H76A10 10 0 0 1 86 28L80 50") + dot(60, 74)},
  "Punjabi": {what: "The dhol, mid-beat", line: "Punjabi bangers, back to back",
    art: r(8, 38, 13, 66, 6) + r(99, 38, 13, 66, 6) + cut(f("M26 46C44 35 76 35 94 46V96C76 107 44 107 26 96Z"), hp("M20 58L30 84L40 56L50 86L60 56L70 86L80 56L90 84L100 58", 3.6)) + dot(60, 18)},
  "Raag": {what: "One string plucked", line: "Sitar, santoor & classical voices",
    art: s("M18 14V106", 8) + s("M42 14V106", 8) + s("M62 14C62 36 90 42 90 60C90 78 62 84 62 106", 8) + s("M106 14V106", 8) + dot(70, 60)},
  "Sadabahar": {what: "The sadabahar flower", line: "Evergreen hits of the 60s, 70s & 80s",
    art: cut([0, 72, 144, 216, 288].map(a => rot(a, f("M60 60C42 46 38 28 46 18C52 11 68 11 74 18C82 28 78 46 60 60Z"), 60, 62)).join(""), hc(60, 62, 15)) + dot(60, 62)},
  "Bhakti": {what: "The diya, lit", line: "Bhajans, mantras & aarti",
    art: s("M60 12C71 25 79 33 79 44A19 19 0 0 1 41 44C41 33 49 25 60 12Z", 8) + f("M8 68C36 78 84 78 112 68C108 94 86 108 60 108C34 108 12 94 8 68Z") + dot(60, 43)},
  "Sargam": {what: "Seven notes", line: "Background scores, no vocals",
    art: [[13, 14], [28, 30], [43, 44], [77, 44], [92, 30], [107, 14]].map(([x, h]) => s(`M${x} ${60 - h}V${60 + h}`, 9)).join("") + dot(60, 60)},
};

export const INK = "#f6efe3", GROUND = "#0b0a0e";
// A logo as a square SVG, its ground edge to edge (whoever shows it rounds or crops it); ids are its own, for use beside others
export const logoSvg = (name, id, {ground = GROUND, size = 512, part = .68} = {}) => { const k = size * part / 120, at = (size - 120 * k) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${name} logo"><title>${name}, a channel on OGTV</title>${ground ? `<rect width="${size}" height="${size}" fill="${ground}"/>` : ""}`
    + `<g transform="translate(${+at.toFixed(2)} ${+at.toFixed(2)}) scale(${+k.toFixed(4)})" color="${INK}">${LOGOS[name].art.replace(/id="(\w+)"/g, `id="${id}-$1"`).replace(/url\(#(\w+)\)/g, `url(#${id}-$1)`)}</g></svg>` };
