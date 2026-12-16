// ============================================================
//  nlp.js — مطابقة نصية دلالية (كلام -> أقرب إشارة موجودة)
//  بتشتغل بـ embeddings من @xenova/transformers (من غير Python ومن غير API مدفوع).
//  لو المكتبة مش متسطبة أو الموديل مش اتحمّل، بترجع لمقارنة حروف (trigram) عشان مفيش حاجة تقف.
// ============================================================
const MODEL = process.env.NLP_MODEL || "Xenova/multilingual-e5-small";
const THRESHOLD = Number(process.env.NLP_THRESHOLD || 0.78);

// ---------- تطبيع عربي ----------
function normAr(s) {
  return String(s == null ? "" : s)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // تشكيل وتطويل
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- شيل السوابق واللواحق ----------
const PREFIXES = ["وال", "بال", "كال", "فال", "ال", "و", "ب", "ل", "ك", "ف"];
const SUFFIXES = ["ها", "هم", "هن", "كم", "نا", "ات", "ين", "ون", "ان", "ه", "ك", "ي"];
function variants(w) {
  const out = new Set([w]);
  let base = w;
  for (const p of PREFIXES) {
    if (base.length > p.length + 2 && base.startsWith(p)) { base = base.slice(p.length); out.add(base); break; }
  }
  for (const s of SUFFIXES) {
    if (base.length > s.length + 2 && base.endsWith(s)) { out.add(base.slice(0, -s.length)); break; }
  }
  return [...out];
}

// ---------- trigram similarity (خطة بديلة من غير موديل) ----------
function trigrams(s) {
  const t = "_" + s + "_";
  const out = new Set();
  for (let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3));
  return out;
}
function triSim(a, b) {
  const A = trigrams(a), B = trigrams(b);
  let inter = 0;
  A.forEach((x) => { if (B.has(x)) inter++; });
  return (2 * inter) / (A.size + B.size || 1);
}

// ---------- الموديل ----------
let pipePromise = null, modelFailed = false;
function getPipe() {
  if (modelFailed) return Promise.resolve(null);
  if (!pipePromise) {
    pipePromise = (async () => {
      const mod = await import("@xenova/transformers");
      return mod.pipeline("feature-extraction", MODEL);
    })().catch((e) => {
      modelFailed = true;
      console.warn("[nlp] الموديل مش متاح، هنشتغل بمقارنة الحروف:", e.message);
      return null;
    });
  }
  return pipePromise;
}

// kind: "query" للسؤال، "passage" للكلمات المحفوظة (e5 محتاج البادئة دي)
async function embed(text, kind) {
  const pipe = await getPipe();
  if (!pipe) return null;
  const prefix = kind === "query" ? "query: " : "passage: ";
  const out = await pipe(prefix + text, { pooling: "mean", normalize: true });
  return Array.from(out.data);
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// candidates: [{ word, aliases, embedding }]
async function rank(text, candidates, k) {
  const n = normAr(text);
  const q = await embed(n, "query");
  const scored = [];
  for (const c of candidates) {
    if (q && c.embedding && c.embedding.length === q.length) {
      scored.push({ word: c.word, score: dot(q, c.embedding), how: "embedding" });
    } else {
      // بديل: أقرب شكل بالحروف
      const forms = [c.word, ...(c.aliases || [])].map(normAr);
      let best = 0;
      forms.forEach((f) => { variants(n).concat([n]).forEach((v) => { best = Math.max(best, triSim(v, f)); }); });
      scored.push({ word: c.word, score: best, how: "letters" });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k || 5);
}

// جملة كاملة -> خطة إشارات: كل جزء منها بيقول إشارة موجودة ولا لأ
async function planForText(text, candidates) {
  const tokens = normAr(text).split(" ").filter(Boolean);
  const plan = [];
  let i = 0;
  while (i < tokens.length) {
    let done = false;
    for (const len of [2, 1]) {
      if (i + len > tokens.length) continue;
      const chunk = tokens.slice(i, i + len).join(" ");
      const top = await rank(chunk, candidates, 1);
      if (top.length && top[0].score >= THRESHOLD) {
        plan.push({ said: chunk, word: top[0].word, score: Math.round(top[0].score * 1000) / 1000, matched: true });
        i += len; done = true; break;
      }
    }
    if (!done) {
      const alts = await rank(tokens[i], candidates, 3);
      plan.push({
        said: tokens[i], word: null, matched: false,
        suggestions: alts.map((a) => ({ word: a.word, score: Math.round(a.score * 1000) / 1000 })),
      });
      i++;
    }
  }
  return { threshold: THRESHOLD, plan };
}

module.exports = { normAr, variants, embed, rank, planForText, getPipe, THRESHOLD, MODEL };
