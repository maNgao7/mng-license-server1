# TikMnG Gönderi VS — 0.1.0

11 Aralık 2026: Gönderi VS, Launcher 8.0.23 ile ayrı bir yeni oyun olarak
hazırlandı. Turnuva bu Launcher yayınına dahil değildir. Steam kurulumu gerekmez.
Oyun paketini Launcher indirir ve kendi Electron motorunda açar. Yayın bağlantısı
Launcher'ın tek yetkili oturumundan paylaşılır; ikinci TikTok bağlantısı açılmaz.
Oyun ayarları Launcher kullanıcı verisinin `post-vs` klasöründedir ve oyun
paketinden ayrı korunur. Gönderiler, hediye barı, 1/2 sohbet oyları ve katılım
sırası için dört ayrı HTTPS widget görünümü vardır.

Masaüstünde **Gönderi VS** ve **Turnuva** ayrı kısayollarla açılır. Gönderi VS gönderi yarışmasını, Turnuva kendi yayın hesabını ve eleme aşamalarını açar. İki oyun ortak çalışma dosyalarını ve hazır HD önbelleğini kullanır. Oyunların yayın oturumları, ayarları ve widget bağlantıları ayrıdır.

- Gönderiler ve süre: seçilen kişinin aynı fotoğrafı küçük başlıkta ve büyük gönderi alanında, kullanıcı adı üstte görünür. Boş yuvalarda TikMnG logosu bulunur.
- Hediye barı: Teke Tek ile aynı, yalnız hediyeler. Gönderen adı veya profil kimliği yayın kaynağına aktarılmaz.
- Sohbet oylaması: ayrı bar. Varsayılan 1 sol, 2 sağ; her izleyici her turda bir kez oy verir. Kelimeler ve puan tur başlamadan değiştirilebilir. Aç/kapat tur sırasında da çalışır; kapatıldığında oy toplama durur ve bar gizlenir. Hediyeler bu barı etkilemez.
- Gönderi turunun kazananını sohbet oyları belirler. Hediye barı bu yarışmanın skorunu değiştirmez. Beraberlikte iki gönderi kalır; kazanan sonraki turda kendi tarafında kalır.
- Puan sesleri yalnız kontrol penceresinden bir kez çalar. Ayrı bar önizlemeleri aynı sesi tekrar oynatmaz. Ses düzeyi ve kapatma bulunur.

**Yayın:** kullanıcı adını yazıp Yayına bağlan'a basın. Ortak bağlantı ve profil modülleri kullanılır. Paylaşılan Launcher oturumu ortamı verilirse o oturuma abone olunur. Bağımsız masaüstü bağlantısında açık başka bir Launcher sahibi algılanırsa ikinci TikTok bağlantısı açılmaz; Launcher'ı kapatıp buradan bağlanabilirsiniz. Oyun açılması için yayında olmanız gerekmez. Yayın açık olmadığı halde bağlı gösterilmez.

**Deneme:** her gönderinin fotoğrafına tıklayın. Listeden ya da kullanıcı adı alanından oyuncu ekleyin. Süreyi seçip Turu başlat'a basın. Alttaki yerel test düğmeleri kayıtlı hediyeleri değiştirmez. Bunlar gerçek TikTok olayları değildir.

Dört kopyalama düğmesi, yayın hesabı seçildiğinde genel HTTPS OBS/LIVE Studio
adresleri verir. Bağımsız masaüstü önizlemesi ayrı bir geliştirme akışı olarak
korunur; aşağıdaki D: yolları yalnız bu yerel önizlemeye aittir.

Gönderi VS verileri D:/TikMnG-Post-VS-20261208/user-data altında, Turnuva verileri aynı üst dizindeki turnuva-user-data altında tutulur. Turnuva ilk açılışta eski turnuva ayarlarını içe alır. Hazır portreler karşı oyunun önbelleğinden okunabilir. Eşzamanlı bağımsız bağlantılar için iki farklı hesap kullanılır. Turnuva hediyeleri P1/P2 eşlemesini kullanır. Eksik can yenilenince ilgili can barında gerçek artış görünür.

Kontrol: `pwsh -NoProfile -File tests/release-gate.ps1`. Gerçek LIVE teslimi ayrıca canlı yayınla doğrulanmalıdır; yerel/sentetik testler bunun yerine geçmez.
