# TikMnG Profil Yarışması 0.4.0

29 Kasım 2026 güncellemesi. Launcher ana oyun paketi; Render yayını bu işin dışındadır.

- Widget her zaman dört sabit çerçeve gösterir. Boş çerçeveler katılımcı eklenince dolar. Normal tur için en az iki farklı profil gerekir.
- Yorumdaki 1–4 sadece desteklenecek çerçeveyi seçer, FPS vermez. Sonraki hediyeler gerçek coin değeri × adet kadar FPS verir. Sonraki beğeniler varsayılan 100 beğeni → 1 FPS oranıyla sayılır; iki değer soldaki ayardan değişir. Yalnız kişiye ait artış sayılır, yayın toplamı kullanılmaz. Tercih değişikliği önceki FPS'i taşımaz. Kalan beğeni tur sonunda veya oran değişince temizlenir.
- Kısa, yatay isim/FPS satırı: isim solda, küçük sayı ve daha büyük FPS etiketi sağda. Normal profil taçları, widget alt markası ve görünür yayın test alanı kaldırıldı. Kalan süre biraz aşağı taşındı. Mevcut çerçeveler ve kazanan sahnesi korunur.
- Sağdaki Top listesi tur galibiyetlerini 1x/2x şeklinde tutar; pozitif en yüksek FPS kazanır. Eşitlikte mevcut oyun kuralı korunur: eşit birincilerin her birine bir galibiyet yazılır. Sıfır FPS turunda kazanan yoktur. Aynı tur tekrar işlenmez.
- Top listesi uygulama/yayın kapanınca silinmez. Kişiye +1, kişiyi kaldırma, tüm listeyi sıfırlama ve ayrı salt okunur Top widget bağlantısı bulunur. Gösterilecek kişi sayısı 1–100; tüm gerçek galibiyetler saklanır. Sıralama galibiyet sayısına göredir.
- Profil iyileştirmesi yüklenirken önceki çözülmüş fotoğraf görünür kalır. Eski bir indirme yeni portreyi geri alamaz. Kaynağın vermediği detay üretilmez.

## Bağlantı, kayıt ve paket

Üretimde launcher `launchProfileContest` üzerinden tek ortak canlı yayın oturumunu sağlar; bu paketin runtime'ı bağımsız SDK bağlantısı açmaz. `createHost` içine verilen `createConnection` SDK olaylarını mevcut normalleştiriciye iletir. Gösterilen profiller gerçekten gözlenen izleyicilerdir. Hediye serileri ve beğeni/yorum mesaj kimlikleri tekrarları engeller.

Launcher kayıt kökü `%APPDATA%/mng-tiktok-game/profile-contest`; `launcher-room.json` sabit oda kimliğini, `rooms/<uuid>.json` turu, beğeni ayarını, Top listesini ve tamamlanmış tur kimliklerini tutar. Şema 3, şema 2'yi koruyarak açar. Eski bitmiş tura geçmişten galibiyet eklemez. Atomik geçici dosya + yeniden adlandırma kullanılır; bozuk kayıt güvenli varsayılana döner. Orijinal portreler `portraits/` içinde saklanır, Top'taki bir kişinin genel izleyici listesinden çıkması portresini silmez.

Yerel ve HTTPS ana widget yolu `widget-overlay.html?room=<uuid>`, Top görünümü aynı bağlantıya `&view=top` ekler. Top widget'ı ana maç sesi kanalını sahiplenmez. Değiştirme komutları kontrol API'sindedir; yayın relay'i yalnız GET/HEAD kabul eder. İki widget mevcut tek HTTPS relay'ini paylaşır.

`node build-release.cjs` mevcut yerel esbuild'i kullanır (`TIKMNG_ESBUILD` ile değiştirilebilir). Yeni oyun bağımlılığı eklenmedi. `tests/release-gate.ps1` sözdizimi, tüm birim testleri, widget etkileşimi ve gerçek launcher pencere yolunda açılış/başlatma/bitiş/yeniden açılış kontrollerini çalıştırır. `tests/live-update.cjs` ayrı canlı kontroldür; öncesinde launcher'ın SDK oturumu ayrılır, böylece eşzamanlı ikinci bağlantı açılmaz. QA profilleri ve canlı bağlantı bilgileri dağıtım paketine girmez.

## Doğrulama

