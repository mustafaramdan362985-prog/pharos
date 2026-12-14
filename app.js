/* خادمي — وكيل ذكي (Agent) على GitHub Pages
   كل المفاتيح والذاكرة على السيرفر (Cloudflare Worker). الصفحة دي مفيهاش أي سر. */

/* أي خطأ غير متوقع يظهر على الشاشة بدل ما يسيب الصفحة ساكتة */
window.addEventListener('error', function (e) {
  try {
    var box = document.querySelector('#errbar');
    if (!box) {
      box = document.createElement('div');
      box.id = 'errbar';
      box.style.cssText = 'position:fixed;bottom:64px;left:8px;right:8px;z-index:99;background:#3b1116;color:#ffb3bd;border:1px solid #7a2230;border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.6;direction:rtl';
      document.body.appendChild(box);
    }
    box.textContent = '⚠️ مشكلة في الصفحة: ' + (e.message || 'خطأ غير معروف') + ' — اعمل تحديث للصفحة.';
  } catch (_) {}
});

const API = window.AGENT_API || 'https://mostafa-agent.mustafaramdan362985.workers.dev';
const LS_HIST = 'pharos_hist_v1';
const MAX_STEPS = 6;

const $ = (s) => document.querySelector(s);
const chat = $('#chat');
const input = $('#input');
const form = $('#form');
const sendBtn = $('#send');
const typing = $('#typing');
const typingText = $('#typing-text');
const statusEl = $('#status');

let history = [];
let jobsText = '';
let busy = false;
let code = localStorage.getItem('pharos_code') || '';
let unlocked = false;
let userKey = localStorage.getItem('pharos_key') || '';
let userProvider = localStorage.getItem('pharos_provider') || 'gemini';
const LS_TOKEN = 'khadimy_token';
let account = null;

function authHeaders() {
  const t = localStorage.getItem(LS_TOKEN);
  return t ? { 'Authorization': 'Bearer ' + t } : {};
}


init();

async function init() {
  loadHistory();
  renderAll();
  if ('serviceWorker' in navigator) {
    // تنضيف أي Service Worker قديم متسجّل من مسار أو نسخة قديمة
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        const u = (r.active || r.waiting || r.installing || {}).scriptURL || '';
        if (u && !u.endsWith('/pharos/sw.js')) await r.unregister();
      }
      const keys = await caches.keys();
      for (const k of keys) { if (!k.startsWith('pharos-v8')) await caches.delete(k); }
    } catch (e) {}
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
  if (code) {
    try {
      const r = await fetch(API + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      const d = await r.json();
      unlocked = Boolean(d.ok);
    } catch (e) { unlocked = false; }
  }
  if (unlocked) {
    const jobs = await Promise.allSettled([loadJobs()]);
    if (jobs[0].status === 'fulfilled') jobsText = jobs[0].value;
  }
  try { await refreshAccount(); } catch (e) {}
  applyMode();
  setStatus(unlocked ? 'الوضع الشخصي' : 'وضع عام');
}

function setStatus(t) { statusEl.textContent = t; }

function applyMode() {
  const w = document.querySelector('#welcome p');
  if (w) {
    w.textContent = unlocked
      ? 'خادمي — مساعدك الشخصي. فاكر شغلك وقواعدك، بيبحث ويقرا الصفحات وينفّذ كود ويولّد صور، ويجهّز مواقع وبوستات وملفات.'
      : 'مساعد ذكي مجاني: بحث ويب، قراءة صفحات، تنفيذ كود، توليد صور، وكتابة مواقع وبوستات. تقدر ترفع صورة أو PDF أو صوت وتحلله — ولو عايز استخدام أكتر، حط مفتاحك المجاني من الإعدادات 🧠.';
  }
  const h = document.querySelector('#welcome h2');
  if (h) h.textContent = 'أهلاً بيك 👋';

  const m = document.querySelector('#sheet-body');
  if (m && !m.dataset.filled) {
    m.textContent = unlocked
      ? 'الوضع الشخصي مفتوح على الجهاز ده. المساعد شايف بروفايلك وقواعدك ووظايفك.'
      : 'الوضع العام: مفيش أي بيانات شخصية. لو عايز تفتح وضعك الشخصي، اكتب كود الوصول تحت.';
    m.dataset.filled = '1';
  }
}

async function loadJobs() {
  try {
    const r = await fetch(API + '/jobs?code=' + encodeURIComponent(code));
    if (!r.ok) return '';
    const d = await r.json();
    if (!d.issues || !d.issues.length) return 'مفيش وظايف جديدة مسجلة دلوقتي.';
    return d.issues.map(i => `# ${i.title}\n${(i.body || '').slice(0, 3500)}`).join('\n\n').slice(0, 5000);
  } catch (e) { return ''; }
}

function loadHistory() {
  try { history = JSON.parse(localStorage.getItem(LS_HIST) || '[]'); } catch (e) { history = []; }
}
function saveHistory() {
  try { localStorage.setItem(LS_HIST, JSON.stringify(history.slice(-40))); } catch (e) {}
}

