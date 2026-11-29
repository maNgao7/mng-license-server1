# Fetih 0.1.6 ve Teke Tek Profil 0.5.9

Yalnızca iki oyun paketi ve içerik kataloğu güncellenir. Launcher sürümü ve diğer oyunlar korunur. Render dağıtımı kullanıcıya bırakılmıştır; commit mesajı `[skip render]` taşır.

## Paket bütünlüğü

| Oyun | Dosya | Bayt | SHA-256 |
| --- | --- | ---: | --- |
| Fetih 0.1.6 | Fetih-Windows-x64.zip | 178152718 | `443dcf3309b118e4d0fa53c8d362ad27ebdccf466171e8023c939c550ff8a175` |
| Teke Tek Profil 0.5.9 | profile-duel.zip | 124825 | `ee47318793e3eeb3b77417610edd218df0726580bd7fcdef17946ae46ea5cfb0` |

Her iki dosyanın GitHub asset özeti yerel paketle eşleştirilir. Katalog revision `2026112904` kullanır. Önceki yayımlanmış kataloglar ayrı baseline dosyalarında korunur. Yalnızca hiç değiştirilmemiş draft/published çiftleri otomatik yükseltilir; yönetici düzenlemelerine dokunulmaz.

## Doğrulama

Fetih: Godot sözdizimi ön kontrolü, tam `tests/release-gate.ps1`, gerçek paket exe çıkış kodu 0, iki harita, 711 eşzamanlı savaş/kayıt kontrolü, yeni harita ve helikopter cephe sınırı regresyonları, 607 mevcut karma muharebe görsel kontrolü, ses/füze/hediye/temiz tur kontrolleri ve üç ortak yayın köprüsü testi geçti. Kurulum doğrulaması 0.1.5→0.1.6, sıfırdan kurulum, kullanıcı ayarları/kayıtları ve diğer oyun işaretçisinin korunması ile tekrar kurulumu içerir. Eski birleşecek dünya bölgelerinin sahipliği çelişirse kaynak kayıt korunur; mevcut Yeni tur onayı tam yedekten sonra boş haritaya geçer.

Teke Tek: 0.5.8’in normal Başlat düğmesinde kaybolan iki portresi önce yeniden üretildi. Dar adaptör düzeltmesinden sonra 40/40 otomatik kontrol, native/yerel widget/host relay kontrolü, 23 dosyalı ZIP doğrulaması ve çıkarılmış paket açılışı geçti. Puanlama, süre, event tekrarı ve tur kuralları değiştirilmedi.

@jezzy.pubg üzerinde mevcut tek launcher sahibi kullanıldı. Fetih adayında 7 hediye, 87 beğeni olayı, 3 takip ve 35 sohbet gözlendi; 7 hediye bekleyen onay listesine girdi. En yüksek poll→liste süresi 33 ms idi; bu uçtan uca TikTok gecikmesi değildir. Teke Tek adayında iki gerçek JPEG, 719×719 ve 896×896, normal Başlat öncesi ve sonrasında oyunda ve yerel widget’ta görünür kaldı. On saniyelik tur bitişi ve temiz yeni tur geçti. Ek TikTok SDK bağlantısı açılmadı.

Dağıtılmış HTTPS/OBS widget teslimi ve yeni Teke Tek sürümünde yapılandırılmış canlı hediye puanlaması ayrıca kurulmuş sayılmaz. Profil düzeltmesi yerel ve mevcut ortak canlı portre yolu ile doğrulanmıştır; sunucu dağıtımı sonrası yayımlanmış widget son kontrolü ayrı yapılabilir.

Ayrıntılar `maintenance/fetih-0.1.6` ve `maintenance/profile-duel-0.5.9` altında. Test profilleri, portre görüntüleri, oturum adresleri, token’lar ve gerçek kayıtlar dağıtım paketine veya depoya alınmamıştır.
