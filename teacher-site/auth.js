(() => {
  const apiBase = String(window.ISTEK_API_BASE || '').replace(/\/$/, '');
  const expectedRole = window.ISTEK_EXPECTED_ROLE || 'student';
  const gate = document.getElementById('authGate');
  const app = document.getElementById('appShell');
  const form = document.getElementById('authForm');
  const status = document.getElementById('authStatus');
  const switchButton = document.getElementById('authSwitch');
  const submitButton = document.getElementById('authSubmit');
  const title = document.getElementById('authTitle');
  const password = document.getElementById('authPassword');
  let mode = 'login';

  const request = (path, options = {}) => fetch(apiBase + path, Object.assign({
    credentials:'include',
    headers:{'Content-Type':'application/json'}
  }, options));

  function showStatus(message, error = false) {
    status.textContent = message || '';
    status.classList.toggle('error', error);
  }

  function showMode(nextMode) {
    mode = nextMode;
    const registering = mode === 'register';
    title.textContent = registering ? 'Öğrenci hesabı oluştur' : 'Hesabına giriş yap';
    submitButton.innerHTML = registering ? 'Hesap oluştur <span>→</span>' : 'Giriş yap <span>→</span>';
    switchButton.textContent = registering ? 'Hesabın var mı? Giriş yap' : 'İlk kez mi? Öğrenci hesabı oluştur';
    password.autocomplete = registering ? 'new-password' : 'current-password';
    showStatus('');
  }

  function acceptUser(user) {
    if (!user || user.role !== expectedRole) {
      gate.hidden = false;
      app.hidden = true;
      showStatus(expectedRole === 'teacher'
        ? 'Bu e-posta öğretmen portalına yetkili değil.'
        : 'Öğrenci portalı için öğrenci hesabını kullan. Öğretmen hesabı bu siteden giriş yapamaz.', true);
      return false;
    }
    window.IstekAuth.currentUser = user;
    gate.hidden = true;
    app.hidden = false;
    window.dispatchEvent(new CustomEvent('istek-auth-change', {detail:user}));
    return true;
  }

  async function checkSession() {
    try {
      const response = await request('/api/auth/me');
      const data = await response.json();
      if (response.ok) acceptUser(data.user);
    } catch (_) {
      showStatus('Sunucuya şu anda ulaşılamıyor. Lütfen yeniden deneyin.', true);
    }
    return window.IstekAuth.currentUser;
  }

  window.IstekAuth = {currentUser:null, request, ready:null};
  window.IstekAuth.ready = checkSession();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.getElementById('authEmail').value.trim().toLowerCase();
    const pass = password.value;
    if (!email.endsWith('@istek.k12.tr')) {
      showStatus('İstek okul e-postanı kullanmalısın.', true);
      return;
    }
    if (mode === 'register' && pass.length < 10) {
      showStatus('Şifren en az 10 karakter olmalı.', true);
      return;
    }
    submitButton.disabled = true;
    submitButton.textContent = mode === 'register' ? 'Hesap oluşturuluyor…' : 'Giriş yapılıyor…';
    try {
      const response = await request(mode === 'register' ? '/api/auth/register' : '/api/auth/login', {
        method:'POST',
        body:JSON.stringify({email,password:pass,role:expectedRole})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Giriş yapılamadı.');
      if (acceptUser(data.user)) showStatus('');
    } catch (error) {
      showStatus(error.message || 'İstek yardıma gelecek! Lütfen bir daha deneyiniz', true);
    } finally {
      submitButton.disabled = false;
      showMode(mode);
    }
  });

  switchButton.addEventListener('click', () => showMode(mode === 'login' ? 'register' : 'login'));
  const logout = document.getElementById('logoutButton');
  if (logout) logout.addEventListener('click', async () => {
    try { await request('/api/auth/logout', {method:'POST',body:'{}'}); } catch (_) {}
    window.IstekAuth.currentUser = null;
    app.hidden = true;
    gate.hidden = false;
    showMode('login');
    showStatus('Oturum kapatıldı.');
  });
})();
