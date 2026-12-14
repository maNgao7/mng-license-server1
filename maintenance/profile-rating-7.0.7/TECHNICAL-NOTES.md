# TikTok VS 7.0.5 — iki yayın kaynağı önizlemesi

Kullanıcı kararı: Teke Tek değişmez. TikTok VS'nin mevcut PK görünümü,
renkleri, sesleri, arka planları ve profil yükleme yolu korunur. Alttaki altışar
hediye yerine her tarafta katalogdan seçilen tek büyük hediye ve gelen adet
gösterilir. Profil ve süre kaynağı ile hediye/bar kaynağı ayrıdır.

- Profil kaynağı: `public/widget-split.html?view=profiles`; bar kaynağı aynı
  belgenin `view=bar` görünümüdür. İki görünüm aynı yetkili oyunu izler.
- 5 Aralık profil düzeni: büyük yuvarlak panel yerine ince TikTok renkli,
  köşeleri yuvarlatılmış iki kare portre ve aralarında küçük açık renkli saat
  kullanılır. Ek VS rozeti veya durum yazısı yoktur. Mevcut seçilen arka plan
  fotoğrafların arkasında oynar; profil kartından mevcut arka plan seçici açılır.
- Ayrı VS belgeleri aynı kimliğin daha küçük fotoğrafına düşmez: yeni görsel
  ekrandakinden düşük çözünürlüklüyse mevcut çözülmüş fotoğraf korunur. Kaynağı
  düşük çözünürlüklü olan fotoğraf HD olarak raporlanmaz. 1024 px test görseli,
  küçük görselin ardından hem yerel hem Launcher relay yolunda korunmuştur.
- Kontrol ekranında iki ayrı önizleme ve kopyalama kartı vardır. HTTPS adresi
  mevcut Launcher bağlantısından alınır; yetki/kanal korunup yalnız `view`
  eklenir. Yerel adres, hazır olmayan HTTPS bağlantısı yerine kopyalanmaz.
- `build-split-widget.mjs`, oyunun kendi `widget-vs.html` sunumundan ayrı
  belgeyi üretir. Mevcut arka plan ve portre çizimi korunur; yayın kaynağında
  kullanıcı adı, FPS, puan ve duraklatma durum yazıları gösterilmez.
- `split-bar-runtime.mjs` puanı seçilen hediye kimliğine ve tamamlanmış hediye
  adedine bağlar. Gönderenin kimliği, seçilen fotoğraf, coin değeri ve eski
  altı hediye slotu bu hesabın girdisi değildir. Profil değiştirmek barı sıfırlamaz.
- Duraklatma yalnız saati durdurur. Yeni tamamlanmış hediyeler sayılır; aynı
  olay/seri kapanışının yeniden teslimi ikinci puan üretmez. Yeni olay yeniden sayılır.
- `battle-reset-timer` sayaç sıfırlar; skorları, hediyeleri ve makbuzları tutar.
  `bar-reset-scores` ayrıdır. Tur bittiğinde kazanan eski bar rakamlarından
  hesaplanır; görünür bar hemen sıfırlanır. Manuel eski FPS skoru kazananı değiştirmez.
- Hediye eşleştirmeleri kullanıcı veri dizinindeki `.bar-config.json` schema 1
  dosyasına atomik kaydedilir; eski `.gift-slots.json` yeniden yazılmaz.
- HTTP: `GET/POST /api/bar-config`, `GET /api/bar-state`; WebSocket:
  `{type:'barState',state:{scores,gifts,phase,remainingMs,duration,result}}`.
- Yayına tek bağlantı sahibi vardır. İki görünüm yeni TikTok oturumu açmaz.

Mevcut Launcher oyunun dosyasını HTTPS kaynak olarak doğrudan okumaz; gömülü
VS belgesi ve durum süzgeci için hedefli uyumluluk gerekir. Ayrı çalışma:
`outputs/widget-split-launcher-compat-8.0.5`. Teke Tek belgeleri, rotaları ve CSP
istisnası değiştirilmez. Yalnız oyun paketini değiştirmek eski Launcher'da yeni
yayın görünümünü etkinleştirmez.

