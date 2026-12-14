# TikMnG oyun gelistirme sozlesmesi

## 14 Aralık — ilk genel yayın son kapsamı

- Kullanıcı tam oyun dosyaları için hak sahibinden dağıtım izni bulunduğunu
  açıkça teyit etti. TikMnG/Launcher'dan ek oyun/demo indirmeden TEK TAM PAKET
  olarak kurulacak; yalnız mod + ayrı temel oyun kurulumuna dönülmeyecek.
- Yeni sürüm 0.1.36 adayı: eski merkez/50m yağış yerine yakında sağ/sol odak,
  büyük miktarda kare bütçeli hazırlama/yağış, bildirim yazısında küçük artış,
  mevcut müzik seviyesine bir kez x0.20 ve kullanıcının kendi PNG'sini indirme.
- Kullanıcı @thecadyxd gerçek LIVE denemesi, üst üste 100K ve 1M ekleme dahil
  genel kontroller, sonra tekrar sormadan genel yayın istedi. Kaydedilmiş B
  eylemleri korunacak. İzin teyidi kullanıcı beyanıdır; belge görülmüş denmez.
- Bütün oyunlar için tek paket tercihi kök AGENTS.md'ye kaydedildi. Eski
  yaklaşık 50m ekleme mesafesi bu son yağış talimatıyla değişmiştir.

## 14 Aralık — kullanıcıyla son eksikler ve indirilebilir yayın hedefi

- Kullanıcı yeni dünya oyununun tasarımını kaydettirip aktif işi Karınca
  Bahçesi'ne çevirdi. Oyuna kendisi girip gördüğü eksikleri söyleyecek;
  bildirilen eksikler tamamlandıktan sonra indirilebilir yayın hazırlanacak.
- Mevcut yerel başlangıç 0.1.35'tir. Kullanıcının kaydettiği B eylemleri,
  ses/oyun ayarları ve kayıtlar korunur. Şimdiki yön eski 3M/25m notları değil,
  aşağıdaki 1M başlangıç / 5M kapasite / yaklaşık 50m bekleyen tepe davranışıdır.
- Bu not yayın yapıldığı veya paketin son kullanıcı denemesinden geçtiği
  anlamına gelmez. Yeni bildirimler alındıkça dar düzeltme ve hedefli kontrol
  yapılır; sırf bağlam değişti diye başarılı geniş testler tekrarlanmaz.

## Karınca 0.1.35 — 14 Aralık son yön

- 1M başlangıç korunur, saha ve ayrılmış iniş toplamı 5M. Yalnız fazlası
  Bekleyen'dir. Merkezde geniş tepe ve kendiliğinden dağılım; bekleyenden
  boşalan miktar yaklaşık 50 m ileride küçük tepe yapar. Eylem için oyuncu
  teması gerekmez. 3M sınırı ve 25 m yağış mesafesi eski tercihtir.
- Native müzik ilk açılışta önceki seviyenin yarısına iner. Toplama sesi ve
  kaydedilmiş B eylemleri korunur. Ekle/sil için ayrı kısa ses, boşaltmada
  kısa pırt. Uygulama ve kanıtlar TECHNICAL-NOTES.md 0.1.35 bölümündedir.

## Karınca 0.1.30 — 14 Aralık yeni kullanıcı yönü

- Yeni oturum ve Yeni bahçe 1.000.000 ayrı meyve konumuyla başlar; bahçe
  kapasitesi 5.000.000 kalır. Yeni kayıtta yapay bekleyen yoktur. Gerçek eski
  bekleyen/düşmekte olan işler ve olay makbuzları korunur; kayıt sınırı yeni
  başlangıç miktarına düşürülmez. Aşağıdaki eski 5M başlangıç notu güncel değildir.
- Büyük karıncada vakum 18m'de sabit kalmaz; 0..500 kademede 3..72m'dir.
  768 tekil rezervasyon ve önceden hazırlanan 1024 animasyon havuzu vardır.
  Büyük alan, yakındaki 10m ve kareler arasında 4096 sütunluk dış taramayla
  aranır; gizli meyve yeme veya her kare bütün bahçeyi tarama yapılmaz.
- Mevcut 3ms oyuncu iş bütçesi, tek meyve/tek varış sayımı ve görüş denetimi
  korunur. Başlangıç yardımcı hızı değişmez. İlgili hedefler fresh-start,
  growth, waiting, intake ve live'dır; değişmeyen başarılı testleri tekrarlama.
- Bağlantıda HTTP oda sorgusu yardımcı denetimdir; başarısız olması sağlıklı
  socket'i kapatmaz. Ortak LIVE sahibi ve olay tekrar koruması korunur.

## Karınca 0.1.29 — yoğun yemede akıcılık

- Büyüme nominal çekim hızını artırır; ağır yeme tek kareye yığılmaz. Toplama
  kredisi ve yaklaşık 3ms oyuncu yeme bütçesi sonraki kareye bounded taşınır.
  Her model tek meyvedir; yutma yolu, küçülme ve varış sayımı korunur.
- Tüm aday listesini sıralama; AntFoodCandidates aynı en yakın sınırlı grubu
  seçer. AntFruitVolume.ExposedStart, IsExposed ile eşdeğer kalmalıdır.
