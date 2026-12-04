# Yönetici lisans kapasitesi — 4 Aralık 2026

## Ürün sözleşmesi

Genel yönetici toplam bireysel veya ajans lisansı adedi kotasına tabi değildir. Bir ajans anahtarının seçilen yayıncı kontenjanı, toplam oluşturulabilecek ajans sayısından farklıdır. Mevcut 1–1000 arası ajans kontenjanı ve cihaz/alt yayıncı yetkilendirmesi korunur. Süresiz lisans, sınırsız yayıncı koltuğu anlamına gelmez. Şifre, lisans anahtarı, satış ayarı, ücretli plan veya gerçek müşteri kaydı bu çalışmada değiştirilmez.

## Önceki sınırlar ve değişiklik

- Bireysel/ajans oluşturma rotalarında toplam adet sınırı yoktu. Ancak `server.js` içindeki tek şifreli yedeği 1.000.000 baytta reddeden kontrol büyümeyi engelleyebiliyordu. Yedekten yüklemede ayrıca 10.000 kayıt sayacı ve HTTP isteğinde 8 MB sınırı vardı. Arayüz tüm kayıtları aynı anda çiziyordu.
- Küçük mevcut yedekler önceki AES-GCM v1 biçimiyle ve aynı dosya yoluyla okunup yazılır. Büyük yedekler 512.000 baytlık şifreli parçalara ayrılır. v2 manifest yalnız parça kimlikleri, boyutlar ve bütünlük değerleri içerir; açık lisans verisi içermez. Parçalar ve manifest aynı Git ağacı/commit içinde yayımlanır. Dal işaretçisi `force:false` ile güncellenir; önceki sürüm kontrol edilmeden yeni kayıt yazılmaz. İlgisiz depo dosyaları `base_tree` ile korunur.
- Okuma bütün parçaları uzunluk, SHA-256 ve Git blob kimliğiyle doğrular; ardından mevcut AES-GCM kontrolü yapılır. Eksik/bozuk veri hazır kabul edilmez. Bir işlem yarıda kalırsa eski commit yetkili kayıttır. Önceki dağıtım çakışması toparlama ve kayıp yanıtın içeriğini doğrulama korunur.
- Büyük eski tek-dosya yedekler de değişmez blob kimliği üzerinden okunabilir. Yeni büyük kayıtta her parça küçük kaldığından tek dosyanın inline okuma sınırı aşılmaz. Bu bir yeni lisans adedi sınırı değildir.
- İçe aktarımın toplam kayıt adedi engeli kaldırılır; HTTP istek boyutu korunur. Tarayıcı büyük yedeği küçük, sıralı isteklerle gönderir; ajanslar çocuk kayıtlarından önce işlenir. Onaylanmış ilerleme gösterilir; kesinti sonrası aynı dosya mevcut kodları çoğaltmadan tekrar yüklenebilir. Her istek kendi başına doğrulanıp atomik kaydedilir; dosyanın tamamı tek işlem değildir. Çok büyük tek bir kayıt ayrıca reddedilir.
- Liste sayfa başına 100 kayıt çizer. Sayfalama toplam sayıyı, tüm veri üzerinde aramayı ve dışa aktarılan yedeği kısıtlamaz.
- Bağımsız incelemede belirlenen ajans kontenjanı aşımı ve tükenen bireysel kod üretimi ayrıca regresyonlarla kapatılır.

## Doğrulama kapsamı

Gerçek sunucu kodu ve yalnız yerel sahte GitHub/ödeme sağlayıcıları kullanılır. 5.000 bireysel + 5.000 ajans kaydıyla tek dosya engelinin üstünden başlatma, yeni süresiz bireysel ve ajans oluşturma, aktivasyon, kayıp yazma yanıtı ve yeniden başlatma test edilir. Son kayıttaki 10.003 satır ve mevcut 10.000 satırın tüm alanları doğrulanır.

Taşıma testleri: eski küçük/büyük kayıt okuma, şifreli parçalı kayıt ve taze süreçten geri yükleme, commit öncesi kesinti, eşzamanlı başka yazıcı, bozuk/eksik parça, eski sürüm reddi ve büyüme/küçülme/büyüme. Büyük yedek yükleme testleri 8 MB üstü dosya, 10.000 üstü kayıt, kesinti ve tekrarda sıfır ek kayıt içerir. Gerçek Chrome'da 10.003 satırlı listede son kaydı bulma, sayfalama ve 10.005 satırlı büyük dosyayı UI'dan yükleme kontrol edilir.

Canlı sunucuda binlerce lisans oluşturulmaz. Render dağıtımı kullanıcıya bırakılır; hiçbir ücretli plan, ödeme, anahtar veya canlı lisans ayarı otomatik değiştirilmez. Uygulama kotası olmaması fiziksel sonsuz kapasite veya sağlayıcı kesintilerine karşı garanti değildir. GitHub API istek/depoculuk sınırları ve sunucu belleği izlenir; daha büyük iş yükünde bir veritabanına geçiş ayrı altyapı kararıdır.

## Uyumluluk ve geri dönüş

Küçük v1 kayıtlar geriye uyumludur. Bir depo v2 parçalı kayıt yazdıktan sonra, yeniden dağıtılacak kod bu okuyucuyu içermelidir. Eski okuyucuya dönmek v2'yi çözemez; bu kodu koruyarak uygulama hatasını geri almak veya doğrulanmış v1 dışa aktarımından kontrollü dönüş gerekir. Güncel kayıtları kaybettirecek biçimde eski yedek zorla yazılmaz. Yeni transport kaynak dosyası olmadan `server.js` tek başına yayımlanmaz.

## Birincil API kaynakları

- https://docs.github.com/en/rest/repos/contents — 1 MB inline / 100 MB dosya davranışı.
- https://docs.github.com/en/rest/git/blobs — immutable blob okuma/yazma ve Contents izinleri.
- https://docs.github.com/en/rest/git/trees — `base_tree` ile dosyaları koruma.
- https://docs.github.com/en/rest/git/commits — tek ağacı kaydetme.
- https://docs.github.com/en/rest/git/refs — zorlamasız dal ilerletme.