Tam yerel kapı ve gerçek native pencere döngüsü geçti. @vnextr kontrolünde gerçek SDK bağlantısı, oyun içi portreler ve gerçek HTTPS ana/Top widget'ı çalıştı. Son canlı raporu `qa/live-update-report.json` içindedir; sınırlı kaliteyle gelen kaynaklar 72px kalabilir, bazıları 540px veya üstüne yükseldi. Canlı hediye/beğeni alınması, izleyicinin 1–4 seçimini yapıp FPS üretmesinin ayrıca gözlendiği anlamına gelmez. Bu yönlendirme SDK biçimli izole regresyonlarla doğrulandı; canlı raporu gözlenen ve gözlenmeyen alanları ayrı yazar. Hiçbir platform ihlali garantisi verilmez.

## Geri dönüş

Sorun saptanırsa katalogdaki profil yarışması paketi önceki 0.3.0 URL/hash/boyutuna geri alınabilir. Önce şema 3 kayıt dosyasının yedeği tutulmalıdır; 0.3.0 şema 3 Top kayıtlarını okumaz. Yeni pakete geri dönünce kayıtlar korunur. Diğer oyunların, launcher sürümünün ve Render ayarlarının değiştirilmesi gerekmez.

---

Aşağıdaki notlar önceki 0.3.0 sürümünün tarihsel kayıtlarıdır; 0.4.0 davranışı yukarıda tanımlıdır.

# TikMnG Profil Yarismasi: Masaustu Test

## 30 Ekim 2026: Test 0.3

- Gorunmeyen yeni fotograflarin nedeni dogrulandi: mevcut URL onbellegi 1500
  kayda ulasinca indirmeleri tamamen reddediyordu. Artik eski URL kayitlari
  donusumlu tutulur; orijinal fotograf dosyalari silinmez. Ayni fotograf farkli
  CDN imzalariyla tekrar gelirse ayni orijinal dosya kullanilir. Eksik bir
  onbellek dosyasi yeniden alinir; kisa hata beklemesi istek firtinasini onler.
- Dort cercevenin hepsini doldurmak gerekmez. En az iki farkli kisiyle tur
  baslar; uc kisi de yarismaya katilabilir. Widget yalnizca secili cerceveleri
  tek sirada gosterir. Bos cerceve oy alamaz. Cerceve numaralari degismez:
  1/2/4 secildiyse oylar yine 1/2/4 ile verilir. Ayardan 2/3/4 cerceve secilir.
- Bos cercevelerde "Bir izleyici sec" yazisi bulunur. Profil secimi buyutuldu;
  masaustunde 940px genis secici ve 94px profil resimleri kullanilir. Ana panel
  mavi/siyah/kirmizi vurgu renkleriyle yenilendi. Mesaj metinleri tutulmaz veya
  gosterilmez; mesaj/begeni simgeleri ve son hediyenin gorseli/adi gorunur.
- Hazir sureler, gorunur dakika/saniye girisi ve detayli saat penceresi eklendi.
  Kalan sure calisirken veya duraklatilmisken puanlar silinmeden ayarlanabilir.
  +10/+30/-10/-30 saniye secenekleri ve istege bagli P/Bosluk/F8 kisayolu var.
  Yazi yazarken veya ayar penceresi acikken kisayol yarismayi tetiklemez.
- Widget olay akisi gecici kesilirse yalnizca bu sirada sinirli HTTP sorgusu
  kullanilir; olay akisi geri gelince ek sorgu durur. Eski surum/oturum yaniti
  yeni skoru geriye alamaz. Puan degisimi orijinal fotograf DOM'unu korur.
- 74 birim testi; tarayici, native Electron, winner, gercek HTTPS ve yeni panel
  regresyonlari gecti. Panel testi dolu onbellek, 2/3 kisi, bos cerceveler,
  kisayol, sure, mobil saydamlik, orijinal baytlar ve olay akisi kesintisini kapsar.
- @benyigit61 canli kontrolunde 7 mesaj, 60 begeni, 1 hediye ve 50 giris olayi
  alindi. Dort profil secimden once HD hazirdi: 1080, 768, 602 ve 1006px.
  Gercek HTTPS widget ayni cozunurlukleri gosterdi; 66sn boyunca ilk baglanti
  korundu, uyari yoktu. Rapor: qa/profile-refresh-live-benyigit61.json.
