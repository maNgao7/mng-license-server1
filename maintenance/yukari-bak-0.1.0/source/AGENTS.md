# Yukarı Bak yerel önizleme

Üst çalışma alanının AGENTS.md sözleşmesi bu projede geçerlidir.

- Kaynak: Kenney Starter Kit FPS, commit `185fd2326d74a5cf858cffc616f87cf9696f9cc0`; MIT kod ve CC0 varlıklar. Kaynak kopyası D:/TikMnG-GitHub-Araclari/kenney-starter-kit-fps içindedir. Projede kullanılan kısım SOURCE-RECORD.json içinde ayrılır.
- Motor: Godot 4.7.2. Kullanıcı 2 Aralıkta genel GitHub yayınına izin verdi. Oyun değişiklikleri yönetici önizlemesinde ve yayın kapısında doğrulanır; launcher/repo/paket/yayın işlemleri ana teslim sorumlusundadır.
- Oyuncunun yürüyüşü, bakışı ve yerçekimi Kenney CharacterBody3D denetleyicisinden gelir. Silahlar yuvarlak, görünen bilyeler atar. İsabet, bilyenin balona vardığı anda uygulanır.
- Mahalle, çitler ve bahçe sabittir. Yalnız FlyingHouse ve ona bağlı balonlar yükselir. Hareket sınırlı alt adımlarla hesaplanır; evin kökünü rastgele kuvvetlerle fırlatma.
- Hikâye açılışı 1.000.000 balonla zeminde başlar ve yükleme örtüsü kalktıktan sonra yavaşça havalanır. Eşi üst pencerede eve bağlı bekler; dayı bahçededir. Ev yere indiğinde toplam 10 saniyelik yürüyüş başlar; kalan süre 1 olduğunda kapıdan girer, 10 saniye sonunda kilit ve tek galibiyet gelir. Yeniden yükselişte süre korunur ve dayı yavaşça geri çekilir. Yeniden inişte önce korunan konuma yürür, ardından kalan süre devam eder; ışınlanma veya süreyi baştan başlatma eklenmez.
- Galibiyet kaydı home-wins-v1.json şema 1 ile atomiktir. Kutlama sırasında gelen eylemler geçiş kuyruğunda tutulur ve yeni turda bir kez uygulanır. Yeni tur zeminden yükselen 1.000.000 balonluk hikâye açılışını geri getirir; ayarları ve galibiyet sayısını silmez.
- Eve dönüş geri sayımında yalnız animasyonlu sayılar görünür. Arkasına panel, çerçeve, daire veya açıklama metni eklenmez. Galibiyet ayrı yazı ve küçük kutlama parçacıklarıyla gösterilir.
- Kapı kapandıktan sonra dayı üst pencerede eşinin yanında sarılma pozuna geçer. Bu sunum evin içinde, yalnız üst gövdeyle görünür; pencerenin önünde tam boy karakter veya sarkan bacaklar oluşturulmaz. Yeni turda bu görsel kapanır ve bahçedeki tek dayı yeniden bekler. Seslendirme ayrıca istenene kadar eklenmez.
- Balon sayısı en fazla 1 milyon; çizim havuzu 20.000, aktif bilye havuzu 256 ile sınırlıdır. Bu sınırlar bir performans veya tüm donanımlarda FPS garantisi değildir. Görünen balonlar uzamsal bölümlenmiş sorguyla vurulur, her balon için ayrı fizik gövdesi oluşturulmaz.
- Balon toplamı üst ortada, biraz aşağıda balon simgesi ve kalın yazıyla gösterilir. 1.000 / 10.000 / 1.000.000 biçimi gerçek mantıksal toplamdır; çizim havuzundaki 20.000 temsilciyi toplam gibi gösterme. Sağ metre yalnız ev yüksekliğini izler; oyuncunun uçuşuyla değişmez.
- Sol istatistik kutusu ve büyük oyun başlığı yoktur. Balon toplamının üstünde silah gelişimi bulunur: gerçekten patlayan balonlar 20/100/500/2000 artan kademe eşiklerini doldurur, artan miktar sonraki kademeye taşınır. Hediye ile doğrudan kademe değiştirmek o kademenin gelişimini temizler; yeni tur gelişimi ve silahı sıfırlar. Tekrar teslim edilen olay ikinci kez gelişim vermez.
- WIN göstergesi mevcut galibiyetleri ESC'deki ayarlanabilir hedefle gösterir. Varsayılan hedef 10'dur; hedef aşılınca 11 / 10 gibi devam eder, otomatik galibiyet veya hedef sıfırlaması yapmaz. Sayaç animasyonu sayıyı geciktirmez; son mantıksal toplam anında görünür.
- Balonlar çatıdaki sabit bağ noktasının çevresinde yumuşak rüzgârla salınır. 6.000 ve daha küçük kümelerde 20 Hz komşu temaslı yay durumu kullanılır. Daha büyük kümeler pozitif eksen genişlemeleriyle farklı ama sınırlı salınır; aralarındaki uzaklık azalmaz, ayrı fizik gövdeleri eklenmez. İpler, düğümler, yüzeyler ve isabet kovaları aynı güncellenen merkezleri kullanır. 1 milyon mantıksal balon için ayrı fizik gövdeleri oluşturulmaz. Uzun oturumdaki rüzgâr saati sıçramasız döner.
- Ev havalanırken ve dayı korunan konumuna geri yürürken geri sayım gizlidir. Yalnız yerde devam eden asıl 10 saniyelik yürüyüşte rakam görünür. Kalan süre yükselişte silinmez.
- Açılış 1.000.000 balonla zemindedir; hedef 180 metreye kademeli yükselmektir. 120–1.000.000 balon aralığında yükseklik orantılı azalır. Mantıksal üst sınır 1.000.000; genel bakış kamerası evle birlikte yükselir.
- Füzeatar kullanıcı kararıyla kaldırıldı; son silah Minigun oldu. Geçmiş füze davranışı artık geçerli değildir: Doğrudan balon isabeti 10 m yakınlıktaki en fazla 360 balonu bir toplu işlemde patlatır (%10 azaltılmış sınır). Katı engeller arkasına hasar geçmez; görsel/efekt ve ses ayrı sınırlandırılmış havuzlardadır. Aynı anda en fazla 16 füze görseli oluşturulur.
- WIN balon sayacının hemen altında 16 piksel küçük yazıyla ortalanır. Gerçek uygulanan LIVE eylemleri profil, miktar, kaynak ve paketli hediye simgesiyle küçük bildirimlerde görünür. Portre indirmesi eylemi bekletmez; başarısız veya eksik portrede kimlik/baş harfi korunur. Bildirim kuyruğu oyundaki eylem kuyruğundan ayrıdır, eski görseller oynanış eylemi olarak tekrar uygulanmaz.
- Eylem bildirimleri alt ortada, alttan 100 mantıksal piksel yukarıda konuşma balonu olarak görünür. İkinci balon yukarı yığılır; kırık beyaz yüzey ve koyu yazı okunurluğu korunur.
- Balon ekleme kısa bir yüzey parlaması ve sınırlı ışık parçacıkları üretir. Bu sunum balon toplamını, yerleşimi, temas sorgusunu veya evi değiştirmez; yeni turda temizlenir.
- Görüntü pencerenin tamamına genişler; içerikte siyah oran şeridi bırakılmaz. Pencere yeniden boyutlandırılırken nişan ve namlu projeksiyonu korunur.
- Hediye girişleri bridge/server.cjs üzerinden, doğrulanmış ortak LIVE modülleriyle gelir. Yeni kurulumun kimliksiz hediye/beğeni/takip varsayılanları mod/art/install-defaults.json içindedir; mevcut kayıtlar ezilmez. Normal açılışta kullanıcı bağlanır; açık BALLOON_LAUNCH_USERNAME niyeti varsa launcher hesabı yalnız o oturumda kullanılır. Tek oturum sahibi ve olay/kombo tekrar koruması korunur.
- Ayarlar user://settings-v1.json içinde şema 3 ile atomik tutulur; şema 1/2 dosyaları yüklenir. Hediye kuralları ve ses/grafik/pencere tercihleri birbirini silmez. Sıfırlama eski LIVE kimliklerini yeniden yetkilendirmez. Test katılımcıları veya gerçek hediye kanıtı uydurulmaz.
- Değişiklikten sonra hızlı sözdizimi kontrolü, ilgili dar regresyon ve teslimde tests/release-gate.ps1 -Visual kullan. Çıkış kodu 0 olsa bile SCRIPT ERROR ve ERROR içeren oyun günlüğü başarılı sayılmaz.

