# TikMnG oyun gelistirme sozlesmesi

Bu calisma alanindaki oyunlar ve masaustu baslaticilari guncellenirken asagidaki
kurallar temel urun davranisidir. Yeni bir ozellik bu kurallardan birini bozuyorsa
teslim edilmez.

## Degismeyecek davranislar

- Baslatici tek oyun sureci acar; mevcut oyun aciksa ikinci kopya olusturmaz.
- Yukleme ve gecis ekranlari oyunun kendi menu/yukleme ekranlarini gizler, fakat
  hata ve zaman asimi sessizce yutulmaz.
- Yaris oyunlari `staging -> countdown -> racing -> results -> resetting`
  durum makinesini kullanir. Yaris yalnizca kullanicinin belirledigi baslatma
  eylemiyle baslar; test araclari veya onceki turun katilimcilari otomatik yarisa
  baslamaz.
- Yeni tur temiz ve bos bir pistle acilir. Bekleyen canli yayin olaylari kaybolmaz,
  ancak kullanici onayi olmadan eski katilimcilar tekrar piste doldurulmaz.
- Canli yayin olaylari idempotent islenir. Ayni event kimligi iki kez arac,
  hiz, skor veya odul uretmez.
- Profil, kullanici adi ve hiz bilgisi kendi nesnesine sabitlenir. Uzaklikla
  devlesmez, lider cizgisiyle baska yere tasinmaz ve ekranin tamamini kaplamaz.
  Gorunen bir arac sadece baska etiketle cakistigi icin gizlenmez; uzaktaki
  kimlikler aracla birlikte kontrollu bicimde kuculur.
- Oyun sesi, sunum sesi, seyirci ve ozel arac sesi ayri kanallardir. Bir kanaldaki
  hata diger sesleri kesmez. Turkish Forza'da ESC ayar menusu yarisi, araclari
  veya motor seslerini duraklatmaz; ayarlar acikken de oyun devam eder.
- Kalici skor, rekor ve kazanan verileri surumlu semayla atomik yazilir. Bozuk
  kayit oyunu acilmaz hale getirmez; guvenli bos varsayilana doner.
- Grafik ayarlari kaydedilir ve yeniden acilista uygulanir. Pencereli tam ekran,
  cozunurluk ve kalite degisiklikleri ana oyun dongusunu yeniden baslatmaz.
- Masaustu oyunlari pencere modunda kompakt bir boyutla acilabilmeli. Kullanici
  pencereyi kenarlarindan boyutlandirabilmeli, kucultebilmeli ve buyutebilmeli.
  Bu davranis mevcut oyunlara kendi kucuk guncellemelerinde eklenir ve
  oynanisla yayin baglantisi icin yeniden baslatma gerektirmez.
- Mod, oyunun mevcut fizik/AI sistemini korur. Gorsel model degisimi direksiyon,
  teker temasi, carpisma veya pist spline'ini degistirmez.

## Guncelleme kapisi

- Godot oyunlarinda once hizli, salt okunur sozdizimi kontrolu kullan:
  `D:/TikMnG-GitHub-Araclari/gdtoolkit-runtime-4.5.0/Scripts/python.exe`
  ile bu calisma alanindaki `tools/quick-code-check.py --project <oyun-koku>`.
  Varsayilan kapsam `mod/*.gd` ve `bridge/lib/*.cjs`; tek dosyalar da verilebilir.
  Icerigi veya arac surumu degisen dosyalar yeniden kontrol edilir. Bu onbellek
  yalniz sozdizimine aittir; oyun/test basarisi olarak raporlanmaz.
- Ara degisikliklerde etkilenen davranisin dar regresyonunu calistir. Ayni kodda
  basarili olan tam testleri yeni bir degisiklik, hata veya acik bulgu olmadan
  tekrarlama. Teslimde asagidaki tam surum kapisi ve oyun ici kontrol korunur.

- Uzun Git, derleme ve test ciktilarinda kurulu RTK varsa ozetini kullan.
  Hata durumunda tam ciktiya don. Kontrolun basarisini cikis koduyla dogrula.
- JavaScript oyunlarinda tekrarlanan olay ve tur gecisi gibi kurallar icin
  fast-check kullanilabilir. Ilk ornek Teke Tek Profil'in
  `outputs/profile-duel-release-0.1.0/tests/scoring-replay.test.mjs` testidir.
  Test basarisiz olursa fast-check seed ve path bilgilerini sakla.

1. Once mevcut davranis ve kullaniciya ait degisiklikler okunur.
2. Degisiklik dar kapsamli yapilir; ilgisiz dosyalar yeniden yazilmaz.
3. Yeni davranis icin otomatik regresyon testi eklenir.
4. Projenin `tests/release-gate.ps1` betigi hatasiz tamamlanir.
5. Oyun icinde gercek acilis, bekleme, baslatma, bitis ve temiz tur kontrol edilir.
6. Test araci, test katilimcisi ve acik panel teslimden once temizlenir.