- Ayri eski/kayitli dort profil testinde 348px bir orijinal de vardi; HD kalite
  esigi bu profil icin gecmedi. Dusuk cozunurluklu kaynaktan yapay detay uretilmez
  ve her yeni fotografa aninda HD garantisi verilmez. Genel launcher yayini yok.

Bu uygulama normal launcher'dan bagimsiz yerel bir testtir. Genel guncelleme
veya launcher yayini yapilmadi. Masaustundeki "TikMnG Profil Yarismasi Test"
kisayolu mevcut Electron motoruyla bu klasordeki desktop.cjs dosyasini acar.
Kisayolun gorunen Turkce adi kurulum betiginde tanimlidir.

## Kullanim ve Veriler

- Yayin bolumune yayinci kullanici adi yazilir. Canli baglanti ancak dogrulanmis
  bir oda ve acik baglanti elde edildiginde "Bagli" olarak gosterilir.
- Cerceveye tiklamak profil listesini acar. "Mesaj atanlar" ve "Begenenler"
  ayri sekmelerdedir. Son mesaj/begeni sayisi ve secili cerceve numarasi gorunur.
  Bir kisi ayni listede tekrarlanmaz; her iki etkilesimi de yaptiysa iki sekmeden
  de secilebilir. Siralama ilk etkilesime gore sabittir, yeni olaylar listeyi ziplatmaz.
  TikTok tum sessiz izleyicilerin listesini vermez; yalnizca giris yapmak listeye eklemez.
- Ayni profil iki cercevede bulunamaz. Baska cercevedeki profili secmek yer degistirir.
- Iki veya dort cerceve her zaman tek yatay siradadir. Widget arka plani saydamdir.
- Widget'ta kullanici adi, "yarismaci" etiketi ve alttaki dekoratif cizgiler yoktur.
- Adlar yalnizca kontrol uygulamasindaki profil listeleri ve olay kaydinda bulunur.
- Puan arttikca tac isigi guclenir. Numara, profil ve puan gorunur kalir.

Varsayilan olarak her izleyicinin bir aktif yorum oyu vardir. Son gecerli 1/2/3/4
tercihi, o izleyicinin hediyelerinin hedefidir. Tercih degistirmek yalnizca yorum
oyunu tasir; onceden verilen hediye puanlari tasinmaz. Istisnasiz her hediye
coin basina bir puan verir; hediye secimi, izin listesi veya ozel puan yoktur.
Katalogda olmayan yeni hediyeler de canli olaydaki coin degeriyle puanlanir.
Eski test ayarlarindaki hediye kisitlamalari yukleme sirasinda yok sayilir.
Tamamlanan hediye serileri tek kez sayilir. Test formlari disari TikTok mesaji
veya gercek hediye gondermez.

Skorlar yerel sunucuda tutulur. Ekrani yenilemek skorlari silmez. Uygulama/sunucu
kapanirsa devam eden tur sonraki acilista duraklatilmis olarak geri gelir.
Normal launcher'in lisanslari, oyunlari ve ayarlari degistirilmez.

Test verileri D:/TikMnG-Profil-Yarismasi-Test/userdata altindadir (D yoksa Local
AppData kullanilir). Masaustu tarayici profili de bu uygulamaya ozeldir.

## Widget

Kontrol ekranindaki "HTTPS widget" alani ve kopyalama dugmesi, mevcut yayin
sunucusunun guvenli overlay servisini kullanir. Bu uygulamaya ayri namespace
ve oturum atanir; mevcut widget baglantilari degistirilmez. Lisans/cihaz bilgisi
yalnizca yetkilendirme sirasinda bellekten kullanilir; test dosyalarina veya
widget'a yazilmaz. Uygulama ile yerel sunucu yayin sirasinda acik kalmalidir.

Yerel yayin URL'si /widget-overlay.html?room=OTURUM seklindedir. Widget.html
tek basina bos dortlu tasarimi; widget.html?mode=2 ikili tasarimi gosterir.
Yerel tasarim sayfalari canli oturumun yerine kullanilmaz.

Avatarlar SDK'nin sagladigi en buyuk gecerli kaynaktan orijinal baytlarla
onbellege alinir; yeniden boyutlandirma ve yuz duzenlemesi yapilmaz. TikTok
bazen sadece 72 piksel kaynak verir; bu durumda HD fotograf elde edildigi
iddia edilmez. Daha buyuk kaynak geldigi zaman profil otomatik guncellenir.
Sonraki bir kucuk avatar olayi buyuk kaynaktan alinmis fotografi dusuremez.
Bir kaynak indirilemezse saglanan diger orijinal kaynaklar denenir; URL imzalari
degistirilmez ve fotograflar yapay olarak buyutulmez.