- Başlangıçtaki 1.000.000 balon 20.000 görünür temsilciyle çizilir. Mantıksal üst sınır 1 milyondur; 20.000 üzerindeki miktarlar aynı sınırlı havuzla temsil edilir. Vurulan yuva hemen yeniden doldurulmaz: 40.000 sabit temaslı konumdan yeni konum, sonra bekleyen en eski boş konum kullanılır. Doğrudan isabet yakın yan balonlara nişan yardımından önceliklidir.

## 30 Kasım — Yukarı Bak adı, yükleme ve esinti

- Kullanıcıya görünen ad Yukarı Bak; kayıt dizini ve mevcut masaüstü paket dosya adları uyumluluk için korunur. Masaüstü kısayolu Yukarı Bak - Önizleme adını taşır.
- Özgün üretilmiş yükleme resmi açılışta ve malzeme hazırlama örtüsünde kullanılır. Başlık ve gerçek hazırlama metni Godot tarafından çizilir; sahte yüzde veya ek bekleme süresi yoktur.
- Ekran rüzgârı kenarlara sabit çift şerit değildir. Yedi fazı farklı esinti ekran boyunca hareket eder, uçları ve ömrü boyunca söner; nişan hattında daha siliktir.
- Kullanıcı son isteğiyle ipleri önceki hâline döndürdü. Eski 128 kapasiteli alt-küme ip sunumu, ip kalınlığı ve rengi korunur; her balona ayrı ip denemesi teslim edilmez.
- Kullanıcı 30 Kasımda atış temeli için Mixkit Dry pop up notification alert (2356), balon patlaması için Hard pop click (2364) seçti. Üretim sesleri yalnız bu seçilen karakterden uyarlanır. Füzenin atışında hafif hava kuyruğu bulunur; balona isabette ikinci patlama katmanı çalınmaz. Önceki yedi sentez adayı kullanıcı tarafından reddedildi; eski üretici seçilen sesleri ezmemelidir.

