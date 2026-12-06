const STORE_KEY = 'istek-ai-preview-v1';
const state = {
  mode: 'explain',
  current: null,
  imageData: null,
  imageName: '',
  email: '',
  name: 'Aydın',
  theme: 'dark',
  avatar: '',
  background: '',
  works: [],
  shared: []
};

const labels = {
  explain: 'Konu anlatımı',
  summary: 'Kısa özet',
  slides: 'Sunum taslağı',
  mindmap: 'Zihin haritası',
  visual: 'Konu görseli'
};

const $ = (id) => document.getElementById(id);
const safeText = (value) => String(value == null ? '' : value);

function readStore() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    state.name = data.name || state.name;
    state.theme = data.theme || state.theme;
    state.avatar = data.avatar || '';
    state.background = data.background || '';
    state.works = Array.isArray(data.works) ? data.works : [];
    state.shared = Array.isArray(data.shared) ? data.shared : [];
  } catch (_) {}
}

function writeStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      name: state.name,
      theme: state.theme,
      avatar: state.avatar,
      background: state.background,
      works: state.works.slice(0, 30),
      shared: state.shared.slice(0, 30)
    }));
  } catch (_) {
    setStatus('Bu cihazda yer kalmadı. Profil fotoğrafını veya arka plan resmini küçültüp yeniden deneyebilirsin.', true);
  }
}

function titleCase(part) {
  return part ? part.charAt(0).toLocaleUpperCase('tr-TR') + part.slice(1).toLocaleLowerCase('tr-TR') : '';
}

function nameFromEmail(value) {
  const localPart = safeText(value).trim().toLocaleLowerCase('tr-TR').split('@')[0];
  const pieces = localPart.split(/[._-]+/).filter(Boolean);
  if (pieces.length < 2) return pieces.length ? titleCase(pieces[0]) : 'Aydın';
  return titleCase(pieces[0]) + ' ' + titleCase(pieces[1]);
}

function applyProfile() {
  $('welcomeName').textContent = state.name.split(' ')[0] || 'Öğrenci';
  $('sideName').textContent = state.name;
  $('sideAvatar').textContent = state.name.trim().charAt(0).toLocaleUpperCase('tr-TR');
  $('topAvatar').textContent = state.name.trim().charAt(0).toLocaleUpperCase('tr-TR');
  $('profilePreview').textContent = state.name.trim().charAt(0).toLocaleUpperCase('tr-TR');
  $('namePreview').textContent = state.name;
  [ $('sideAvatar'), $('topAvatar'), $('profilePreview') ].forEach((el) => {
    if (state.avatar) {
      el.style.backgroundImage = 'url("' + state.avatar + '")';
      el.textContent = '';
    } else {
      el.style.backgroundImage = '';
    }
  });
  document.documentElement.dataset.theme = state.theme;
  document.body.classList.toggle('light', state.theme === 'light');
  document.body.classList.toggle('mono', state.theme === 'mono');
  document.querySelectorAll('.theme-choice').forEach((button) => {
    button.classList.toggle('selected', button.dataset.theme === state.theme);
  });
  if (state.background) {
    document.querySelector('.main-area').style.backgroundImage =
      'linear-gradient(rgba(8,10,14,.94),rgba(8,10,14,.96)),url("' + state.background + '")';
  } else {
    document.querySelector('.main-area').style.backgroundImage = '';
  }
}

function setStatus(message, isError) {
  const target = $('statusLine');
  target.textContent = message || '';
  target.classList.toggle('error', Boolean(isError));
}

function setPage(page) {
  const pages = ['home', 'library', 'teacher', 'settings'];
  pages.forEach((name) => {
    $(name + 'Page').hidden = name !== page;
  });
  document.querySelectorAll('.nav-item[data-page]').forEach((button) => {
    button.classList.toggle('active', button.dataset.page === page);
  });
  const titles = {home:'Yeni çalışma',library:'Çalışmalarım',teacher:'Öğretmen alanı',settings:'Ayarlar'};
  $('pageCrumb').textContent = titles[page] || 'Yeni çalışma';
  if (page === 'library') renderLibrary();
  if (page === 'teacher') renderTeacher();
  window.scrollTo({top:0,behavior:'smooth'});
}