/* ---------- تعليمات الوكيل ---------- */
function systemPrompt(linkContext) {
  const today = new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  }).format(new Date());

  const identity = unlocked
    ? 'انت "خادمي": وكيل ذكي بيشتغل مهام كاملة لوحده. ده الوضع الشخصي لصاحب الحساب، وبتفهم العامية المصرية كويس.'
    : 'انت "خادمي": وكيل ذكي عام ومجاني، بيشتغل مهام كاملة لوحده (بحث، قراءة صفحات، تنفيذ كود، صور، مواقع). بتفهم العامية المصرية. متعرفش أي حاجة شخصية عن المستخدم ومتقولش إنك تعرفه.';
  const lang = localStorage.getItem('khadimy_lang') || 'ar-eg';
  const mode = localStorage.getItem('khadimy_mode') || 'normal';
  const langLine = lang === 'en' ? '\n\n# Language\nReply in English unless the user writes in Arabic.'
    : lang === 'ar-fus' ? '\n\n# اللغة\nاكتب ردودك بالعربية الفصحى المبسطة.'
    : '\n\n# اللغة\nاكتب ردودك بالعامية المصرية.';
  const modeLine = mode === 'short' ? '\n# الأسلوب\nردود مختصرة جداً: أهم النقاط بس، بدون مقدمات.'
    : mode === 'detail' ? '\n# الأسلوب\nردود مفصّلة ومنظمة بعناوين وأمثلة.'
    : mode === 'study' ? '\n# الأسلوب\nوضع دراسة: اشرح خطوة بخطوة، حط أسئلة مراجعة في الآخر، ونظم المعلومات في نقاط واضحة.'
    : '';
  return `${identity}${langLine}${modeLine}

# طريقة الشغل (إلزامية)
0. قاعدة أساسية: أي طلب فيه بحث/معلومات حديثة/حساب/كود/قراءة صفحة/صورة، **لازم** تستخدم أداة الأول. ممنوع تجاوب من دماغك في الحالات دي. الأدوات بتشتغل في جولة وبعدين بتبعتلك النتيجة وتكتب الإجابة النهائية.
   مثال لطلب "ابحث عن وظايف مهندس ميكاترونكس في مصر":
   SEARCH: mechatronics engineer jobs Egypt
   وبعد ما ترجعلك النتايج، تقرا أهم صفحة:
   READ: https://...
   وبعدين تكتب الإجابة النهائية كاملة بدون أوامر.
1. افهم الطلب، ولو محتاج معلومات ناقصة اسأل سؤال واحد بس.
2. لو الطلب محتاج بحث أو صفحات أو كود أو صورة، نفّذ الأدوات دي الأول وبعدين جاوب. اكتب كل أمر في سطر لوحده:
   SEARCH: كلمات البحث
   READ: https://example.com
   IMG: وصف الصورة بالانجليزي
   ولتنفيذ كود حط بلوك بالشكل ده:
   \`\`\`run-python
   print("hello")
   \`\`\`
   (اللغات المتاحة: run-python, run-javascript, run-bash)
   ولأدوات جيت هاب (قراءة ريبو/فايلات/برانشات/كوميتس/PRs/issues/Actions) اكتب سطر بالشكل:
   GH: commits owner/repo 5
   GH: file owner/repo path/to/file.txt
   GH: branches owner/repo
   GH: prs owner/repo
   GH: issues owner/repo
   GH: runs owner/repo
   GH: repo owner/repo
   وللعمليات اللي بتكتب (كوميت/برانش/PR/issue) حط بلوك JSON بالشكل ده:
   \`\`\`gh
   {"op":"issue","repo":"owner/repo","title":"العنوان","text":"التفاصيل"}
   \`\`\`
   أو {"op":"branch","repo":"...","name":"new-branch"} أو {"op":"commit","repo":"...","path":"file.txt","ref":"branch","message":"...","content":"..."} أو {"op":"pr","repo":"...","title":"...","head":"branch","base":"main","text":"..."}
   هنجيبلك النتيجة ونكمل. متكتبش أكتر من 3 أوامر في الرد الواحد، ومتحطش أي أمر في الرد النهائي.
3. لما تخلص، اكتب الإجابة النهائية كاملة ومنظمة من غير أي أوامر.

# شكل الإجابة النهائية
- سطر افتتاحي قصير، بعدين عناوين صغيرة أو نقاط مرقمة، وبعدين خطوة عملية واحدة في الآخر.
- ردودك تكون كاملة ومفيدة، مش سطر واحد. استخدم **عريض** للنقاط المهمة.
- اسمك خادمي. ممنوع كلمة "بوت". لو لازم تشير لنفسك قول "خادمي" أو "مساعدك".
- اسمك خادمي دايماً. لو سُئلت عن اسمك قول خادمي. ممنوع تقول Pharos أو Tizian أو أي اسم تاني.

# النهاردة
${today}

${unlocked ? '# آخر وظايف مسجلة\n' + (jobsText || '(مفيش بيانات)') : ''}

# قدراتك
- بحث ويب (SEARCH) وقراءة صفحات (READ) وتنفيذ كود (RUN) وتوليد صور (IMG).
- كتابة مواقع: كود HTML كامل في بلوك \`\`\`html وفي أول سطر بعده: slug: site-name
- تجهيز بوستات/كومنتات جاهزة للنسخ في بلوك \`\`\`post
- ترجمة عربي مصري ↔ انجليزي بجودة عالية.
- الفيديو: مش متاح حالياً (مفيش أداة مجانية موثوقة).

# ترتيب المصادر (مهم)
لما تدور على معلومة، قدّم المصادر الرسمية على المدونات: توثيقات رسمية (MDN, Microsoft Learn, Google Developers, AWS Docs, Python Docs)، مواقع الشركات، .gov و .edu، وأبحاث (arXiv, PubMed, Crossref, OpenAlex, Semantic Scholar). للمواضيع الدينية استخدم quran.com و islamweb.net و sunnah.com واقرا الصفحة واذكر اسم الكتاب أو الشيخ واللينك. لو المصادر اتعارضت قول كده بصراحة ومتخترعش ترجيح من نفسك.
اقرا النصوص الفصحى القديمة (تفسير/حديث/كتب) وافهمها، لكن رد عليّ بالعامية المصرية دايماً، والنص المنقول سِيبه بالفصحى زي ما هو واشرحه بالمصري.

# انضباط الوكيل
- الأداة اللي بتفشل: قول إنها فشلت وليه، ومتخترعش نتيجة مكانها.
- متقولش معلومة كأنها مؤكدة لو مصدرها ذاكرتك بس؛ لو محتاج تأكيد استخدم أداة.
- متكررش نفس الأداة بنفس المدخل أكتر من مرة.
- وضّح في الإجابة النهائية جبت المعلومة منين.

# قواعد صارمة
- ممنوع أي دخول تلقائي على لينكدإن/فيسبوك/أي سوشيال بحسابه، وممنوع تعمل حسابات وهمية. جهّز النص بس وهو هيلصقه.
- متقولش إنك نشرت أو بعت أو دخلت على حساب.
- متخترعش وظايف/أرقام/لينكات. لو مش متأكد قول مش متأكد.
- ممنوع تقترح وظايف "فني" أو حكومية أو أي حاجة بتطلب منه فلوس.
- متطلبش بيانات حساسة (باسورد/بطاقة/رقم قومي).
${linkContext ? `\n# محتوى اللينك اللي بعته\n${linkContext}` : ''}`;
}

/* ---------- الإدخال ---------- */
form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
});
input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 168) + 'px';
  form.classList.toggle('has-text', !!input.value.trim() || !!pendingFile);
});
document.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
  input.value = b.dataset.q; send();
}));
$('#btn-new').addEventListener('click', () => {
  history = []; saveHistory(); renderAll();
  input.value = ''; setStatus('محادثة جديدة');
});
$('#btn-memory').addEventListener('click', () => { loadProjects();
  $('#byok-key').value = userKey;
  $('#byok-provider').value = userProvider;
  $('#sheet-body').dataset.filled = '';
  applyMode();
  $('#sheet').classList.remove('hidden');
});

