# Ring 0.1.5 doğrulama

`source/tests/release-gate.ps1 -SkipLiveEvidence` 1 Aralık 2026 tarihinde exit 0
ile tamamlandı: 350 Node regresyonu, 69 kamera ve 49 girdi/temizlik kontrolü,
native başlangıç/köşeler/kamera, ayrı dört temasla KO, yeni rakiple ikinci maç,
erken KO'da kalan yumrukların iptali ve temiz yeni tur.

Bu sürüme özel `-SkipLiveEvidence` yalnız kullanıcının açık talebini uygular.
Varsayılan kapı gerçek LIVE kanıtını hâlâ zorunlu tutar; başka sürümde veya
FoundationOnly ile kullanılamaz. Beş senaryolu regresyon bu sınırı ve native
hata durumunda kapının başarısızlığını doğrular. Native testler atlanmadı.

@rasimbisakin denemesinde bağlantı kuruldu, ancak 24 sohbet callback'ine karşı
doğrulamaya uygun hediye/beğeni veya ring katılımcısı alınmadı. Gerçek LIVE
hediye → yumruk ve profil gösterimi doğrulanmadı. Eski sürüm kanıtı yeni sürüm
kanıtı sayılmadı. Kamuya açık bir widget bu testte yayımlanmadı.

Paket `bf880cb33dc02df804a64efced518e2e2233a8c3f98ae43b0ca78873e4b50866`,
349983341 bayt; ZIP CRC ve kaynak/native manifest sürümleri doğrulandı.
Runtime paketleme listesi test betiklerini içermez; kapı/test düzeltmeleri
dağıtılan kodu değiştirmez. 0.1.4 temelinin 1096 dosyası değişmedi.

Kaynak runtime ve değiştirilmemiş varlıklar önceki doğrulanmış 0.1.4
paketinden alınır; source/tools/package-ring-hotfix.py yalnız yeni aday
klasörüne overlay uygular. Kurulu kullanıcı önizlemesi değiştirilmedi.

Test süreçleri kapatıldı. İki izole test profilinin silinmesi otomatik güvenlik
denetimince engellendi; bu klasörler Git ve ZIP dışında tutulur. Kullanıcı
kayıtları değildir. Salt okunur doğrulama yolları yerel verification dizininde.