function setMode(mode) {
  state.mode = labels[mode] ? mode : 'explain';
  $('modeLabel').textContent = labels[state.mode];
  $('promptInput').placeholder = state.mode === 'summary'
    ? 'Özetini istediğin konuyu veya metni yaz...'
    : state.mode === 'slides'
      ? 'Sunum hazırlamak istediğin konuyu yaz...'
      : state.mode === 'mindmap'
        ? 'Zihin haritasını oluşturacağın konuyu yaz...'
        : state.mode === 'visual'
          ? 'Hangi konu için çizim taslağı hazırlayalım?'
          : 'Bir konuyu anlat, merak ettiğin şeyi sor...';
  document.querySelectorAll('.quick-link,.feature-card').forEach((button) => {
    button.classList.toggle('selected', button.dataset.mode === state.mode);
  });
  $('promptInput').focus();
}

function formatTime(value) {
  try { return new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)); }
  catch (_) { return 'Az önce'; }
}

function renderRecent() {
  const list = $('recentList');
  $('libraryCount').textContent = state.works.length;
  if (!state.works.length) {
    list.innerHTML = '<div class="empty-recent"><span>✧</span><p>Henüz çalışman yok.<br>İlk sorunu sorarak başlayabilirsin.</p></div>';
    return;
  }
  list.innerHTML = state.works.slice(0,3).map((work) =>
    '<div class="recent-item"><div class="recent-item-icon">✦</div><div><strong>' + escapeHtml(work.title) + '</strong><small>' + escapeHtml(labels[work.mode] || 'Çalışma') + ' · ' + escapeHtml(formatTime(work.createdAt)) + '</small></div></div>'
  ).join('');
}

function renderLibrary() {
  const grid = $('libraryGrid');
  if (!state.works.length) {
    grid.innerHTML = '<div class="empty-library">✧<br><br>Henüz kaydedilmiş çalışma yok. Yeni bir soru sorarak başlayabilirsin.</div>';
    return;
  }
  grid.innerHTML = state.works.map((work, index) =>
    '<article class="library-card" data-work-index="' + index + '"><span class="lib-icon">✦</span><h3>' + escapeHtml(work.title) + '</h3><p>' + escapeHtml(labels[work.mode] || 'Çalışma') + ' · ' + escapeHtml(formatTime(work.createdAt)) + '</p></article>'
  ).join('');
  grid.querySelectorAll('.library-card').forEach((card) => card.addEventListener('click', () => {
    const work = state.works[Number(card.dataset.workIndex)];
    if (work) showResult(work);
  }));
}

function renderTeacher() {
  $('sharedCount').textContent = state.shared.length;
  const list = $('sharedList');
  if (!state.shared.length) {
    list.innerHTML = '<div class="empty-library">◇<br><br>Henüz paylaşılmış çalışma yok.<br>Bir çalışmanın içinden “Öğretmenimle paylaş” seçebilirsin.</div>';
    return;
  }
  list.innerHTML = state.shared.map((work) =>
    '<article class="shared-card"><div class="shared-icon">▤</div><div class="shared-copy"><strong>' + escapeHtml(work.title) + '</strong><span>' + escapeHtml(work.studentName || 'Öğrenci') + ' · ' + escapeHtml(labels[work.mode] || 'Çalışma') + ' · ' + escapeHtml(formatTime(work.sharedAt || work.createdAt)) + '</span></div><span class="shared-badge">Öğrenci paylaştı</span></article>'
  ).join('');
}