- Balon isabet sesleri aynı karenin sonuna ertelenerek birlikte gruplanır; ana fizik döngüsünün bir sonraki tikini beklemez. Boş/eskimiş flush çağrısı yeniden ses üretmez. Namludan çıkış sesi Atış, balon patlaması Balon, duvar/zemin füze etkisi Efekt kanalındadır.
- Mixkit kaynaklarının lisansı CC0 değildir. Derlenmiş oyun son ürününe uyarlanmış olarak eklenir; orijinal ham kayıtlar özel yerel outputs kaynak klasöründe korunur, bağımsız ses deposu veya kaynak dosyası olarak dağıtılmaz.

## 30 Kasım — Gösterişli silahlar, ahtapot kolları ve delici bilyeler

- Sıra tabanca, seri atar, M249, çifte pompalı, büyük altı namlulu minigun, füzeatardır. Kullanıcının son kararı insan eli yerine silahı gerçekten kavrayıp saran turuncu ahtapot kolları ve açık renk vantuzlardır; her silahın kendine özgü kavrayışı olur. Namlu/orijin, ekran nişanı, bilye sesi ve mevcut hareket değişmez.
- Füze dışındaki bilyeler ilk balonda silinmez; gerçek uçuş doğrultusunda sonraki balonları da vurur. Katı yüzeyler delinemaz. Her fizik adımında en fazla 32 temas işlenir; yoğun durumda kalan yol temas noktasından devam eder, bu bir ömür boyu hasar sınırı değildir. Bilye ve füze havuzu/ömürleri ile tur temizliği korunur. Füze ilk isabette mevcut tek alan patlamasını yapar.
- Başlangıçta ağır sahne kaynaklarından önce aynı pencerede yükleme görseli çizilir. Mahalle/20.000 balon ve altı silahın hazırlığında aynı örtü kalır. 350 ms yardımcı başlangıç ve 600 ms sahne sonu sabit beklemeler kaldırıldı. Hikâye/yükseliş hazırlık tamamlanmadan ilerlemez.
- Yeni yükleyici oyun nesnesini başlangıçtan itibaren son root konumuna ekler; hazır oyunu söküp yeniden takarak _exit_tree/yayın kapatma kancasını tetiklemez. Bu Godot sürümünde threaded GDScript yüklemesi çıkışta sızıntı verdiği için kısa yerel sahne grafiği ilk örtü karesinden sonra ana iş parçacığında yüklenir. Motor içi 90 sn ve launcher dışı 120 sn sınırı kullanıcıya hata gösterir; paketli yeni sürüm manifestte startupMarkerSchema=1 taşır.
- Bu aşamada kullanıcı eylemleri daha sonra belirleyecek; gerçek LIVE bağlantısı/hediye veya yayın testi istenmedi. Teknik yerel doğrulama gerçek yayın testi olarak raporlanmaz.

