# Last Call Market — özel TikMnG temeli

## 7 Aralık — son düzeltme: dengeli ve akıcı zoom, biraz daha belirgin tabelalar

Kullanıcı önceki 10x/kademe zoomu aşırı ve basamaklı buldu. Bu tercih aşağıdaki
ilk kamera kaydının önüne geçer: yeni kademe 1,55x optik, aralık 6–95 derece.
Teker önce ayrı TargetFov'u değiştirir; gerçek FOV logaritmik odak alanında
0,09 saniyelik üstel sönümlemeyle akarak yaklaşır. Giriş de yumuşaktır; tuş
bırakma/menü/yakalanma ve diğer korumalar yerel FOV'u hemen geri verir. Her
render frame yalnız bir teker girdisi ve bir yumuşatma adımı tüketir. 30/60/
120/240 FPS eşit zamanlı hareketi, ters yön, sınırlar, uzun frame ve NaN
regresyonları saf hareket/zoom testinde denetlenir (4270 kontrol). Hareket,
seslendirme, gece görüşü, eylemler ve kullanıcı kayıtları bu değişimde korunur.

Tabela font yükseklik bütçesi .80'den .94'e (+%17,5), yazı alanı 3.6h'den
4.05h'ye çıktı; renk (.88,.88,.89) oldu. Asıl pano/logo ölçüsü ve native yazı
shader'ı korunur; yalnız hafif daha büyük ve parlak beyaz metin istenir.
Kanıt: outputs/last-call-market-smooth-zoom-20261207 altında release-gate.log,
native-result.json ve korunmuş 11 eylemin dosya özeti.
Tam kapı exit 0; native tek kademe ölçümü yaklaşık 1,544x (henüz son küçük
sönümleme payı varken), iki kademe kontrollü telefoto, ters yönde önceki
yakınlaştırmaya dönüş ve bırakınca tam 100 derece native FOV doğrulandı.
Bu haritanın 176 tabela yüzünde eski ad/eksik logo/taşma yok. Lens sesi AI
gürültüsü üretmedi. Test oturumu kapatılıp normal önizleme açıldı; 11 kaydın
dosya özeti aynı kaldı. Gerçek LIVE ve fiziksel kullanıcı teker hissi bu
otomatik çevrimdışı denemenin kanıtı olarak sunulmaz.

## 7 Aralık — kamera, özel ses, marka ve tekrar etmeyen giriş

Sağ tuş kamera çerçevesini açar. Tek teker kademesi optik odak uzaklığını
10 kat değiştirir; FOV 2–95 derece. Input System +/-1 ile Windows +/-120 aynı
kademeye normalize edilir, kesirli kaydırma korunur. E yalnız kamera açıkken
gece görüşünü değiştirir; alt sağda Türkçe geçiş ipucu bulunur. E kamera
açıkken market nesnelerini kullanmaz. Tuş bırakılınca native FOV geri gelir.
Kamera motor sesi ayrı düşük seviyeli sunum kanalıdır, AI gürültüsü üretmez.

İlk dolu sarı silüet kullanıcı tarafından reddedildi. Yeni görünüm gerçek
yaratık meshinden ince sarı dış kontur ve az iç detay çizer; dolgu yoktur.
Pozlar sınırlı sırayla örneklenir, kamera projeksiyonu her render'da yenilenir.
12 yaratık/24 bin vertex ve yaratık başına bin çizgi sınırı bulunur. İlk mesh
topolojisinin kaynak birleştirmesi saf dizi verisiyle işçi görevine taşındı;
Unity nesnelerine işçi iş parçacığında erişilmez. İlk denemedeki yaklaşık
233 ms sıçrama giderildi; yeni 12 yaratıklı native ölçümde en yüksek örnek
5,19 ms. Bu tüm bilgisayarlarda FPS garantisi değildir.

B eylem seçicide Ses Ekle ve Ses Klasörü vardır. Yerel WAV/MP3/OGG çözülüp
bounded PCM WAV olarak ayrı user-sounds/catalog-v1.json'a kaydedilir. En çok
64 ses, dosya başına 20 MB ve 120 saniye; içerik özeti tekrar ithali ayırır.
İçe aktarma/picker yenileme LoadDraft veya eylem kaydı çağırmaz. Gerçek
WAV/MP3/OGG QA ithali, tekrar ithal ve kırpılmış oynatma sınandı. Native Windows
dosya seçiciyi Unity Mono içinde çağırmak ntdll erişim ihlaliyle oyunu kapattı.
Bu yol kaldırıldı; derlenen STA yardımcı süreç, görünür kendi pencere kimliği
ve ebeveyn yaşam döngüsüyle dosya seçer. İptal sonrası oyun açık/yanıt verir,
özel ses sayısı değişmez ve busy=false olur. Normal eylem kaydı değiştirilmez.

B üst başlığı ortalıdır, hemen üstünde küçük orijinal TikMnG logo vardır.
Panel açıkken geri sayım HUD'u logonun arkasında çakışmaz. Market bölüm
tabelalarının native LocalizedSign iki yüzlü atlas maskeleri ve canvasları
yeniden kullanılır; her yüz mevcut boyuta logo + TikMnG alır. İngilizcede de
maskeler kurulur. Dil yenilemesinde marka geri uygulanır; çıkış yazısı, ürün
etiketleri, çerçeve/ışık/mesh ve fizik değiştirilmez. Son native haritada
90 panonun 180 yüzü: 180 logo, 0 eski bölüm adı, 0 yazı taşması.

Erkek entry/monster/discovery replikleri yalnız oturumun ilk geçerli turunda
oynar; ölüm/etap/seri restart bunları yeniden kurmaz. Yeni process girişe izin
verir. Süre uyarıları, etap anonsları ve olay tepkileri korunur. Jumpscare
%300/gain 3 oldu. MonsterTag/monster_tag_01, 1,6 saniyelik görsel, profil yüzü
ve AI/eko izolasyonu korunur. Native gözlem: 93 render frame, 74 gain bloğu,
gain 3, ses başlangıcı 1, hata boş, can 3/3 kaldı. Eşleştirmeler değişmedi.

Kanıt: outputs/last-call-market-camera-20261207. native-camera-result.json
16 native kamera kontrolü; release-gate-delivery.log tam sürüm kapısı exit 0;
delivery-check.json ses/picker/korunan kayıt; data/qa-signs.json tabela envanteri.
Saf kontroller arasında 4213 hareket/zoom, 55 özel ses, 14 gece görüş modeli,
232 hikâye/spiker ve 150 ses ayarı kontrolü vardır. Gerçek LIVE bu işte yeniden
sınanmadı. Kullanıcının ELEVEN/11 satırlı eylem dosyası SHA-256
241191E564060A01FC44194C5BC51A0EB3F34C9378D14F616A708B065931813F korunur.
Özel test verileri outputs altında; asıl Steam kurulumu salt okunurdur.

5 Aralık 2026. Bu bir yerel, özel önizlemedir; halka açık oyun paketi değildir.
Asıl Steam klasörü değiştirilmez. Oyun dosyaları ve özel decompile çıktıları
GitHub'a veya başka bir dağıtıma eklenmez. Steam sahiplik kontrolü korunur.

## Son değişiklik — Q arkaya bakış ve etap eylemleri, 6 Aralık 2026

Q basılı tutulunca yalnız yerel kameranın dünya quaternion'una 180° Y dönüşü
uygulanır. Motor/okuyucu yaw değişmez; oyuncu ileri koşmaya devam eder.
Native Render öncesinde sahip olunan poz geri verilir; native feel ve RMB zoom
sonrasında yeni poz alınır. Tam quaternion sahipliği native yakalama/ölüm
kamerasına öncelik verir; odak, menü, boyut, yeni tur ve nesne değişimlerinde
temizlenir. Yerel TryWhistle prefix'i Q ıslığını ve onun AI gürültüsünü keser.
Gerçek native kamera yolu: PlayerMotor.cameraPivot → PlayerView.firstPersonRig,
firstPersonCamera aynı rig üzerindedir. Kamera pivotunu/oyuncuyu döndürmeyin.

`stage_up` / `stage_down`, B'nin hediye ve beğeni/takip seçimleri ile Deneme
sekmesine eklendi. Eşleşme otomatik oluşturulmadı. Özel ayrı kuyruk, uzun sesi
bekletmeden değişimi uygular; atomik ChangeStage kimliği ve native makbuzlar
tekrarı önler. Değişim yeni etap süresi/gerçek yaratık sayısı/üç can ile yeni
turu hemen başlatır, WIN vermez. Sınırlar 1–10; sınırda no-op ücretsiz süre
yenilemez. Son etaba atlamak final kazanımı değildir. Standart etap modu
kapalıysa bu eylem açık hata verir. Varsayılan kapalı hediye devamlılığı ve
tur epoch'u korunur; yeni turun bildirimleri aynı frame'de doğru tura bağlanır.

MarketStageTransition (UGUI) gerçek commit sonrası 3,6 saniyelik kırmızı kalın
sayı çarpışması gösterir. Artışta yeni sayı yukarıdan gelir, eskisini aşağı
vurur; azalışta tersi. Büyük gerçek zorluk sayısı, ZORLUK ve küçük imzalı fark
gösterilir. Aynı animasyon doğal çıkış ve ölüm sonrası yeniden doğuşta çalışır.
Sabit iki sayı/üç etiket/halka/sekiz parçacık kullanılır; oyun girişini ve AI'ı
değiştirmez. Üst üste geçişlerde son geçiş kalır, eski animasyon kuyruğu oluşmaz.

Önemli kayıt düzeltmesi: B'nin sunduğu boş soundId'li Yerel Gürültü, eski
doğrulayıcı tarafından reddedildiği için açık sekiz satırlık taslak diske
yazılamıyordu. Taslak oyundan kaydedilip kurtarıldı; gözlenen açık beğeni
(100 eşik, Yerel Gürültü) ve açık jumpscare takip geri korundu. Native ve bridge
artık bu seçimi geçerli kabul eder. İsimli ses dosyasının eksikliği ve tehlikeli
kimlikler hâlâ hatadır. Testler normal dosyayı veya kullanıcı ilerlemesini
değiştirmez; yalnız outputs altındaki özel veriyle çalışır.

Kanıt dizini: `outputs/last-call-market-rear-stage-20261206`.
`protected-settings-recovered.json` sekiz satırlık SON doğru kaydın SHA256'sını
tutar; eski `protected-settings-before.json` iki satırlıdır, geri yüklenmez.
`release-gate-final.log` tam kapıdan exit 0 ile geçti: kampanya 1451, animasyon
3904, arkaya bakış 26074 model kontrolü, bridge 41 test dahil.
`focused-native-result.json` 21 oyun içi kontrolü geçti: 180° kamera, aynı yaw
ile gerçek ileri sprint, bırakınca tam dönüş, iki ayrı olay/tekrar ayrımı,
anlık gerçek yaratık sayısı/süre, alt/üst sınır ve WIN/ayarların korunması.
Bu enjekte edilmiş yerel QA'dır; fiziksel klavye veya yeni gerçek LIVE testi
olarak raporlanmaz. Ek doğal çıkış/ölüm ve menü kayıt sonuçları aşağıya eklenir.

Ek native sonuçlar: gerçek kapıdan QA yürüyüşü etap 3→4, WIN 0→1 ve 6 yaratık /
8 dakika ile çalışan yeni tur verdi. Son canında gerçek MonsterAI teması 5,5
saniyelik yakalamayı 329 native frame ile oynattı; ölüm/10 saniye ekran sonrası
etap 4→3, WIN 1→0, üç can ve çalışan 7 dakika geri geldi. Animasyonun kayıtlı
from/to değerleri her iki doğal geçişle eşleşti (`natural-exit-transition.json`,
`natural-catch.json`, `natural-death-transition.json`). Yerel Gürültü denemesi
bir native gürültü ve beş yaratığın beşine teslim üretti (`local-noise-native.json`).
B'den Eylemleri Kaydet başarıyla çalıştı; sekiz hediye, açık beğeni ve takip
normal kayıtla alan alan aynı kaldı. Gerçek B Deneme düğmesine tıklama etap
3→4'ü uyguladı; yeni düğmeler footer ile çakışmadan göründü. Normal dosya
kurtarılan baseline ile byte-identical doğrulandı. Test paneli kapatıldı, QA AI
ve mikrofon override'ları bırakılıp QA süreci normal kapatıldı. Son kullanıcı
önizlemesi kendi kalıcı verisiyle yeniden açılır; yayın bağlantısı başlatılmaz.
Normal yeniden açılış ayrıca görüldü: giriş hazır, etap 2 / WIN 1, QA pause
false, LIVE disconnected. B'deki sekiz satır üç sayfada yüklü ve kaydetme
hatası yok; normal hediye dosyası kurtarılan SHA256 ile aynı. Kontrol paneli
kapatılıp oyun giriş ekranında bırakıldı (`normal-reopened.json`).

