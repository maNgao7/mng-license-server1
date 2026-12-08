# 8.0.13 — ayrı hediye çubuğu ve çalışan demo kopyasının korunması

Lazer Köprü 0.1.2 için yeni hediye çubuğu HTTPS widget bağlantısı eklenir. Yayın bağlantısının sahibi Launcher’dır; oyun yalnız açıkça Bağlan seçildiğinde aynı sahibin akışına abone olur. Gösteri çevrimdışı açılır. Widget yalnız hediye kimliği, adı, adedi ve ortak hedefi taşır; kullanıcı adı, portre, sıra veya elle yazılan gösteri metni taşımaz. Hediyeler gösteri başlatmaz.

Su ve tekne hareketleri %0–300 aralığındadır. Önceden kaydedilen değerler değişmez. Salınımın yüksek değerlerinde görüntü kenarları güvenli çerçevede kalır.

Steam demosu sürümü değişince Havuç, Korku Seansı ve Hapisten Kaç önceki tamamlanmış, doğrulanmış ayrı kopyayı kullanır. Paket ve native uyumluluk denetimleri devam eder. HMAC ile doğrulanan kayıt, aynı temel dosya indeksi ve her temel dosyanın gerçek SHA-256 değeri gerekir. Korku Seansı’nda pencere ayarı için onaylanan dönüştürülmüş dosya hash’i kontrol edilir. Ring mevcut native-game içindeki sabit native hash’i hem Launcher’da hem kendi hazırlayıcısında denetler. Forza ve Yaratık Arena da tamamlanmış yerel kopyayı tam dosya denetiminden sonra korur. Sesli Sürüş (CAAAHR) artık destek paketi doğrulandıktan sonra Steam temel dosyalarını Steam sürücüsünde ayrı kopyaya alır. Temel dosya listesi HMAC ve SHA-256 ile korunur; özgün Steam klasörüne mod veya token yazılmaz. Kayıtlı yayın ayarları aynı kullanıcı veri klasöründe kalır.

Bu davranış ilk kuruluma bilinmeyen Steam sürümünü kabul ettirmez. Steam demosunun kurulu olması gerekir. Temel oyun dosyaları bu paketlerle dağıtılmaz. Eksik, bozuk veya yeni paketin indeksiyle eşleşmeyen yerel temel eski sürüm diye çalıştırılmaz. Kullanıcının eylemleri ve kayıtları değiştirilmez.

Havuç 0.1.7 gerçek test kopyasında, kurulu Steam 27215856 olmuşken onaylanan 27208859 kopyası korunmuştur: 45 temel dosya, sıfır kopyalanan bayt, kayıtlı eylemler değişmedi. Diğer oyunlarda güncellenen Steam ve hasarlı yerel kopya senaryoları sentetik testlerle sınandı; bu gerçek yeni demo native sertifikası değildir.

Lazer: birim testleri, gerçek loopback ortak SSE, yerel ve HTTPS relay biçimindeki widget taşıması, gerçek tarayıcı, 9:16 temiz görüntü, paketli iki pencere, tekrar açılış ve tek süreç sınandı. Gerçek TikTok yayını veya gerçek hediye gönderimi bu çalışmada kullanılmadı.

Genel indirme: 24 katalog oyunu; 23 gerçek GameLibrary kurulumu ve Gelene Geçene’nin ayrı eski kurulum yolu. 387 yayımlanmış varlık kontrolü, 26 ZIP yol doğrulaması. Bu kontrol bütün oyunların oynanışının baştan sona test edildiği anlamına gelmez.

Geri dönüş: yeni hata halinde 8.0.12 ve Lazer 0.1.1 yayımları tutulur. Katalog geri alınır; kullanıcı eylem ve oyun kayıtları silinmez. Render dağıtımı kullanıcıya bırakılır.
