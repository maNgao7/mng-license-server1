# TikMnG 7.0.41 acil lisans bağlantısı düzeltmesi

Bu dar katman maintenance/launcher-7.0.40 tam kaynağı üzerine uygulanır.
Yeni main.js, lib/license-server.cjs, license-server.txt, package.json ve kilit dosyası bu katmandan alınır. Diğer oyun, görsel ve bağlantı kodları 7.0.40 ile aynıdır.

Kök neden: 7.0.40 yayımlanmış app.asar içinde license-server.txt yoktu. Eski varsayılan localhost:4000 olduğundan lisans istekleri bulut sunucusuna gitmiyordu. Yeni varsayılan HTTPS üretim adresidir. Açık test/yerel ortam override sırası korunur. Yetki, lisans ve TLS doğrulaması değişmedi.

Üretim bağımlılıkları ayrı derleme dizininde kilit dosyasından npm ci --omit=dev --ignore-scripts --no-audit --no-fund ile kuruldu. Electron 31.7.7, electron-updater 6.8.10 ve electron-builder 24.13.3 korunur.

Kontroller: tests/release-gate.ps1 518/518; kök sunucu tests/release-gate.ps1 -RequireReleaseIntegrity çıkış 0. Değişmeyen Hapisten Kaç fikstürü ve fast-check yolu 7.0.40 ile aynıdır. tools/verify-packaged-license.cjs <resources/app.asar> gerçek paket dosyalarını inceler; dört dosyayı kaynakla SHA-256 karşılaştırır. Eksik sunucu dosyasında paket kontrolü başarısız olmalıdır.

Yönetici önizlemesi: 7.0.41 paketli temiz/ayrı oturum gerçek üretim sunucusuna ulaştı ve bilerek geçersiz test anahtarını reddetti; deneme oturumu kapatıldı. Kurulu 7.0.40 oturumu resources/license-server.txt geçici onarımı sonrasında gerçek lisansı kabul etti ve @sauderler bağlantısını kurdu. Gerçek hediye teslimi bu acil düzeltmenin kanıtı değildir.

Geri dönüş: 7.0.40 kaynağı ve release korunur; o sürüm kullanılacaksa eksik adres dosyası ayrıca onarılmalıdır. Yeni paket doğrulama kapısı kaldırılmaz. GitHub yayını yetkilidir. Render dağıtımı kullanıcı tarafından yapılır; bu acil istemci düzeltmesi Render dağıtımı gerektirmez.
