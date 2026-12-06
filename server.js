const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const MIME = {
  '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml'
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

  const url = new URL(request.url,'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/status') {
    return json(response,200,{ready:Boolean(process.env.GROQ_API_KEY)});
  }
  if (request.method === 'POST' && url.pathname === '/api/generate') {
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

  const requested = url.pathname === '/' ? '/index.html' : url.pathname;
  const allowed = new Set(['/index.html','/styles.css','/app.js','/ogretmen.html','/ogretmen.js','/teacher-portal.css']);
  if (!allowed.has(requested)) {
    response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
    return response.end('Bulunamadı');
  }
  const file = path.join(ROOT,requested.slice(1));
  try {
    const contents = await fs.promises.readFile(file);
    response.writeHead(200,{'Content-Type':MIME[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-store'});
    return response.end(request.method === 'HEAD' ? undefined : contents);
  } catch (_) {
    response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
    return response.end('Bulunamadı');
  }
});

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
