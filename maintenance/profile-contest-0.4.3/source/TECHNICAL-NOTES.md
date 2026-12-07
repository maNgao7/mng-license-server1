# Profil Yarışması 0.4.2 — slotlara bağlı hediye sayımı

Teke Tek kaynakları değiştirilmez. Bu aday, yayınlanmış 0.4.1'in portre,
çerçeve, Top ve LIVE sahibini koruyarak iki ayrı yayın görünümü ekler.

- 1–4. slot için hediye kimliği ayrı seçilir ve `slotGifts[4]` olarak saklanır.
  Kapasite 2/3/4 olduğunda yalnız ilk 2/3/4 slot çizilir ve sayılır. Gizli
  slotların kayıtlı hediyeleri kapasite değişiminde kaybolmaz. Dört seçim de
  ayarlar ekranından düzenlenebilir; etkin olmayanlar açıkça belirtilir.
- Hediye seçimi görselli katalogdan yapılır; her kart coin değerini gösterir.
  Arama ve coin filtresi vardır. Kaydetmeden önce seçim taslaktır; kaydedilince
  kontrol önizlemesi ve zaten açık bar kaynağı yenileme gerektirmeden güncellenir.
- Yeni hediye formunun kaydedilmesi boşta duran turda hediye adedi modunu
  etkinleştirir. Eski kayıtların coin/FPS değerleri kendiliğinden adet kabul
  edilmez; mevcut normal mod ve ayarlar korunur. Tur sırasında eşleştirme değişmez.
- Hediye sayımı seçilen hediye kimliği ve tamamlanan serinin adedine bağlıdır;
  gönderenin adı, oy tercihi, seçilmiş fotoğraf ve coin değeri sayımı etkilemez.
  Aynı hediye iki slota atanamaz. Boş fotoğraflarla da bar çalışır.
- `view=profiles` yalnız seçili çerçeveleri ve saat rakamlarını gösterir.
  İki kişide saat aradadır; dört kişide profil sırasının üstünde küçük ve ortalıdır; üç kişide
  3. profilin üstündedir. Duraklatma/puan/FPS/kullanıcı adı yazıları yoktur.
- `view=bar` her etkin slotun hediyesini, büyük adedini ve ayrı renkli ince
  ilerleme çubuğunu gösterir. Her iki kaynağın bağımsız önizleme ve kopyalama
  alanı vardır; aynı room, epoch ve sürümden beslenirler.
- Hediye ve adet, kendi çubuğunun hemen üstünde sola hizalanır. Hediye görseli
  en fazla 48 px olur ve dar önizlemede orantılı küçülür. Dört profilin aralığı
  daraltılmıştır; saat ayrı üst satırda küçük gösterilir.
- Duraklatma yalnız saati durdurur. Hediye sayımı sürer. Olay/seri makbuzları
  aynı teslimi ikinci kez saymaz; gerçekten yeni hediye yeniden sayılır.
- Süre dolunca kazanan sıfırlanmadan önceki bar sayılarından hesaplanır.
  Bitmiş turda görünür bar sıfırdır. Sayaç sıfırlama ile skor/yeni tur sıfırlama
  ayrıdır; sayaç sıfırlama hediye eşleştirmelerini ve makbuzları silmez.
- Tur ve slot eşleştirmeleri mevcut schema 3 oda kaydında atomik yazılır.
  Yayın bağlantısının tek sahibi mevcut Launcher oturumudur; widget'lar SDK
  bağlantısı açmaz. Top'a hediye gönderen kişi otomatik kazanan yazılmaz.
- Portre/çerçeve/ses varlıklarının 978 dosyası yayınlanmış baseline ile aynıdır.

Doğrulama: `tests/release-gate.ps1`, ek slot/olay testleri, gerçek derlenmiş
host üzerinde 2/3/4 kişi için 1280/640/390 px yerleşimleri, kopyalama/önizleme,
relay biçimindeki yol ve Electron açılış/başlatma/bitiş/yeniden açılış.
Olaylar kontrollü test verisidir; gerçek TikTok LIVE veya üretim Render dağıtımı
bu testlerin sonucu değildir. Aday henüz yayınlanmış paket olarak sunulmaz.

5 Aralık görsel düzeltme doğrulaması: `qa/release-gate-compact-picker.log`
tam sürüm kapısı başarılıdır. Açık bar kaynağı ve kontrol önizlemesinde üçüncü
slot 500 coin'lik bir hediyeyle değiştirilmiş, görselin iki yerde de yenilemeden
değiştiği ve indirilen görsel baytlarının eşleştiği doğrulanmıştır. Test ayarları
yalıtılmıştır. Özel masaüstü önizlemesi yeniden açılınca mevcut oda ve seçili
ayarları korur; ilk örnek veriler yalnız yeni önizleme odasında oluşturulur.
