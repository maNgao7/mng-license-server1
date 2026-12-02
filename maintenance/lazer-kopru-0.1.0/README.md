# Lazer Köprü 0.1.0

Manuel isim/kalp ve lazer gösterisi. TikTok bağlantısı veya otomatik hediye
eylemi yoktur. Kontrol penceresi ile 9:16 gösteri penceresi ayrı kalır.
Paket girişi `LazerKopru.exe`; iki pencere hazır olduğunda
`TIKMNG_GAME_READY lazer-kopru` işareti yayımlanır.

`source` uygulama kaynağıdır. `package-tools` paket hazırlama betikleri ve
manifestleri içerir. Electron 31.7.7 Windows x64 dağıtımı yapılandırmadaki
yerel yoldan sağlanır. Paylaşılan eski araç dizinleri ürün bağımlılığı değildir.
Three.js r170, Noto fontu ve lisansları oyun paketindedir. Arka plan mevcut
referanstan hazırlanmış fotoğraf üstü gerçek zamanlı katmanlardır; serbest
gezilen tam 3B köprü iddiası yoktur. Yeni launcher kapağı ayrı görseldir.

Ayarlar `%APPDATA%/TikMnG-Lazer-Kopru-Onizleme/settings/settings-v1.json`
altında atomik saklanır; kuyruk yeniden açılışta oynatılmaz. Paket ZIP'i başka
bir Türkçe/boşluklu dizine açılıp test edildi. Kontrol/gösteri ayrımı, isim/kalp/
animasyon, boş bitiş, ayarların yeniden açılışı ve tek uygulama kilidi doğrulandı.
Tam ZIP sağlamaları `package-manifest.json` ve `package-descriptor.json` içindedir.
