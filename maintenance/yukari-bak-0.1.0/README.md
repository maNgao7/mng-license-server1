# Yukarı Bak 0.1.0

TikMnG 8.0.0 içinde indirilen bağımsız Godot oyunu. Oyun motoru ZIP'e dahildir;
Steam gerekmez. On silah, bir milyon mantıksal balon, zaman bütçeli görünür
değişim ve tek yetkili olay/miktar sistemi kullanılır.

Kaynak `source` içindedir. Godot 4.7.2 ve `source/export_presets.cfg` kullanılır.
Yerel `.godot`, test logları ve model kaynaklarının geçici yedekleri taşınmadı;
çalışma zamanı GLB'leri, lisanslar ve geometri sözleşmesi doğrulaması korundu.
Kaynak modele ait üretim araçları yeni oyun bağımlılığı değildir.

Paket girişi `BalonluEv.exe` / `BalonluEv.pck` olup doğrudan launcher'ın
`two-new-games.cjs` adaptöründen açılır. `bridge/server.cjs` launcher Node
bağımlılıkları ve paylaşılan LIVE sahibiyle kullanılır; ikinci TikTok oturumu yok.
Kayıtlar `%APPDATA%/TikMnG/BalonluEv-Onizleme` altında kalır. Yeni kurulum
varsayılanlarında hesap adı/lisans/WIN toplamı yoktur. Var olan ayarlar ezilmez.

Gül +10.000 ve TikTok −10.000 dahil son 11 eşleşme, beğeni/takip ve ses
tercihleri başlangıç ayarıdır. Hedef WIN varsayılan 10, aralığı 1–9999;
toplam WIN 0–1.000.000.000 aralığında +/−/doğrudan alanla düzeltilebilir.
Bu işlem balon/silah/tur/yayın durumunu sıfırlamaz.

ZIP ve tüm dosyaların sağlaması kardeş manifestlerdedir. Kaynak tam sürüm
kapısı ve paket içi kontrolü ayrı çalıştırılır; gerçek LIVE hediyesi bu yayın
hazırlığında tekrar gözlenmiş sayılmaz.
