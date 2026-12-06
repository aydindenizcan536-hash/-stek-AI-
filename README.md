# İstek AI

İstek okulları öğrencileri için sade bir öğrenme alanı önizlemesi. Öğrenciye konu anlatımı, kısa özet, sunum taslağı, zihin haritası ve indirilebilir vektör çizim taslağı sunar. Öğrenci ders görseli ekleyerek Groq'un görsel anlama modelinden yardım alabilir.

## Çalıştırma

- Node.js 20 veya daha yenisini kur.
- Bu klasördeki .env.example dosyasını .env olarak kopyala.
- Groq API anahtarını .env içindeki GROQ_API_KEY değerine yaz. Anahtarı bu depoya ekleme.
- npm start çalıştır.
- Tarayıcıda http://127.0.0.1:4173 adresini aç.

Sunucu .env dosyasını git dışında tutar ve Groq API anahtarını tarayıcıya göndermez. İstemci yalnızca aynı sunucudaki /api/generate uç noktasına istek yollar.

## Özellikler

- Koyu, açık ve siyah beyaz görünüm.
- Profil fotoğrafı ve arka plan resmi seçimi. Dosyalar yalnızca açık tarayıcıda ve bu cihazın yerel depolamasında tutulur.
- Okul e-postasının ad.soyad biçimindeki ilk iki bölümünden ekranda görünen ad. E-posta değeri saklanmaz ve Groq'a gönderilmez.
- Sunum HTML dosyası, metin özeti ve zihin haritası indirme; sonuç kartını yazdırarak PDF'e dönüştürme.
- Öğrenci bir çalışmayı kendi isteğiyle paylaşırsa aynı tarayıcıdaki örnek öğretmen alanında gösterme.
- Ayrı bir öğretmen portalı adresi: /ogretmen.html. Portal yalnızca öğrencinin paylaşmayı seçtiği çalışmaları gösterir.
- Ders görseliyle soru sorma. Görsel dosyası en fazla 5 MB'dır ve yalnızca Groq isteğine eklenir.

## Önizleme sınırları

Bu sürümde gerçek okul girişi, sınıf yönetimi, bulut veritabanı veya farklı cihazlar arasında öğretmen-öğrenci eşleştirmesi yoktur. Ayrı öğretmen portalı yalnızca öğrencinin seçtiği paylaşımları aynı tarayıcıda gösteren bir örnektir. Özel sohbet geçmişi öğretmen alanına aktarılmaz.

Groq görsel girdilerini anlayabilir, ancak bu proje gerçekçi fotoğraf üretmez. “Konu görseli” aracı indirilebilir bir SVG çizim taslağı oluşturur. Gerçek fotoğraf üretmek için ayrıca bir görsel üretim sağlayıcısı ve sunucu bağlantısı gerekir.

GitHub Pages yalnızca statik dosyaları barındırır; Groq anahtarının sunucuda kalması için Node sunucusunu ayrıca dağıtmak gerekir. Bu depodaki örnek tek başına gerçek öğrenci hesabı veya canlı okul servisi olarak kullanıma hazır değildir.
