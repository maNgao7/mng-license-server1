# Teke Tek 0.5.18 — oyun tarafı HD hazırlığı

14 Aralık 2026. Kaynak: `C:/Users/User/.codex/worktrees/teke-tek-hd/mng-license-server1/maintenance/profile-duel-0.5.17`.
Çalışma yalnız bu yeni oyun klasöründedir. Kaynağın `.checks`, `node_modules`,
`.nx`, doğrulama ekran görüntüleri, test çıktıları ve eski test raporları kopyalanmadı.

`getProfile(username, options)` / `getCachedProfile(username, options)` seçili
oyuncular için `selectedPortrait: true, matchPortrait: true` alır. Seçim, normal
başlatma, seçili oyuncunun olay profili, tick ve bildirim yenilemesi aynı yolu
kullanır. `/api/participants` yalnız önbellek okur; seçili satırlar öncelik
işaretlerini de taşır. `/api/portraits` görünürler için `forceRefresh: true,
visiblePortrait: true` gönderir. İki seçili oyuncu önce gelir; liste satırı
silinmiş olsa bile bu oyuncular 14 kişilik sınırın dışında kalmaz.

`createLauncherServer` isteğe bağlı `subscribePortraitChanges(listener)` kabul
eder. Listener kullanıcı adını alır ve o anki controller'ın
`refreshProfiles(username)` metodunu çağırır. Yalnız ilgili seçili oyuncu
senkron önbellekten okunur. Değişen URL/ad mevcut `notify -> publish` yoluyla
yerel `/api/state`, `/api/events` ve `getBroadcastState()` akışına hemen geçer;
tick beklenmez. Aynı profil tekrar bildirilirse yeni snapshot üretilmez.
Hesap değişiminde callback yeni controller'ı kullanır; `close()` portre
aboneliğini bir kez kaldırır ve geç gelen bildirimleri yok sayar.

İndirme beklenmez. Eksik önbellek, `v=0` veya sağlayıcı hatası mevcut küçük
fotoğrafı ve görünen adı korur. Hazır HD URL'si gelince aynı profil yenilenir.
Host'un `avatarWidth` alanını da içeren senkron profil cevabı kabul edilir;
oyunun mevcut profil/snapshot şeması ve renderer'ı değiştirilmedi. Gerçek
boyut ölçümü, aynı fotoğrafın geç gelen küçük sürümünü eleme, SHA-256 içerik
önbelleği ve HD indirme sırası Launcher'daki ortak sağlayıcının sorumluluğudur.
Bu görevde o sağlayıcı değiştirilmedi veya gerçek indirme başarısı sınanmadı.

LIVE oturumunun tek sahibi Launcher'dır. Oyun yalnız
`subscribeSharedEvents` akışını dinler. Kanal/oda sınırları, profil seçimi,
hediye puanları ve olay tekrar makbuzları aynıdır. Bar/hediye/profil ilişkisi,
renderer, kayıt dosyaları ve kalıcı ayarlar değiştirilmedi; yeni kayıt yolu yoktur.

Dar kontrol:

```powershell
./tools/run-targeted-checks.ps1 -ProjectRoot outputs/profile-duel-widget-0.5.18 -Checks portraits
```

Hedef yalnız yeni `portrait-hd-priority`, mevcut `portrait-start`,
`profile-photo-refresh` içindeki `same-size content revision` ve
`participant-selection` kontrollerini seçer. Son hedefte eski `mounted picker`
tarayıcı testi seçilmez; `same-size` pozitif filtresi ayrı komuttadır. Girdiler üç
gerçek kaynak dosyasını, seçilen dört testi, paket/lock/Nx konfigürasyonunu,
Node sürümünü/platformunu/mimarisini ve yerel Nx sürümünü içerir. Nx Cloud ve
daemon kapalıdır; geliştirme junction'ı ve `.nx` müşteriye dağıtılmaz.

Son sonuç: 15/15 geçti (14 + 1), çıkış kodu 0; Nx hedefi 706 ms, yerel
önbellek 0/1 hit. Node 24.20.0 ve yerel Nx 24.1.1 kullanıldı. Başarılı son
sonuç ayrıca tekrar koşturulmadı. Normal oyun HTTP girişinden seçilen iki
oyuncu, açık tur sırasında küçük fotoğraftan hazır HD URL'sine anlık bildirim,
aynı yerel/public snapshot, kalabalık görünür liste önceliği, hesap değişimi,
tekrar hediye makbuzları ve kapanış aboneliği kontrol edildi.

İlk çalışmada Windows komut katmanı negatif ad filtresini doğru taşımadığı
için mevcut headless `mounted picker` testi de geçti (ilk sonuç 16/16).
Pozitif filtreyle komutlar ayrıldı ve son 15 testlik seçki doğrulandı. Bu ek
kontrol yalnız yerel aday sayfasını Chrome'da açıp mevcut kurulu Launcher
portre modülünü okudu; kurulu oyun açılmadı ve Launcher dosyaları yazılmadı.
Oluşturduğu `qa/picker-selected-current-B.png` temizlendi.

Geniş kapı, kurulu oyunu açma, gerçek LIVE/HD indirme testi, paket arşivi ve
GitHub yayını bu görevde yoktur.
`package-contents.json` yalnız hazırlanmış kaynakların manifestidir; eski
sürümün ZIP doğrulaması bu adayın doğrulaması olarak taşınmaz.
Miras `tools/package-release.py` hâlâ 0.5.16 sabit sürümüne bağlıdır; görev
kapsamı dışında değiştirilmedi ve çalıştırılmadı. Dağıtım paketi hazırlanırken
ayrı ele alınmalıdır.