## 30 Kasım — Bir milyon başlangıcı ve beş silah

- Son kullanıcı kararı: başlangıç ve mantıksal üst sınır 1.000.000 balon. Açılış yine zeminden başlayıp 120 metreye yumuşak çıkar; yeniden tur aynı başlangıcı korur.
- Aktif beş silah: Hava tabancası, Seri atar, M249, Çifte pompalı, Minigun. Füzeatar, füze mermisi/efekt/ses yüklemesi, son kademe HUD ve warmup içinden kaldırılır. Geçmiş füze dosyaları kaynak arşividir, dağıtım paketi dışında kalır.
- İlk yükseltme 20 balondur; sonraki kademeler için sırasıyla 100, 500, 2.000 ek balon gerekir. Toplam eşikler 20 / 120 / 620 / 2.620 olur. Artan XP sonraki kademeye taşınır, max Minigun olur.
- 1.000.000 gerçek sayıdır; aynı anda en fazla 20.000 çizilen temsilci vardır. Bir milyon ayrı fizik/çizim nesnesi oluşturulmaz. Sayacı 20.000 gibi gösterme; görünen havuzla mantıksal toplamı aynı sayma. Yeni balon üst sınırda sayacı aşamaz.

- Turuncu tutuş kolları sabittir; yalnız TentacleTipLeft/Right serbest uçları oynar. MinigunRotor sadece namluları döndürür. MuzzleSocket yerini değiştirme.
- Yardımcı çağır (summon_helper) tur sonuna kadar en fazla üç M249 taşıyan ahtapot oluşturur. Aynı kullanıcı aynı yuvaları yeniler. Gerçek hasar ortak, sınırlı delici bilye havuzundan gelir. Portre ortak güvenli CDN önbelleğinden okunur; test, kullanıcı veya sahte hediye olarak kalıcılaşmaz. B menüsündeki Eylem denemesi ve kural Dene düğmeleri ayarları değiştirmeden aynı eylem yolunu kullanır.


## 30 Kasım — Animasyonlu özel eylemler

- Sekiz eylem: balon ekle/patlat, silah yükselt/düşür, yardımcı çağır, Hepsini patlat (pop_all), Baştan başlat (restart_round), WIN +1 (grant_win). Son üç eylemin kural ve teslim miktarı yalnız 1'dir. Hediye adedi sunumda korunur; tekrar edilen olay ikinci eylem üretmez.
- Gerçek yayın ve Dene balon eylemleri 0,65 sn bombanın/mini balonların varışında; Hepsini patlat 1,1 sn roket varışında uygulanır. Mantıksal sayıyı animasyon örneğiyle karıştırma. 16 görsel eylem/80 görünür örnek üst sınır; kapasite dolunca yalnız sunum atlanır, oynanış eylemi kaybolmaz. Seste en çok 2 eşzamanlı roket whoosh bulunur.
- Uçuşta kabul edilmiş olaylar ayrı kimlik korumasıyla tutulur. Reset eski tokenları iptal edip kabul edilmiş olayları yeni turda bir kez uygular. Tur/özel WIN kuyruğu ve animasyonlar beraber 4096 ile sınırlıdır; doluluk açık bildirilir.
- Baştan başlat en düşük silah/boş ilerleme/zeminde 1.000.000 balon getirir; WIN sayısını, ayarları ve teslim edilmiş olay kimliklerini silmez.
- WIN +1 hemen bir galibiyet yazar, balonları temizler ve evi yumuşak indirip mevcut 10 saniyelik giriş/buluşmayı gösterir. Doğal kapı kilidi ikinci WIN yazmaz. Bu sırada gelen diğer eylemler sonraki tura saklanır. B/ESC kullanılabilir; normal kamera sonunda geri gelir. Restart bu animasyonu kesebilir, verilmiş WIN korunur.
- Hediye başına balon miktarı manuel denemeyle aynı 1–1.000.000 aralığındadır; beğeni/takip miktarının önceki sınırları korunur. Eski hediye silah miktarları uyumluluk için kabul edilip gerçek silah sayısında sınırlanır.
- 30 Kasım bu teslimde @thecadyxd gerçek bağlantısı kullanıcı tarafından istendi. Kanıtlar qa/special-live-addition.json, qa/special-live-rotated.json, qa/special-live-focused.json içinde yalnız toplamlar olarak tutulur; sentetik/gerçek olaylar birleştirilmez. Bu, gelecekteki testte otomatik yayın hesabı açma yetkisi sayılmaz.

