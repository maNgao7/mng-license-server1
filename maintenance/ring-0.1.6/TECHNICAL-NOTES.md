# Ring 0.1.6 — yerel uyumluluk düzeltmesi

7 Aralık 2026. Yalnız yerel yayın hazırlığıdır. GitHub, release ve Render üzerinde değişiklik yapılmadı. Carrot, Uslu, Halay ve gerçek kullanıcı ayarları bu çalışmanın kapsamına alınmadı.

Ring 0.1.6 paketi üretildi. `source/tests/release-gate.ps1 -SkipLiveEvidence` çıkış **0**: **352/352** regresyon, **69** kamera, **49** giriş/görünürlük/temizlik kontrolü ve gerçek native maç testi geçti. Normal main/preload/renderer/B/P yolunda ayrıca üç maç tamamlandı. LIVE testi kullanıcının açık isteğiyle yapılmadı; bu sonuç gerçek LIVE hediye veya portre kanıtı değildir.

## Paket ve kaynaklar

- Yeni ZIP: `D:/TikMnG-Ring-Hotfix-20261207/package/release/Ring-Windows-x64.zip`
- Boyut: **357801640** bayt.
- SHA-256: `17ec5ff96cc8ec78eed3aec3c741f12adb9fea77b2f852d0637f5c90ba6a229b`
- Makine tarafından okunabilir paket kaydı: `package/release/ring-manifest.json`.
- Kaynak ve testler: `D:/TikMnG-Ring-Hotfix-20261207/source/`.
- Paket açılımı: `D:/TikMnG-Ring-Hotfix-20261207/package/game/Ring/`.
- Doğrulanan önceki kaynak/teknik notlar: `C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/work/snake-video-launcher-7034/maintenance/ring-0.1.5/source/`.
- Doğrulanan önceki arşiv: aynı `ring-0.1.5/package/release/Ring-Windows-x64.zip`; **349983341** bayt; SHA-256 `bf880cb33dc02df804a64efced518e2e2233a8c3f98ae43b0ca78873e4b50866`. Yerel ana katalogdaki 0.1.5 kaydıyla birebir eşleşti.
- İlk kaynak keşfindeki `apps/hediye-box` 0.1.4'tür. Düzeltme bunun üzerine kurulmadı; gerçek 0.1.5 kaynakları ve arşivi kullanıldı.

## Kök neden ve gerçek demo

Steam App ID **4793540**, kurulum `D:/SteamLibrary/steamapps/common/OnlineBoxing3DDemo`, manifest `D:/SteamLibrary/steamapps/appmanifest_4793540.acf`.

- Mevcut build: **27136968**.
- Depot: **4793542**, manifest: **6589668041847251210**.
- Mevcut veri önbelleği: `properties/game_8.0_1796668431.zip`.
- Ring'in doğrulanmış native veri tabanı: `properties/game_6.0_1795342549.zip`.

| Dosya | Mevcut Steam SHA-256 | Ring'in doğrulanan native tabanı |
| --- | --- | --- |
| `boxing.exe` | `dc29a02700696635ad5aea932f9997d45aab3537a568660d09749ad508be4d96` | `9132d5631f59661f8bde912d6b1e5b9788c24fd7031bb1aa81d16b298b293e67` |
| `mujoco.dll` | `33803eead04041b76ec658492d79a4b1166bf59e8512f6207d7feeb01c1be278` | Aynı dosya; `mj_version()` **337** |
| `steam_api64.dll` | `eb17909a76668cf9ae0b92a618a34a50f6c73d3a6787cb4dd8ce36a8b10bfb75` | Aynı dosya |

Ring 0.1.5 yalnız native pin'i ve `fe6f213d0f8eabc4674f9160fcee128f448727c255a8ed8a1a029b5a58d782ed` kaynak EXE'sini kabul ediyordu. Yeni EXE her iki kontrolde de reddediliyordu. Steam dosyalarını doğrulatmak bu destek eksikliğini gidermez.