## Güncel yön — 6 Aralık 2026

Kullanıcının yeni tercihi varsayılan **beş** yaratıktır. `MarketMonsterDirector.Population`
5 olur; 3x2 sınırlı devriye ızgarasının beş hücresi, mevcut 1,725 hız çarpanı,
güvenli uzaklıklar, native fizik/işitme ve yeni turda nesne kimliği korunur.
Bu değişiklik yerel/offline kontrol içindir; Bağlan çağrısı veya gerçek LIVE gerekmez.
Aktif native test beklentileri beşe güncellenir. Aşağıdaki altı yaratıkla alınmış
tarihsel kanıtlar kendi derlemelerinin sonucudur ve değiştirilmez.

## 5 Aralık son belge devri — tarihsel

Güncel sözleşme `AGENTS.md` içindedir. Aşağıdaki eski test sonuçları kendi
derleme ve tarihsel kapsamları içindir; son davranışın doğrulaması sayılmaz.
Uygula artık süreyi/hedefi hemen kaydedip aktif süreye uygular; can azalt son
canı alamaz. Altı yaratığın hız çarpanı 1,725, Hunt hızı 10,35'tir. Ses aralığı,
mikrofon hassasiyeti, pencere ve ölüm sonrası dönüş ayrıntıları aşağıdadır.

`outputs/last-call-market-code-check/final-death-gate.log` son tam yerel kapının
geçtiğini kaydeder: 30.050 tur kontrolü, 29 bridge ve 14 storage testi;
ses aralığı, mikrofon ve katkıcı modelleri de geçti. Son native kabul kontrolü
devam ediyor; önceki fixture/UI sonuçları bu son kabulün yerine geçmez.
Ana uygulayıcının son bildiriminde gerçek LIVE olayları stabil geliyor ve
storage EPERM giderilmiş durumda. Gerçek avatar indirmesi halen sorunlu:
downloads=0 / failures=7. Mencius cache tanısı ekledi; yeniden derleme ve
sonuç bekleniyor. Dairesel profil maske yaması hazır, henüz kurulmadı;
native doğrulaması bekliyor. Bu devirde GitHub/Launcher/Steam orijinali değişmedi.

## Kaynak ve açılış

- Asıl oyun: `D:/SteamLibrary/steamapps/common/Last Call Market Demo`.
- Steam app 5603940, build 27148530, Unity 6000.6.5f1 / Mono.
- Önizleme: `outputs/last-call-market-preview-0.1.0/game`.
- BepInEx 5.4.23.6 ve Harmony, yerel doğrulanmış araç kopyasından gelir.
- `prepare-preview.ps1` üç kritik Steam dosyasının SHA256 değerini kontrol
  eder; farklı sürümde sessizce devam etmez. Asıl oyuna yazmaz.
- Güvenli BepInEx giriş noktası: LastCall.dll / MainMenu / Start.
  Application .cctor ve erken Awake girişleri Unity TextGenerator üzerinde
  native çökme yaptı. Bu oyunda o varsayılan girişlere geri dönülmez.
- Başlatıcı tek süreç kilidi kullanır; 1280×800 güvenli pencere açılışından
  sonra MarketWindow kayıtlı pencere modunu/boyutunu uygular. Native offline
  solo lobi hazır olduğunda üretim akışı gerçek RequestStart'ı otomatik çağırır;
  market ve altı yaratığın devriyesi LIVE, B'de başlatma veya QA autostart bayrağı
  gerektirmez. İlk kaçış sayacı P bekler; oyuncu ve yaratık simülasyonu çalışır.
- Oyun kapandığında yalnız onun sahibi olduğu Node yardımcısı kapanır;
  diğer TikMnG bağlantılarına dokunulmaz. İkinci oyun kopyası açılmaz.
- Özel yerel başlatıcı mevcut Node ve launcher 8.0.0 bağımlılıklarını yeniden
  kullanır. Henüz başka bilgisayara dağıtılabilir bağımsız paket değildir.

## Oynanış

Gerçek market, hareket, fizik, AI, sesler ve yakalanma sistemi korunur.
Alışveriş ListCount/ListValue sıfırdır. Vardiya saati her simülasyon adımında
başlangıçta tutulur; saat durduğu için AI zamanı durmaz. Clock-out/EndShift
ilerleyişi kapatılır. Böylece sesle arayan ilk vardiyada kalınır; sonraki
vardiyadaki görerek avlanan tüfekli düşmana otomatik geçilmez.

StaminaRules gerçek Step/CanSprint üzerinden sınırsızdır. Stock HUD çizimleri
gizlenir, gameplay bileşenleri kapatılmaz. ESC ayarları ve native yakalanma
sonucu korunur. 5 Aralık kaçış turu güncellemesiyle native yakalanma,
RunFail ve RequestNewRun(false) üzerinden temiz yeniden başlangıç QA'da geçti.

## Ayarlanabilir kaçış turu ve P sayacı — 5 Aralık

`SurvivalRound` Unity'den bağımsız, varsayılanı 600 saniye olan durum makinesidir.
Her yeni tur kayıtlı `escapeSeconds` ile başlar. İlk gerçek ShiftActive girişinde
tur kurulur, `SurvivalClock` P bekler; P yalnız kaçış sayacını başlatır/durdurur.
WIN sonrası yeni turun saati otomatik çalışır. Lobi/Briefing süreyi tüketmez.
Çalışırken gerçek monoton zamanla ilerler. Native alışveriş sayacı hâlâ
dondurulur; AI simülasyonu ve ses arama saatleri çalışır. Sıfır yalnız
`exit_open` yapar. Yaşayan oyuncunun
kapı açıklığını içeriden dışarı yönde geçmesi `won` yapar. Aynı karede ölüm,
sürenin dolmasına/geçişe göre önceliklidir. Yakalanma WIN yazmaz.

`MarketSurvivalHud` üst ortadan 60 referans piksel aşağıda sade koyu kart,
kalan süreyi (varsayılan 10:00), WIN/hedef bilgisini ve okunaklı TikMnG gösterir.
Önceki turuncu kalın çerçeve kaldırıldı. Sayaç krem → turuncu → kırmızı ilerler;
son 60 saniyede belirgin
kırmızı ve 1,25 piksele kadar hafif yatay titreşim vardır. Font/rakam boyutu
titremez, alpha yanıp sönmez. UGUI order1200;
B paneli order32760 üstte kalır. Raycast veya ayrı pencere oluşturmaz.
Son görünüm 440×190 referans piksel: 74 punto sayaç, 22 punto WIN ve TikMnG.
Başlık KAPININ AÇILMASINA; sıfırda ÇIKIŞ KAPISI AÇIK olur. Bu kapının
açılmasına kalan süredir; süre dolması tek başına WIN vermez.

İlk gece `StoreMap` sahnesinde native `MarketDoor` listesi boştur. Ön giriş
görsellerinin sabit MeshCollider'ları kaldırılmaz. `MarketExitGate` kendi fiziksel
çift kanat, çerçeve ve kapalı çıkış bölmesini kurar. Konum, haritanın sabit ilk
oyuncu spawn'ının 6 metre arkasıdır: bu build'de (67.75, floorY, 7), dış yön −Z.
Oyuncunun anlık konumu veya bakışı kapıyı taşımaz. Model native MarketDoor
Configure/Animate kullanır; StoreMap'te DoorSync yönetmediği için adapter
SetJammed/SetState uygular. Kanat collider'ları açılan menteşelerle döner.
Yan/arka/üst duvarlar kilitli kapının çevresinden girilmesini engeller.
Yeni kapıda füme güvenlik camı, saten metal, panik barları, ince eşik/kenar
ışıkları ve kameraya dönmeyen küçük piktogramlı yeşil ÇIKIŞ tabelası bulunur.
Boyut ve kapı geçiş ölçüleri 1,4 kat büyütülmüştür. Dekor collider'ları kapalı,
fiziksel kanat/yan/arka/üst bariyerler açıktır. Sıfırda kilit göstergeleri yeşile
döner ve kanatlar açılır. Çıkış işareti son 30 saniyede görünür; ekran dışında
kenar oku ve mesafe gösterir, can/ses göstergesi alanından uzak tutulur.
Gerçek kapı varsa
native ExitPoint'e en yakın uygun kapı kullanılır; bu yol bu sahnede gerekmedi.
Kapı içindeki ışıklı arka panel, tavan ve eşik çizgileri açıkken güçlenir.
İç noktasal ışık ve dışarı yönlenmiş spot ışık çıkış açıklığını aydınlatır;
yaklaşık 0,8 saniyede tam parlaklığa gelir. Yeni tur kapalı ve loş başlar.
Işıklar gölge üretmez; materyaller kapı silinirken serbest bırakılır.

Yönlü geçiş hem kapı genişliğini hem yüksekliğini kontrol eder. Sadece kapıya
yakın durmak, süre bittiğinde zaten dışarıda olmak veya ters geçmek WIN vermez.
WIN önce `survival-wins-v1.json` şema1 ile ayrı TikMnG veri köküne kalıcı yazılır;
son tur kimliği tekrar puanı engeller. Bozuk kayıt korunur ve görünür hata verir.
Başarılı kaçışta native Escape/EndRun/WinRun çağrılmaz; sonuç/kamera/gece geçişi
olmadan aynı yüklenmiş markette yeni bir mod turu anında başlar. WIN önce
atomik kaydedilir; yeni kimlik, kayıtlı kaçış süresi, tam üç can ve kapalı tek kapı
gelir. Yeni turun saati P beklemeden çalışır; WIN hedefine erişmek döngüyü durdurmaz.
`MarketRoundSpawn` marketin geometrik merkezini yerel StoreConfig ölçülerinden
hesaplar; bağlı NavMesh yolu ve gerçek oyuncu kapsülünü kontrol ederek en yakın
boş noktayı seçer. Bu build'de merkez (70, floorY, 80)'dir. İlk tur da burada
başlar. `MarketMonsterDirector.RestartContinuousRound` altı mevcut network
yaratık nesnesini güvenli devriye noktalarına yeniden yerleştirir; her WIN'de
yeni nesne yaratmaz. B ayarları, olay kuyrukları ve toplam WIN korunur.
Son can yalnız native temas Hit ile kaybolur; Kill/RunFail korunur.
Ölüm sunumu ve geri sayımdan sonra native RequestNewRun(false) ile otomatik
temiz tur başlar; ölüm sonrası saat P bekler. Ayrıntı son güncelleme bölümünde.
Steam hikâye kaydı değişmez.

Atomik yazma `MarketAtomicFile` üzerinden yapılır. Windows'ta kısa süreli
okuyucu kilidi olursa mevcut sağlam dosyayı silmeden sınırlı yeniden deneme
yapar; sürekli kilitte hata döner. `.tmp` artık bırakılmaz. Kontrol okumaları
ReadWrite/Delete paylaşır. Bu düzeltme QA sırasında receipt okuyucusuyla
saptanan kısa Windows kilit çakışmasını giderir.

Doğrulama: 22.583 saf tur/sınır/rastgele zaman adımı kontrolü; 4 gerçek dosya
kilidi/atomik yazma kontrolü; 8 bridge olayı/kayıt testi ve release-gate geçti.
`tests/survival-native.ps1` erken geçiş, sıfırda yalnız açılma, dışarıda bekleme,
tek WIN, kayıt, catch-fail ve iki temiz yeniden başlangıcı doğruladı.
`qa_walk_exit` yalnız MARKET_QA=1'de Fusion girişine ileri hareket verir;
gerçek PlayerMotor/CharacterController kullanır. Kapalı kapıda z≈7.55 duruş,
açıldıktan sonra z<7 geçiş ve +1 WIN native oyunda görüldü. Bu, gerçek klavye
veya 10 dakika boyunca doğal oynanış testi diye sunulmaz. Süre sınırları QA
saat ilerletmesiyle denendi. Kullanıcının gerçek verisine test WIN yazılmaz.

Önceki dört yaratıklı, varsayılan 600 saniyelik sürümün doğrulaması:
üç can kontrolleriyle toplam saf kontrol 22.591 oldu.
`tests/cycle-native.ps1` üç arka arkaya otomatik turu native Fusion hareketiyle
tamamladı: WIN 5→8, merkez doğuşu, tam can, 600 saniye, tek kapı, aynı dört
yaratık kimliği, ek doğuş sayacı 3→3 ve despawn 0. Aynı geçiş komutu tekrar
gönderildiğinde ek WIN çıkmadı. `exit-physics-native.ps1` yeni cam kapıda da
kapalı kanat engeli/açık kanattan yürüyüş/son 30 saniye oku/otomatik yeni turu
doğruladı. Süreç kapatılıp yeniden açıldığında WIN 9 olarak dosyadan okundu.
Tüm tam sürüm kapısı geçti; UI ve kapı gerçek oyun görüntüsüyle incelendi.
Gerçek klavye ile 30 dakika doğal oynanış veya gerçek LIVE doğrulaması değildir.

