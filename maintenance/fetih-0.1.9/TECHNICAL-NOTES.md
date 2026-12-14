# Fetih 0.1.8 — yerel aday, 12 Aralık 2026

Kullanıcı yönergesi: hediye oyunla ilişkisiz; ücretsiz katılım ve elle asker
dağıtımı. Takip isteğiyle 0.1.8 GitHub'da yayımlandı. Commit:
`34fa6446bd5ab5b3031c3c980f6518db2cc0ed4c`. Render kullanıcıya bırakıldı.
İlk açılışta oklarla kısa FirstRunGuide gösterilir; Anladım sonrasında
tekrar gösterilmez. Kısa grafik kontrolü FETIH_FIRST_RUN_GUIDE_OK.
Son paket: 178166463 bayt, SHA-256
`b3a0a0594bfe0f41898e38e6663b9f4b005fbd40d242fae0ac7a39b9713abd3c`.

## Davranış ve sınırlar

- Bridge `normalizeIncoming` hediyeleri kimlik/fiş/portre işleminden önce
  reddeder. Sunucu da bağımsız olarak reddeder. Eski kuyruktaki hediye satırı
  yalnız sıra numarasıyla boş değer olarak aktarılır; cursor/ACK takılmaz.
- Godot `accept_live_event` hediyeyi kullanıcı adı okumadan etkisiz kabul eder.
  Hediye profili sıraya girmez; asker, araç, eylem, bölge veya kazanç üretmez.
  Eski Ekle/Onayla işlevleri etkisizdir. Harita yüklerken eski hediye rezervi,
  füze/çevreleme kuyruğu ve bekleyen hediye karargâh isteği kullanılmaz.
- Katıl/katil/KATİL/KATIL/Katil/Katıl: turda bir kez 250 asker. Takip: kişi ve
  kanal başına 250 asker; yeniden teslim veya tekrar takipte yeni hak yoktur.
  Her 100 yeni kişisel beğenide 250 asker. Olay tekrar koruması korunur.
- Sağdaki koyu/altın palet: 50'şer artan 50–5000 hazır miktar; kaydırılabilir.
  Alt sağda özel miktar/Ekle; kişi kartı veya kişinin bölgesine sürüklenir.
  Sürükleme verisi tam olarak `{tikmng_soldiers: int}` olmalıdır; hediye kimliği
  içeren karma veriler reddedilir. Bilinmeyen kişiye komut yeni profil yaratmaz.
  Askerden tank/helikopter/jet ilerlemesi korunur; manuel ekleme coin vermez.
- Yayıncının mevcut bölge menüsü korunur. Karargâh tek bina kalır ve her manuel
  eklemede seviye artar. Seviye 1: 5/sn; seviye 2: 10/sn. Seviye kaydedilir;
  eski kayıtta alan yoksa 1 kabul edilir. Duraklatılmış savaş üretmez.

## Doğrulama

Kısa ve ilgili kontroller: ücretsiz katılım/olay tekrarları/hediyenin etkisizliği,
manuel asker/map drop/tur geçişi, 238 palet kontrolü, 77 karargâh kontrolü,
7 bridge senaryosu (905 katalog hediyesi, seri, eski günlük, portre, ACK).
Son eski-kayıt kontrolü `manual-round-final.log` içinde başarılıdır.
Godot 4.7.2 ile paket üretildi. ZIP boyut/hash bilgisi paket yanındaki
`Fetih-Windows-x64.contents.json` ve `.sha256` dosyalarındadır.

Kullanıcının testleri azaltma talimatıyla geniş test kapısı çalıştırılmadı.
Nx 24.1.1 yerel önbelleği dört hedefe bağlandı: headquarters, palette,
participation, bridge. İlk toplu kısa kontrol 2,91 s, aynı girdili sonraki istek
0,82 s; ikincide dört komut da çalıştırılmadı. Yeni çalıştırma gibi sunulmaz.