Capstone/PE incelemesinde altı sabit adresin **hiçbirinde** önceki 64 bayt aynı değildir: `0x2953c40`, `0x295cf7c`, `0x296f380`, `0x2994390`, `0x2995e80`, `0x38a7fd0`. Bunlar tick, yaralanma, snapshot, raund temizliği, kontroller ve allocator bağlantılarını kapsar. Yeni EXE'yi doğrudan eski ofsetlerle çalıştırmak doğrulanmış değildir. Altı adres için birebir 64 bayt imzasının mevcut `.text` içinde eşleşmesi de bulunmadı; bu tarama yeni fonksiyon/ofset keşfi olarak yorumlanmadı.

91 mod dosyasının mevcut Steam karşılaştırması: 61 aynı, 26 farklı, 4 eksik. Bunların hepsi mevcut mod manifesti/payload'ı ile hazırlanır. Eski native tabanın 439 model/poz/görsel/ses dosyasından 435'i mevcut demoda aynıdır. Farklar iki açılış görseli ve iki raund sesidir; model/poz değiştirilmedi. Ayrıntılı, tam hash listeleri `evidence/compatibility.json`, `evidence/asset-comparison.json` ve `evidence/steam-inventory-before.json` içindedir.

## Uygulanan dar düzeltme

Mevcut `tools/native-delta.py` ve Windows MSDelta biçimi korundu. Yeni `native-compatibility-27136968.delta`, mevcut demo EXE'sini **yalnız kullanıcıya ait izole kopyada** önceki desteklenen native pin'e dönüştürür. Bu, 8.0 EXE'si için yeni bir native port değildir; Ring'in mevcut, test edilen native sürümünü kullanır.

- Delta boyutu: **7846615** bayt.
- Delta SHA-256: `58f9e691740f0f58a4f62d9d56a160df817b7149dd7bb3fd78d7d68c98a1e1f9`.
- Gerçek mevcut EXE ile oluşturma/uygulama çevrimi yapıldı; çıktı SHA-256 değeri eski native pin'le birebir eşleşti.
- Runtime'ın kaynak, delta ve sonuç hash denetimleri değiştirilmedi. Eski kaynak desteği korundu.
- Native kod/ofsetler, AI, fizik, eylem/hasar/katılım mantığı, ayarlar ve ortak LIVE sahibi kodu değiştirilmedi.
- ZIP'teki **5709** mevcut giriş aynı kaldı. Yalnız `.tikmng-package.json`, uygulama `package.json` ve native manifest sürümü/içeriği değişti; tek yeni giriş deltadır.
- Steam `boxing.exe`, `mujoco.dll`, `steam_api64.dll` ve kullanıcı ayar/skor dosyaları ZIP'e alınmadı.
- Steam kurulumundaki **547 dosyanın tamamı** önce/sonra aynı hash ve boyutta kaldı.

Paketleme ve analiz komutları yalnız bu kökteki `analysis/inspect-demo.py`, `analysis/stage-candidate.py`, `analysis/package-candidate.py`, `analysis/final-integrity.py` dosyalarındadır. Var olan taşınabilir runtime ve doğrulama araçları yeniden kullanıldı; yeni bağımlılık kurulmadı.

## Launcher 8.0.12 adayına uygulanan değişiklik

Son kullanıcı izniyle yalnız şu iki dosya düzenlendi:

- `D:/TikMnG-Compatibility-Hotfix-20261207/launcher/source/lib/ring-package.cjs`
- `D:/TikMnG-Compatibility-Hotfix-20261207/launcher/source/tests/ring-package.test.cjs`

`STEAM_SOURCE_HASHES` listesine doğrulanan `dc29a027…be4d96` kaynak hash'i eklendi. `STEAM_SHA256` native pin'i değiştirilmedi. Bilinmeyen hash reddi, tek LIVE sahibi, kaynak/durum aktarımı, hazır olma sinyali ve kapanış davranışı korundu. **11/11** Ring Launcher testi ve sözdizimi kontrolü çıkış 0 verdi.

İlk verilen `D:/TikMnG-Offline-Hotfix-20261207/launcher/source/lib/ring-package.cjs` salt okunur bırakıldı; son gözlenen SHA-256 `2ba812a905b3ea703b7697ec2d92a37174ad559f7e9597de76bd66c5e6510521`.