## 2 Aralık 2026 — Yedi silahın güncel sözleşmesi

Bu bölüm önceki beş/altı silah ve eski ilerleme eşiklerinin yerini alır.

- İlk beş kademe ve indeksleri korunur: Hava tabancası, Seri atar, M249, Çifte pompalı, Minigun. Kademe 5 Çift Minigun, kademe 6 Savaş Makinesi; toplam yedi aktif silah vardır.
- Kademe başına gerçek patlama maliyetleri 20 / 2.000 / 15.000 / 75.000 / 200.000 / 400.000; kümülatif eşikler 20 / 2.020 / 17.020 / 92.020 / 292.020 / 692.020. Artan XP, yinelenen olay ve yeni tur kuralları korunur.
- Yeni kademelerde atış aralıkları 0,024 / 0,012 sn ve tetik başına bilye sayısı 2 / 2. Çift Minigun iki soketi birlikte, Savaş Makinesi altı soketi [0,1], [2,3], [4,5] çiftleriyle dönüşümlü kullanır. Her çift tek Atış sesi üretir; ortak ses havuzu sekiz sestir.
- Yeni namlu Marker3D nesneleri gerçek dönen MuzzleSocket_i altında yerel identity dönüşümüyle kalır. Kök üstüne sabit bind-pose kopyası konmaz. _muzzle_markers() önbelleği ve muzzle_world_position(depth=0.85, index) dönen namlunun güncel projeksiyonunu kullanır. Geometri çocukları Geometry_* adlarını kullanır; pivot kontrollerinde yalnız ilgili Node3D önekleri sayılır.
- _model_tier eşleşmeden eski modelle ateş edilmez. İlk tık yalnız bir çift üretir; boşta/bloğunda/odak kaybında atış borcu taşınmaz. Normal 30/60/144 FPS akışında 12 ms hız korunur; uzun kare telafisi en çok üç çift/kare olur.
- Yeni bilyelerin hız/ömrü sırasıyla 130 m/sn–1,6 sn ve 160 m/sn–1,3 sn. Ortak havuz 256 ve fizik adımı temas sınırı 32 olarak kalır. Yeni tur eski bilyeleri, namlu önbelleğini ve çift sayacını temizler.
- Yedi aktif GLB dağıtıma dahil edilir; blaster-5.glb dışlama filtresinde kalamaz. Kullanımdan kaldırılan füze silahı kaynakları dışarıda kalır; özel eylem roketiyle karıştırılmaz.
- Dar otomatik regresyonlar tests/seven_weapon_check.gd ve tests/paired_weapon_check.gd içindedir. İlki kademe/dağıtım/mermi sınırlarını; ikincisi dönen çıkışları, üç çiftin ortak hedefini, kare hızını, odak ve tur temizliğini denetler. Tam kapı, paket ve gerçek oyun doğrulaması ayrıca ana teslim sorumlusundadır. 2 Aralık yerel sonuçları TECHNICAL-NOTES.md içinde ayrılır.

## 2 Aralık — Dokuz silah ve yoğun organik küme

Bu bölüm önceki yedi silah, 20.000 görünür balon ve ortak merkez hedefi notlarının yerini alır.