## Space zıplaması ve ışıklı kapı — 5 Aralık

Vanilla oyunda zıplama tuşu yoktur. MarketJump, Space basışını 0,18 saniyelik
kısa giriş tamponuyla native NetworkCharacterController.Jump(false, 6.3f)
çağrısına aktarır. Yalnız yerde, yerel otoritede ve canlı/sersemlememiş oyuncuda
çalışır; B/ESC menüsü açıkken çalışmaz. Oyunun yerçekimi ve çarpışması korunur.
Native RiseRules yukarı hızı 1 ile sınırladığından yalnız bu kasıtlı zıplamanın
yerel PlayerMotor.Move kapsamı içinde üst sınır gevşetilir; Harmony finalizer
bağlamı temizler. İnişte gerçek NoiseSystem üzerinden sprint ayak sesi korunur;
son sessiz hareket değişikliği AI loudness değerini 6'dan 0'a indirir.

tests/jump-native.ps1 native fizik ile 0,943 m yükselme, yere dönüş, yinelenen
komutun tekrar zıplatmaması ve B menüsünün zıplamayı engellemesini doğruladı.
Otomatik Space girişi oyunda alınmadığından fiziksel Space testi yapılmış
sayılmaz. tests/exit-physics-native.ps1 kapalı kapı engeli, sıfırda açılma,
ışığın 3,2 şiddetine ulaşması, açık kapıdan native yürüyüşle tek WIN ve yeni
turun başlamasını doğruladı. Son C# için tam sürüm kapısı geçti. Görsel kanıt
outputs/last-call-market-research-20261205/exit-lit-final.png; QA verisi ayrıdır.

## Ters fare eylemi — 5 Aralık, hazırlanan değişiklik

`reverse_mouse`, kayıtlı B menüsünde ve Beğeni/Takip'te saniye birimlidir;
ayrı deneme alanı vardır. Jumpscare var olan anlık, can eksiltmeyen eylemdir.
`ReverseMouseEffect` tekdüze gerçek zamanla kalan süreyi hesaplar. Her yeni
olayın saniyesi kalana eklenir; aynı olay kimliği tekrar süre eklemez. Kullanıcı
ayarında 1–3600 saniye, normalleştirilmiş toplam komutta 1.000.000 sınırı vardır.

`ReverseMouseInput`, bu build'in `PlayerInputReader.Update` içindeki yalnız
`look.ReadValue<Vector2>` sonucunu iki eksende ters çevirir. Sonraki native
hassasiyet, InvertY, pitch sınırı ve gamepad hesabı korunur. Native giriş
noktası tam bir kez bulunmazsa uyumluluk hatası verir. UI imleci/hareket girişi
değiştirilmez; süre bitince kalıcı tercihe dokunmadan normal hesap sürer.
Geçici etki yeni turda temizlenir. Bağımsız kısa komut kuyruğu uzun sesin veya
jumpscare oynatımının bitmesini beklemeden ters fareyi başlatır. Carrot'un
doğrulanmış saniyeli normalizasyonu adaptörde kullanılır, ortak kaynak değişmez.

Ses eylemi WAV'ı oyuncuya bağlı AudioSource ile çalar ve her 0,3 saniyede
NoiseSystem.Emit'i o anki oyuncu konumu / doğru scene ile çağırır. Duyulabilir
gerçek eylem aynı darbeyi `MarketMonsterDirector.HearActionSound` üzerinden
altı yaratığın native işitmesine mesafe sınırı olmadan da aktarır. Hedef sesin
çıktığı noktadır; sessiz oyuncunun güncel konumu takip edilmez. Sıradan mikrofon
işitmesinin native yakalama/PTT yolu korunur; son mikrofon güncellemesindeki
hassasiyet ve pozitif konuşma darbesi ek aktarımı ayrıca geçerlidir. Oyuncu adımları son hareket
tercihiyle sıfır AI loudness üretir. Yalnız hoparlörden ses
çıkması veya bu ek aktarımın planlanması gerçek AI teslimi sayılmaz.

Doğrudan jumpscare: gerçek MonsterVisual modelinin yalnız render meshleri
kısa süreli kopyalanır, ayrı URP kamera ve fullscreen RawImage ile gösterilir.
AI/network component kopyalanmaz, gerçek yaratık ışınlanmaz, oyuncu öldürülmez.
Native MonsterTag yaratık sesi, bulunamazsa CaughtStinger kullanılır; gerçek
caught/kill rutini çağrılmaz ve can eksilmez.
Jumpscare sesi sabit %200 / 2,0 gain ile `MarketSoundGain` üzerinden işlenir;
ses eylemlerinin %180 varsayılanını veya eşleşmenin kayıtlı yüzdesini değiştirmez.
Gönderenin hazır portresi yaratığın yüzüne maskelenir. Portre yoksa veya yükleme
yetişmezse özgün yaratık yüzü kalır; önceki gönderenin fotoğrafı kullanılmaz.
`MarketAvatarCache` en fazla 16 kayıt tutar; dokular oranı korunarak en çok
512 piksel kenara indirilir. Girdi sınırı 2 MiB / 4096 piksel, eşzamanlı indirme
sınırı ikidir. Önbellek sunum içindir; kimlik veya LIVE sahipliği üretmez.
Güncel görüntü 1,6 saniye sürer. Korkutma ve ses ayrı sınırlı kuyruklardan yürür.

Görsel dersleri: 10000 birimlik uzak sahne konumu native shader ile siyah
çıktı; yerel sahne konumu gerekir. BakeMesh zaten ölçekli çıktı verdiğinden
ikinci lossyscale uygulanması modeli iki kat büyüttü. Kamera yüzün içine
girmemeli; doğrulanan mesafe 2,6 → 1,9'dur. Render request API referansı:
https://docs.unity.com/en-us/engine/6000.0/script-reference/unityengine/rendering/renderpipeline/submitrenderrequest

## Ortak temel ve kayıt

B menüsü Carrot Planet renkleriyle aynı süreçte çalışır: Hediyeler, Beğeni ve
Takip, Eylem Denemesi. 905 yerel hediye görseli vardır. Deneme kayıtlı
eşleştirmeleri değiştirmez. Sesler ve hediye eşleştirmeleri kullanıcı tarafından
sonra seçileceği için varsayılan canlı kurallar boş / etkileşimler kapalıdır.
Ses seçilmeden aktif ses kuralı kaydetmek reddedilir; oynatılmış gibi gösterilmez.
5 Aralık seçimiyle 17 ses artık oyun içi katalogda hazırdır; otomatik hediye
eşleştirmesi yapılmaz. Kullanıcı her sesi ayrı adıyla seçebilir.
Hediye görseli indirme düğmesi bu aşamada kapalıdır; sahte indirme yapılmaz.

Carrot `live/actions/outgoing/profiles/catalog` ve runtime modülleri byte-for-byte
yeniden kullanılır. Dosyalar `bridge/shared`, kaynak hashleri `bridge/SOURCE.json`.
Native fiiller `noise`, `jumpscare`, `reverse_mouse`, `health_add`, `health_remove`;
iç adet normalizasyonunun eski fiil isimleri kullanıcıya veya native oyun
sınırına taşınmaz.

Tek LIVE sahibi bridge'dir; yalnız açık Bağlan isteği bağlantı açar. Launcher
ikinci bağımsız LIVE oturumu açmaz. Bridge durumu zaman damgalıdır; durursa
menü eski bağlı durumunu süresiz göstermemelidir.
5 Aralık normal kısayol kontrolünde önizlemedeki eski bridge/main.cjs kopyasının
zaman damgasını yenilemediği bulundu. Test edilmiş kaynak kopyasıyla eşitlendi;
boşta beklerken durum yenilemesi için bridge regresyonuna kontrol eklendi.
Mod DLL'sini derlemek tek başına bridge dosyalarını kopyalamaz; teslimde
önizleme bridge'i ile kaynak dosyaların eşliği de kontrol edilmelidir.

Gerçek kullanıcı verisi `%APPDATA%/TikMnG/LastCallMarket/v1`:

- `tikmng-actions-v1.json`: atomik ayarlar; bozuk dosyanın üstüne yazılmaz.
- `bridge-pending-v1.json`: olay normalizasyonu ve kabul edilmiş işler.
- `bridge-dispatch`, `bridge-requests`, `receipts`: tek uygulama günlükleri.
- `sounds/<id>.wav`: kullanıcı sonradan seçecek, 20 MB / 120 saniye sınırı.
- `window-v1.json`: şema1 pencere modu ve normal istemci boyutu.
- `microphone-v1.json`: modun ayrı açık mikrofon/PTT tercihi.
- `survival-wins-v1.json`: sürümlü toplam WIN ve son tur kimliği.

Kök ayar alanları `escapeSeconds` (varsayılan 600, 1–86400 saniye) ve
`winGoal` (varsayılan 10, 1–100000) aynı atomik ayarlarda saklanır.
B / Hediyeler üstündeki Kaçış / WIN ayarı, + Yeni Eylem yanında aynı panelde
açılır: dakika 0–1440, saniye 0–59; toplam 1–86400 olmalıdır. Uygula iki alanı
hemen aynı atomik ayara kaydeder ve geçerli turun kalan süresi/limitine uygular;
ayrıca Eylemleri Kaydet gerekmez. Diğer kayıtlı eşleşmeler ve menü taslakları
korunur. Açık çıkış yeni pozitif süreyle tekrar kilitlenir; WIN yazılmaz.
WIN hedefi kaydedilir, devamlı tur akışını kesmez.

Her hediye satırındaki Dene, `MarketMenu.TestVisibleRule(slot)` üzerinden
güncel taslak fiilini, doğrulanmış miktarı, soundId/durationSeconds/volumePercent
alanlarını ayrı `MarketRule` kopyasında `IMarketMenuHost.TestRule`'a verir.
Hediye seçimi veya Kaydet gerekmez; kalıcı eşleşmeler değişmez. Hover sesi
önce durur, gerçek deneme istenir ve B kapanır. Boş soundId ile yerel gürültü,
jumpscare, ters fare ve can eylemleri kendi miktarlarıyla çalışır. Jumpscare
denemesi de sabit %200 ses kullanır. Üçlü satır sayfası, satır altı ses sürgüsü
ve yakalanma sırasında B'yi engelleyen SetOpen kontrolü korunur.

Game/control inbox/outbox ayrı yerel kanal. Native `queued` kaydı tam komutu
saklar; bridge bundan sonra sonraki olayı teslim edebilir. Restart yalnız
henüz başlamamış queued işi geri alır. `applying` sırasında kesilmiş ses veya
korkutma kendiliğinden tekrarlanmaz; belirsiz sonuç görünür hata olur. Başarılı
ve hatalı terminal kayıtlar yeniden teslimde efekt üretmez.

## İlk temel sürümün doğrulaması — tarihsel

Sekiz çevrimdışı test: açık istekle bağlanma, tek sahip, yinelenen/yeni hediye,
seri toplamı, yeni beğeni eşikleri, takip tekrarı, restart/kayıt, bozuk kayıt ve
yardımcının oyunla kapanması. `tests/release-gate.ps1` ayrıca kaynak hashlerini,
JS/PowerShell sözdizimini, katalog ve güvenli başlangıç ayarını kontrol eder.

Gerçek Unity önizlemesinde B tuşu, üç sekme, görselli hediye seçimi, Kaydet,
native başlangıç, HUD, sınırsız stamina ve 6000 Step kontrolü yapıldı.
Özel QA konumlandırmasıyla işitme mesafesine gidilip native ses tetiklendi:
yaratık Dormant'tan Investigate'e geçti. Bu doğal yürüyüş testi olarak sunulmaz.
`tests/native-regression.ps1`: beş saniyelik yalnız QA sessiz WAV fixture'ı
sürerken korkutma başladı, aynı kimlik tekrarlanmadı, yeni miktar iki iki efekt
üretti, oyuncu ölmedi, eksik ses hata oldu. Fixture kullanıcı seslerine eklenmez.
Kanıt: `outputs/last-call-market-research-20261205/native-qa/native-regression-result.json`.

Bu ilk sürüm kaydında henüz yapılmayanlar: katalog dışı dosya import ekranı, gerçek LIVE
hediye/beğeni/takip teslimi ve gerçek profil bildirimi, başka cihaz paketi ve
halka açık yayın. Çevrimdışı test veya
bağlantı açılması bu davranışların testi olarak raporlanmaz.

5 Aralık kullanıcı isteğiyle 15 özel dinleme adayı hazırlandı:
outputs/market-sound-audition-20261205/Dinle-ve-sec.html ve sounds.json.
Mixkit'in herkese açık dinleme MP3'lerinden alınan özgün kaynaklar, kaynak URL,
kimlik, SHA256, lisans URL ve doğrulanmış süreler manifestte tutulur. Dinleme
kopyaları -20 LUFS / -3 dBTP olarak dengelendi; döngü, uzatma veya kırpma yok.
Süreler 8,53–50,99 saniye. Bu özel seçim klasörüdür; paket/hediye varsayılanı
değildir ve hiçbir ses kullanıcı seçmeden eylemlere bağlanmadı. Kamuya açık
ham ses kataloğu olarak yayımlanmaz. Seçimden sonra oyun içi WAV importu ve
native NoiseSystem etkisi ayrıca uygulanıp sınanacak.