**Birlikte hazırlanmalı:** yeni Launcher izin listesi ve Ring **0.1.6** paket kaydı. Ring 0.1.5 yeni kaynak deltası içermez; yalnız Launcher hash'ini onaylamak yeni kurulumu tamamlamaz. Launcher/server katalogları bu çalışmada düzenlenmedi. Ana sürüm hazırlayıcısının Ring kaydına 0.1.6 sürümünü ve yukarıdaki gerçek ZIP hash/boyutunu alması gerekir. Bu, yayın yetkisi değildir.

## Test kanıtları ve sınırlar

| Kanıt | Sonuç |
| --- | --- |
| `evidence/delta-proof.json` | Gerçek kaynak → eski native pin dönüşümü birebir |
| `evidence/final-integrity.json` | ZIP CRC, 3 sürüm kaydı, 91 hazırlanmış mod hash'i, kaynak Steam'in değişmemesi |
| `evidence/release-gate.log` ve `release-gate-exit.txt` | Tam yerel/native kapı, çıkış 0; 352 test, 69 kamera, 49 giriş/temizlik |
| `verification/current-demo-normal-entry.json` | Gerçek güncel kaynak hazırlığı, normal main/preload/renderer/B/P ile 3 maç; `passed=true` |
| `verification/current-demo-normal-entry.png` | Native oyun ve HUD görüntüsü; sentetik yerel kişiler |
| `evidence/launcher-8.0.12-ring-tests.log` | Yeni kaynak kabulü, bilinmeyen kaynak reddi, tek owner ve temiz kapanış; 11/11 |
| `evidence/launcher-8.0.12-native-entry.json` | Gerçek yeni loader → paket `Ring.exe` → güncel demo kaynağı → hazır sinyali; bir owner açıldı/kapandı, sıfır LIVE isteği, çıkış 0 |
| `evidence/launcher-boundary.log` | Eski salt okunur loader'ın gerçek kaynak reddi ve minimal izin-listesi önerisi; 2/2 |

Normal akış üç maçta manuel bekleme/geri sayım, 49+1 beğeniden tek vuruş, yinelenen hediye ve beğeniye sıfır ek vuruş, KO, kazananın kalması, kaybedenin sıfır FPS'le sıraya dönüşü ve kalan serinin yeni tura taşınmamasını denetledi. Yeni olayların sonraki eylemleri çalıştı. Mevcut kaydedilmiş özel beğeni/eşik/menü ayarlarının kalıcılığı otomatik kapıda doğrulandı. Native smoke ayrıca dört ayrı 25 hasarlı temas ve erken KO'da 20'lik serinin iptalini geçti.

Paketlenmiş `Ring.exe` ile yapılan son Launcher entegrasyonu 11,3 saniyede tamamlandı. Normal `launchRing`, gerçek `GameLaunchSession`, gerçek ortak owner helper ve gerçek child process kullanıldı. Kaynak hash'i taklit edilmedi. `game-ready → ready` görüldü; çalışan native yolun yalnız `verification/launcher-8.0.12-profile/native-game/boxing.exe` olduğu ve hash'inin eski pin olduğu kontrol edildi. Bir owner oluşturuldu ve bir kez kapandı; `ensureLive` hiç çağrılmadı. Startup signal dosyası ve sahip olunan native süreç temizlendi. Ring'e özel iki Launcher dosyası dışındaki aday kodu değiştirilmedi.

Normal giriş günlüğünde mevcut native sürümün `localhost:8000/sync/check/6.0` uyarısı ve HUD geçici klasörü temizliğinde `EPERM` kaydı vardır. Testler tamamlandı ve süreçler kapandı; bu kayıtlar gizlenmedi veya Steam sürüm uyuşmazlığı olarak sınıflandırılmadı. QA profilleri yalnız bu kökte ve ZIP dışındadır. Gerçek yayın bağlantısı açılmadı, portre/LIVE başarısı iddia edilmedi.
