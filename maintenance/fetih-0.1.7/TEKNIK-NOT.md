# Fetih 0.1.7

Ordu Sıralaması 426 pikselden 348 piksele daraltıldı. Büyük sayılar tabloda kısaltılır, tam miktar hücrenin açıklamasında bulunur.

Ayarlar ekranında Widgetlar bölümündeki Kazananlar widget’ını sıfırla düğmesi onay ister. İşlem world-v1.json içindeki countryLeaders alanını atomik olarak boşaltır. Yazma başarısızsa bellekteki tablo korunur. Devam eden oyun kaydı, diğer haritalar ve tur durumu aynı belgede kalır. Widget mevcut adresinden yeni boş kaydı alır.

Araç ve savaş sesleri yüzde 0–100 ayarlanır. Kaydırıcı helikopter, jet ve tank/savaş kanallarına canlı uygulanır. Ayarları kaydet düğmesi vehicleVolume değerini settings-v1.json içinde saklar. Eski kayıtlarda varsayılan yüzde 100'dür.

Fabrika üretimi her onaylı fabrika için aktif gerçek saniyede +5 asker olarak birikir. Bir fabrika 5, iki fabrika 10, üç fabrika 15 üretir. Üretim hesabı WarRules içinde zaten birikimliydi. Bu sürüm hediye onayından başlayan yolu doğrular ve toplam asker/sn bilgisini ordu ayrıntısında gösterir. Eylem açıklaması da birikimi belirtir.

Yayın bağlantısının sahibi ve olay/portre yolları 0.1.6 ile aynıdır. Launcher mevcut ortak oturumu kullanır. Bu bakımda yeni bir TikTok bağlantısı, eylem veya puan kaynağı eklenmedi.

Kaynak tabanı, yayımlanmış 0.1.6 Windows ZIP'i ve D:/TikMnG/Fetih-0.1.6-Work içindeki doğrulanmış yerel kaynak ağacıdır. Önceki Git delta belgesinde eksik kalan MapCanvas.gd ve tam test kaynakları bu bakıma alındı. Bunlar önceki test edilmiş çalışma ağacıyla aynıdır. Motor, Windows export şablonu ve gömülü Node bağımlılıkları korunur.
