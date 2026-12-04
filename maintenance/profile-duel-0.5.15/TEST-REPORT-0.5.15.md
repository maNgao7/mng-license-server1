# Teke Tek Profil 0.5.15 doğrulaması

- Tam oyun sürüm kapısı: 48/48 test geçti, 0 başarısız.
- Gerçek Chrome’da bar bağlantısının altındaki ön izleme, oyuncu seçilmeden Gül/TikTok görselleri, iki aslan ve 0/0 rakamlarıyla görünür. Kopyalanan boş bar kaynağı boş kalır; ön izleme oyuncu veya puan oluşturmaz.
- Ön izleme kontrol anahtarı taşımaz, profil seçme aracı içermez. Gerçek oyunun aynı yerel durum akışını okur; tek LIVE aboneliği korunur. Tekrarlanan aynı hediye bir kez sayılır ve hem ön izleme hem ayrı bar aynı rakamı gösterir.
- Ön izlemenin kopyalama satırının altında bulunması ve 390 px pencerede taşmaması ölçüldü. Mevcut profil, hediye ayarı, aslan/alev, bitişte sıfırlama ve doğru kazanan testleri geçti.
- Bu sürümde gerçek TikTok hediye teslim testi yapılmadı. Render dağıtımı kullanıcıya bırakılır.
- Son ZIP açıldıktan sonra aynı iki kaynak ve yeni bar ön izlemesi testi 1/1 geçti. Kaynak ve arşivdeki tüm çalışma dosyalarının boyut/SHA-256 değerleri eşleşti. Değişen çalışma dosyaları yalnız launcher.html, styles.css ve widget.mjs'dir; puanlama ve LIVE bağlantı kodu değişmedi.
- Tam sunucu sürüm kapısı ve paket bütünlüğü kontrolü geçti; mevcut 6 isteğe bağlı test atlandı. Önceki katalog tam yedeklenerek bir kez yükselir; özel yönetici düzenlemeleri ve diğer oyunlar korunur.