## Ortak oyun altyapisi ve proje hafizasi

- Yeni oyun yazmadan once mevcut yayin baglantisi, olay normalizasyonu, profil
  onbellegi, ayar ve kalici kayit modulleri incelenir. Dogrulanmis ortak davranis
  yeniden kullanilir; her oyun icin baglanti ve profil sistemi bastan yazilmaz.
- Yayin oturumunun tek sahibi olur. Launcher ve oyun ayni hesaba bagimsiz iki
  baglanti acmaz. Yeniden baglanma eski olaylari iki kez uygulatmaz.
- Profil icin kullanici adi, takma ad ve mevcut en kaliteli portre ayrilir.
  Portre guvenli onbellekten gelir; indirme gecikmesi kimligi kaybettirmez.
  API'nin vermedigi sessiz izleyici kimlikleri varmis gibi gosterilmez.
- Racon Krali ve secili hediyeyle sahip degistiren portre widget'lari, yayin
  sahibi ve widget'a gore kaydedilir. Son gecerli hediye gondericisi ve elde
  edilen en iyi portre, yeni yayin odasi ve launcher yeniden acilisi boyunca
  korunur. Viral Benim ve yayinlik hediye liderleri, ayni odaya yeniden
  baglaninca korunur ve dogrulanmis yeni bir oda acildiginda sifirlanir.
  Test hediyeleri kalici sahiplere veya yayinlik hediye liderlerine yazilmaz.
- Yayin kaynagi, baglanti sahipligi, olay semasi, profil ve kayit dosyasi yollarini
  her oyunun kendi teknik notunda belirt. Bilinen arizalar ve dogrulama sonuclari
  da dosyada kalir; yalnizca sohbet hafizasina guvenilmez.
- Yerel/sentetik test, gercek yayin testi ve kullanicinin gordugu/duydugu sonuc
  birbirinden ayrilir. Baglanti acilmasi hediye tesliminin veya profil goruntusunun
  test edildigi anlamina gelmez. Test edilmemis davranisa tamamlandi denmez.
- Yeni oyun ve widget degisiklikleri once TikMnG yonetici onizlemesine alinir.
  Testleri ve paket kontrolleri tamamlanan TikMnG guncellemeleri GitHub'a
  dogrudan yayimlanir. Render dagitimi icin kullaniciya dogrulanan commit bildirilir.
- Bu dosya bu calisma alaninin kalici sozlesmesidir. Baska kok dizinde yeni proje
  acilirsa sozlesme ve ilgili ortak altyapi notlari o projeye de tasinir.
- Gorsel gelistirme, Unity modlama veya regresyon testi icin arac secerken
  `GITHUB-ARAC-REHBERI.md` dosyasindaki yerel kaynaklari ve uyumluluk notlarini
  kontrol et. Calisan oyun bagimliliklarini degistirmeden once ayri kopyada dene.

## Turkish Forza 0.5 ozel sozlesmesi

- Normal acilis Tsukuba pistinde serbest kamerayla ve sifir aracla bekler.
- P manuel geri sayimi baslatir; B tam ekran yayin/eylem panelini acar.
- Araclar yerel oyuncu degil, canli yayin katilimcilaridir.
- Hedef hiz ve gorunus ayni ilerleme kaynagindan hesaplanir; ekranda gorunen hiz
  ile model seviyesi birbirinden kopamaz.
- Pist guvenligi icin fiziksel hiz istegi sinirlanabilir; kullaniciya gosterilen
  hedef hiz ve gercek anlik hiz birbirinden acikca ayrilir.
- Arac ustu kimlikler portre, kullanici adi ve hizdan olusur; her aracla birlikte
  hareket eder ve kalabalik gorunuste okunabilirligini korur.

## Tanitim ve video uretimi

- Yeni tanitim, fragman ve anlatim videosundan once `VIDEO-URETIM-REHBERI.md`
  okunur. Varsayilan kurgu araci Remotion. Oyun fragmanlari icin varsayilan
  referans Uslu Yaratik fragmanidir. Gercek oynanis, oyunun kendi sesleri ve
  Callirrhoe anlatimi kullanilir. Onceki VoxCPM2 sesinin ayarlari
  `video-production/brand-voice.json` icinde bulunur.
- Indirilmis kaynak repo ile gercek projede kullanilan bagimlilik ayri raporlanir.
  Repo indirmek otomatik entegrasyon veya gorsel kalite garantisi sayilmaz.
- Onayli ses yerine eski Windows/Tolga veya rastgele baska bir sese sessizce
  gecilmez. Her yeni metinde telaffuz ve ses tutarliligi ayrica dogrulanir.