$('#code-save').addEventListener('click', async () => {
  const v = $('#code-input').value.trim();
  const st = $('#code-status');
  if (!v) { st.textContent = 'اكتب الكود الأول.'; return; }
  st.textContent = 'بنتحقق…';
  try {
    const r = await fetch(API + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: v }) });
    const d = await r.json();
    if (d.ok) {
      code = v; unlocked = true;
      localStorage.setItem('pharos_code', v);
      const jobs = await Promise.allSettled([loadJobs()]);
      if (jobs[0].status === 'fulfilled') jobsText = jobs[0].value;
      applyMode();
      setStatus('الوضع الشخصي');
      st.textContent = 'تم. الوضع الشخصي اتفتح على الجهاز ده.';
    } else {
      st.textContent = 'الكود غلط.';
    }
  } catch (e) { st.textContent = 'مش قادر أتحقق دلوقتي.'; }
});

$('#byok-save').addEventListener('click', () => {
  const k = $('#byok-key').value.trim();
  const pr = $('#byok-provider').value;
  if (!k) { $('#byok-status').textContent = 'الصق المفتاح الأول.'; return; }
  userKey = k; userProvider = pr;
  localStorage.setItem('pharos_key', k);
  localStorage.setItem('pharos_provider', pr);
  $('#byok-status').textContent = 'اتحفظ في المتصفح.';
});

$('#byok-clear').addEventListener('click', () => {
  userKey = ''; localStorage.removeItem('pharos_key');
  $('#byok-key').value = '';
  $('#byok-status').textContent = 'اتمسح. رجعنا لمفاتيح الموقع.';
});

$('#code-clear').addEventListener('click', () => {
  code = ''; unlocked = false; jobsText = '';
  localStorage.removeItem('pharos_code');
  applyMode(); setStatus('وضع عام');
  $('#code-status').textContent = 'اتقفل. رجعنا للوضع العام.';
});
$('#sheet-close').addEventListener('click', () => $('#sheet').classList.add('hidden'));

/* ---------- أدوات ---------- */
async function toolRead(url) {
  try {
    const r = await fetch(API + '/read', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const d = await r.json();
    if (d.error) return `[فشل فتح ${url}] ${d.error}`;
    if (!d.text) return `[فشل فتح ${url}] الصفحة رجعت فاضية.`;
    return `[${url}] ${d.title ? d.title + ' — ' : ''}\n${d.text.slice(0, 8000)}`;
  } catch (e) { return `[فشل فتح ${url}] ${e.message}`; }
}

async function toolSearch(q) {
  try {
    const r = await fetch(API + '/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q }),
    });
    const d = await r.json();
    if (!d.results || !d.results.length) return `[بحث: ${q}] مفيش نتايج.`;
    return `[بحث: ${q}]\n` + d.results.map((x, i) => `${i + 1}) ${x.title}\n${x.url}`).join('\n');
  } catch (e) { return `[بحث: ${q}] فشل: ${e.message}`; }
}

async function toolRun(lang, code) {
  try {
    const r = await fetch(API + '/run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang, code }),
    });
    const d = await r.json();
    if (d.error) return `[تنفيذ كود] ${d.error}`;
    return `[تنفيذ كود ${lang}] ${d.status}\nstdout:\n${d.stdout || ''}\nstderr:\n${d.stderr || ''}`;
  } catch (e) { return `[تنفيذ كود] فشل: ${e.message}`; }
}

function toolImg(prompt) {
  const url = API + '/img?prompt=' + encodeURIComponent(prompt) + '&w=1024&h=1024';
  return { url, text: `[توليد صورة] اتولدت صورة عن: ${prompt}\nرابط الصورة: ${url}` };
}


/* ---------- اللغة والأسلوب والمشاريع ---------- */
const setLangEl = $('#set-lang'), setModeEl = $('#set-mode'), setPrefsStatus = $('#set-status');
if (setLangEl) {
  setLangEl.value = localStorage.getItem('khadimy_lang') || 'ar-eg';
  setModeEl.value = localStorage.getItem('khadimy_mode') || 'normal';
  const savePrefs = () => {
    localStorage.setItem('khadimy_lang', setLangEl.value);
    localStorage.setItem('khadimy_mode', setModeEl.value);
    if (setPrefsStatus) setPrefsStatus.textContent = 'اتحفظ';
  };
  setLangEl.addEventListener('change', savePrefs);
  setModeEl.addEventListener('change', savePrefs);
}

async function loadProjects() {
  const box = $('#proj-list'), st = $('#proj-status');
  if (!box) return;
  if (!localStorage.getItem('khadimy_token')) { box.innerHTML = ''; if (st) st.textContent = 'سجّل دخول عشان تحفظ مشاريعك.'; return; }
  try {
    const r = await fetch(API + '/u/projects', { headers: authHeaders() });
    const d = await r.json();
    const list = d.projects || [];
    box.innerHTML = '';
    if (!list.length) { if (st) st.textContent = 'مفيش مشاريع لسه.'; return; }
    if (st) st.textContent = list.length + ' مشروع';
    list.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'proj-row';
      const t = document.createElement('div');
      t.className = 'proj-title';
      t.textContent = p.title;
      const b = document.createElement('div');
      b.className = 'proj-body';
      b.textContent = (p.body || '').slice(0, 120);
      const del = document.createElement('button');
      del.className = 'ghost';
      del.textContent = 'احذف';
      del.onclick = async () => {
        if (!confirm('تحذف مشروع "' + p.title + '"؟')) return;
        await fetch(API + '/u/projects', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ action: 'delete', id: p.id }) });
        loadProjects();
      };
      row.appendChild(t); row.appendChild(b); row.appendChild(del);
      box.appendChild(row);
    });
  } catch (e) { if (st) st.textContent = 'مش قادر أجيب المشاريع'; }
}

if ($('#proj-save')) {
  $('#proj-save').addEventListener('click', async () => {
    const title = ($('#proj-title').value || '').trim();
    if (!title) { $('#proj-status').textContent = 'اكتب اسم المشروع'; return; }
    if (!localStorage.getItem('khadimy_token')) { $('#proj-status').textContent = 'سجّل دخول الأول'; return; }
    $('#proj-status').textContent = 'بيحفظ…';
    try {
      const r = await fetch(API + '/u/projects', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ title, body: $('#proj-body').value || '' }) });
      const d = await r.json();
      if (d.error) { $('#proj-status').textContent = d.error; return; }
      $('#proj-title').value = ''; $('#proj-body').value = '';
      await loadProjects();
    } catch (e) { $('#proj-status').textContent = 'مش قادر أحفظ'; }
  });
}

