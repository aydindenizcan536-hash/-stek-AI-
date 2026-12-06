const STORAGE_KEY = 'istek-ai-preview-v1';
const KIND_NAMES = {explain:'Konu anlatımı',summary:'Kısa özet',slides:'Sunum taslağı',mindmap:'Zihin haritası',visual:'Konu görseli'};
const TYPE_ICONS = {explain:'✳',summary:'≡',slides:'▧',mindmap:'⌘',visual:'✧'};
let sharedWorks = [];

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g,(char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function readWorks() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    sharedWorks = Array.isArray(data.shared) ? data.shared : [];
  } catch (_) {
    sharedWorks = [];
  }
  render();
}

function when(value) {
  if (!value) return 'Az önce';
  try {
    return new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
  } catch (_) {
    return 'Az önce';
  }
}

function contentPreview(work) {
  if (work.mode === 'slides' && Array.isArray(work.slides) && work.slides.length) {
    return '<div class="shared-slides">' + work.slides.map((slide,index) =>
      '<div class="shared-slide"><small>SLAYT ' + String(index + 1).padStart(2,'0') + '</small><strong>' + esc(slide.title || 'Başlık') + '</strong><ul>' + (Array.isArray(slide.points) ? slide.points : []).map((point) => '<li>' + esc(point) + '</li>').join('') + '</ul></div>'
    ).join('') + '</div>';
  }
  if (work.mode === 'mindmap' && work.mindmap && Array.isArray(work.mindmap.branches)) {
    return '<div class="shared-map"><div class="shared-map-center">' + esc(work.mindmap.center || work.title) + '</div><div class="shared-map-branches">' + work.mindmap.branches.map((branch) =>
      '<div><strong>' + esc(branch.title || 'Fikir') + '</strong><span>' + esc((branch.children || []).join(' · ')) + '</span></div>'
    ).join('') + '</div></div>';
  }
  if (work.mode === 'visual' && work.visual_prompt) return '<p>' + esc(work.visual_prompt) + '</p>';
  if (work.body) return '<p>' + esc(work.body) + '</p>';
  if (Array.isArray(work.takeaways) && work.takeaways.length) {
    return '<ul>' + work.takeaways.map((item) => '<li>' + esc(item) + '</li>').join('') + '</ul>';
  }
  return '<p class="empty-shared-content">Bu paylaşımda görüntülenecek metin yok.</p>';
}

function workSearchText(work) {
  return [work.title,work.studentName,KIND_NAMES[work.mode]].join(' ').toLocaleLowerCase('tr-TR');
}

function render() {
  const total = sharedWorks.length;
  const students = new Set(sharedWorks.map((work) => work.studentName || 'Öğrenci'));
  const types = new Set(sharedWorks.map((work) => work.mode).filter(Boolean));
  document.getElementById('teacherTotal').textContent = String(total);
  document.getElementById('teacherStudents').textContent = String(students.size);
  document.getElementById('teacherTypes').textContent = String(types.size);
  drawFeed(document.getElementById('teacherSearch').value);
}

function drawFeed(query) {
  const feed = document.getElementById('teacherFeed');
  const term = String(query || '').trim().toLocaleLowerCase('tr-TR');
  const matches = sharedWorks.filter((work) => !term || workSearchText(work).includes(term));
  if (!sharedWorks.length) {
    feed.innerHTML = '<div class="teacher-empty"><div class="empty-orbit">✧</div><h3>İlk paylaşımını bekliyoruz</h3><p>Öğrenci alanında bir çalışma oluşturup “Öğretmenimle paylaş” seçildiğinde burada görünür.</p><a href="/">Öğrenci alanına dön <span>↗</span></a></div>';
    return;
  }
  if (!matches.length) {
    feed.innerHTML = '<div class="teacher-empty compact-empty"><div class="empty-orbit">⌕</div><h3>Bu aramayla eşleşen çalışma yok</h3><p>Farklı bir başlık veya öğrenci adı deneyin.</p></div>';
    return;
  }
  feed.innerHTML = matches.map((work) => {
    const kind = KIND_NAMES[work.mode] || 'Öğrenci çalışması';
    const initials = String(work.studentName || 'Ö').trim().charAt(0).toLocaleUpperCase('tr-TR');
    return '<article class="shared-work-card">' +
      '<div class="shared-work-top"><span class="work-type-icon type-' + esc(work.mode || 'explain') + '">' + (TYPE_ICONS[work.mode] || '✧') + '</span>' +
      '<span class="work-type-label">' + esc(kind) + '</span><span class="shared-status"><i></i> Paylaşıldı</span></div>' +
      '<h3>' + esc(work.title || 'Yeni çalışma') + '</h3>' +
      '<div class="shared-student"><span class="shared-avatar">' + esc(initials) + '</span><strong>' + esc(work.studentName || 'Öğrenci') + '</strong><span>·</span><time>' + esc(when(work.sharedAt || work.createdAt)) + '</time></div>' +
      '<details class="shared-details"><summary>Çalışmayı görüntüle <span>⌄</span></summary><div class="shared-details-content">' + contentPreview(work) + '<div class="share-note">Bu içerik öğrenci tarafından öğretmeniyle paylaşılmak üzere seçildi.</div></div></details>' +
      '</article>';
  }).join('');
}

document.getElementById('teacherSearch').addEventListener('input',(event) => drawFeed(event.target.value));
document.getElementById('teacherRefresh').addEventListener('click',readWorks);
window.addEventListener('storage',(event) => {
  if (event.key === STORAGE_KEY) readWorks();
});
readWorks();