Secilen canli profiller icin ayrica herkese acik profil sayfasindaki yapilandirilmis
avatarLarger bilgisi kontrol edilir. Bu sadece 2/4 secili profilde calisir; profil
sayfasi engelliyse CAPTCHA asilmadan mevcut fotograf korunur. Istekler tek sirada islenir.
Bulunan kaynaklar 10 dakika, bulunamayanlar 1 dakika onbellekte tutulur; sure
ve boyut siniri uygulanir. Orijinal imzali URL'ler
degistirilmez. Gercek piksel boyutlari image-size ile karsilastirilir; daha dusuk
boyutlu bir kaynak kaliteli fotografin yerine gecemez. Foto kutusu buyutulurken
yuzlere yapay keskinlestirme veya uydurma detay uygulanmaz.

Widget cercevesi platin metal kenar, dort ayri numara rengi, ustte altin tac ve
asagida koyu puan plakasi kullanir. Tac yuzu kapatmaz; puan yazisi kutusuna sigar.
Acik/koyu yayin goruntulerinde okunurluk ve gercek alfa saydamligi test edilir.

## VS / Profil Puanlama Ortak Fotograflari

Yarismada secilen profiller artik VS ve Profil Puanlama'nin ayni .avatar-cache
orijinallerini okuyabilir. Kurulu normal launcher'in games/tiktok-vs onbellegi
ve mevcut gelistirme kopyasi salt okunur kullanilir. Dosya buyuklugu HD olcutu
degildir: orijinalin gercek piksel boyutu olculur, en az 512 piksel kaynaklar
aktarilir. Ayni fotografin yeniden sikistirilmasi veya yapay buyutulmesi yoktur.

Onbellekte yeterli fotograf yoksa, gelen TikTok olayindaki orijinal CDN adresi
acik VS/Profil Puanlama servisinin /api/image?highres=1 yoluna verilir. Once
/api/health kimligi tiktok-vs olarak dogrulanir; baska bir yerel uygulamaya
kullanici adi veya fotograf adresi verilmez. Bu destek ikinci bir Puppeteer,
tarayici gizleme veya CAPTCHA asma kodu baslatmaz. Mevcut oyunlar degistirilmedi.

Ortak servis modu icin VS veya Profil Puanlama yerel sunucusu acik olmalidir
(127.0.0.1:3000). Onbellekteki orijinaller servis kapaliyken de okunabilir.
Yarismada artik buna bagimli olmayan, asagidaki masaustu profil yukleyicisi de
bulunur. Su an genel launcher yayini yapilmadi.

Secili profillerin orijinal CDN kaynaklari yerel odada saklanir, widget'a verilmez.
Dusuk cozunurlukte kalan secili profiller yeniden acilista ve dakikada en fazla
bir kez yeniden kontrol edilir. Ayni kisi icin tek istek, servis icin tek sira
kullanilir. Buyuk fotograf sonradan gelen thumbnail ile dusmez; yuklenen HD
orijinaller ve tum puanlar korunur. Yeni profil sorgulari sessiz izleyici listesini
uydurmaz ve mevcut yayin baglantisini degistirmez.

## Sure ve Kazanan

Saatin yanindaki ayar dugmesi sonraki turun dakika/saniyesini belirler.
"Durdur" hem saati hem de yorum/hediye puanlamasini durdurur. Duraklatilmis
turda ayni dugme kalan sureyi degistirir; puanlar ve izleyici tercihleri korunur.
"Devam et" kalan sureden devam eder. Sure bitince yalnizca kazananin buyuk,
yuvarlak profili ve WINNER basligi gorunur; kaybedenler gizlenir. Bu goruntu
"Yeni tur" secilene kadar kalir. Esit en yuksek puanlarda BERABERE gosterilir;
gecerli oy olmayan turda rastgele kazanan secilmez.