- İlk yedi silah korunur; indeks 7 Roketatar, indeks 8 Çift Roketatar. Tek roket varışında 10.000, ikili silahta her roket varışında 25.000 mantıksal balon patlar. Duvar arkasına hasar geçmez. RocketPool 16 roket/8 patlama ile sınırlıdır; eski füze kodu yeniden etkinleştirilmez.
- İlerleme maliyetleri 20 / 2.000 / 15.000 / 75.000 / 200.000 / 400.000 / 600.000 / 900.000. İlk beş nişan davranışı aynı; 5/6/8 indekslerindeki namlular aynı bakış konisi içinde ayrı hatlara atar. Kesirli hızlı atış yalnız 5/6 için geçerlidir; roketler 0,9/1,25 sn bekler.
- Mantıksal başlangıç/üst sınır 1.000.000, gerçek görünür çizim havuzu 500.000. Büyük kümeler tek MultiMesh GPU balon yüzeyiyle, küçük kümeler mevcut katı lateks ağı ve temaslı yaylarla çizilir. Her balon ayrı fizik gövdesi değildir. Orijinal 40.000 yerleşim kaydı korunur; kalan 960.000 konum düzensiz boyut, rastgele sapma ve organik dış hat ile çevrimdışı üretilir. Kaynak ve ayrışma kanıtı DENSE-BALLOONS-SOURCE.json içindedir.
- Başlangıç yükleme örtüsü altında tam küme hazırlanır. Oynarken büyük ekleme/yeniden tur sayacı hemen değiştirir, görünür balonlar merkezden 1,8 ms hedef bütçeli ve en fazla 2048 öğelik parçalarda büyür. Bu bütçe her donanım için mutlak kare süresi garantisi değildir. Patlatma/reset bekleyen büyümeyi doğru biçimde iptal eder.
- Büyük isabet sorguları 3B hücre yürüyüşü kullanır. Toplu roket hasarı kesin mantıksal miktarı bir kez uygular, en fazla 512 görünür deliği örnekler. Büyük azaltmanın eski kovaları kare başına 1024 öğeyle temizlenir; eski indisler doğrulanmadan hedef olamaz.
- İpler kullanıcının seçtiği 128 kapasiteli sunumda kalır. Yeni balon eylemlerinin örnekleri, sesleri ve parçaları sınırlıdır; yarım milyon merkez her eylemde taranmaz.
- 2 Aralık son kullanıcı izniyle yönetici önizlemesinden sonra genel GitHub yayını hazırlanabilir. Paket ve tam yayın kapısını ana teslim sorumlusu zamanlar. Yerel/sentetik kontrol gerçek LIVE hediyesi diye raporlanmaz.

- Son açılış tercihi pencereli tam ekrandır (MODE_FULLSCREEN, özel tam ekran değil). Proje ve yeni varsayılan aynı modu kullanır. Launcher kayıtlı pencere tercihini ilk native pencere oluşturulmadan önce CLI seçeneğine çevirir; ESC’de seçilen kompakt pencere tercihi de sonraki açılışta korunur. Mevcut kullanıcı bu oturumda açıkça borderless istediğinden yalnız pencere tercihi atomik güncellendi; ses, eylemler, hesap ve WIN korunur.
- İlk yedi atışta seçilmiş Mixkit temeli korunur. Yeni Roketatar sesleri özgün, sınırlı hava fırlatma/egzoz/darbe sentezidir; Atış ve Efekt kanalları ayrıdır.

## 2 Aralık — On silah, yerel hasar ve süreli yardımcılar

Bu bölüm önceki dokuz silah, yerden başlangıç ve doğal WIN sonrası düşük silaha dönme kararının yerini alır.

