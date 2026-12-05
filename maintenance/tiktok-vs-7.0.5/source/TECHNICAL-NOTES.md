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
