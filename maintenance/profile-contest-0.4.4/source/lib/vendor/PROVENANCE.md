# Yerel, yeniden kullanilan bilesenler

`live-session.cjs`, mevcut launcher'in `lib/live-session.cjs` dosyasindan alinmistir.
Baglanti, zaman asimi, yeniden baglanma ve tamamlanan hediye serileri ayni
sinanmis kodu kullanir. Asil launcher dosyasi degistirilmemistir.

`avatars.cjs`, `normalize.cjs` ve `storage.cjs`, mevcut Yaratık Arena testinin
bridge klasorunden alinmistir. Bu uygulama avatar bileseninden yalnizca CDN
adresi dogrulamasi ve orijinal resim indirmesini kullanir; donusturme,
kirpma veya kucultme fonksiyonlarini cagirmamaktadir.

TikTok SDK 2.4.4, Electron 31.7.7 ve HTTPS overlay koprusu bu bilgisayardaki
mevcut launcher kurulumundan okunur. Mevcut launcher ayarlari yazilmaz.
Lisans/cihaz bilgileri HTTPS oturumunu acmak icin yalnizca bellekte okunur;
bu testin kayitlarina, widget'ina veya loglarina eklenmez.
