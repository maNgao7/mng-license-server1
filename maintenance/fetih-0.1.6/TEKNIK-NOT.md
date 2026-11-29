# Fetih 0.1.6 bakım notu

0.1.5 tam kaynak ağacına `delta.json` dosyalarının doğrulanan içerikleri hedef yollarına uygulanır. Godot 4.7.2 ve onaylı Windows x64 export şablonu korunur. Çalışan yayın köprüsü ve bağımlılıkları 0.1.5 ile aynıdır. Kaynak araç kopyası bağımlılık değişikliği sayılmamıştır.

Yayın sahibi launcher’dır; oyun `MNG_LIVE_OWNER_URL` ve `MNG_LIVE_OWNER_TOKEN` ile ortak oturumu kullanır. Doğrudan açılış yalnızca başka sahip yoksa bağlantı kurar. Launcher açıkken bağımsız ikinci bağlantının reddedilmesi beklenen davranıştır. Testte geçici aday profil aynı mevcut yerel oyun köprüsüne bağlanmıştır; token ve kullanıcı kayıtları bu depoda bulunmaz.

Olaylar köprünün özgün event kimliğiyle işlenir. Hediye, onaylanıncaya kadar gönderenin satırında bekler. Beğeni/takip davranışı ve B menüsündeki eşlemeler değiştirilmemiştir. Portreler aynı güvenli önbellek yolundan gelir. Uzak kamerada arazi, yakın kamerada portre gösterilmesi kimlik kaynağını değiştirmez.

Kayıt yeri `TIKMNG_ANIMAL_PROFILE`; launcher profilinde `%APPDATA%/mng-tiktok-game/fetih` kullanılır. `settings-v1.json` ayarları, `world-v1.json` harita/olay durumu, `avatars/` portre önbelleğidir. Harita topolojisi sürüm 2 olarak, bölge sayısı ve eski→yeni gruplarıyla saklanır. Asker veya araçlar bölme sırasında çoğaltılmaz. Çelişen dünya sahipliği tahmin edilmez: özgün belge yazmaya kapalı tutulur; yayıncının mevcut “Yeni tur” onayı ancak tam dosya yedeğinin SHA-256 eşitliği doğrulandıktan sonra yeni kayda izin verir.

Yerel doğrulama: sözdizimi ön kontrolü, eş zamanlı ordu paylaşımı/olay tekrarı/kayıt geri yükleme/yedekten güvenli başlangıç kontrolleri, iki atlasın çakışmama ve erişilebilirlik kontrolleri, model bütçesi/cephe sınırı/yön kontrolü, sınır kalınlığı ve portre geçişi görüntüleri, mevcut ses/füze/hediye onayı ve temiz tur testleri. Paket içindeki gerçek exe ile açılış, yerleştirme, yayıncı başlangıcı, zafer ve temiz sonraki tur ayrıca sınanır. Kurulum testi eski sürümden güncelleme, sıfırdan kurulum, ayar/kayıt koruma, diğer oyun işaretçisinin korunması ve tekrar kurulumun değişiklik üretmemesini kontrol eder.

Gerçek yayın gözlemi: 29 Kasım 2026, @jezzy.pubg, mevcut launcher oturumu üzerinden aday oyuna 7 hediye, 87 beğeni olayı, 3 takip ve 35 sohbet iletisi ulaştı. Yedi hediye de onay kuyruğuna girdi. Altı satır yenilemesinde en yüksek poll→liste süresi 33 ms idi. Bu ölçüm TikTok’un yayın ağındaki toplam gecikmesi değildir; hediye onayı verilmeden otomatik savaş çalıştırıldığı iddia edilmez. Test ve canlı veri ayrı profillerdedir.

Geri dönüş: 0.1.5 yayını ve kaynakları korunmuştur. Yeni dünya topolojisi eski oyunla doğrudan açılmaz; gerektiğinde güncelleme öncesi/yeni tur öncesi tam yedek ayrı profilde kullanılır. Diğer oyunların kurulumları ve launcher sürümü değiştirilmez.