- Yoğun efekt Transform argümanları AntFastInterop ile çağrıya ait stack'tedir.
  Yeni native fonksiyon ABI'si değildir; runtime_invoke hata kontrolü korunur.
  Animasyon havuzu yüklemede hazırlanır; oynarken yeni yüzlerce kök yaratılmaz.
- Görünmez yürüyüş yaması 32m / 0,4m hücre / 6m yeniden merkezleme kullanır.
  Çift mesh güvenliği ve doğal düşüş korunur. Kaynak/ölçüm TECHNICAL-NOTES.md
  0.1.29 bölümündedir; sonraki değişiklikte Nx intake hedefi de dikkate alınır.

## Karınca yerel 0.1.28 — eylem ve uçuş sürekliliği

- Yağmur kaynağı oyuncuya/kameraya veya boşluğun iniş noktasına bağlanmaz.
  Her dalga merkez çevresinde 32m içinde farklı odak seçer; odağın çevresinde
  18m yağmur alanı vardır. Aynı dalga sürerken odak değiştirilmez.
- Native SetControlEnabled(true) Idle'a geçer. Sahip olunan aktif latched uçuş
  B/odak kesilmesi dönüşünde korunur; menüye girmek veya eylem almak iniş değildir.
  Hapis, devre dışı oyun ve manuel uçuş kapatma bu korumayı kullanmaz.
- Global falling.Count ile bütün emişi durdurma. Yalnız seçilen meyvenin kendi
  hazır/görünür/iniş durumunu denetle; uzaktaki düşüşler sabit meyveleri engellemez.
- 905 hediyelik onaylı katalog ve mevcut PNG'leri paketlenir. Kısmi kurulu/LIVE
  listesi paketli kataloğu küçültmez. Kullanıcının kayıtlı eşleştirmeleri korunur.
  Ayrıntı ve dar native ölçümler TECHNICAL-NOTES.md / 0.1.28 bölümündedir.

## Karınca yerel 0.1.27 — 13 Aralık

- Oyunun giriş adı TikMnG / Böcek Bahçesi. Aydınlık `assets/menu-garden-v1.png`
  arka planı ve Oyna / Yayına bağlan / Ayarlar düğmeleri korunur. B paneli ayrı
  oyun içi yayın/eylem panelidir; ESC native ses/grafik ayarlarını açar.
- Başlangıçta 5M konum, yeni kayıtta sıfır bekleyen. Gerçek kabul edilmiş
  eski bekleyen işler kaybolmaz. Yaklaşmaya bağlı iç meyve gösterimi kaldırıldı;
  açık yan yüzeyler global güncellenir. Büyük silmede ara iç duvarları yeniden
  oluşturma; bu davranış 1M silmeyi 28 saniyeye çıkarıyordu.
- Yerel kurulum ve ölçümler TECHNICAL-NOTES.md içindeki 0.1.27 bölümündedir.
  QA DLL'si üretime taşınmaz; GitHub/Render veya gerçek LIVE testi yapılmış sayılmaz.

## Karınca Bahçesi — son açılış tercihi, 12 Aralık 2026

- 0.1.26 / 13 Aralık son yön: bahçe üst sınırı 5 milyon; yer ayrılan düşüş
  miktarı Yağışta, yalnız kapasite üstü Bekleyen'dir. Ana sayaç en çok 5 milyon
  gösterir. Bekleyen katıl çağrısının altında yuvarlatılmış tek panelde, gönderen
  fotoğrafı ve adıyla görünür; kabul edilmiş miktar ve fotoğraf anahtarı kalıcıdır.
- Ekle yoğun yağmur olarak, bakış yönünde yaklaşık 50 m ileriden ve geniş
  yayıcıdan düşer. Normal yerçekimi 9,81 m/sn²; dar dik sütun yoktur: komşu
  desteği ve ideal yükseklik +12 sınırı uygulanır. Düşüş ve ekleme işleri ayrı
  3 ms kare bütçesine, havadaki yağış 4096 ayrı modele sahiptir.
- 1 küçültür, 2 büyütür; basılı tutma desteklenir. Menü/ayar/yazı alanında
  çalışmaz. Boyut +%10/kademe, çekim gücü +%20/kademe başlangıca göre lineerdir;
  500 kademe ve 512 emiş animasyonu sınırları korunur. Shift kara ve yatay
  uçuş için eski 2,5 yerine 3,5 çarpan kullanır; dikey uçuş 8 m/sn kalır.
- Vakum arama yarıçapı başlangıçta 3 m; kademe başına 0,12 m artar ve 18 m'de
  kalır. İleri bakış merkezi ayrıca korunur; görünmeyen/kapalı meyve yenmez.
- Yardımcılar 10 m içinde doğar; süreleri boyunca başlangıç oyuncusunun 10 katı
  nominal toplama bütçesiyle yürüyüp emer. Büyük yuvarlak profiller korunur.
  İki model ve 128 emiş havuzu yüklemede hazırlanır. Boşta yürüme oynatılmaz.
- Yeni kalite tercihi High / Low shadows / Full textures; önceki düşük ayar
  bir defa yükseltilir ve kaydedilir. Sonraki kullanıcı seçimi korunur.

- 0.1.25 / 13 Aralık: büyümede otomatik kamera 14–35 m arasında kalır; çok
  uzağa kaçmaz. Pivot büyümesi de en çok 2,5 kattır. Native metre cinsindeki
  zoomTarget/zoomDistance/currentDistance birlikte güncellenir; elle zoom/orbit
  ve FOV 100 korunur. Pencere Windowed=3 ve gerçek Windows büyütülmüş durumuyla
  açılır; küçült/geri yükle/kapat düğmeleri kalır. Borderless zorlaması yoktur.