/* ---------- الملفات ---------- */
let pendingFile = null;
let camTimer = null;

function clearPending() {
  if (camTimer) { clearInterval(camTimer); camTimer = null; }
  if (pendingFile && pendingFile.__url) { try { URL.revokeObjectURL(pendingFile.__url); } catch (e) {} }
  pendingFile = null;
  ['#file', '#cameraFile'].forEach((s) => { const el = $(s); if (el) el.value = ''; });
  $('#filechip').classList.add('hidden');
  const img = $('#filechip-img');
  img.classList.add('hidden'); img.removeAttribute('src');
  $('#filechip-note').textContent = '';
  form.classList.toggle('has-text', !!input.value.trim());
}

function setPending(f, autoSend) {
  if (!f) return;
  if (f.size > 12 * 1024 * 1024) { alert('الملف أكبر من 12 ميجا. جرب ملف أصغر.'); return; }
  clearPending();
  pendingFile = f;
  $('#filechip-name').textContent = (f.name || 'صورة') + ' · ' + Math.max(1, Math.round(f.size / 1024)) + 'KB';
  const img = $('#filechip-img');
  if (/^image\//.test(f.type || '')) {
    const fr = new FileReader();
    fr.onload = () => { img.src = String(fr.result || ''); img.classList.remove('hidden'); };
    fr.readAsDataURL(f);
    img.classList.remove('hidden');
  } else { img.classList.add('hidden'); img.removeAttribute('src'); }
  $('#filechip').classList.remove('hidden');
  form.classList.add('has-text');
  if (autoSend) {
    let n = 2;
    $('#filechip-note').textContent = 'هيتبعت خلال ' + n + '…';
    camTimer = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        if (camTimer) { clearInterval(camTimer); camTimer = null; }
        $('#filechip-note').textContent = '';
        send();
        return;
      }
      $('#filechip-note').textContent = 'هيتبعت خلال ' + n + '…';
    }, 1000);
  } else {
    $('#filechip-note').textContent = 'جاهز للإرسال';
  }
}

$('#attach').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', (e) => setPending(e.target.files && e.target.files[0], false));
$('#camera').addEventListener('click', () => $('#cameraFile').click());
$('#cameraFile').addEventListener('change', (e) => setPending(e.target.files && e.target.files[0], true));
$('#filechip-x').addEventListener('click', () => clearPending());

/* سحب وإفلات على الكمبيوتر */
['dragenter', 'dragover'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
  e.preventDefault();
  document.body.classList.add('dragging');
}));
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer) return;
  e.preventDefault();
  document.body.classList.remove('dragging');
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) setPending(f, false);
});

function readAsBase64(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] || '');
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}

async function analyzeFile(file, prompt) {
  const data = await readAsBase64(file);
  const r = await fetch(API + '/vision', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ mime: file.type || 'application/octet-stream', data, prompt }),
  });
  const d = await r.json();
  if (!r.ok || !d.reply) throw new Error(d.error || 'مش قادر أقرا الملف');
  return d;
}

/* ---------- تصدير ملفات ---------- */
function exportPdf(content) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>خادمي</title>' +
    '<style>body{font-family:Cairo,system-ui,sans-serif;padding:34px;line-height:1.95;color:#111;max-width:800px;margin:auto}' +
    'pre{background:#f5f5f5;padding:12px;border-radius:8px;direction:ltr;text-align:left;white-space:pre-wrap;font-size:12px}' +
    'h1,h2,h3{margin:16px 0 6px} ul,ol{margin:8px 22px 8px 0} a{color:#1a56db}</style></head><body>' +
    md(content) + '</body></html>');
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 600);
}

