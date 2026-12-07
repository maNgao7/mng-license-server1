Korku Seansı 0.1.0 · 7 Aralık 2026

Yayın modeli: TikMnG mod paketi + kullanıcıda kurulu Steam Last Call Market Demo, App 5603940 / build 27181954. Steam temel dosyaları veya native sesleri yeniden dağıtılmaz. Launcher 8.0.8 mod kurulumunu, ayrı yerel Steam kopyasını ve tek yetkili LIVE oturumunu yönetir.

12 hediye satırı, beğeni ve takip ayarları kullanıcının son kaydından yalnız hesap adı boşaltılarak alınmıştır. Mevcut kullanıcı dosyası varsa hiçbir varsayılanla değiştirilmez. İlk kurulumun aynı 12 satır ve ses ayarlarıyla açıldığı son ZIP üzerinden doğrulanmıştır.

Hediye görseli orijinal PNG’dir (7378×2155). Launcher’a da gömülüdür. Oyundaki B menüsü ayrı STA kaydetme kutusu açar. İletişim kutusunun açılışı görüldü; otomasyonda modal pencere hedefleme sınırı yüzünden gerçek Kaydet adımı tamamlanmış sayılmaz. Launcher dışa aktarma yardımcısının birebir bayt ve dosya koruma kontrolleri geçti.

Kaynak: source/ altındaki TikMnG C#, bridge, dağıtım ve kontrol kodları. Hazır WAV, seslendirme ve runtime dosyaları doğrulanan GitHub ZIP’inin support/ bölümündedir; temel Steam dosyaları ZIP’e dahil değildir. Yeniden üretim için source içeriğini çalışma alanında apps/last-call-market konumuna al, yayın ZIP’indeki kendi varlıklarını geri aç, belirtilen Steam demosuyla build.ps1 -GameRoot <ayrı oyun kopyası> çalıştır ve package-mod.py kullan. Runtime lisansları pakettedir.

Doğrulama:
- Tam mod release-gate.ps1 geçti; atomik varsayılan ayarlar, aynı olayın tekrar sayılmaması, beğeni/takip, ses aralığı ve etap/can geçişleri dahil.
- Launcher tam kapısı: 610 başarılı, 1 açıkça atlanan eski isteğe bağlı kontrol. Ek Market dağıtım/koruma kontrolleri: 3 başarılı.
- Son paket temiz klasöre açıldı; gerçek üretim owner girişi, tek Unity süreci ve 12 tam varsayılan doğrulandı.
- Gerçek Oyuna Başla düğmesi ilk 5 dakika / 3 yaratık turunu başlattı. Pencere başlığı ve boyutlandırma açık.
- Güncel Steam demosunda jumpscare, özel ses ve etap ileri/geri denemeleri kabul edildi. Bu kontroller çevrimdışıdır; yeni bir gerçek LIVE testi yapılmış sayılmaz.
- Paketlenmiş Launcher’ın ana kodu, hediye PNG’si ve katalogları derlenen kaynakla birebir eşleşti.

Geri dönüş: sorun halinde GitHub’da önceki Launcher v8.0.7 yeniden son sürüm seçilebilir ve katalog commit’i geri alınabilir. Kullanıcı ayarları AppData/TikMnG/LastCallMarket/v1 altında korunur; kaldırma veya geri dönüşte bu dizin silinmez. Render dağıtımını kullanıcı yapacaktır.
