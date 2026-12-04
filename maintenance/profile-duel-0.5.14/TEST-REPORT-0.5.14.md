# Teke Tek Profil 0.5.14 doğrulaması

- Oyun sürüm kapısı: **48/48 yerel otomatik test geçti**, çıkış kodu 0.
- Gerçek Chrome ile eski 12/10 px köşeli profil çerçeveleri, fotoğrafların arasındaki dairesel saat, gizli kullanıcı/FPS/puan/durum yazıları ve duraklatmada donan sayaç kontrol edildi. Profil görünümünde puan yok.
- Ayrı bar kaynağında solda yeşil Gül (5655), sağda turuncu TikTok (5269), hediye yanında büyük sayılar ve içe bakan 34 px aslanlar doğrulandı. Test aktarımı iki hediye için farklı, gerçek paket görsellerini kullanır. Büyüyen rakamlar ve 320/640 px boyut değişiminde aslanlar rakamların üzerine gelmez.
- Öndeki aslanın katmanlı alevi, iki tarafın öne geçmesi, beraberlik/duraklatma/bitişte sönme ve azaltılmış hareket ayarı kontrol edildi.
- Launcher 8.0.2'nin değiştirilmemiş belge üreticisi ve aktarımı iki kaynağı aynı turdan besledi. Tek ortak LIVE aboneliği kullanıldı; aynı hediye tekrarında ek puan verilmedi, yeni farklı hediye normal sayıldı.
- Süre sıfıra indiğinde yeni sunucu özeti beklenmeden bar 0/0 ve %50 olur. Sonuç geldikten ve kaybeden profil kaldırıldıktan sonra bar sıfır görünür. Bitişten hemen önceki hediye bir kez sayılır; bitiş anındaki hediye sayılmaz. Asıl sonuç puanları doğru kazanan için korunur.
- İki ayrı bağlantı bölümü, doğru profil/bar adreslerini kopyalama ve 390 px dar pencerede kutuların taşmaması kontrol edildi. Önceki hediye ayarı, profil yeniden deneme, seçim, süre birimi, tekrar olay ve temiz yeni tur testleri korundu.
- Ekran görüntülerindeki portreler yerel örneklerdir. Gerçek TikTok yayını, gerçek hediye teslimi veya yayın ihlali sonucu bu sürümde sınanmadı. Render dağıtımı kullanıcıya bırakılır.
- Son ZIP açıldıktan sonra Launcher 8.0.2 ile aynı profil/bar aktarım testi **1/1 geçti**, çıkış kodu 0. Arşivdeki her dosyanın boyutu ve SHA-256 değeri kaynak manifestiyle eşleşti.
- Sunucu tam sürüm kapısı ve gerçek paket bütünlüğü denetimi geçti; mevcut 6 isteğe bağlı test atlandı. Katalog geçişinin dar testleri 145 geçti / 0 başarısız / 1 isteğe bağlı atlandı. Tam önceki katalog yedeklenerek bir kez yükselir; özel yönetici düzenlemeleri, lisans depolama düzeltmeleri, Launcher 8.0.2 ve diğer oyunlar korunur.
- Bağımsız son incelemede inline aktarım uyumluluğu, Gül/TikTok kimliği, gerçek puanları koruyan sıfırlama ve gözlemci temizliği için somut regresyon bulunmadı.
