// Builds seed/titles.json from titles.verified.json: adds demo critic/audience counts
// derived from each title's broad reception, a trending rank and a generated poster palette.
import fs from 'node:fs';
const src = JSON.parse(fs.readFileSync(new URL('../seed/titles.source.json', import.meta.url)));
const band = { acclaimed: [80, 96], positive: [60, 81], mixed: [38, 58], negative: [15, 35] };
let h = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = (id, salt, [lo, hi]) => lo + (h(id + salt) % (hi - lo + 1));
const palettes = [['#7a1f2b','#e8a33d'],['#1d3557','#e76f51'],['#2a4d3a','#d9c27a'],['#3d1f5c','#f2b84b'],['#0f4c5c','#f6ae2d'],['#5c2a1f','#f4d58d'],['#24324a','#c8553d'],['#40531b','#f0c75e']];
const trendingOrder = ['pushpa-2','stree-2','laapataa-ladies','maharaja','manjummel-boys','12th-fail','premalu','aavesham','panchayat','the-family-man','jawan','kota-factory'];
const out = src.map((t, i) => {
  const cp = pick(t.id, 'c', band[t.reception] || band.positive), ap = pick(t.id, 'a', band[t.audience] || band.positive);
  const cn = 28 + (h(t.id + 'n') % 45), an = 400 + (h(t.id + 'm') % 2600);
  const cs = Math.round((cp / 100) * cn), as = Math.round((ap / 100) * an);
  const { reception, audience, receptionNote, ...rest } = t;
  return { ...rest, critics: { sahi: cs, nahi: cn - cs }, seedAudience: { sahi: as, nahi: an - as },
    trending: trendingOrder.includes(t.id) ? 100 - trendingOrder.indexOf(t.id) : 0,
    poster: { bg: palettes[i % palettes.length][0], fg: palettes[i % palettes.length][1], motif: i % 6 } };
});
fs.writeFileSync(new URL('../seed/titles.json', import.meta.url), JSON.stringify(out, null, 2));
for (const t of out) console.log(t.id.padEnd(20), Math.round(100*t.critics.sahi/(t.critics.sahi+t.critics.nahi)), Math.round(100*t.seedAudience.sahi/(t.seedAudience.sahi+t.seedAudience.nahi)));
