# RetroDüzen '96 — Kişisel Ders Ve Hayat Paneli

GitHub Pages üzerinde hiçbir kurulum gerektirmeden doğrudan çalışan, 90'lar retro estetiğinde ve soluk ara renklerle tasarlanmış kişisel ders çalışma ve hayat düzeni sitesi.

## GitHub Pages İle 2 Dakikada Yayınlama

1. GitHub'da yeni bir **Public** (veya Pro hesabın varsa Private) depo (**Repository**) oluştur. Örn: `retro-duzen`
2. Bu ZIP dosyasının içindeki **tüm dosya ve klasörleri** (`index.html`, `style.css`, `app.js`, `README.md` ve `assets/` klasörünü) deponun ana dizinine yükle (**Add file -> Upload files** -> **Commit changes**).
3. Depo sayfasında üst menüden **Settings** sekmesine tıkla.
4. Sol menüden **Pages** bölümüne gir.
5. **Build and deployment -> Branch** kısmında `main` (ve klasör olarak `/ (root)`) seçip **Save** butonuna bas.
6. 1-2 dakika içinde siten `https://kullaniciadin.github.io/retro-duzen/` adresinde yayında olacak!

## Öne Çıkan Özellikler

- **4 Soluk 90s Renk Paleti**: Gönderdiğin görsellerden çıkarılmış *Adaçayı Ve Ahşap '96*, *Stadyum Gecesi '98*, *Floransa Kırık Mor* ve *Kaset Gecesi (Koyu)* temaları + opsiyonel CRT ekran çizgileri.
- **Her Kelimenin Baş Harfi Büyük Modu**: Varsayılan olarak açık, ayarlardan tek tıkla açılıp kapatılabilir.
- **Sabit Hesap & Oturum Kilidi**: İsim, bölüm, motto, cihazdan PFP yükleme (veya 5 hazır görselden seçme) + opsiyonel 4 haneli retro PIN kilidi.
- **Doğru Çalışan Sayaç & Pomodoro**: Zaman damgası (`Date.now()`) tabanlı olduğu için sekme arka planda kalsa bile sapmaz. Pomodoro (25/5), Derin Odak (50/10), Özel Geri Sayım ve Kronometre + internetsiz 90s odak sesleri (Kaset Cızırtısı, Soluk Yağmur, Gece Rüzgarı).
- **Bugünün Planları, Alışkanlıklar & Ruh Hali**: Öncelikli görevler, Zinciri Kırma alışkanlık takibi, hızlı karalama tahtası.
- **Haftalık Ders Programı**: 7 günlük program, bugünün dersleri ana sayfada otomatik görünür.
- **Ders Notları Arşivi**: Ders/etiket filtreleme, sabitleme, not içine görsel ekleme (IndexedDB) ve `.txt` olarak indirme.
- **Sınav Takvimi & Geri Sayım**: Canlı gün/saat/dakika sayacı ve her sınavın içinde konu takip listesi.
- **Sınav Notları, GANO & Final Hesaplayıcı**: Otomatik harf notu, 4'lük ortalama (GANO) ve *Finalden Kaç Almalıyım?* aracı.
- **Bütçe Ve Harcama Takibi**: Aylık harcama limiti, gelir/gider kaydı, kategori filtreleme ve kalan bakiye özeti.
- **Kitap, Film, Dizi Ve Oyun Listesi**: Puanlama, kısa not ve tek tıkla durum ilerletme (Planlanan → Devam Ediyor → Bitti).
- **JSON Yedekleme**: Tüm verilerini tek tıkla `.json` olarak indirip başka bilgisayarda geri yükleyebilirsin.