## ESC bildirimi — hazırlanan düzeltme

Kullanıcı ESC ayarlarını göremediğini ve yaratığı görmediğini bildirdi.
PlayerHud alt ağacındaki bütün Graphic'leri gizlemek native pause/settings
grafiklerini de etkileyebiliyor. Yeni sürüm PauseMenu.menuRoot ve settingsPanel
alt ağaçlarını korur; yalnız modun gizlediği menü grafiklerini geri açar.
Native olarak gizlenmiş grafikler zorla açılmaz. B'nin tükettiği Escape aynı
karede ikinci kez native pause açmaz. `qa_pause_regression` gerçek menü ve
ayar panelini açarak HUD gizleme döngüsü sonrasında yazıların kaldığını sınar.
Bu ek düzeltme 5 Aralık'ta özel önizlemeye kuruldu; qa_pause_regression ile
gerçek PauseMenu ve SettingsPanel grafiklerinin görünür kaldığı doğrulandı.

İlk temel sürümde tek yaratık Dormant olarak arka odada kalıyordu. Kullanıcının
5 Aralık açık düzeltmesiyle artık dört gerçek kör MonsterAI sürekli devriye
gezer. Yalnız uyuma/Return politikası değiştirilir: duyması, son duyduğu konumu
araştırması, sessizlikte aramaya geçmesi ve temasla yakalaması native kalır.
Görerek avlanan Rifleman oluşturulmaz. Oyuncuya 24 m, diğer doğuş noktasına
18 m açıklık ve bağlı NavMesh yolu aranır. Her yeni gerçek turda güvenli devriye
kurulur. `patrol-native.ps1` dört hareketli AI, native gürültüye yanıt, açık
mikrofon kaydedicisi ve sıfır alışveriş sepetini doğruladı; gerçek konuşma testi
ayrıdır. QA pause yalnız MARKET_QA=1'de çalışır; normal önizlemede kapalıdır.

## Üç can, mikrofon ve masaüstü — 5 Aralık

`SurvivalHealth` ilk iki yakalanmada can eksiltir, üçüncüde native ölümü bırakır.
3,5 saniyelik toparlanma penceresi aynı anda gelen temaslardan çift hasarı önler.
Yeni tur tam üç canla başlar. `health-native.ps1` ilk iki alive, üçüncü failed,
aynı olay tekrarının hasar vermemesi ve hediye jumpscare'inin can eksiltmemesini
native oyunda doğruladı. Alt ortada daha büyük, yuvarlatılmış üç segmentli
yeşil/kehribar/kırmızı gösterge ve hemen üstünde gerçek native ses göstergesi
vardır; orijinal PlayerHud alan referansları çalışmaya devam eder.

`microphone-v1.json` modun açık mikrofon/konuşma tuşu tercihini ayrı saklar.
Varsayılan açık mikrofon; native seçili/default cihaz ve PTT yolu korunur.
Son hassasiyet değişikliği algılama eşiğini düşürür; ayrıntı güncel mikrofon bölümünde.
Windows ses cihazı ya da güvenlik tercihi değiştirilmez. RecorderActive/Live
ve seviye ölçümü görüldü; kullanıcının kulaklığından gerçek konuşma doğrulaması
henüz yapılmadı. Oyun SoundCue efektleri 1,2 çarpanlı; sistem sesi değişmez.

`install-shortcut.ps1` masaüstünde TikMnG - Korku Market Modu.lnk oluşturur.
Kısayol özel launch.ps1'e gider; Steam demosunun .url kısayolu aynen korunur.
Kullanıcı testinin doğru oyunda yapılabilmesi için özel kısayol kullanılmalıdır.

## Seçilen ses eylemleri ve yüzde 180 düzey — 5 Aralık 2026

Kullanıcının TikMnG kütüphanesinden söylediği 14 ses birebir kaynak kaydıyla
eşleştirildi: Memati/elma, Allah Kurtarsın, Chicken on Tree Screaming, Oh My
God Wow, DaBaby, Hog Rider, MLG Air Horn, Benekli Ayhan 2021, Metal Pipe,
Mario Jump, Laughing Dog Meme, Clash Royale, Abbas Büyüsü ve İETT Yetersiz
Bakiye. Önce seçilen original03/04/05 korundu; toplam 17 ses vardır.
`assets/sounds/catalog.json` WAV SHA256, doğal süre ve kaynak kimliğini saklar.
Kaynaklar doğrulanmış yerel TikMnG önbelleklerinden ve önceki Mixkit orijinallerinden
alındı. Mono 44100 Hz PCM16 dönüşümünde ses düzeyi yükseltilmedi veya kırpılmadı.

`prepare-preview.ps1` kataloğu doğrular ve özel önizleme DLL'si yanındaki
`TikMnGAssets/sounds` dizinine kopyalar. Kullanıcının AppData ayarları ve özel
`sounds/<id>.wav` dosyaları ezilmez. Her ses B'de ayrı adıyla seçilir. Hediye,
beğeni ve takip eşleşmesinin `durationSeconds` ve `volumePercent` alanları
atomik ayarlara ve kabul edilen komutun anlık kopyasına dahil edilir.
Eski kayıtta bulunmayan alanlar 0 / 180 varsayılır. Süre 0 tam doğal klip,
0,1–120 saniye özel süre; kısa süre keser, uzun süre döngüye girer.
Ses %0–300 ayarlanır, yeni eşleşme ve bağımsız deneme varsayılanı %180'dir.
Deneme değerleri gerçek eşleşmeleri değiştirmez.

Unity AudioSource.volume 0–1'e sıkıştığı için gerçek kazanç ayrı
`MarketSoundGain.OnAudioFilterRead` üzerinde uygulanır. Sessiz örneklerde
1,8 kat kazanç, en yüksek tepelerde yumuşak sınır vardır. Kaynak 2D olarak
oyuncuya duyurulur; native NoiseSystem oyuncunun güncel konumunda/sahnesinde
her 0,3 saniyede ses yüzdesiyle ölçeklenerek tetiklenir. Aynı gerçek eylem
darbesi altı AI'a aşağıdaki native lure yoluyla da teslim edilir.
%0'da AI gürültüsü yoktur; hover dinlemesi bu iki yolu da çağırmaz.
Windows veya oyunun genel ses ayarı değiştirilmez.

Doğrulama: tam yerel sürüm kapısı geçti; 12 bridge testi (olay tekrarı, seri,
beğeni/follow, kayıt ve ses kontrolleri), 49 ses kazanç/süre kontrolü, 2 kaynak
ve önizleme dosya kontrolü. `tests/sound-native.ps1` 17 WAV'ın gerçek Unity
ses işleme callback'ini, 1,8 kazancı, kısa kesmeyi, %65 ile uzatılmış döngüyü,
sessizde AI gürültüsü oluşmamasını ve iki birim/tekrar/yeni olay ayrımını doğruladı.
Kanıt `outputs/market-selected-sounds-20261205/native-result.json`.
B menüsünde ses seçimi, %180 varsayılanı, 0,7 sn / %179 ayarlama ve Kaydet
gerçek düğmelerle denendi; bağımsız ses denemesinden sonra kayıt hash'i aynı kaldı.
Denemede doğal süreyle Memati sesi gerçek ses callback'inde tamamlandı.
Oyundan çıkılıp yeniden açıldığında B'de Memati / 0,7 saniye / %179 aynen
görüldü. `ui-result.json` bağımsız denemenin kaydı değiştirmediğini ve gerçek
yeniden açılış kontrolünü saklar. Bu ayarlar yalnız ayrı QA veri dizinindedir;
kullanıcının normal AppData eşleşmelerine test kuralı yazılmadı. QA oturumu
normal kapanışla kapatıldı; masaüstü önizlemesi yeni 17 sesle hazırdır.
Yakındaki gerçek AI yeni Mario sesini duyup Investigate/Tag durumuna geçti;
QA konumlandırması kullanıldı, doğal yürüyüş veya gerçek LIVE testi değildir.
Gerçek yayın ve başka cihazda paket testi henüz yapılmadı; halka açık yayın yoktur.

## Fareyle dinleme, satır altı kaydırıcı ve ilk zorluk — tarihsel

Kullanıcı ses ayarını yalnız ayrı bir pencerede istemiyor: her seçilmiş ses
eyleminin hemen altında ufak sürüklemeli ses ayarı olmalı; yeni eklenen
satırlar da aynı görünümü kullanmalı. Hediye satırları üçlü sayfalama içinde
bu alanı ayırır. Beğeni/takip ve bağımsız denemede de aynı kaydırıcı vardır.
Ses seçme kartı veya seçili ses eyleminin üzerine gelince doğal klip dinlenir;
ayrılınca durur. Eylem düğmesi ve altındaki kaydırıcı tek hover alanıdır.
Kaydırıcı değişimi çalmakta olan klibi başa sarmaz. Süre kontrolü korunur.

`MarketMenuHover` gerçek UGUI pointer olaylarını menüye iletir. `MarketMenu`
LateUpdate sonunda yalnız son geçerli alanı dinletir; eski alanın exit olayı
yeni alanı yanlışlıkla kesmez. Sayfa/sekme/modal değişimi, B'nin kapanması,
odak kaybı veya bileşenin kapanması dinlemeyi durdurur. `MarketSoundPreview`
tek ayrı AudioSource kullanır; dosya yüklemesi generation ile iptal edilir.
Eski yükleme sonradan ses başlatamaz. Menü dinlemesi gerçek oyun eylemi,
NoiseSystem, LIVE olayı, makbuz veya kayıt değişikliği oluşturmaz. Açık
"Seçilen Sesi Dene" gerçek oyun eylemini ve AI gürültüsünü sınamaya devam eder.

Bu ilk zorluk sürümü dört yerine altı gerçek kör yaratık ve native gece hızının
1,15 katını kullandı; güncel çarpan 1,725'tir. Doğuş/devriye alanları
3 sütun × 2 satırla haritanın içinde kalır;
oyuncuya 24 m, diğer başlangıçlara 18 m açıklık ve bağlı NavMesh koşulu korunur.
Native SetShift hız çarpanı BrainSettings üzerinden karar hızına ve agent.speed'e
ulaşır. Dinleme/son duyulan konumu arama/yakalama değiştirilmez. Her WIN'de aynı
altı network nesnesi yeniden yerleşir; bağlantı veya tur sayısıyla birikmez.

## Gerçek yakalanma ve miktarlı can eylemleri — 5 Aralık 2026

Önceki ilk iki Kill engeli, native PlayerView ölüm bildirimi üzerinden başlayan
yakalanma kamerasını da engelliyordu. Recoverable catch artık native
OnDeathChanged/PlayCaught yolunu çalıştırır; gerçek catcher kimliği ve kendi
5,5 saniyelik native timeline'ı kullanılır. Mantıksal IsDead ilk iki yakalanmada
false kalır, böylece tek oyunculu tur erken bitmez. PlayerView Render kendi
yakalama, yüz yaklaşımı, savurma ve stinger/thud akışını yürütür; gerçek
MonsterAI CatchCount/CatchHold ve MonsterVisual animasyonu korunur.
Bu sırada yürüyüş/bakış/B/ESC girdisi bloke edilir; diğer beş AI kısa süre
durur. Animasyon sonunda bir can eksilir, oyuncu temas konumuna döner,
yakalayan aynı AI nesnesi 24 m oyuncu / 18 m diğer yaratık açıklığıyla bağlı
NavMesh noktasına taşınır. Sadece onun eski takip/ses/hold durumu temizlenir.
Son can kaybolduğunda gerçek native ölüm ve tur kaybı çalışır.

`health_add` / `health_remove` hediye, beğeni ve takip eylemleridir; birim can,
varsayılan 1, eşleşme başına 1–1000 ve normalize toplamda 1.000.000 sınırı vardır.
Can artır mevcut canı ve gerekiyorsa Capacity'yi büyütür: 3/3 → 4/4.
Can azalt anında miktarı çıkarır, fakat en az bir can bırakır; temas
bağışıklığı hediyeyi yutmaz. Bir canda bütün miktarlar etkisizdir; can azalt
native Kill tetiklemez, son canı yalnız gerçek temas Hit alır.
Ölü oyuncuya can ekleme yeniden doğurmaz; yeni tur
başlangıcı üç canı geri getirir. Devam eden sesin kuyruğu can eylemini bekletmez.
İdempotency makbuzları ve kabul edilmiş komut kopyaları aynı kalır. Bir olayın
yeniden teslimi canı tekrar değiştirmez; gerçekten yeni olay yeniden uygular.