`@tenhaa.34` gerçek yayın denemesi ortak Launcher sahibi üzerinden yapıldı.
Servis bu denemede `TikTok LIVE is not online` yanıtı verdi. Canlı katıl/beğeni/
takip/hediye teslimi gözlenmedi; başarılı LIVE testi iddia edilmez. İlk doğrudan
deneme mevcut owner bulunduğu için ikinci bağlantıyı açmadı. Hiçbir sohbete
mesaj gönderilmedi, gerçek yayına sentetik olay eklenmedi. Kayıtlar
`live-observed.json`, `live-shared.log` ve izole `live-proof-*` profillerindedir.

Bu yazılımda hediye eylemini kaldırmak veya yayıncının elle hareket etmesi
TikTok'un ihlal kararı vermeyeceğini garanti etmez. Yayın sunumu ayrıca önemlidir.

## 14 Aralık 2026 — Yerel bağımsız hediye alıcısı

- Yetkili taban: D:/TikMnG-Fetih-018, yayımlanmış 0.1.8. WarRules.gd ve
  FirstRunGuide.gd bu tabanla aynı; katıl/takip/100 beğeni 250 asker, manuel
  palet ve oyun akışı korunur. Yeni zorunlu katılımcı onayı eklenmedi.
- runtime/lib/private-gift-receiver.cjs yalnız active ve receivedPackets tutar.
  receive() hiçbir parametre kabul etmez; gönderen, giftId, miktar, eventId,
  avatar ve seçili oyuncu okunmaz/kaydedilmez. receivedPackets yalnız süreç
  içi paket sayısıdır; hediye adedi/skoru değildir ve yeniden açılınca sıfırlanır.
- server.cjs: gift/forza-gift-progress girişleri profil normalizasyonu ve olay
  günlüğünden önce sonlanır. Standalone SDK, Launcher ortak sahibi ve remote
  owner/forza yolları korunur. Bağlı istenen yayın için alıcı aktiftir;
  yeniden bağlantıda durum izlenir. Yeni bir TikTok sahibi oluşturulmaz.
- GET /private-gift-widget: mevcut loopback + Bearer kontrolünün arkasındaki
  şeffaf boş HTML. Genel widget kataloğuna veya relay'e eklenmedi; UI'da URL,
  token, hediye sayacı veya kopyalama düğmesi yok. Veri çıkışı/oyun eylemi yok.
- Oyun ayarları: Özel hediye bağlantısı, Etkin/Beklemede. LiveWar.gd'ye yalnız
  durum satırı ve güncellemesi eklendi. Yayın bağlantısı kendi kontrolüyle açılır.
- Kapsam Fetih'in alıcı ve oyun sınırıdır. TikTok'un/Launcher LIVE sahibinin
  gelen ham paketindeki kimlikler platform tarafında silinmiş sayılmaz.
- Doğrulama: Nx syntax, participation ve private-gifts geçti. Yedi özel alıcı
  testi; restart/kanal ayrımı, geç callback, kimlik getter'ına dokunmama,
  profil/günlük değişmeme ve endpoint kimlik doğrulaması kapsandı. Orijinal
  katıl/takip/beğeni/manuel palet/temiz tur kontrolü de geçti.
- Godot paketi üretildi; gerçek pencere açıldı, Ayarlar satırı görüntülü görüldü.
  Kontroller ayrı kayıtta yapıldı. Gerçek TikTok LIVE hediye teslimi denenmedi.
- Genel GitHub/Render/Launcher yayını yapılmadı. Önceki Profil Puanlama için
  eklenen yerel Launcher yaması geri alındı; app.asar eski hash ile doğrulandı.
- Yerel kurulum tamamlandı: Launcher'ın mevcut Fetih 0.1.8 paketine yalnız
  Fetih.pck, runtime/lib/server.cjs ve private-gift-receiver.cjs uygulandı.
  Her dosya yedeklendi ve SHA-256 ile doğrulandı. Aktif sürüm/katalog değişmedi.
  Kayıt: apps/fetih/local-patch-manifest.json. Genel yayın yapılmadı.