- Sıra: Hava tabancası / Seri atar / M249 / Çifte pompalı / İkili Çifte Pompalı / Minigun / Çift Minigun / Savaş Makinesi / Roketatar / Çift Roketatar. Eski 0–8 GLB dosyaları korunur; yeni blaster-dual-shotgun.glb factory indeks 4'e girer. Eski Minigun için sabit namlu indeksi 5'e taşınır; yeni ikili tüfek iki gerçek soketi kullanır.
- Tek pompalı 32 saçma/0,42 sn, ikili pompalı iki ayrı bakış hattında 32+32 saçma/0,32 sn kullanır. Savaş Makinesi altı namlunun her birinden üçer ayrı doğrultuda toplam 18 bilye/0,065 sn atar. Tüm bilye havuzu 384; bilye başına 32, toplam fizik adımı başına en fazla 64 temas ve 2 ms hedef iş bütçesi vardır. Son 2.000 görünür balonda gerçek temaslar kalan kümenin %2,5'i (en az bir) kadar karelere yayılır; tek karede kalan kümenin tamamı silinmez. Aynı mermi balonları delmeye devam eder, duvarı atlayamaz. İskelet, kamera, nişan ve tek süreç sözleşmesi korunur.
- Roketatar tek roketle 5.000 / 0,6 sn; ikili roketatar her roketle 7.500 / çift başına 0,5 sn kullanır. Sarmal uçuş ve gövde dönüşü görseldir; gerçek çarpışma doğrultusu korunur ve temasa yaklaşınca sarmal kapanır. Gerçek hasar yalnız temas noktasında bir kez uygulanır. Görsel havuz 20 roket / 8 patlamadır.
- Büyük küme 1.000.000 mantıksal / 500.000 görünen balonla, görünen örnek başına 2 mantıksal balon kullanır. Normal vurulan örnek yerinde tekrar oluşturulmaz. Patlatma eylemi mantıksal miktarı hemen düşürür; görsel delik aynı darbe bölgesinde kare başına en fazla 256 çıkarma ile açılır. Karşı taraftan gelişigüzel kuyruk balonları silinmez. Küçük taze kümeler bire birdir. Azalan küme tek merkezde toparlanır; eski merkez ve dış rezerv parçaları ayrı kümeler olarak kalamaz.
- Başlangıç ev yüksekliği 180 metredir. Doğal WIN sonrası silah seviyesi ve kalan ilerleme korunur; açık Baştan başlat eylemi en düşük silaha döner. WIN mevcut toplam 10 sn eve girişinden sonra bir yumuşak ses ve 100 parçalık merkez konfeti üretir; aynı kilitli durum tekrar ses/galibiyet üretmez.
- Yardımcı süresi varsayılan 30 sn, ESC'de 5–300 sn. Aynı gönderenin çağrısı mevcut yardımcısının süresini yeniler. Belli sürede biten yardımcı yalnız kendi yuvasından çıkar; profil/yuva başka kişiye kaymaz.
- Katalogdaki eş ID'ler ve aynı ad/coin/görsel grupları tek kartta birleşir: 905 gerçek ID, 870 kart. Alias ID'leri kaybolmaz; seçilen kartın bütün gerçek ID'leri aynı eyleme bir kez yönlendirilir. Birbirinden farklı görsel/fiyatlar birleştirilmez. Kullanıcının eski seçilmiş hediyeleri ve miktarları korunur. Yeni hediye ataması kullanıcı daha sonra seçene kadar uydurulmaz.
- Sekiz eylem korunur: Balon ekle / Balon patlat / Silah yükselt / Silah düşür / Yardımcı çağır / Hepsini patlat / Baştan başlat / WIN +1. Hediye seçimi, miktar, takip/beğeni, süre, ses, grafik ve WIN tercihleri aynı atomik şema 3 zarfında birbirini silmeden kaydedilir.
- @sloxy425 genel testi kullanıcı tarafından bu oturumda istendi. Gerçek bağlantı ve takip/beğeni kanıtları qa/requested-live-sloxy425.json ve qa/requested-live-scene-sloxy425.json içinde kimliksiz toplamlarla tutulur. Bu testlerde gerçek hediye gözlenmedi; sentetik hediye/roket kanıtları gerçek LIVE teslimi diye sunulmaz.

### Azalan kümede takılma düzeltmesi

- Bu son bölüm eski 6.000 eşikli temas/çizim davranışının yerini alır. Bağımsız CPU temas fiziği en fazla 256, ayrıntılı balon ve düğüm çizimi en fazla 512 görünür balonda kullanılır. Daha kalabalık kümeler aynı isabet merkezlerini ve hafif rüzgâr sunumunu korur. 6.000'e düşünce ağır fizik veya toplu yeniden yerleştirme açılmaz; son 256 görünür balonda tek merkezde toparlama yapılır.
- Küçük ve büyük kümelerin ışınları gerçek görünür merkezlerin korumalı sınır kutusuna kırpılır. Hareketli merkezlerle hem ince hücreler hem kaba patlama bölgeleri birlikte yenilenir. Düşük sayıdaki ayrıntılı çizimler yükleme örtüsünün arkasında hazırlanır.
- Evin hedefi sıfır balonda zemine iner. Bir veya daha fazla balon kalmışken yükseklik toleransı eve giriş geri sayımını başlatamaz; manuel WIN/Hepsini patlat eylemlerinin anlamı korunur. Normal ev hareketi alt adımlar ve sınırlı düşey hızla sürer.
- Önceki yalnız yoğun/sabit küme ölçümü son turdaki geçişin kanıtı sayılmaz. Teslim için qa/reproduce-fire-stalls-before.json/after.json içindeki gerçek 6.000 geçişi ve 70 balon senaryoları, late_round_check ve paketli karşılığı ayrıca kontrol edilir. Hazırlık/reset süresi gerçek atış süresinden ayrılır; kötü kareler rapordan atılmaz.

