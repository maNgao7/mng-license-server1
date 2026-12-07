Korku Seansı 0.1.1 · Steam demo açılış düzeltmesi

Steam 27201904'e geçince Launcher'ın 27181954 için sabitlenmiş denetimi yeni kurulumu durduruyordu. Masaüstündeki eski özel oyun kopyası bu denetimden geçmediği için çalışmaya devam ediyordu.

Mod güncel Mono assembly'leriyle yeniden derlendi. Üç native hash ve Unity PlayerSettings.resizableWindow için tek baytlık dönüşüm yeniden doğrulandı. Asıl Steam dosyaları değiştirilmedi ve pakete alınmadı.

Launcher 8.0.9 uyumluluk kanıtını, güvenilir katalogdaki ZIP özetiyle doğrulanan oyun manifestinden okur. Kanıtın build'i, native hashleri, pencere dönüşümü ve derlenen TikMnG DLL özeti manifest indeksleriyle eşleşmek zorundadır. Gerçek dosyalar yerelde ayrıca özetlenir. Bilinmeyen demo sürümleri otomatik kabul edilmez. Böylece sonraki incelenmiş mod paketleri yalnız native pinler için yeniden Launcher çıkarmayı gerektirmez.

Son ZIP temiz klasöre kuruldu; üretim Launcher owner girişiyle gerçek açılış, B panelindeki 12 hazır eylem, Oyuna Başla, geri sayım ve üç aktif yaratık görüldü. Gerçek kullanıcı ayarları değişmedi. Ayrıca eski 0.1.0 oyun kopyası 0.1.1'e onarıldı; mevcut eylemler korundu ve ikinci açılışta sıfır dosya yeniden kopyalandı.

Tam mod kapısı geçti. Bu kontroller çevrimdışıdır; yeniden gerçek LIVE testi yapılmış sayılmaz. Render dağıtımını kullanıcı yapacaktır.