- Toplama gücü her kademede başlangıcın %10'u kadar artar (200'de 21 kat akış
  bütçesi); göbek yağlanması da oyuncu akışını artırır. Her meyve ayrı model ve
  tek sayaç birimidir. Emiş havuzu 512, bir çağrının üst sınırı 384'tür.
- Büyük karıncada zemin eğilmesi 0,3–0,5 sn ile yumuşar; görünür basamak salınımı
  dünya uzayında en çok 0,12 m'dir. Dünya adım yüksekliği en çok 1,5 kat artar,
  native yerel ölçeğe bir kez çevrilir. Dünya çarpışma yarıçapı 0,39 m korunur.

- 13 Aralık son paket tercihi: yeni kurulum High kalite
  (GraphicsQuality.High=2), düşük gölge ve tam çözünürlüklü doku kullanır.
  Native kayıtlı grafik tercihleri varsayılanın önündedir; oyuncu ESC menüsünden
  kaliteyi yükseltebilir ve kaydettiği değer sonraki açılışta korunur.

- 0.1.23: her meyve bir birim ve bahçede ayrı bir konumdur. Bahçe yaklaşık
  435 m genişliğindedir. Uzakta da yakında da gerçek yüzey meyveleri aynı ölçüde
  çizilir. Büyük uzak temsilci modelleri kullanılmaz. Yaklaşmak yalnız kapalı alt
  katmanları hazırlar; üst meyvenin konumu veya boyutunu değiştirmez. Meyveler kendi alt
  kenarından desteğe oturur. Yalnız açık ve görüşteki meyve emilebilir. Göbek ve sayaç
  ağza ulaşan her meyve için bir adet güncellenir. Dikey uçuş 8, ivme 12;
  Shift yatay hızı artırır.

- Her değişiklikte kontroller Nx üzerinden seçilir: kökteki
  `tools/run-targeted-checks.ps1 -ProjectRoot apps/ant-garden -Checks <hedef>`.
  Hedefler `native-build`, `single-fruit`, `growth`, `belly`, `waiting`, `join`.
  Yalnız etkilenen hedefi seç, başarılı değişmeyen girdiyi tekrar çalıştırma.
  `.nx`/`.checks` ve geliştirme `node_modules` müşteriye paketlenmez.
  Native hareket/görüntü/LIVE sonucu bu kod önbelleğiyle eş anlamlı değildir.

- Her yeni uygulama açılışında 5.000.000 meyvenin tamamı bahçede, kademe 0 ve
  boş karın hazırlanır. Yayın/eylem ayarları ve tekrar işlemeyi
  engelleyen olay makbuzları korunur. Oyun içindeki menü açma ilerlemeyi sıfırlamaz.
- Her zaman ikinci alet (emiş/native slot 1) kullanılır. Büyüme karın kapasitesini
  artırır. Sayaç üst ortada, üstten 48–96 piksel aşağıdadır. Karın alt ortada,
  bildirimler bunun üstündedir. Karın 10.000 ile başlar; kademe başına 10.000
  artar, 4.990.000'de kalır. Büyüme başlangıç boyutunun %10'u/kademe olarak
  lineerdir; üst sınır 500, native stat eğrisi ayrıca 24 ile sınırlanır.
- Ayrı giriş/ana menü gösterilmez; doğrudan onaylı oyun içi B paneli açılır.
  ESC ve paneldeki Oyun Ayarları, oyunun gerçek ses/görüntü ayarlarını açar.
- Ayrı veya sivri tepeler yerine tek birleşik, geniş ve yuvarlak meyve yığını
  bulunur. Alana sığmayan miktar Bekleyen meyve sayısına girer. Yayından kabul
  edilen bekleyen miktar kalıcıdır. Alan boşaldıkça aynı miktar merkezden
  düşürülüp çevreye yayılır. Yeni açılışta bekleyen kabul edilmiş miktar ve
  tekrar önleme kaydı korunur. Tek ekleme miktarı en çok 1.000.000.000'dır;
  toplam bekleyen miktar 64 bit sayıda saklanır.
- Göstergelerde turuncu şerit/kademeli kenar kullanılmaz. Native tek parça
  yuvarlak çizim, ince nötr çerçeve ve yeşil doluluk korunur. Alt başlık Göbek'tir.
- Her 50.000 gerçek oyuncu tüketimi başlangıç göbek hacmine %5 ve aynı oranda
  kapasite ekler. Yardımcı/Meyve Sil sayılmaz. Native TailTargetScale doğrulanır;
  görsel hacmin küpkökü uygulanır, tüm karakter ve fizik kökü şişirilmez.
- Boşaltmada kısa ses oyunun ana/efekt ses ayarına uyar. Küçük bok böceği
  kakayı yuvarlayıp kısa mesafe götürür, ikisi yere batarak kaybolur.
- Oyun başlıklı, boyutlandırılabilir ve büyütülmüş pencerede açılır. Native ayar
  değişiklikleri özel tam ekrana geçirmez. Görüş açısı 100°'dir.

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

## Steam gerektirmeyen oyun dagitimi

