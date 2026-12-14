# خادمي — مساعد شخصي مجاني / A free personal AI agent

وكيل ذكي عربي (RTL) بيشتغل بالكامل على ميزانيات مجانية: واجهة على GitHub Pages + عقل على Cloudflare Workers.
An Arabic-first (RTL) AI agent running entirely on free tiers: static UI on GitHub Pages + brain on Cloudflare Workers.

- **تجربة حيّة / Live demo:** https://your-user.github.io/pharos/
- **تطبيق أندرويد / Android APK:** https://github.com/your-user/pharos-app/releases/latest
- **الترخيص / License:** MIT

## المميزات / Features

- شات عربي RTL بخط Cairo، PWA يتثبت على الموبايل / Arabic RTL chat, installable PWA.
- وكيل مش شات: خطة ثم أدوات ثم إجابة نهائية، مع عرض الخطوات.
- أدوات: بحث ويب، قراءة صفحات، تنفيذ كود (Judge0)، توليد صور (Pollinations)، نشر مواقع على GitHub Pages.
- إدخال ملفات: صورة/PDF/صوت/فيديو عبر Gemini multimodal.
- تسجيل صوت من الشات: زرار 🎙 (MediaRecorder) يبعت التسجيل للتفريغ والرد. لو الميكروفون مش متاح بيقولك ترفع ملف من 📎.
- Voice input: the 🎙 button records with MediaRecorder and sends the clip for transcription; when no mic is available it points you to 📎 upload.
- إخراج ملفات: PDF (طباعة)، Excel (SheetJS)، PowerPoint (PptxGenJS) من المتصفح.
- تعدد مزودين مع fallback: Gemini ثم Groq ثم Mistral ثم OpenRouter.
- BYOK: أي زائر يقدر يحط مفتاحه المجاني (بيتخزن في متصفحه بس).
- وضع عام افتراضي + وضع شخصي بكود وصول (الذاكرة على السيرفر فقط).

## التشغيل الذاتي / Self-hosting

### 1) الواجهة
ارفع ملفات الجذر على ريبو GitHub وفعّل Pages، وفي app.js غيّر:
`const API = 'https://<your-worker>.workers.dev';`

### 2) العقل (Cloudflare Worker)
```
npm i -g wrangler
wrangler login
wrangler deploy worker/worker.js --name khadimy-agent
```
ثم الأسرار (شوف .env.example):
```
wrangler secret put GEMINI_API_KEY
wrangler secret put GROQ_API_KEY
wrangler secret put GH_TOKEN
wrangler secret put MEMORY_PROFILE
wrangler secret put ACCESS_CODE_HASH
```

### 3) كود الوضع الشخصي
```
printf 'your-code' | sha256sum
```
حط الـ hash في ACCESS_CODE_HASH، وبعدها أي حد عنده الكود يفتح الوضع الشخصي من الإعدادات.

## الخصوصية
- مفيش أي مفتاح ولا باسورد في الواجهة أو الريبو.
- الذاكرة الشخصية على السيرفر بس.
- الوضع العام مبيستخدمش أي بيانات شخصية.

## الترخيص
MIT — شوف LICENSE.

## واجهة المحادثة
- زرار 📷 في الشريط السفلي يفتح الكاميرا (capture=environment) ويبعت الصورة على طول بعد معاينة ثانيتين مع إمكانية الإلغاء.
- 📎 لرفع ملف مع معاينة (صورة مصغّرة أو اسم الملف) وزرار إلغاء قبل الإرسال.
- سحب وإفلات الملفات على الكمبيوتر.
- زرار الإرسال بيظهر بس لما يكون فيه نص أو ملف، ومربع الكتابة بيكبر مع النص.
