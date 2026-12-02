# TikMnG 8.0.0

Bu kaynak katmanı doğrulanmış `launcher-7.0.41` üstüne uygulanır. Tam temel için
7.0.40 notlarındaki 7.0.38/7.0.39/7.0.40 sırası, ardından 7.0.41 lisans katmanı
ve bu katman kullanılır. Çalışan derleme dizini `outputs/launcher-update-8.0.0/launcher`.
Mevcut npm-ci üretim bağımlılıkları bire bir korundu; Electron 31.7.7,
electron-updater 6.8.10 ve electron-builder 24.13.3 değişmedi. Kurulu kullanıcı
uygulamasından bağımlılık kopyalanmadı. Eski motor/mod paketleri değişmedi.

Yukarı Bak ve Lazer Köprü 0.1.0 paketleri SHA-256 ve byte uzunluğuyla doğrulanır.
Yukarı Bak Godot 4.7.2 motorunu içerir; launcher'ın tek LIVE sahibine yerel,
kimlik doğrulamalı bağlantıyla bağlanır. Lazer Köprü iki pencereli manuel
Electron uygulamasıdır; LIVE/hediye bağlantısı açmaz. Her oyunda başlangıç
hazır işareti beklenir, hata ve zaman aşımı kullanıcıya iletilir. İkinci Oyna
tıklaması aynı oturuma döner. Oyun verilerinin mevcut AppData yolları korunur.

Web sekmesinde yalnız profile-duel, profile-contest, puanlama ve vs bulunur.
Diğer oyunlar TikMnG sekmesindedir. Yeni kapaklar `artwork-delta.json` ile
belgelenir. Yukarı Bak hediye PNG'si kullanıcının düzelttiği son dosyadır.

Bağlantı düzeltmesi: aynı hesap yeniden seçildiğinde/saklandığında ve başka
hesap listeden silindiğinde mevcut LIVE sahibi durdurulmaz. Gerçek hesap
değişimi ve açık Bağlantıyı kes komutu eski oturumu kapatır. Rapor son
DNS/TLS/HTTP hatasını stop/restart sonrasında korur; izinli kontrol eylemini,
iptal aşamasını ve geçen süreyi kişisel veri olmadan kaydeder. Toplam 40 kayıt
sınırı vardır. TLS doğrulaması, sistem DNS'i ve erişim izinleri gevşetilmedi.
Gönderilen 7.0.41 raporu başarısız bilgisayarın kök nedenini kanıtlamaz;
8.0.0'dan yeni hata raporu gerekebilir. Bu sürümde gerçek LIVE teslimi yeniden
test edilmiş sayılmaz.

Kontroller: 550 launcher regresyonu; Godot tam release-gate -Visual ve
paket içindeki yeni ayarlar/WIN/PNG kontrolleri; Lazer taşınabilir ZIP native
kapısı; gerçek paketlenmiş app.asar üzerinden iki oyun hazır/kapanış kontrolü.
`verification` altında dosya sağlamaları ve kişisel veri içermeyen sonuçlar var.
Yönetici önizlemeleri ayrıdır; kullanıcı lisansı veya kayıtlı ayarları değiştirilmez.

Geri dönüş için v7.0.41 ve önceki katalog saklandı. Yeni yayın katalog geçişi
yalnız tam önceki varsayılanı günceller; yönetici özel düzenlemeleri korunur.
GitHub yayını yetkilidir. Render dağıtımı için teslim edilen commit kullanılır.
