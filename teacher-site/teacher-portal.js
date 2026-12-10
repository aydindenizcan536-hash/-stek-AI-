const $ = (id) => document.getElementById(id);
let allStudents = [];
let recentLogins = [];

function displayName(email) {
  const pieces = String(email || '').split('@')[0].split(/[._-]+/).filter(Boolean);
  if (!pieces.length) return 'Öğrenci';
  return pieces.slice(0,2).map((piece) => piece.charAt(0).toLocaleUpperCase('tr-TR') + piece.slice(1).toLocaleLowerCase('tr-TR')).join(' ');
}

function formatDate(value, style = 'full') {
  if (!value) return 'Henüz giriş yok';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', style === 'short'
    ? {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}
    : {day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(date);
}

function makeCell(text, className = '') {
  const cell = document.createElement('td');
  cell.textContent = text;
  if (className) cell.className = className;
  return cell;
}

function renderStudents(filter = '') {
  const rows = $('studentRows');
  rows.replaceChildren();
  const term = filter.trim().toLocaleLowerCase('tr-TR');
  const filtered = allStudents.filter((student) => `${student.name} ${student.email}`.toLocaleLowerCase('tr-TR').includes(term));
  if (!filtered.length) {
    const row = document.createElement('tr');
    const cell = makeCell(allStudents.length ? 'Bu aramayla eşleşen öğrenci yok.' : 'Henüz öğrenci girişi yok.', 'table-empty');
    cell.colSpan = 4;
    row.append(cell);
    rows.append(row);
    return;
  }
  filtered.forEach((student) => {
    const row = document.createElement('tr');
    const identity = document.createElement('td');
    identity.className = 'student-cell';
    const avatar = document.createElement('span');
    avatar.className = 'student-initial';
    avatar.textContent = (student.name || 'Ö').charAt(0).toLocaleUpperCase('tr-TR');
    const name = document.createElement('strong');
    name.textContent = student.name || displayName(student.email);
    identity.append(avatar,name);
    row.append(identity,makeCell(student.email),makeCell(formatDate(student.lastLoginAt,'short')),makeCell(String(student.loginCount || 0),'count-cell'));
    rows.append(row);
  });
}

function renderTimeline() {
  const timeline = $('loginTimeline');
  timeline.replaceChildren();
  if (!recentLogins.length) {
    const empty = document.createElement('p');
    empty.className = 'table-empty';
    empty.textContent = 'Henüz giriş yapılmadı.';
    timeline.append(empty);
    return;
  }
  recentLogins.forEach((login) => {
    const item = document.createElement('article');
    item.className = 'timeline-item';
    const icon = document.createElement('span');
    icon.className = 'timeline-avatar';
    icon.textContent = (login.name || 'Ö').charAt(0).toLocaleUpperCase('tr-TR');
    const copy = document.createElement('div');
    copy.className = 'timeline-copy';
    const heading = document.createElement('strong');
    heading.textContent = login.name || displayName(login.email);
    const email = document.createElement('span');
    email.textContent = login.email;
    const time = document.createElement('time');
    time.textContent = formatDate(login.at,'short');
    copy.append(heading,email,time);
    item.append(icon,copy);
    timeline.append(item);
  });
}

async function loadLoginActivity() {
  $('refreshButton').disabled = true;
  try {
    const response = await window.IstekAuth.request('/api/teacher/login-activity');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Giriş bilgileri alınamadı.');
    allStudents = Array.isArray(data.students) ? data.students.map((student) => Object.assign({name:displayName(student.email)},student)) : [];
    recentLogins = Array.isArray(data.recentLogins) ? data.recentLogins.map((entry) => Object.assign({name:displayName(entry.email)},entry)) : [];
    $('studentCount').textContent = String(data.studentCount || 0);
    $('todayCount').textContent = String(data.todayCount || 0);
    $('latestLogin').textContent = data.latestLoginAt ? formatDate(data.latestLoginAt,'short') : '—';
    $('latestStudent').textContent = data.latestStudent ? displayName(data.latestStudent) : 'Henüz giriş yok';
    renderStudents($('studentSearch').value);
    renderTimeline();
  } catch (error) {
    const rows = $('studentRows');
    rows.replaceChildren();
    const row = document.createElement('tr');
    const cell = makeCell(error.message || 'Giriş bilgileri alınamadı. Lütfen yeniden deneyin.','table-empty');
    cell.colSpan = 4;
    row.append(cell);
    rows.append(row);
  } finally {
    $('refreshButton').disabled = false;
  }
}

$('studentSearch').addEventListener('input',(event) => renderStudents(event.target.value));
$('refreshButton').addEventListener('click',loadLoginActivity);
window.addEventListener('istek-auth-change',(event) => {
  $('teacherIdentity').textContent = displayName(event.detail.email);
  loadLoginActivity();
});
window.IstekAuth.ready.then((user) => {
  if (user && user.role === 'teacher') {
    $('teacherIdentity').textContent = displayName(user.email);
    loadLoginActivity();
  }
});
