'use strict';
(() => {
    const api = window.mngAPI;
    const speechEngine = window.MNGSpeechEngine?.createSpeechEngine({ bridge: {
        listVoices: data => call('speech-status',data), synthesize: data => call('speech-synthesize',data), cancel: () => call('speech-cancel') } });
    const $ = id => document.getElementById(id);
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
    const speechTestText = window.MNGSpeechPreviews?.spokenText || "Tik. Em. En. Ge. Geym lonçır'a hoş geldiniz. Canlı yayın sohbetini sesli okuyabilirim.";
    const covers = {'hapisten-kac':'hapisten-kac-v1','yaratik-arena':'yaratik-arena-v1','profile-contest':'profile-contest-v1',caahr:'caahr-v2',vs:'vs-v4',puanlama:'puanlama-v4',orbit:'orbit-v4','battle-game':'battle-game-v3','duck-hunt':'duck-hunt-v3','pony-life':'pony-life-v3','frog-river':'frog-river-v3','penalty-kick':'penalty-kick-v3','battle-royale':'battle-royale-v3','snow-war':'snow-war-v3','zombie-war':'zombie-war-v3','gelene-gecene':'gelene-gecene-v3','tightrope-balance':'tightrope-balance-v4','minecraft-snake-arena':'minecraft-yilan-cover-v2'};
    Object.assign(covers, {'ant-garden':'ant-garden','yukari-bak':'yukari-bak','lazer-kopru':'lazer-kopru','carrot-planet':'carrot-planet','korku-seansi':'korku-seansi','post-vs':'post-vs'});
    covers['profile-tournament'] = 'profile-tournament';
    covers['profile-arena'] = 'profile-arena';
    const gameDescriptions = {
        'profile-arena':'İki profili elle seç; 1/2 sohbet oyları ve seçili hediyeler ortak puan barını artırır. Süre sonunda yüksek puan kazanır.',
        'profile-tournament':'Profil Turnuvası’nda profilleri eşleştir; maçları, hediye barını, finali ve kalıcı şampiyonları ayrı yayın görünümlerinden yönet.',
        'oto-ihale':"Son çekiç vuruşunda araç kimin olacak?",
        'sivilce-savasi':"Süre dolmadan cildi temizle.",
        'paspas-ustasi':"Paspası kap, son lekeyi de sil.",
        'bolge-savasi':'İki kale, iki takım. İzleyiciler 1 veya 2 yazarak cepheye katılır. Rakibin savunmasını aş ve kaleyi ele geçir.',
        'ant-garden':'Karınca Bahçesi’nde meyveleri topla, büyü ve süreli yardımcılarla bahçeyi temizle. Yayın hesabı ve hediye eylemleri oyun içindeki B panelinden yönetilir.',
        'post-vs':'Gönderi VS’de iki gönderiyi seç; kazananı ücretsiz 1/2 sohbet oyları belirler. Hediye barı ayrıdır; hediye gönderen kimliği profil veya kullanıcı adına eşlenmez ve hediyeler kazananı belirlemez.',
        'korku-seansi':'Korku Seansı’nda sessizce çıkışı bul ve hayatta kal. Yaratıklar sese gelir; yayın etkileşimleri B panelinde ayarladığın eylemleri çalıştırır.',
        'carrot-planet':'HavuçGezegeni’nde havuçları topla, gezegeni temizle ve yayın etkileşimleriyle oyuna katıl. Eylem ve hediye ayarlarını oyun içindeki B panelinden düzenle.',
        'yukari-bak':'Yukarı Bak’ta 10 silahla balonları patlat, evi yere indir ve WIN kazan. Yayın etkileşimleri balon ekleyebilir veya patlatabilir; süreli yardımcılar atışlarına destek olur.',
        'lazer-kopru':'Lazer Köprü’de isimleri ve kalpleri elle yönet, lazer animasyonlarını ayrı kontrol penceresinden tetikle. LIVE bağlantısı gerektirmeyen 9:16 gösteri penceresini yayınına ekle.'
    };
    const gameVideoLinks = Object.freeze({
        'ring': 'https://www.youtube.com/watch?v=Il6t2jrBy1c',
        'fetih': 'https://youtu.be/v1PtHDv3VhM',
        'minecraft-snake-arena': 'https://youtu.be/VGlRZRKygBE',
        'hapisten-kac': 'https://youtu.be/hoiHgBzdCaY',
        'rezervuar-01': 'https://youtu.be/6r3JohVOK1s',
        'turkish-forza-05': 'https://youtu.be/MshEnYc17KA',
        'yaratik-arena': 'https://youtu.be/mpGIAy8botM',
        'profile-contest': 'https://youtu.be/gbYPvrMUFLI',
        'frog-river': 'https://youtu.be/-5BeMtF1cs4',
        'battle-royale': 'https://youtu.be/Uc967LtCw0Y',
        'profile-duel': 'https://youtu.be/9_hkpXMBTR0',
        'caahr': 'https://youtu.be/tY9ZFy-647Y',
    });
    const gameInstructions = {
        'profile-arena': {
            purpose:'Elle seçilen iki profil, sohbet oyları ve seçili hediyelerin ortak puanıyla yarışır.',
            steps: [
                ['Profil Arenası’nı yükle ve aç','Yükle ile tam masaüstü paketini kur, ardından Oyna’ya bas. Steam veya başka bir oyun kurulumu gerekmez.'],
                ['İki profili elle seç','Sol ve sağ profil düğmelerini kullan. Katılanlar, Daha önce katılanlar, Hediye atanlar ve Yazanlar sekmelerinden veya kullanıcı adıyla seç. KATIL mesajı otomatik sıraya veya maça eklemez.'],
                ['Süreyi ve hediyeleri ayarla','Ortak yayın hesabını kullan; 1/2 sohbet oyları ve seçili hediyeler aynı puanı artırır. Turu elle başlat; süre sonunda yüksek toplam kazanır.'],
                ['Yayın görünümlerini ekle','Profiller, ortak puan barı ve Kazananlar için hazır HTTPS bağlantılarını ayrı yayın kaynakları olarak ekle. Yerel önizleme ve Animasyonları dene pencereleri kontrol panelindedir.']
            ]
        },
        'profile-tournament': {
            purpose:'Profilleri turnuvada eşleştir; sohbet oylarıyla maçları ilerlet ve kalıcı şampiyonları takip et.',
            steps: [
                ['Profil Turnuvası’nı yükle ve aç','Yükle ile tek paketi kur, ardından Oyna’ya bas. Steam veya başka bir oyun kurulumu gerekmez.'],
                ['Katılımcıları ve maçı hazırla','Yayın hesabını seç; sohbetten katılan profilleri veya elle eklediğin profilleri sıraya al. Ayarlarını kontrol edip turnuvayı başlat.'],
                ['Yayın görünümlerini ekle','Turnuva, Hediye barı, Kazananlar, Şampiyonlar ve Kalıcı Şampiyonlar bağlantılarını ayrı tarayıcı kaynakları olarak kullan.'],
                ['Ayarlarını koru','Turnuva ayarları ve kalıcı şampiyonlar Profil Turnuvası’na ayrı kaydedilir.']
            ]
        },
        'oto-ihale': {
            "purpose": "53 otomobil ve 15 motosiklet arasından sıradaki aracı seç. İzleyiciler hediye, beğeni ve takiple kendi tekliflerini artırır. Süre dolduğunda en yüksek teklif aracı kazanır. Tüm tutarlar sanaldır, gerçek satış yapılmaz.",
            "steps": [
                [
                    "Oyunu aç",
                    "Yükle ile oyunu indir, sonra Oyna’ya bas. Çevrimdışı olarak da deneyebilirsin."
                ],
                [
                    "Aracı seç",
                    "B menüsünde araçları incele ve sıraya al. İhale süresini ayarla."
                ],
                [
                    "Teklifleri ayarla",
                    "Dokuz hediye hazır gelir. Her 250 beğeni ve takip 10.000 TL ekler. B menüsünden tutarları değiştirebilir ve teklifleri deneyebilirsin."
                ],
                [
                    "Yayına bağlan",
                    "B menüsünde yayın hesabını seçip Bağlan’a bas. Her izleyicinin teklifi ayrı birikir. En yüksek toplam kazanır."
                ]
            ],
            "controls": "B menü · P süreyi durdur veya sürdür · G galeri · O kapılar ve kaput · F farlar · Boşluk gaz"
        },
        'sivilce-savasi': {
            "purpose": "On farklı aletle gözenekleri temizle. İzleyiciler yeni sivilceler ekleyebilir, aletini yükseltebilir veya sana yardımcı olabilir.",
            "steps": [
                [
                    "Oyunu aç",
                    "Yükle ile paketi indir. Kurulum bitince Oyna’ya bas."
                ],
                [
                    "İlk turu dene",
                    "Fareyle aleti cilde yönlendir. Büyük sivilcelerde teması biraz daha sürdür. Sayacı sıfıra indir ve geri sayımı tamamla."
                ],
                [
                    "Hediyeleri ayarla",
                    "B menüsünde hediyeyi, eylemi ve miktarı seç. Ayarlarını kaydet."
                ],
                [
                    "Yayına bağlan",
                    "B menüsünde yayın hesabını seçip Bağlan’a bas. Launcher ile oyun aynı yayın bağlantısını kullanır."
                ]
            ],
            "controls": "B ile yayın ve eylem menüsünü açıp kapatabilirsin."
        },
        'paspas-ustasi': {
            "purpose": "Odayı temizlerken izleyicilerin yardımıyla paspasını güçlendir. Yeni kirler ve sürpriz engeller temizlik planını değiştirebilir.",
            "steps": [
                [
                    "Oyunu aç",
                    "Yükle ile paketi indir. Kurulum bitince Oyna’ya bas."
                ],
                [
                    "İlk turu dene",
                    "Paspası kirli yüzeyin üzerinde gezdir. Sağ tuşla kaldırıp yeni bir noktaya götür. Kir sayacını sıfırla."
                ],
                [
                    "Hediyeleri ayarla",
                    "B menüsünde hediyeyi, eylemi ve miktarı seç. Ayarlarını kaydet."
                ],
                [
                    "Yayına bağlan",
                    "B menüsünde yayın hesabını seçip Bağlan’a bas. Launcher ile oyun aynı yayın bağlantısını kullanır."
                ]
            ],
            "controls": "B ile yayın ve eylem menüsünü açıp kapatabilirsin."
        },
        'bolge-savasi': {
            purpose:'Yeşil ve kırmızı kaleler karşı karşıya. Cephede üstünlük kur ve rakip kaleyi düşür.',
            steps:[
                ['Cepheyi aç','Yükle ve ardından Oyna ile oyunu aç. B menüsündeki Eylem Denemesi ile çevrimdışı savaş başlatabilirsin.'],
                ['Yayına bağlan','Yayın doğrulandığında her takım 1.000 askerle başlar. Başlangıç sayısını Savaş ve WIN bölümünde değiştirebilirsin.'],
                ['Takviyeleri ayarla','1 yeşil, 2 kırmızı takımı destekler. Kale ve Eylemler bölümünde her takım için üç hediye hazır. Beğeni ve takip eylemlerini ayrıca seçebilirsin.'],
                ['Kaleyi kuşat','Rakip askerler bitince kuşatma başlar. Kale düşünce kazanan takıma bir zafer eklenir. Enter ile yeni turu başlat.']
            ],
            controls:'B ile menüyü aç. 1 ve 2 ile kaleleri, 3 ile cepheyi izle. E ile birim seç veya bırak. WASD ile hareket et, sol tıkla ateş et. Piyadede Shift koşar, Ctrl eğilir, Boşluk zıplar, R şarjör değiştirir. Tankta sağ tuş dürbünü açar.'
        },
        'ant-garden': {
            purpose:'Meyveleri topla, büyü ve yardımcılarla bahçeyi temizle.',
            steps:[
                ['Tek paketi kur','Yükle ile tam oyun paketini indir. Oyun ve gerekli TikMnG bileşenleri birlikte kurulur; ayrıca demo veya temel oyun indirilmez.'],
                ['Oyunu aç','Oyna ile Karınca Bahçesi’ni aç. Açılış dosyaları doğrulanır; oyun hazır olduğunda B panelini kullan.'],
                ['Yayın ve eylemler','Yayın hesabını Launcher’dan seç. Seçtiğin hesap oyunla paylaşılır; B panelinde hediye, beğeni ve takip eylemlerini ayarla. Ayarların sonraki açılışta korunur.'],
                ['Hediye görselini al','Hazır hediye görselini indir düğmesiyle PNG dosyasını kaydet ve yayın sahnene ekle.']
            ],
            controls:'B: yayın ve eylem paneli. 1/2: boyut kademesini azalt/artır. Diğer kontroller oyun içindeki menüde gösterilir.'
        },
        'post-vs': {
            purpose:'Seçilen iki gönderinin kazananını yalnız ücretsiz 1/2 sohbet oyları belirler. Hediye puanları bu karara katılmaz; beraberlikte iki gönderi de kalır.',
            steps: [
                ['Gönderi VS’yi yükle ve aç', 'Yükle ile paketi indir, ardından Oyna’ya bas. Steam veya başka bir oyun kurulumu gerekmez.'],
                ['Gönderileri ve profilleri elle seç', 'Kontrol panelinden iki gönderiyi ve gösterilecek profilleri seç. Hediye gönderen kimliği profil veya kullanıcı adına (username) eşlenmez; hediyeler profil seçmez ve sıraya katılımcı eklemez.'],
                ['Ücretsiz oylarla kazananı belirle', 'Yayın Hesabı bölümünden ortak TikTok bağlantısını kur. İzleyiciler sohbetten ücretsiz 1 veya 2 yazarak oy verir. Süre sonunda gönderi kazananını yalnız bu oylar belirler; beraberlikte iki gönderi de kalır.'],
                ['Hediye barını ayrı yönet', 'Hediyeler seçilen hediye türüne göre bağımsız hediye barında sayılır. Hediye gönderenin kimliği ve hediye puanları gönderinin oyuna veya kazananına etki etmez.'],
                ['Dört widget’ı yayına ekle', 'Profiller (profiles), Hediye barı (bar), Oylar (votes) ve Sıra (queue) bağlantılarını ayrı tarayıcı kaynakları olarak OBS veya LIVE Studio’ya ekle. Hediye barı ve oylar, profil seçilmeden de çalışır.']
            ]
        },
        'korku-seansi': {
            purpose:'Marketten kaç ve WIN kazan. Yaratıklar sese gelir; yayın etkileşimleri turu kolaylaştırabilir veya zorlaştırabilir.',
            join:'Yayın Hesabı bölümünde seçtiğin hesap oyunla paylaşılır. Hediyeler, Beğeni ve Takip ile Eylem Denemesi oyun içindeki B panelinden yönetilir.',
            start:'Önce Steam’den ücretsiz Last Call Market Demo (5603940) kur. Korku Seansı mod paketini yükle, Kurulumu kontrol et ve Oyna’ya bas. Hazır hediye PNG dosyasını Yayın Dosyaları bölümünden indir.',
            controls:'WASD: hareket. Fare: bakış. Shift: koş. P: tur sayacını başlat/durdur. V: mikrofonu aç/kapat. B: yayın ve eylem ayarları. Esc: oyun ayarları.'
        },
        'yukari-bak': {
            purpose:'Yukarı Bak’ta 10 silahla balonları patlat, evi yere indir ve WIN kazan. Yayın etkileşimleri balon ekleyebilir veya patlatabilir; süreli yardımcılar atışlarına destek olur.',
            join:'Yayın Hesabı bölümünden ortak TikTok bağlantısını kur. B panelinde balon ekleme, balon patlatma, silah yükseltme, süreli yardımcı, WIN ve baştan başlatma eylemlerini hediyelerle eşleştirip kaydet.',
            start:'Yukarı Bak’ı Yükle ile indir ve Oyna ile aç. Balonları vurarak evi indir; eve dönüş tamamlandığında WIN kaydedilir. Eylemleri B panelindeki Dene düğmeleriyle kontrol edebilirsin.',
            controls:'WASD: hareket. Fare: bakış; sol tık: ateş. Space: zıpla; çift Space: uçuşu aç/kapat. Uçuşta Space/Ctrl: yüksel/alçal. Shift: hızlan. B: yayın ve eylemler. Esc: ses, grafik, pencere ve yardımcı süresi ayarları.'
        },
        'lazer-kopru': {
            purpose:'Lazer Köprü’de isimleri ve kalpleri elle yönet, lazer animasyonlarını ayrı kontrol penceresinden tetikle. LIVE bağlantısı gerektirmeyen 9:16 gösteri penceresini yayına ekle.',
            steps: [
                ['Lazer Köprü’yü yükle ve aç', 'Yükle ile oyunu indir, ardından Oyna’ya bas. Ayrı kontrol penceresini ve 9:16 gösteri penceresini aç.'],
                ['İsimleri ve kalpleri elle yönet', 'Katılımcı isimlerini ve kalplerini kontrol penceresinden elle düzenle. Bu oyun LIVE bağlantısı kullanmaz; yayın hesabına bağlanman gerekmez.'],
                ['Lazer animasyonlarını yönet', 'Kontrol penceresindeki lazer eylemlerini kullan; sonucu ayrı gösteri penceresinden takip et.'],
                ['Gösteri penceresini yayına ekle', 'OBS veya LIVE Studio’da 9:16 gösteri penceresini yakala. İsim, kalp ve lazer kontrolleri için ayrı kontrol penceresini kullan.']
            ]
        },
        'carrot-planet': {
            purpose:'Gezegendeki havuçları topla. Yayın etkileşimleri, B panelinde kaydettiğin eylemleri çalıştırır.',
            start:'Önce Steam’den ücretsiz Carrot Planet Demo (5533940) kur. HavuçGezegeni mod paketini yükle, Kurulumu kontrol et ve Oyna’ya bas. Yayın Hesabı bölümünde seçtiğin hesap oyunla paylaşılır.',
            controls:'Oyunun kendi hareket ve toplama kontrollerini kullan. B: yayın ve eylem ayarları. Esc: oyun ayarları.'
        },
        ring: {
            steps: [
                ['Ring’i kur ve yayına bağlan', 'Önce Steam’den ücretsiz Online Boxing 3D Demo (4793540) oyununu kur. Ring paketini yükleyip Oyna’ya bas. Yayın Hesabı bölümündeki ortak bağlantı kullanılır. Sohbete “Katıl”, “katıl”, “KATIL” veya “KATİL” yazan yeni izleyici 0 FPS ile sıraya girer; tekrar katılım puan vermez.'],
                ['FPS puanını ve sırayı takip et', 'Takip bir kez 5 FPS verir. Her 100 beğeni 1 FPS, hediyenin coin değeri kadar da FPS eklenir. FPS oyun içi sıra puanıdır; görüntünün kare hızı değildir. Yüksek puan öne geçer, eşitlikte önce katılan öndedir.'],
                ['Beğeniyle yumruk at', 'Varsayılan beğeni modunda her 100 beğeni 2 yumruk verir. Yalnız aktif boksörlerin beğenileri, gongdan sonra yumruk oluşturur; bekleme sırasındakiler maça vuramaz.'],
                ['Hediyeleri ve hasarı ayarla', 'Hediye modunda mavi köşenin varsayılanı Gül (5655), kırmızı köşenin TikTok (5269) hediyesidir. B menüsünden hediyeleri ve hasarı değiştirebilirsin. Kombo hediyeler tek tek yumruk olarak işlenir.'],
                ['P ile maçı yönet', 'İki boksör hazırken P geri sayımı başlatır. Devam eden maçta yeniden P, iki boksörü çıkarıp sıradan yeni bir çift alır. Normal nakavtta kazanan ringde kalır ve sıradaki rakip gelir; yeni maç yine P ile başlar.'],
                ['Yayın görünümünü düzenle', 'B ayarları açar. Üç widget bağlantısını yayın sahnene ekleyebilirsin. OBS Oyun Yakalama, portreler, can barları, sıra ve sonuç dahil bütün oyun HUD’unu alır. Oyun listesinin boyutunu değiştirebilir ve konumunu sıfırlayabilirsin.']
            ]
        },
        fetih: {
            steps: [
                ['Fetih’i yükle ve aç', 'Yükle ile Fetih’i indir, ardından Oyna’ya bas. Güncellemeden sonraki ilk açılışta kısa bir füze tanıtımı gösterilir. Videoyu geç düğmesiyle doğrudan haritaya geçebilirsin.'],
                ['Yayın hesabını bağla', 'TikTok kullanıcı adını Yayın Hesabı bölümüne yaz ve bağlantı durumunu kontrol et. LIVE Studio’ya FETİH penceresini ekle. Oyun üst menüsündeki İhlal riskini azaltma rehberinde yayın düzeni, video ayarları ve sessiz örnek klip bulunur. İzleyici dilekleri örneğini buradan veya oyunun üst menüsünden açabilirsin.'],
                ['İzleyicileri sohbete davet et', 'Sohbete “katıl” veya “!katıl” yazan izleyici tur başına bir kez 50 ücretsiz askerle sol listeye girer. Tekrar yazmak takviye vermez. Yayıncı olarak orduyu boş bir bölgeye sürükle.'],
                ['Eylemleri ayarla ve dene', 'B ile eylemleri aç. Hediye eşleşmelerini, beğeni ve takip ödüllerini buradan ayarla. Varsayılan füze hediyesi Balina Dalışı. Haritada test et ile bir eşleşmeyi geçici turda dene.'],
                ['Savaşı ve kamerayı yönet', 'İlk geçerli saldırı emrin savaşı başlatır. İzleyici sohbete “saldır” yazınca isteği sol listede görünür. H basılıyken 3×, bırakınca 1× hız uygulanır. Ok tuşları kamerayı, T yalnızca harita görünümünü kontrol eder.'],
                ['Turu bitir ve sıralamayı göster', 'Savaşı bitir ile en çok askeri kalan orduyu, eşitlikte en fazla bölgesi olanı kazanan ilan et. Harita temizlenir ve yerleştirilmemiş ordular listede kalır. Ülke Liderleri veya Ordu Sıralaması bağlantısını tarayıcı kaynağı olarak ekle.']
            ]
        },
        'hapisten-kac': {
            purpose:'Duvarları kaz, son duvara ulaş ve on saniyelik kaçışı tamamla. İzleyicilerin hediyeleri kazıyı destekleyebilir veya duvarları yeniden örebilir.',
            join:'Yayına Bağlan ile hesabını seç. B panelinde hediye, takip ve beğeni eylemlerini düzenleyip kaydet.',
            start:'Steam’den ücretsiz Punch Your Way Out Demo kurulu olmalı. Oyna ile aç; yeni oyun veya kaldığın yerden devam et seçeneğini kullan.',
            controls:'WASD: hareket. Fare: bakış ve vuruş. E basılı: eldeki alete bakmadan vakum; bırakınca önceki alete dön. B: yayın ve eylemler. Esc: kaydet ve çık.'
        },
        'profile-duel': {
            purpose:'İki profil Gül ve TikTok hediyesiyle yarışır. Süre sonunda kazanan kalır, kaybedenin yerine yeni rakip seçilir.',
            join:'TikTok yayınına ortak bağlantıyla bağlan. Sol profile yalnızca Gül, sağ profile yalnızca TikTok hediyesi coin değeri kadar puan verir. Diğer hediyeler puan vermez.',
            start:'Fotoğraflara bas; hediye atanlar, yazanlar ve beğenenler arasından sol ve sağ profilleri seç. Tur süresini ayarla ve Yarışı başlat düğmesine bas. Kazanan sonraki turda solda kalır.',
            controls:'Duraklat ve Devam et turu kontrol eder. Sonraki rakip kazananı korur. Widget bağlantısını aynı bilgisayardaki yayın programına ekle; klavye kısayolu yoktur.'
        },
        'yaratik-arena': {
            purpose:'İzleyicilerin gönderdiği yaratık, Boss ve Big Boss dalgalarına karşı hayatta kal. Öldürdüğün yaratıkları vakumla toplayarak silahını yükselt.',
            join:'B panelinden yayın hesabını ve hediye eylemlerini ayarla. Varsayılan olarak kişi başına her 100 beğeni ve ilk takip 5 yaratık gönderir.',
            start:'Önce Steam’den Demoyu İndir ile ücretsiz Can ’Em All Demo oyununu kur. TikMnG mod paketini yükle, Kurulumu kontrol et ve Oyna seç. İlk açılışta oyun dosyaları hazırlanırken bekle.',
            controls:'WASD: hareket. Fare: bakış; sol tık: saldırı / vakum. E: vakumu seç. Space: zıpla; havada ikinci Space: baktığın yöne atıl. Ctrl basılı: eğil. P: otomatik oyun. B: yayın, eylemler ve ayarlar. Esc: duraklat.'
        },
        'profile-contest':{
            purpose:'Seçtiğin iki, üç veya dört profil, yorum ve hediyelerle puan toplar. Süre sonunda en yüksek puanlı profil kazanır.',
            join:'Her izleyici önce sohbetten 1, 2, 3 veya 4 yazarak dolu bir çerçeveyi seçer. Sonraki tüm hediyeleri kendi son tercihine coin değeri ve adet kadar puan verir.',
            start:'Çerçevelere basıp yorum yapan, beğenen veya hediye gönderen izleyicilerden farklı kişiler seç. En az iki kişiyle başlayabilir, süreyi istediğin zaman değiştirebilirsin.',
            controls:'Başlat, Durdur ve Yeni tur oyun panelindedir. Süre ve kısayol ayarlardan seçilir. Widget bağlantısını kopyalayıp yayın programına ekle.'
        },
        caahr: {
            purpose:'Sesinle veya klavyeyle arabayı sür; engelleri aşıp parkurun hedef mesafesine ulaş.',
            join:'İzleyiciler hediye, beğeni ve takip için atadığın destek veya ceza eylemleriyle sürüşe katılır.',
            start:'Steam CAAAHR! Demo ve TikMnG eklentisini kur. Oyna ile aç; haritayı seçip Seçili haritaya gir düğmesine bas.',
            controls:'B: ayarlar ve mikrofon. O: sesle sürüş / WASD değiştir. Klavye modunda W/S: ileri/geri, A/D: direksiyon. Space: zıplama eylemi.'
        },
        'battle-royale': {
            purpose:'Uçaktan inen izleyici savaşçıları, daralan güvenli alanda son kişi kalmak için mücadele eder. Son 12 metrede çember her 10 saniyede 1 metre küçülerek 5 cm çapına iner.',
            join:'B panelindeki Yayın ve Eylemler ayarlarını kontrol et. Takip, beğeni eşiği ve oyuncu ekleme hediyeleri katılımcı oluşturur. Varsayılan sınır 300 kişidir; ayarlardan değiştirilebilir.',
            start:'Oyna ile aç; lobide katılımcıları topla. P: turu başlat; varsayılan lobi geri sayımı 10 saniyedir, B panelinden ayarlanır.',
            controls:'B: ayarlar. M: harita. Tab: bakış açısı. WASD: hareket, fare: bakış; Space: zıpla, çift Space: uçuş. Sol Shift: koş; uçuşta Space/Ctrl: yüksel/alçal. Nişangâh katılımcının üzerindeyken E: üçüncü şahıs takip; tekrar E: serbest kamera. Hedef ölünce takip güvenle kapanır.'
        },
        'snow-war': {
            purpose:'İzleyici savaşçıları kartoplarıyla rakiplerini eler; arenada son kalan kazanır.',
            join:'B panelinden Yayın ve Eylemler ayarlarını seç. Takip, beğeni eşiği veya oyuncu ekleme hediyeleri savaşçı ekler; katılım savaşı başlatmaz.',
            start:'Oyna ile aç. Her tur lobide P tuşuna bas; 10 saniyelik geri sayımdan sonra savaş başlar. Tur bitince yeni tur için yeniden P gerekir.',
            controls:'B: ayarlar. Tab: bakış açısı. WASD: hareket, fare: bakış; Space: zıpla, çift Space: uçuş. Sol Shift: koş; uçuşta Space/Ctrl: yüksel/alçal. Nişangâh katılımcının üzerindeyken E: üçüncü şahıs takip; tekrar E: serbest kamera. Hedef ölünce takip güvenle kapanır.'
        },
        vs: {
            purpose:'İki profili canlı skorla yarıştır; süre bittiğinde daha çok puan toplayan taraf kazanır.',
            join:'Sol ve sağ profilleri seç; izleyicileri taraflara ata ve her tarafın hediye kutularını eşleştir. Atanan izleyicilerin hediyeleri o tarafa puan ekler.',
            start:'Oyna ile aç. Profilleri ve süreyi belirledikten sonra oyun içindeki BAŞLAT düğmesine tıkla; hediye puanları tur başladıktan sonra sayılır.',
            controls:'Fareyle profil ve taraf seç. Hediye kutuları: elle puan ekle; Değiştir: hediye eşleştir. Duraklat / Devam: süreyi yönet. Tur başlatma için klavye kısayolu yoktur.'
        },
        puanlama: {
            purpose:'Seçilen izleyicinin profilini sohbet oylarıyla puanla; ortalamaları ve sıralamayı takip et.',
            join:'Yorum, takip, beğeni ve hediyeler izleyici listesine yansır. Oylama sırasında izleyiciler sohbete yalnızca 0 ile 10 arasında bir sayı yazar.',
            start:'Oyna ile aç. Sağdaki izleyicide Göster seç; süreyi belirleyip OYLAMAYI BAŞLAT düğmesine tıkla.',
            controls:'Fareyle Göster: puanlanacak profili seç. OYLAMAYI BAŞLAT: oylamayı aç. Listedeki sil düğmesi: kaydı kaldır. Widget ekranındaki T yalnızca örnek oy balonu testidir.'
        },
        orbit: {
            purpose:'Profil küreleri büyüyüp küçük rakiplerini yutar; turun sonunda en güçlü profil olmaya çalışır.',
            join:'Takip, hediye veya ayarlanan beğeni eşiği ile profil arenaya girer. Sonraki etkileşimler kütle ve özel güç sağlar.',
            start:'Oyna ile aç; yayın bağlantısını kurup Oyuna Başla düğmesine tıkla. Tur süresini ve hediye eşleşmelerini oyun ayarlarından seç.',
            controls:'Profile tıkla: seç ve kamerayla takip et. Sol tuşla sürükle: kamerayı taşı; tekerlek: yakınlaştır/uzaklaştır. P: seçili profilin fotoğrafını sansürle. Duraklat, Yeniden Başlat ve Turu Bitir düğmeleri turu yönetir.'
        },
        'crowd-control': {
            purpose:'Arenada düşmanlardan kaç, ateş ederek dalgaları ve boss karşılaşmalarını aş.',
            join:'İzleyiciler hediye, takip ve ayarlanan beğeni eşiğiyle düşman, destek veya özel olay gönderir; yayıncının karakterini etkiler.',
            start:'Oyna ile aç. Yayına Bağlan sonrasında OYUNA BAŞLA seç; yerel deneme için Test / Çevrimdışı Başla kullanılabilir.',
            controls:'WASD veya ok tuşları: hareket. Fare: nişan; sol tuşa basılı tut: ateş. Yeniden Başla düğmesi: yeni deneme.'
        },
        'battle-game': {
            purpose:'İzleyicilerin orduları savaşır; süre bittiğinde en çok yaşayan askeri olan ordu turu kazanır.',
            join:'İzleyicilerin eşleşen hediyeleri kendi adlarına asker ekler. Harita başlangıçta boştur; asker sayısı hediye kurallarından ayarlanır.',
            start:'Oyna ile aç; hediye kurallarını seçip askerleri topla. Tur süresini ayarla ve Başlat düğmesine tıkla; Duraklat ve Yeniden düğmeleri süreyi yönetir.',
            controls:'WASD: hareket, Shift: hızlan; serbest kamerada Space/C: yüksel/alçal. Fareyle bak; E: nişangâhtaki askere gir/çık. Askerde sol tık veya F: saldır, Space: zıpla, V: bakış açısı. Serbestken sol tıkla askeri tut/bırak; tekerlek mesafeyi ayarlar.'
        },
        'gelene-gecene': {
            purpose:'Unturned haritasında hayatta kalırken izleyicilerin gönderdiği yaratık ve destek eylemleriyle mücadele et.',
            join:'Mod menüsünde TikTok yayınını bağla; izleyici hediyeleri, beğeni ve takipler eşleştirilen yaratık veya destek eylemlerini tetikler.',
            start:'Steam üzerinden Unturned ve TikMnG modunu kur. Oyna ile aç; mod menüsünde haritayı seçip OYUNA BASLA düğmesine tıkla.',
            controls:'F1 veya Esc: mod menüsü. B: silah paneli. Tab: birinci/üçüncü şahıs. Sol Ctrl basılı: eğil. Caps Lock basılı ve fare: serbest bakış. T: taktik silah eklentileri. Hareket ve ateş için Unturned Kontroller ayarındaki atamalar geçerlidir.'
        },
        'duck-hunt': {
            purpose:'Karnaval poligonunda hareketli ördekleri vur; süre veya hedef skoru tamamla.',
            join:'İzleyiciler katılım ayarına göre beğeni, takip, hediye veya yorumla ördek olarak görünür. Hediye eşleşmeleri hedefleri ve silah etkilerini değiştirir.',
            start:'Oyna ile aç; lobide OYUNA BAŞLA düğmesine tıkla. Tur süresini veya hedef skoru ayarlardan belirle.',
            controls:'Fare: nişan; sol tık: ateş. R: şarjör doldur. P: turu duraklat/devam et. Esc: açık panelleri kapat. Yeniden Başlat düğmesi: yeni tur.'
        },
        'pony-life': {
            purpose:'Atını bitiş çizgisine ulaştır; yayıncı kendi atını mini oyunda isabet sağlayarak ilerletir.',
            join:'Açık olan katılım seçeneklerine göre hediye, takip veya beğeni eşiğiyle izleyicinin atı piste girer; etkileşimler hız kazandırır.',
            start:'Oyna ile aç; lobide varsayılan T tuşuna veya Yarışı başlat düğmesine bas. Başlatma tuşu ayarlardan değiştirilebilir; yarış sırasında aynı komut yarışı bitirir, sonuçta yeni lobi açar.',
            controls:'Mini oyun rampasında sol tuşla sürükleyip bırak: topu hedef deliklere at; isabet kendi atını ilerletir. Atı seçip P: katılımcıyı çıkar. Sağ tuşla sürükle: kamera; tekerlek: yakınlaştır/uzaklaştır.'
        },
        'frog-river': {
            purpose:'Yayıncının kurbağasını nilüferlerden ilerletip hedef yaprak sayısına ulaştır.',
            join:'İzleyiciler ayrı kurbağa oluşturmaz; takip, beğeni eşiği ve eşleşen hediyeler yayıncının ilerlemesine destek veya ceza uygular.',
            start:'Oyna ile aç; karakterini seç ve yayın bağlantısını kur. Oyuna gir düğmesine tıkla; yerel deneme için Bağlanmadan dene seçilebilir.',
            controls:'WASD: zıplama yönü. Space: zıpla; basılı tutarak zıplamayı sürdür. Duraklat düğmesi: dur/devam et. Yeni yolculuk: ilerlemeyi sıfırla.'
        },
        'penalty-kick': {
            purpose:'Penaltı ve frikiklerde gol at; kaleci modunda şutları kurtarıp canlı skoru belirle.',
            join:'İzleyici hediyeleri eşleşen takım, oyuncu, kaleci ve saha eylemlerini tetikler; yayıncı şutu veya kaleciyi kontrol eder.',
            start:'Oyna ile aç; yayın bağlantısından sonra OYUNA GİR düğmesini seç. Şutör veya kaleci modunu oyun ayarlarından değiştir.',
            controls:'Şutörde sol tuşla sürükle: yön, güç ve falso; bırak: şut. Kaleci modunda sol tuş basılıyken fareyi hareket ettir. WASD veya oklar: kamera konumu; tekerlek: yakınlaştırma. Space: hızlı test şutu.'
        },
        'tightrope-balance': {
            purpose:'İpte hedefe yürürken sağ ve sol ağırlıkları dengele; düşmeden karşıya ulaş.',
            join:'İzleyiciler hediyelerle sağ/sol kavanozlara ağırlık ve diğer eşleşen etkileri gönderir; beğeni ve takip ayarları ilerlemeyi etkiler.',
            start:'Oyna ile aç; 3D OYUNA BAŞLA düğmesine tıkla. Hedef mesafesini ve hediye ağırlıklarını ayarlardan belirle.',
            controls:'Space, W veya yukarı ok basılı: yürü; bırak: dur. Sol/Sağ Ses düğmeleri ve mikrofonla denge desteği ver. E veya C ya da sağ tık: kamerayı yayıncıya döndür.'
        },
        'zombie-war': {
            purpose:'Minecraft haritasında izleyici etkileşimlerinin oluşturduğu yaratıkları alt edip hayatta kal.',
            join:'B panelinden yayını ve hediye/beğeni/takip eylemlerini bağla. İzleyiciler yaratık, destek, silah veya özel etki gönderir.',
            start:'Oyna ile haritayı aç; başlangıç silahı Glock 17 olur. B panelinde Harita Galerisi ve Eylemler ayarlarını seç; yaratıklar atanmış etkileşim veya düşman testinden gelir.',
            controls:'WASD: hareket; Space: zıpla, sol Shift: koş, sol Ctrl: eğil. Fare: bakış. B: ayarlar, harita ve silah galerisi. P: sesli ateşi aç/kapat; açıkken nişan alıp mikrofonla ateş et, sol fare ateşi devre dışıdır. Kapalıyken sol fareyle ateş et; boş şarjör otomatik doldurulur.'
        },
        'minecraft-snake-arena': {
            purpose:'Yem ve kütle toplayarak yılanını büyüt; savaşta rakip yılanları yiyip son kalan ol.',
            join:'B panelindeki Yayın, Katılım ve Eylemler ayarlarını seç. İzleyiciler takip, beğeni eşiği veya hediyelerle katılır. Yayıncı Tab ile 300 kütlelik kendi yılanını alır.',
            start:'Oyna ile arenayı aç. Tab yayıncı olarak katılmayı sağlar; savaşı başlatmak için O tuşuna bas. Savaş 10 saniyelik geri sayımdan sonra başlar.',
            controls:'WASD: kendi yılanını yönlendir. Kendi yılanını izlerken her sağ tık: +10 kütle. B: panel. Yılana veya listedeki takibe tıkla: seç/izle; P: seçili yılanı kaldır. F: merkez ve üstten görünüm. Tekerlek: yakınlaştırma; sürükle: kamera.'
        },
        'turkish-forza-05': {
            purpose:'Tsukuba pistinde Murat 131, Tofaş Şahin ve daha hızlı yarış araçlarıyla canlı yayın katılımcılarını yarıştır.',
            join:'Yayın bağlantısını launcher yönetir. Takip, beğeni ve coin değerli hediyeler katılım veya hız ilerlemesi sağlar; aynı canlı olay kimliği ikinci kez uygulanmaz.',
            start:'Normal açılış Tsukuba pistinde serbest kamera ve boş grid ile bekler. Katılımcıları hazırladıktan sonra P tuşuna basınca manuel üç saniyelik geri sayım başlar.',
            controls:'B: yayın, eylem ve yarış ayarları. P: geri sayımı başlat. M: pist haritası; işaretçiye tıkla: katılımcıyı izle. E: nişangâhtaki aracı izle; Space: serbest kameraya dön.'
        }
    };
    const state = { view:'games', game:null, data:null, search:'', filter:'all', category:'all', mediaSearch:'', mediaCategory:'', mediaPage:0, progress:new Map(), voiceProgress:new Map(), media:null, mediaDuration:0, gifts:[], voices:[], queue:[], speaking:false, speechGeneration:0, activeSpeech:null, speechDraft:null, sourceDraft:null, lastUsers:new Map(), widgetInfo:null };
    const newGames = new Set(['oto-ihale','sivilce-savasi','paspas-ustasi','bolge-savasi','ant-garden','ring','fetih','hapisten-kac','yaratik-arena','turkish-forza-05','yukari-bak','lazer-kopru','carrot-planet','korku-seansi','post-vs']);
    newGames.add('profile-tournament');
    newGames.add('profile-arena');
    const installRequests = new Set();
    const gameBusy = id => installRequests.has(id) || state.progress.has(id);
    const labels = { games:'Oyunlar', widgets:'Widget’lar', media:'Video Stüdyosu', sounds:'Ses Efektleri', speech:'Sesli Yorumlar', downloads:'İndirmeler', settings:'Ayarlar',entryvideos:'Özel Giriş Videoları' };
    const entryVideosUI=window.TikMnGEntryVideos.create({call,icon,esc,notify,giftMarkup,chooseGift:()=>openGiftPicker('entry'),onSaved:async data=>{state.data=data;if(state.view==='entryvideos')render();}});
    let soundPreview = null;
    let remoteVideoPreview = null;
    let mediaSearchTimer = null;
    const mediaMarkup = new WeakMap();
    function updateMarkup(node,html){if(!node||mediaMarkup.get(node)===html)return false;node.innerHTML=html;mediaMarkup.set(node,html);return true;}
    function mediaCatalog(kind){
        const published=(state.data.remoteMedia||[]).filter(item=>kind==='audio'?mediaKind(item)==='audio':['video','image'].includes(mediaKind(item)));
        const filenames=new Set(published.map(item=>{try{return new URL(item.url).pathname.split('/').pop();}catch{return '';}}));
        const own=libraryAssets().filter(item=>(kind==='audio'?mediaKind(item)==='audio':['video','image'].includes(mediaKind(item)))&&!filenames.has(item.filename));
        return [...own,...published.map(item=>({...item,published:true}))];
    }
    function stopRemoteVideo(){if(remoteVideoPreview){remoteVideoPreview.pause();remoteVideoPreview.currentTime=0;remoteVideoPreview=null;}}
    async function previewRemoteSound(id,button){
        if(soundPreview?.id==='remote:'+id){stopSoundPreview();return;}
        stopRemoteVideo();stopSoundPreview();const item=(state.data.remoteMedia||[]).find(item=>item.id===id&&mediaKind(item)==='audio');if(!item)return;
        const audio=new Audio(item.url);soundPreview={id:'remote:'+id,audio,button};audio.volume=.8;
        audio.onended=()=>{if(soundPreview?.audio===audio)stopSoundPreview();};audio.onerror=()=>{if(soundPreview?.audio===audio){stopSoundPreview();notify('Ses ön izlemesi açılamadı. Bağlantıyı kontrol edin.',true);}};
        button.innerHTML=icon('square');button.setAttribute('aria-pressed','true');window.lucide?.createIcons();
        try{await audio.play();}catch(error){if(soundPreview?.audio===audio){stopSoundPreview();throw error;}}
    }
    function stopSoundPreview(){if(!soundPreview)return;const previous=soundPreview;soundPreview=null;previous.frame?.remove();if(previous.audio){previous.audio.onended=null;previous.audio.onerror=null;previous.audio.pause();previous.audio.removeAttribute('src');previous.audio.load();}if(previous.button.isConnected){previous.button.innerHTML=icon('play');previous.button.setAttribute('aria-pressed','false');window.lucide?.createIcons();}}
    function soundStarters(){return `<section class="sound-starters"><div class="band-heading"><h2>Başlangıç Sesleri</h2><span>TikMnG · ${(state.data.soundEffects||[]).length} efekt</span></div><div class="starter-sound-list">${(state.data.soundEffects||[]).map(item=>`<article class="asset-sound-row"><button class="workspace-icon" data-builtin-preview="${esc(item.id)}" aria-pressed="false" title="Sesi dinle / durdur" aria-label="${esc(item.title)} sesini dinle">${icon('play')}</button><div><strong>${esc(item.title)}</strong><small>${esc(item.category)}</small></div><button class="workspace-button" data-sound-add="${esc(item.id)}">${icon('plus')} Ekle</button></article>`).join('')}</div></section>`;}
    async function previewBuiltin(id,button){
        if(soundPreview?.id==='builtin:'+id){stopSoundPreview();return;}
        stopSoundPreview();const sound=(state.data.soundEffects||[]).find(item=>item.id===id);if(!sound||!/^[a-z0-9-]+\.wav$/.test(sound.file))return;
        const audio=new Audio('assets/sound-effects/'+sound.file);soundPreview={id:'builtin:'+id,audio,button};audio.volume=.8;
        audio.onended=()=>{if(soundPreview?.audio===audio)stopSoundPreview();};audio.onerror=()=>{if(soundPreview?.audio===audio){stopSoundPreview();notify('Ses örneği açılamadı.',true);}};
        button.innerHTML=icon('square');button.setAttribute('aria-pressed','true');window.lucide?.createIcons();
        try{await audio.play();}catch(error){if(soundPreview?.audio===audio){stopSoundPreview();throw error;}}
    }
    function previewSound(id,button){
        if(soundPreview?.id===id){stopSoundPreview();return;}
        stopSoundPreview();const item=[...(state.data.audioLibrary||[]),...state.data.media].find(item=>item.id===id&&item.kind==='audio');if(!item)return;
        const frame=document.createElement('iframe'),url=new URL(mediaPreviewUrl(item,'hover'));url.searchParams.set('once','1');
        frame.src=url.href;frame.allow='autoplay';frame.title=item.title+' ses ön izlemesi';frame.className='sound-preview-frame';frame.hidden=true;
        $('workspaceRoot').append(frame);soundPreview={id,frame,button};button.innerHTML=icon('square');button.setAttribute('aria-pressed','true');window.lucide?.createIcons();
    }
    const mb = bytes => bytes ? `${(bytes / 1048576).toFixed(1)} MB` : 'Boyut bekleniyor';
    const libraryAssets = () => state.data.mediaAssets || state.data.audioLibrary || [];
    function mediaKind(item){
        if(['video','audio','image'].includes(item.kind))return item.kind;
        try{const pathname=new URL(item.url).pathname.toLowerCase(),extension=pathname.slice(pathname.lastIndexOf('.'));return({'.mp3':'audio','.wav':'audio','.ogg':'audio','.gif':'image','.png':'image','.jpg':'image','.jpeg':'image','.webp':'image','.mp4':'video','.webm':'video'})[extension]||'video';}catch{return '';}
    }
    const mediaInView = item => state.game?Boolean(mediaKind(item)):state.view==='sounds'?mediaKind(item)==='audio':['video','image'].includes(mediaKind(item));
    const mediaKinds = () => state.game?[['','Tümü'],['video','Videolar'],['audio','Sesler'],['image','GIF / Görseller']]:state.view==='sounds'?[['audio','Sesler']]:[['','Tümü'],['video','Videolar'],['image','GIF / Görseller']];
    function mediaCategories(){
        const kind=state.view==='sounds'&&!state.game?'audio':state.mediaKind||'';
        const entries=[...libraryAssets(),...(state.data.media||[]).filter(item=>(item.gameId||'')===(state.game||'')),...(state.data.remoteMedia||[])];
        return [...new Set(entries.filter(mediaInView).filter(item=>!kind||mediaKind(item)===kind).map(item=>item.category||'Genel'))].sort((a,b)=>a.localeCompare(b,'tr'));
    }
    function renderMediaCategories(){
        const categories=mediaCategories();if(state.mediaCategory&&!categories.includes(state.mediaCategory))state.mediaCategory='';
        updateMarkup($('mediaCategoryTabs'),['',...categories].map(category=>`<button role="tab" aria-selected="${state.mediaCategory===category}" data-media-category="${esc(category)}">${esc(category||'Tümü')}</button>`).join(''));
    }
    const broadcastURL = item => Object.hasOwn(item||{},'broadcastUrl') ? item.broadcastUrl : item?.overlayUrl||'';
    const scrollWorkspaceTop=()=>{$('workspaceBody')?.closest('.main')?.scrollTo(0,0);};
    function notify(text, error=false) { const node=$('workspaceNotice'); node.textContent=text; node.classList.toggle('error',error); node.hidden=false; clearTimeout(notify.timer); notify.timer=setTimeout(()=>{node.hidden=true;},6000); }
    async function call(action,data) { const result=await api.workspace(action,data); if(result?.error) throw Object.assign(new Error(result.error),{code:result.code}); return result; }
    let catalogRefresh=null,catalogRefreshPending=false,refreshSequence=0,appliedRefresh=0;
    function gameInstallState(data,id){
        const game=data?.games.find(item=>item.id===id);
        return game&&[game.installationChecking,game.installationError,game.installed,game.installedVersion,game.availableVersion,game.updateAvailable,game.downloadReady,game.steamDemo?.installed,game.steamDemo?.checking].join('|');
    }
    async function refresh(action='snapshot',{background=false}={}) {
        const sequence=++refreshSequence,next=await call(action);
        if(sequence<appliedRefresh)return;
        appliedRefresh=sequence;
        const before=state.data;state.data=next;
        if(background&&before){
            if(state.view==='entryvideos'){entryVideosUI.update(state.data);return;}
            if(state.game&&gameInstallState(before,state.game)!==gameInstallState(next,state.game)){render();return;}
            if($('mediaLibrary')&&(state.game||['media','sounds'].includes(state.view))){renderMediaLists(true);updateMediaConnection();updateGameWidgets();return;}
            if(state.view==='speech'||state.view==='widgets'||state.view==='settings')return;
            if(state.view==='games'&&JSON.stringify(before.games)===JSON.stringify(state.data.games))return;
        }
        render();
    }
    async function loadWorkspace() {
        let timeout;
        const body=$('workspaceBody');
        if(!state.data)body.innerHTML='<p class="workspace-empty">Kütüphane hazırlanıyor…</p>';
        try {
            await Promise.race([refresh(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Kütüphane 15 saniyede yanıt vermedi.')),15000);})]);
        } catch(error) {
            if(state.data){notify(error.message||'Kütüphane yenilenemedi.',true);return;}
            body.innerHTML=`<section class="workspace-load-error" role="alert"><h2>Kütüphane açılamadı</h2><p>${esc(error.message||'İçerikler yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.')}</p><button type="button" class="workspace-button primary" data-workspace-retry>Yeniden dene</button></section>`;
            window.lucide?.createIcons();
        } finally {clearTimeout(timeout);}
    }
    function refreshCatalogInBackground(){
        catalogRefreshPending=true;
        if(!catalogRefresh)catalogRefresh=(async()=>{while(catalogRefreshPending){catalogRefreshPending=false;await refresh('snapshot',{background:true});}})().finally(()=>{catalogRefresh=null;});
        return catalogRefresh;
    }
    const gameCategory = game => ['profile-duel','profile-contest','puanlama','vs'].includes(game.id)?'web':'tikmng';
    const description = game => game.description || gameDescriptions[game.id] || document.getElementById(gameKey(game.id)+'Card')?.querySelector('.game-desc')?.textContent || 'Canlı yayın oyunu';
    const cover = game => {
        const file = /^[a-z0-9-]+$/.test(game.cover || '') ? game.cover : game.id === 'ring' ? 'ring-v1' : covers[game.id];
        const extension = ['oto-ihale','sivilce-savasi','paspas-ustasi','bolge-savasi','yukari-bak','lazer-kopru','post-vs','profile-tournament','profile-arena'].includes(game.id) ? 'webp' : 'png';
        return file ? `<img src="assets/game-covers/${file}.${extension}" alt="${esc(game.ad)}" loading="lazy">` : `<div class="game-letter">${icon(game.id==='zombie-war'?'skull':'gamepad-2')}</div>`;
    };
    const dismissedAnnouncements = new Set();
    function announcementDecoration() {
        const gifts=window.TikMNGGiftCatalog.group(state.gifts.filter(gift=>/^\d+$/.test(String(gift.id))));
        const count=Math.min(24,gifts.length);
        return '<span class="announcement-wave"></span><span class="announcement-wave"></span><span class="announcement-wave"></span>'+Array.from({length:count},(_,i)=>{
            const gift=gifts[Math.floor(i*(gifts.length-1)/Math.max(1,count-1))];
            const angle=(i/count*Math.PI*2)-Math.PI/2;
            return `<img class="announcement-gift" data-gift-slot="${i}" src="gift-assets/${esc(gift.id)}.png" alt="" style="--flight-x:${(Math.cos(angle)*72).toFixed(3)}vw;--flight-y:${(Math.sin(angle)*72).toFixed(3)}vh;--rest-x:${(Math.cos(angle)*43).toFixed(3)}vw;--rest-y:${(Math.sin(angle)*43).toFixed(3)}vh;--flight-delay:${(-(i*7%count)*4.8/count).toFixed(3)}s">`;
        }).join('');
    }
    function showGameAnnouncement() {
        if(window.tikmngAuthenticated!==true)return;
        const dialog = $('gameAnnouncement'), widgetPending = state.data?.widgetAnnouncements?.find(item=>!dismissedAnnouncements.has(item.id));
        if (dialog && !dialog.open && widgetPending) {
            dialog.dataset.announcementId = widgetPending.id;
            dialog.innerHTML = `<div class="announcement-celebration" aria-hidden="true">${announcementDecoration()}</div><div class="announcement-panel"><header><h2 id="gameAnnouncementTitle">Üç yeni widget</h2><button type="button" class="workspace-icon" data-announcement-close title="Kapat" aria-label="Kapat" autofocus>${icon('x')}</button></header><div class="royal-announcement-art"><img src="widgets/royal-assets/royal-racon.png" alt="Racon Kralı"><img src="widgets/royal-assets/royal-beauty.png" alt="Yayın Güzeli"><img src="widgets/royal-assets/royal-handsome.png" alt="Yayın Yakışıklısı"></div><h3>Yayının yeni yıldızları</h3><p>Racon Kralı, Yayın Güzeli ve Yayın Yakışıklısı. Her biri için hediye seç; en son gönderenin profili yerini alsın.</p><div class="detail-commands"><button type="button" class="workspace-button primary" data-announcement-widgets>${icon('sparkles')} Widget’ları incele</button></div></div>`;
            dialog.showModal(); window.lucide?.createIcons(); return;
        }
        const pending = state.data?.gameAnnouncements?.find(item=>!dismissedAnnouncements.has(item.id));
        if (!dialog || dialog.open || !pending) return;
        const game = state.data.games.find(game => game.id === pending.gameId);
        if (!game) return;
        dialog.dataset.announcementId = pending.id;
        if (pending.id === 'sivilce-savasi-0.2.6' && pending.gameId === 'sivilce-savasi') {
            const pair = ['sivilce-savasi','paspas-ustasi'].map(id => state.data.games.find(item => item.id === id));
            if (pair.every(Boolean)) {
                const choices = pair.map(item => `<button type="button" class="workspace-button" style="display:flex;flex-direction:column;align-items:stretch;gap:8px;min-width:0;height:auto;padding:5px 5px 10px;white-space:normal;font-size:13px" data-announcement-open="${esc(item.id)}"><img style="width:100%;height:auto;aspect-ratio:1.6;object-fit:cover;border-radius:6px" src="assets/game-covers/${esc(item.id)}.webp" alt=""><span>${esc(item.ad)}</span></button>`).join('');
                dialog.innerHTML = `<div class="announcement-celebration" aria-hidden="true">${announcementDecoration()}</div><div class="announcement-panel"><header><h2 id="gameAnnouncementTitle">TikMnG’de 2 yeni oyun</h2><button type="button" class="workspace-icon" data-announcement-close title="Kapat" aria-label="Kapat" autofocus>${icon('x')}</button></header><p>İncelemek ve indirmek için bir oyun seç.</p><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${choices}</div></div>`;
                dialog.showModal();
                window.lucide?.createIcons();
                return;
            }
        }
        dialog.innerHTML = `<div class="announcement-celebration" aria-hidden="true">${announcementDecoration()}</div><div class="announcement-panel"><header><h2 id="gameAnnouncementTitle">Yeni oyun</h2><button type="button" class="workspace-icon" data-announcement-close title="Kapat" aria-label="Kapat" autofocus>${icon('x')}</button></header>${cover(game)}<h3>${esc(game.ad)}</h3><p>${esc(description(game))}</p><div class="detail-commands"><button type="button" class="workspace-button primary" data-announcement-download="${esc(game.id)}" ${game.downloadReady===false?'disabled':''}>${icon('download')} İndir</button><button type="button" class="workspace-button" data-announcement-open="${esc(game.id)}">${icon('arrow-up-right')} Oyunu incele</button></div>${game.downloadReady===false?'<p class="muted">Oyun paketi hazırlanıyor.</p>':''}</div>`;
        dialog.showModal();
        window.lucide?.createIcons();
    }
    function dismissGameAnnouncement() {
        const dialog = $('gameAnnouncement'), id = dialog?.dataset.announcementId;
        if (!id) return;
        dismissedAnnouncements.add(id);
        state.data.gameAnnouncements = (state.data.gameAnnouncements || []).filter(item => item.id !== id);
        state.data.widgetAnnouncements = (state.data.widgetAnnouncements || []).filter(item => item.id !== id);
        delete dialog.dataset.announcementId;
        dialog.close();
        // A failed settings write must never trap the user inside a modal.
        void call('announcement-dismiss', { id }).catch(()=>notify('Duyuru kapatıldı; kalıcı kayıt yapılamadı.',true));
    }
    window.addEventListener('tikmng-auth-view',event=>{
        if(event.detail?.authenticated){showGameAnnouncement();return;}
        const dialog=$('gameAnnouncement');
        // Hiding a pending announcement for login must not mark it as read.
        if(dialog){delete dialog.dataset.announcementId;if(dialog.open)dialog.close();}
        document.querySelectorAll('#launcher dialog[open]').forEach(dialog=>dialog.close());
    });
    function render() {
        widgetPreviewObserver?.disconnect();
        widgetPreviewObserver=null;
        widgetHub?.dispose();
        widgetHub=null;
        stopRemoteVideo();
        if(!state.data)return;
        stopSoundPreview();
        $('workspaceVersion').textContent='v'+state.data.version+(state.data.preview?' · TEST':'');
        $('workspaceEdition').hidden=!state.data.preview;
        $('workspaceEdition').textContent='YÖNETİCİ ÖN İZLEME';
        document.querySelectorAll('[data-workspace-view]').forEach(button=>button.classList.toggle('selected',button.dataset.workspaceView===state.view));
        $('workspaceTitle').textContent=state.game ? state.data.games.find(g=>g.id===state.game)?.ad || 'Oyun' : labels[state.view];
        $('workspaceBreadcrumb').textContent=state.game?'OYUN KÜTÜPHANESİ':'TIKMNG / YAYIN MERKEZİ';
        const body=$('workspaceBody');
        $('workspaceRoot').toggleAttribute('data-game-detail', Boolean(state.game));
        if(state.game)renderGame(body);
        else if(state.view==='games')renderGames(body);
        else if(state.view==='media'||state.view==='sounds')renderMedia(body);
        else if(state.view==='speech')renderSpeech(body);
        else if(state.view==='widgets')renderWidgets(body);
        else if(state.view==='entryvideos')entryVideosUI.render(body,state.data);
        else if(state.view==='downloads')renderDownloads(body);
        else renderSettings(body);
        window.lucide?.createIcons();
        showGameAnnouncement();
    }
    function animateWinterSnowball(sourceRect,targetRect) {
        if(!document.body.classList.contains('winter-theme')||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
        const flight=document.createElement('span');
        flight.className='winter-snowball-flight';
        flight.setAttribute('aria-hidden','true');
        flight.innerHTML='<svg viewBox="0 0 40 40" focusable="false"><circle cx="20" cy="20" r="15" fill="#d9f5fb" opacity=".42"/><circle cx="19" cy="18" r="12.5" fill="#f7fdff" stroke="#9acbd7" stroke-width="1.6"/><ellipse cx="15" cy="13.5" rx="4.7" ry="3.1" fill="#fff" opacity=".96"/><circle cx="24" cy="23" r="1.15" fill="#c5e7ee"/><circle cx="14" cy="23" r=".9" fill="#d6eef2"/><path d="m26 10 1.3 3.1 3.1 1.3-3.1 1.3-1.3 3.1-1.3-3.1-3.1-1.3 3.1-1.3z" fill="#fff" opacity=".86"/></svg>';
        const startX=sourceRect.left+sourceRect.width*.52;
        const startY=sourceRect.top+sourceRect.height*.48;
        const deltaX=targetRect.left+targetRect.width*.5-startX;
        const deltaY=targetRect.top+targetRect.height*.5-startY;
        flight.style.left=startX+'px';
        flight.style.top=startY+'px';
        document.body.appendChild(flight);
        if(typeof flight.animate!=='function'){flight.remove();return;}
        const animation=flight.animate([
            {transform:'translate3d(-50%,-50%,0) scale(.64) rotate(0deg)',opacity:.6},
            {offset:.12,transform:'translate3d(-50%,-50%,0) scale(1) rotate(110deg)',opacity:1},
            {offset:.82,transform:'translate3d('+deltaX*.82+'px,'+deltaY*.82+'px,0) translate3d(-50%,-50%,0) scale(1.08) rotate(590deg)',opacity:1},
            {transform:'translate3d('+deltaX+'px,'+deltaY+'px,0) translate3d(-50%,-50%,0) scale(.24) rotate(720deg)',opacity:0}
        ],{duration:620,easing:'cubic-bezier(.2,.72,.18,1)'});
        animation.addEventListener('finish',()=>{
            flight.remove();
            const impact=document.createElement('span');
            impact.className='winter-snowball-impact';
            impact.setAttribute('aria-hidden','true');
            impact.innerHTML='<svg viewBox="0 0 48 48" focusable="false"><path d="m24 3 3.2 12.4L39 8l-7.4 11.8L45 23l-13.4 2.6L39 38l-11.8-7.4L24 45l-2.6-14.4L9 38l7.4-12.4L3 23l13.4-3.2L9 8l12.4 7.4z" fill="#f4fdff" stroke="#addce7" stroke-width="1.4" stroke-linejoin="round"/><circle cx="24" cy="23" r="6.5" fill="#fff"/><circle cx="11" cy="14" r="2" fill="#fff"/><circle cx="36" cy="11" r="1.6" fill="#d5f6ff"/><circle cx="38" cy="34" r="2" fill="#fff"/></svg>';
            impact.style.left=(targetRect.left+targetRect.width*.5)+'px';
            impact.style.top=(targetRect.top+targetRect.height*.5)+'px';
            document.body.appendChild(impact);
            impact.addEventListener('animationend',()=>impact.remove(),{once:true});
            window.setTimeout(()=>impact.remove(),420);
        },{once:true});
        animation.addEventListener('cancel',()=>flight.remove(),{once:true});
    }
    function renderGames(body) {
        const games=state.data.games.filter(g=>(state.filter==='all'||(state.filter==='installed'?g.installed:!g.installed))&&(state.category==='all'||gameCategory(g)===state.category)&&[g.ad,description(g)].join(' ').toLocaleLowerCase('tr').includes(state.search));
        body.innerHTML=`<div class="workspace-tools"><div class="library-summary"><h2>Oyun Kütüphanesi</h2><span>${state.data.games.length} oyun · ${state.data.games.filter(g=>g.installed).length} kurulu</span></div><label class="workspace-search">${icon('search')}<input id="librarySearch" type="search" value="${esc(state.search)}" placeholder="Oyun ara" aria-label="Oyun ara"></label><select id="libraryFilter" aria-label="Kurulum durumu"><option value="all">Bütün oyunlar</option><option value="installed">Kurulu oyunlar</option><option value="available">İndirilebilir oyunlar</option></select></div><div class="library-tabs" role="tablist" aria-label="Oyun türü">${[['all','Tümü'],['tikmng','TikMnG'],['web','Web']].map(([id,title])=>`<button role="tab" aria-selected="${state.category===id}" data-category="${id}">${title}<small>${state.data.games.filter(g=>id==='all'||gameCategory(g)===id).length}</small></button>`).join('')}</div><div id="libraryGroups"></div>`;
        $('libraryFilter').value=state.filter;
        const pending=g=>g.installationChecking||g.installationError;
        const groups=[['Kurulum durumu',games.filter(pending)],['Kurulu Oyunlar',games.filter(g=>g.installed)],['Keşfet ve İndir',games.filter(g=>!g.installed&&!pending(g))]];
        $('libraryGroups').innerHTML=groups.filter(([,games])=>games.length).map(([title,games])=>`<section class="library-band"><div class="band-heading"><h2>${title}</h2><span>${games.length} oyun</span></div><div class="library-grid">${games.map(g=>`<article class="library-card" data-game-id="${esc(g.id)}"><button class="cover-button" data-open="${esc(g.id)}" aria-label="${esc(g.ad)} sayfasına gir">${cover(g)}<span class="cover-badge ${g.installed?'ready':''}">${icon(g.installed?'check':'download')}${g.installed?(g.updateAvailable?'Güncelleme var':'Kurulu'):g.installationChecking?'Kontrol ediliyor…':g.installationError?'Kontrol edilemedi':'İndirilebilir'}</span><span class="cover-enter">Gir ${icon('arrow-up-right')}</span><span class="cover-caption"><strong>${esc(g.ad)}</strong><small>${esc(g.boyut||'')}${icon('hard-drive')}</small></span></button></article>`).join('')}</div></section>`).join('')||'<p class="workspace-empty">Bu filtrede oyun bulunamadı.</p>';
        body.querySelectorAll('.library-card').forEach(card=>{const button=card.querySelector('.cover-button');if(newGames.has(card.dataset.gameId)||card.dataset.gameId==='minecraft-snake-arena')button.insertAdjacentHTML('beforeend','<span class="cover-new">YENİ</span>');const gifts=state.gifts.length?state.gifts.slice(0,12):[];button.insertAdjacentHTML('beforeend',`<span class="cover-gifts" aria-hidden="true">${gifts.map((gift,i)=>`<img src="gift-assets/${esc(gift.id)}.png" alt="" style="--gift-index:${i}">`).join('')}</span>`);});
        body.querySelectorAll('.library-card').forEach(card=>{const game=state.data.games.find(game=>game.id===card.dataset.gameId);if(game?.downloadReady===false&&!game.installed)card.querySelector('.cover-badge').innerHTML=icon('clock')+' Paket hazırlanıyor';});
        $('librarySearch').addEventListener('input',event=>{state.search=event.target.value.toLocaleLowerCase('tr');const start=event.target.selectionStart;renderGames(body);$('librarySearch').focus();$('librarySearch').setSelectionRange(start,start);window.lucide?.createIcons();});
        $('libraryFilter').addEventListener('change',event=>{state.filter=event.target.value;render();});
        body.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{state.category=button.dataset.category;render();}));
    }
    function gameKey(id){return typeof window.oyunElKey==='function'?window.oyunElKey(id):id;}
    function progressMarkup(id) {
        const p=state.progress.get(id);
        if(!p)return '';
        const known=Number.isFinite(p.percent);
        const phaseLabel={downloading:p.updateMode?'Değişen oyun dosyaları indiriliyor':'Oyun paketi indiriliyor',verifying:'Dosyalar doğrulanıyor',extracting:'Oyun dosyaları kuruluyor',activating:'Kurulum tamamlanıyor',preparing:'İndirme hazırlanıyor',complete:'Tamamlandı'}[p.phase];
        return `<div class="download-status" role="status"><div class="download-meta"><strong>${esc(phaseLabel||p.message||p.mesaj||p.phase||'Hazırlanıyor')}</strong><span>${known?Math.round(p.percent)+'%':'İşlem sürüyor'}</span></div><div class="download-track ${known?'':'indeterminate'}"><span style="width:${known?Math.max(0,Math.min(100,p.percent)):32}%"></span></div><div class="download-meta"><span>${mb(p.transferredBytes)}${p.totalBytes?' / '+mb(p.totalBytes):''}</span><span>${p.speedBps?mb(p.speedBps)+'/sn':''}${p.etaSeconds?' · '+Math.ceil(p.etaSeconds)+' sn':''}</span></div></div>`;
    }
    function renderGame(body) {
        const g=state.data.games.find(g=>g.id===state.game); if(!g){state.game=null;return render();}
        const busy=gameBusy(g.id);
        const canUseLocalCopy = ['carrot-planet', 'korku-seansi', 'ring', 'hapisten-kac', 'yaratik-arena', 'turkish-forza-05', 'caahr'].includes(g.id);
        const resources = g.resources || [];
        const displayResources = g.id === 'fetih' ? resources.filter(resource => {
            // The built-in wishes dialog replaces both catalog versions of the guide.
            const url = new URL(resource.url);
            const isLegacyImage = url.pathname.toLowerCase().endsWith('/tikmng-fetih-hediyeler.png');
            const isWishesGuide = url.origin === 'https://tikmng.com' && url.pathname === '/rehber/fetih-izleyici-dilekleri.html';
            return !isLegacyImage && !isWishesGuide;
        }) : resources;
        body.innerHTML=`<button class="back-command" data-back>${icon('arrow-left')} Oyunlara dön</button><div class="game-detail"><div class="game-detail-cover">${cover(g)}</div><div class="game-detail-info"><span class="install-state ${g.installed?'ready':''}">${g.installed?'Kurulu':g.installationChecking?'Kurulum kontrol ediliyor…':g.installationError?'Kurulum kontrol edilemedi':'Henüz kurulmadı'}</span><h2>${esc(g.ad)}</h2><p>${esc(description(g))}</p><dl><div><dt>Kurulu sürüm</dt><dd>${esc(g.installedVersion||'—')}</dd></div><div><dt>Güncel paket</dt><dd>${esc(g.availableVersion||'—')}</dd></div><div><dt>Gereksinimler</dt><dd>${esc(g.requirements)}</dd></div></dl><div class="detail-commands">${g.installed?`<button class="workspace-button primary" data-play="${esc(g.id)}" ${busy?'disabled':''}>${icon('play')} Oyna</button>`:''}<button class="workspace-button ${g.installed?'':'primary'}" data-install="${esc(g.id)}" ${busy?'disabled':''}>${icon(g.installed?'refresh-cw':'download')} ${g.installed?(g.updateAvailable?'Oyunu güncelle':'Dosyaları onar'):'Yükle'}</button><button class="workspace-button" data-action="game-gift-designer" data-game-id="${esc(g.id)}" data-game-name="${esc(g.ad)}">${icon('images')} Hediye görsellerini düzenle</button>${g.installed?`<button class="workspace-icon danger" title="Oyunu kaldır" aria-label="Oyunu kaldır" data-remove="${esc(g.id)}">${icon('trash-2')}</button>`:''}</div><div id="detailProgress">${progressMarkup(g.id)}</div>${busy?`<button class="back-command" data-cancel="${esc(g.id)}">${icon('pause')} İndirmeyi durdur</button>`:''}</div></div><section class="detail-band"><h2>Yayın Dosyaları</h2><div class="resource-list">${displayResources.length?displayResources.map(r=>`<button class="workspace-button" data-url="${esc(r.url)}">${icon('download')} ${esc(r.title)}</button>`).join(''):'<span class="muted">Ek dosya bulunmuyor.</span>'}</div></section>`;
        if(g.installed&&g.updateAvailable&&!canUseLocalCopy){const play=body.querySelector('[data-play]');if(play)play.remove();const update=body.querySelector('[data-install]');update.classList.add('primary');update.innerHTML=icon('download')+' Güncelle · Zorunlu';const note=document.createElement('p');note.className='game-update-required';note.textContent='Bu oyunu açmadan önce güncellemesini tamamla. Oyun ayarların korunur.';body.querySelector('.game-detail-info').append(note);}
        if(g.downloadReady===false){const install=body.querySelector('[data-install]');install.disabled=true;install.title='Oyun paketi hazırlanıyor';install.innerHTML=icon('clock')+' Paket hazırlanıyor';}
        if(g.installationChecking || g.installationError){
            const button=body.querySelector('[data-install]');
            button.disabled=Boolean(g.installationChecking);
            button.removeAttribute('data-install');
            button.dataset.action='arena-demo-refresh';
            button.textContent=g.installationChecking?'Kurulum kontrol ediliyor…':'Kurulumu yeniden kontrol et';
        }
        if(g.id==='ring') body.querySelector('.detail-commands').insertAdjacentHTML('afterbegin', `<button class="workspace-button" data-url="https://store.steampowered.com/app/4793540/">${icon('external-link')} Steam’den Demoyu İndir</button>`);
        if(['caahr','gelene-gecene'].includes(g.id)){
            const commands=body.querySelector('.game-detail-info .detail-commands');
            const steamURL=g.id==='caahr'?'https://store.steampowered.com/app/4745400/CAAAHR_Demo/':'https://store.steampowered.com/app/304930/Unturned/';
            const steam=`<button class="workspace-button" data-url="${steamURL}" title="${g.id==='caahr'?'CAAAHR! Demo':'Unturned'} Steam sayfasını aç">${icon('external-link')} Steam'den indir</button>`;
            const play=commands.querySelector('[data-play]');
            if(play)play.insertAdjacentHTML('afterend',steam);else commands.insertAdjacentHTML('afterbegin',steam);
        }
        if (['hapisten-kac','yaratik-arena','turkish-forza-05','carrot-planet','korku-seansi'].includes(g.id)) {
            const commands = body.querySelector('.detail-commands');
            const demoName = g.id === 'korku-seansi' ? 'Last Call Market Demo' : g.id === 'carrot-planet' ? 'Carrot Planet Demo' : g.id === 'hapisten-kac' ? 'Punch Your Way Out Demo' : g.id === 'turkish-forza-05' ? 'iRacing Arcade Demo' : 'Can ’Em All Demo';
            const demoURL = g.id === 'korku-seansi' ? 'https://store.steampowered.com/app/5603940/' : g.id === 'carrot-planet' ? 'https://store.steampowered.com/app/5533940/' : g.id === 'hapisten-kac' ? 'https://store.steampowered.com/app/5466880/' : g.id === 'turkish-forza-05' ? 'https://store.steampowered.com/app/4041470/' : 'https://store.steampowered.com/app/5364590/';
            commands.insertAdjacentHTML('afterbegin',`<button class="workspace-button ${g.steamDemo?.installed || (canUseLocalCopy && g.installed) ? '' : 'primary'}" data-url="${demoURL}">${icon('external-link')} Steam’den Demoyu İndir</button><button class="workspace-button" data-action="arena-demo-refresh">${icon('refresh-cw')} Kurulumu kontrol et</button>`);
            const note = document.createElement('p');
            note.className = 'game-update-required';
            note.setAttribute('role','status');
            note.textContent = canUseLocalCopy && g.installed
                ? 'Oyna’ya bastığında önce yerel oyun kopyası kontrol edilir. İlk hazırlama ve onarım için uyumlu Steam demosu gerekir.'
                : g.steamDemo?.checking ? 'Steam kurulumu kontrol ediliyor…' : g.steamDemo?.installed ? 'Steam demosu kurulu.' : `Önce ücretsiz ${demoName} oyununu Steam’den kur.`;
            commands.before(note);
            if (['carrot-planet', 'korku-seansi'].includes(g.id) && g.nativeCompatibility?.verified !== true) {
                note.textContent = g.nativeCompatibility?.message || (g.id === 'korku-seansi' ? 'Korku Seansı güncel Steam demosu için doğrulama bekliyor.' : 'HavuçGezegeni güncel Steam demosu için doğrulama bekliyor.');
                const play = commands.querySelector('[data-play]');
                if (play) { play.disabled = true; play.title = note.textContent; }
            }
        }
        if(g.id==='fetih') body.querySelector('.game-detail-info .detail-commands').insertAdjacentHTML('beforeend', `<button class="workspace-button" data-viewer-wishes="fetih">${icon('image')} İzleyici dilekleri</button>`);
        else if(g.giftGuide)body.querySelector('.game-detail-info .detail-commands').insertAdjacentHTML('beforeend',`<button class="workspace-button guide-download" data-gift-guide="${esc(g.id)}">${icon('image-down')} Hazır hediye görselini indir</button>`);
        body.insertAdjacentHTML('beforeend','<section class="detail-band" id="gameWidgets" hidden></section>');
        updateGameWidgets();
        body.insertAdjacentHTML('beforeend','<section class="detail-band" id="gameMedia"></section>');
        if(g.id==='fetih') body.insertAdjacentHTML('beforeend', '<dialog id="fetihWishes" aria-labelledby="fetihWishesTitle" style="background:#16232c;color:#f3f5f6;border:1px solid #455b68;border-radius:12px;width:min(510px,90vw);max-height:86vh;overflow:auto"><form method="dialog" style="float:right"><button class="workspace-button" aria-label="Kapat">Kapat</button></form><h2 id="fetihWishesTitle">Böyle yapmanızı öneririm</h2><p>LIVE Studio’da İzleyici Dilekleri’ni aç. Hediyeleri oyunda B menüsünde seçtiğin eylemlerle eşleştir.</p><img alt="İzleyici Dilekleri panelinde örnek hediye ve eylem eşleşmeleri" src="assets/gift-guides/viewer-wishes.png" style="display:block;width:min(100%,423px);height:auto;margin:auto"></dialog>');
        const instructions=gameInstructions[g.id];
        const videoUrl = gameVideoLinks[g.id];
        if (videoUrl) {
            body.querySelector('.detail-commands').insertAdjacentHTML('afterend', `<button type="button" class="game-guide-video" data-url="${esc(videoUrl)}">
                <span class="game-guide-video-play">${icon('play')}</span>
                <span class="game-guide-video-copy"><strong>Kurulum videosunu izle</strong><span>YouTube’da aç</span></span>
                ${icon('external-link')}
            </button>`);
        }
        const setup=instructions?.steps||[
            ['Oyunu yükle',(g.downloadReady===false?'Oyun paketi hazırlanıyor. ':g.installed?'Kurulum hazır. ':'Yükle ile oyunun indirilmesini bekle. ')+(g.requirements||'Windows 10/11.')],
            ['Hediye görseli',g.id==='korku-seansi'?'Yayın Dosyaları bölümünde Hazır hediye görselini indir (PNG) düğmesiyle dosyayı alıp yayın sahnene ekle.':g.giftGuide?'Hazır hediye görselini indir düğmesiyle PNG dosyasını alıp yayın sahnene ekle.':'Oyun sayfasındaki Hediye görsellerini düzenle düğmesinden bu oyuna özel tasarım oluştur; eylemlerde seçtiğin hediyelerle eşleştir.'],
            ['Yayın ve katılım','Yayın Hesabı bölümünde TikTok kullanıcı adını bağla; canlı bağlantıyı kontrol et. '+(instructions?.join||'Katılım seçeneklerini oyunun yayın panelinden kontrol et.')],
            ['Oyunun amacı',instructions?.purpose||description(g)],
            ['Nasıl başlatılır?',instructions?.start||'Oyna ile aç; oyunun başlangıç ekranındaki başlatma komutunu seç.'],
            ['Tuşlar ve kontroller',instructions?.controls||'Bu oyunun tuş bilgileri henüz doğrulanmadı; oyun içindeki Kontroller bölümünü kontrol et.']
        ];
        body.querySelector('.game-detail').insertAdjacentHTML('afterend',`<section class="detail-band game-setup" aria-labelledby="gameSetupTitle"><h2 id="gameSetupTitle">${icon('list-checks')} Yayına Hazırlık ve Kontroller</h2><ol role="list">${setup.map(([title,text],i)=>`<li><span class="setup-step-number" aria-hidden="true">${i+1}</span><div><strong>${esc(title)}</strong><p>${esc(text)}</p></div></li>`).join('')}</ol></section>`);
        renderMedia($('gameMedia'),true);
        body.insertAdjacentHTML('beforeend','<div class="winter-detail-scene" aria-hidden="true"><svg class="winter-landscape" viewBox="0 0 1200 280" preserveAspectRatio="none" focusable="false"><path d="M0 205Q110 154 220 201T448 194T690 204T930 185T1200 201V280H0Z" fill="#356b78" opacity=".27"/><g fill="#174c59" opacity=".55"><path d="m16 260 31-84 31 84H58v18H39v-18zM100 263l26-70 26 70h-12v15h-17v-15zM188 262l35-96 35 96h-14v17h-20v-17zM296 265l26-72 26 72h-12v15h-16v-15zM392 263l37-101 37 101h-15v18h-22v-18zM535 262l29-79 29 79h-13v17h-18v-17zM650 263l36-98 36 98h-15v18h-21v-18zM808 260l29-80 29 80h-13v18h-18v-18zM934 263l38-104 38 104h-15v18h-23v-18zM1082 263l31-85 31 85h-13v17h-19v-17z"/></g><g fill="#dffaff" opacity=".55"><path d="m47 183 0-6 31 83H66zM222 168l0-6 36 100h-15zM429 165l0-7 37 105h-15zM685 169l0-7 37 101h-15zM972 164l0-7 38 106h-16z"/></g><g transform="translate(1018 57)"><path d="m53 0-22 38h13L19 72h19L7 108h92L70 72h19L62 38h13z" fill="#155348"/><path d="M48 98h12v25H48z" fill="#795742"/><path d="M30 40q23 18 45 0M20 75q31 22 61 0" fill="none" stroke="#f1d487" stroke-width="2.5" opacity=".88"/><circle cx="43" cy="43" r="3.4" fill="#f4aa81"/><circle cx="62" cy="48" r="3.4" fill="#f6e6a2"/><circle cx="35" cy="77" r="3.4" fill="#e88a9e"/><circle cx="59" cy="81" r="3.4" fill="#a6dff1"/><path d="m54-6 2.4 5 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#ffe5a0"/></g><path d="M0 242q125-27 245-2t243 0 260-2 252 4 200-5v43H0z" fill="#e4faff" opacity=".31"/></svg><span class="winter-snowman-walker"><svg class="winter-snowman-walk" viewBox="0 0 112 92" focusable="false"><ellipse cx="55" cy="86" rx="24" ry="4" fill="#bce8ef" opacity=".32"/><g class="winter-snowman-leg winter-snowman-leg-left"><path d="M48 76 43 85 37 87" fill="none" stroke="#486873" stroke-linecap="round" stroke-width="3"/><path d="M36 87h7" fill="none" stroke="#d9f5f8" stroke-linecap="round" stroke-width="3"/></g><g class="winter-snowman-leg winter-snowman-leg-right"><path d="M62 76 67 85 73 87" fill="none" stroke="#486873" stroke-linecap="round" stroke-width="3"/><path d="M70 87h7" fill="none" stroke="#d9f5f8" stroke-linecap="round" stroke-width="3"/></g><g class="winter-snowman-figure"><g class="winter-snowman-arms"><path d="M41 52 28 46 22 39M69 52 82 45 88 38" fill="none" stroke="#8b6957" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6"/><path d="m25 42-5-1m8 3-2-6m57 5 5-2m-8 0 1-6" fill="none" stroke="#8b6957" stroke-linecap="round" stroke-width="1.8"/></g><circle cx="55" cy="66" r="18" fill="#f4fdff" stroke="#c7e7ed" stroke-width="1.5"/><circle cx="55" cy="45" r="12.5" fill="#f7feff" stroke="#c7e7ed" stroke-width="1.4"/><circle cx="55" cy="27" r="9.5" fill="#f7feff" stroke="#c7e7ed" stroke-width="1.3"/><path d="m63 27 12 3-12 3z" fill="#f4a65c"/><circle cx="52" cy="25" r="1.15" fill="#203d48"/><circle cx="58" cy="25" r="1.15" fill="#203d48"/><path d="M52 31q3 2 6 0" fill="none" stroke="#63818a" stroke-linecap="round" stroke-width="1"/><path d="M45 17q1-10 10-10 9 0 11 11l-21-1z" fill="#294754"/><path d="M43 17q12-4 25 1l-1 3q-12-3-24 0z" fill="#5ec0b0"/><path d="M44 42q11 4 22 0l1 6q-12 4-24 0z" fill="#e86d83"/><path d="M63 45 70 49 68 61 62 58z" fill="#c84a65"/><circle cx="55" cy="53" r="1.4" fill="#547783"/><circle cx="55" cy="60" r="1.4" fill="#547783"/></g></svg></span></div>');
    }
    function updateGameWidgets(){
        const panel=$('gameWidgets'),info=state.data?.games.find(game=>game.id===state.game)?.gameWidgets;
        if(!panel)return;
        panel.hidden=!info?.widgets?.length;
        const signature=JSON.stringify(info||{});if(panel.dataset.signature===signature)return;panel.dataset.signature=signature;
        panel.innerHTML=info?.widgets?.length?`<h2>Oyuna Özel Widget’lar</h2><div class="resource-list">${info.widgets.map(widget=>`<button class="workspace-button" data-copy="${esc(widget.url)}" ${widget.url?'':'disabled'} title="${esc(widget.label)} bağlantısını kopyala">${icon('copy')} ${esc(widget.label)}</button>`).join('')}</div>${info.ready?'':'<button class="workspace-button overlay-retry" data-action="overlay-reconnect">'+icon('refresh-cw')+' Yayın bağlantısını hazırla</button>'}`:'';
        window.lucide?.createIcons();
    }
    function renderMedia(body,game=false) {
        const gameId=game?state.game:'';
        const soundsView=state.view==='sounds'&&!game;
        if(!mediaKinds().some(([kind])=>kind===state.mediaKind))state.mediaKind='';
        const categories=mediaCategories();
        if(state.mediaCategory&&!categories.includes(state.mediaCategory))state.mediaCategory='';
        const url=broadcastURL(gameId?state.data.games.find(g=>g.id===gameId):state.data);
        state.mediaSection=state.mediaSection||'library';
        body.innerHTML=`<div class="band-heading"><div><h2>${game?'Oyuna Özel Medya Eylemleri':soundsView?'Ses Efektleri':'Video Stüdyosu'}</h2><span id="mediaCount" role="status"></span></div><div class="detail-commands">${game?`<button class="workspace-button primary" data-action="media-library">${icon('library')} Eylem ekle</button>`:''}<button class="workspace-button" data-action="media-new">${icon('link')} URL ekle</button>${game?'':`<button class="workspace-icon" title="Arşiv ekle" aria-label="Arşiv ekle" data-action="media-folder">${icon('folder-open')}</button>`}<button class="workspace-button ${game?'':'primary'}" data-action="media-import">${icon('import')} ${soundsView?'Ses ekle':'Medya ekle'}</button></div></div><div class="overlay-link"><label for="allMediaLink">${game?'Bu oyuna özel yayın bağlantısı':'Genel medya yayın bağlantısı'}</label><div><input id="allMediaLink" readonly value="${esc(url)}"><button class="workspace-icon" data-copy="${esc(url)}" title="Bağlantıyı kopyala" aria-label="Bağlantıyı kopyala">${icon('copy')}</button></div></div>${game?'':`<div class="library-tabs media-section-tabs" role="tablist" aria-label="${soundsView?'Ses efektleri':'Video stüdyosu'} bölümleri"><button id="mediaCatalogTab" role="tab" data-media-section="library" aria-controls="mediaCatalogPanel">${icon('library')} Kütüphane</button><button id="mediaActionsTab" role="tab" data-media-section="actions" aria-controls="mediaActionsPanel">${icon('list-video')} Eklediğim Eylemler <small id="mediaActionsCount"></small></button></div>`}<div class="workspace-tools media-filters"><label class="workspace-search">${icon('search')}<input id="mediaSearch" type="search" value="${esc(state.mediaSearch)}" placeholder="Video, ses veya görsel ara" aria-label="Video veya ses ara" aria-controls="mediaLibrary"></label>${game?'':`<select id="mediaScope" aria-label="Eylem kapsamı"><option value="">Bütün eylemler</option><option value="global">Genel yayın</option>${state.data.games.map(item=>`<option value="${esc(item.id)}">${esc(item.ad)}</option>`).join('')}</select>`}</div><div class="library-tabs media-category-tabs" role="tablist" aria-label="Medya kategorisi">${['',...categories].map(c=>`<button role="tab" aria-selected="${state.mediaCategory===c}" data-media-category="${esc(c)}">${esc(c||'Tümü')}</button>`).join('')}</div>${game?'':`<section id="mediaCatalogPanel" role="tabpanel" aria-labelledby="mediaCatalogTab"><div class="band-heading"><h2>${soundsView?'Ses Kütüphanesi':'Video Kütüphanesi'}</h2><span id="${soundsView?'sound':'video'}CatalogCount" role="status"></span></div><div id="${soundsView?'sound':'video'}Catalog" class="${soundsView?'starter-sound-list':'media-library'}"></div><div id="${soundsView?'sound':'video'}CatalogPages" class="media-pagination"></div>${soundsView?soundStarters():''}</section>`}<section id="mediaActionsPanel" ${game?'':'role="tabpanel" aria-labelledby="mediaActionsTab"'}><div id="mediaLibrary" class="media-library"></div></section>`;
        if(!game&&!soundsView){const upload=body.querySelector('[data-action="media-import"]');upload.innerHTML=icon('upload')+' Kendi videonu ekle';upload.dataset.importKind='video';}
        const categoryTabs=body.querySelector('.media-category-tabs');categoryTabs.id='mediaCategoryTabs';
        const search=$('mediaSearch'),searchLabel=game||state.mediaSection==='actions'?'Eylem, hediye veya medya ara':soundsView?'Ses efekti ara':'Video veya görsel ara';search.placeholder=searchLabel;search.setAttribute('aria-label',searchLabel);
        search.setAttribute('aria-controls',soundsView?'soundCatalog mediaLibrary':'videoCatalog mediaLibrary');
        if(!game){$('mediaScope').value=state.mediaScope||'';$('mediaScope').addEventListener('change',event=>{state.mediaScope=event.target.value;state.mediaPage=0;renderMediaLists();});}
        if(game)body.querySelector('.band-heading .detail-commands').insertAdjacentHTML('beforeend',`<button class="workspace-button" data-action="sound-library">${icon('music-2')} Ses ekle</button>`);
        const kinds=mediaKinds();
        if(kinds.length>1)body.querySelector('.media-filters').insertAdjacentHTML('beforeend',`<div class="media-kind-tabs" role="group" aria-label="Medya türü">${kinds.map(([id,label])=>`<button class="workspace-button" data-media-kind="${id}" aria-pressed="${(soundsView?'audio':state.mediaKind||'')===id}">${icon(id==='audio'?'music-2':id==='image'?'image':id==='video'?'clapperboard':'library')}${label}</button>`).join('')}</div>`);
        body.querySelectorAll('[data-media-kind]').forEach(button=>button.addEventListener('click',()=>{stopSoundPreview();state.mediaKind=button.dataset.mediaKind;state.mediaPage=0;state.videoPage=0;body.querySelectorAll('[data-media-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));renderMediaLists();}));
        $('mediaSearch').addEventListener('input',event=>{
            const input=event.currentTarget;
            clearTimeout(mediaSearchTimer);
            state.mediaSearch=input.value;state.mediaPage=0;state.soundPage=0;state.videoPage=0;
            mediaSearchTimer=setTimeout(()=>{if(input.isConnected&&$('mediaSearch')===input)renderMediaLists();},120);
        });
        categoryTabs.addEventListener('click',event=>{const button=event.target.closest('[data-media-category]');if(!button)return;state.mediaCategory=button.dataset.mediaCategory;state.mediaPage=0;state.soundPage=0;state.videoPage=0;renderMediaLists();});
        renderMediaLists();
        const link=body.querySelector('.overlay-link');link.querySelector('label').textContent=game?'Bu oyuna özel HTTPS yayın bağlantısı':'Genel HTTPS medya yayın bağlantısı';
        link.querySelector('input').placeholder='HTTPS yayın bağlantısı hazırlanmalı';link.querySelector('[data-copy]').disabled=!url;
        link.insertAdjacentHTML('beforeend','<div class="overlay-connection" id="mediaConnection" role="status"><span class="source-dot"></span><span>Yayın kaynağı kontrol ediliyor…</span></div><button class="workspace-button overlay-retry" data-action="overlay-reconnect">'+icon('refresh-cw')+' Yayın bağlantısını hazırla</button>');
        updateMediaConnection();
    }
    function renderMediaLists(preservePreview=false){
        if(!preservePreview){stopRemoteVideo();stopSoundPreview();}
        renderMediaCategories();
        const assignments=Boolean(state.game)||state.mediaSection==='actions';
        if($('mediaCatalogPanel'))$('mediaCatalogPanel').hidden=assignments;
        $('mediaActionsPanel').hidden=!assignments;
        if($('mediaScope'))$('mediaScope').hidden=!assignments;
        document.querySelectorAll('[data-media-section]').forEach(button=>{const selected=button.dataset.mediaSection===(assignments?'actions':'library');button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;});
        const query=state.mediaSearch.trim().toLocaleLowerCase('tr');
        const kind=state.view==='sounds'&&!state.game?'audio':state.mediaKind||'';
        const giftNames=new Map(state.gifts.map(gift=>[String(gift.id),gift.name]));
        const matches=item=>mediaInView(item)&&(!kind||mediaKind(item)===kind)&&(!state.mediaCategory||(item.category||'Genel')===state.mediaCategory)&&(!query||[item.title,item.category||'Genel',item.giftId,giftNames.get(String(item.giftId))].join(' ').toLocaleLowerCase('tr').includes(query));
        const media=(state.data.media||[]).filter(item=>(!state.game||(item.gameId||'')===state.game)&&mediaInView(item));
        const localMatches=media.filter(matches).filter(item=>state.game||!state.mediaScope||(state.mediaScope==='global'?!item.gameId:item.gameId===state.mediaScope));
        const pages=Math.max(1,Math.ceil(localMatches.length/24));state.mediaPage=Math.min(state.mediaPage,pages-1);
        const soundsView=state.view==='sounds'&&!state.game;
        $('mediaCount').textContent=state.game?`${localMatches.length} / ${media.length} eylem`:`${mediaCatalog(soundsView?'audio':'video').length} ${soundsView?'ses':'video ve görsel'} · ${media.length} eylem`;
        if($('mediaActionsCount'))$('mediaActionsCount').textContent=String(media.length);
        if(!assignments){if(soundsView)renderSoundCatalog(matches);if($('videoCatalog'))renderVideoCatalog(matches);return;}
        const assignmentsChanged=updateMarkup($('mediaLibrary'),localMatches.slice(state.mediaPage*24,state.mediaPage*24+24).map(item=>`<article class="media-row" data-media-id="${esc(item.id)}"><div class="media-thumb">${item.kind==='audio'?icon('audio-lines'):`<iframe loading="lazy" tabindex="-1" allow="autoplay" title="${esc(item.title)} kapağı" src="${esc(mediaPreviewUrl(item,'poster'))}"></iframe>`}<button data-edit-media="${esc(item.id)}" aria-label="${esc(item.title)} ön izlemesi">${icon('play')}</button></div><div class="media-info"><small>${esc(item.gameId?state.data.games.find(game=>game.id===item.gameId)?.ad||item.gameId:'Genel yayın')} · ${esc(item.category||'Genel')} · ${Math.round((item.volume??1)*100)}% ses</small><h3>${esc(item.title)}</h3><div class="gift-assignment">${giftMarkup(item.giftId)}${icon('arrow-right')}${icon(item.kind==='audio'?'audio-lines':'clapperboard')}<span class="assignment-status ${item.enabled&&item.giftId?'enabled':''}">${item.enabled?(item.giftId?'Etkin':'Hediye seçilmedi'):'Kapalı'}</span></div></div><div class="detail-commands"><button class="workspace-icon" title="Yayın kaynağında test et" aria-label="${esc(item.title)} test et" data-test-media="${esc(item.id)}">${icon('play')}</button><button class="workspace-icon" title="Düzenle" aria-label="${esc(item.title)} düzenle" data-edit-media="${esc(item.id)}">${icon('sliders-horizontal')}</button><button class="workspace-icon" title="Özel bağlantıyı kopyala" aria-label="Özel bağlantıyı kopyala" data-copy="${esc(broadcastURL(item))}" ${broadcastURL(item)?'':'disabled'}>${icon('link')}</button><button class="workspace-icon danger" title="Eşleştirmeyi kaldır" aria-label="Eşleştirmeyi kaldır" data-delete-media="${esc(item.id)}">${icon('trash-2')}</button></div></article>`).join('')||`<div class="workspace-empty">${media.length?'Bu filtrede eylem bulunamadı.':'Henüz eylem eklenmedi.'}</div>`);
        let pagination=$('mediaPagination');if(!pagination){pagination=document.createElement('div');pagination.id='mediaPagination';pagination.className='media-pagination';$('mediaLibrary').after(pagination);}
        updateMarkup(pagination,pages>1?`<button class="workspace-icon" data-media-page="${state.mediaPage-1}" ${state.mediaPage===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><span>${state.mediaPage+1} / ${pages}</span><button class="workspace-icon" data-media-page="${state.mediaPage+1}" ${state.mediaPage===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`:'');
        if(!assignmentsChanged)return;
        $('mediaLibrary').querySelectorAll('[data-media-id]').forEach(tile=>{tile.dataset.hoverMedia=tile.dataset.mediaId;});
        $('mediaLibrary').classList.toggle('sound-library',kind==='audio');
        $('mediaLibrary').querySelectorAll('[data-media-id]').forEach(tile=>{const item=state.data.media.find(record=>record.id===tile.dataset.mediaId);if(item.kind!=='audio')return;tile.classList.add('sound-row');tile.querySelector('.media-thumb').innerHTML=`<button class="workspace-icon sound-play" data-sound-preview="${esc(item.id)}" aria-pressed="false" title="Sesi dinle / durdur" aria-label="${esc(item.title)} sesini dinle">${icon('play')}</button><span class="sound-file-kind">${esc((item.mime||'audio').split('/').at(-1).toUpperCase())}</span>`;});
        $('mediaLibrary').querySelectorAll('[data-media-id]').forEach(tile=>{const item=state.data.media.find(item=>item.id===tile.dataset.mediaId),button=tile.querySelector('[data-copy]');button.dataset.copy=broadcastURL(item);button.disabled=!button.dataset.copy;button.title=button.disabled?'HTTPS yayın bağlantısı henüz hazır değil':'HTTPS eylem bağlantısını kopyala';});
        bindMediaHovers($('mediaLibrary'));
        window.lucide?.createIcons();
    }
    function renderRemoteMedia(matches,total){
        const root=$('remoteMediaLibrary'),signature=[state.mediaSearch,state.mediaKind,state.mediaCategory,state.game,state.view].join('|');
        if(state.remoteFilter!==signature){state.remotePage=0;state.remoteFilter=signature;}
        const pageSize=12,pages=Math.max(1,Math.ceil(matches.length/pageSize));state.remotePage=Math.min(state.remotePage||0,pages-1);
        root.innerHTML=matches.slice(state.remotePage*pageSize,state.remotePage*pageSize+pageSize).map(item=>`<article class="media-row remote-media-row" data-remote-media-id="${esc(item.id)}"><div class="media-thumb">${mediaKind(item)==='video'?`<video src="${esc(item.url)}" preload="metadata" playsinline loop aria-label="${esc(item.title)} ön izlemesi"></video>`:mediaKind(item)==='image'?`<img loading="lazy" src="${esc(item.url)}" alt="${esc(item.title)}">`:`<button class="workspace-icon" data-remote-preview="${esc(item.id)}" aria-pressed="false" title="Sesi dinle / durdur" aria-label="${esc(item.title)} sesini dinle">${icon('play')}</button>`}</div><div class="media-info"><small>${esc(item.category||'Genel')} · ${mb(item.bytes)}</small><h3>${esc(item.title)}</h3></div><button class="workspace-button" data-download-media="${esc(item.id)}">${icon('download')} Kütüphaneme ekle</button></article>`).join('')||`<p class="workspace-empty">${total?'Bu filtrede yayımlanan medya bulunamadı.':'Yayımlanan medya yok.'}</p>`;
        let pager=$('remoteMediaPages');if(!pager){pager=document.createElement('div');pager.id='remoteMediaPages';pager.className='media-pagination';root.after(pager);}
        pager.innerHTML=pages>1?`<button class="workspace-icon" data-remote-page="${state.remotePage-1}" ${state.remotePage===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><span>${state.remotePage+1} / ${pages}</span><button class="workspace-icon" data-remote-page="${state.remotePage+1}" ${state.remotePage===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`:'';
        root.querySelectorAll('video').forEach(video=>{
            const row=video.closest('article'),start=()=>{if(remoteVideoPreview===video)return;stopRemoteVideo();stopSoundPreview();remoteVideoPreview=video;video.volume=.8;video.play().catch(()=>{if(remoteVideoPreview===video)remoteVideoPreview=null;});};
            row.addEventListener('pointerenter',start);row.addEventListener('focusin',start);row.addEventListener('pointerleave',()=>{if(remoteVideoPreview===video)stopRemoteVideo();});row.addEventListener('focusout',event=>{if(!row.contains(event.relatedTarget)&&remoteVideoPreview===video)stopRemoteVideo();});
        });
    }
    function renderSoundCatalog(matches){
        const all=mediaCatalog('audio'),list=all.filter(matches),pages=Math.max(1,Math.ceil(list.length/24));
        state.soundPage=Math.min(state.soundPage||0,pages-1);
        $('soundCatalogCount').textContent=`${list.length} / ${all.length} ses`;
        updateMarkup($('soundCatalog'),list.slice(state.soundPage*24,state.soundPage*24+24).map(item=>`<article class="asset-sound-row" data-catalog-sound="${esc(item.id)}"><button class="workspace-icon" ${item.published?'data-remote-preview':'data-sound-preview'}="${esc(item.id)}" aria-pressed="false" title="Sesi dinle / durdur" aria-label="${esc(item.title)} sesini dinle">${icon('play')}</button><div><strong>${esc(item.title)}</strong><small>${esc(item.category)} · ${item.bytes<1048576?Math.ceil(item.bytes/1024)+' KB':mb(item.bytes)}</small></div><button class="workspace-button" ${item.published?'data-download-media':'data-library-asset'}="${esc(item.id)}">${icon('plus')} Eylem ekle</button></article>`).join('')||'<p class="workspace-empty">Ses bulunamadı.</p>');
        updateMarkup($('soundCatalogPages'),pages>1?`<button class="workspace-icon" data-sound-page="${state.soundPage-1}" ${state.soundPage===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><span>${state.soundPage+1} / ${pages}</span><button class="workspace-icon" data-sound-page="${state.soundPage+1}" ${state.soundPage===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`:'');
        window.lucide?.createIcons();
    }
    function renderVideoCatalog(matches){
        const all=mediaCatalog('video'),list=all.filter(matches),pageSize=12,pages=Math.max(1,Math.ceil(list.length/pageSize));
        state.videoPage=Math.min(state.videoPage||0,pages-1);
        $('videoCatalogCount').textContent=`${list.length} / ${all.length} video ve görsel`;
        const changed=updateMarkup($('videoCatalog'),list.slice(state.videoPage*pageSize,state.videoPage*pageSize+pageSize).map(item=>`<article class="media-row" ${item.published?'data-remote-media-id':'data-library-media'}="${esc(item.id)}" ${item.published?'':`data-hover-media="${esc(item.id)}"`}><div class="media-thumb">${item.published?(mediaKind(item)==='video'?`<video src="${esc(item.url)}" preload="metadata" playsinline loop aria-label="${esc(item.title)} ön izlemesi"></video>`:`<img loading="lazy" src="${esc(item.url)}" alt="${esc(item.title)}">`):`<iframe loading="lazy" tabindex="-1" allow="autoplay" title="${esc(item.title)} ön izlemesi" src="${esc(mediaPreviewUrl(item,'poster'))}"></iframe>`}</div><div class="media-info"><small>${esc(item.category||'Genel')} · ${mb(item.bytes)}</small><h3>${esc(item.title)}</h3></div><div class="detail-commands"><button class="workspace-button" ${item.published?'data-download-media':'data-library-asset'}="${esc(item.id)}">${icon('plus')} Eylem ekle</button></div></article>`).join('')||'<p class="workspace-empty">Bu filtrede video bulunamadı.</p>');
        updateMarkup($('videoCatalogPages'),pages>1?`<button class="workspace-icon" data-video-page="${state.videoPage-1}" ${state.videoPage===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><span>${state.videoPage+1} / ${pages}</span><button class="workspace-icon" data-video-page="${state.videoPage+1}" ${state.videoPage===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`:'');
        if(changed){bindMediaHovers($('videoCatalog'));bindRemoteVideoHovers($('videoCatalog'));}
        window.lucide?.createIcons();
    }
    function bindRemoteVideoHovers(root){
        root.querySelectorAll('video').forEach(video=>{
            const row=video.closest('article'),start=()=>{if(remoteVideoPreview===video)return;stopRemoteVideo();stopSoundPreview();remoteVideoPreview=video;video.volume=.8;video.play().catch(()=>{if(remoteVideoPreview===video)remoteVideoPreview=null;});};
            row.addEventListener('pointerenter',start);row.addEventListener('focusin',start);row.addEventListener('pointerleave',()=>{if(remoteVideoPreview===video)stopRemoteVideo();});row.addEventListener('focusout',event=>{if(!row.contains(event.relatedTarget)&&remoteVideoPreview===video)stopRemoteVideo();});
        });
    }
    async function updateMediaConnection(){
        const node=$('mediaConnection'),gameId=state.game||'';if(!node)return;
        try{const status=await call(state.data.overlayTransport?'overlay-status':'media-status',{gameId});if(!node.isConnected)return;const count=Number(status.receivers)||0,transport=status.transport;
            node.classList.toggle('connected',transport?transport.ready&&count>0:count>0);node.querySelector('span:last-child').textContent=transport&&!transport.ready?transport.message:count?`${count} yayın kaynağı bağlı · ${status.configured||0} etkin eşleştirme`:'HTTPS bağlantısı hazır · Yayın kaynağı henüz bağlı değil';
            if(transport){const input=$('allMediaLink'),button=input?.parentElement.querySelector('[data-copy]');if(input)input.value=status.url||'';if(button){button.dataset.copy=status.url||'';button.disabled=!status.url;}}
            node.title=gameId&&status.activeGame!==gameId?'Hediye eylemleri bu oyun açıkken çalışır.':'OBS / TikTok LIVE Studio yayın kaynağı';}catch{node.querySelector('span:last-child').textContent='Yayın kaynağı durumu alınamadı';}
    }
    function renderSpeech(body) {
        const t=state.speechDraft||state.data.tts;
        body.innerHTML=`<form id="speechForm" class="settings-form"><div class="band-heading"><div><h2>Sesli Yorumlar</h2><span>Canlı yayındaki yorumlar</span></div><label class="toggle-label"><input name="enabled" type="checkbox" ${t.enabled?'checked':''}> Açık</label></div>
        <div class="settings-columns"><label>Kimlerin yorumları okunsun?<select name="audience">${[['all','Herkes'],['gift','Seçilen hediyeyi gönderenler'],['follow','Bu oturumda takip edenler'],['gift-or-follow','Hediye gönderen veya takip edenler'],['selected','Belirlediğim kullanıcılar'],['fanclub','Hayran kulübü üyeleri']].map(([id,label])=>`<option value="${id}" ${t.audience===id?'selected':''}>${label}</option>`).join('')}</select></label><label>Okuma hakkı veren hediye<input type="hidden" name="giftId" value="${esc(t.giftId||'7934')}"><button type="button" class="gift-selector" id="speechGift" data-action="speech-gift">${giftMarkup(t.giftId||'7934')}${icon('chevron-down')}</button></label></div>
        <label>İzin verilen kullanıcı adları<input name="allowedUsers" maxlength="4000" value="${esc(t.allowedUsers||'')}" placeholder="@kullanici1, @kullanici2"></label>
        <p class="muted" id="audienceNote"></p>
        <input type="hidden" name="voicePreset" value="natural"><select name="provider" hidden><option value="">Tüm sesler</option><option value="offline">Çevrimdışı</option><option value="chatterbox">Doğal Türkçe</option><option value="windows">Windows</option></select>
        <select name="voiceURI" hidden></select><input name="allowOfflineFallback" type="checkbox" hidden ${t.allowOfflineFallback?'checked':''}><p id="speechAvailability" class="speech-availability" role="status"></p>
        <div class="settings-columns"><label>Ses düzeyi <output id="speechVolume">${Math.round(t.volume*100)}%</output><input name="volume" type="range" min="0" max="1" step="0.01" value="${t.volume}"></label><label>Konuşma hızı<input name="rate" type="range" min="0.5" max="2" step="0.05" value="${t.rate}"></label></div>
        <div class="settings-columns"><label>En fazla karakter<input name="maxLength" type="number" min="20" max="500" value="${t.maxLength}"></label><label>Kişi başına bekleme (sn)<input name="cooldownSeconds" type="number" min="0" max="60" value="${t.cooldownSeconds}"></label></div>
        <label class="toggle-label"><input name="profanityFilter" type="checkbox" ${t.profanityFilter!==false?'checked':''}> Küfürlü mesajları okuma</label>
        <div class="settings-columns"><label class="toggle-label"><input name="prefixEnabled" type="checkbox" ${t.prefixEnabled?'checked':''}> Yalnızca işaretle başlayan mesajlar</label><label>Başlangıç işareti<select name="messagePrefix">${['.','_','/',':','!'].map(prefix=>`<option value="${prefix}" ${(t.messagePrefix||'.')===prefix?'selected':''}>${prefix}</option>`).join('')}</select></label></div>
        <label>Okunmayacak kelimeler<textarea name="blockedWords" rows="3" placeholder="Virgülle ayır">${esc(t.blockedWords)}</textarea></label>
        <div class="detail-commands"><button type="submit" class="workspace-button primary">${icon('check')} Kaydet</button><button type="button" class="workspace-button" data-action="speech-test">${icon('volume-2')} Sesi dene</button><button type="button" class="workspace-icon" data-action="speech-stop" title="Konuşmayı durdur" aria-label="Konuşmayı durdur">${icon('square')}</button><button type="button" class="workspace-icon" data-action="speech-refresh" title="Sesleri yenile" aria-label="Sesleri yenile">${icon('refresh-cw')}</button></div><p id="speechStatus" class="muted" role="status"></p><section class="speech-text-test"><label for="speechTryText">Özel metin denemesi</label><textarea id="speechTryText" maxlength="500" rows="3">${esc(state.speechTryText??window.MNGSpeechPreviews?.text??'Merhaba, iyi yayınlar.')}</textarea><button type="button" class="workspace-button" data-action="speech-read">${icon('audio-lines')} Metni okut</button></section></form>
        <section class="speech-packs speech-voice-library detail-band"><div class="band-heading"><div><h2>Ses Kütüphanesi</h2><span>${state.voices.filter(voice=>['offline','chatterbox','windows'].includes(voice.provider)).length} ses hazır</span></div></div><div id="speechVoiceLibrary"></div></section>`;
        const form=$('speechForm');
        form.elements.provider.value=['offline','chatterbox','windows'].includes(t.provider)?t.provider:'';
        const packs=body.querySelector('.speech-packs'),layout=document.createElement('div');layout.className='speech-layout';form.before(layout);layout.append(form,packs);
        const visibility=()=>{const mode=form.elements.audience.value;form.elements.allowedUsers.closest('label').hidden=mode!=='selected';form.elements.giftId.closest('label').hidden=!['gift','gift-or-follow'].includes(mode);$('audienceNote').textContent=mode==='fanclub'?'Yalnızca yayıncının aktif hayran kulübü üyeleri. Üyelik bilgisi bulunmayan yorumlar okunmaz.':mode==='selected'?'Yalnızca belirlediğin kullanıcılar.':mode==='all'?'Yayındaki tüm yorumlar.':mode==='follow'?'Bu oturumda takip edenler.': 'Seçilen hediyeyi gönderenlerin hakkı bu oturumda kalır. Hediye değiştirildiğinde yeniden hediye göndermeleri gerekir.';};visibility();form.elements.audience.addEventListener('change',visibility);
        form.elements.volume.addEventListener('input',()=>{$('speechVolume').textContent=Math.round(form.elements.volume.value*100)+'%';});
        form.elements.provider.addEventListener('change',()=>{stopSpeech();updateSpeechVoiceOptions(true);});
        form.elements.voiceURI.addEventListener('change',()=>{stopSpeech();state.speechDraft=formDraft(form);updateSpeechVoiceOptions();});
        form.elements.audience.addEventListener('change',stopSpeech);trackDraft(form,'speechDraft');updateSpeechVoiceOptions();
        $('speechTryText').addEventListener('input',event=>{state.speechTryText=event.target.value;});
        form.addEventListener('submit',event=>{event.preventDefault();act(async()=>{const submitted=formDraft(form);state.data=await call('tts',speechValues());if(JSON.stringify(state.speechDraft)===JSON.stringify(submitted))state.speechDraft=null;stopSpeech();notify('Ses ayarları kaydedildi.');});});
    }
    function renderSpeechLibrary(){
        const root=$('speechVoiceLibrary');if(!root)return;
        const ready=state.voices.filter(voice=>['offline','windows'].includes(voice.provider));
        const packs=state.speechCatalog?.packs||window.MNGSpeechPreviews?.fastVoices||[];
        const checking=!state.speechCatalog;
        const selected=$('speechForm')?.elements.voiceURI.value||state.speechDraft?.voiceURI||state.data.tts.voiceURI;
        const previewTools=voice=>`${window.MNGSpeechPreviews?.source(voice.voiceURI)||ready.some(item=>item.voiceURI===voice.voiceURI)?`<button type="button" class="workspace-icon" data-voice-test="${esc(voice.voiceURI)}" title="${esc(voice.name)} sesini dinle" aria-label="${esc(voice.name)} sesini dinle">${icon('volume-2')}</button>`:''}${window.MNGSpeechPreviews?.source(voice.voiceURI)?`<button type="button" class="workspace-icon" data-voice-sample-download="${esc(voice.voiceURI)}" title="${esc(voice.name)} ses örneğini indir" aria-label="${esc(voice.name)} ses örneğini indir">${icon('file-down')}</button>`:''}`;
        const row=(voice,available,pack)=>`<article class="speech-voice-row ${selected===voice.voiceURI?'chosen':''}" data-voice-uri="${esc(voice.voiceURI)}"><button type="button" class="speech-voice-choice" data-voice-select="${esc(voice.voiceURI)}" ${available?'':'disabled'} aria-pressed="${selected===voice.voiceURI}"><span class="voice-monogram" aria-hidden="true">${esc(voice.name.slice(0,1))}</span><span><strong>${esc(voice.name)}</strong><small>${voice.gender==='female'?'Kadın':voice.gender==='male'?'Erkek':'Türkçe'} · ${available?'Hazır':pack?.installing?'İndiriliyor':pack?.size?mb(pack.size):'Paket gerekli'}</small></span>${selected===voice.voiceURI?icon('check'):''}</button>${previewTools(voice)}${!available&&pack?`<button type="button" class="workspace-button" data-voice-install="${esc(pack.id)}" ${checking||pack.installing?'disabled':''} title="${esc(pack.name)} paketini indir ve seç" aria-label="${esc(pack.name)} paketini indir ve seç">${icon('download')} İndir</button>`:''}</article>`;
        root.innerHTML=`<section class="speech-voice-group"><div class="band-heading"><h3>Okur ve Ema</h3><span class="voice-recommended">Hızlı Türkçe</span></div>${packs.map(pack=>row({...pack,provider:'offline'},ready.some(voice=>voice.voiceURI===pack.voiceURI),pack)+`<div class="voice-download-status" id="voiceProgress-${esc(pack.id)}" role="status"></div>`).join('')}</section>${ready.some(voice=>voice.provider==='windows')?`<section class="speech-voice-group"><h3>Bilgisayardaki Sesler</h3>${ready.filter(voice=>voice.provider==='windows').map(voice=>row(voice,true)).join('')}</section>`:''}`;
        root.querySelectorAll('.speech-voice-row').forEach(node=>{const pack=packs.find(pack=>pack.voiceURI===node.dataset.voiceUri&&pack.installed);if(pack)node.insertAdjacentHTML('beforeend',`<button type="button" class="workspace-icon" data-voice-install="${esc(pack.id)}" title="${esc(pack.name)} paketini onar" aria-label="${esc(pack.name)} paketini onar">${icon('refresh-cw')}</button>`);});
        if(checking)root.querySelectorAll('.speech-voice-choice small').forEach(node=>{node.textContent='Kontrol ediliyor';});
    }
    function updateVoiceProgress(progress){
        state.voiceProgress.set(progress.id,progress);const node=$('voiceProgress-'+progress.id);if(!node)return;
        const percent=progress.totalBytes?Math.min(100,Math.round((progress.completedBytes||0)/progress.totalBytes*100)):0;
        const phase={complete:'Ses hazır',preparing:'Ses paketi hazırlanıyor',extracting:'Ses motoru kuruluyor',verifying:'Ses dosyaları doğrulanıyor','checking-space':'Disk alanı kontrol ediliyor',cancelled:'İndirme durduruldu',error:'İndirme tamamlanamadı'}[progress.phase];
        node.textContent=phase||`İndiriliyor · %${percent}${progress.totalBytes?' · '+mb(progress.completedBytes)+' / '+mb(progress.totalBytes):''}`;
    }
    function selectSpeechVoice(uri){
        const voice=state.voices.find(voice=>voice.voiceURI===uri);if(!voice)return false;
        stopSpeech();const form=$('speechForm');form.elements.provider.value=voice.provider;
        state.speechDraft={...formDraft(form),voiceURI:voice.voiceURI,voicePreset:'natural'};
        updateSpeechVoiceOptions();renderSpeechLibrary();window.lucide?.createIcons();return true;
    }
    function formDraft(form){return Object.fromEntries([...form.elements].filter(field=>field.name).map(field=>[field.name,field.type==='checkbox'?field.checked:field.value]));}
    function trackDraft(form,key){const remember=()=>{state[key]=formDraft(form);};form.addEventListener('input',remember);form.addEventListener('change',remember);}
    function speechValues(){const f=$('speechForm').elements;return {enabled:f.enabled.checked,names:false,voiceURI:f.voiceURI.value,voicePreset:f.voicePreset.value,provider:f.provider.value,allowOfflineFallback:f.allowOfflineFallback.checked,audience:f.audience.value,allowedUsers:f.allowedUsers.value,giftId:f.giftId.value,volume:Number(f.volume.value),rate:Number(f.rate.value),pitch:1,maxLength:Number(f.maxLength.value),cooldownSeconds:Number(f.cooldownSeconds.value),blockedWords:f.blockedWords.value,profanityFilter:f.profanityFilter.checked,prefixEnabled:f.prefixEnabled.checked,messagePrefix:f.messagePrefix.value};}
    function updateSpeechStatus(){const status=$('speechStatus');if(status)status.textContent=state.speaking?'Konuşuyor…':state.queue.length+' yorum sırada';}
    function updateSpeechVoiceOptions(reset=false){
        const form=$('speechForm');if(!form)return;const f=form.elements,selected=reset?f.voiceURI.value:state.speechDraft?.voiceURI??state.data.tts.voiceURI,provider=f.provider.value;
        const voices=state.voices.filter(voice=>!provider||voice.provider===provider);
        f.voiceURI.innerHTML=(voices.length?'':'<option value="">Kullanılabilir ses yok</option>')+voices.map(voice=>`<option value="${esc(voice.voiceURI)}">${esc(voice.name)} · ${voice.provider==='offline'?'Çevrimdışı':voice.neural?'Doğal':'Windows standart'} · ${voice.gender==='female'?'Kadın':voice.gender==='male'?'Erkek':'Yapay ses'}</option>`).join('')+(!reset&&selected&&!voices.some(voice=>voice.voiceURI===selected)?`<option value="${esc(selected)}" disabled>Kayıtlı ses kullanılamıyor</option>`:'');
        f.voiceURI.value=voices.some(v=>v.voiceURI===selected)||(!reset&&selected)?selected:(voices[0]?.voiceURI||'');const chosen=voices.find(voice=>voice.voiceURI===f.voiceURI.value),available=Boolean(chosen);
        form.querySelector('[data-action="speech-test"]').disabled=!available&&!window.MNGSpeechPreviews?.source(f.voiceURI.value);
        form.querySelector('[data-action="speech-read"]').disabled=!available;
        const label=$('speechAvailability');label.classList.toggle('unavailable',!available);label.textContent=!state.speechCatalog?'Sesler kontrol ediliyor…':available?`${chosen.name} · ${['azure','tikmng'].includes(chosen.provider)?'Çevrim içi':chosen.provider==='chatterbox'?'Doğal Türkçe · Cihazda üretim':chosen.provider==='offline'?'Çevrimdışı':'Windows'}`:provider==='chatterbox'?'Doğrulanmış doğal Türkçe ses paketini seçin.':provider==='azure'?'Azure Speech anahtarı doğrulanmalı.':provider==='tikmng'?'TikMnG merkezi ses hizmeti henüz hazır değil.':'Bu motorda kullanılabilir Türkçe konuşmacı yok.';
        updateSpeechStatus();
        renderSpeechLibrary();
    }
    let voiceLoad=null;
    function updateVoices(refresh=false){
        if(!voiceLoad)voiceLoad=(async()=>{
            try{const catalog=await speechEngine?.listVoices({refresh});if(catalog){state.speechCatalog=catalog;state.voices=catalog.voices||[];}}
            catch{ /* A temporary lookup failure must not discard known installed voices. */ }
            if(state.view==='speech'&&state.data)render();else updateSpeechVoiceOptions();
        })().finally(()=>{voiceLoad=null;});
        return voiceLoad;
    }
    function stopSpeech(){
        state.speechGeneration++;state.queue=[];state.activeSpeech=null;state.speaking=false;speechEngine?.stop();updateSpeechStatus();
    }
    async function previewSpeechVoice(uri){
        const source=window.MNGSpeechPreviews?.source(uri);
        if(!source){if(!selectSpeechVoice(uri))return;state.queue.push({text:speechTestText,settings:{...speechValues(),rate:1}});speakNext();return;}
        stopSpeech();const generation=state.speechGeneration;state.speaking=true;updateSpeechStatus();
        try{await speechEngine.preview(source,{volume:speechValues().volume});}
        catch(error){if(generation===state.speechGeneration&&error.code!=='SPEECH_CANCELLED')notify(error.message||'Ses ön izlemesi açılamadı.',true);}
        finally{if(generation===state.speechGeneration){state.speaking=false;updateSpeechStatus();queueMicrotask(speakNext);}}
    }
    async function speakNext(){
        if(state.speaking||!state.queue.length)return;
        const job=state.queue.shift();
        const generation=state.speechGeneration;state.speaking=true;updateSpeechStatus();
        try{
            const result=await speechEngine.speak(job.text,job.settings);
            if(generation!==state.speechGeneration)return;
            if(result.fallbackUsed)notify('Doğal ses bağlantısı kesildi; '+result.voice.name+' kullanıldı.');
        }
        catch(error){
            if(generation!==state.speechGeneration)return;
            if(error.code!=='SPEECH_CANCELLED')notify(error.message||'Bu yorum seslendirilemedi; sıradaki yorumla devam ediliyor.',true);
        }
        finally{if(generation===state.speechGeneration){state.speaking=false;updateSpeechStatus();queueMicrotask(speakNext);}}
    }
    function chat(payload){const t=state.data?.tts;if(!t?.enabled)return;const name=String(payload.username||payload.uniqueId||'izleyici').replace(/^@/,'').toLowerCase();const message=String(payload.message||payload.comment||'').trim();if(!message||(!payload.speechPrepared&&message.startsWith('!')))return;const last=state.lastUsers.get(name)||0;if(Date.now()-last<t.cooldownSeconds*1000||state.queue.length>=20)return;state.lastUsers.set(name,Date.now());if(state.lastUsers.size>1000)state.lastUsers.delete(state.lastUsers.keys().next().value);state.queue.push({text:message.slice(0,t.maxLength),settings:{...t,names:false}});speakNext();updateSpeechStatus();}
    let widgetPreviewObserver=null,widgetHub=null;
    function renderWidgets(body){
        const info=state.widgetInfo;
        if(window.TikMnGWidgetHub){widgetHub=window.TikMnGWidgetHub.mount(body,{info,icon,esc,widgetUrl});return;}
        body.innerHTML=`<div class="band-heading"><h2>Yayın Widget’ları <small class="widget-total">${info?.widgets?.length||0}</small></h2><button class="workspace-button" data-action="widget-connect">${icon('radio')} Yayın bağlantısı</button></div><div class="widget-search-line"><label class="workspace-search">${icon('search')}<input id="workspaceWidgetSearch" placeholder="Widget ara" aria-label="Widget ara"></label><span class="widget-demo-label">Örnek ön izleme</span></div><div id="widgetCards" class="library-grid widget-library"></div><nav id="widgetPages" class="media-pagination" aria-label="Widget sayfaları"></nav>`;
        const draw=()=>{
            widgetPreviewObserver?.disconnect();
            const query=($('workspaceWidgetSearch')?.value||'').toLocaleLowerCase('tr-TR'),items=(info?.widgets||[]).filter(item=>[item.id,item.name,item.kind].join(' ').toLocaleLowerCase('tr-TR').includes(query)),pages=Math.max(1,Math.ceil(items.length/6));
            state.widgetPage=Math.min(state.widgetPage||0,pages-1);
            $('widgetCards').innerHTML=items.slice(state.widgetPage*6,state.widgetPage*6+6).map(item=>`<article class="workspace-widget" data-widget-card="${esc(item.name+' '+item.kind)}"><iframe title="${esc(item.name)} ön izlemesi" data-preview-src="${esc(widgetUrl(item,true))}" sandbox="allow-scripts allow-same-origin" allow="autoplay"></iframe><div><h3>${esc(item.name)}</h3><p>${esc(item.description)}</p><div class="detail-commands"><button class="workspace-button" data-widget="${esc(item.id)}">${icon('sliders-horizontal')} Ayarlar</button>${item.studio?`<button class="workspace-icon" data-test-widget="${esc(item.id)}" title="Test olayı gönder" aria-label="Test olayı gönder">${icon('play')}</button>`:''}<button class="workspace-icon" data-copy-widget="${esc(item.id)}" ${widgetUrl(item)?'':'disabled'} title="Yayın bağlantısını kopyala" aria-label="Yayın bağlantısını kopyala">${icon('copy')}</button></div></div></article>`).join('')||'<p class="workspace-empty">Widget bulunamadı.</p>';
            $('widgetPages').innerHTML=pages>1?`<button class="workspace-icon" data-widget-page="${state.widgetPage-1}" ${state.widgetPage===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><span>${state.widgetPage+1} / ${pages}</span><button class="workspace-icon" data-widget-page="${state.widgetPage+1}" ${state.widgetPage===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`:'';
            widgetPreviewObserver=new IntersectionObserver(entries=>{for(const entry of entries){const frame=entry.target;if(entry.isIntersecting){if(!frame.getAttribute('src'))frame.src=frame.dataset.previewSrc;}else frame.removeAttribute('src');}},{rootMargin:'40px',threshold:.01});
            body.querySelectorAll('[data-preview-src]').forEach(frame=>widgetPreviewObserver.observe(frame));window.lucide?.createIcons();
        };
        $('workspaceWidgetSearch').oninput=()=>{state.widgetPage=0;draw();};
        $('widgetPages').onclick=event=>{const button=event.target.closest('[data-widget-page]');if(button&&!button.disabled){state.widgetPage=Math.max(0,Number(button.dataset.widgetPage));draw();}};
        draw();
        if(info?.overlayTransport)body.querySelector('.band-heading').insertAdjacentHTML('afterend',`<div class="broadcast-service-status" role="status"><span>${esc(info.overlayTransport.message)}</span><button class="workspace-button" data-action="overlay-reconnect">${icon('refresh-cw')} Bağlantıyı hazırla</button></div>`);
    }
    function widgetUrl(item,preview=false){
        // app.js helpers share this channel context with the existing settings panel.
        if(typeof widgetGalleryInfo!=='undefined')widgetGalleryInfo=state.widgetInfo;
        const raw=preview?item.previewUrl:item.broadcastUrl;if(!raw)return '';
        if(preview&&typeof window.widgetOnIzlemeUrl==='function')return window.widgetOnIzlemeUrl(raw,item.id);
        return window.widgetOzellestirilmisUrl?.(raw,item.id)||raw;
    }
    function renderDownloads(body){
        const installed=state.data.games.filter(game=>game.installed);
        body.innerHTML=`<div class="band-heading"><div><h2>İndirmeler ve Kurulu Oyunlar</h2><span>${state.progress.size} işlem · ${installed.length} kurulu oyun</span></div></div>${[...state.progress].map(([id])=>`<section class="download-row"><h3>${esc(state.data.games.find(g=>g.id===id)?.ad||'Medya')}</h3>${progressMarkup(id)}<button class="workspace-button" data-cancel="${esc(id)}">${icon('pause')} Durdur</button></section>`).join('')||'<p class="download-idle">Şu anda indirme yapılmıyor.</p>'}<section class="detail-band"><h2>Kurulu Oyunlar</h2><div class="installed-list">${installed.map(game=>`<article>${cover(game)}<div><strong>${esc(game.ad)}</strong><small>${esc(game.installedVersion||'Kurulu')}${game.updateAvailable?' · Güncelleme var':''}</small></div><button class="workspace-button" data-open="${esc(game.id)}">${icon('arrow-up-right')} Gir</button></article>`).join('')||'<p class="workspace-empty">Henüz oyun kurulmadı.</p>'}</div></section>`;
        const media=state.data.mediaDownloads;
        if(media)body.insertAdjacentHTML('afterbegin',`<section class="detail-band"><div class="band-heading"><div><h2>Video ve Ses Kütüphanesi</h2><span>${media.completed} / ${media.total} hazır${media.failed?' · '+media.failed+' dosya yeniden denenecek':''}</span></div><button class="workspace-button" data-media-background="${!media.enabled}">${icon(media.enabled?'pause':'download-cloud')} ${media.enabled?'Duraklat':'Devam et / yeniden dene'}</button></div>${media.current?`<p class="muted">${esc(media.current)} · ${Math.round(media.progress?.percent||0)}%</p>`:`<p class="muted">${media.total&&media.completed===media.total?'Kütüphane hazır.':media.enabled?'Medya arka planda hazırlanıyor.':'Arka plan indirmesi duraklatıldı.'}</p>`}</section>`);
    }
    function renderSettings(body){
        const draft=state.sourceDraft||{source:state.data.source,endpoint:state.data.tikfinityUrl};
        body.innerHTML=`<section class="connection-settings"><div class="band-heading"><h2>Yayın Hesabı</h2><button class="workspace-button primary" data-action="widget-connect">${icon('radio')} Hesabı yönet</button></div><p id="settingsConnectionStatus" role="status">${esc(state.widgetInfo?.liveStatus?.message||'Yayın bağlantısı kapalı.')}</p></section><details class="connection-advanced"><summary>Gelişmiş bağlantı</summary><form id="sourceForm" class="settings-form"><label>Yayın bağlantısı<select name="source"><option value="direct">TikMnG bağlantısı</option><option value="tikfinity">TikFinity genel bağlantı</option></select></label><label>Yerel köprü adresi<input name="endpoint" value="${esc(draft.endpoint)}" placeholder="ws://127.0.0.1:21213/"></label><button class="workspace-button" type="submit">${icon('check')} Kaydet</button></form></details><section class="detail-band"><h2>Depolama</h2><div class="storage-row"><div><strong>Oyun klasörü</strong><p>${esc(state.data.libraryRoot)}</p></div><button class="workspace-button" data-folder="games">${icon('folder')} Değiştir</button></div><div class="storage-row"><div><strong>Medya klasörü</strong><p>${esc(state.data.mediaRoot)}</p></div><button class="workspace-button" data-folder="media">${icon('folder')} Değiştir</button></div></section><section class="detail-band"><h2>İçerik ve Uygulama</h2><p class="muted">İçerik kataloğu: ${esc(state.data.catalogRevision||'Yerel katalog')}${state.data.catalogError?' · '+esc(state.data.catalogError):''}</p><div class="detail-commands"><button class="workspace-button" data-action="refresh">${icon('refresh-cw')} İçerikleri yenile</button><button class="workspace-button" data-action="update">${icon('download-cloud')} Uygulama güncellemesini kontrol et</button><button class="workspace-button" data-action="license">${icon('key-round')} Lisans</button></div></section>`;
        const form=$('sourceForm');form.elements.source.value=draft.source;trackDraft(form,'sourceDraft');
        body.querySelector('.connection-settings').insertAdjacentHTML('afterend',`<section class="broadcast-service-status"><div><h2>HTTPS Yayın Servisi</h2><p id="httpsServiceStatus" role="status">${esc(state.data.overlayTransport?.message||'Bağlantı kontrol ediliyor.')}</p></div><button class="workspace-button" data-action="overlay-reconnect">${icon('refresh-cw')} Yeniden dene</button></section>`);
        form.addEventListener('submit',event=>{event.preventDefault();act(async()=>{const submitted=formDraft(form);state.data=await call('source',submitted);if(JSON.stringify(state.sourceDraft)===JSON.stringify(submitted))state.sourceDraft=null;notify('Bağlantı kaynağı kaydedildi. Yayın hesabından Bağlan’a basabilirsin.');render();});});
    }
    function mediaPreviewUrl(item,mode='preview'){const url=new URL(item.overlayUrl);url.searchParams.set(mode,'1');if(mode==='poster')url.searchParams.set('mute','1');return url.href;}
    const stamp = seconds => {const n=Math.max(0,Number(seconds)||0);return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(Math.floor(n%60)).padStart(2,'0')}`;};
    function previewTrim(play=false){
        const frame=$('mediaEditor')?.querySelector('iframe'),f=$('mediaEditorForm')?.elements;if(!frame||!f)return;
        frame.contentWindow.postMessage({type:'tikmng-preview-trim',id:state.media.id,startSeconds:Number(f.startSeconds.value)||0,endSeconds:Number(f.endSeconds.value)||null,volume:Number(f.volume.value),play},new URL(frame.src).origin);
    }
    function updateTrim(changed){
        const f=$('mediaEditorForm')?.elements;if(!f)return;
        const duration=state.mediaDuration||Math.max(60,Number(f.endSeconds.value)||0),a=$('trimStart'),b=$('trimEnd');
        if(changed==='start')f.startSeconds.value=a.value;if(changed==='end')f.endSeconds.value=b.value;
        let start=Math.max(0,Math.min(duration-0.1,Number(f.startSeconds.value)||0));let end=Math.min(duration,Number(f.endSeconds.value)||duration);
        if(end<=start){if(changed==='end')start=Math.max(0,end-0.1);else end=Math.min(duration,start+0.1);}
        f.startSeconds.value=start.toFixed(1);if(Number(f.endSeconds.value))f.endSeconds.value=end.toFixed(1);
        a.max=b.max=duration;a.value=start;b.value=end;
        $('trimTrack').style.setProperty('--start',100*start/duration+'%');$('trimTrack').style.setProperty('--end',100*end/duration+'%');
        $('trimSelection').textContent=`${stamp(start)} – ${stamp(end)}`;$('trimDuration').textContent=state.mediaDuration?stamp(state.mediaDuration):'Süre bekleniyor';
        previewTrim();
    }
    function bindMediaHovers(root){
        root.querySelectorAll('iframe').forEach(frame=>frame.addEventListener('load',()=>frame.classList.add('preview-ready')));
        let activeStop=null;
        root.querySelectorAll('[data-hover-media]').forEach(tile=>{
            const frame=tile.querySelector('iframe'),records=tile.dataset.libraryMedia?libraryAssets():[...state.data.media,...libraryAssets()],item=records.find(record=>record.id===tile.dataset.hoverMedia);if(!frame||!item||item.kind!=='video')return;
            let mode='poster',stopTimer;
            const reset=()=>{clearTimeout(stopTimer);if(mode==='poster')return;mode='poster';frame.classList.remove('preview-ready');frame.src=mediaPreviewUrl(item,'poster');};
            const start=()=>{clearTimeout(stopTimer);if(mode==='hover')return;activeStop?.();activeStop=reset;mode='hover';frame.classList.remove('preview-ready');frame.src=mediaPreviewUrl(item,'hover');};
            const stop=()=>{clearTimeout(stopTimer);stopTimer=setTimeout(()=>{if(tile.matches(':hover')||tile.matches(':focus-within'))return;mode='poster';frame.classList.remove('preview-ready');frame.src=mediaPreviewUrl(item,'poster');},80);};
            tile.addEventListener('pointerenter',start);
            tile.addEventListener('pointerleave',stop);
            tile.addEventListener('focusin',start);tile.addEventListener('focusout',stop);
        });
    }
    async function openMediaLibrary(initialKind=''){
        const dialog=$('mediaAssetPicker');
        const ownAssets=(state.data.media||[]).filter(item=>!item.gameId);
        const assets=[...ownAssets,...libraryAssets().filter(item=>!ownAssets.some(own=>own.id===item.id))],categories=[...new Set(assets.map(item=>item.category||'Genel'))].sort((a,b)=>a.localeCompare(b,'tr'));
        let selected='',page=0,kind=initialKind;
        dialog.innerHTML=`<header><div><small class="muted">${esc(state.data.games.find(g=>g.id===state.game)?.ad||'Yayın medyası')}</small><h2>Medya Kütüphanesi</h2></div><button class="workspace-icon" data-action="close-assets" title="Kapat" aria-label="Kapat">${icon('x')}</button></header><div class="asset-toolbar"><label class="workspace-search">${icon('search')}<input id="assetSearch" type="search" placeholder="Video, ses veya görsel ara" aria-label="Kütüphanede medya ara"></label><span id="assetCount" role="status"></span><button class="workspace-button" data-action="asset-import">${icon('import')} Dosyadan ekle</button><button class="workspace-button" data-action="asset-url">${icon('link')} URL ekle</button></div><div id="assetCategories" class="library-tabs media-category-tabs" role="tablist" aria-label="Kütüphane kategorileri">${['',...categories].map(c=>`<button data-asset-category="${esc(c)}" role="tab" aria-selected="${!c}">${esc(c||'Tümü')}</button>`).join('')}</div><div id="assetChoices" class="asset-choice-list"></div><div id="assetPages" class="media-pagination"></div>`;
        dialog.querySelector('.asset-toolbar').insertAdjacentHTML('afterend',`<div class="media-kind-tabs asset-kind-tabs" role="group" aria-label="Kütüphane medya türü">${[['','Tümü'],['video','Videolar'],['audio','Sesler'],['image','GIF / Görseller']].map(([id,label])=>`<button class="workspace-button" data-asset-kind="${id}" aria-pressed="${kind===id}">${label}</button>`).join('')}</div>`);
        const draw=()=>{
            stopSoundPreview();
            dialog.dataset.kind=kind;
            const q=$('assetSearch').value.toLocaleLowerCase('tr'),list=assets.filter(item=>(!kind||item.kind===kind)&&(!selected||(item.category||'Genel')===selected)&&[item.title,item.category].join(' ').toLocaleLowerCase('tr').includes(q)),pages=Math.max(1,Math.ceil(list.length/24));page=Math.min(page,pages-1);
            $('assetCount').textContent=`${list.length} medya`;
            $('assetChoices').innerHTML=list.slice(page*24,page*24+24).map(item=>`<button class="asset-choice" data-asset="${esc(item.id)}" data-hover-media="${esc(item.id)}"><span class="asset-poster">${item.kind==='audio'?icon('audio-lines'):`<iframe loading="lazy" tabindex="-1" title="${esc(item.title)} ön izlemesi" src="${esc(mediaPreviewUrl(item,'poster'))}" allow="autoplay"></iframe>`}<span class="asset-play">${icon('play')}</span></span><span class="asset-title"><strong>${esc(item.title)}</strong><small>${esc(item.category||'Genel')} · ${item.kind==='audio'?'Ses':item.kind==='image'?'GIF / Görsel':'Video'}</small></span><span class="asset-add">${icon('plus')}</span></button>`).join('')||'<p class="workspace-empty">Medya bulunamadı.</p>';
            $('assetPages').innerHTML=pages>1?`<button class="workspace-icon" data-asset-page="${page-1}" ${page===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><span>${page+1} / ${pages}</span><button class="workspace-icon" data-asset-page="${page+1}" ${page===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`:'';
            $('assetChoices').classList.toggle('sound-choices',kind==='audio');
            $('assetChoices').querySelectorAll('[data-asset]').forEach(button=>{const item=assets.find(item=>item.id===button.dataset.asset);if(item.kind!=='audio')return;const row=document.createElement('article');row.className='asset-sound-row';row.innerHTML=`<button class="workspace-icon" data-sound-preview="${esc(item.id)}" aria-pressed="false" title="Sesi dinle / durdur" aria-label="${esc(item.title)} sesini dinle">${icon('play')}</button><div><strong>${esc(item.title)}</strong><small>${esc(item.category||'Genel')} · Ses</small></div><button class="workspace-button" ${item.libraryAsset?'data-library-asset':'data-asset'}="${esc(item.id)}">${icon('plus')} Seç</button>`;button.replaceWith(row);});
            $('assetChoices').querySelectorAll('[data-asset]').forEach(button=>{if(assets.find(item=>item.id===button.dataset.asset)?.libraryAsset){button.dataset.libraryAsset=button.dataset.asset;delete button.dataset.asset;}});
            bindMediaHovers($('assetChoices'));window.lucide?.createIcons();
        };
        dialog.onclick=event=>{const category=event.target.closest('[data-asset-category]'),pager=event.target.closest('[data-asset-page]');if(category){selected=category.dataset.assetCategory;page=0;dialog.querySelectorAll('[data-asset-category]').forEach(b=>b.setAttribute('aria-selected',b===category));draw();}if(pager){page=Number(pager.dataset.assetPage);draw();}};
        $('assetSearch').addEventListener('input',()=>{page=0;draw();});draw();dialog.showModal();$('assetSearch').focus();
        dialog.querySelectorAll('[data-asset-kind]').forEach(button=>button.addEventListener('click',()=>{kind=button.dataset.assetKind;page=0;dialog.querySelectorAll('[data-asset-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));draw();}));
        dialog.addEventListener('close',stopSoundPreview,{once:true});
        if(initialKind==='audio')dialog.querySelector('#assetPages').insertAdjacentHTML('beforebegin',soundStarters());
    }
    function giftMarkup(id){const gift=state.gifts.find(g=>String(g.id)===String(id));return gift?`<img src="${esc(gift.image)}" alt=""><span>${esc(gift.name)} · ${esc(gift.coins)} coin</span>`:`<span>${id?'Hediye #'+esc(id):'Hediye seçilmedi'}</span>`;}
    const royalGiftPicker=()=>typeof widgetSettingsTarget!=='undefined'&&['raconking','streambeauty','streamhandsome','raconlist'].includes(widgetSettingsTarget?.id);
    window.widgetGiftSummary=id=>id?giftMarkup(id):`<span>${royalGiftPicker()?'Hediye seçilmedi':'Tüm hediyeler'}</span>`;
    window.widgetGiftPickerOpen=()=>openGiftPicker('widget');
    async function openGiftPicker(target='media'){
        if(!state.gifts.length)state.gifts=await api.orbitHediyeKatalogu();
        const dialog=$('giftPicker');dialog.dataset.target=target;dialog.dataset.field=target==='widget'&&/^gift[1-8]$/.test(window.widgetGiftActiveField||'')?window.widgetGiftActiveField:'giftId';const selected=$(target==='entry'?'entryVideoForm':target==='widget'?'widgetSettingsForm':target==='speech'?'speechForm':'mediaEditorForm').elements[dialog.dataset.field].value,emptyLabel=target==='entry'?'Hediye seçilmedi':target==='widget'?(royalGiftPicker()||dialog.dataset.field!=='giftId'?'Hediye seçilmedi':'Tüm hediyeler'):'Hediye yok';let page=0;
        dialog.innerHTML=`<header><h2>Hediye Kataloğu</h2><button class="workspace-icon" data-action="close-gifts" title="Kapat" aria-label="Hediye kataloğunu kapat">${icon('x')}</button></header><label class="workspace-search">${icon('search')}<input id="giftSearch" type="search" placeholder="Hediye adı, ID veya coin" aria-label="Hediye ara"></label><div class="gift-choice-list" id="giftChoices"></div><p id="giftPickerStatus" role="status"></p>`;
        const draw=()=>{const query=$('giftSearch').value.trim().toLocaleLowerCase('tr');const gifts=window.TikMNGGiftCatalog.group(state.gifts,query);const pages=Math.max(1,Math.ceil(gifts.length/60));page=Math.min(page,pages-1);$('giftChoices').innerHTML=(['media','widget'].includes(target)?`<button class="gift-choice" data-gift-choice="" aria-pressed="${!selected}">${icon(target==='widget'?'layers':'ban')}${emptyLabel}</button>`:'')+gifts.slice(page*60,page*60+60).map(g=>`<button class="gift-choice" data-coins="${Number(g.coins||0)}" ${g.variants.length>1?'data-gift-variants':'data-gift-choice'}="${esc(g.id)}" aria-pressed="${String(g.id)===selected}"><img loading="lazy" src="${esc(g.image)}" alt="${esc(g.name)}"><span>${esc(g.name)}</span><small>${esc(g.coins)} coin · ${g.variants.length>1?g.variants.length+' kod':'#'+esc(g.id)}</small></button>`).join('');$('giftPickerStatus').innerHTML=`${gifts.length} hediye · ${page+1} / ${pages} <button class="workspace-icon" data-gift-page="${page-1}" ${page===0?'disabled':''} title="Önceki sayfa" aria-label="Önceki sayfa">${icon('chevron-left')}</button><button class="workspace-icon" data-gift-page="${page+1}" ${page===pages-1?'disabled':''} title="Sonraki sayfa" aria-label="Sonraki sayfa">${icon('chevron-right')}</button>`;window.lucide?.createIcons();};
        dialog.onclick=event=>{
            const variants=event.target.closest('[data-gift-variants]');
            if(variants){const gift=state.gifts.find(g=>String(g.id)===variants.dataset.giftVariants),group=state.gifts.filter(g=>g.visualGroup===gift.visualGroup);$('giftChoices').innerHTML=`<div style="grid-column:1/-1"><button class="workspace-button" data-gift-back>${icon('arrow-left')} Geri</button><img src="${esc(gift.image)}" alt="" style="display:block;width:80px;height:80px;object-fit:contain;margin:16px auto">${group.map(g=>`<button class="gift-choice" data-gift-choice="${esc(g.id)}"><span>${esc(g.name)}</span><small>${esc(g.coins)} coin · #${esc(g.id)}</small></button>`).join('')}</div>`;window.lucide?.createIcons();return;}
            if(event.target.closest('[data-gift-back]')){draw();return;}
            const button=event.target.closest('[data-gift-page]');if(button){page=Number(button.dataset.giftPage);draw();$('giftChoices').scrollTop=0;}
        };
        $('giftSearch').addEventListener('input',()=>{page=0;draw();});draw();dialog.showModal();$('giftSearch').focus();
    }
    async function editMedia(id){
        if(!state.gifts.length)state.gifts=await api.orbitHediyeKatalogu();
        const item=state.data.media.find(item=>item.id===id)||{title:'',category:'Genel',giftId:'',startSeconds:0,endSeconds:0,volume:0.8,cooldownSeconds:0,enabled:true,gameId:state.game||'',kind:'video'};
        state.media=item;state.mediaDuration=0;
        if(!id&&!state.game)item.kind=state.view==='sounds'?'audio':state.mediaKind==='image'?'image':'video';
        const dialog=$('mediaEditor');
        dialog.innerHTML=`<form id="mediaEditorForm"><header><div><small class="muted">${esc(item.gameId?state.data.games.find(g=>g.id===item.gameId)?.ad||'Oyuna özel':'Genel yayın')}</small><h2>Medya Eylemi</h2></div><button type="button" class="workspace-icon" data-action="close-media" title="Kapat" aria-label="Kapat">${icon('x')}</button></header><div class="media-editor-layout"><div class="media-preview-panel">${id?`<iframe class="media-editor-preview" src="${esc(mediaPreviewUrl(item))}" title="Video ön izlemesi" allow="autoplay"></iframe>`:`<label>Medya türü<select name="kind"><option value="video">Video</option><option value="audio">Ses</option><option value="image">GIF / Görsel</option></select></label><label>HTTPS medya bağlantısı<input name="url" type="url" required placeholder="https://.../video.mp4"></label>`}<div class="clip-timeline" ${item.kind==='image'?'hidden':''}><div class="trim-caption"><span id="trimSelection">00:00 – 00:00</span><span id="trimDuration">Süre bekleniyor</span></div><div class="trim-track" id="trimTrack"><input id="trimStart" type="range" aria-label="Klip başlangıcı" min="0" max="60" step="0.1" value="${item.startSeconds||0}"><input id="trimEnd" type="range" aria-label="Klip bitişi" min="0" max="60" step="0.1" value="${item.endSeconds||60}"></div><div class="settings-columns"><label>Başlangıç (sn)<input name="startSeconds" type="number" min="0" max="86400" step="0.1" value="${item.startSeconds||0}"></label><label>Bitiş (sn, 0: tamamı)<input name="endSeconds" type="number" min="0" max="86400" step="0.1" value="${item.endSeconds||0}"></label></div>${id?`<button type="button" class="workspace-button clip-preview-command" data-action="preview-clip">${icon('play')} Seçili kısmı oynat</button>`:''}</div>${id?`<div class="media-private-link"><label>Eylem bağlantısı<input readonly value="${esc(broadcastURL(item))}"></label><button type="button" class="workspace-icon" title="Eylem bağlantısını kopyala" aria-label="Eylem bağlantısını kopyala" data-copy="${esc(broadcastURL(item))}">${icon('copy')}</button></div>`:''}</div><div class="media-editor-fields"><div class="settings-columns"><label>Eylem adı<input name="title" required maxlength="160" value="${esc(item.title)}"></label><label>Kategori<input name="category" maxlength="80" value="${esc(item.category)}" list="mediaCategories"><datalist id="mediaCategories">${['Racon','Oryantal','Takım Videoları','Harita Oyunları','Genel'].map(c=>`<option value="${c}">`).join('')}</datalist></label></div><input type="hidden" name="giftId" value="${esc(item.giftId)}"><label>Hediye tetikleyicisi</label><button type="button" class="gift-selector" id="chosenGift" data-action="choose-gift">${giftMarkup(item.giftId)}${icon('chevron-down')}</button><label>Medya sesi <output id="mediaVolumeLabel">${Math.round((item.volume??0.8)*100)}%</output><input name="volume" type="range" min="0" max="1" step="0.01" value="${item.volume??0.8}"></label><div class="settings-columns"><label>Bekleme (sn)<input name="cooldownSeconds" type="number" min="0" max="3600" value="${item.cooldownSeconds||0}"></label><label>Oynatma limiti (0: sınırsız)<input name="playLimit" type="number" min="0" max="10000" value="${item.playLimit||0}"></label><label>Görsel süresi (sn)<input name="displaySeconds" type="number" min="0.1" max="3600" step="0.1" value="${item.displaySeconds||5}"></label></div><div class="media-toggles"><label class="toggle-label"><input type="checkbox" name="enabled" ${item.enabled?'checked':''}> Yayında etkin</label><label class="toggle-label"><input type="checkbox" name="interrupt" ${item.interrupt?'checked':''}> Sonraki eyleme geç</label><label class="toggle-label"><input type="checkbox" name="fade" ${item.fade?'checked':''}> Yumuşak giriş / çıkış</label><label class="toggle-label"><input type="checkbox" name="combineGifts" ${item.combineGifts?'checked':''}> Hediye kombinasyonları</label></div></div></div><footer><button type="button" class="workspace-button" data-action="close-media">Vazgeç</button>${id?`<button type="button" class="workspace-button" data-action="editor-test">${icon('play')} Kaydet ve Test Et</button>`:''}<button type="submit" class="workspace-button primary">${icon('check')} Kaydet</button></footer><p id="mediaEditorError" role="alert"></p></form>`;
        if(!dialog.open)dialog.showModal();window.lucide?.createIcons();const form=$('mediaEditorForm');if(form.elements.kind){for(const option of [...form.elements.kind.options])if(!mediaInView({kind:option.value}))option.remove();form.elements.kind.value=item.kind;}form.elements.volume.addEventListener('input',()=>{$('mediaVolumeLabel').textContent=Math.round(form.elements.volume.value*100)+'%';});
        const publicLink=dialog.querySelector('.media-private-link');if(publicLink){publicLink.querySelector('label').firstChild.textContent='HTTPS eylem bağlantısı';publicLink.querySelector('input').placeholder='HTTPS yayın bağlantısı henüz hazır değil';publicLink.querySelector('[data-copy]').disabled=!broadcastURL(item);}
        form.elements.volume.addEventListener('change',()=>previewTrim());
        $('trimStart').addEventListener('input',()=>updateTrim('start'));$('trimEnd').addEventListener('input',()=>updateTrim('end'));
        form.elements.startSeconds.addEventListener('change',()=>updateTrim('number'));form.elements.endSeconds.addEventListener('change',()=>updateTrim('number'));updateTrim();
        form.addEventListener('submit',event=>{event.preventDefault();saveMediaEditor(false);});
    }
    async function saveMediaEditor(test){
        const form=$('mediaEditorForm');if(!form.reportValidity())return;
        const f=form.elements,buttons=[...form.querySelectorAll('footer button')];buttons.forEach(button=>button.disabled=true);
        try{
            const item=state.media;state.data=await call('media-save',{...item,title:f.title.value,category:f.category.value,trigger:'gift',giftId:f.giftId.value,startSeconds:Number(f.startSeconds.value),endSeconds:Number(f.endSeconds.value)||null,volume:Number(f.volume.value),cooldownSeconds:Number(f.cooldownSeconds.value),enabled:f.enabled.checked,playLimit:Number(f.playLimit.value),displaySeconds:Number(f.displaySeconds.value),interrupt:f.interrupt.checked,fade:f.fade.checked,combineGifts:f.combineGifts.checked,...(f.url?{url:f.url.value,kind:f.kind.value}:{})});
            if(test){state.media=state.data.media.find(record=>record.id===item.id);const result=await call('media-test',{id:item.id});notify(result.receivers>0?'Test bağlı yayın kaynağına gönderildi.':'Ön izleme testi gönderildi. OBS / TikTok yayın kaynağı henüz bağlı değil.');}
            else{$('mediaEditor').close();render();notify('Medya eşleştirmesi kaydedildi.');}
        }catch(error){$('mediaEditorError').textContent=error.message;}finally{buttons.forEach(button=>button.disabled=false);}
    }
    async function act(fn){try{await fn();}catch(error){notify(error.message,true);}}
    async function editAddedMedia(before){
        const added=state.data.media.find(item=>!before.has(item.id));
        if(added){state.mediaSection='actions';state.mediaScope='';state.mediaSearch='';state.mediaCategory='';state.mediaKind='';state.mediaPage=0;}
        render();if(added)await editMedia(added.id);
    }
    async function importMedia(kind=state.game?'':state.view==='sounds'?'audio':state.mediaKind==='image'?'image':'video'){
        const before=new Set(state.data.media.map(item=>item.id));state.data=await call('media-import',{gameId:state.game||'',...(kind?{kind}:{})});
        await editAddedMedia(before);
    }
    async function installGame(id){
        if(gameBusy(id))return;
        installRequests.add(id);
        state.progress.set(id,{phase:'Hazırlanıyor',percent:null});render();
        try{
            const game=state.data.games.find(item=>item.id===id);
            const repair=game?.installed===true&&game.updateAvailable!==true;
            let result,lastInstalled;
            for(let attempt=0;attempt<3;attempt++){
                result=id==='gelene-gecene'?await api.oyunKur(id):await call('install',{id,repair:attempt===0&&repair});
                if(result?.basarili!==true)throw new Error(result?.hata||'Oyun kurulumu doğrulanamadı.');
                await refresh(id==='gelene-gecene'?'arena-demo-refresh':'snapshot',{background:true});
                const installed=state.data.games.find(item=>item.id===id);
                if(!installed?.updateAvailable)break;
                if(lastInstalled===result.installedVersion||attempt===2)throw new Error('Güncel paket henüz alınamadı. Mevcut oyun ve ayarların korunuyor.');
                lastInstalled=result.installedVersion;
                state.progress.set(id,{phase:'Yeni paket alınıyor',percent:null});render();
            }
            notify(game?.updateAvailable
                ? result.updated ? `Oyun ${result.installedVersion} sürümüne güncellendi.` : 'Oyun zaten güncel.'
                : 'Oyun kurulumu tamamlandı.');
        }
        finally{
            installRequests.delete(id);
            state.progress.delete(id);
            if(state.game===id||(!state.game&&state.view==='downloads'))render();
        }
    }
    async function click(event){const el=event.target.closest('button');if(!el)return;await act(async()=>{
        if(el.hasAttribute('data-workspace-retry')){el.disabled=true;await loadWorkspace();return;}
        if(el.dataset.action==='arena-demo-refresh'){el.disabled=true;try{await refresh('arena-demo-refresh');}finally{el.disabled=false;}return;}
        if(el.dataset.action==='game-gift-designer'){window.hediyeTasarimiAc?.({gameId:el.dataset.gameId,gameName:el.dataset.gameName});return;}
        if(el.hasAttribute('data-announcement-widgets')){dismissGameAnnouncement();state.view='widgets';state.game=null;state.widgetPage=0;state.widgetInfo=await api.widgetBilgisi();render();scrollWorkspaceTop();return;}
        if(el.hasAttribute('data-announcement-close')){dismissGameAnnouncement();return;}
        if(el.dataset.announcementOpen||el.dataset.announcementDownload){const id=el.dataset.announcementOpen||el.dataset.announcementDownload,download=Boolean(el.dataset.announcementDownload);dismissGameAnnouncement();state.view='games';state.game=id;render();scrollWorkspaceTop();if(download)await installGame(id);return;}
        if(el.dataset.remotePreview){await previewRemoteSound(el.dataset.remotePreview,el);return;}
        if(el.hasAttribute('data-remote-page')){state.remotePage=Math.max(0,Number(el.dataset.remotePage)||0);renderMediaLists();return;}
        if(el.dataset.workspaceView){state.game=null;state.view=el.dataset.workspaceView;state.mediaSection='library';state.mediaScope='';state.mediaSearch='';state.mediaCategory='';state.mediaKind='';state.mediaPage=0;state.soundPage=0;state.videoPage=0;if(state.view==='widgets')state.widgetInfo=await api.widgetBilgisi();render();scrollWorkspaceTop();return;}
        if(el.dataset.mediaSection){state.mediaSection=el.dataset.mediaSection;state.mediaSearch='';state.mediaCategory='';state.mediaPage=0;render();document.querySelector(`[data-media-section="${state.mediaSection}"]`)?.focus();return;}
        if(el.hasAttribute('data-video-page')){state.videoPage=Math.max(0,Number(el.dataset.videoPage)||0);renderMediaLists();return;}
        if(el.hasAttribute('data-sound-page')){state.soundPage=Math.max(0,Number(el.dataset.soundPage)||0);renderMediaLists();return;}
        if(el.dataset.libraryAsset){const before=new Set(state.data.media.map(item=>item.id));state.data=await call('media-library-add',{id:el.dataset.libraryAsset,gameId:state.game||''});if($('mediaAssetPicker').open)$('mediaAssetPicker').close();await editAddedMedia(before);return;}
        if(el.dataset.soundPreview){previewSound(el.dataset.soundPreview,el);return;}
        if(el.dataset.builtinPreview){await previewBuiltin(el.dataset.builtinPreview,el);return;}
        if(el.dataset.soundAdd){const before=new Set(state.data.media.map(item=>item.id));state.data=await call('media-sound-add',{id:el.dataset.soundAdd,gameId:state.game||''});if($('mediaAssetPicker').open)$('mediaAssetPicker').close();await editAddedMedia(before);return;}
        if(el.dataset.action==='sound-library'){await openMediaLibrary('audio');return;}
        if(el.hasAttribute('data-gift-choice')){const id=el.dataset.giftChoice,target=$('giftPicker').dataset.target,speech=target==='speech',form=$(target==='entry'?'entryVideoForm':target==='widget'?'widgetSettingsForm':speech?'speechForm':'mediaEditorForm'),input=form.elements[$('giftPicker').dataset.field||'giftId'];input.value=id;input.dispatchEvent(new Event('change',{bubbles:true}));if(target==='widget')input.closest('.widget-gift-field').querySelector('[data-widget-gift]').innerHTML=(!id&&/^gift[1-8]$/.test(input.name)?'Hediye seçilmedi':window.widgetGiftSummary(id))+icon('chevron-down');else if(target!=='entry')$(speech?'speechGift':'chosenGift').innerHTML=giftMarkup(id)+icon('chevron-down');$('giftPicker').close();window.lucide?.createIcons();return;}
        if(el.dataset.action==='speech-gift'){openGiftPicker('speech');return;}
        if(el.hasAttribute('data-media-page')){state.mediaPage=Math.max(0,Number(el.dataset.mediaPage)||0);renderMediaLists();return;}
        if(el.hasAttribute('data-back')){state.game=null;render();scrollWorkspaceTop();return;}
        if(el.dataset.open){const sourceRect=el.getBoundingClientRect();state.game=el.dataset.open;state.mediaSearch='';state.mediaCategory='';state.mediaKind='';state.mediaPage=0;render();scrollWorkspaceTop();const target=$('workspaceBody')?.querySelector('.game-detail-cover');if(target)animateWinterSnowball(sourceRect,target.getBoundingClientRect());return;}
        if(el.dataset.play){await window.oynaButonu(el.dataset.play);return;}
        if(el.dataset.install){await installGame(el.dataset.install);return;}
        if(el.dataset.cancel){await call('cancel',{id:el.dataset.cancel});return;}
        if(el.dataset.remove){if(confirm('Oyunun kurulu paketleri kaldırılsın mı? Kayıtlı ayar ve yedekleri koruyacağız.')){await call('remove',{id:el.dataset.remove});await refresh();}return;}
        if(el.dataset.viewerWishes==='fetih'){const guide=document.getElementById('fetihWishes');if(guide && !guide.open)guide.showModal();return;}
        if(el.dataset.giftGuide){el.disabled=true;try{const result=await call('gift-guide-save',{id:el.dataset.giftGuide});if(result.saved)notify('Hazır hediye görseli indirildi.');}finally{el.disabled=false;}return;}
        if(el.dataset.copyWidget){
            const item=state.widgetInfo?.widgets.find(item=>item.id===el.dataset.copyWidget);
            const url=item&&widgetUrl(item);
            if(!url){notify('HTTPS yayın bağlantısı henüz hazır değil.',true);return;}
            await navigator.clipboard.writeText(url);
            notify(item.name+' bağlantısı kopyalandı.');
            return;
        }
        if(el.dataset.testWidget){const frame=el.closest('[data-widget-card]')?.querySelector('iframe');if(frame?.getAttribute('src'))frame.contentWindow.postMessage({type:'tikmng-widget-audition'},new URL(frame.src).origin);const result=await api.widgetStudioTest(el.dataset.testWidget,'1');notify(result.basarili?'Test olayı gönderildi. Gerçek yayın puanları değişmedi.':result.hata,!result.basarili);return;}
        if(el.dataset.copy){await navigator.clipboard.writeText(el.dataset.copy);notify('Bağlantı kopyalandı.');return;}
        if(el.dataset.url){await api.hariciLinkAc(el.dataset.url);return;}
        if(el.dataset.folder){state.data=await call('folder',{kind:el.dataset.folder});if(!state.data.canceled)render();else await refresh();return;}
        if(el.dataset.editMedia){await editMedia(el.dataset.editMedia);return;}
        if(el.dataset.asset){const before=new Set(state.data.media.map(item=>item.id));state.data=await call('media-duplicate',{id:el.dataset.asset,gameId:state.game||''});$('mediaAssetPicker').close();render();const added=state.data.media.find(item=>!before.has(item.id));if(added)await editMedia(added.id);return;}
        if(el.dataset.testMedia){await call('media-test',{id:el.dataset.testMedia});notify('Video test olayı gönderildi.');return;}
        if(el.dataset.deleteMedia){if(confirm('Bu medya eşleştirmesi kaldırılsın mı?')){state.data=await call('media-remove',{id:el.dataset.deleteMedia});render();}return;}
        if(el.dataset.mediaBackground){state.data=await call('media-background',{enabled:el.dataset.mediaBackground==='true'});render();return;}
        if(el.dataset.downloadMedia){el.disabled=true;try{const before=new Set(state.data.media.map(item=>item.id));state.data=await call('media-remote',{id:el.dataset.downloadMedia,gameId:state.game||''});await editAddedMedia(before);}finally{el.disabled=false;}return;}
        if(el.dataset.widget){await window.widgetAyarlariDogrudanAc?.(el.dataset.widget);return;}
        if(el.dataset.voiceSelect){selectSpeechVoice(el.dataset.voiceSelect);return;}
        if(el.dataset.action==='speech-read'){const text=$('speechTryText').value.trim();if(!text)return;stopSpeech();state.queue.push({text,settings:{...speechValues()}});speakNext();return;}
        if(el.dataset.voiceInstall){el.disabled=true;try{state.speechDraft=speechValues();state.speechCatalog=await call('speech-pack-install',{id:el.dataset.voiceInstall});state.voices=state.speechCatalog.voices||[];render();const voice=state.voices.find(voice=>voice.id===el.dataset.voiceInstall);if(voice)selectSpeechVoice(voice.voiceURI);notify('Ses indirildi ve seçildi. Kaydet ile canlı sohbete uygula.');}finally{el.disabled=false;}return;}
        if(el.dataset.voiceRemove){stopSpeech();state.speechCatalog=await call('speech-pack-remove',{id:el.dataset.voiceRemove});state.voices=state.speechCatalog.voices||[];render();return;}
        if(el.dataset.voiceTest){selectSpeechVoice(el.dataset.voiceTest);await previewSpeechVoice(el.dataset.voiceTest);return;}
        if(el.dataset.voiceSampleDownload){const result=await call('speech-preview-save',{voiceURI:el.dataset.voiceSampleDownload});if(result.saved)notify('Ses örneği kaydedildi.');return;}
        if(el.dataset.action==='speech-refresh'){el.disabled=true;try{await updateVoices(true);render();}finally{el.disabled=false;}return;}
        if(el.dataset.action==='speech-local-select'){el.disabled=true;try{state.speechDraft=speechValues();const result=await call('speech-local-select');if(!result.canceled){stopSpeech();state.speechCatalog=result;state.voices=result.voices||[];state.speechDraft={...state.speechDraft,provider:'chatterbox',voiceURI:state.voices.find(voice=>voice.provider==='chatterbox')?.voiceURI||'',voicePreset:'natural'};render();notify('10 doğal Türkçe konuşmacı hazır.');}}finally{el.disabled=false;}return;}
        if(el.dataset.naturalVoice){const voiceId=el.dataset.naturalVoice,id='chatterbox:'+voiceId;const engineReady=state.speechCatalog?.providers?.chatterbox?.engineReady||state.voices.some(voice=>voice.provider==='chatterbox');if(!engineReady&&!confirm('Bu gelişmiş ses ilk kez kurulurken yaklaşık '+((state.speechCatalog?.downloadPack?.commonBytes||0)/1073741824).toFixed(2)+' GB ortak motor indirir. Daha küçük ve hızlı Okur / EMA seçenekleri de var. Büyük motor kurulsun mu?'))return;state.speechDraft=speechValues();state.voiceProgress.set(id,{id,voiceId,phase:'preparing'});renderSpeechLibrary();window.lucide?.createIcons();try{state.speechCatalog=await call('speech-natural-install',{voiceId});state.voices=state.speechCatalog.voices||[];state.voiceProgress.set(id,{id,voiceId,phase:'complete'});render();notify('Seçilen doğal Türkçe ses hazır.');}catch(error){state.voiceProgress.set(id,{id,voiceId,phase:'error'});render();throw error;}return;}
        if(el.dataset.action==='speech-natural-cancel'){await call('speech-natural-cancel');return;}
        if(el.dataset.action==='speech-clear'){stopSpeech();state.speechCatalog=await call('speech-configure',{clear:true});state.voices=state.speechCatalog.voices||[];render();return;}
        if(el.dataset.action==='overlay-reconnect'){el.disabled=true;try{state.data=await call('overlay-reconnect');render();notify('HTTPS yayın bağlantısı kontrol ediliyor.');}finally{el.disabled=false;}return;}
        switch(el.dataset.action){case'media-library':await openMediaLibrary();break;case'close-assets':$('mediaAssetPicker').close();break;case'asset-import':$('mediaAssetPicker').close();await importMedia();break;case'asset-url':$('mediaAssetPicker').close();await editMedia(null);break;case'preview-clip':previewTrim(true);break;case'choose-gift':openGiftPicker();break;case'close-gifts':$('giftPicker').close();break;case'editor-test':await saveMediaEditor(true);break;case'refresh':await refresh('refresh');notify(state.data.catalogError||'İçerikler güncellendi.',Boolean(state.data.catalogError));break;case'media-import':await importMedia(el.dataset.importKind);break;case'media-folder':state.data=await call('media-folder');render();break;case'media-new':await editMedia(null);break;case'close-media':$('mediaEditor').close();$('mediaEditor').replaceChildren();break;case'widget-connect':window.tiktokHesapPanelAc();break;case'update':await window.guncellemeKontrolEt();break;case'license':window.yeniLisansGir();break;case'speech-stop':stopSpeech();break;case'speech-test':await previewSpeechVoice(speechValues().voiceURI);break;}
    });}
    document.addEventListener('DOMContentLoaded',()=>{
        if(!api?.workspace)return;
        const host=document.createElement('div');host.id='workspaceRoot';host.innerHTML=`<aside class="workspace-sidebar"><div class="workspace-brand"><img src="assets/icon-v4.png" width="58" height="58" alt=""></div><span class="workspace-brand-name">TikMnG</span><nav aria-label="Ana menü">${[['games','gamepad-2'],['widgets','panels-top-left'],['media','clapperboard'],['speech','audio-lines'],['downloads','download'],['settings','settings-2']].map(([id,i])=>`<button data-workspace-view="${id}">${icon(i)} ${labels[id]}</button>`).join('')}</nav><div class="sidebar-bottom"><button data-action="widget-connect">${icon('radio')} Yayın hesabı</button><span id="workspaceVersion"></span></div></aside><div class="workspace-content"><header class="workspace-header"><div><small id="workspaceBreadcrumb">TIKMNG / YAYIN MERKEZİ</small><h1 id="workspaceTitle">Oyunlar</h1></div><div class="header-commands"><small id="workspaceEdition" class="preview-edition" hidden>TEST SÜRÜMÜ</small><span id="workspaceLive" class="live-label">Yayın kapalı</span><button class="workspace-button" data-action="widget-connect">${icon('radio')} Yayın hesabı</button></div></header><main id="workspaceBody"><p class="workspace-empty">Kütüphane hazırlanıyor…</p></main></div><div id="workspaceNotice" role="status" hidden></div><dialog id="mediaEditor"></dialog><dialog id="giftPicker"></dialog>`;
        const designerButton=document.createElement('button');designerButton.dataset.action='gift-designer';designerButton.innerHTML=icon('image-plus')+' Hediye Tasarımı';
        designerButton.addEventListener('click',()=>window.hediyeTasarimiAc?.());
        host.querySelector('.workspace-sidebar nav').appendChild(designerButton);
        const contacts=document.createElement('div');contacts.className='workspace-support';
        const message='Merhabalar, TikMnG oyunlarınız hakkında bir önerim var veya yaşadığım bir sorun için destek almak istiyorum.';
        contacts.innerHTML=`<button class="workspace-icon" data-url="https://wa.me/905315124018?text=${encodeURIComponent(message)}" title="WhatsApp destek" aria-label="WhatsApp destek">${icon('message-circle')}</button><button class="workspace-icon" data-url="https://www.tiktok.com/@maNgao7tv" title="TikMnG TikTok profili" aria-label="TikMnG TikTok profili">${icon('music-2')}</button>`;
        const sidebarBottom = host.querySelector('.sidebar-bottom');
        const licenseCard = $('headerLicense');
        if (licenseCard) {
            licenseCard.className = 'workspace-license';
            sidebarBottom.prepend(licenseCard, contacts);
        } else {
            sidebarBottom.prepend(contacts);
        }
        const entryButton=document.createElement('button');entryButton.dataset.workspaceView='entryvideos';entryButton.innerHTML=icon('video')+' Özel Giriş Videoları';host.querySelector('.workspace-sidebar nav').append(entryButton);
        document.querySelector('.main').prepend(host);host.addEventListener('click',click);
        host.addEventListener('keydown',event=>{const tab=event.target.closest('[data-media-section]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...host.querySelectorAll('[data-media-section]')],index=tabs.indexOf(tab),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();});
        window.addEventListener('tikmng-notice',event=>{if(typeof event.detail?.text==='string')notify(event.detail.text,Boolean(event.detail.error));});
        host.insertAdjacentHTML('beforeend','<dialog id="mediaAssetPicker"></dialog>');
        host.insertAdjacentHTML('beforeend','<dialog id="gameAnnouncement" aria-labelledby="gameAnnouncementTitle"></dialog>');
        $('gameAnnouncement').addEventListener('cancel',event=>{event.preventDefault();act(dismissGameAnnouncement);});
        $('gameAnnouncement').addEventListener('close',()=>{if($('gameAnnouncement').dataset.announcementId)act(dismissGameAnnouncement);});
        $('gameAnnouncement').addEventListener('animationiteration',event=>{
            const image=event.target;
            if(event.animationName!=='announcementGiftFlight'||!image.matches('.announcement-gift'))return;
            const used=new Set([...image.parentNode.querySelectorAll('.announcement-gift')].map(node=>node.dataset.giftId||node.getAttribute('src').split('/').pop().replace('.png','')));
            const choices=window.TikMNGGiftCatalog.group(state.gifts),usedVisuals=new Set(state.gifts.filter(g=>used.has(String(g.id))).map(g=>g.visualGroup||g.id));
            const next=choices.find(gift=>!usedVisuals.has(gift.visualGroup||gift.id)&&Number(gift.id)>Number(image.dataset.giftCursor||0))||choices.find(gift=>!usedVisuals.has(gift.visualGroup||gift.id));
            if(next){image.src=`gift-assets/${next.id}.png`;image.dataset.giftId=String(next.id);image.dataset.giftCursor=String(next.id);}
        });
        host.querySelector('[data-workspace-view="media"]').insertAdjacentHTML('afterend',`<button data-workspace-view="sounds">${icon('music-2')} ${labels.sounds}</button>`);
        window.addEventListener('message',event=>{const preview=soundPreview;if(preview?.frame&&event.source===preview.frame.contentWindow&&event.origin===new URL(preview.frame.src).origin&&event.data?.type==='tikmng-media-preview-ended'&&event.data.id===preview.id)stopSoundPreview();});
        window.addEventListener('message',event=>{const frame=$('mediaEditor')?.querySelector('iframe');const data=event.data;if(!frame||event.source!==frame.contentWindow||event.origin!==new URL(frame.src).origin||data?.type!=='tikmng-media-metadata'||data.id!==state.media?.id)return;const duration=Number(data.duration);if(!Number.isFinite(duration)||duration<=0||duration>86400||duration===state.mediaDuration)return;state.mediaDuration=duration;const end=$('mediaEditorForm').elements.endSeconds;if(!Number(end.value))end.value=duration.toFixed(1);updateTrim();});
        $('mediaEditor').addEventListener('close',event=>{if(!event.target.open){event.target.replaceChildren();state.media=null;}});
        $('giftPicker').addEventListener('close',event=>event.target.replaceChildren());
        $('mediaAssetPicker').addEventListener('close',event=>{event.target.onclick=null;event.target.replaceChildren();});
        updateVoices();
        api.workspaceListen('voice-progress',updateVoiceProgress);
        api.workspaceListen('media-downloads',status=>{if(state.data){state.data.mediaDownloads=status;if(state.view==='downloads')renderDownloads($('workspaceBody'));}});
        window.addEventListener('pagehide',stopSpeech,{once:true});
        window.addEventListener('pagehide',stopSoundPreview,{once:true});
        api.workspaceListen('progress',p=>{if(['complete','error','cancelled'].includes(p.phase))state.progress.delete(p.oyun);else state.progress.set(p.oyun,p);if(state.game===p.oyun&&$('detailProgress'))$('detailProgress').innerHTML=progressMarkup(p.oyun);else if(state.view==='downloads')render();});
        api.workspaceListen('catalog',()=>{act(refreshCatalogInBackground);});api.workspaceListen('chat',chat);
        api.workspaceListen('overlay',status=>{if(state.data){const wasReady=state.data.overlayTransport?.ready;state.data.overlayTransport=status;const label=$('httpsServiceStatus');if(label)label.textContent=status.message;updateMediaConnection();if(wasReady!==status.ready)act(async()=>{state.widgetInfo=await api.widgetBilgisi();await refresh('snapshot',{background:true});});}});
        api.workspaceListen('live',status=>{state.widgetInfo={...state.widgetInfo,liveStatus:status};widgetHub?.update(state.widgetInfo);showLiveStatus(status,state.widgetInfo.channel);});
        api.workspaceListen('entry-status',status=>{if(state.data){state.data.entryVideoStatus=status;if(state.view==='entryvideos'){entryVideosUI.update(state.data);act(refreshCatalogInBackground);}}});
        void loadWorkspace();
        api.orbitHediyeKatalogu().then(gifts=>{state.gifts=gifts||[];const celebration=$('gameAnnouncement')?.querySelector('.announcement-celebration');if(celebration)celebration.innerHTML=announcementDecoration();if(['media','sounds'].includes(state.view)&&state.data)renderMediaLists();else if(state.view==='games'&&!state.game&&state.data){renderGames($('workspaceBody'));window.lucide?.createIcons();}}).catch(()=>{});
        let activeChannel;
        const connection=async()=>{try{const info=await api.widgetBilgisi();state.widgetInfo=info;widgetHub?.update(info);showLiveStatus(info.liveStatus||{},info.channel);if(activeChannel!==undefined&&activeChannel!==info.channel){stopSpeech();state.lastUsers.clear();dismissedAnnouncements.clear();await refresh();}activeChannel=info.channel;}catch{}};
        connection();const connectionTimer=setInterval(()=>{connection();updateMediaConnection();if(state.view==='entryvideos'&&state.data)call('entry-status').then(status=>{state.data.entryVideoStatus=status;entryVideosUI.update(state.data);}).catch(()=>{});},5000);window.addEventListener('pagehide',()=>clearInterval(connectionTimer),{once:true});
    });
    function showLiveStatus(status,channel){
        const label=$('workspaceLive');if(!label)return;
        label.className='live-label '+(status.status||'disconnected');const name=status.username||channel;
        const names={connected:'Canlı',connecting:'Yayın aranıyor',waiting:'Yayın bekleniyor',error:status.nextRetryAt?'Yeniden deneniyor':'Bağlantı hatası',disconnected:'Yayın kapalı'};
        label.textContent=(names[status.status]||'Yayın kapalı')+(name&&status.status!=='disconnected'?' · @'+name:'');label.title=status.message||'';
        const details=$('settingsConnectionStatus');if(details)details.textContent=status.message||'Yayın bağlantısı kapalı.';
    }
})();
