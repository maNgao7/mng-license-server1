TikMnG 7.0.40 ve beş oyun güncellemesi.

- **Teke Tek Profil 0.5.10:** Oyun ve widget fotoğrafları için geç yüklenme, yeniden deneme ve önbellek düzeltmeleri. İki profil ortalandı; kullanıcı adı ve FPS aynı ince satırda gösteriliyor.
- **Profil Yarışması 0.4.1:** Seçili profiller, widget ve kalıcı Top Galibiyet fotoğrafları düzeltildi. 2 kişi seçildiğinde iki, 3 seçildiğinde üç, 4 seçildiğinde dört profil widget'ta tek ekranda görünür.
- **TikTok VS Profil 7.0.4:** Widget kendi VS görünümünü, fotoğrafları, süreyi, hediye simgelerini ve kazanan ekranını gösterir. Sol ve sağ hediyeler ayrı ayrı değiştirilebilir. Atanmış hediyeyi kim gönderirse göndersin coin değeri × adet kadar ilgili tarafa FPS eklenir; gönderenin seçili profillerden biri olması gerekmez. Tekrarlanan olaylar ikinci kez yazılmaz.
- **Profil Puanlama 7.0.4:** Profil ve sıralama bağlantıları kendi görünümlerini açar. Aynı kişinin geç gelen/daha kaliteli fotoğrafı yeniden seçim gerektirmeden güncellenir; kullanıcı adı ve takma ad korunur.
- **Ring 0.1.5:** Standart ayar 50 beğeni = 1 yumruk. Yaklaşma, seri yumruk ve toparlanma akışı hızlandırıldı; mevcut ring sınırı, ayakta kalma, rakibe dönük durma ve yenilenin FPS sıfırlama kontrolleri korundu. Yerel örneklemde yaklaşma ortancası yaklaşık %20, seri vuruş aralığı yaklaşık %30 iyileşti; bunlar internet gecikmesi garantisi değildir.
- **Ortak launcher:** Seçili kişi için fotoğraf araması başlatılır, bulunan fotoğrafın kullanıcıyla eşleşmesi yeniden açılışta korunur. Eski widget bağlantı biçimleri desteklenir; oyun başına tek yayın bağlantısı korunur.

Launcher'ı ve ilgili oyunları güncelleyin. Yayın kaynağını bir kez yenileyin;
mevcut kanalın widget bağlantısını yeniden oluşturmak gerekmez. Kayıtlı Top
galibiyetler ve kullanıcı ayarları korunur. Yeni varsayılanlar, kullanıcının
özellikle kaydettiği ayarların üzerine zorla yazılmaz.

Doğrulama: 508 launcher kontrolü, 7 tarayıcı/widget senaryosu, Teke Tek'in 43
regresyonu, Profil Yarışması'nın tam kapısı ve gerçek Electron pencere yaşam
döngüsü geçti. VS/Puanlama çıkartılmış paket üzerinden sınandı. Ring'de 350
regresyon, kamera/girdi kontrolleri ve iki maçlık native smoke geçti.

**Sınır:** @rasimbisakin bağlantısında doğrulamaya uygun gerçek hediye gelmedi.
Kullanıcının açık isteğiyle bu sürüm gerçek LIVE hediye → yumruk kontrolü
yapılmadan yayımlanır. Yerel/sentetik olay testleri gerçek TikTok hediye
tesliminin kanıtı sayılmaz. Public HTTPS/OBS üretim kontrolü Render dağıtımı
sonrasında yapılmalıdır. Render dağıtılmadı; dağıtımı kullanıcı yapacaktır.

Kurulum: `TikMnG-Setup-7.0.40.exe`. Taşınabilir:
`TikMnG-7.0.40-Portable.exe`. Oyun arşivleri kendi sürüm etiketleriyle ve
VS/Puanlama ortak paketi v7.0.40 altında sunulur.
