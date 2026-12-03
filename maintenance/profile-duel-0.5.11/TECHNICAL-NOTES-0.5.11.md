# Teke Tek Profil 0.5.11

Oyun, launcher’ın seçili canlı yayın oturumuna abone olur. Bağlantı ve portre önbelleği launcher’a aittir. Oyun kendi TikTok bağlantısını açmaz. Hediye ayarları aynı kayıtta (profile_duel_gifts_v1) tutulur.

Oyuncu seçimi «Tümü» ile açılır. Seçim ekranı, yayın için launcher’ın döndürdüğü katılımcıları ve oyun açıkken gelen kimlikli katılım, takip, paylaşım, abonelik, yorum, beğeni ve hediye olaylarını birleştirir. Sadece sayısal izleyici toplamından profil üretmez. Portre gecikmesi veya bir önbellek okuma hatası kullanıcı adıyla seçimi engellemez.

Yeni bir hesap seçildiğinde oyun, bağlantı isteği tamamlanmadan önce o kanalın olaylarını dinler. Aynı hesaba yeniden bağlanmak aynı odadaki listeyi ve oyuncuları korur. Başka bir oda kimliği doğrulandığında eski odanın oyuncuları temizlenir. Başka bir hesap için bağlı durumu seçili kanalın bağlantısı olarak gösterilmez. Kontrol anahtarı, kaynak ve kanal süzgeçleri korunur. Bağlantı açılmış, ilk izleyici bekleniyor ve oyuncu seçilebilir durumları ayrı gösterilir.

Yeniden üretim ve doğrulama için tests/connected-picker.test.mjs ile tests/release-gate.ps1 kullanılır. Masaüstü launcher kontrolünde yerel test olaylarıyla her iki profil de seçildi, portreler gösterildi ve tur tamamlandı. Tek bir gerçek hesapta canlı oda doğrulanamadı.
