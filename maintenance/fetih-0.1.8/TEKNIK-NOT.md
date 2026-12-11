# Fetih 0.1.8 — sürüm kaydı, 12 Aralık 2026

Kullanıcı yönergesi: hediye oyunla ilişkisiz; ücretsiz katılım ve elle asker
dağıtımı. GitHub yayını `fetih-0.1.8` etiketindedir; Render dağıtımını
kullanıcı gerçekleştirir. Launcher sürümü 8.0.23 olarak kalır.

İlk açılışa `FirstRunGuide.gd` eklendi. Gerçek oyuncu listesi, asker paleti ve
özel miktar alanını oklarla gösterir. Anladım düğmesinde sürümlü marker atomik
kaydedilir; sonraki normal açılışta rehber gösterilmez. Kısa grafik kontrolü
`guide-check.log`: FETIH_FIRST_RUN_GUIDE_OK. Paket boyutu 178166463 bayt,
SHA-256 `b3a0a0594bfe0f41898e38e6663b9f4b005fbd40d242fae0ac7a39b9713abd3c`.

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