MarketHealthHud kesin can/kapasiteyi gösterir, kapasiteye göre en fazla on
görsel bölüm ayırır. Alt orta konumu ve hemen üstündeki gerçek mikrofon
göstergesi korunur. B'de Can artır/Can azalt ve ayrı can denemeleri vardır.
Kaydedilmiş eski ses/ters fare/jumpscare eşleşmeleri ezilmez.

Doğrulama: 21 bridge regresyonu ve genişletilmiş can modeli dahil tam yerel
sürüm kapısı geçti. `hover-native-result.json` menü dinlemesinin klibi/gain'i
çalıştırdığını; değiştirme, iptal ve kapanışta durduğunu; gerçek eylem, AI
gürültüsü veya kayıt yazmadığını doğruladı. Gerçek fare hareketiyle katalogdaki
Memati kartına gelindiğinde preview playing/1,8 gain görüldü; ayrılınca durdu.
`catch-native-result.json` iki gerçek AI temasıyla native kamera karelerini,
canın animasyon sonrasında eksilmesini, aynı noktada toparlanmayı, yakalayan
nesnenin güvenli uzağa taşınmasını, can ekle/sil ve son canın gerçek ölümünü
doğruladı. Oyuncu QA ile temas mesafesine kondu; doğal yürüyüş testi değildir.
`cycle-native-result.json` üç WIN boyunca aynı altı AI nesnesini ve temiz
merkez doğuşunu doğruladı. `patrol-native-result.json` altısının hareketini,
3×2 alanları, gerçek HuntSpeed=6,9 (eski6 ×1,15) ve native işitmeyi doğruladı.
Kanıtların hepsi ayrı QA veri dizininde; gerçek LIVE testi yapılmadı.
Son DLL ile gerçek fare sürüklemesi, satır altı sesi %179'dan %255,5'e değiştirdi;
aynı audition kaynağı 2,555 gain ile çaldı. Deneme sekmesindeki Can artır
düğmesine basıldığında gerçek HUD dört yeşil bölüm ve 4/4 gösterdi.
`final-ui-result.json` bu son görsel kontrolü kaydeder. Test penceresi normal
kapanışla kapatıldı; kullanıcı AppData kayıtları değiştirilmedi. Masaüstü özel
önizlemesi hazır; Steam orijinali ve Launcher güncellenmedi.

## Son native UI kanıtı — başlangıç, P ve Kaçış / WIN ayarı

Kanıt kökü: `outputs/last-call-market-research-20261205/native-qa`.
`scare-native-result.json`, QA autostart bayrağı ve LIVE olmadan otomatik market
başlangıcını, altı yaratığı, 2,0 jumpscare gain'ini, canın korunmasını ve eksik
portrede önceki yüzün kullanılmamasını doğrular. Portre yerel QA fixture'ıdır;
512×512 önbellek dokusu ve yüz gösterimi gerçek oyunda ölçülmüştür. Gerçek
hediye göndereninin profil teslimi bu testte sınanmadı.

`timer-native-result.json` ilk sayacın P beklediğini, P ile ilerleyip durduğunu,
sayaç durmuşken altı yaratığın ve eylemlerin çalıştığını gösterir.
`round-settings-ui-result.json`: native girişe enjekte edilen ilk P tek kez
başlattı, ikinci P tek kez durdurdu (`keyPresses=2`). Gerçek B arayüzünde
0 dakika / 30 saniye ve 12 WIN girilip kaydedildi; o anki 600 saniyelik tur
sıfırlanmadı. Fiziksel çıkış geçişiyle toplam WIN 15 oldu; sonraki turun
`limit=30`, `configuredSeconds=30`, `winGoal=12`, `running=true` değerleri
görüldü. Bu, gerçek oyun UI/native giriş kontrolüdür; fiziksel klavye basışı,
doğal tam süreli oynanış veya gerçek LIVE hediye/beğeni/takip testi değildir.

## Ses eyleminin altı yaratığa teslimi — formal native kontrol geçti

Duyulabilir gerçek eylem `NoiseSystem.Emit` yanında
`MarketMonsterDirector.HearActionSound` çağırır. Her darbe, doğru sahne/runner'daki
altı mevcut yaratığın native `heard` listesine bir kez girer; mesafe sınırı yoktur.
`HeardNoise` gerçek ses noktasını/mesafesini korur; `IsLure=true`, `PlayerIndex=-1`
ile native Investigate seçilir. Var olan Hunt hedefi native lure yoluyla bırakılır.
Bu Investigate sırasında native HuntSpeed (şu an 6,9) kullanılır; noktaya varınca
native Search sürer. Canlı oyuncu indeksi, sessiz konum güncellemesi veya ışınlama
eklenmez. Normal mikrofon işitmesi ve native temas yakalaması korunur;
oyuncunun ayak sesi için aşağıdaki sıfır loudness istisnası geçerlidir.

Büyüyen kuyruk yerine altı son-darbe yuvası tutulur; yeni darbe eski bekleyeni
değiştirir. Teslim edilmemiş darbe bir saniyede eskir. QA pause, AI pause,
yakalanma, stun ve native Tag/Smash sırasında teslim yapılmaz. Bu istisnalar
eski darbeleri sınırsız bekletmez. Jumpscare callback'i yalnız gerçek ses
`audio.isPlaying` ve `SfxVolume>0` iken 0,3 saniyede bir çağrılır; sessiz efekt
ve menü hover'ı AI gürültüsü üretmez.

Ana uygulayıcının bildirimi: `tests/action-hearing-model.ps1` ile gerçek native
brain üzerinde 67 managed kontrol ve tam sürüm kapısı geçti. Bu model testi
Unity sahnesi/agent hareketi testi değildir. Ayrı manuel native sahne kontrolünde
0,5 saniyelik Mario sesi iki darbe ve 12 teslim üretti; altısının da hedefi tam
ses noktası, durumu Investigate ve agentSpeed değeri 6,9 olarak görüldü.
Formal kanıt: aynı native QA kökündeki `action-hearing-native-result.json`
`passed=true`. En az 100 m uzaktaki ID 1027 dahil altı AI'ın tamamı hareket
etti ve native HuntSpeed 6,9 ile ses noktasına yöneldi. Oyuncu sessizce
uzaklaştığında hedef ses noktasında kaldı; altısı da varıp native Search'e geçti.
Tekrar teslim, sessiz efekt ve UI preview yeni çekim üretmedi. Yalnız oyuncu
QA ile ışınlandı; AI konumlandırması yapılmadı. Hareket örneklenmiş native
sahne kanıtıdır; doğal oyuncu yürüyüşü veya gerçek LIVE testi değildir.
Yeni DLL'de gerçek yakalanma tekrar kontrolü de geçti; ayrıntı aşağıdadır.
Son P UI kontrolü ve normal QA'sız açılış da geçti; kanıt aşağıdadır.

Son `catch-native-result.json` yeni DLL üzerinde iki gerçek native yakalanmayı
doğruladı: her sunum 5,5 saniye, toplam 2891 native kamera/animasyon karesi.
Her animasyon bittikten sonra bir can eksildi; oyuncu temas konumuna döndü ve
yalnız yakalayan yaratık güvenli noktaya taşındı. Can ekle/azalt, aynı olayın
tekrar etkisiz kalması ve son canın native ölümü geçti. Oyuncu QA ile temas
mesafesine kondu; doğal yürüyüş veya gerçek LIVE testi değildir. Ana uygulayıcı
QA oturumunu kapattığını ve QA mikrofon override'ını false'a geri aldığını
bildirdi. Normal kullanıcı mikrofon tercihiyle bu test ayarı karıştırılmaz.

## P çift tetikleme düzeltmesi ve QA pause ayrımı

Önceki UI kanıtından sonra kullanıcı oturumunda `keyPresses=10` olmasına rağmen
kalan sürenin yaklaşık 599,95'te kalması bulundu: aynı P, Input System ve Win32
yollarından komşu karelerde gelerek sayacı başlatıp hemen durdurabiliyordu.
Saf `TimerKeyLatch`, birleşik press/hold/release kenarlarını ve 200 ms tekrar
engelleme aralığını kullanır; gecikmiş aynı basış ikinci toggle üretmez.
`MarketSurvival` odak/menü korumaları sırasında da kenar durumunu
tüketir; engellenmiş giriş daha sonra oynatılmaz. `tests/startup-model.ps1`
bu sınıfı regresyona dahil eder. Ana uygulayıcı son tam kapının geçtiğini ve
DLL yeniden derlendi. Normal masaüstü girişinde bir P sayacı başlattı,
ikinci P durdurdu; `keyPresses=2` kaldı, gecikmiş ikinci tetikleme olmadı.

Kullanıcının gördüğü QA pause, yalnız test komutlarının yaratıkları durdurmasıdır;
ürün davranışı veya P'nin görevi değildir. Normal oturumda altı AI devriye gezer,
P yalnız kaçış saatini durdurur. Hearing regresyonu ve yeni DLL catch tekrarı
geçti. Normal masaüstü kısayolunun QA'sız açılışında altı yaratığın tamamının
konumu değişti; QA pause false, tek oyun süreci ve boş test kuyruğu doğrulandı.
`normal-session-final.json` bu son normal oturumu ve P başlat/durdur sonucunu
kaydeder. Oyun açık bırakıldı; yalnız kaçış saati P ile durduruldu, yaratıklar
devriyeye devam eder. Kontrol otomatik klavye girdisidir; kullanıcı fiziksel
klavyesi ve gerçek LIVE olay teslimi ayrıca değerlendirilir.

## AI'a sessiz hareket — native kontrol ve tam kapı geçti

Kullanıcının yeni tercihiyle native `PlayerMotor.NoiseFor` bütün gait'lerde
(yürüme, koşma ve sneak) 0 döndürür. Yalnız `MonsterAI.OnNoise` içinde Footstep
SoundId'lerini elemek yeterli değildi: sneak `SoundId.None` kullanabildiğinden
sıfırlama gürültünün üretildiği native metotta yapılır. Gerçek adım sesleri
`NoiseSystem.Emit` içinde kendi SoundId'siyle çalınır, yalnız loudness sıfırdır;
AI OnNoise sıfır değerini işleme almaz. Özel zıplama inişinin loudness değeri
de 6'dan 0'a indirildi. Hareket/fizik, sınırsız stamina, mikrofon işitmesi ve
hediye/yerel gürültü/jumpscare'in altı yaratığa işitme yolu değiştirilmez.

QA `qa_move` yardımcısı gerçek Fusion Sprint bitini verir; denetim gerçek
NoiseSystem adım sayısı/loudness ile gait ve hız tanılarını toplar.
`tests/silent-movement-native.ps1` gerçek Fusion yürüme/koşma girdisiyle geçti:
hızlar 3,5 / 5,5, stamina tam 1; gerçek NoiseSystem yürüme, koşma ve iniş
maksimum loudness değeri 0. Hareket boyunca altı yaratık da Patrol'da kaldı;
gerçek WAV eylemi her darbede altı alıcıya ulaştı (3 darbe / toplam 18 teslim,
son darbe 6/6). Kanıt aynı native QA
kökündeki `silent-movement-native-result.json`; `realLiveTest=false`.
Derleme ve tam sürüm kapısı da geçti; kapı kaydı
`outputs/last-call-market-code-check/silent-movement-gate.log`.

Yukarıdaki `normal-session-final.json` iki tekil P toggle'ı ve altı hareketli
AI için önceki normal oturum kanıtıdır; yeni sessiz hareket ayrı native testle
doğrulandı. Ana uygulayıcı QA oturumunun kapandığını, PTT'nin false'a geri
alındığını ve normal açılışa geçildiğini bildirdi. Gerçek LIVE sınanmadı;
Steam orijinaline yazılmadı, yalnız özel önizleme kullanıldı.

## Son ses, süre ve zorluk davranışı — 5 Aralık

Kaçış / WIN penceresinin Uygula düğmesi `MarketPlugin.ApplyRoundSettings`
üzerinden önce kalıcı kaydı, sonra aktif süre/limit değişimini yapar. Ek Kaydet
gerekmez; pozitif süre açık çıkışı da kapatır. Eski “yalnız taslak / sonraki
tur” kuralı artık geçerli değildir. Ayrı Eylemleri Kaydet, eşleşme düzenlemenin
kendi işlemi olarak kalır.

Ses ayarında iki sürükleme tutamacı `startSeconds` / `endSeconds` aralığını
seçer. Gerçek PCM kesiti çalınır; yalnız AudioSource.time değişimi değildir.
`endSeconds=0` dosya sonu, `durationSeconds=0` seçili kesitin bir kez çalınmasıdır.
Eski 0/0 aralık tam klibi korur. Özel çalma/tekrar süresi yalnız bu kesiti keser
veya döndürür; seçilmeyen baş/son bölüm döngüye girmez. Oynat/Durdur açık menü
dinlemesidir; hover dinlemesi de korunur. İkisi AI gürültüsü, hediye olayı veya
kayıt üretmez. Önceki Kesiti Dinle adlı gerçek UI kontrolü ile PCM kesiti
denendi; son düğme adlarıyla native kabul kontrolü ayrı ve halen beklemededir.
17 mevcut sesin kimlikleri ve kaynak dosyaları değişmedi.