- Kullanıcının 10 Aralık 2026 kalıcı ürün kararı: Bundan sonra kendi
  tasarladığımız TikMnG oyunları, Steam demosuna veya Steam sürüm/build
  denetimine dayanmadan baştan tam oynanabilir masaüstü paketi olarak üretilir.
  Oyunun gerekli çalışma dosyaları ve TikMnG içeriği tek sürümlü, doğrulanmış
  paket olarak hazırlanır. Steam güncellemesi TikMnG oyununu açmayı veya
  güncellemeyi engellemez; Steam demosu yeni oyunun önkoşulu yapılmaz.
- Kullanıcı, Zombie Apocalypse Together'ı da ileride TikMnG moduna uyarlayıp
  Launcher'dan Steam kurulumu gerektirmeden oynatmak istiyor; şu an çalışma
  başlatılmayacak, kullanıcı ayrıca istediğinde başlanacak. Bu üçüncü taraf oyun
  olduğundan tam oyun dağıtımı için hak sahibinin yetkisi ve yetkili Steam/DRM'siz
  build şartı uygulanır; Steam/DRM koruması değiştirilmez.
- Tekrar kullanılacak paketleme ve Launcher entegrasyonu sözleşmesi
  `templates/standalone-game-distribution/README.md` içindedir. Mevcut Launcher
  oyun arşivlerini SHA-256/boyut doğrulamasıyla sürümlü kurabilir; ancak katalog
  girdisi tek başına yeni oyunu Launcher'a tanıtmaz. İlk genel Steam'siz oyun
  yayımlanmadan önce oyun kaydı, yükleme doğrulaması ve oyunun kendi EXE'sini
  başlatan genel akış Launcher'a bir kez eklenip doğrulanmalıdır. Bu genel akış
  tamamlandıktan sonra sonraki yeni oyunlar aynı yolu kullanmalı; her oyun için
  Steam'e özel kod veya demo/build kimliği eklenmemelidir.
- Üçüncü taraf oyuna mod hazırlarken Launcher'a yalnız mod ve gerekli TikMnG
  destek dosyaları eklenir. Oyunun tamamını Steam dışında dağıtmak için oyun
  sahibinin/yayıncının tam dağıtım yetkisi ve DRM'siz dağıtım kopyası gerekir.
  Bir tanıdığın dosyayı vermesi tek başına bu yetkiyi göstermez. Steam koruması,
  lisans denetimi veya Steamworks bileşenleri devre dışı bırakılmaz. Yetkili
  DRM'siz kopya yoksa mod, kullanıcının yasal oyun kurulumuna bağlanır ve varsa
  oyunun resmi platform gereksinimi korunur.
- Yeni kendi oyunu için en başta oyun motoru, tam içerik paketi, kayıt dizini,
  Launcher katalog kaydı ve çevrimdışı açılış birlikte tasarlanır. Başka
  oyunların ikili dosyaları ve varlıkları temel alınmaz. Güncelleme, oyun
  dosyası ile TikMnG modunun sürümünü ayrı tutar. Canlı yayın internet gerektirebilir;
  oyunun temel menüsü ve oynanışı ağ olmadan açılabilir olmalıdır.

## Ortak oyun altyapisi ve proje hafizasi

- Kullanıcının 4 Aralık açıklaması: yeniden kullanılacak standart yalnız B
  menüsü değil, benzer oyunun oynanış ve eylem mantığıdır. Oyuncu bir alandaki
  hedefleri toplar/temizler; izleyici olayları ilerlemeye yardım eder veya engel
  olur. Yeni benzer oyun gelince bu döngü ve doğrulanmış kaynaklar başlangıçtır.
- Silah/alet yükselt ve düşür, seçilen kademe kadar gerçek ekipmanı ve ona bağlı
  hız/etki alanını değiştirir; yalnız etiketi değiştirmek yeterli değildir.
  Kademe sınırları, eldeki model, alan göstergesi ve HUD aynı durumu yansıtır.
- Nesne ekle/sil ayarlanan gerçek miktarı dünyaya uygular. Yardım çağır, yakında
  doğan, gönderenin adı/profiliyle görünen ve ayarlanan saniye boyunca çalışan
  yardımcıdır; kapasite veya tek alanın bitmesi süreyi sonlandırmaz. Hedef
  kalmadığında yeni hedef bekler; süre dolmadan başka dolu alanlara yönelir.
  Boyut/etki alanı/hız çeşitleri aynı yardımcı mantığını kullanır.
- Hediye, beğeni ve takip bu eylemlerin tetikleyicisidir; miktar, kademe ve süre
  B'de açıkça ayarlanır. Engel/kurtarma ve birleşik etkiler oyuna uygunsa bu
  modele eklenir. Hedef bittiğinde geri sayım/WIN/temiz tur davranışı oyuna göre
  uyarlanır. Havuç'a özel rakamlar, aletler veya para sıfırlama kararı başka
  oyuna otomatik taşınmaz. Ayrıntı: `apps/carrot-planet/TECHNICAL-NOTES.md`
  içindeki "Ortak oynanış ve eylem modeli" bölümü.

- Kullanıcının 4 Aralık kararı: Havuç Gezegeni'nin onaylanan B menüsü bütün
  TikMnG oyunlarının ortak arayüz standardıdır. B oyunun içinde açılır; ayrı
  masaüstü penceresi oluşturmaz. Panelin rengi ve çizimleri oyunun temasına
  uyarlanır; yerleşim ve kullanım mantığı aynı kalır.
