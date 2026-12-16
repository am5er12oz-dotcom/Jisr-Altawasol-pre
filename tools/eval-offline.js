// تقييم بدون سيرفر: بيقرا frontend/json/signs.json ويقيس دقة المطابقة (leave-one-out)
// التشغيل:  node eval-offline.js ../proj/jisr-altawasol-2/frontend/json/signs.json
const fs = require("fs");
const file = process.argv[2] || "signs.json";
const docs = JSON.parse(fs.readFileSync(file, "utf8"));

const HAND_DIMS = 42;
function feat(frame) {
  const v = [];
  const slots = { Left: null, Right: null };
  for (const h of (frame && frame.hands) || []) {
    if (h && (h.label === "Left" || h.label === "Right") && Array.isArray(h.p) && h.p.length === 21 && !slots[h.label]) slots[h.label] = h;
  }
  for (const k of ["Left", "Right"]) {
    const h = slots[k];
    if (h) { for (const q of h.p) v.push(q[0], q[1]); }
    else { for (let i = 0; i < HAND_DIMS; i++) v.push(0); }
  }
  const P = frame && frame.pose;
  for (let i = 3; i < 7; i++) { if (P && P.length === 7) v.push(P[i][0], P[i][1]); else v.push(0, 0); }
  return v;
}
function resample(frames, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(feat(frames[Math.round((i * (frames.length - 1)) / (n - 1))]));
  return out;
}
function dist(a, b) { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s / a.length); }
function dtw(a, b, band) {
  const n = a.length, m = b.length;
  let prev = new Array(m + 1).fill(1e18); prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    const cur = new Array(m + 1).fill(1e18);
    const lo = Math.max(1, i - band), hi = Math.min(m, i + band);
    for (let j = lo; j <= hi; j++) cur[j] = dist(a[i - 1], b[j - 1]) + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    prev = cur;
  }
  return prev[m] / (n + m);
}

const signs = [];
for (const d of docs) {
  const word = String(d.meaning || d.word || "").trim();
  const smp = Array.isArray(d.samples) ? d.samples : [];
  const feats = smp.filter((x) => x && Array.isArray(x.frames) && x.frames.length >= 2).map((x) => resample(x.frames, 30));
  if (word && feats.length) signs.push({ word, feats });
}

let correct = 0, total = 0;
const conf = {};
const per = [];
for (const sg of signs) {
  let ok = 0;
  sg.feats.forEach((q, qi) => {
    let best = { word: null, score: 1e18 };
    for (const other of signs) {
      other.feats.forEach((f, fi) => {
        if (other.word === sg.word && fi === qi) return;
        const d = dtw(q, f, 8);
        if (d < best.score) best = { word: other.word, score: d };
      });
    }
    total++;
    if (best.word === sg.word) { correct++; ok++; }
    else { const k = sg.word + "  →  " + best.word; conf[k] = (conf[k] || 0) + 1; }
  });
  per.push(`${sg.word} — تسجيلات: ${sg.feats.length} — صح: ${ok}`);
}
console.log("إشارات فيها تسجيلات:", signs.length);
console.log("إجمالي الاختبارات:", total, "| صح:", correct, "| الدقة:", total ? ((correct / total) * 100).toFixed(1) + "%" : "-");
console.log("\nلكل كلمة:"); per.forEach((l) => console.log("  " + l));
const ck = Object.keys(conf);
console.log("\nالخلطات:", ck.length ? "" : "مفيش");
ck.forEach((k) => console.log("  " + k + "  ×" + conf[k]));