Altı yaratık için son hareket çarpanı 1,725 = önceki 1,15 × 1,5;
HuntSpeed 10,35'tir. Native arama/duyulan nokta, 3×2 devriye ve güvenli
başlangıç korunur. Toparlanabilir yakalanmadan sonra yalnız yakalayan mevcut
nesne oyuncudan en az 24 m açıklığa taşınır; bu davranış değiştirilmedi.
`SurvivalHealth.Remove` en az bir can bırakır, bir canda etkisizdir. Yalnız
native `Hit` sıfıra indirir; hediye miktarı ne olursa olsun Kill yolunu açmaz.

## Mikrofon hassasiyeti ve pencere

`MarketVoicePolicy` yalnız hesapta 4 kat kazanç ve −52 dB sessizlik eşiği
(native eşik daha düşükse o) kullanır. Yerel recorder algılama eşiği de bu
hesaba indirilir; −52 dB için ham eşik yaklaşık 0,000628'dir. Native cihaz,
PTT, kayıt ve normal mikrofon NoiseSystem yolu korunur; kaydedilen sese,
Windows düzeyine veya hediye sesine kazanç uygulanmaz. Yalnız gerçek pozitif
native konuşma örneği, açık kayıt/PTT ve canlı tur korumalarıyla en sık
0,15 saniyede bir altı AI'a duyulan nokta aktarımı yapabilir. Sessizlik oyuncu
takibi üretmez. 72 yönetilen model kontrolü geçti; kullanıcının gerçek
konuşmasıyla yaratıkların çekilmesi henüz doğrulanmadı.

`MarketWindow.Initialize(DataRoot)` kendi PID'sinin Unity penceresini doğrular;
WS_THICKFRAME / MINIMIZEBOX / MAXIMIZEBOX ile normal kenar boyutlandırmasını
açar. İlk varsayılan 1280×800; büyütme ve odaklı Alt+Enter
`FullScreenMode.FullScreenWindow`, dönüş `Windowed` kullanır. Exclusive mod
yoktur. Son normal istemci boyutu küçültme/büyütme/geçişte ezilmez;
`window-v1.json` şema1 atomik ve son değişiklikten 500 ms sonra yazılır.
Eksik/bozuk kayıt güvenli varsayılana döner, yükleme bozuk dosyayı silmez.
Mevcut canvas ölçekleme korunur; sahne veya LIVE yeniden başlatılmaz.

Varsayılan `Application.targetFrameRate` sınırı 60'tır; daha düşük mevcut hedef
ve kullanıcı vSync/kalite tercihi korunur. vSync açıksa Unity bu FPS hedefini
yok sayabilir; bu ayar ölçülmüş 60 FPS garantisi değildir. Diagnostics en son
300 `unscaledDeltaTime` karesinin ortalama/p95/maksimum ve ≥50 ms sıçrama
sayısını verir. Kare başına dizi ayırmaz; sıralama tanı okumasında yapılır.
`Director` / `LocalPlayer` geçerli Unity nesnesini, native ağ geçerliliğini ve
otoriteyi kontrol ederek önbellekten döner; yalnız geçersizken 0,2 saniyede
bir yeniden arar. Pencere model/kayıt/halka testinde 38 kontrol ve kurulu
Unity Mono DLL'lerine karşı derleme geçti; son native pencere kabulü bekliyor.

## Ölüm ekranı ve katkıcılar

Son native yakalanmanın 5,5 saniyelik kamerasından sonra siyaha geçiş,
ÖLDÜN ve “Seni öldüren kişiler” başlığı gelir. Profil fotoğrafları dairesel
olmalıdır; kare sunum kabul edilmez. Dairesel maske yaması hazır ama henüz
kurulmadı; son native görüntü sonucu bekleniyor.

`MarketContributors` yalnız bu turda ilk gerçek etkisi uygulanmış `source=gift`
komutlarını olay kimliğiyle bir kez kaydeder. Kuyruğa giriş veya receipt tek
başına yeterli değildir; normal test/beğeni/takip listeye girmez. Count uygulanan
eylem birimidir, hediye adedi değildir. Başlık tematik sunumdur; listedeki
kişilerin son yakalanmaya sebep olduğu ölçülmüş bir çıkarım değildir.
4096 gönderen / 65536 kimlik sınırı vardır; taşma tanıda açıkça belirtilir,
eski kimlikler atılıp tekrar sayılmaz. Ölüm anı snapshot'ı yeni turdan bağımsızdır.
Sayfada en fazla 64 profil/kopyalanmış doku tutulur; sayfa değişiminde ve
kapanışta sahip olunan kopyalar bırakılır. Tüm sayfalar toplam on saniyelik
geri sayımı paylaşır; on saniye her sayfa için ayrı değildir.

Ardından native `RequestNewRun(false)` → ResetRun/RespawnPlayers/Revive yolu
oyuncuyu ve turu yeniler; sahte IsDead sıfırlaması yapılmaz. Güvenli market
merkezi, üç can, kayıtlı süre ve kilitli kapı geri gelir; ölüm sonrası saat P
bekler. WIN sonrası saat hâlâ otomatik ilerler. Önceki
`outputs/last-call-market-research-20261205/native-qa/improvements-native-result.json`
kesit, can tabanı, ölüm/fade/temiz dönüş ve fixture profili için çevrimdışı
kanıttır. Son maske ve native kurulum kabulü bu önceki sonuçtan ayrı bekliyor.

## Gerçek LIVE gözlemi ve Windows yazma hatası

`outputs/last-call-market-research-20261205/native-qa/live-first-observation.json`
gerçek @mrdailesi bağlantısında bridge callback düzeyinde 4 hediye, 8 yorum,
6 beğeni ve 18 avatar gözlemini kaydeder. Bu sayılar native efekt teslimi veya
gerçek hediye fotoğrafının oyunda çizildiği kanıtı değildir. Bağlantı sonrasında
`live-status.json` atomik rename işlemi Windows EPERM hatasına düştü.
Gözlem dosyasındaki “fix pending” o anın durumudur.

`bridge/storage.cjs` düzeltmesi aynı fsync edilmiş geçici dosyanın rename'ini
yalnız EPERM/EACCES/EBUSY için en fazla sekiz denemede, toplam 180 ms beklemeyle
yeniler. Olay/efekt yeniden çalıştırılmaz, sağlam eski dosya silinmez; kalıcı
hata görünür kalır. Son kapıda 14 storage ve 29 bridge testi geçti.
Sonraki çalışma bildirimi: ana uygulayıcı gerçek LIVE olaylarının stabil
geldiğini ve storage EPERM sorununun giderildiğini doğruladı. Bu, ilk gözlem
dosyasından sonraki bilgidir; ilk hatanın tarihsel kaydı değiştirilmedi.
Gerçek avatar indirmesi ayrı açık sorundur: downloads=0 / failures=7.
Mencius cache tanısını ekledi; ana uygulayıcı yeniden derleme öncesindedir.
Yeni tanı ve düzeltmenin sonucu henüz gelmedi; gerçek hediye profili hâlâ
kanıtlanmadı. `final-profile-scare.log` içindeki
512 piksel profil, 1,6 saniye ve %200 jumpscare sonucu fixture'dır.
Gerçek konuşma, gerçek hediye portresi ve son native kabul sonuçları ayrı
izlenecek; bu belge bunlara tamamlandı demez.

## Gelecek anlatım tercihi — kayıtlı istek, henüz uygulanmadı

Kullanıcı gergin, korkmuş bir ERKEK hikâye sesi istiyor. Önceki Callirrhoe
tanıtım sesi bu hikâyenin ses tercihi değildir. Şimdi ses seçimi, indirme,
üretim veya yeni ses varlığı yok; sonraki istekte kullanıcı sesi/kaynağı
seçtikten sonra uygulanacak. İstenen replikler ve planlanan anlar:

- Giriş: “Burası neresi? Burada ne işim var? Bu sesler de ne?”
- Sonraki karşılaşma: “İnanamıyorum, bu yaratıklar da ne böyle?”
- Keşif: “Sanırım beni görmüyorlar. Ama duyuyorlar. Sessiz olmam lazım.”
- Hediye tepkisi: “Yapmayın! Ne istiyorsunuz benden?”
- Ölüm ekranı tetiklemesi: “Sizin yüzünüzden öldüm… Acımasızlar.”

Bunlar çalışan tetikleyici veya kaydedilmiş ses değildir. Gelecek hikâye
anlatımı hediye sesinden ve gerçek mikrofondan ayrı kanal kullanmalı.
Anlatımın AI'ı çekip çekmeyeceği kullanıcı tarafından henüz kararlaştırılmadı;
uygulamada sessizce bu yönde varsayım yapılmamalı.

## 6 Aralık 2026: seçilen ses, bildirim ve pencere kabulü

Bu bölüm yukarıdaki tarihsel "bekliyor" notlarını günceller. Kullanıcı birinci
sentetik erkek örneğini seçti. `assets/story-voice-lines.json` artık on iki
Türkçe replik içerir; girişte şaşkınlık, keşifte çekingenlik, son saniyelerde
panik, hediyelerde seyrek sitem ve ölümde bitkinlik kullanılır. Aynı sentetik
referansla VoxCPM2 yerelde üretildi. `outputs/market-story-voice-20261206`
üretim kaydını, PCM16 dosyalarını, dinleme MP3'lerini ve sözcük/seviye kontrolünü
tutar. Gerçek oyuncu kaydı değildir. ASR doğruluğu oyunculuk onayı anlamına gelmez.
Seçim ve 12 WAV hem normal özel önizleme verisine hem ayrı QA verisine kuruldu.

Ek replikler: gerçek yakalanmadan kurtulunca “Çok yakındı…”, uzun sessizlikte
“Sessiz ol… Ses çıkartma.”, seyrek hediye tepkisinde “İzleyiciler, rahat bırakın
beni! Yerinizde durun!” Kurtulma tepkisi 45 saniyede en fazla bir kez, sessizlik
tepkileri 120 saniye arayla dönüşümlü, hediye tepkileri her üçüncü yeni hediye
ve en az 45 saniye arayla çalışır. Yeni tur kuyruğu temizler. Anlatım ve jumpscare
AI gürültüsü üretmez; kısa mikrofon yankı kapısı gerçek hoparlör geri beslemesini
de engeller. Olağan hediye sesleri native NoiseSystem ve beş AI'a hâlâ ulaşır.

Jumpscare artık kullanıcının istediği doğal `SoundId.MonsterIdle` dolaşma
bağırışını tek başına kullanır; CaughtStinger katmanı yoktur. %200 kazanç gerçek
ses filtresindedir. Native tanı örneği `MonsterIdle/monster_search_03`, 0,86 sn,
1,6 sn görsel sunum, pozitif ses filtresi blokları ve sıfır AI pulse artışıdır.

Bildirimler alt ortada ince rose çerçeveli, yumuşak giriş/çıkışlı, dairesel
gönderen fotoğraflı ve hediye görselli. Anlık eylem iki saniye; ses kendi süresi;
ters fare gerçek geri sayımı boyunca görünür. En fazla beş karttır. Başlık
“YARATIKLAR SESE GELİR” 21 referans puntoyla can barına ve 300×11 native ses
göstergesine ortalandı. Mikrofon V aç/kapat davranışı korunur.

Pencere hatasının iki kaynağı vardı: özel demodaki PlayerSettings.resizableWindow
false ve motorun büyütme yoluyla çakışan kayıtlı çözünürlüğü yeniden uygulama.
`enable-resizable-preview.py`, UnityPy 1.25.4 ile bilinen özel asset üzerinde
yalnız bir baytı değiştirir; Steam aslına yazmaz ve yeni Unity'nin bilinmeyen
kuyruğunu korur. `MarketWindow` yalnız kendi penceresinin max/restore, boyut
kısıtı ve kenar hit testlerini OS'ye geçirir; Unity'nin istemci giriş/WM_SIZE/DPI
işleyişi korunur. Önceki window procedure kapanışta geri yüklenir. Büyütme
2560×1369 MaximizedWindow olarak sabit kaldı, geri dönünce önceki boyut korundu;
kenardan 1145×750 boyutlandırma gerçek UI'da görüldü. Sahne/LIVE yeniden başlamadı.

`window-complete-gate.log` tam kapıyı, `general-offline.log` yeni native scare,
17 ses/trim/loop/mute, hover, ters fare, 100 metre dahil beş AI duyma ve son
duyulan noktayı arama, gerçek yakalanma/kurtulma, son can koruması, ölüm/fade ve
temiz tur sonuçlarını içerir. `selected-story-native-result.json` seçilmiş
beş-dakika/30-saniye repliklerini ve sıfır anlatım-AI etkisini doğrular. Yuvarlak
ölüm profili gerçek oyun ekranında fixture olarak görüldü. Canlı yayın ve gerçek
kişinin mikrofon konuşması bu çevrimdışı sonuçlardan ayrı raporlanır.