- Panelde yayın hesabı, Bağlan/Bağlantıyı Kes ve anlaşılır bağlantı durumu;
  Hediyeler, Beğeni ve Takip, Eylem Denemesi sekmeleri bulunur. Hediye satırı
  açıkça Eylem -> görselli hediye seçimi -> Miktar/Kademe/Saniye biçimindedir.
  Satır ekle/sil/düzenle, geçerli değer kontrolü ve Eylemleri Kaydet korunur.
  Deneme sekmesi ayrı çalışır ve kayıtlı hediye ayarlarını değiştirmez.
  Oyuna uygun WIN/hedef ayarı ve hazır hediye görseli indirme aynı standarttadır.
- Kullanıcının kaydettiği hediye, miktar, süre, beğeni eşiği ve takip ayarları
  sonraki açılışın varsayılanıdır; güncellemede veya yeni turda ezilmez.
  Aynı olayın yeniden teslimi sıfır ek etki üretir; gerçekten ikinci hediye
  ikinci etkiyi üretir. Artan hediye serisi/kapanış paketi aynı adetleri tekrar
  saydırmaz. Aynı kişi her yeni beğeni eşiğinde yeniden eylem kazanır; aynı oda
  içindeki aynı takip tekrarı yeniden ödüllendirilmez.
- Eylem bildirimleri alt ortada küçük, rose/pembe çerçeveli; gönderenin adı ve
  profili, olay kaynağı/hediyesi ve uygulanan miktarıyla gösterilir. İlk gerçek
  etkiyle birlikte görünür; görsel yüklenmesi eylemi bekletmez. Havuç referansında
  ömür 2 saniye (5 Aralık kullanıcı tercihi), görünür sınır 5 karttır; yoğunlukta eski kart gider, yeni kalır.
  Bir kartın kalkması oyun eylemini iptal etmez veya yeniden çalıştırmaz.
- Benzer yeni oyunlarda doğrulanmış toplama/patlatma, tek LIVE sahibi,
  normalizasyon, profil önbelleği, ayarlar ve kalıcı iş kuyruğu yeniden kullanılır.
  Yalnız oyuna özgü eylem, model, miktar ve sunum uyarlanır. Birleşik eylemde
  yardımcı/yaratık kapasitesi bağımsız ekim/silme işini bekletmez; kabul edilmiş
  işler ve kalan miktarlar kaybolmaz. Motor/sürüm bağımlı native kod ayrıca
  doğrulanır. Bu tercih önce kalıcı notlardan okunur; sohbet hafızasına bırakılmaz.
  Ayrıntılı kaynak haritası: `apps/carrot-planet/TECHNICAL-NOTES.md` içindeki
  "Gelecek oyunlar için ortak temel ve B menüsü" bölümü.

- Kullanıcının 2 Aralık yönü: sonraki oyunların çoğu patlatma veya toplama
  döngüsü kullanacak. Tek yetkili miktar/puan, aynı olayın bir kez işlenmesi,
  mantıksal miktarla görünür değişimin eşliği, sınırlı çizim/efekt havuzları,
  kayıtlı eylem ayarları ve temiz tur geçişi ortak temel olarak korunur.
  Yukarı Bak'ın özel silahlarını veya bir milyon balon varsayımını her yeni
  oyuna zorla taşıma; doğrulanmış modülleri oyunun kendi temasına uyarla.
  Ayrıntılı kaynak ve yeniden kullanım notu:
  `apps/balloon-house/TECHNICAL-NOTES.md` içindeki ortak patlatma/toplama bölümü.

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
- Kullanıcının 5 Aralık 2026 kararı: yalnız oyun veya widget değiştiğinde ilgili
  paketi ve sunucu kataloğunu güncelle; sırf gömülü paket listesi güncel kalsın
  diye Launcher sürümünü artırma, yeni kurulum/portable veya latest.yml yayımlama.
  Mevcut desteklenen Launcher'ın kataloğu yenileyip oyun güncellemesini alabildiğini
  doğrula. Launcher'ın kendi kodu veya gerekli uyumluluğu değişiyorsa ayrı bir
  Launcher güncellemesi yayımlanabilir. Oyun güncellemesi buna gereksiz bağlanmaz.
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

## 7 Aralık 2026 — yeni halay oyunu için kalıcı kullanıcı kararı

- Tikoyun'daki Divalar Halay A.Ş görünür arayüzden incelendi. İnceleme ve
  gereksinimler `outputs/halay-inceleme-20261207/review.json` içindedir.
- Kendi oyun motorumuzda özgün 3D düğün/halay sahnesi geliştirilecek. Gelin,
  damat, halay başı, zurnacı ve davulcu rolleri küçük kontrol panelinden profil
  seçerek atanacak; X ile boşaltılıp başka profil atanabilecek.
- Katılım katıl/katil yorumları, beğeni ve takiple yapılacak. Hediyeler ayrı
  görüntü bağlantısında kalacak; profil katılımı veya rol ataması üretmeyecek.
- Davetlilerin üstünde kısa, özgün ve rastgele komik konuşma balonları önemli
  bir görsel gereksinimdir. Tekrarlar sınırlandırılacak, profiller kapanmayacak.
- Ayrı URL veya elle rol atama ihlal olmayacağını garanti etmez. Hediye
  karşılığında elle rol verme de bu ilişkiyi bütünüyle ortadan kaldırmaz.