Testler yerel kontrollü olay ve tarayıcı testleridir. Gerçek TikTok LIVE,
üretim Render dağıtımı ve kullanıcıya otomatik güncelleme henüz bu önizleme
ile doğrulanmış sayılmaz. Havuç veya korku oyunu bu çalışmanın parçası değildir.

Son kontrol: `tests/artifacts/release-gate-profiles-background-hd.log` başarılı.
Profil ve bar için ayrı yerel kaynak, mevcut Launcher host/relay yolu, arka plan
seçimi ve oynatma, 1280/640/390/320 px yerleşim, HD koruma ve duraklatılmış hediye
sayımı sınandı. Launcher hedefli testleri: 7 başarılı, 0 hata. Dağıtım yapılmadı.

5 Aralık ana ekran sözleşmesi: yalnız iki profil yuvarlağı, süre ayarı, sayaç,
Başlat ve Duraklat/Devam Et kontrolü görünür. Kullanıcı adı, profil getirme,
fotoğraf yükleme, VS, FPS ve profil altındaki hediye/sayı tekrarları kaldırıldı.
Hediye seçimi ve sayımı ayrı bar kartında kalır. Mevcut arka plan ve sesler korunur.

`public/split/profile-picker.js` mevcut tek oyun WebSocket'ini ve alınmış izleyici
kimliklerini kullanır. Sol/sağ profil tıklanınca ilgili kenarda görselli panel
açılır. Profil silme çarpısı yalnız `idle`/`finished` evrelerinde gösterilir.
`battle-profile-select` ve `battle-profile-remove` sunucuda da aynı evrelerle
sınırlıdır; başlamış veya duraklatılmış turda gecikmiş tıklama profil değiştirmez.
İki komut hediye seçimini, bar sayılarını veya olay makbuzlarını değiştirmez.
Eski otomatik portre güncelleme ve diğer oyunların komutları korunur.

`tests/artifacts/release-gate-side-profile-picker.log`: tam sürüm kapısı başarılı.
Gerçek yerel sunucuyla seçim/silme kilidi, temiz tur, tekrar olayları, iki widget,
portre ve Puanlama regresyonları geçti. Masaüstünde iki yan panel açıldı, profil
seçildi ve panel kapatılarak bekleyen temiz ana ekran bırakıldı. Teke Tek'in
izlenen 17 kaynak dosyasında değişiklik yoktur. Bu çalışma özel önizlemedir.

## 6 Aralık — arka plan küçük önizlemeleri

Launcher'ın ortak arka plan dizininde 67 MP4 var, `thumbs` yok. Önceki API
yalnız ortak dizinde JPG aradığı için pakette bulunan 48 küçük görseli
kullanmıyordu. Seçici de `thumb` boş olduğunda MP4 adresini `img.src` yapıyor,
dolayısıyla resim gösteremiyordu. API artık aynı adlı paket JPG'sini de kullanır;
JPG bulunmazsa veya çözülemezse seçici `muted`, `playsInline`, `preload=auto`
bir video ile ilk kareyi yükler. Hover veya otomatik ses/oynatma gerekmez.

67 kayıtlı gerçek katalog ayrı bir yerleşim hatasını da gösterdi: grid satırları
sıkışıyor, küçük resimler üst üste binip önceki kartların tıklamasını engelliyordu.
`grid-auto-rows: max-content` ve `align-content: start` satır boyutunu korur.
Resim ve video aynı mevcut 16:9 kartı kullanır. Profil/süre ve hediye/bar
kaynakları, hediye makbuzları, puan, zamanlama ve Teke Tek değiştirilmedi.

Yeni regresyon: `node --test tests/background-previews.browser.test.mjs`.
Gerçek oyun sunucusu ve headless Chrome, geçici 67 videolu bir katalogla paket
JPG'sini, bozuk JPG'nin video yedeğini, postersiz ilk kareyi, tıklama/örtüşme
olmadığını ve iki widget'ın bağımsız kaldığını doğrular. Test gerçek LIVE açmaz.