Kullanilan ses, mevcut PUBG/Kartopu paketindeki winner.ogg dosyasinin aynisidir.
SHA256: f59126760ca2de63e2e5d4a4fa5b6ad22b7508c6b5933972c6af13e1292c6731.
Yeni bir ses sentezlenmedi. Her tur icin bir kez calinir; sonucu yenilemek eski
sesi yeniden calmaz. Widget aciksa masaustu ayni sesi ikinci kez calmaz.
Ayarlar bolumunde ses ac/kapat, ses seviyesi ve deneme dugmesi bulunur.
Masaustu uygulamasinda otomatik ses aciktir. Siradan tarayicilar kullanici
etkilesimi olmadan sesi engelleyebilir; yayin kaynaginin ses izni acik olmalidir.
Isletim sistemi/cikis aygiti veya Live Studio tarafindan kisilan ses zorla acilmaz.

TikTok'un yalnizca kucuk foto verdigi profillerde cercevenin fotograf dugmesi
orijinal HD fotograf yukleme secenegini acar. PNG/JPEG/WebP, 512-4096 piksel,
en fazla 5 MB kabul edilir. Dosya yeniden sikistirilmaz; orijinal baytlar hem
uygulamada hem HTTPS widget'ta kullanilir. Bu secim yeniden acilista korunur;
sonraki TikTok thumbnail olaylari yuklenen fotografi ezemez. "TikTok fotografini
kullan" ile otomatik kaynaga donulur. Bu secenek dusuk kaliteli kaynaktan
detay uretmez; yuksek kaliteli orijinal fotografi kullanmak icindir.

## Testler

- node --test tests/core.test.mjs tests/room.test.mjs tests/people.test.mjs tests/portraits.test.mjs tests/profile-sources.test.mjs tests/vs-portraits.test.mjs
- node tests/browser.cjs
- node tests/native.cjs
- node tests/https.cjs
- node tests/frame-visual.cjs
- node tests/winner.cjs
- node tests/vs-cache-widget.cjs
- node tests/live-probe.cjs KULLANICI_ADI
- node tests/live-widget.cjs KULLANICI_ADI
- node tests/live-audience.cjs KULLANICI_ADI

Tarayici ve native testleri ayri profiller kullanir. HTTPS testi gercek
sunucu koprusunu, sentetik yorum/hediye olaylariyla dener. Canli probe raporu
sentetik olay kullanmaz. Kayitli gercek avatarlar --cached=qa/KLASOR secenegiyle
ayrica test edilebilir; rapor bu durumda canli baglanti kuruldugunu iddia etmez.

29 Ekim 2026 kontrolunde @keremusers ile gercek oda, yorumlar ve profil
fotograflari alindi. Sonraki denemede oda cevrimdisi sonucu verdi; bu nedenle
HTTPS'te gercek profil render testi, ilk baglantida kaydedilen avatarlarla
yurutuldu. Gercek bir hediye atildigi gozlenmedi; A/B puan yonlendirmesi
sentetik olaylarla dogrulandi. Ayrinti qa/ raporlarindadir.

29 Ekim 2026 son kontrolde @itshakoooo canli yayinina baglanildi. Gercek mesaj ve
begeni olaylari ayri listelerde gorundu. Dort farkli kisi cercevelere uygulama
uzerinden secildi ve orijinal fotograflari HTTPS widget'ta yuklendi. Bu testte
sentetik olay kullanilmadi; gercek hediye gelmedi. Dort kaynak da 72x72 piksel
oldugu icin HD kalite iddia edilmez. Rapor: qa/live-audience-itshakoooo.json.

Son kalite iyilestirmesi ayni kaydedilmis gercek profillerle tekrar HTTPS'te
denendi: bir profil icin orijinal 1080x1080 kaynak bulundu; diger uc kaynak
72x72 kaldi. Bu son kontrol yeni bir canli baglanti degil, kayitli profiller ve
sentetik puan olaylariyla yapildi. Rapor: qa/live-widget-result.json.

Sure/kazanan eklemesi 44 birim testi, tarayici, native Electron ve gercek HTTPS
koprusu ile kontrol edildi. Winner testi HD fotograf baytlarini, asiri/kucuk/
gecersiz yukleme reddini, duraklatma, kalan sure duzenleme, tur sonu, sesin
cozulup bir kez calinmasi, esitlik, oy olmayan tur, yeniden acilis ve mobil
saydamligi denetler. Bunlar ayri QA oturumlaridir; asil test odasinin yarismacilari
ve puanlari degistirilmez. HTTPS puan olaylari sentetiktir; gercek hediye testi
yapildigi iddia edilmez. Raporlar qa/winner-result.json ve qa/https-result.json.