## Diğer oyunlarda HD katılımcı portreleri

- Kullanılabilir küçük fotoğrafı gösterirken gerçek HD isteği arka planda öncelikli devam eder. HD çözülünce aynı profilde görseli değiştir. Geç gelen küçük fotoğraf ekranda bulunan HD görseli düşürmemeli. Yayın ve kontrol widget'ı küçük görseli de kullanabilmeli.

- Gönderi VS'nin `apps/post-vs/tools/desktop-portraits.cjs` ve `apps/post-vs/tools/portrait-cache` içindeki doğrulanmış fotoğraf akışını yeniden kullan. Her katılım kabul edildiğinde portreyi hazırlamaya başla. Aktif iki oyuncu için ayrı kapasite ayır ve sonraki eşleşmeyi önceden hazırla. Kalabalık izleyici listesi kabul edilmiş oyuncuların fotoğraf isteklerini düşürmemeli.
- İndirilen dosya baytlarının SHA-256 özetiyle `content-index.json` üzerinden aynı içeriği tekrar kullan. İmzalı URL değiştiğinde kullanıcı ve fotoğraf kimliğini yeniden doğrula. İlk istek küçük görsel döndürürse sınırlı ikinci deneme yap. Sıraya girmeyi, maçı ve puanlamayı indirmeye bağlama. Başvuru testleri `apps/post-vs/tests/portrait-handoff.test.mjs` dosyasındadır.
- Dosyanın gerçek kısa kenarını ölç (en az 512 piksel). Kullanıcı ve fotoğraf kimliğiyle doğrulanmış yerel dosyayı önizleme ve yayın widget'ında ortak kullan. Fotoğraf değişince yeni sürümü her iki görünüme de bildir. İlk indirme süresi ile önbellekten gösterme süresini ayrı ölç. Detaylar `apps/post-vs/TECHNICAL-NOTES.md` içinde.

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

# 12 Aralık 2026 — Ring için bekleyen kullanıcı güncelleme notu

- Kullanıcı şu aşamada yalnız not alınmasını istedi. Bu kayıt uygulama,
  derleme veya yayın talimatı değildir; oyun dosyaları şimdi değiştirilmeyecek.
- Ring'de hediye tarafları ters konulmuş: mavi taraf TikTok hediyesi, kırmızı
  taraf Gül hediyesi olacak.
- Profillerin altında @kullanıcı adı / uniqueId yerine TikTok'taki görünen
  isim (nickname) gösterilecek.
- Profil altındaki bu isimler mevcut boyuta göre biraz büyütülecek; ringdeki
  kişilerin isimleri daha rahat okunacak.
- Sonraki güncellemenin kapsamı yalnız bu hediye tarafı düzeltmesi ve isim
  sunumudur. Başka oynanış, düzen, bağlantı, hediye davranışı veya görünüm
  değişikliği yapılmayacak.
- Takip talimatıyla aynı gün uygulandı ve Ring 0.1.7 GitHub'da yayımlandı:
  mavi TikTok / kırmızı Gül; eski varsayılan ters çift düzeltilir, diğer özel
  seçimler korunur. Profil altları nickname kullanır, oyun yazısı 16 → 19 px;
  boksör widget'ında görünen isim büyütülüp ek @kullanıcı adı kaldırıldı.
  Kullanıcı açıkça istemediği için test ve oyun açılışı yapılmadı.
  Commit: 78f5f3b6513a865e2049fe9b28208541947df778. Launcher 8.0.23 kaldı.
  Yayın: https://github.com/maNgao7/mng-license-server1/releases/tag/ring-0.1.7
  Render dağıtımı yapılmadı; yeni oyun kataloğu bu commit ile alınır.

## 12 Aralık 2026 — Fetih ve yeni harita oyunlarında hediye / profil ayrımı

- Kullanıcı birden fazla yayıncıdan ihlal şikâyeti bildirdi. İhlal metni veya
  kategori bulunmuyor; kod bulgusu TikTok yaptırımının nedeni olarak sunulmaz.
  Hiçbir teknik düzenleme için “sıfır ihlal” garantisi verilmez.
- Fetih 0.1.7 incelemesi: `settings.giftActions[giftId]` genel eylem seçimidir;
  her kullanıcıya sabit bir hediye kimliği atanmıyor. Ancak gelen hediye,
  `LiveWar.gd` içinde gönderenin `username` değerinden üretilen `participantId`
  ile kişisel takviye kaydına dönüştürülüyor. `giftReserve` bu kaydı saklıyor.
  Normal LIVE'da hemen uygulanmıyor; yayıncının Ekle/Onayla işlemi sonrasında
  `WarRules.accept_event` aynı kişinin asker/araç/coin durumunu artırıyor.
  Dolayısıyla mevcut sürümde dolaylı hediye–kullanıcı–ordu ilişkisi vardır.
- Yeni harita oyunlarında profil/katılım ve hediye etkisi ayrı tasarlanacak.
  Hediye göndermek profil katılımı, bölge sahipliği veya gönderenin kişisel
  ordusuna güç, asker, araç, puan ya da kazanma hakkı üretmemeli. Manuel onay,
  kullanıcı adını gizlemek veya ayrı widget URL'si bu ilişkiyi kaldırmaz.