Gerçek yayın kontrolü: Launcher açıkken tek-LIVE-sahibi koruması bağımsız
bağlantıyı engelledi; koruma devre dışı bırakılmadı. Kullanıcı Launcher'ı
kapattığını bildirdikten sonra B'den @ardakahraman0235 bağlandı. Ayrı ve yeni
`outputs/last-call-market-feedback-20261206/live-qa` verisi kullanıldı; eski QA
kuyruğu korunarak ayrıldı. `live-result.json` bağlantı ve 21 gift callback / 4
comment / 2 like gözlemini içerir; combo paketleri hediye adedi değildir. Bu
aralıkta follow gelmedi. Kayıtlı iki hediyeyle eşleşen native hediye efekti ve
gerçek hediye portresi bu gözlemde tetiklenmedi; fixture kanıtıyla karıştırılmaz.
Gerçek fiziksel konuşmayla kovalamaca ayrıca doğrulanmadı. Native P girişinde
iki ayrı basış başlatma ve durdurmayı birer kez yaptı. QA kapatıldı; normal özel
masaüstü önizleme kendi verisi, beş aktif yaratık ve P'yi bekleyen süreyle açıldı.

## 6 Aralık: ölümde bir WIN düşürme

Kullanıcı isteği: yaşayan oyuncunun açık kapıdan çıkışı +1 WIN, son canın
bitmesiyle tamamlanan ölüm -1 WIN. Sıfırdan -1'e inebilir; 1 WIN sonra ölüm
0'a indirir. Sadece can kaybetmek, can azaltma hediyesi, jumpscare veya sürenin
sıfırlanması WIN değiştirmez. `MarketSurvival` gerçek failed turunu bir kez
kaydeder; kayıt yazılamazsa görünür hata ve kontrollü yeniden yazma olur, yeni
tur kayıttan önce başlamaz. Eski v1 WIN toplamı korunarak şema 2'ye geçer;
son sonuç kimliği ve +1/-1 yönü atomik yazılır. Dosya adı geriye dönük olarak
survival-wins-v1.json kalır. HUD artık negatif sayıyı sıfıra kırpmaz.

`tests/win-store-model.ps1`: 421 kontrol (eksi değer, eski kayıt geçişi,
yeniden yükleme, aynı/çelişen sonuç tekrarı, karma sonuçlar ve yazma hatası).
`outputs/last-call-market-code-check/signed-win-gate.log`: tam sürüm kapısı
başarılı. `outputs/last-call-market-signed-win-20261206/native.log`: ayrı QA
verisiyle native ölüm/gerçek kapı geçişi 0 -> -1 -> 0 -> 1 -> 0. Ölüm kareleri
tekrar düşürmedi; temiz turda üç can, beş yaratık ve doğru P davranışı korundu.
QA son ölümü native Kill çağrısıyla tetikler; bu yeni bir gerçek LIVE veya
insanın fiziksel klavye testi değildir. Kullanıcının normal WIN kaydına test
puanı yazılmaz. Uygulanan DLL özel önizlemeye kurulur; Steam aslı değişmez.

Ayrıca ilk native ölümde yazılmış şema-2 (-1) sonucu ayrı reload QA verisinde yeniden açıldı; oyun içi WIN -1 / 10 görsel olarak doğrulandı. reloaded-negative.json bu kontrolü tutar. Deneme penceresi kapatılıp normal özel önizleme açılır.

## 6 Aralık: Korku Seansı girişi, spiker ve can geri bildirimi

Son ürün adı TikMnG — Korku Seansı. Yüklemeden sonra özgün market korku
görselinin üzerinde büyük iki satırlı başlık, Oyuna Başla, Yayın Bağlantısı ve
Eylemler, Ayarlar görünür. Kullanıcının beğenmediği kapalı mor kart kaldırıldı;
onaylı oyun içi B panelinin düzeni/rengi değişmedi. Görsel ve üretim yönü
assets/entrance-design.json ile assets/korku-seansi-menu-v1.png içindedir.

İlk giriş artık P bekleyen otomatik oynanış değildir. MarketStartPolicy,
Başla ile Admit edilene kadar lobiye tek bir RequestStart bile yollamaz.
Başla yerel turu bir kez başlatır; MarketSurvival ilk Clock.Begin(true)
ile geri sayımı oynanışa girerken çalıştırır. Sonraki P durdur/devam davranışı,
WIN sonrası otomatik tur, ölüm sonrası P bekleme ve kayıtlı süre korunur.
Girişte can, mikrofon AI yayını ve oyun girdisi kapalıdır. Kabul edilen oyun
eylemleri girişte kaybolmaz, oynanışı bekler. LIVE bağlantısı zorunlu değildir.

Native Ayarlar, ShowSettings ile menuRoot'u gizleyebildiğinden hem menuRoot
hem settingsPanel görünürlüğü kontrol edilir. Girişe Dön, native ayarları
kapatır ve girişe döner. Başla da açık giriş ayarını temizler. Bu düzeltme
öncesindeki panelin hemen kapanması gerçek UI tıklamasıyla üretildi ve düzeldi.

Kadın spiker kullanıcı seçimi 02-tok-otoriter. Karşılama 1.12 tempo, kısa
Bol şans yayıncı 1.25 tempo / 1.4533 saniye; aradaki sessizlik kısaltıldı,
tını/pitch değiştirilmedi, hafif yankı korundu. İki PCM klibi yüklemede hazır
AudioClip olur; Başla sırasında dosya/decode beklemez. Source ayrı, mikrofon
yankı koruması var; AI gürültüsü üretmez. Seçim DataRoot/announcer-voice altında.

Erkek karakter aynı seçili 01-genc-nefesli-korkmus; toplam 14 replik.
first_catch, her turun ilk gerçek yakalanma animasyonunda bir kez yüksek sesle
Ne oluyor lan burada! söyler. Öncelikli kuyruk sıradan anlatımı keser; ikinci
callback/yakalanma tekrar ettirmez. Korkutma hediyesi gerçek yakalanma sayılmaz.
gift_help, mevcut her üçüncü yeni hediye / 45 saniye seyrek tepki dönüşümüne
eklenir: İzleyenlere söyle, artık bir şey atmasınlar! Korkuyorum!
Son 30 saniye repliği Nerede lan bu çıkış?! olarak yeniden seslendirildi.
Sesler outputs/market-story-voice-20261206 üretim/köken/kalite kayıtlarında;
14/14 metin ve PCM sinyal kontrolü geçti. Bunlar sentetik Türkçe seslerdir;
ASR doğru kelimeleri doğrular, oyunculuk beğenisinin insan onayı yerine geçmez.

MarketHealthEffects yalnız sunumdur: can oranı düştükçe kenarlarda hafif kan
izleri, gerçek can artışında 0.65 saniyelik yeşil kenar parıltısı. Merkez açık,
menü/ölüm/yeni tur temiz, input/raycast/AI etkisi yok. İki küçük maske yüklemede
bir kez hazırlanır; kare başına texture/nesne üretimi yok. Normal tanılama 1Hz
kalır; kısa yeşil efektin render edilen kare/tepe alfa kanıtı ayrıca tutulur.

Doğrulama: outputs/last-call-market-entrance-20261206/release-gate-final-effects.log
tam sürüm kapısı başarılı. Story/announcer modeli 90 kontrol, can efekt modeli
hasar/iyileşme süresi/son can hediye sınırı/yeni tur/menü izolasyonunu denetler.
tests/entrance-native.ps1 ayrı QA verisinde gerçek native temasla iki yakalanma,
bir kez ilk yakalanma bağırışı, iki güvenli yaratık taşıması, 3 -> 2 -> 1 can,
can ekle ile 1 -> 2 ve 38 yeşil render karesi / 0.42 tepe alfa / sönme geçti.
Sonuç: outputs/last-call-market-entrance-20261206/data/entrance-native-result.json;
günlük native-final-effects.log. İlk testte doğrudan qa_catch/Kill null çağrısı
native CatchCount artırmadığı için taşıma denetimine uygun değildi; son test
qa_contact_monster ile gerçek temas ve native CatchCount kullandı.

Gerçek UI tıklamalarıyla giriş, B aç/kapa, Ayarlar/Girişe Dön ve Başla çalıştı.
start-ui-samples.json, aynı örnekleme anında Başla ve good_luck başlangıcını,
tek RequestStart ve oynanışta çalışan 600 saniyelik sayacı gösterir.
paused-ui.json/resumed-ui.json: iki enjekte P basışı birer kez durdur/devam etti.
Bunlar bu değişiklik için yeni gerçek LIVE/hediye teslim testi değildir.
Steam aslı, yayın eşleştirmeleri, Launcher ve GitHub/Render yayını değiştirilmedi.

## 6 Aralık akşamı: son kullanıcı denemesi sonrası hareket, yakalanma ve tur döngüsü

Bu bölüm önceki P-bekleme/yakalanan tek yaratığı taşıma tercihlerini günceller.
İlk giriş Başla'yı bekler; daha sonra ölüm veya WIN ile açılan her yeni tur
kayıtlı süreyle otomatik geri sayar. P yalnız elle durdur/devam ettirir.
Çıkıştan gerçek canlı geçiş +1 WIN verir, aynı merkez başlangıcına yeni turla
döner ve seçili kadın spiker escape_win repliğini söyler. Dört kadın PCM klibi
yüklemede hazırlanır; bir dakika anonsu aşağı 60 saniye eşiğini bir kez geçince
çalar. İlkten kısa tur veya süre düzenleme sahte anons oluşturmaz. Üretim:
outputs/market-minute-announcer-20261206 ve market-escape-announcer-20261206.
Tebrik ASR'si dahakine kelimesini daha kine olarak böler; tam token eşliği false
ayrı tutulur, boşluk dışındaki bütün heceler aynı olduğundan kabul edilir.

Çift yakalanma nedeni: native MonsterAI, Kill çağrısı mod tarafından engellense
bile CatchCount/MonsterTag/CatchHold yazar. Bu nedenle CollectPlayers sonrasında
yakalanma/3.5sn koruma/final ölüm veya gerçek yatay uzaklık >6m durumunda solo
contact ve health-index listesi boşaltılır. Beynin hasar dışı gürültü/hedef arama
sistemine müdahale yoktur. Her yakalanma tam 5.5sn native kamera/yüz/tutma/fırlatma
oynatır. Son can da bu yolu kullanır; native IsDead yalnız animasyon bittikten
sonra Kill ile set olur. PlayerView.deathSeen tamamlandı olarak tutulur; native
DeathChanged olayı ikinci bir animasyon başlatmaz. SurvivalFailure tamamlanmış
yakalanma bayrağıyla ek 5.5sn beklemez; kararma ve tam 10sn profil ekranı sürer.

Her can kaybında mevcut beş yaratık farklı güvenli NavMesh noktalarına taşınır;
öncelik oyuncuya ~100m, en az 8m birbirinden açıklıktır. Küçük/engelli haritada
en uzak bağlı gerçek nokta seçilir; her koşulda tam 100m garantisi verilmez.
Patrol/yayına yeniden bağlanma beşli sayıyı artırmaz; eski duyulan hedef/kuyruk
taşınmayla temizlenir. Native gerçek temas denemesi, doğrudan qa_catch/Kill null
çağrısının aksine CatchCount ve native MonsterVisual yolunu gerçekten yürütür.

Sprint 1.12 katsayılı (6.16); yürüme değişmez. MarketMotionState çift Space'i
320ms içinde tek 2m/.18sn atılıma çevirir; yön mouse bakışı/pitch'tir. Native
CharacterController.Move kapsül süpürmesi, çarpışma, Fusion tick kaydı ve sessiz
adım korunur. MarketCameraZoom PlayerView.Render sonrasında yalnız basılı RMB
ile FOV'u daraltır; teker her çentikte 5 derece, 15-nativeFov arası ayarlar.
Bırakınca native FOV tekrar geçerli olur; tercihlere yeni değer yazılmaz.
QA override yalnız MARKET_QA=1, 1.2 saniyede kendiliğinden biter; gerçek Windows
RMB basılı tutma testi yerine aynı kamera yolunun sınırlı native testidir.

Mor görünüm MarketCreatureAppearance'dır. Gövde atlası vertex color kullanmaz;
Cursed_Shader'ın BaseMap ve Dirt_Base_Color pigmentleri bir defa hue değiştirilir,
normal/AO ve göz/diş nötrleri korunur. Beş renderer tek klon malzeme paylaşır,
7,554,492 pigment pikseli dönüştü. Steam veya mesh/fizik/animator dosyası değişmez.
Jumpscare paylaşılan malzemeyi kullanır, native MonsterTag/monster_tag_01 sesine
ve daha yakın hızlı yüz yaklaşmasına geçti; 200%, sağlık ve AI izolasyonu sürer.

