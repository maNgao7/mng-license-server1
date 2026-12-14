# Karınca Bahçesi 0.1.36

Meyve eklendiğinde yağış artık oyuncunun yakınındaki sağ/sol odaktan başlar. Büyük miktar önce yakında görünür, miktara göre genişleyen alana yerleşir. Hazırlama ve çizim kare bütçesiyle yürür. Ekleme uçan oyuncuyu aşağı çekmez. Başlangıç 1.000.000, ayrılmış yağış dahil kapasite 5.000.000; yalnız fazlası bekleyene alınır.

Alt orta bildirim yazıları 17→19 ve 15→17 büyütüldü. Mevcut müzik seviyesi bir kez ×0,20 uygulanır; sonraki açılışta yeniden azaltılmaz. Ana ses ve toplama/efekt kanalları korunur. Kullanıcının PNG hediye görseli B menüsünden ve Launcher'dan indirilebilir.

Kaydedilmiş 14 eylemin dosyası değişmedi. Aynı dosya yeni kurulumun varsayılanına alındı. İki paketli varsayılanın ve kullanıcı kaydının SHA-256 değeri aynı: `dda7449c1626b7e95747f7dd6252e90be1e470863b7580f67fc14bf8948a4075`. Mevcut kullanıcı ayarları ve bilerek boş bırakılmış ayarlar varsayılanla ezilmez. 905 hediye ve PNG'leri paketlenir.

## Doğrulama

- İlgili Nx hedefleri, kayıt/tekrar/seri/eşik, büyüme, yeme, yardımcı, kafes, WIN, menü ve hediye kataloğu kontrolleri başarılı. Güncel kaynaklar önbellek kimliğine dahildir; değişmeyen kontroller önbellekten kullanıldı.
- Gerçek Unity oturumunda 4×100K ve tekrar teslim, 1M/2M ekle-sil, 5M taşma ve bekleyenden doldurma tam sayıyla doğrulandı. Her senaryonun açık yüzey denetiminde eksik model 0.
- Sayaç/iş durumu ilk yaklaşık 0,08–0,32sn içinde değişti; bu, bütün modellerin ilk görünme süresi değildir. Hazırlama/ekleme işinin tamamlanması: 4×100K 5,58sn, 1M 11,95sn, 2M 19,55sn. 1M silme 1,05sn, 2M silme 1,70sn. Son doğal düşüş ve yuvarlanmalar bu sürelerden sonra devam edebilir.
- Bu makinedeki örneklerde ortalama kare 11,9–16,1ms; p99 20,9–24,9ms. İlk yoğun örnekte en uzun kare 83ms görüldü. Her donanım ve koşulda sıfır takılma iddiası yoktur.
- Yoğunluk sonrasında görünür meyve yenebildi; normal yardımcı 9756, büyük yardımcı 20842 topladı. Kafes hareketi ve ESC/B ayar yolları çalıştı.
- @thecadyxd gerçek LIVE bağlantısı kuruldu: 9 yorum, 6 hediye, 13 beğeni, 1 takip. 29 olayda portre kaynak alanları geldi. Bu sayım her profilin HD dosyasının ve duyulan ses kalitesinin ayrı görsel/işitsel onayı değildir.
- Tam paketin gerçek giriş EXE'sinden açılışı başarılı: native READY, B'ye 14 eylem/905 hediye. İkinci giriş EXE çağrısı ikinci oyun süreci açmadı. Test verileri kullanıcı kaydından ayrıldı.

## Paket ve Launcher

- Tam oyun ZIP'i: 588260231 bayt; SHA-256 `cb68f7dc2e3b9b9b558b276d63ffbcde9b4dc057d033ab10e293f4c428a9a791`.
- Kullanıcı tam temel oyunu dağıtma yetkisini açıkça teyit etti. Bu kullanıcı beyanıdır; lisans belgesi incelendiği söylenmez. Mevcut platform/DRM dosyaları değiştirilmedi.
- Launcher 8.0.27 ayrı ant-garden açılış/kurulum yolu kullanır; CAAAHR dalına gitmez, ek oyun/demo indirtmez. İçeriğin bütün dosyaları manifestle doğrulanır; ZIP kontrol komutları/kullanıcı kayıtları taşıyamaz. Mevcut kayıtlar doğrulama sonrası korunur.
- Açık oyunun köprüsü kooperatif yerel devralma ile ortak LIVE sahibine geçer; oyun kapatılmaz veya ikinci LIVE sahibi açılmaz. Devralma belirteci günlük/yanıt metinlerine yazılmaz.
- Üretim DLL: `c4c221329d44f29d653c89458e308cfbc7bc5b2f52ef58a4fecfb63cae9d3aa3`. QA kodu ayrı derlemededir.
- Bu dosya yayın hazırlığı kanıtıdır; GitHub sonucu `public-release-proof.json` ile kaydedilir. Render dağıtımı kullanıcıya ait önceki karar gereği ayrıca yapılmaz.
