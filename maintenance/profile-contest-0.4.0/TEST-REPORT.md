# Profil Yarışması 0.4.0 doğrulama

29 Kasım 2026. Tam `tests/release-gate.ps1` son kod üzerinde geçti: tüm çekirdek/oda/profil/bağlantı birim testleri, tarayıcı ve widget entegrasyonu, gerçek launcher pencere yoluyla açılış/başlatma/bitiş/yeniden açılış. İndirme sırasında eski portreyi tutma regresyonu yapay gecikmeli dosya isteğiyle ayrıca doğrulandı. Native tur 10 saniyede bitti; galibiyet Top'a bir kez yazıldı ve yeniden açınca korundu. Temiz tur dört boş slotla kaldı.

Widget boş/1/2 katılımcıda ve 2 kişilik oyun modunda dört yerini korudu. 1256/640/400px görüntüde yatay taşma yok. Masaüstü çubuğu 34px yükseklik, sayı 13px, FPS etiketi 16px. Uzun ad kesilerek aynı yatay satırda kaldı. Top widget sınırı, +1, sıralama, kişi silme ve tüm listeyi sıfırlama kontrol ve ayrı salt okunur widget üzerinden güncellendi. Top widget ana oyun sesini susturmadı.

## Gerçek canlı kontrol

@vnextr üzerinde SDK bağlantısı kuruldu. Paralel bağlantıyı önlemek için launcher oturumu ayrıldı; testten sonra yeniden bağlandı. Gerçek profiller native pencerede ve Render'ın mevcut HTTPS relay'inde yüklendi. Yeni fotoğraf daha yüksek kalitede yüklenirken eski fotoğraf korundu. Top widget HTTPS üzerinden manuel +1 kaydını gösterdi. QA pencereleri/bağlantıları kapandı; örnek kişiler ve Top test verisi dağıtım ZIP'ine eklenmedi.

Son kontrol özeti:

{
  "scope": "live profile and HTTPS widgets",
  "account": "vnextr",
  "parallelSdkConnections": 0,
  "realGiftRouting": "not observed",
  "realLikeRouting": "not observed",
  "connection": "connected",
  "nativePortraits": [
    {
      "width": 539,
      "height": 539
    },
    {
      "width": 495,
      "height": 495
    },
    {
      "width": 72,
      "height": 72
    },
    {
      "width": 72,
      "height": 72
    }
  ],
  "httpsPortraits": [
    {
      "width": 72,
      "height": 72
    },
    {
      "width": 495,
      "height": 495
    },
    {
      "width": 72,
      "height": 72
    },
    {
      "width": 72,
      "height": 72
    }
  ],
  "observedProfiles": 33,
  "observedKinds": {
    "chat": 9,
    "likes": 217,
    "gifts": 0
  },
  "result": "passed",
  "errors": []
}

`realGiftRouting` / `realLikeRouting` yalnız gerçekten seçilmiş çerçeveye FPS yazılması gözlenirse `observed` olur. Canlı etkinlik alınması bu yönlendirmenin ayrıca doğrulandığı anlamına gelmez. SDK biçimli izole testler coin değerini, tamamlanmış seriyi, son tercihi, beğeni eşiğini, tekrar olayları ve tur/yeniden açılış geçişini doğrular. Görüntü kalitesi kaynağa bağlıdır; 72px kaynaklardan yapay detay oluşturulmaz. Platform ihlali sonucu için garanti verilmez.

## Yayın

Paket yalnız dist/, host.cjs ve package.json içerir. 978 mevcut görsel/ses varlığı değişmedi. ZIP boyutu/SHA-256 ve her dosya özeti package-contents.json içindedir. Başka oyun ve launcher paketi değişmedi. Render dağıtımını kullanıcı yönetir. Geri dönüş ve şema 3 veri yedeği için README'ye bakınız.

Sunucu `tests/release-gate.ps1 -RequireReleaseIntegrity` kapısı da geçti (86 saniye; 6 isteğe bağlı test atlandı). Yeni katalog yalnız profile-contest sürümünü günceller; önceki bootstrap ve yönetici düzenlemelerini koruma kontrolleri geçti. ZIP CRC, 1003 dosyanın boyut/özeti ve arşiv kök sürümü 0.4.0 doğrulandı.
