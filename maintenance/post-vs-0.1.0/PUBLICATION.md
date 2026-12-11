# Gönderi VS 0.1.0 — Launcher 8.0.23

Gönderi VS ayrı yeni oyundur. Turnuva bu yayında bulunmaz. Steam, bağımsız
Node kurulumu veya bir geliştirici klasörü gerekmez. Launcher paketi indirir,
SHA-256 ve boyutunu doğrular ve kendi Electron motorunda açar.

Yayın oturumunun sahibi Launcher'dır. Oyun yalnız ortak sunucuya abone olur;
ikinci TikTok bağlantısı oluşturmaz. Dört HTTPS görünümü vardır: gönderiler,
hediye barı, ücretsiz 1/2 sohbet oylaması ve katılım sırası. Hediye gönderenin
kimliği yarışmacı atamaz; Gönderi VS kazananını yalnız sohbet oyları belirler.

Oyun arşivi `archive-proof.json`, çalışma dosyaları `package-manifest.json`
ile kayıtlıdır. `source` arşivin açılmış çalışma kaynağıdır. Paketleyici
`source/tools/package-launcher.mjs`; kurulan pakette yayın belgesi hazırdır.
Kaynak geliştirirken belge yeniden üretilecekse mevcut esbuild gerekir;
oyunu açmak için oluşturma aracı yüklenmez.

Oyun ayarları Launcher kullanıcı verisinin `post-vs/settings-v1.json` dosyasında,
portreleri `post-vs/portraits` altında tutulur; indirme sürüm klasöründen ayrıdır.
Küçük fotoğraf mevcutsa görünür kalır ve gerçek HD hazır olduğunda yerinde
değişir. Görsel talepleri maç veya puanlamayı bekletmez.

Temiz kurulumda gerçek GameLibrary indirme/kurma, 77 dosyanın özeti, yeniden
indirmeden açılış ve gerçek Electron penceresi doğrulandı. Ortak bağlantı
protokolündeki sentetik olaylar, kabul edilen katılımlar ve röle adresinden
çözülen iki 640×640 portre `clean-install-proof.json` içinde kayıtlıdır.
Gerçek TikTok olayı gönderilmedi. Gerçek internet veya sağlayıcı kesintileri
için kesintisiz bağlantı garantisi verilmez.

Launcher kapısı 725 başarılı, 1 mevcut atlama; oyun kapısı 224 başarılı,
1 mevcut atlama; sunucu kapısı sıfır hata ile tamamlandı. Ekran ve varlık
kayıtları sürümün doğrulama dosyalarındadır.

Web sürümünde yeni ücretsiz deneme kampanyası kapalıdır. Sürpriz Kutu
düğmeleri, penceresi ve istemci yüklemesi kaldırıldı. Daha önce başlamış
denemelerin mevcut sona erme tarihleri ve ücretli lisanslar korunur.

Geri alma: Launcher v8.0.22'ye dönülebilir. Oyun verisi ve lisans kayıtları
silinmez. Render dağıtımı GitHub commit'i üzerinden kullanıcı tarafından
yapılır; GitHub yayını tek başına canlı web sunucusunu değiştirmez.
