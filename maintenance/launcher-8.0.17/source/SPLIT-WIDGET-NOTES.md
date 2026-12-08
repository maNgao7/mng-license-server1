# TikTok VS iki kaynak desteği — dar Launcher uyumluluk adayı

Bu klasör yayınlanmış Launcher değildir. 8.0.4 çalışma kopyasından ayrılmıştır;
sürüm/kurulum/portable/latest.yml veya sunucu kataloğu yayımlanmadı. Yeni iki
görünümü eski Launcher'ın gömülü VS belgesi sağlayamadığı için bu uyumluluk
değişikliği gereklidir.

Ürün dosyalarında fark yalnız `lib/game-widget-host.cjs`,
`lib/game-widget-specs.cjs`, `lib/native-game-widget.cjs` ve yeni
`renderer/widgets/native/vs-split.html` belgesidir. Teke Tek dosyaları ve CSP
istisnası değiştirilmez. VS'nin mevcut mode=vs adresine yalnız
`view=profiles` veya `view=bar` eklenir; diğer görünüm/oyunlar aynı kalır.

İki kaynak mevcut tek oyun WebSocket'ini izler. Yeni LIVE sahibi veya puanlayıcı
oluşturulmaz. Oyunun yetkili `barState` verisi sınırlı alanlarla aktarılır;
hediye görselleri ve arka planlar mevcut kanal doğrulamalı kaynak yollarından
gelir. Yeni görüntülerde boş profil ve varsayılan oyuncu etiketleri gösterilmez.

Hedefli regresyon: eski VS/Puanlama görünümleri, fotoğraf yenileme, arka plan
video aralıkları, kanal değişimi, kapanış, yeni iki görünüm ve bar sayımı.
Bu gerçek Launcher host/transport kodunu yerel relay biçimli yolda sınar;
üretim HTTPS/Render ya da gerçek TikTok hediyesi testi değildir.

Tüm eski Launcher testleri bu klasöre kopyalanınca kendi eski göreli sürüm
klasörlerini bulamadığından genel test kümesi yayın kapısı olarak geçmedi.
Dar uyumluluk testleri ayrı raporlanır. Bu adayı kuruluma dönüştürmeden önce
yayınlanan Launcher tabanıyla bütünleştirme ve normal paket kontrolü gerekir.

5 Aralık profil düzeltmesi: yalnız ayrı VS profil belgesinde büyük ortak panel
kaldırıldı; ince renkli, köşeleri yuvarlak portreler ve küçük açık renkli saat
kullanılır. Seçilen arka plan videosu korunur. Aynı kişinin çözülmüş fotoğrafı,
sonraki küçük görselle değiştirilmez. 1024 px fotoğraf koruma, 320–1280 px
yerleşim, arka plan oynatma, iki kaynak ve relay/yerel yetkili yollar için
`vs-split-native.browser.cjs` ile `vs-split-native.test.cjs`: 7 başarılı, 0 hata.
Eski VS, Teke Tek ve Puanlama belgelerine bu görsel değişiklik uygulanmadı.