### Sayaç/görünür balon eşliği ve hareketli atış

- Normal roketler ve Balon patlat eylemi `queue_blast` ile miktarı ayırır. Miktar kabul edildiği anda sayaçtan düşülmez; gerçek GPU temsilcileri aynı adımda silindikçe `blast_applied` tek yetkili oyun sayacını ve silah ilerlemesini azaltır. Önce 596 yazıp büyük eski kümeyi göstermeye veya sıfırda kalan görüntüyü birden temizlemeye izin verilmez. Büyük kümede temsil ağırlığı en fazla ikidir; tamamlanmış/gelişmeyen kümede görünür sayı × ağırlık ile mantıksal sayı farkı en fazla birdir.
- Eski `pop_quantity` eşzamanlı yardımcı API'si yalnız dar test uyumluluğundadır; gerçek roket/hediye yolu yeni kuyruğu kullanır. İsabet miktarları kaybolmaz, çifte uygulanmaz ve reset eski kuyruğu temizler. Açık Hepsini patlat/WIN eylemleri kendi anlamını korur.
- Silah kademe maliyetleri artık 20 / 400 / 1.600 / 4.000 / 8.000 / 14.000 / 24.000 / 40.000 / 60.000; önceki 900.000'e uzanan eşikler geçersizdir. On model ve 32/64/18 mermili güçlü kademeler korunur.
- İlk hazırlıkta her model ayrı çizilip oyuncunun kalıcı silah önbelleğinde saklanır. Kademe değişiminde tekrar oluşturulmaz. Gizli modellerin işlem döngüleri kapalıdır. Küçük patlama parçacık havuzu 256, normal isabet görselleri fizik karesinde dört ile sınırlıdır; gerçek isabet hasarı bu görsel sınırla kesilmez.
- Harita altına düşüş aynı sahnede güvenli bahçe konumuna döner; sahne/oyun/yayın yeniden yüklenmez. Hediye bildirimi ilk kez gerçekten sunulduğunda kısa Efekt sesi çalar; aynı olay/yeniden çizim/portre indirmesi sesi tekrarlamaz.
- Son kullanıcı kaydı C:/Users/User/Videos/Ekran Kayıtları/Ekran Kaydı 2026-12-02 151155.mp4 ve 596 sayılı ekran görüntüsü bu kusurun kullanıcı kanıtıdır. Hareketli atışta ilk/kötü kareler rapordan atılmaz. Offline fragman kaydı gerçek zamanlı performans kanıtı değildir.

### Son patlayan bölgeden büyüme ve akıcı mermi sunumu

- Balon ekle eylemi son gerçek yok edilen bölgedeki boş konumları merkezden dışa ve her bantta aşağıdan yukarı doldurur. En çok 2048 yakın tarihli boş konum ve önbellekli sıralama tutulur; yarım milyon öğe her eylemde taranmaz. Boş küme eski kompakt merkezden başlar. Sıradan atış kendiliğinden balon doldurmaz.
- Taramalı/pompalı mermilerinin boş hava ilerlemesi yoğun isabet kuyruğundan bağımsızdır. Korunmuş balon sınır kutusu ve gerçek duvar taraması aşılmadan ilerler. Görsel konum yalnız doğrulanmış yol üzerinde aralanır; kısa izler gerçek yöne bakar. Yoğun temas içinde bekleyen mermi parlak sabit top olarak görünmez; gerçek delici hasar kuyruğu korunur.
- Kullanıcının 2 Aralık son yayın izni geçerlidir. Bu turdaki dar oyun değişiklikleri için tam release-gate/GPU, launcher entegrasyonu, paket ve GitHub/Render dağıtımı ana teslim sorumlusundadır; dar test sonucu yayımlandı diye raporlanmaz.
