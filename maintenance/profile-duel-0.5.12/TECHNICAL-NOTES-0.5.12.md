# Teke Tek Profil 0.5.12

OBS bağlantısı ilk durum gelene kadar şeffaf açılır. Oyuncu seçimi yayına ulaştığında ilgili tarafta portre ve kullanıcı adı görünür. İki taraf da seçilince süre ve puan dengesi görünür. Seçim kaldırılınca aynı açık bağlantı güncellenir. Launcher içindeki seçim düğmeleri, yerel kontrol oturumu doğrulandığında açılır.

FPS rakamı 14 piksel, lider çubuğu 9 piksel yüksekliğindedir. Çubuktaki açık renkli hareketli işaret puanların dağılımını, ortadaki sabit çizgi beraberlik noktasını gösterir.

Birbirine bakan iki aslanın kutusu 28×28 pikseldir. Aslanlar çubuğun ayrım noktasını birlikte takip eder ve uçlarda görüntünün içine sınırlanır. Öndeki aslan canlı turda ağzını açıp kısa bir alev çıkarır. Beraberlik, duraklama ve tur sonunda iki ağız da kapanır. Hareket azaltma tercihinde alev sabit kalır. Optimize edilmiş şeffaf PNG, CSS içine gömülüdür ve launcher'ın mevcut HTTPS widget belge üretiminde de görünür.

Yayın oturumu ve portre önbelleği launcher'a aittir. Oyun seçili hesabın olaylarını ortak abonelikten alır. Her olayın kimliği puan tekrarını önler. Hediye ayarları launcher kullanıcı verilerindeki `profile_duel_gifts_v1` kaydında, portreler `widget-portraits-v1` altında tutulur. OBS bağlantısı ile yerel widget aynı görünüm kodunu kullanır.