function escapeHtml(value) {
  return safeText(value).replace(/[&<>"']/g, (char) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[char]));
}

function paragraphs(text) {
  return safeText(text).split(/\n+/).filter(Boolean).map((part) => '<p>' + escapeHtml(part.replace(/^\s*[-•]\s*/,'')) + '</p>').join('');
}

function showResult(work) {
  state.current = work;
  $('resultCard').hidden = false;
  $('resultKicker').textContent = (labels[work.mode] || 'ÇALIŞMA').toLocaleUpperCase('tr-TR');
  $('resultTitle').textContent = work.title || 'Çalışman hazır';
  $('shareButton').textContent = state.shared.some((item) => item.id === work.id) ? '✓ Öğretmenimle paylaşıldı' : '↗ Öğretmenimle paylaş';
  $('resultContent').innerHTML = renderWorkContent(work);
  $('resultCard').scrollIntoView({behavior:'smooth',block:'nearest'});
}

function renderWorkContent(work) {
  if (work.mode === 'slides') {
    const slides = Array.isArray(work.slides) ? work.slides : [];
    if (!slides.length) return paragraphs(work.body || 'İstek yardıma gelecek! Lütfen bir daha deneyiniz');
    return '<div class="slides-preview">' + slides.map((slide, index) =>
      '<article class="slide-page"><small>SLAYT ' + String(index + 1).padStart(2,'0') + '</small><h3>' + escapeHtml(slide.title || 'Başlık') + '</h3><ul>' + (Array.isArray(slide.points) ? slide.points : []).map((point) => '<li>' + escapeHtml(point) + '</li>').join('') + '</ul></article>'
    ).join('') + '</div>';
  }
  if (work.mode === 'mindmap' && work.mindmap && Array.isArray(work.mindmap.branches)) {
    return '<div class="mindmap-preview"><div class="mindmap-center">' + escapeHtml(work.mindmap.center || work.title) + '</div><div class="mindmap-branches">' + work.mindmap.branches.map((branch) =>
      '<article><h3>' + escapeHtml(branch.title || 'Fikir') + '</h3><ul>' + (Array.isArray(branch.children) ? branch.children : []).map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul></article>'
    ).join('') + '</div></div>';
  }
  if (work.mode === 'visual') {
    const title = escapeHtml(work.title || 'Konu görseli');
    const prompt = escapeHtml(work.visual_prompt || 'Konuyu anlatan sade bir çizim taslağı.');
    return '<div class="visual-preview"><svg viewBox="0 0 560 260" role="img" aria-label="' + title + ' çizim taslağı"><defs><linearGradient id="visualGradient" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#283722"/><stop offset="1" stop-color="#18221c"/></linearGradient></defs><rect width="560" height="260" rx="18" fill="url(#visualGradient)"/><circle cx="424" cy="82" r="51" fill="#c9f071" opacity=".9"/><circle cx="424" cy="82" r="66" fill="none" stroke="#d8f6a0" opacity=".32"/><path d="M0 220 Q150 130 285 210 T560 180V260H0Z" fill="#334332"/><path d="M0 239 Q160 174 309 230 T560 210V260H0Z" fill="#243526"/><text x="34" y="82" fill="#c9f071" font-family="Manrope, sans-serif" font-size="12" letter-spacing="3">KONU GÖRSELİ</text><text x="34" y="125" fill="#f4f5f2" font-family="Manrope, sans-serif" font-size="26" font-weight="700">' + title + '</text><text x="34" y="153" fill="#b7c5b0" font-family="DM Sans, sans-serif" font-size="13">' + prompt + '</text><path d="M401 81h46m-23-23v46" stroke="#193010" stroke-width="4" stroke-linecap="round"/></svg></div><p class="visual-disclaimer">Bu, indirilebilir bir vektör çizim taslağıdır. Groq tek başına fotoğraf üretmez; gerçekçi fotoğraf için ayrı bir görsel üretim hizmeti gerekir.</p>';
  }
  let html = paragraphs(work.body || 'İstek yardıma gelecek! Lütfen bir daha deneyiniz');
  if (Array.isArray(work.takeaways) && work.takeaways.length) {
    html += '<h3>Akılda kalsın</h3><ul>' + work.takeaways.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>';
  }
  return html;
}

function saveWork(work) {
  state.works = [work].concat(state.works.filter((item) => item.id !== work.id)).slice(0,30);
  writeStore();
  renderRecent();
}

async function makeWork() {
  const prompt = $('promptInput').value.trim();
  if (!prompt && !state.imageData) {
    setStatus('Önce bir konu yaz veya ders görseli ekle.', true);
    $('promptInput').focus();
    return;
  }
  const button = $('sendButton');
  button.disabled = true;
  button.innerHTML = '<span>Hazırlanıyor</span><span class="send-arrow">…</span>';
  setStatus('Düşünüyorum…');
  try {
    const response = await fetch('/api/generate', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({mode:state.mode,prompt,imageData:state.imageData})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'İstek yardıma gelecek! Lütfen bir daha deneyiniz');
    const work = Object.assign({
      id:crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      mode:state.mode,
      createdAt:new Date().toISOString(),
      prompt
    }, data);
    showResult(work);
    saveWork(work);
    $('resultCard').hidden = false;
    $('promptInput').value = '';
    state.imageData = null;
    state.imageName = '';
    $('attachmentPreview').hidden = true;
    $('attachmentPreview').textContent = '';
    $('imageInput').value = '';
    setStatus('Çalışman hazır. İstersen indirebilir veya öğretmeninle paylaşabilirsin.');
  } catch (error) {
    const message = error && error.message ? error.message : '';
    const keepActionableMessage = /anahtar|kullanım sınırı|görsel|çok büyük|\bMB\b/i.test(message);
    setStatus(keepActionableMessage ? message : 'İstek yardıma gelecek! Lütfen bir daha deneyiniz', true);
  } finally {
    button.disabled = false;
    button.innerHTML = '<span>Gönder</span><span class="send-arrow">↗</span>';
  }
}

function shareCurrent() {
  if (!state.current) return;
  if (state.shared.some((item) => item.id === state.current.id)) {
    setStatus('Bu çalışma öğretmen alanında zaten paylaşılıyor.');
    return;
  }
  const shared = Object.assign({}, state.current, {
    studentName:state.name,
    sharedAt:new Date().toISOString()
  });
  state.shared = [shared].concat(state.shared).slice(0,30);
  writeStore();
  $('shareButton').textContent = '✓ Öğretmenimle paylaşıldı';
  setStatus('Paylaşım yalnızca bu tarayıcıdaki öğretmen önizlemesinde görünür.');
}

function downloadCurrent() {
  if (!state.current) return;
  const work = state.current;
  let content;
  let mime;
  let extension;
  if (work.mode === 'visual') {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = renderWorkContent(work);
    content = wrapper.querySelector('svg').outerHTML;
    mime = 'image/svg+xml';
    extension = 'svg';
  } else if (work.mode === 'mindmap' && work.mindmap) {
    content = work.mindmap.center + '\n' + (work.mindmap.branches || []).map((branch) => branch.title + '\n' + (branch.children || []).map((child) => '  • ' + child).join('\n')).join('\n\n');
    mime = 'text/plain;charset=utf-8';
    extension = 'txt';
  } else if (work.mode === 'slides') {
    content = createSlidesHtml(work);
    mime = 'text/html;charset=utf-8';
    extension = 'html';
  } else {
    content = work.title + '\n\n' + (work.body || '') + '\n\n' + (work.takeaways || []).map((item) => '• ' + item).join('\n');
    mime = 'text/plain;charset=utf-8';
    extension = 'txt';
  }
  const blob = new Blob([content],{type:mime});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName(work.title) + '.' + extension;
  link.click();
  URL.revokeObjectURL(link.href);
}

function createSlidesHtml(work) {
  const slides = Array.isArray(work.slides) ? work.slides : [];
  const pages = slides.map((slide, index) =>
    '<section><small>İSTEK AI · SLAYT ' + (index + 1) + '</small><h1>' + escapeHtml(slide.title || '') + '</h1><ul>' + (slide.points || []).map((point) => '<li>' + escapeHtml(point) + '</li>').join('') + '</ul></section>'
  ).join('');
  return '<!doctype html><html lang="tr"><meta charset="utf-8"><title>' + escapeHtml(work.title) + '</title><style>body{margin:0;background:#0a0c10;color:#f3f4f5;font:20px Arial}section{box-sizing:border-box;min-height:100vh;padding:12vh 12vw;display:flex;flex-direction:column;justify-content:center;page-break-after:always;background:radial-gradient(ellipse at 90% 0,#28321f,#0a0c10 60%)}small{color:#c9f071;letter-spacing:3px}h1{font-size:54px;max-width:900px;margin:24px 0}li{margin:16px 0;color:#c3c8d0;line-height:1.4}@media print{body{background:#0a0c10;-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>' + pages + '</html>';
}

function fileName(value) {
  return safeText(value).toLocaleLowerCase('tr-TR').replace(/[^a-z0-9ğüşöçıİ]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,60) || 'istek-ai-calismasi';
}

async function readImage(input, callback) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    setStatus('Lütfen bir görsel dosyası seç.', true);
    input.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    setStatus('Görsel en fazla 5 MB olabilir.', true);
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => callback(String(reader.result || ''), file);
  reader.onerror = () => setStatus('Görsel okunamadı. Başka bir dosya deneyebilirsin.', true);
  reader.readAsDataURL(file);
}

function initEvents() {
  document.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => setPage(button.dataset.page)));
  document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
    setMode(button.dataset.mode);
    if (!['home','library','teacher','settings'].includes(button.dataset.page || '')) setPage('home');
  }));
  $('sendButton').addEventListener('click', makeWork);
  $('promptInput').addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') makeWork();
  });
  $('attachImage').addEventListener('click', () => $('imageInput').click());
  $('imageInput').addEventListener('change', () => readImage($('imageInput'), (data, file) => {
    state.imageData = data;
    state.imageName = file.name;
    const preview = $('attachmentPreview');
    preview.textContent = '▧  ' + file.name + ' · Groq görsel analizi için hazır';
    preview.hidden = false;
    setStatus('Görsel yalnızca sorunu yanıtlamak için Groq isteğine eklenir.');
  }));
  $('shareButton').addEventListener('click', shareCurrent);
  $('downloadButton').addEventListener('click', downloadCurrent);
  $('pdfButton').addEventListener('click', () => {
    if (!state.current) return;
    document.title = fileName(state.current.title) + '-istek-ai';
    window.print();
    setTimeout(() => { document.title = 'İstek AI — Öğrenmeye hazır mısın?'; }, 1000);
  });
  $('profileEmail').addEventListener('input', () => {
    state.email = $('profileEmail').value;
    state.name = nameFromEmail(state.email);
    $('namePreview').textContent = state.name;
    $('sideName').textContent = state.name;
    $('welcomeName').textContent = state.name.split(' ')[0] || 'Öğrenci';
    $('sideAvatar').textContent = state.name.charAt(0).toLocaleUpperCase('tr-TR');
    $('topAvatar').textContent = state.name.charAt(0).toLocaleUpperCase('tr-TR');
    $('profilePreview').textContent = state.name.charAt(0).toLocaleUpperCase('tr-TR');
    if (state.avatar) applyProfile();
    writeStore();
  });
  document.querySelectorAll('.theme-choice').forEach((button) => button.addEventListener('click', () => {
    state.theme = button.dataset.theme;
    applyProfile();
    writeStore();
  }));
  $('avatarInput').addEventListener('change', () => readImage($('avatarInput'), (data) => {
    state.avatar = data;
    applyProfile();
    writeStore();
    setStatus('Profil fotoğrafın yalnızca bu cihazda saklandı.');
  }));
  $('backgroundInput').addEventListener('change', () => readImage($('backgroundInput'), (data) => {
    state.background = data;
    applyProfile();
    writeStore();
    setStatus('Arka plan resmin yalnızca bu cihazda saklandı.');
  }));
  $('removeAvatar').addEventListener('click', () => {
    state.avatar = '';
    applyProfile();
    writeStore();
  });
  $('removeBackground').addEventListener('click', () => {
    state.background = '';
    applyProfile();
    writeStore();
  });
}

readStore();
applyProfile();
initEvents();
renderRecent();
