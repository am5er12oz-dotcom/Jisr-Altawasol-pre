const mongoose = require("mongoose");
const fs = require("fs");

const words = [
  "حران", "تويتر", "تلجرام", "بردان", "زميل", "مكتبة", "تعليقات",
  "جه", "طالب", "دكتور جامعي", "حظر", "شؤون الطلاب", "بطيء",
  "مشروع التخرج", "تسليم المشروع", "مراجعة", "هناك", "رابط", "زعلان",
  "فوق", "مذاكرة", "برضو", "غياب", "خايف", "مبسوط", "فاهم", "شمال",
  "الجزء", "تشرحلى", "أيوة", "السؤال", "امتحان", "كل", "الجاي",
  "محاضرة", "اسمك",
];

async function run() {
  await mongoose.connect("mongodb+srv://am5er12oz_db_user:M7iRtcB6JcAQTSlH@cluster0.g7d9dsr.mongodb.net/hayat_signs", { dbName: "hayat_signs" });
  const col = mongoose.connection.db.collection("signs");

  const docs = await col
    .find(
      { meaning: { $in: words }, $expr: { $gte: [{ $size: "$samples" }, 8] } },
      { projection: { _id: 0, no: 1, meaning: 1, samples: 1 } }
    )
    .toArray();

  docs.sort((a, b) => a.no - b.no);

  fs.writeFileSync("selected_signs.json", JSON.stringify(docs, null, 2), "utf-8");

  const found = new Set(docs.map((d) => d.meaning));
  console.log(docs.length, "words saved");
  console.log("ناقص:", words.filter((w) => !found.has(w)));

  await mongoose.disconnect();
}

run();