Ortak VS fotograf destegi ve kisa basarisizlik onbellegiyle 55 birim testi gecer. Ayrica mevcut VS/Profil
Puanlama onbellegindeki dort gercek 1080x1080 orijinal, ayri bir QA odasinin
HTTPS widget'inda birebir dosya SHA256 eslesmesiyle dogrulandi. Kazanan ekrani
da ayni HD kaynagi kullandi. Bu kontrol yeni bir canli yayindan fotograf cekimi
degildir ve kullanicinin son sectigi dort dusuk cozunurluklu profilin HD oldugunu
kanitlamaz. Asil oda degistirilmedi. Rapor: qa/vs-cache-widget-result.json.

Son noscopex22 canli kontrolunde gercek yayina baglanildi; mesaj, begeni ve bir
hediye olayi gozlemlendi. Dort gercek profil cerceve seciciden yerlestirildi.
Uygulama ile HTTPS widget ayni cozumurlukleri gosterdi: 100x100, 72x72, 72x72,
72x72. Islev testi gecti ancak kalite testi GECMEDI. Bu sonuc HD duzeltmesinin
tamamlandigi anlamina gelmez. Bu ortamdaki 127.0.0.1:3000 VS servisi yanit
vermedigi icin yeni profillerle servis uzerinden HD cekim henuz dogrulanamadi.
Rapor: qa/live-audience-noscopex22.json. Asil test odasinin yayincisi/puanlari
bu canli kontrol tarafindan degistirilmedi.

## Otomatik Masaustu HD Hazirlama

Yonetici on izleme paketindeki VS/Profil Puanlama'nin buyuk foto icin sayfa
yuklenmesini bekledigi dogrulandi. Yarismanin yalnizca HTTP ile HTML okuyan
yolu bunu yapmadigi icin 72px avatarlar ekranda kaliyordu.

desktop.cjs artik kendi yerel sunucusuna lib/desktop-portraits.cjs yukleyicisini
baglar. HTTP veya paylasilan VS onbellegi yeterli orijinal vermediginde yalnizca
secili profiller icin normal bir Electron sayfasi yuklenir. Gercek kullanici adi
dogrulanir; profilin avatarLarger verisi veya gorunen buyuk avatar kaynagi alinir.
Kaynak indirildikten sonra gercek piksel boyutlari yeniden kontrol edilir.
URL imzalari degistirilmez; resim buyutulmez, yeniden uretilmez veya sikistirilmaz.

Bu yukleyici VS/Profil Puanlama'nin acik olmasini gerektirmez. Ayrik, kalici olmayan
bir tarayici oturumu kullanir; kullanicinin Chrome/TikTok oturumuna veya sifrelerine
erisimi yoktur. Sandbox ve context isolation acik, Node erisimi kapalidir.
Izinler, popup, dosya indirme ve medya/video istekleri reddedilir. Tarayici
kimligini saklama, navigator yamasiyla gizleme veya CAPTCHA cozme yoktur;
dogrulama engelinde islem durur. Tek profil sirasi, 18 saniye istek suresi,
8 bekleyen is ve basarisizlikta bir dakika bekleme kullanilir. Ana pencere
kapaninca arka plan profil pencereleri ve sunucu da kapanir.

Son masaustu testinde noscopex22 yayinindan daha once alinan dort gercek profil
normal sayfa yukleyicisiyle otomatik alindi: 899x899, 551x551, 1080x1080, 551x551.
Dort yukleyici cagrisi da orijinal kaynak dondurdu. Gercek HTTPS widget ayni
cozunurlukleri gosterdi. Bu kontrol yeni bir canli baglanti degildi; son yeni
baglanti denemesinde noscopex22 cevrimdisi sonucu verdi. Asil test odasinin
secili profilleri degistirilmedi. Rapor: qa/desktop-quality-result.json.

- node --test tests/core.test.mjs tests/room.test.mjs tests/people.test.mjs tests/portraits.test.mjs tests/profile-sources.test.mjs tests/vs-portraits.test.mjs tests/desktop-portraits.test.cjs
- node tests/desktop-quality.cjs
- node tests/desktop-quality.cjs --live=YAYINCI

61 birim testi; masaustu HD + gercek HTTPS gorsel testi; native Electron ve
sure/kazanan kontrolleri gecer. TikTok tarafinda orijinali bulunamayan, engellenen
veya zaten dusuk kaliteli fotograflara HD garantisi verilmez. Elle orijinal foto
yukleme secenegi yedek olarak korunur; otomatik yolun yerine zorunlu tutulmaz.