- Tekrar önleme için olay/seri kimliği kullanılması, kullanıcıya hediye atama
  mekanizmasıyla karıştırılmaz. Ortak bağlantı katmanındaki gönderen bilgisini
  yalnız ekranda gizleyerek “ilişkisiz” olduğu iddia edilmez; oyun kararına
  gerçekten hangi alanların aktarıldığı ve sonucu değiştirip değiştirmediği okunur.
- Fetih'teki kişisel hediye ekonomisini değiştirmek için kullanıcıya iki somut
  seçenek sunuldu: yalnız bağımsız kozmetik efekt veya gönderen kimliğinden
  bağımsız herkese eşit ortak harita etkisi. Tercih gelmeden mevcut oynanış
  sessizce değiştirilmez. Kaynak: `D:/TikMnG-Fetih-017/project/mod/LiveWar.gd`,
  `WarRules.gd`, `payload/bridge/runtime/lib/events.cjs`.
- Bağımsız inceleme ayrıca kişisel Ekle/İstek kartları, GiftRequestNotice'da
  ad + hediye sunumu, giftReserve'nin tekrar yüklenmesi ve aynı kişisel
  ordunun harita/liderlik widget'larına taşınmasını doğruladı. Düzenlemede
  yalnız yeni olaylar değil, eski bekleyen takviyeler ve açıklamalar da ele
  alınmalı. İnceleme kaydı: `outputs/fetih-kimlik-inceleme-20261212/report.json`.

### Fetih için kesinleşen yeni yön ve önizleme isteği — 12 Aralık 2026

- Kullanıcı seçimini açıkladı: hediye ile oyunun hiçbir bağlantısı olmayacak.
  Hediye profil/katılımcı/bölge yaratmaz, asker/araç/puan vermez, saldırı veya
  görsel oyun eylemi tetiklemez. Hediye takibini yayıncı kendi yayınından yapar.
  Önceki iki seçenek yerine bu talimat uygulanır. Eski hediye rezervleri de
  oyunu etkilememeli; kişisel hediye Ekle/Onayla akışı kaldırılacak.
- Katılın altı yazımı kabul edilecek: katıl, katil, KATİL, KATIL, Katil, Katıl.
  Katıl ile 250 asker; takip ile 250 asker; her 100 kişisel yeni beğenide 250
  asker verilecek. Tekrar teslimi ek ödül vermez, yeni eşik yeniden ödül verir.
  Profiller soldaki listede görünür; hediye göndermek katılım yolu değildir.
- Yayıncı sağdaki bağımsız asker paletinden 50, 100, 150, 200, 250, 300, 350,
  400 ve devamındaki 50'lik miktarları sürükleyip hedef kişinin üzerine bırakır.
  Verilen askerler mevcut asker → tank/helikopter ilerlemesini korur.
  Paletin en altında özel asker miktarı alanı ve Ekle düğmesi olacak. Kişi
  kartlarındaki eski hediye Ekle düğmesi bu yeni paletteki Ekle ile karıştırılmaz.
- Kullanıcı önce mevcut harita önizlemesinin açılmasını istedi. Paletin yerini
  kendisi gösterecek; yerleşim açıklaması gelmeden nihai panel konumu yapılmaz.
  Bu not uygulamanın tamamlandığı veya güncellemenin yayımlandığı anlamına gelmez.

## 12 Aralık 2026 — daha az ve hedefli test için son kullanıcı talimatı

- Kullanıcı tekrarlanan ve geniş testlerin ciddi zaman kaybı olduğunu açıkça
  bildirdi. Küçük değişikliklerde yalnız etkilenen davranışın kısa kontrolü
  çalıştırılır; değişmeyen başarılı kontroller tekrar çalıştırılmaz. Bu güncel
  tercih, her küçük düzenlemede tam sürüm kapısı çalıştırma varsayımını değiştirir.
- Nx 24.1.1 kuruldu; kaynak commit 057e26cc1bd3e22287fc2fbc067e7717077411d8.
  Fetih 0.1.8'de hedef bazlı yerel önbellek bağlandı. Nx Cloud kapalıdır.
  Kaynak ve çalışma sürümü `D:/TikMnG-GitHub-Araclari` altında ayrı tutulur.
- Yeniden kullanım: `templates/targeted-game-checks/README.md` ve
  `tools/run-targeted-checks.ps1`. Yeni oyunda yalnız gerçek bağımlılıklar
  tanımlanır; motor veya ortam değişirse önbellek yenilenir. Önbellekten
  okunan eski başarı yeni yapılmış test gibi raporlanmaz.
- Fetih'in manuel karargâh menüsü korunacak. Yayıncı aynı orduya tekrar
  karargâh eklediğinde seviye artacak: seviye 1 = 5, seviye 2 = 10 asker/sn.
  Bu manuel işlem hediye olayından tetiklenmez.

### Fetih 0.1.8 yerel aday tamamlanma kaydı

- Aday kökü `D:/TikMnG-Fetih-018`; güncel önizleme `payload/Fetih.exe`.
  Ücretsiz 250 asker kuralları, hediye giriş/oyun engeli, eski hediye rezervini
  etkisizleştirme, sağ asker paleti ve manuel karargâh seviyeleri uygulandı.
  Yeni hediye eşleştirmesi veya profile hediye karşılığı güç yoktur.
- İlgili kısa kontroller ve paketleme başarılı; geniş kapı kullanıcı isteğiyle
  çalıştırılmadı. Gerçek @tenhaa.34 denemesine servis “TikTok LIVE is not online”
  yanıtı verdi; LIVE teslimi başarılıymış gibi bildirilmez.