`outputs/tiktok-vs-split-preview-7.0.5` ürün dosyaları bu kaynakla eşitlendi.
Gerçek yerel ortak kütüphanede 67 kart + Boş, 48 paket JPG'si ve 19 çözülen
sessiz/duraklatılmış video ilk karesi hover öncesinde doğrulandı. Seçilen video
profil iframe'inde oynadı; bar iframe'inde arka plan gizli kaldı, pageerror yok.
Kanıtlar yerel önizlemenin `tests/artifacts/` dizinindeki
`background-library-browser.json`, `background-picker-before-hover.png` ve
`background-selected-split-previews.png` dosyalarındadır.

Bu bir kaynak/yerel önizleme yamasıdır; sürüm, arşiv, paket manifesti, sunucu
kataloğu veya Launcher değiştirilmedi ve yayın yapılmadı. Sonraki oyun paketi
güncellemesinde üç ürün dosyası (`server.js`, `public/script.js`, `public/style.css`)
birlikte alınmalıdır; yeni Launcher sürümü gerektirmez.

Ek kapsam kontrolü: aynı regresyon gerçek sunucudaki iki gömülü iframe'i ve
`/widget-split.html?view=profiles` / `?view=bar` doğrudan adreslerini açar.
Yerel logo fixture'ları çözülür, iki profil arasında saat görünür; barın iki
hediye resmi, adetleri ve çizgisi görünür. Seçili profil yokken profil alanının
boş kalması mevcut sözleşmedir; yayın kaynağına sahte kişi eklenmedi.
Launcher 8.0.7'nin mevcut `vs-split-native.test.cjs` (4 test) ve
`vs-split-native.browser.cjs` (3 test) kontrolleri de geçti. Gerçek host'un
yerel ve relay biçimli URL'leri, tema/arka plan, ayrı bar ve 1024 px portre
koruması çalıştı. Bu yerel fixture sonucudur; üretim Render uç noktası veya
gerçek TikTok bağlantısı sonucu değildir. Launcher ürün kaynağı değiştirilmedi.

## 14 Aralık 2026 — Profil Puanlama 7.0.7 HD ve kalıcı puan listesi

Doğru katalog kimliği `puanlama`, paylaşılan çalışma paketi `tiktok-vs` ve
başlangıç modu `?app=puanlama`dır. `profile-contest` ayrı Profil Yarışması oyunudur.
Teke Tek 0.5.18 kaynak şeritleri ve byte motoru yeniden kullanılır. Küçük fotoğraf
hemen gösterilir; gerçek kısa kenarı en az 512 px olan dosya HD sayılır. 1080 px
dosyanın yönetim ve widget tarafındaki bayt eşliği sentetik fotoğrafla doğrulandı.
SHA-256 içerik paylaşımı ve fotoğraf kimliği/generation koruması vardır.

En yüksek puan listesi `.rating-top.json` içinde schema1 ve atomik geçişle saklanır.
0–10 ortalamalar sayısal sıralanır; düşük sonraki tur eski rekoru silmez. Yönetici
puanla ekler, +1 yapar veya çıkarır. Kaynak fotoğrafları `.rating-portraits` altındadır.
Her iki yol da `MNG_GAME_DATA_DIR` ile mevcut kullanıcı veri dizininde kalır.
Ortak Launcher LIVE sahibi korunur; portre servisi yeni LIVE bağlantısı açmaz.

Önemli: gerçek HTTPS leaderboard belgesi Launcher 8.0.24 içinde coin listesine
sabitlenmişti. Launcher 8.0.25 puanlamaState.liste tüketen belgeyi ve oyunun HD
fotoğrafını eski ortak thumbnail önbelleğine üstün tutan dar düzeltmeyi içerir.
Yerel `widget-rating-top.html` yalnız başına eski Launcher bağlantısını düzeltmez.

Hedefli Nx `build` ve `portrait-top`: 8/8 test. Gerçek normal puanlama açılışı,
oylama, sonuç, yeni boş tur, manuel liste, yeniden açılış, HD ve VS hediye ayarını
koruma doğrulandı. Launcher gerçek host+yerel Chrome: 1/1; HTTPS benzeri önek,
puan sıralaması/güncelleme, 72→1080 px, çıkarma ve reconnect. Gerçek LIVE testi yok.
Bu kaynak 7.0.6 temelinin üzerine uygulanır; eski yanlış oyundaki kurulum geri alındı.