## Liste On Hazirligi ve Serbest Sure Kontrolu

Mesaj/begeni/hediye ile gozlemlenen profiller secimden once HD icin hazirlanir.
En fazla iki profil ayni anda islenir, arka plan kuyrugu 24 kisi ve otomatik
hazirlama 10 dakikada 60 yeni kisiyle sinirlidir. Cerceveye secilen kisi
bekleyenlerin onune alinir. Hazir orijinal mevcutsa secim aninda yeniden
TikTok profil istegi yapilmaz. Liste HD/hazirlaniyor/kaynak alinamadi durumunu
ayirir. Yeni, hic gorulmemis veya TikTok tarafindan engellenen bir fotograf
icin aninda HD garantisi yoktur. Normal masaustu cozumleyicisi olan uygulama
yavas HTTP profil HTML yolunu once denemeden orijinali hazirlar.

Kalan sure calisirken veya duraklatilmisken degistirilebilir; puanlar, secimler
ve runId korunur. Duraklat/devam et her aktif turda kullanilabilir. Widget
baglantisi ana sahnenin ustunde, ayri Kopyala dugmesiyle gorunur. Hediye atanlar
sekmesi toplam coin ve hediye adedini gosterir; oy vermeyen/duraklatmada hediye
atanlar da listelenir ama puanlar sadece aktif tur ve tercih kuraliyla islenir.
Tamamlanmamis seri ve tekrar oynatilan terminal hediye olaylari sayilmaz;
hediye tekillik kayitlari yeniden acilista korunur.

SDK'nin mesaj cozumleme hatasi saglikli baglantiyi kapatmaz. Gercek soket/ağ
hatasi otomatik yeniden denemeye devam eder. Ayni bagli yayinciya tekrar Baglan
demek calisan baglantiyi dusurmez. Bir yayin kesintisiz kalacak diye garanti
verilmez. Bu degisiklikler yalnizca ayri Profil Yarismasi test uygulamasindadir;
genel launcher veya yayinlanmis oyun paketleri degistirilmedi.

HD orijinaller icin iki indirme kanali ayrildi; kucuk avatarlar bunlari
dolduramaz. Normal kuyruk 96, toplam kuyruk 128 is ile sinirlidir. Puan ve
tac parlakligi degisince mevcut cozulmus fotograf DOM dugumu korunur;
fotograflar yeniden olusturulup tekrar indirilmez.

71 birim testi ve tarayici/native/winner/gorsel kontrolleri gecer. Son yeni
@mlbb_gossipgirl canli kontrolu 328 saniye boyunca ilk baglantida kaldi;
64 mesaj, 131 begeni, 6 hediye ve 116 giris olayi alindi. 6 hediye gonderen
icin toplam 15 hediye / 15 coin listelendi. Ilk dort gercek profilin ucu
secimden once HD hazirdi (941, 797, 1080 px), biri 72 px kaldi ve buyuk kaynagi
alinamadi. Gercek HTTPS widget ayni boyutlari gosterdi. Bu nedenle tum
fotograflarin kalite testi GECMEDI; her foto aninda HD diye raporlanmaz.
Indirme kanali onceligi bu canli kontrolden sonra eklendi ve ayrik yogun
kuyruk testiyle dogrulandi. Rapor: qa/desktop-quality-result.json.

## Son Cerceve Guncellemesi

Cerceveler > Animasyonlu bolumundeki ilk alti tasarim gercek islemeli altin,
tas ve mermer heykel gorselleriyle yenilendi. Sultan Sarayi, Yakut Kosku,
Lale Devri, Zumrut Divan, Imparatorluk Muhru ve Olimpos. Isik hareketleri
yalnizca cerceve uzerindedir; fotograf islenmez veya hareket ettirilmez.
15 sabit cerceve ve diger dokuz animasyonlu model korunur. Kullanici daha
fazla gorsel uretimini durdurdugu icin yalnizca tamamlanan alti varlik eklendi.

Kaynaklar ve istemler: assets/frame-sources/README.md.
Yeniden derleme: node build-frame-art.mjs, ardindan node build-widget.cjs.
Kontroller: 83 birim testi, tests/sculpture-frames.cjs,
tests/animated-frames.cjs, tests/native.cjs ve tests/https.cjs gecer.
