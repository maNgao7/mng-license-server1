# Teke Tek Profil 0.5.12 doğrulaması

- Oyun sürüm kapısı 45/45 geçti. Boş kaynak, tek profil, iki profil, profil kaldırma, yeniden seçim, tekrar edilen hediye, tur başlangıcı, duraklama ve tur sonu kontrol edildi.
- 320×180, 390×780, 960×250 ve masaüstü boyutlarında portre, FPS, süre ve lider çubuğu sığıyor. İki aslan birbirine bakıyor, ayrım noktasını takip ediyor ve uçlarda kaynak içinde kalıyor. Lider değişince açık ağız ve alev taraf değiştiriyor. Beraberlik, duraklama ve sonuçta alev kapanıyor. Hareket azaltma tercihi doğrulandı.
- Son ZIP açılarak mevcut launcher 8.0.0 giriş modülüyle yerel Electron penceresinde çalıştırıldı. Launcher'ın ortak olay hattından iki test profili seçildi. Aynı paketle launcher'ın gerçek widget belge üreticisi kullanıldı. Boş bağlantının PNG çıktısında bütün pikseller şeffaf, tek profil hemen görünüyor, iki profil ve puanlar doğru çiziliyor. Son profil kaldırılınca kaynak yeniden boşalıyor.
- Son arşivdeki her çalışma dosyası, açılan ve çalıştırılan kopyayla bayt düzeyinde eşleşiyor. Önceki 0.5.11 sürümüne göre değişen çalışma dosyaları widget görünümü, görünüm stili ve yerel seçim işaretidir.
- Sunucu tam sürüm kapısı geçti, altı test atlandı. Son paket bütünlüğü ve katalog değişimi ayrıca kontrol edildi.
- Bütün profil ve olay denemeleri yerel test verileri kullandı. Yeni gerçek TikTok canlı yayın denemesi yapılmadı. Test pencereleri ve yerel bağlantılar kapatıldı.
