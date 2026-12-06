# Orbit 7.1.0 yeniden üretim

`source/`, onaylanan 7.1.0-preview.2 kaynaklarının ve yeni paketleme aracının
değiştirilmemiş byte snapshot'ıdır. Test yolları bu kaynak snapshot'ı içindir.
`source-hashes.json` snapshot'ı, `package-manifest.json` ise üretimdeki her dosyayı
doğrular. Önizleme sürüm adı üretim paketinin sürüm adı değildir.

Mevcut Orbit 7.0.4 paketinden public/assets, public/icons ve node_modules alınır.
67 ilave video, aynı repodaki orbit-manual-preview-20261206/background-library.json
kaynak listesi ve hash'leriyle; 71 poster, üretim arşivindeki public/background-previews
klasörüyle geri konur. catalog/gifts.json ve gift-assets içindeki resimler üretim
arşivinden doğrulanır. Kullanıcı AppData klasörlerini kaynak olarak kullanmayın.

Önce bütün dosyaların hash'lerini manifest ile karşılaştırın. Source gate:
`pwsh -NoProfile -File tests/release-gate.ps1`. Node ve paket bağımlılıklarının
sürümlerini yükseltmeden yeniden kullanın.

`node tools/build-release.cjs <source> <yeni-paket-klasörü> <manifest.json>`
ile kaynak dışındaki BOŞ bir klasöre üretim yapılır. Araç junction'ları gerçek
dosyaya çevirir; QA olay endpoint'ini ve QA istemci alias'ını çıkarır; health ve
iki package metadata dosyasını 7.1.0 yapar. Eylem deneme menüsü korunur.
Arşivde package.json/server.js doğrudan kökte bulunur; bir üst klasör eklenmez.

Yayınlanan arşiv: `orbit-7.1.0/mng-orbit-7.1.0.zip`. Boyut ve SHA256 için
archive-proof.json yetkilidir. `verification/` yerel/sentetik kontrolleri içerir;
gerçek LIVE veya kullanıcı Render dağıtımını ispatladığı iddia edilmez.