- Paket: `D:/TikMnG-Fetih-018/paket-0.1.8/Fetih-Windows-x64.zip`,
  178160256 bayt, SHA-256
  `92d6592c38b41c75937e07a9614ad5a692f6f0731853104805d3553496145aa0`.
  GitHub/Render yayını yapılmadı. Ayrıntılar adayın TECHNICAL-NOTES.md dosyasında.

### Fetih 0.1.8 GitHub yayını — 12 Aralık 2026

- Kullanıcı açıkça GitHub'a gönderilmesini ve ilk açılışa oklarla kısa bir
  bilgilendirme eklenmesini istedi. FirstRunGuide.gd gerçek sol listeyi, sağ
  asker kutularını ve özel miktarı işaretler. Anladım sonrası atomik marker
  kaydedilir; sonraki normal açılışta gösterilmez. Kısa grafik kontrolü geçti.
- Güncel paket 178166463 bayt; SHA-256
  `b3a0a0594bfe0f41898e38e6663b9f4b005fbd40d242fae0ac7a39b9713abd3c`.
  Önceki yerel adayın hash/boyutu yerine bu kayıt kullanılmalıdır.
- Commit `34fa6446bd5ab5b3031c3c980f6518db2cc0ed4c`; yayın
  https://github.com/maNgao7/mng-license-server1/releases/tag/fetih-0.1.8
  Launcher 8.0.23 kaldı. Render dağıtımı yapılmadı; kullanıcı bu commit'i dağıtır.
- Hediye eylemleri kaldırıldı; elle hediye takibi karşılığında işlem yapılması
  dahil yayın davranışları için ihlalsizlik garantisi verilmez. Gerçek LIVE
  hediye teslim testi yapılmış gibi bildirilmez.


## 14 Aralık 2026 — Karınca son yardımcı, kademe ve doluluk tercihi

- Normal Yardımcı Çağır ve Büyük Yardımcı Çağır ayrıdır; süre ve0..500 kademe
  B'de bağımsız düzenlenir. Varsayılan normal0/büyük20, katıl60sn normaldir.
- 1/2 tek basımda20 kademe azaltır/artırır; basılı tutma tekrar etmez.
  B, Win32/IMGUI ortak fiziksel basım kilidiyle bir kez açılıp kapanır.
- Bütün büyüklüklerde göbek50.000 gerçek meyvede dolar. Her50K tüketimin
  görsel%5 göbek büyümesi korunur; kapasite artık büyümeyle milyonlara çıkmaz.
- Yağış yaklaşık25m ileride rastgele yatay odakta zemine bağlıdır; oyuncunun
  uçuş yüksekliğinden başlamaz. Tek dalgada ortak başlangıç zamanı, sınırlı
  animasyon havuzu ve kare iş bütçesi kullanılır. Çok büyük işin sıfır sürede
  tüm modelleri çizildiği veya hiç donmayacağı iddia edilmez.
- Kafeste yürünebilir; gövdeye göre iç hareket alanı ve XYZ sınır vardır.
  Tek birleşik metal model, kapı/menteşe/kilit; cezada uçuş/yeme kapalıdır.
- B başlığı TikMnG, Oyun Ayarları/Kapat tıklanır; bekleyende tek büyük yuvarlak
  fotoğraf. Hızlı thumbnail ve gerçek HD yükselişi aynı anahtarda korunur.
  Ayrıntılar0.1.32 teknik notundadır. Başlangıç1M / kapasite3M değişmedi.

## 14 Aralık — WIN ve eylem yazımı

- B miktar kutularında fiziksel rakam tuşundan ayrıca metin üretilmez;
  Unity character olayı tek metin kaynağıdır. Gerçek tekrar basımları korunur.
- Katıl ve eylem yardımcıları dolu hedefe yürür, boşalan alanı terk eder;
  bütün bahçeyi tek karede taramaz.3ms ortak iş bütçesi ve60sn katılım korunur.
- Kalan meyvenin üstünde WIN0/10 ilerleme çubuğu; B'de ayrı WIN Ayarı sekmesi.
  Hedef ve sayaç atomik, sürümlü ayrı kayıtta kalır. Bahçe/bekleyen/yağış/yutma
  işleri tamamen bitince10sn sonra tekWIN ve yeni1M tur; ekleme sayımı iptal eder.
- Oyun Ayarları ve Kapat · B turuncu başlıktan ayrılan açık çerçeveli düğmelerdir.

## 14 Aralık — son WIN sunumu ve manuel eylemler

- TikMnG solda ve WIN/hedef sağda Kalan Meyve kutusunun alt satırında kalır.
  Bahçede/Yağışta yazısı ve ayrı WIN kartı yoktur.
- Bahçe bitince ekran ortasında meyve detaylı dairesel10..1; sonunda +1 WIN.
  Büyük turuncu rakam zemini kullanıcı tarafından beğenilmedi, kullanılmaz.
- Artı WIN bütün mevcut meyve/yağış/bekleyeni temizler, verilen WIN miktarını
  kazandırır ve yeni1M tur açar. Eksi WIN yalnız sayacı sıfıra kadar azaltır.
  Bu eylemler B'de miktarlı seçilir; kimlikli tekrarlar yeniden WIN üretmez.
