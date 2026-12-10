# İstek AI

İstek AI iki ayrı web uygulamasıdır: öğrenciler için öğrenme alanı ve yetkili öğretmenler için giriş kayıtları portalı. İki uygulama aynı API sunucusuna bağlanabilir, ancak ekranları ve dağıtımları ayrıdır.

## Uygulamalar

- Öğrenci sitesi: `student-site/`
- Öğretmen sitesi: `teacher-site/`
- Ortak Node.js API: `server.js`

Yerel sunucu `/` adresini `/student/` sayfasına yönlendirir. Öğretmen alanı `/teacher/` adresindedir. Her iki klasör de kendi kök alan adı olarak ayrı bir statik siteye dağıtılabilir. Ayrı dağıtımda ilgili klasörün `config.js` değerini ortak API adresine ayarla. İki siteyi aynı ana alan adının alt alan adları olarak yayımlamak (ör. öğrenci ve öğretmen alt alan adları) oturum çerezleri için uygundur.

## Yerel çalıştırma

1. Node.js 20 veya daha yenisini kur.
2. `.env.example` dosyasını `.env` adıyla kopyala.
3. Groq anahtarını yalnızca yerel `.env` dosyasına veya barındırma sağlayıcısının gizli anahtarlar bölümüne yaz.
4. `npm start` komutunu çalıştır.
5. `http://127.0.0.1:4173/student/` ve `http://127.0.0.1:4173/teacher/` adreslerini aç.

`.env` ve öğrenci hesap kayıtları `data/` klasöründe tutulur; ikisi de Git'e eklenmemelidir. `.env.example` yalnızca örnek/boş değerler içindir. Groq anahtarını HTML, JavaScript, GitHub veya öğrencilere gönderilen bir dosyaya koyma.

## Ayarlar

- `GROQ_API_KEY`: Groq anahtarı (sunucuda gizli tutulur).
- `GROQ_MODEL`: kullanılacak Groq modeli.
- `PORT`: sunucu portu.
- `TEACHER_EMAILS`: öğretmen portalına giriş açabilecek okul e-postaları, virgülle ayrılmış.
- `APP_ORIGINS`: ayrı sitelerin tam adresleri, virgülle ayrılmış; ör. `https://ogrenci.ornek.edu,https://ogretmen.ornek.edu`.
- `COOKIE_DOMAIN`: yalnızca iki site aynı ana alan adını paylaşıyorsa ortak çerez alanı.

Ayrı alan adlarıyla dağıtırken hem öğrenci hem öğretmen klasöründeki `config.js` dosyasına API adresini yaz. API sunucusunda `APP_ORIGINS`, öğretmen e-posta listesi ve HTTPS ayarlarını belirle. Ayrı siteler farklı kök alan adlarındaysa tarayıcılar ortak oturum çerezini engelleyebilir; yayından önce aynı ana alan adı altındaki alt alan adları kullan.

## Gizlilik ve hesap güvenliği

Öğretmen API'si yalnızca öğrenci okul e-postasını ve giriş zamanlarını/temel giriş sayısını döndürür. Şifre özeti API yanıtına eklenmez; sorular, görseller, sohbetler ve üretilen öğrenci içerikleri öğretmen portalına gönderilmez. AI üretim API'si öğrenci oturumu ister. Çalışma geçmişi ve profil fotoğrafı öğrencinin kendi tarayıcısında kalır.

Yerel geliştirmede okul uzantılı e-posta ile hesap oluşturma kullanılabilir. Bu yalnızca e-posta biçimini kontrol eder; hesabın gerçekten o öğrenciye ait olduğunu kanıtlamaz. Sunucu `NODE_ENV=production` iken yeni hesap oluşturmayı kapatır. Gerçek öğrenciler için açmadan önce okulun onayladığı SSO/e-posta doğrulaması ve kalıcı, erişim denetimli bir veritabanı bağlanmalıdır. Öğretmen e-posta listesini yalnızca yetkili okul yöneticisi belirlemelidir. Bu kontroller olmadan siteyi gerçek öğrenci hesaplarıyla herkese açma.

## Üretilebilen içerikler

Konu anlatımı, özet, sunum taslağı, zihin haritası ve SVG çizim taslağı üretilebilir. Özet/sunum/zihin haritası PDF'si tarayıcının yazdırma penceresinden PDF olarak kaydedilebilir. Groq metin/görsel anlama sağlar; tek başına gerçek fotoğraf dosyası üretmez. Bu nedenle görsel aracı gerçek fotoğraf değil indirilebilir çizim taslağı oluşturur.

## Google'da bulunma

Öğrenci sayfasında arama motoru başlığı/açıklaması ve robots ayarı bulunur; öğretmen portalı arama sonuçlarından özellikle gizlenmiştir. Google'da görünmesi için öğrenci sitesinin herkese açık bir HTTPS alan adına dağıtılması, alan adının Google Search Console'da doğrulanması ve taranabilir olması gerekir. Google indeksleme ve sonuçta görünme süresini garanti etmez. Alan adı belli olunca o alan adına uygun sitemap/canonical ayarları eklenebilir.