Erkek ses sıklığı yaklaşık %15 arttı: hediye tepkisi 45 ->39sn, boşta konuşma
120 ->104sn, ilk sahne uyarıları 15/45 ->13/39sn. Hediye başına konuşmaz, üçüncü
yeni olay ve kuyruk sınırı kalır. Erkek kanal 1.25, kadın 1.15 gain; mevcut
yumuşak tavan geçerli, Windows/master değişmez. Mikrofon V açık/kapalı yazısı
canın altında tam ortada; ses uyarısı ve 300x11 metre üstte korunur.

B üst başlığı bütün sekmelerde WIN mevcut/hedef ve AYARLAR düğmesi gösterir.
WIN ve Süre Ayarları modalı mevcut/ hedef/ kalan sayıları ile süre ve hedefi
ayarlar. Kullanıcıya ait hediye eşleştirmeleri ve normal WIN dosyası testte
değişmez. Görsel kanıt: outputs/last-call-market-update-20261206/win-settings.png.

Son sürüm kapısı release-gate-complete.log başarılı; küçük son test güncellemesi
survival-model.ps1 ile ayrıca geçti (30054 +4 kayıt kontrolü). Motion/zoom pure
model 956 kontrol, story/announcer 199 kontrol. Native kapsam:
data/latest-feedback-native-result.json passed=true, latest-native.log. Gerçek
temas/tek can/uzaktan tekrar olmaması, son can native kamera >300 kare, WIN -1,
10sn ölüm ekranı, üç canlı yeni turda çalışır sayaç, sıfırda fiziksel kapı,
kapıdan native yürüme/+1 WIN/escape_win ve anında çalışan temiz tur doğrulandı.
Sprint6.160156, yukarı atılım2.000000m/tepe2.93069m, zoom100->65->45->100,
5 mor gövde, 60sn kadın anonsu bir kez ve sıfır AI ses darbesi gözlendi.
Önceki final-catch-samples.json tam 5.5sn son can animasyonunda 330 render karesi
ve tek ölüm kaydını ayrıca tutar. Bunlar izole çevrimdışı native kontrol
sonuçlarıdır; bu yeni değişiklik için gerçek hediye akışı yeniden sınanmadı.
Kullanıcı önceki sürümü gerçek yayında başarılı denediğini bildirdi.

## 6 Aralık 2026 — 10 etaplı standart zorluk

Yeni standart: 1. etap 5 dakika / 3 yaratık; her başarılı gerçek kapı geçişi
bir etap, bir dakika ve bir yaratık ekler. 10. etap 14 dakika / 12 yaratık.
Son canla gerçek ölüm bir etap geri düşürür (1 alt sınır); kısmi can kaybı
etabı değiştirmez. Mevcut imzalı WIN kuralı korunur: kaçış +1, ölüm -1.
WIN ve etap sonucu aynı schema-3 atomik dosyada yazılır. Schema-1/2 WIN'ler
aynen korunarak etap 1'e taşınır. Kayıtlı hediye/ses/beğeni/takip dosyası
bu güncellemede değiştirilmedi; önce/sonra SHA-256 eşleşti.

B içindeki Standart 10 Etap seçimi varsayılan açık. Önceden kaydedilmiş özel
kaçış süresi korunur; standart kapatılırsa eski özel süre ve 5 yaratık kullanılır.
Hediye kaydet/bağlan işlemleri stagedDifficulty alanını da korur. Testler
outputs/last-call-market-stages-20261206/data içinde boş sentetik eşleştirmelerle
çalıştı; kullanıcı kaydındaki gerçek eşleştirmeler test amacıyla değiştirilmedi.

Native yaratık havuzu 3–12 olarak tur sınırında ayarlanır; ana Monster nesnesi
korunur, fazlalar native Despawn, eksikler native Runner.Spawn kullanır.
Devriye ızgarası nüfusa göre değişir; NavMesh, işitme, kör arama, fizik ve hız
1.725 korunur. Mor malzeme önbelleği 12 gövdeyi destekler. Testte bütün
etaplarda gerçek sayı ve NavMesh üzerinde olma doğrulandı.

Onuncu gerçek çıkıştan sonra YAYINCI HEPİNİZİ ELEDİ final ekranı bekler.
Sayaç, yaratıklar, oyuncu ve eylem yürütme durur; gelen kabul edilmiş olay
kuyrukları korunur. Oyuna Baştan Başla düğmesi etap 1, 300 saniye, 3 yaratık
ve 3 canı başlatır. İmzalı WIN geçmişini ve eşleştirmeleri sıfırlamaz.
Zafer ekranı mevcut onaylı giriş görselini koyu fonda yeniden kullanır.

Kadın02 anonsları, mevcut offline VoxCPM2 referansı ve 1.25 tempo ile:
stage_next (2–9), stage_final (10'a giriş), stage_retry (ölüm sonrası),
campaign_win (10'u bitirme). Dört WAV 48kHz PCM16 mono, -18 LUFS;
prompt verilmemiş Whisper Türkçe sözcük karşılaştırması 4/4 geçti.
Final metin: Bu son etap, yayıncı. En zorlu bölüm burası. Sana güveniyorum!
Kaynak/ASR: outputs/market-stage-announcer-20261206/manifest.json ve quality.json.
Otomatik ASR/ölçüm insanın dinlemesi olarak raporlanmaz. Mevcut dört spiker
klibi ve seçilmiş erkek sesi korunur; sunum sesleri AI'ya gürültü yaymaz.

HUD 400x220: büyük sayaç, hemen altında 22px WIN, P ipucu, ZORLUK n/10,
12'ye kadar gerçek yaratık sayısı, 10 küçük işaret ve altta daha büyük TikMnG.

Doğrulama: tests/campaign-model.ps1 1039 sınama; karma WIN/etap dizileri,
tekrar/reload, bozuk kayıt, disk kilidi ve schema geçişi dahil.
Tam release gate: outputs/last-call-market-stages-20261206/release-gate-delivery.log.
tests/campaign-native.ps1 42 izole native kontrolü geçti: 1–10 gerçek nüfus,
fiziksel kapı geçişleri, 9'da ölüm ->8, çalışan yeni sayaç, son etap/yeniden
başarma/final anonsları, son can yakalanma animasyonu ve finalde bekleme.
Ek final-freeze.json QA pause kapalıyken 12 yaratığın da durduğunu kanıtlar.
Kapatıp açınca tamamlanmış etap 10 korundu. Gerçek UI düğmesine tıklamayla
1. etaba dönüş restart-button-native.json'da; WIN toplamı değişmeden kaldı.
Son görseller stage-one.png ve victory.png. Gerçek LIVE bu tur yeniden sınanmadı.

## 6 Aralık — WIN başlangıcı, hediye devamlılığı ve %20 hız düzeltmesi

Kullanıcı kayıp eşleştirmeleri kendisinin yeniden gireceğini belirtti; kurtarma
araması durduruldu. Bulunan iki gerçek satır başka test eşleştirmeleriyle
birleştirilmedi. Önceki oturumun schema-2 -15 tarihsel WIN'i yeni etap HUD'una
sızıyordu. Schema-4 campaignWins ayrı tutulur: eski kayıt yeni seriye 0 ile
başlar; eski tarihsel wins ve etap ilerlemesi korunur. Yeni ölüm/başarı mevcut
seride -1/+1, finalde Baştan Başla ise seri WIN'ini 0 yapar. Bu, bütün negatif
skorları gizlemek veya her açılışta devam eden seriyi sıfırlamak değildir.

B üst sağda Hediye devamlılığı aç/kapa vardır, varsayılan KAPALI. Tek alanı
atomik kaydeder; diğer kaydedilmiş ayarlar ve açık taslak eşleştirmeler korunur.
Her tur eylem kuşağı taşır. Kapalıyken ölümden ÖNCE gönderilen aktif/bekleyen
kalan işler sonlandırılır; yeni turda oynatılmaz. Açıkken bekleyen kalanlar
devam eder. Ölümden SONRA gelen gerçekten yeni hediyeler yeni kuşağa yazılır,
ölüm ekranında bekler, doğuşta bir kez çalışır. Başarıyla yeni etaba geçiş de
kapalı devamlılıkta önceki turun kalanlarını sonlandırır. Yeni hediye her zaman
yeni etki üretir; cancelled makbuzları terminaldir, tekrar teslim yeni etki
üretmez. Bridge olay kabulü sırasında actionEpoch/blockedAtEnqueue sabitler;
sonradan gönderimde kuşak değiştirmez. Journal digest'leri ve ortak normalizer
kaynakları korunur. Eski kuşaksız backlog işaretlenerek güvenli sonlandırılır.
QA denetimleri yalnız MARKET_QA=1 iken ayrı denetim kuyruğundadır; uzun bir
sesin arkasında bekleyip ölüm senaryosunu engellemez. Normal oyunda QA açılmaz.

İki hız mevcut sürümün üzerine %20 artırıldı: yaratık 1.725 ->2.07, sprint
1.12 ->1.344. Native sprint ~7.392578, HuntSpeed 12.42 gözlendi. Yürüme/gizlenme,
zıplama/2m atılım, sınırsız stamina ve sessiz adımlar korunur. Etapta tekrar
çarpma yapılmaz. 10 etap 5m/3 ->14m/12 planı değişmedi.

Yeni saf kontroller: 1044 kampanya, 421 tarihsel WIN, 8003 devamlılık,
956 hareket/zoom. Bridge altı yeni regresyonla cancelled terminal makbuz,
kalıcı ilk kuşak, eski journal ve varsayılan-kapalı ayarı denetler. Kanıt kökü
outputs/last-call-market-state-fix-20261206. release-gate-final.log tam kapı;
data-v2/continuity-native-result.json yeni seri 0, gerçek son-can ölümü,
kapalıyken kalanları sonlandırma, ölüm sonrası yeni olayı bir kez çalıştırma,
geç gelen eski kuşağı sonlandırma, açıkken 10 birimin kalanlarını devam ettirme
ve gerçek hız gözlemlerini tutar. Bu kontroller çevrimdışı ve izoledir;
gerçek LIVE yeniden sınanmış sayılmaz. Kullanıcının ayar dosyasına QA
hediye/beğeni/takip seçimleri yazılmaz.


## 7 Aralık 2026 — Korku Seansı 0.1.0 yayın paketi

Güncel Steam demosu build 27181954 ile yeniden derlendi ve ayrı kopyada açıldı.
27148530 özel önizleme hashleri yayın için kullanılmaz. Native pinler distribution/market-policy.json içindedir.
Son ZIP temiz klasöre açıldı; üretim Launcher owner girişi ile tek Unity süreci hazır oldu.
İlk B panelinde 12 hediye eylemi, etkin beğeni/takip, görseller ve seçili iki ses kanalı geldi.
Gerçek kullanıcı ayar dosyası hash karşılaştırmasında değişmedi. Varsayılanlar yalnız dosya yokken atomik olarak tohumlanır.
Oyuna Başla ile ilk etap 5 dakika / 3 yaratık olarak başladı. Resizable pencere doğrulandı.
Hediye PNG orijinal 7378x2155 boyutunda; hem Launcher hem B menüsünde bulunur.
B kaydetme iletişim kutusu açıldı; otomasyonun modal hedefleme sınırı nedeniyle gerçek Kaydet adımı tamamlanmış sayılmaz.
Launcher PNG dışa aktarma yardımcısı birebir bayt testi geçti.
Tam mod kapısı ve Launcher kapısı geçti; bunlar çevrimdışı/sentetik kontrollerdir, yeni bir gerçek LIVE testi değildir.
Steam temel dosyaları ve native sesleri ZIP içinde yoktur; kullanıcı Steam demosunu kurmalıdır.
Kanıt: outputs/last-call-market-publication-20261207 ve GitHub maintenance/korku-seansi-0.1.0.

## 7 Aralık 2026 — eski hata kaydı ile açılışın engellenmesi

Kurulu Launcher 8.0.10 ve mod 0.1.2 üzerinde gerçek Oyna yolu incelendi.
Önceki oturumun 42 dakika eski control/market-owner-ready.json hatası,
yeni owner hazır olmadan okunuyor ve zaman/PID doğrulanmadan hata sayılıyordu.
Launcher 8.0.11 readiness düzeltmesi: önce açılış zamanı, güncellik ve owner PID;
sonra hata veya başarı. Güncel gerçek hatalar korunur. Mod 0.1.2 değişmez.
Güncelleme regresyonlarında eski başarısız control kayıtları mutlaka taşınır.
Kullanıcının kurulu uygulamasından eski geçici kayıt ayrılınca gerçek menü
Bağlı değil durumunda açıldı. 12 eylem ve ayar dosyasının hash'i değişmedi.
Kanıt: outputs/korku-stale-readiness-20261207 ve maintenance/launcher-8.0.11.
