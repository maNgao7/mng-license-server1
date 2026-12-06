# MNG Orbit 7.1.0

7 Aralık 2026. Onaylanan 7.1.0-preview.2 görünümü ve oynanışı artık Launcher'ın
indirebildiği, bütün bağımlılıkları normal dosya olarak içeren oyun paketidir.
Launcher 8.0.7 sürümü, kurulumu ve otomatik güncelleme dosyaları değiştirilmedi.

- Katıl/katil çeşitleri, takip ve ayarlanan beğeni eşiği ile 300 kütlelik katılım.
- Sol fareyi basılı tutarak her top için +50 kütle; H ile 15 saniye 5× hız.
- P ile elle başlatılan savaş; kütleye göre can ve güç, çarpışma sonrası itiş.
- Beş seviyeli dönen metal çevre, elektrik/alev ve kısa darbe efektleri.
- Q ile panelleri geçici gizleme ve önceki görünümü geri getirme.
- 71 arka plan, anında sabit önizleme ve tek videolu üzerine gelme önizlemesi.
- Standart oyun içi B menüsü, kaydedilen beğeni/takip ve ayrı eylem denemeleri.
- Hediyeler yalnız ayrı hediye sayacına gider; otomatik profil büyütmez.

Hediye bağlantısı aynı yayın bilgisayarındaki yerel `gift-widget.html` kaynağıdır.
Mevcut Launcher'ın HTTPS sıralama/kazanan bağlantıları korunur. En büyük kütle
için yerel tek kişilik görünüm kullanılabilir. Hediye kaynağı portre, gönderen
kimliği, kütle veya profil hedefi yayınlamaz. Yayıncı manuel kontrolleri kullanır.
Bu ayrım herhangi bir platformun moderasyon sonucu için garanti vermez.

Paket, 7.0.4'teki ek dosyalar dahil bütün güncel dosyaları içerir. Katalogdaki eski
supplemental `files` listesi kaldırıldı; bu dosyalar yeni server/adapter kodunu
kurulumdan sonra eski sürüme döndüremez. Sürüm 7.1.0, SHA256 ve byte boyutu
paket tanımı ile sunucu kataloğunda aynıdır. Diğer oyun girdileri, Launcher ve
medya değerleri aynı kalır. Kayıtlı hediye seçimi/sayaçları AppData'da, görünüm ve
katılım tercihleri mevcut tarayıcı alanında korunur; paket kullanıcı kaydı içermez.

Kontroller: 117 Orbit regresyonu; üretim paketinden gerçek yerel Chrome açılışı,
arka plan/çarpışma/Q/temiz tur; ZIP dosya adları, CRC ve hash; mevcut Launcher'ın
yeni katalog girdisini kabulü ve gerçek katalog başlangıç/göç testi. Ek bağımsız
Launcher uyumluluğu ve sunucu kapısı sonuçları verification altında saklanır.
Gerçek TikTok LIVE, gerçek hediye teslimi ve Render dağıtımı bu yayın kapsamında
test edilmedi. Denemeler ayrı geçici veriler ve sentetik profiller kullandı.

Render kullanıcı tarafından dağıtılacak. Commit `[skip render]` taşır.
Dağıtım sonrası `/api/content/catalog` içinde Orbit 7.1.0 görülmelidir.
Geri dönüş: `content-bootstrap-pre-orbit-7.1.0.json` içindeki yalnız Orbit girdisini
geri almak ve katalog revision değerini yükseltmek; diğer güncel girdileri ezmemek.
Önceki 7.0.4 GitHub paketi değiştirilmedi.

Tam arşiv kurulumu ayrıca geçti: mevcut Launcher 8.0.7, 7.0.4 üzerinden 4.104 dosyayı çıkardı, mevcut ayarları korudu, 7.1.0'ı etkinleştirip açtı. QA endpoint'i QA ortam değişkeni verilse bile 404 kaldı. Bağımsız ortak yayın köprüsü ve paket seçimi iki testi geçti.
