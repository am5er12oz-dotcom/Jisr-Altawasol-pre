// ============================================================
//  nlp.routes.js — مسارات الذكاء الاصطناعي النصي
//  GET /api/nlp/status              -> حالة الموديل وعدد الإشارات اللي عندها embedding
//  GET /api/nlp/suggest?text=...    -> جملة -> خطة إشارات (كل جزء: موجود ولا أقرب بدائل)
//  GET /api/nlp/nearest?text=...    -> كلمة واحدة -> أقرب ٥ إشارات
// ============================================================
const router = require("express").Router();
const Sign = require("../models/Sign");
const nlp = require("./nlp");

let cache = { at: 0, signs: [] };
async function load(force) {
  if (!force && cache.signs.length && Date.now() - cache.at < 5 * 60 * 1000) return cache.signs;
  const docs = await Sign.find({}, { meaning: 1, word: 1, aliases: 1, embedding: 1 }).lean();
  cache = {
    at: Date.now(),
    signs: docs
      .map((d) => ({
        word: String(d.meaning || d.word || "").trim(),
        aliases: Array.isArray(d.aliases) ? d.aliases.map(String) : [],
        embedding: Array.isArray(d.embedding) ? d.embedding : null,
      }))
      .filter((s) => s.word),
  };
  return cache.signs;
}

router.get("/status", async (req, res) => {
  try {
    const signs = await load(true);
    const pipe = await nlp.getPipe();
    res.json({
      model: nlp.MODEL,
      modelLoaded: !!pipe,
      threshold: nlp.THRESHOLD,
      signs: signs.length,
      withEmbeddings: signs.filter((s) => s.embedding).length,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get("/nearest", async (req, res) => {
  try {
    const text = String(req.query.text || "").trim();
    if (!text) return res.status(400).json({ error: "text مطلوب" });
    const signs = await load();
    const top = await nlp.rank(text, signs, Number(req.query.k) || 5);
    res.json({ text, top: top.map((t) => ({ word: t.word, score: Math.round(t.score * 1000) / 1000, how: t.how })) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get("/suggest", async (req, res) => {
  try {
    const text = String(req.query.text || "").trim();
    if (!text) return res.status(400).json({ error: "text مطلوب" });
    const signs = await load();
    if (!signs.length) return res.json({ threshold: nlp.THRESHOLD, plan: [] });
    const out = await nlp.planForText(text, signs);
    res.json(out);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
