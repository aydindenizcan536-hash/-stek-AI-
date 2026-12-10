const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT,'data');
const ACCOUNT_FILE = path.join(DATA_DIR,'school-accounts.json');
const sessions = new Map();
const MIME = {
  '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml',
  '.txt':'text/plain; charset=utf-8',
  '.xml':'application/xml; charset=utf-8'
};

function loadLocalEnv() {
  const envFile = path.join(ROOT,'.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile,'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g,'');
  }
}

loadLocalEnv();

const server = http.createServer(async (request,response) => {
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Referrer-Policy','no-referrer');
  response.setHeader('X-Frame-Options','DENY');
  response.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');

  const origin = request.headers.origin;
  if (origin && isAllowedOrigin(origin,request)) {
    response.setHeader('Access-Control-Allow-Origin',origin);
    response.setHeader('Access-Control-Allow-Credentials','true');
    response.setHeader('Access-Control-Allow-Headers','Content-Type');
    response.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
    response.setHeader('Vary','Origin');
  } else if (origin && request.url.startsWith('/api/')) {
    return json(response,403,{error:'Bu site bu sunucuyu kullanmak için yetkili değil.'});
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    return response.end();
  }

  const url = new URL(request.url,'http://localhost');
  if (request.method === 'POST' && url.pathname === '/api/auth/register') {
    try {
      const payload = await readJson(request,16 * 1024);
      return registerAccount(payload,response);
    } catch (error) {
      return json(response,400,{error:error.publicMessage || 'İstek yardıma gelecek! Lütfen bir daha deneyiniz'});
    }
  }
  if (request.method === 'POST' && url.pathname === '/api/auth/login') {
    try {
      const payload = await readJson(request,16 * 1024);
      return loginAccount(payload,response);
    } catch (error) {
      return json(response,400,{error:'İstek yardıma gelecek! Lütfen bir daha deneyiniz'});
    }
  }
  if (request.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = currentUser(request);
    return user ? json(response,200,{user:publicUser(user)}) : json(response,401,{error:'Oturum açman gerekiyor.'});
  }
  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    clearSession(request,response);
    return json(response,200,{ok:true});
  }
  if (request.method === 'GET' && url.pathname === '/api/teacher/login-activity') {
    const user = currentUser(request);
    if (!user) return json(response,401,{error:'Oturum açman gerekiyor.'});
    if (user.role !== 'teacher') return json(response,403,{error:'Bu alana yalnızca yetkili öğretmen hesapları erişebilir.'});
    return json(response,200,teacherLoginActivity());
  }
  if (request.method === 'GET' && url.pathname === '/api/status') {
    return json(response,200,{ready:Boolean(process.env.GROQ_API_KEY)});
  }
  if (request.method === 'POST' && url.pathname === '/api/generate') {
    const user = currentUser(request);
    if (!user || user.role !== 'student') {
      return json(response,401,{error:'Öğrenci hesabınla giriş yapman gerekiyor.'});
    }
    if (!process.env.GROQ_API_KEY) {
      return json(response,503,{error:'Groq anahtarı bağlı değil. Sunucuda .env dosyası oluşturup GROQ_API_KEY değerini ekle.'});
    }
    try {
      const payload = await readJson(request,8 * 1024 * 1024);
      const result = await generate(payload);
      return json(response,200,result);
    } catch (error) {
      const message = error && error.status === 413
        ? 'İstek çok büyük. Görseli küçültüp yeniden deneyebilirsin.'
        : error && error.publicMessage
          ? error.publicMessage
          : 'İstek yardıma gelecek! Lütfen bir daha deneyiniz';
      return json(response,error && error.status === 413 ? 413 : 502,{error:message});
    }
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json(response,405,{error:'Bu istek desteklenmiyor.'});
  }

  if (url.pathname === '/') {
    response.writeHead(302,{Location:'/student/'});
    return response.end();
  }
  if (url.pathname === '/student' || url.pathname === '/teacher') {
    response.writeHead(302,{Location:url.pathname + '/'});
    return response.end();
  }
  const site = url.pathname.startsWith('/student/') ? 'student-site'
    : url.pathname.startsWith('/teacher/') ? 'teacher-site' : '';
  if (!site) {
    response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
    return response.end('Bulunamadı');
  }
  let relative;
  try { relative = decodeURIComponent(url.pathname.replace(/^\/(student|teacher)\//,'')) || 'index.html'; }
  catch (_) { relative = ''; }
  const siteRoot = path.resolve(ROOT,site);
  const file = path.resolve(siteRoot,relative);
  if (!relative || !file.startsWith(siteRoot + path.sep)) {
    response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
    return response.end('Bulunamadı');
  }
  try {
    const contents = await fs.promises.readFile(file);
    response.writeHead(200,{'Content-Type':MIME[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-store'});
    return response.end(request.method === 'HEAD' ? undefined : contents);
  } catch (_) {
    response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
    return response.end('Bulunamadı');
  }
});

function isAllowedOrigin(origin,request) {
  const protocol = request.headers['x-forwarded-proto'] || 'http';
  const host = request.headers.host;
  if (host && origin === protocol + '://' + host) return true;
  const configured = new Set((process.env.APP_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean));
  if (configured.has(origin)) return true;
  return process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function readAccounts() {
  try {
    const data = JSON.parse(fs.readFileSync(ACCOUNT_FILE,'utf8'));
    return {users:Array.isArray(data.users) ? data.users : [], logins:Array.isArray(data.logins) ? data.logins : []};
  } catch (_) {
    return {users:[],logins:[]};
  }
}

function writeAccounts(data) {
  fs.mkdirSync(DATA_DIR,{recursive:true});
  const temporary = ACCOUNT_FILE + '.tmp';
  fs.writeFileSync(temporary,JSON.stringify(data),'utf8');
  fs.renameSync(temporary,ACCOUNT_FILE);
}

function teacherEmails() {
  return new Set((process.env.TEACHER_EMAILS || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean));
}

function validSchoolEmail(value) {
  return /^[a-z0-9._%+-]+@istek\.k12\.tr$/i.test(String(value || ''));
}

function displayName(email) {
  const parts = String(email || '').split('@')[0].split(/[._-]+/).filter(Boolean).slice(0,2);
  return parts.length ? parts.map((part) => part.charAt(0).toLocaleUpperCase('tr-TR') + part.slice(1).toLocaleLowerCase('tr-TR')).join(' ') : 'Öğrenci';
}

function publicUser(user) {
  return {id:user.id,email:user.email,role:user.role,displayName:displayName(user.email)};
}

function passwordRecord(password,salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password,salt,64).toString('hex');
  return salt + ':' + hash;
}

function passwordMatches(password,record) {
  const [salt,expected] = String(record || '').split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password,salt,64);
  const target = Buffer.from(expected,'hex');
  return actual.length === target.length && crypto.timingSafeEqual(actual,target);
}

function recordLogin(data,user) {
  const at = new Date().toISOString();
  user.lastLoginAt = at;
  user.loginCount = Number(user.loginCount || 0) + 1;
  data.logins.push({id:crypto.randomUUID(),userId:user.id,at});
  data.logins = data.logins.slice(-5000);
}

function setSessionCookie(response,token) {
  const values = ['istek_session=' + token,'HttpOnly','Path=/','SameSite=' + (process.env.COOKIE_SAMESITE || 'Lax'),'Max-Age=43200'];
  if (process.env.NODE_ENV === 'production') values.push('Secure');
  if (process.env.COOKIE_DOMAIN) values.push('Domain=' + process.env.COOKIE_DOMAIN);
  response.setHeader('Set-Cookie',values.join('; '));
}

function createSession(user,response) {
  const token = crypto.randomBytes(32).toString('base64url');
  const key = crypto.createHash('sha256').update(token).digest('hex');
  sessions.set(key,{userId:user.id,expiresAt:Date.now() + 12 * 60 * 60 * 1000});
  setSessionCookie(response,token);
}

function sessionToken(request) {
  const cookie = String(request.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('istek_session='));
  return cookie ? cookie.slice('istek_session='.length) : '';
}

function currentUser(request) {
  const token = sessionToken(request);
  if (!token) return null;
  const key = crypto.createHash('sha256').update(token).digest('hex');
  const session = sessions.get(key);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(key);
    return null;
  }
  const user = readAccounts().users.find((entry) => entry.id === session.userId);
  if (!user || (user.role === 'teacher' && !teacherEmails().has(user.email))) return null;
  return user;
}

function clearSession(request,response) {
  const token = sessionToken(request);
  if (token) sessions.delete(crypto.createHash('sha256').update(token).digest('hex'));
  const values = ['istek_session=','HttpOnly','Path=/','SameSite=' + (process.env.COOKIE_SAMESITE || 'Lax'),'Max-Age=0'];
  if (process.env.NODE_ENV === 'production') values.push('Secure');
  if (process.env.COOKIE_DOMAIN) values.push('Domain=' + process.env.COOKIE_DOMAIN);
  response.setHeader('Set-Cookie',values.join('; '));
}

async function registerAccount(payload,response) {
  if (process.env.NODE_ENV === 'production') {
    return json(response,503,{error:'Hesap açma, okulun güvenli hesap doğrulaması bağlandıktan sonra etkinleştirilecek.'});
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  const requestedRole = payload.role === 'teacher' ? 'teacher' : 'student';
  if (!validSchoolEmail(email)) return json(response,400,{error:'Yalnızca @istek.k12.tr okul e-postasıyla hesap açılabilir.'});
  if (password.length < 10 || password.length > 128) return json(response,400,{error:'Şifre 10 ile 128 karakter arasında olmalı.'});
  const isTeacher = teacherEmails().has(email);
  if (requestedRole === 'teacher' && !isTeacher) return json(response,403,{error:'Bu öğretmen e-postası okul yöneticisi tarafından yetkilendirilmemiş.'});
  if (requestedRole === 'student' && isTeacher) return json(response,403,{error:'Bu e-posta öğretmen portalı için yetkili. Öğretmen sitesini kullan.'});
  const data = readAccounts();
  if (data.users.some((user) => user.email === email)) return json(response,409,{error:'Bu e-posta için hesap zaten var. Giriş yapmayı dene.'});
  const user = {id:crypto.randomUUID(),email,role:isTeacher ? 'teacher' : 'student',password:passwordRecord(password),createdAt:new Date().toISOString(),loginCount:0,lastLoginAt:null};
  data.users.push(user);
  recordLogin(data,user);
  writeAccounts(data);
  createSession(user,response);
  return json(response,201,{user:publicUser(user)});
}

async function loginAccount(payload,response) {
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  const requestedRole = payload.role === 'teacher' ? 'teacher' : 'student';
  if (!validSchoolEmail(email)) return json(response,400,{error:'Okul e-posta biçimini kontrol et.'});
  const data = readAccounts();
  const user = data.users.find((entry) => entry.email === email);
  if (!user || !passwordMatches(password,user.password)) return json(response,401,{error:'E-posta veya şifre doğru değil.'});
  if (user.role !== requestedRole) return json(response,403,{error:requestedRole === 'teacher' ? 'Bu e-posta öğretmen portalına yetkili değil.' : 'Öğretmen hesabı öğrenci sitesinden giriş yapamaz.'});
  if (user.role === 'teacher' && !teacherEmails().has(email)) return json(response,403,{error:'Bu öğretmen hesabı artık yetkili değil.'});
  recordLogin(data,user);
  writeAccounts(data);
  createSession(user,response);
  return json(response,200,{user:publicUser(user)});
}

function teacherLoginActivity() {
  const data = readAccounts();
  const students = data.users.filter((user) => user.role === 'student');
  const ids = new Set(students.map((user) => user.id));
  const eventUsers = new Map(students.map((user) => [user.id,user]));
  const events = data.logins.filter((event) => ids.has(event.userId)).sort((a,b) => b.at.localeCompare(a.at));
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const todayUsers = new Set(events.filter((event) => new Date(event.at).getTime() >= dayAgo).map((event) => event.userId));
  const latest = events[0];
  return {
    studentCount:students.length,
    todayCount:todayUsers.size,
    latestLoginAt:latest ? latest.at : null,
    latestStudent:latest && eventUsers.has(latest.userId) ? eventUsers.get(latest.userId).email : null,
    students:students.map((user) => ({email:user.email,lastLoginAt:user.lastLoginAt,loginCount:user.loginCount || 0})).sort((a,b) => (b.lastLoginAt || '').localeCompare(a.lastLoginAt || '')),
    recentLogins:events.slice(0,100).map((event) => {
      const user = eventUsers.get(event.userId);
      return user ? {email:user.email,at:event.at} : null;
    }).filter(Boolean)
  };
}

function json(response,status,value) {
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  response.end(JSON.stringify(value));
}

function readJson(request,limit) {
  return new Promise((resolve,reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data',(chunk) => {
      body += chunk;
      if (Buffer.byteLength(body,'utf8') > limit) {
        const error = new Error('Payload too large');
        error.status = 413;
        reject(error);
        request.destroy();
      }
    });
    request.on('end',() => {
      try { resolve(JSON.parse(body || '{}')); }
      catch (_) {
        const error = new Error('Invalid JSON');
        error.publicMessage = 'İstek yardıma gelecek! Lütfen bir daha deneyiniz';
        reject(error);
      }
    });
    request.on('error',reject);
  });
}

function validImageData(value) {
  if (typeof value !== 'string' || value.length > 7 * 1024 * 1024) return false;
  return /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
}

async function generate(payload) {
  const mode = ['explain','summary','slides','mindmap','visual'].includes(payload.mode) ? payload.mode : 'explain';
  const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim().slice(0,8000) : '';
  const imageData = payload.imageData || '';
  if (!prompt && !imageData) {
    const error = new Error('Empty request');
    error.publicMessage = 'Önce bir konu yaz veya görsel ekle.';
    throw error;
  }
  if (imageData && !validImageData(imageData)) {
    const error = new Error('Invalid image');
    error.publicMessage = 'Bu görsel desteklenmiyor veya çok büyük.';
    throw error;
  }

  const modeHints = {
    explain:'Konu anlatımı: öğrencinin seviyesine uygun kısa, sade açıklama; küçük örnek ve düşünmesini sağlayan bir soru.',
    summary:'Özet: en önemli fikirleri kısa ve açık biçimde sırala; üç maddelik takeaways ekle.',
    slides:'Sunum: 4 veya 5 slayt üret. Her slaytta kısa bir başlık ve en fazla üç madde olsun.',
    mindmap:'Zihin haritası: bir merkez kavram ve 3-5 dal; her dalda en fazla 3 kısa alt fikir üret.',
    visual:'Konu görseli: gerçekçi fotoğraf üretme. Basit bir vektör çizimi için tek cümlelik visual_prompt üret.'
  };
  const system = [
    'Sen İstek AI adlı Türkçe eğitim yardımcısısın. Öğrenci kitlesi ortaokul ve lise yaşlarındadır.',
    'Güvenli, saygılı ve yaşa uygun bir dille konuş. Ödevin tüm cevabını vermek yerine öğrencinin anlamasına yardım et.',
    'Öğrenciden tam ad, okul numarası, telefon, adres veya başka kişisel bilgi isteme.',
    'Yüklenen görsel bir ödev sayfası olabilir. Yalnızca dersle ilgili içeriği açıkla; resimdeki özel kişisel bilgileri tekrarlama.',
    'İstenen biçim: ' + modeHints[mode],
    'Yalnızca geçerli bir JSON nesnesi döndür. Şema: {"title":"kısa Türkçe başlık","body":"kısa açıklama","takeaways":["madde"],"slides":[{"title":"başlık","points":["madde"]}],"mindmap":{"center":"kavram","branches":[{"title":"dal","children":["alt fikir"]}]},"visual_prompt":"tek cümlelik, güvenli ve basit çizim fikri"}. Gerekmeyen alanlarda boş metin veya boş dizi kullan.'
  ].join(' ');

  const userParts = [{type:'text',text:'İstenen konu veya soru:\n' + (prompt || 'Bu ders görselindeki ana fikri açıkla.') + '\n\nYanıt biçimi: ' + modeHints[mode]}];
  if (imageData) userParts.push({type:'image_url',image_url:{url:imageData}});
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions',{
    method:'POST',
    headers:{
      'Authorization':'Bearer ' + process.env.GROQ_API_KEY,
      'Content-Type':'application/json'
    },
    body:JSON.stringify({
      model:process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
      messages:[
        {role:'system',content:system},
        {role:'user',content:userParts}
      ],
      response_format:{type:'json_object'},
      temperature:0.4,
      max_completion_tokens:1500
    }),
    signal:AbortSignal.timeout(45000)
  });
  if (!response.ok) {
    let details = {};
    try { details = await response.json(); } catch (_) {}
    const error = new Error('Groq request failed');
    error.publicMessage = response.status === 401
      ? 'Groq anahtarı geçersiz görünüyor. Sunucudaki .env ayarını kontrol et.'
      : response.status === 429
        ? 'Groq kullanım sınırına ulaşıldı. Biraz bekleyip yeniden dene.'
        : 'İstek yardıma gelecek! Lütfen bir daha deneyiniz';
    error.details = details;
    throw error;
  }
  const responseData = await response.json();
  const raw = responseData.choices && responseData.choices[0] && responseData.choices[0].message
    ? responseData.choices[0].message.content
    : '';
  let data;
  try { data = JSON.parse(raw); }
  catch (_) {
    const error = new Error('Bad model response');
    error.publicMessage = 'İstek yardıma gelecek! Lütfen bir daha deneyiniz';
    throw error;
  }
  return {
    title:typeof data.title === 'string' ? data.title.slice(0,140) : 'Yeni çalışma',
    body:typeof data.body === 'string' ? data.body.slice(0,8000) : '',
    takeaways:Array.isArray(data.takeaways) ? data.takeaways.filter((item) => typeof item === 'string').slice(0,8) : [],
    slides:Array.isArray(data.slides) ? data.slides.slice(0,8).map((slide) => ({
      title:typeof slide.title === 'string' ? slide.title.slice(0,160) : 'Başlık',
      points:Array.isArray(slide.points) ? slide.points.filter((item) => typeof item === 'string').slice(0,4) : []
    })) : [],
    mindmap:data.mindmap && typeof data.mindmap === 'object' ? {
      center:typeof data.mindmap.center === 'string' ? data.mindmap.center.slice(0,120) : '',
      branches:Array.isArray(data.mindmap.branches) ? data.mindmap.branches.slice(0,6).map((branch) => ({
        title:typeof branch.title === 'string' ? branch.title.slice(0,120) : 'Fikir',
        children:Array.isArray(branch.children) ? branch.children.filter((item) => typeof item === 'string').slice(0,5) : []
      })) : []
    } : null,
    visual_prompt:typeof data.visual_prompt === 'string' ? data.visual_prompt.slice(0,240) : ''
  };
}

const port = Number(process.env.PORT || 4173);
server.listen(port,process.env.HOST || '0.0.0.0',() => {
  console.log('İstek AI önizlemesi http://127.0.0.1:' + port + ' adresinde hazır.');
  if (!process.env.GROQ_API_KEY) console.log('Groq API anahtarı ayarlı değil; ayarlamak için .env.example dosyasına bak.');
});
