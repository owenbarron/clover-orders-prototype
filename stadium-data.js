// Simulated Holy Cross stadium season for the Home → Stadium tab. Seeded, so every load shows the same numbers.
// One record per cup, built the way the backend would read it from Orders: sale time and stand from the Clover order,
// return time and bin from the return scan, purchase and refund from the capture. Clock fixed like data.js.
import { NOW, FEE, WINDOW_HOURS } from "./data.js";

export const PRICE = 10.5;        // 16 oz draft
export const GRAMS_PER_CUP = 36.6; // HC baseline: ~134k cups ≈ 4.9 t plastic a year (MassDEP grant)
export const BASELINE_CUPS = 134000;

export const SPORTS = {
  football: { label: "Football", venue: "Fitton Field" },
  hockey: { label: "Hockey", venue: "Luth" },
  mbb: { label: "Men's basketball", venue: "Luth" },
  wbb: { label: "Women's basketball", venue: "Luth" },
};
const STANDS = { "Fitton Field": ["Fitton east beer shed", "Fitton west beer shed"], Luth: ["Luth North stand", "Luth South stand"] };
const BINS = { "Fitton Field": ["Fitton main gate bin", "Fitton east shed bin"], Luth: ["Luth lobby bin", "Luth north exit bin"] };

// [date, start, sport, opponent, cups]
const SCHEDULE = [
  ["2026-09-12", "12:00", "football", "Merrimack", 2140],
  ["2026-09-26", "13:00", "football", "Yale", 2610],
  ["2026-10-10", "12:00", "football", "Lafayette", 1980],
  ["2026-10-17", "19:00", "hockey", "AIC", 410],
  ["2026-10-24", "12:00", "football", "Bucknell", 2290],
  ["2026-10-24", "19:00", "hockey", "Sacred Heart", 455],
  ["2026-11-06", "19:00", "hockey", "Bentley", 520],
  ["2026-11-07", "12:00", "football", "Lehigh", 2050],
  ["2026-11-07", "18:00", "mbb", "Northeastern", 380],
  ["2026-11-08", "14:00", "wbb", "Brown", 190],
  ["2026-11-13", "19:00", "hockey", "RIT", 560],
  ["2026-11-14", "12:00", "football", "Colgate", 1870],
  ["2026-11-15", "14:00", "mbb", "UMass", 470],
  ["2026-11-19", "19:00", "wbb", "Providence", 230],
  ["2026-11-21", "19:00", "hockey", "Niagara", 540],
  ["2026-11-22", "14:00", "mbb", "Dartmouth", 410],
  ["2026-11-28", "19:00", "hockey", "Boston University", 780],
  ["2026-11-29", "14:00", "mbb", "Harvard", 560],
  ["2026-11-30", "12:00", "wbb", "Army", 240],
];

const sportName = { football: "", hockey: " (hockey)", mbb: " (men's basketball)", wbb: " (women's basketball)" };
export const EVENTS = SCHEDULE.map(([date, start, sport, opp, cups], i) => ({
  id: "se" + i, date, start, sport, cupsTarget: cups, venue: SPORTS[sport].venue,
  name: `Holy Cross vs ${opp}${sportName[sport]}`, opponent: opp,
  startMs: new Date(`${date}T${start}:00${date < "2026-11-01" ? "-04:00" : "-05:00"}`).getTime(),
}));

// ---------- seeded randomness ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry32(20261130);
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const pick = (arr, w) => { let r = rnd() * w.reduce((s, x) => s + x, 0); for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr.at(-1); };

// When in the game a cup is sold, minutes from the start (pre-game rush, first half, halftime spike, second half).
function saleMinute(sport) {
  const half = sport === "football" ? 95 : sport === "hockey" ? 55 : 60; // hockey: first intermission
  const seg = pick(["pre", "first", "half", "second"], [28, 34, 24, 14]);
  const m = seg === "pre" ? -55 + rnd() * 58 : seg === "first" ? rnd() * half
    : seg === "half" ? half + 6 + gauss() * 7 : half + 20 + rnd() * half * 0.9;
  return Math.round(m);
}

// ---------- cups ----------
const nowMs = new Date(NOW).getTime();
const WINDOW_MIN = WINDOW_HOURS * 60;
export const CUPS = [];
let orderNo = 0;
EVENTS.forEach((e, ei) => {
  const progress = ei / (EVENTS.length - 1);             // return habit improves over the season
  const outdoor = e.venue === "Fitton Field";
  const returnRate = 0.79 + progress * 0.1 - (outdoor ? 0.035 : 0) + gauss() * 0.012;
  const stands = STANDS[e.venue], bins = BINS[e.venue];
  const standW = outdoor ? [56, 44] : [52, 48];
  let made = 0;
  while (made < e.cupsTarget) {
    const n = pick([1, 2, 3], [64, 29, 7]);
    const order = orderNo++;
    const stand = pick(stands, standW);
    const soldMs = e.startMs + saleMinute(e.sport) * 60e3;
    if (soldMs > nowMs) { made += n; continue; }
    const chargeFails = rnd() < 0.006;
    for (let k = 0; k < n; k++) {
      const c = { e: ei, order, stand, soldMs, retMin: null, bin: null, late: false, purchased: false, collected: false, refunded: false };
      const r = rnd();
      if (r < returnRate) {                               // back inside the window
        // most come back at the end of the game; time grows with how early in the game it was bought
        const toEnd = Math.max(5, (e.startMs + (e.sport === "football" ? 200 : 140) * 60e3 - soldMs) / 60e3);
        c.retMin = Math.min(WINDOW_MIN - 1, Math.max(2, Math.round(toEnd * (0.35 + rnd() * 0.75) + Math.exp(gauss() * 0.9 + 1.6))));
        if (rnd() < 0.05) c.retMin = Math.min(WINDOW_MIN - 1, Math.round(c.retMin + 120 + rnd() * 500)); // next-morning stragglers
      } else if (r < returnRate + 0.014) {                // back after the window: purchase charged, then maybe refunded
        c.retMin = WINDOW_MIN + Math.round(30 + rnd() * 2400);
        c.late = true; c.purchased = true; c.refunded = rnd() < 0.45;
      } else {
        c.purchased = true;
      }
      if (c.retMin != null) c.bin = pick(bins, outdoor ? [72, 28] : [61, 39]);
      // what is known at NOW
      if (c.retMin != null && soldMs + c.retMin * 60e3 > nowMs) { c.retMin = null; c.bin = null; c.late = false; c.refunded = false; }
      const windowOver = soldMs + WINDOW_MIN * 60e3 <= nowMs;
      if (!windowOver) { c.purchased = false; c.out = c.retMin == null; }
      if (c.purchased) c.collected = !chargeFails;
      if (c.refunded && !c.collected) c.refunded = false;
      CUPS.push(c);
    }
    made += n;
  }
});

export { NOW, FEE, WINDOW_HOURS };
