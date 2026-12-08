# TikMnG Lazer Köprü · 0.1.2

## Açılış

`Baslat.ps1` mevcut TikMnG Electron çalışma zamanıyla açar. Tek uygulama iki pencereyi yönetir:

- **Görüntü**: 9:16, yalnız gece köprüsü/kamera görüntüsü ve lazer. Menü, logo, düğme, bildirim ve kullanıcı adı listesi yoktur. Görüntü penceresi yayına veya kayda verilir.
- **Kontrol**: yazı, imlece kalp ekleme, süre, lazer animasyonları, gösteri sırası ve atmosfer ayarları. Bu pencere görüntüye gömülmez. X ile gizlenebilir; görüntü penceresinde B ile geri gelir. F11 görüntüyü tam ekran yapar.

İsmi yaz, **Kalp ekle** düğmesine bas, ikinci ismi yaz ve **Yazıyı yansıt** düğmesine bas. Kalp `♡` olarak imlecin bulunduğu yere eklenir. 40 karaktere kadar Türkçe isim ve yazı; yazı lazerin okunurluğu için büyük harfle gösterilir. Yazı sağdaki giriş noktasından çıkar, köprü yüzeyi boyunca sabit hızla sola ilerler ve soldaki çıkış noktasında kaybolur. Giriş/çıkış noktaları kontrol penceresinde yüzde olarak ayarlanır; bu işaretler görüntüye çizilmez. Geçiş/gösteri süresi 2–30 saniye; süre uzatıldığında akış yavaşlar. Tavşan, kanatlı kalp ve kelebekler ayrı düğmelerle başlatılır, yazı varsa onunla birlikte gösterilir. Eklenen gösteriler sırayla oynar. Sonrakine geç ve Gösteriyi bitir kuyruğu yönetir. Uygulama açılışta önceki kuyruğu otomatik oynatmaz.

Gösteri çevrimdışı açılır; tüm gösteri kontrolleri elle yapılır. **Hediye Çubuğu** sekmesinde isteğe bağlı olarak Launcher’ın ortak yayın hesabına bağlanılır. Hediyeler ayrı HTTPS widget bağlantısındaki ortak çubuğa gider; hiçbir kullanıcı adı, profil veya elle başlatılan gösteriyle eşleştirilmez. Oyunun ayrı TikTok SDK oturumu yoktur. Yerel HTTP yalnız 127.0.0.1'de çalışır; iki pencere bu tek yerel sunucuyu paylaşır. Tarayıcı regresyonunda harici ağ isteği 0 olarak doğrulandı. Görüntü `/show`, kontrol `/` adresindedir.

## Atmosfer

Suda dalga kırılması ve dinamik yansımalar, iki yönde otomobiller/farlar/stoplar ve ara sıra kamyonlar var. Kamera hafif tekne hareketiyle dönüp yükselir; arka plan, araçlar ve lazer aynı kamerayla hareket eder. Su, tekne salınımı, trafik, ışınlar ve parlaklık ayrı değişir. Görüntü yüksek/dengeli olarak ayarlanabilir.

## Gerçekçilik ve kaynak

Bu önizleme **Three.js r170 WebGL ile fotoğraf üzerinde hareketli katmanlar** kullanır. Tam 3B modellenmiş veya serbest kamerayla gezilen bir köprü değildir. Kaynak fotoğraf ve videolar kullanıcının gönderdiği referanslardır. İlk görsel kullanıcı tarafından yetersiz bulundu; güncel `bridge-reference-v2.webp`, kullanıcının gerçek referans fotoğrafından temiz bir sahne olarak image_gen ile hazırlandı. Yazı/kalp/eski ışınlar ve filigran arka plandan çıkarıldı; yeni lazer yazıları gerçek zamanlı vektör olarak çizilir. Su/kamera/trafik de gerçek zamanlıdır. İlk bitmap dosyaları kaynak/prova olarak saklanır; oyunda yalnız v2 WebP kullanılır.

Gerçek lazer görünümünde kalın yeşil dolgu kullanılmaz. İnce ışık çekirdeği, dar parlama, yüzeye uyan eğim ve kontrollü ışın katmanı vardır. Üstüne yeni isim boyanmış video oynatılmaz. Lazer vektörlerinin font kaynağı Noto Sans Regular, SIL OFL; `assets/NOTO-OFL.txt`. Three.js kaynak kopyası `D:/TikMnG-GitHub-Araclari/three-r170`, MIT lisansı `assets/THREE-LICENSE.txt`. `laser-glyphs.json` bu Noto fontunun vektör konturlarından üretildi. Yeni çalışma zamanı bağımlılığı indirilmedi. Yerel fontkit ve sharp yalnız vektör çıkarma/format hazırlığında kullanıldı; bunlar oyunun bağımlılığı değildir.

Gösteri kuyruğu işi yardımcı ajana verildi; kota nedeniyle tamamlanamayan bölüm ana çalışma içinde tamamlandı ve test edildi. Ajanın dosya çıktısı bağımsız doğrulanmadan başarı sayılmadı.

## Kayıt ve test

Ayarlar `%APPDATA%/TikMnG-Lazer-Kopru-Onizleme/settings/settings-v1.json` içinde şema 1 olarak atomik yazılır. Bozuk dosya varsayılana döner, kayıt hatası kullanıcıya bildirilir. Gösteri kuyruğu kalıcı değildir. Tek uygulama kilidi ikinci açılışı mevcut iki pencereye yönlendirir.

`tests/release-gate.ps1`: sözdizimi, kuyruk/ayar/yerel API regresyonu, iki ayrı tarayıcı görünümü, gerçek Electron pencere ve yeniden açılış testleri. Raporlar `qa/separate-views-report.json` ve `qa/native-report.json`. Bu ölçümler yerel önizleme içindir; farklı makinelerde aynı FPS garanti edilmez. Görsel kalite son kullanıcı değerlendirmesine açıktır. GitHub veya Render yayını yapılmadı.

0.1.2: Su ve tekne salınımı %300’e kadar ayarlanır; eski ayar değerleri korunur. Hediye hedefi ayrı kaydedilir. Widget URL’si Hediye Çubuğu sekmesinden hazırlanıp kopyalanır. Kopyalama sırasında yayın kaynağı hazır olmalıdır. Gösteri için yayın bağlantısı zorunlu değildir.
