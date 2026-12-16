// ============================================================
//  embed.js — مرة واحدة بس: بيحسب embedding لكل إشارة في القاعدة ويخزنه
//  التشغيل:  node backend/signs/embed.js
//  محتاج:  npm i @xenova/transformers
// ============================================================
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
const mongoose = require("mongoose");
const nlp = require("./nlp");

(async () => {
  const uri = process.env.SIGNS_MONGO_URI || process.env.MONGO_URI;
  if (!uri) { console.error("MONGO_URI مش موجود في .env"); process.exit(1); }

  await mongoose.connect(uri);
  console.log("متصل بـ:", mongoose.connection.host, "/", mongoose.connection.name);
  const col = mongoose.connection.collection(process.env.SIGNS_COLLECTION || "signs");

  const docs = await col.find({}).toArray();
  console.log("عدد الإشارات في القاعدة:", docs.length);

  const pipe = await nlp.getPipe();
  if (!pipe) {
    console.error("\nالموديل مش اتحمّل. سطّبي المكتبة الأول:\n  npm i @xenova/transformers\n");
    process.exit(1);
  }

  let n = 0;
  const rows = [];
  for (const d of docs) {
    const word = String(d.meaning || d.word || "").trim();
    if (!word) continue;
    const text = [word, ...(Array.isArray(d.aliases) ? d.aliases.map(String) : [])].join(" ");
    const emb = await nlp.embed(text, "passage");
    if (!emb) continue;
    await col.updateOne({ _id: d._id }, { $set: { embedding: emb, embeddingModel: nlp.MODEL, embeddedAt: new Date() } });
    rows.push({ word, emb });
    n++;
    if (n % 10 === 0) console.log(`  ${n}/${docs.length}`);
  }
  console.log(`\nتم حساب ${n} embedding وتخزينهم في الكوليكشن.`);

  // فحص سريع: أقرب كلمتين لبعض — لو لقيتي كلمتين متطابقتين في المعنى،
  // دول اللي هيتلخبطوا في التعرّف كمان، وسهل توحّديهم.
  const pairs = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      let s = 0;
      for (let k = 0; k < rows[i].emb.length; k++) s += rows[i].emb[k] * rows[j].emb[k];
      pairs.push({ a: rows[i].word, b: rows[j].word, s });
    }
  }
  pairs.sort((x, y) => y.s - x.s);
  console.log("\nأقرب ١٠ أزواج (لو فيه كلمتين قريبين جدًا، دي هتتلخبط):");
  pairs.slice(0, 10).forEach((p) => console.log(`  ${p.a}  ↔  ${p.b}   ${p.s.toFixed(3)}`));

  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