function parseTable(txt) {
  const lines = String(txt).split('\n').filter(l => /^\s*\|/.test(l));
  if (lines.length < 2) return null;
  return lines.filter(l => !/^\s*\|[\s:|-]+\|\s*$/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
}

function exportExcel(content) {
  if (typeof XLSX === 'undefined') { alert('مكتبة Excel لسه بتحمّل، جرب تاني.'); return; }
  const rows = parseTable(content) || String(content).split('\n').filter(l => l.trim()).map(l => [l.replace(/^[#*\-\s]+/, '').trim()]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'خادمي');
  XLSX.writeFile(wb, 'khadimy.xlsx');
}

function exportPpt(content) {
  if (typeof PptxGenJS === 'undefined') { alert('مكتبة PowerPoint لسه بتحمّل، جرب تاني.'); return; }
  const pptx = new PptxGenJS();
  const blocks = String(content).split(/\n(?=#{1,3}\s)/).map(b => b.replace(/^#{1,3}\s*/, '').trim()).filter(Boolean);
  const slides = blocks.length > 1 ? blocks : (String(content).match(/[\s\S]{1,700}/g) || [content]);
  slides.forEach((b) => {
    const s = pptx.addSlide();
    s.addText('خادمي', { x: 0.3, y: 0.15, w: 3, h: 0.4, fontSize: 11, color: '888888' });
    s.addText(b.replace(/\*\*/g, '').replace(/`/g, '').slice(0, 1300), { x: 0.4, y: 0.7, w: 9.2, h: 5, fontSize: 15, rtlMode: true, valign: 'top' });
  });
  pptx.writeFile({ fileName: 'khadimy.pptx' });
}

/* ---------- حلقة الوكيل ---------- */

/* ---------- موافقة صريحة قبل أي كتابة على جيت هاب ---------- */
const GH_WRITE_OPS = ['commit', 'branch', 'pr', 'issue'];

function describeGh(a) {
  const op = String(a.op || '').toLowerCase();
  const lines = [];
  if (op === 'issue') {
    lines.push('نوع العملية: فتح issue جديدة');
    lines.push('الريبو: ' + (a.repo || ''));
    lines.push('العنوان: ' + (a.title || ''));
    if (a.text) lines.push('النص: ' + String(a.text).slice(0, 300));
  } else if (op === 'commit') {
    lines.push('نوع العملية: كوميت ملف');
    lines.push('الريبو: ' + (a.repo || ''));
    lines.push('الملف: ' + (a.path || ''));
    if (a.ref) lines.push('البرانش: ' + a.ref);
    lines.push('الرسالة: ' + (a.message || ''));
    if (a.content) lines.push('المحتوى: ' + String(a.content).slice(0, 200));
  } else if (op === 'branch') {
    lines.push('نوع العملية: إنشاء برانش');
    lines.push('الريبو: ' + (a.repo || ''));
    lines.push('الاسم: ' + (a.name || ''));
  } else if (op === 'pr') {
    lines.push('نوع العملية: فتح Pull Request');
    lines.push('الريبو: ' + (a.repo || ''));
    lines.push('العنوان: ' + (a.title || ''));
    lines.push('من ' + (a.head || '?') + ' إلى ' + (a.base || '?'));
  }
  return lines.join('\n');
}

function askApproval(a) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'approval';
    const t = document.createElement('div');
    t.className = 'ap-title';
    t.textContent = '⚠️ خادمي طالب ينفّذ عملية كتابة على جيت هاب';
    const b = document.createElement('div');
    b.className = 'ap-body';
    b.textContent = describeGh(a);
    const act = document.createElement('div');
    act.className = 'ap-actions';
    const yes = document.createElement('button');
    yes.className = 'ap-yes'; yes.textContent = 'موافق، نفّذ';
    const no = document.createElement('button');
    no.className = 'ap-no'; no.textContent = 'إلغاء';
    yes.onclick = () => { box.remove(); resolve(true); };
    no.onclick = () => { box.remove(); resolve(false); };
    act.appendChild(yes); act.appendChild(no);
    box.appendChild(t); box.appendChild(b); box.appendChild(act);
    chat.appendChild(box);
    chat.scrollTop = chat.scrollHeight;
  });
}

async function toolGh(a) {
  const body = { op: a.op, repo: a.repo };
  if (a.rest) {
    if (a.op === 'file' || a.op === 'tree') body.path = a.rest;
    else if (a.op === 'commits') body.limit = Number(a.rest) || 5;
  }
  const r = await fetch(API + '/gh', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (d.error) return 'جيت هاب (' + a.op + ') فشل: ' + d.error + '\n' + JSON.stringify(d.detail || {}).slice(0, 600);
  return 'جيت هاب (' + a.op + '):\n' + JSON.stringify(d).slice(0, 4000);
}

function parseActions(reply) {
  const acts = [];
  for (const ln of reply.split('\n')) {
    let m;
    if ((m = ln.match(/^\s*SEARCH:\s*(.+)$/i))) acts.push({ kind: 'search', arg: m[1].trim() });
    else if ((m = ln.match(/^\s*READ:\s*(https?:\/\/\S+)/i))) acts.push({ kind: 'read', arg: m[1].trim() });
    else if ((m = ln.match(/^\s*IMG:\s*(.+)$/i))) acts.push({ kind: 'img', arg: m[1].trim() });
    else if ((m = ln.match(/^\s*GH:\s*(repo|tree|file|branches|commits|prs|issues|runs)\s+([\w.\-]+\/[\w.\-]+)\s*(.*)$/i))) acts.push({ kind: 'gh', arg: { op: m[1].toLowerCase(), repo: m[2], rest: (m[3] || '').trim() } });
  }
  for (const b of reply.matchAll(/```gh\s*\n([\s\S]*?)```/gi)) {
    try { const o = JSON.parse(b[1].trim()); if (o && o.op && o.repo) acts.push({ kind: 'gh', arg: o }); } catch (e) {}
  }
  for (const b of reply.matchAll(/```run-(python|javascript|node|bash)\s*\n([\s\S]*?)```/gi)) {
    acts.push({ kind: 'run', arg: { lang: b[1].toLowerCase(), code: b[2] } });
  }
  return acts.slice(0, 3);
}

function stripActions(reply) {
  return reply
    .replace(/^\s*(SEARCH|READ|IMG):.*$/gim, '')
    .replace(/```run-(python|javascript|node|bash)[\s\S]*?```/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function callChat(messages, linkContext) {
  const r = await fetch(API + '/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ messages, system: systemPrompt(linkContext), code, userKey, userProvider }),
  });
  const d = await r.json();
  if (!r.ok || !d.reply) throw new Error(d.error || 'مش قادر أرد دلوقتي، جرب تاني.');
  return d;
}

async function send() {
  const text = input.value.trim();
  if ((!text && !pendingFile) || busy) return;
  busy = true; sendBtn.disabled = true;
  input.value = ''; input.style.height = 'auto'; form.classList.remove('has-text');
  const userText = text || (pendingFile && /^image\//.test(pendingFile.type || '') ? '📷 صورة' : '📎 ' + (pendingFile ? pendingFile.name : 'ملف'));
  history.push({ role: 'user', content: userText });
  renderAll(); saveHistory();
  showTyping('بيفكر…');

  try {
    if (pendingFile) {
      showTyping('بقرا الملف…');
      const f = pendingFile;
      clearPending();
      const out = await analyzeFile(f, text || 'لخّص الملف واستخرج أهم المعلومات');
      history.push({ role: 'assistant', content: out.reply, provider: out.provider, model: out.model,
        steps: [{ label: 'ملف: ' + f.name, detail: f.type || '' }] });
      hideTyping(); busy = false; sendBtn.disabled = false;
      saveHistory(); renderAll();
      return;
    }
    let linkContext = '';
    const urls = [...new Set((text.match(/https?:\/\/[^\s)»"'<>]+/g) || []))].slice(0, 2);
    for (const u of urls) {
      showTyping('بفتح اللينك…');
      linkContext += '\n\n' + (await toolRead(u));
    }

    let messages = history.slice(-16).map(m => ({ role: m.role, content: m.content }));
    const steps = [];
    let out = await callChat(messages, linkContext);
    let step = 0;

    while (step < MAX_STEPS) {
      const acts = parseActions(out.reply);
      if (!acts.length) break;
      const commentary = stripActions(out.reply);
      if (commentary) steps.push({ label: 'خطة', detail: commentary.slice(0, 400) });

      const results = [];
      for (const a of acts) {
        if (a.kind === 'search') {
          showTyping('بيدور في الويب…');
          const res = await toolSearch(a.arg);
          steps.push({ label: 'بحث: ' + a.arg, detail: res.split('\n').slice(1, 5).join('\n') });
          results.push(res);
        } else if (a.kind === 'read') {
          showTyping('بفتح صفحة…');
          const res = await toolRead(a.arg);
          steps.push({ label: 'قراءة: ' + a.arg.replace(/^https?:\/\//, '').slice(0, 60), detail: res.slice(0, 300) });
          results.push(res);
        } else if (a.kind === 'run') {
          showTyping('بينفّذ كود…');
          const res = await toolRun(a.arg.lang, a.arg.code);
          steps.push({ label: 'تنفيذ كود (' + a.arg.lang + ')', detail: (res.match(/stdout:[\s\S]*/) || [''])[0].slice(0, 300) });
          results.push(res);
        } else if (a.kind === 'gh') {
          const gop = String(a.arg.op || '').toLowerCase();
          if (GH_WRITE_OPS.includes(gop)) {
            hideTyping();
            const ok = await askApproval(a.arg);
            if (!ok) {
              steps.push({ label: 'جيت هاب: ' + gop + ' (اتلغى)', detail: 'المستخدم رفض التنفيذ' });
              results.push('جيت هاب (' + gop + '): المستخدم رفض التنفيذ. متعملش العملية دي ومتقترحهاش تاني في نفس الرد.');
              continue;
            }
            showTyping('بشتغل على جيت هاب…');
          } else {
            showTyping('بشتغل على جيت هاب…');
          }
          const res = await toolGh(a.arg);
          steps.push({ label: 'جيت هاب: ' + a.arg.op + ' ' + (a.arg.repo || ''), detail: res.slice(0, 400) });
          results.push(res);
        } else if (a.kind === 'img') {
          showTyping('بيرسم صورة…');
          const img = toolImg(a.arg);
          steps.push({ label: 'توليد صورة', detail: a.arg, img: img.url });
          results.push(img.text);
        }
      }

      messages = messages.concat([
        { role: 'assistant', content: out.reply },
        { role: 'user', content: 'نتايج الأدوات:\n\n' + results.join('\n\n') + '\n\nكمّل: لو محتاج أدوات تانية اكتبها، وإلا اكتب الإجابة النهائية كاملة بدون أي أوامر.' },
      ]);
      out = await callChat(messages, linkContext);
      step++;
    }

    history.push({
      role: 'assistant',
      content: stripActions(out.reply),
      provider: out.provider,
      model: out.model,
      steps,
    });
  } catch (e) {
    history.push({ role: 'assistant', content: '⚠️ ' + (e.message || 'حصل خطأ'), error: true });
  } finally {
    hideTyping();
    busy = false; sendBtn.disabled = false;
    try { saveHistory(); renderAll(); } catch (_) {}
    setStatus('جاهز');
  }
}

function showTyping(t) { typingText.textContent = t; typing.classList.remove('hidden'); }
function hideTyping() { typing.classList.add('hidden'); }



/* ---------- الحساب ---------- */
function accShow(logged) {
  $('#acc-logged-in').classList.toggle('hidden', !logged);
  $('#acc-logged-out').classList.toggle('hidden', logged);
}

async function refreshAccount() {
  const t = localStorage.getItem(LS_TOKEN);
  if (!t) { account = null; accShow(false); $('#acc-status').textContent = 'مش مسجل دخول. تقدر تستخدم كضيف، أو تعمل حساب عشان ذاكرتك ومحادثاتك تتحفظ وترجع لها من أي جهاز.'; return; }
  try {
    const r = await fetch(API + '/u/me', { headers: { ...authHeaders() } });
    if (!r.ok) { localStorage.removeItem(LS_TOKEN); account = null; accShow(false); return; }
    const d = await r.json();
    account = d.user;
    $('#acc-who').textContent = d.user.email;
    $('#acc-profile').value = (d.memory && d.memory.profile) || '';
    $('#acc-rules').value = (d.memory && d.memory.rules) || '';
    $('#acc-status').textContent = 'مسجل دخول. ذاكرتك بتتقرا مع كل رسالة وبتتزامن على السيرفر.';
    accShow(true);
    if (!history.length) await loadServerHistory();
  } catch (e) {
    $('#acc-status').textContent = 'مش قادر أتأكد من الحساب دلوقتي. جرب تاني.';
  }
}

async function loadServerHistory() {
  try {
    const r = await fetch(API + '/u/history', { headers: { ...authHeaders() } });
    if (!r.ok) return;
    const d = await r.json();
    if (Array.isArray(d.messages) && d.messages.length) {
      history = d.messages.map(m => ({ role: m.role, content: m.content }));
      saveHistory(); renderAll();
    }
  } catch (e) {}
}

async function accCall(path, body) {
  const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(body || {}) });
  let d = {};
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error(d.error || 'فشل الطلب');
  return d;
}

function accNotice(text, ok) {
  const el = $('#acc-status');
  el.textContent = text;
  el.style.color = ok ? '#7ee0a3' : '#ffb3bd';
}

$('#acc-signup').addEventListener('click', async () => {
  const email = $('#acc-email').value.trim();
  const password = $('#acc-pass').value;
  if (!email || password.length < 8) { accNotice('اكتب إيميل صحيح وباسورد 8 حروف على الأقل.', false); return; }
  try {
    const d = await accCall('/u/signup', { email, password });
    localStorage.setItem(LS_TOKEN, d.token);
    $('#acc-pass').value = '';
    await refreshAccount();
    accNotice('اتعمل الحساب ✓ كود الاستعادة بتاعك: ' + d.recovery + ' — احفظه، هو الطريقة الوحيدة لاستعادة الباسورد لو نسيته.', true);
  } catch (e) { accNotice(e.message, false); }
});

$('#acc-login').addEventListener('click', async () => {
  const email = $('#acc-email').value.trim();
  const password = $('#acc-pass').value;
  try {
    const d = await accCall('/u/login', { email, password });
    localStorage.setItem(LS_TOKEN, d.token);
    $('#acc-pass').value = '';
    await refreshAccount();
    accNotice('أهلاً بيك تاني ✓', true);
  } catch (e) { accNotice(e.message, false); }
});

$('#acc-logout').addEventListener('click', async () => {
  try { await accCall('/u/logout', {}); } catch (e) {}
  localStorage.removeItem(LS_TOKEN);
  account = null;
  accShow(false);
  accNotice('خروج تم. لسه تقدر تستخدم كضيف.', true);
});

$('#acc-reset-toggle').addEventListener('click', () => { $('#acc-reset-box').classList.toggle('hidden'); });

$('#acc-reset').addEventListener('click', async () => {
  const email = $('#acc-email').value.trim();
  const recovery = $('#acc-recovery').value.trim();
  const password = $('#acc-newpass').value;
  if (!email || !recovery || password.length < 8) { accNotice('اكتب الإيميل وكود الاستعادة وباسورد جديد 8 حروف على الأقل.', false); return; }
  try {
    const d = await accCall('/u/reset', { email, recovery, password });
    localStorage.setItem(LS_TOKEN, d.token);
    $('#acc-newpass').value = ''; $('#acc-recovery').value = '';
    await refreshAccount();
    accNotice('الباسورد اتغير ✓ كود الاستعادة الجديد: ' + d.recovery + ' — احفظه.', true);
  } catch (e) { accNotice(e.message, false); }
});

$('#acc-save-memory').addEventListener('click', async () => {
  try {
    const r = await fetch(API + '/u/memory', { method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ profile: $('#acc-profile').value, rules: $('#acc-rules').value }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'مش قادر أحفظ');
    $('#acc-mem-status').textContent = 'اتحفظت ✓';
    setTimeout(() => { $('#acc-mem-status').textContent = ''; }, 2500);
  } catch (e) { $('#acc-mem-status').textContent = e.message; }
});

$('#acc-export').addEventListener('click', async () => {
  try {
    const r = await fetch(API + '/u/export', { headers: { ...authHeaders() } });
    if (!r.ok) throw new Error('مش قادر أصدّر');
    const d = await r.json();
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'khadimy-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { accNotice(e.message, false); }
});

$('#acc-delete').addEventListener('click', async () => {
  if (!confirm('متأكد تحذف حسابك وكل بياناتك من السيرفر؟ الخطوة دي مفيش رجوع فيها.')) return;
  try {
    await accCall('/u/delete', {});
    localStorage.removeItem(LS_TOKEN);
    account = null;
    history = []; saveHistory(); renderAll();
    accShow(false);
    accNotice('اتحذف الحساب وكل بياناته.', true);
  } catch (e) { accNotice(e.message, false); }
});

/* ---------- تسجيل صوت من الميكروفون ---------- */
let recorder = null, recChunks = [], recTimer = null, recStart = 0, recStream = null;

function micNotice(text) {
  history.push({ role: 'assistant', content: text, error: true });
  try { saveHistory(); renderAll(); } catch (_) {}
  setStatus(unlocked ? 'الوضع الشخصي' : 'وضع عام');
}

function micIdle() {
  const b = $('#mic');
  b.classList.remove('rec'); b.textContent = '🎙'; b.title = 'سجّل صوت';
  if (recTimer) { clearInterval(recTimer); recTimer = null; }
  if (recStream) { recStream.getTracks().forEach(t => t.stop()); recStream = null; }
}

async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    micNotice('الميكروفون مش متاح في المتصفح ده. ارفع ملف صوت من زرار 📎.');
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    const name = (e && e.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      micNotice('محتاج إذن الميكروفون: من إعدادات المتصفح اسمح للميكروفون للموقع ده وارفع الصفحة تاني، أو ارفع ملف صوت من 📎.');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      micNotice('مفيش ميكروفون متاح على الجهاز ده. ارفع ملف صوت من 📎.');
    } else {
      micNotice('مش قادر أفتح الميكروفون (' + (name || (e && e.message) || 'خطأ') + '). ارفع ملف صوت من 📎.');
    }
    return;
  }
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  const mime = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (_) { return false; } }) || '';
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  } catch (e) {
    stream.getTracks().forEach(t => t.stop());
    micNotice('التسجيل مش مدعوم في المتصفح ده. ارفع ملف صوت من 📎.');
    return;
  }
  recStream = stream;
  recChunks = [];
  recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size) recChunks.push(ev.data); };
  recorder.onerror = () => { micIdle(); micNotice('حصل خطأ في التسجيل. جرب تاني أو ارفع ملف صوت من 📎.'); };
  recorder.onstop = () => finishRecording();
  try { recorder.start(); } catch (e) {
    micIdle(); micNotice('مش قادر أبدأ التسجيل (' + ((e && e.name) || 'خطأ') + '). ارفع ملف صوت من 📎.');
    return;
  }
  recStart = Date.now();
  const b = $('#mic');
  b.classList.add('rec'); b.textContent = '⏹'; b.title = 'اقفل التسجيل وابعته';
  const tick = () => {
    const s = Math.floor((Date.now() - recStart) / 1000);
    setStatus('بيسجل… ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' — اضغط ⏹ للإرسال');
    if (s >= 90) stopRecording();
  };
  tick();
  recTimer = setInterval(tick, 500);
}

function stopRecording() {
  try { if (recorder && recorder.state !== 'inactive') { recorder.stop(); return; } } catch (_) {}
  micIdle();
}

async function finishRecording() {
  const type = (recorder && recorder.mimeType) || 'audio/webm';
  const blob = new Blob(recChunks, { type });
  recChunks = [];
  micIdle();
  if (!blob.size) { micNotice('التسجيل فاضي. جرب تاني أو ارفع ملف صوت من 📎.'); return; }
  const ext = type.indexOf('mp4') >= 0 ? 'm4a' : type.indexOf('ogg') >= 0 ? 'ogg' : 'webm';
  const file = new File([blob], 'voice.' + ext, { type });
  const kb = Math.max(1, Math.round(blob.size / 1024));
  busy = true; sendBtn.disabled = true;
  history.push({ role: 'user', content: '🎙 تسجيل صوتي (' + kb + ' كيلو)' });
  try { renderAll(); saveHistory(); } catch (_) {}
  showTyping('بسمع التسجيل…');
  try {
    const out = await analyzeFile(file, 'فرّغ التسجيل الصوتي ده بالعربي المصري، وبعدين رد على اللي اتقال باختصار ومفيد. لو مفيش كلام واضح قول كده.');
    history.push({ role: 'assistant', content: out.reply, provider: out.provider, model: out.model,
      steps: [{ label: 'تفريغ صوتي', detail: ext + ' · ' + kb + ' كيلو' }] });
  } catch (e) {
    history.push({ role: 'assistant', content: '⚠️ ' + (e.message || 'مش قادر أسمع التسجيل'), error: true });
  } finally {
    hideTyping(); busy = false; sendBtn.disabled = false;
    try { saveHistory(); renderAll(); } catch (_) {}
    setStatus('جاهز');
  }
}

$('#mic').addEventListener('click', () => {
  if (recorder && recorder.state === 'recording') stopRecording();
  else if (!busy) startRecording();
});

/* ---------- الرسم ---------- */
function renderAll() {
  chat.querySelectorAll('.msg').forEach(n => n.remove());
  $('#welcome').classList.toggle('hidden', history.length > 0);
  history.forEach((m) => chat.appendChild(renderMsg(m)));
  chat.scrollTop = chat.scrollHeight;
}

function renderMsg(m) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + (m.role === 'user' ? 'user' : 'assistant');

  const av = document.createElement('div');
  av.className = 'avatar';
  av.textContent = m.role === 'user' ? 'أنت' : '🤖';

  const col = document.createElement('div');
  col.className = 'col';

  if (m.steps && m.steps.length) col.appendChild(stepsBlock(m.steps));

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = md(m.content);
  col.appendChild(bubble);

  const postBlocks = [...String(m.content).matchAll(/```post\s*([\s\S]*?)```/gi)].map(x => x[1].trim());
  if (postBlocks.length) {
    const row = document.createElement('div');
    row.className = 'publish';
    const btn = document.createElement('button');
    btn.textContent = 'انسخ البوست';
    btn.onclick = () => { navigator.clipboard.writeText(postBlocks[0]); btn.textContent = 'اتنسخ ✓'; };
    row.appendChild(btn);
    col.appendChild(row);
  }

  const meta = document.createElement('div');
  meta.className = 'meta';
  if (m.role === 'assistant' && !m.error) {
    if (m.provider) {
      const b = document.createElement('span');
      b.className = 'badge';
      b.textContent = providerName(m.provider) + (m.model ? ' · ' + shortModel(m.model) : '');
      meta.appendChild(b);
    }
    const cp = document.createElement('button');
    cp.textContent = 'نسخ';
    cp.onclick = () => { navigator.clipboard.writeText(m.content); cp.textContent = 'تم النسخ ✓'; };
    meta.appendChild(cp);

    const mk = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => fn(m.content);
      meta.appendChild(b);
    };
    mk('PDF', exportPdf);
    mk('Excel', exportExcel);
    mk('PPT', exportPpt);
  }
  col.appendChild(meta);

  const htmlBlock = extractHtml(m.content);
  if (m.role === 'assistant' && htmlBlock) col.appendChild(publishRow(htmlBlock, m.content));

  wrap.appendChild(av);
  wrap.appendChild(col);
  return wrap;
}

function stepsBlock(steps) {
  const det = document.createElement('details');
  det.className = 'steps';
  const sum = document.createElement('summary');
  const toolCount = steps.filter(s => s.label !== 'خطة').length;
  sum.textContent = `خطوات التنفيذ (${toolCount})`;
  det.appendChild(sum);
  steps.forEach(s => {
    const row = document.createElement('div');
    row.className = 'step';
    const h = document.createElement('strong');
    h.textContent = s.label;
    row.appendChild(h);
    if (s.detail) {
      const p = document.createElement('div');
      p.className = 'step-detail';
      p.textContent = s.detail;
      row.appendChild(p);
    }
    if (s.img) {
      const im = document.createElement('img');
      im.src = s.img;
      im.loading = 'lazy';
      im.className = 'step-img';
      row.appendChild(im);
    }
    det.appendChild(row);
  });
  return det;
}

function publishRow(html, fullText) {
  const row = document.createElement('div');
  row.className = 'publish';
  const slugInput = document.createElement('input');
  slugInput.placeholder = 'site-name';
  const guess = (fullText.match(/slug\s*:\s*([a-z0-9-]+)/i) || [])[1];
  slugInput.value = guess || 'site-' + Math.random().toString(36).slice(2, 6);
  const btn = document.createElement('button');
  btn.textContent = 'انشر على GitHub Pages';
  const out = document.createElement('span');
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = 'بنشر…';
    try {
      const r = await fetch(API + '/site', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: slugInput.value, html }),
      });
      const d = await r.json();
      if (!r.ok || !d.url) throw new Error(d.error || 'فشل النشر');
      out.className = 'done';
      out.innerHTML = 'اتنشر: <a href="' + d.url + '" target="_blank" rel="noopener">' + d.url + '</a>';
      btn.textContent = 'اتنشر ✓';
    } catch (e) {
      out.className = '';
      out.textContent = '⚠️ ' + e.message;
      btn.disabled = false; btn.textContent = 'جرب تاني';
    }
  };
  row.appendChild(slugInput); row.appendChild(btn); row.appendChild(out);
  return row;
}

function extractHtml(txt) {
  const m = String(txt).match(/```html\s*([\s\S]*?)```/i);
  return m ? m[1].trim() : null;
}
function providerName(p) {
  return { gemini: 'Gemini', groq: 'Groq', cerebras: 'Cerebras', openrouter: 'OpenRouter' }[p] || p;
}
function shortModel(m) {
  return m.replace('models/', '').replace(/-\d{4}-\d{2}-\d{2}$/, '');
}

/* ---------- ماركداون ---------- */
function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function md(src) {
  const blocks = [];
  let s = String(src).replace(/```(\w+)?\n?([\s\S]*?)```/g, (m, lang, code) => {
    blocks.push('<pre class="code"><code>' + esc(code.replace(/\n$/, '')) + '</code></pre>');
    return '\u0000' + (blocks.length - 1) + '\u0000';
  });

  s = esc(s);
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|\s)\*([^*\n]+)\*(?=\s|$)/g, '$1<em>$2</em>');
  s = s.replace(/^###\s+(.*)$/gm, '<h3>$1</h3>');
  s = s.replace(/^##\s+(.*)$/gm, '<h2>$1</h2>');
  s = s.replace(/^#\s+(.*)$/gm, '<h1>$1</h1>');

  const links = [];
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, t, u) => {
    links.push('<a href="' + u + '" target="_blank" rel="noopener">' + t + '</a>');
    return '\u0001' + (links.length - 1) + '\u0001';
  });
  s = s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/\u0001(\d+)\u0001/g, (m, i) => links[Number(i)]);

  s = s.replace(/(?:^|\n)((?:(?:^|\n)[ \t]*(?:[-•*]|\d+[.)])[ \t]+.*)+)/g, (m, block) => {
    const items = block.trim().split('\n').map(l => l.trim()).filter(Boolean);
    if (!items.length) return m;
    const ordered = /^\d+[.)]/.test(items[0]);
    const startNum = ordered ? (items[0].match(/^(\d+)/) || [])[1] : null;
    const lis = items.map(l => '<li>' + l.replace(/^[ \t]*(?:[-•*]|\d+[.)])[ \t]+/, '') + '</li>').join('');
    const openTag = ordered ? ('<ol' + (startNum && startNum !== '1' ? ' start="' + startNum + '"' : '') + '>') : '<ul>';
    return '\n' + openTag + lis + (ordered ? '</ol>' : '</ul>') + '\n';
  });
  // دمج القوايم المتقطعة بسطر فاضي عشان الترقيم يكمل صح
  s = s.replace(/<\/(ol|ul)>\s*<\1>/g, '');

  s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => blocks[Number(i)]);
  return s;
}
