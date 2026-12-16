// ============================================================
//  deaf-extras.js — إضافات شاشة الأصم (مش بتلمس deaf-chat.js)
//  ١. اهتزاز + وميض الشاشة لما توصل رسالة (الأصم مش بيسمع نغمة)
//  ٢. مؤشر "بيكتب..." في الهيدر
//  ٣. شرايط عبارات سريعة فوق خانة الكتابة
//  ٤. زر 🔊 ينطق النص اللي كتبه/كتبته (عشان الطرف السامع يسمعه)
// ============================================================
(function () {
  const chatId = new URLSearchParams(location.search).get("id");
  if (!chatId || typeof ChatStore === "undefined") return;
  const $ = (id) => document.getElementById(id);

  // ---------- ١. اهتزاز + وميض ----------
  const known = new Set();
  let primed = false;
  function seed() {
    known.clear();
    ChatStore.getMessages(chatId).forEach((m) => known.add(m.id));
    primed = true;
  }
  setTimeout(seed, 1500); // بعد أول تحميل للرسايل
  ChatStore.onChange(() => {
    if (!primed) return;
    let fresh = false;
    ChatStore.getMessages(chatId).forEach((m) => {
      if (known.has(m.id)) return;
      known.add(m.id);
      if (m.sender !== ChatStore.ME) fresh = true;
    });
    if (!fresh || document.hidden) return;
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
    document.body.classList.add("flash");
    setTimeout(() => document.body.classList.remove("flash"), 500);
  });

  // ---------- ٢. مؤشر الكتابة ----------
  const sub = document.querySelector(".header-sub");
  const def = sub ? sub.textContent : "";
  if (sub) {
    ChatStore.poll(async () => {
      let t = false;
      try { t = await ChatStore.isTyping(chatId); } catch (e) {}
      if (t) {
        sub.textContent = "بيكتب…";
        sub.classList.add("typing");
      } else if (sub.classList.contains("typing")) {
        sub.textContent = def;
        sub.classList.remove("typing");
      }
    }, 2500);
  }

  // ---------- ٣ و ٤. عبارات سريعة + نطق ----------
  const bar = document.querySelector("#pType .bar");
  const input = $("textInput");
  if (!bar || !input) return;

  const speak = document.createElement("button");
  speak.type = "button";
  speak.className = "round-btn plain";
  speak.title = "اسمع النص بصوت عالي";
  speak.setAttribute("aria-label", "نطق النص");
  speak.textContent = "🔊";
  speak.addEventListener("click", () => {
    const text = input.value.trim();
    if (!text || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ar-EG";
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  });
  const sendBtn = $("sendBtn");
  if (sendBtn) bar.insertBefore(speak, sendBtn);
  else bar.appendChild(speak);

  const strip = document.createElement("div");
  strip.className = "quick-strip";
  ["ثانية واحدة", "تمام", "أنا مش سامعك", "أعد من فضلك"].forEach((q) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = q;
    b.addEventListener("click", () => {
      input.value = q;
      input.dispatchEvent(new Event("input"));
      input.focus();
    });
    strip.appendChild(b);
  });
  bar.parentNode.insertBefore(strip, bar);
})();
