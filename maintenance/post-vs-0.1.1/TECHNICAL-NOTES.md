# Gönderi VS 0.1.0 — 8 Aralık 2026

## 14 Aralık 2026 — sonuç temizliği ve Teke Tek HD yarışı

- Mevcut sonuç bekleme süresi 3600 ms'dir; 3420 ms'lik WIN animasyonu önce
  tamamlanır. Süre dolunca iki seçim, hediye/oy puanları, oy kullananlar,
  etkinlik ve arena bildirimi temizlenir. Katılım sırası ve olay makbuzları
  korunur; sonraki Başlat sıradaki iki kişiyi seçer, kendiliğinden maç açmaz.
- Son yayımlanan Teke Tek 0.5.18'in doğrulanmış Launcher 8.0.24 kaynağı
  `outputs/launcher-update-8.0.24/lib/teke-tek-portraits.cjs` ile karşılaştırıldı.
  Ortak `portrait-engine.cjs` satır sonları dışında aynı; masaüstü kaynak
  okuyucusu da yalnız yerel import yolu dışında aynıdır. Yeniden kopyalanmadı.
- `desktop-portraits.cjs` ilk 512px başarıda bekleyen daha büyük kaynağı
  bırakmaz. Seçili/aktif/sıradaki oyuncu 768px hedefler; katılan için önce
  hazır küçük görsel gösterilir. Aktif eşleşme seçili önceliğe yükseltilir.
  Teke Tek'in güncel fotoğraf kimliği koruması iki yarış koluna uygulanır;
  gerçek boyut, SHA-256 içerik paylaşımı ve geç küçük görsel koruması sürer.
- Yerel Nx `result-expiry`: 5/5 (sahte saat, iki kazanan yönü ve beraberlik,
  normal HTTP sıra başlangıcı, tekrar teslim ve tek yayın sahibi).
  `portraits-hd`: 37/37 (ilk çalışmada dört hata yeniden üretildi, düzeltildi).
  Portre hedefi yerel Sharp sürümlerini de önbellek girdisi olarak kullanır.
  Önceden geçen participation/arena/queue-admin ve tam kapı tekrarlanmadı.
  Veriler sentetiktir; bu kontrol gerçek LIVE/HD edinme ölçümü değildir.
  Sürüm, paketleme, kurulu kopya ve yayın bu çalışma parçasında değiştirilmedi.

## 14 Aralık 2026 — katılımın ana gönderi ekranında görünmesi

- Kullanıcı ayrı sıra bağlantısı istemiyor. Ana `view=profiles` lobi ekranı
  artık KATIL yazısını, bekleyenlerin numaralı fotoğraflarını ve sıra sayısını
  aynı görüntüde sunar. Yönetici önizlemesi ve yayın belgesi aynı sırayı çizer.
  Ayrı sıra önizlemesi ve kopyalama düğmesi yönetici panelinden kaldırıldı;
  eski `view=queue` adresi mevcut kullanıcılar için çalışmaya devam eder.
- Ortak lobi mevcut sınırlı görsel yükleyicisini ve sayfalamayı yeniden kullanır;
  yeni SSE bağlantısı veya ikinci LIVE sahibi açmaz. Maçta mevcut iki gönderi,
  VS/SAVAŞ ve sonuç akışı korunur. Başlat hâlâ yayıncının açık işlemidir.
- Profil yayın verisine yalnız sıra için gerekli portre alanları eklenir.
  Dış bağlantıda sıra kimlikleri HMAC ile anonimdir; fotoğraf adresleri röle
  köküne göre çözülür. Hediye/olay kodu, gönderen ve hediye puanı sıraya taşınmaz.
  Hediye barı ve sohbet oyu barının veri ayrımı değiştirilmedi.
- Yönetici ekle/çıkar listesinde gizli ve lazy resim yüklenmesini beklemek
  yerine hazır küçük fotoğraf hemen istenir. Küçük ve HD paralel yüklenir;
  geç veya hatalı fotoğraf görünen HD'yi düşürmez. Satır kaldırılınca istek ve
  tekrarlar temizlenir. Ayrı profil seçicinin çalışan HD sistemi korunur.
- Hedefli Nx participation kontrolü 17/17 başarılı. Arena tarayıcı kontrolü
  aynı ana ekranda dört portre, numara sırası, anonim yayın verisi, eşleşme,
  vuruş, sonuç ve elle seçimi doğruladı. Fotoğraf listesi için ayrıca altı
  dar kontrol vardır. Veriler sentetiktir; gerçek LIVE yorumu/hediyesi veya
  TikTok yaptırım sonucu bu kontrollerle doğrulanmış sayılmaz.


## 11 Aralık 2026 — ilk Launcher paketi

Launcher 8.0.23 `post-vs` kaydı, kurulum doğrulayıcısı ve `post-vs-launch.cjs`
ile Gönderi VS'yi açar. Turnuva katalog kaydı, oyun düğmesi veya Turnuva açılışı
bu paketin ürünü değildir; ortak kaynakların masaüstü ayrımı `desktopMode:duel`
ile korunur. Oyun paketi 0.1.0, SHA-256 ve boyutuyla doğrulanır. 77 çalışma
dosyası, hazır yayın belgesi ve küçük bir paket tanımı içerir; Steam, Node
kurulumu veya indirme sonrasında esbuild gerekmez. `tools/package-launcher.mjs`
paketleyicidir; hazır `web/broadcast-document.html` yoksa kaynak geliştirme
akışı mevcut esbuild'i kullanabilir. Kurulan paket oluşturma aracı yüklemez.

Launcher tek ortak LIVE sunucusunu `createScopedGameLiveServer` ile paylaşır.
Oyunun hızlı HD sistemi ve içerik özeti önbelleği aynen kullanılır. Kabul edilmiş
katılım ve aktif seçimler aynı öncelik şeritlerini kullanır. Kayıt klasörü
`app.getPath('userData')/post-vs`; ayarlar atomik `settings-v1.json`, fotoğraflar
`portraits` altındadır. Güncelleme bunları oyun arşiviyle ezmez. HTTPS rölesi
`post-vs` ad alanındadır; kontrol anahtarı yalnız yerel son aktarımda eklenir.

Temiz bir klasörde gerçek GameLibrary indirme/kurma yolu, 77 dosyanın özeti,
aynı sürümün yeniden indirilmemesi ve gerçek Electron açılışı doğrulandı.
Gerçek ortak bağlantı protokolüne bağlanan sentetik odada iki katılım yazımı,
bir kez sayılan oy ve röle yolu üzerinden çözülen iki 640×640 fotoğraf görüldü.
Testte gerçek TikTok yorumu veya hediyesi gönderilmedi. Kanıt:
`D:/TikMnG-PostVS-Release-20261211/clean-install-proof.json` ve
`clean-install-public-profiles.png`. Oyun sürüm kapısı 224 başarılı, 1 mevcut
atlama; Launcher kapısı 725 başarılı, 1 mevcut atlama, sıfır hata.

Source basis: maintenance/profile-duel-0.5.17. Original renderer is retained byte-identically in web/duel-widget-view.mjs and its styles in web/styles.css; post-only overrides have separate selectors. New post adapter preserves HD/fresh-avatar cache retry and safe text insertion. No fake verification badges or fabricated follower statistics.

The three read-only sources show different data. Profiles contains manually selected identities, portraits, the timer and the final WIN scene. The gift bar contains scores and gift activity with opaque event IDs. The vote bar contains aggregate chat votes and animated hearts. The bars can run with zero selected profiles. Gift and vote packets do not add people to the picker or assign profiles. At expiry, only free votes decide the winner between two selected posts. A tie keeps both. Gift points do not enter that decision.

The chat vote module keeps at most 50,000 event receipts and accepts one vote per handle per round. Configured keywords match exactly after normalization. Disabled and paused votes do not count. Gift scoring continues to use gift type and configured points. The desktop copy keeps its gift and vote settings.

Desktop live: common verified createLive session and shared portrait cache, isolated D data, explicit user connection, existing-owner guard. Shared-owner environment takes precedence and no additional SDK session is started. Open offline is always allowed. No user credentials or stable settings read/written. Code paths and local test coverage recorded in QA notes.

Desktop connection repair, 8 December 2026: repeated connect requests for the same account reuse the pending connection. The shared runtime preserves the verified socket when a background room check fails, and reconnects if the transport closes. The existing desktop shortcut loads this source. Windows verification through the running Launcher broker opened a real LIVE room and received participant events. No real gift was observed during that check.

Desktop portrait verification, 8 December 2026: desktop now passes the isolated Electron profile lookup to the existing portrait cache and normalizes LIVE avatar fields. The picker and post use the same versioned local file. A native run served a 1080×1080 public portrait and showed cached photos for three observed LIVE participants. A controlled browser test verified that a newer 640×640 photo replaces the old one in the picker and in both images on the post.

Desktop portrait repair, 9 December 2026. Installed Launcher 8.0.17 and the desktop use identical Teke Tek portrait modules. The local desktop cache contained 192 profiles, with 12 at 512 pixels or above. Automatic public-page requests for LIVE thumbnails consumed the common cache's pending slots and request budget. `tools/desktop-portraits.cjs` now reserves those page lookups for selected and visible profiles, limits concurrency to two, and feeds verified originals through the common identity and download checks. A newer observed LIVE photo invalidates an older pending page result. Launcher avatar-cache folders are passed through with the same configuration.

Native widget windows have distinct in-memory browser partitions. This prevents their photo requests from waiting behind the control window's HTTP event streams. Voting controls reuse the main control stream. Real public-page checks for `aslii.16` and `yusufyaniikk` fetched 1080×1080 originals in approximately 6.5 seconds. The native control and public profile widget displayed both original images at 1080×1080, including matching header photos. Synthetic regressions cover a busy 70-profile stream, delayed old-photo results, normalized wait handles and repeated refresh deduplication. These checks cover the desktop preview. Public release remains pending.

Sound lives in the control window. Votes use a double heartbeat and gifts keep the pluck. Voices are capped and bursts are coalesced. Volume and mute persist, and the same sound is not repeated in widget windows.

9 December 2026, selected-photo follow-up: `/api/portraits` now permits the currently selected manual identities even when they have not appeared in a LIVE event. This does not add them to the observed audience or to either scoring bar. The controller explicitly requests a source refresh for only its two selected identities once per minute; ordinary version polling stays once per second and existing desktop request deduplication/cooldowns remain in effect. The original Teke Tek renderer remains unchanged. Regression coverage includes an initially failed/manual lookup receiving a later photo revision while scores and the round remain intact.

The profile source now allows post cards up to 600 pixels wide, with smaller outer gaps and a centered 84-pixel timer. The control preview is 590 pixels tall. At 1280×720 the real supplied `feronuzzzz` portrait rendered at 538 pixels wide; the post and header both loaded the same actual 1080×1080 original, and the timer center measured exactly 640 pixels. The native desktop showed that portrait too. Evidence is in `D:/TikMnG-Post-VS-20261208/qa/feronuzzzz-wide-hd.json` and its PNG. The release gate passed with 91 tests passed, one pre-existing skipped provider-deadline test, zero failures. No real LIVE delivery is claimed by the portrait check. Desktop source updated; public release remains pending.

9 December 2026, actual LIVE audience fix: the earlier publisher-only check did not establish audience quality. Both native Teke Tek 0.5.17 and Gönderi VS were opened on the real `feronuzzzz` room. The supplied screenshot's `1so_07` and `muhammmeddbaturr` were initially 72 pixels in the desktop cache. An original-photo handoff could be silently declined by shared LIVE observation admission limits; waiting for `idle()` did not mean that the original had been accepted. The exact installed Teke Tek cache/identity implementation is now vendored in `tools/portrait-cache` with source hashes. Its explicit awaited original application preserves the original generation, URL validation, download bounds and content-based versioning while avoiding a second best-effort LIVE submission. The wrapper also checks identity-matched VS originals before awaiting a public page. The installed Teke Tek files were not changed.

The post image and picker suppress sub-512-pixel thumbnails while originals are being prepared; header photos follow the validated post image. Tests cover eight blocked ordinary jobs plus a blocked same-generation direct thumbnail, cached-original priority, stale responses, a new image at the same size, and no visible 72-pixel post/picker followed by a 640-pixel original. Final release gate: 94 passed, one pre-existing skipped provider-deadline check, zero failures.

Real verification: Teke Tek and the patched desktop both served `1so_07` at 960×960 and `muhammmeddbaturr` at 1080×1080. An independent Electron run with a fresh photo folder and no Launcher cache folders fetched those actual originals in 6591 ms; file creation timestamps match that run. Evidence: `D:/TikMnG-Post-VS-20261208/qa/cold-hd-20261209/result.json`, `live-hd-proof.json`, and `post-vs-real-viewers-hd.png`. This check used the real LIVE account and actual viewer portraits. It did not send gifts or claim verified real gift delivery. The desktop retains the requested publisher and these two profiles for user review; no synthetic audience or test points remain. Public release remains pending.

User requested desktop first, so no new public catalog or game publication. Windows native shutdown is scheduled independently for 13:40 Europe/Istanbul on 2026-12-08 per the user's explicit thirty-minute request; source and QA are saved before then.

9 December 2026, HTTPS widgets. Desktop now creates its own `post-vs` overlay namespace through the existing Teke Tek overlay bridge and the already activated Launcher license on this device. License values are read through the existing encrypted store and are neither copied to game settings nor written to QA. Installation identity alone is stored in `user-data/overlay-v1.json`. The normal production service is reached through its verified `https://tikmng.com` alias. The local control key remains inside the publisher and is never included in the three public links. The public read-only page uses `/widget/view/post-vs?view=profiles`, `view=bar`, or `view=votes`; bundled scripts/styles, scoped portrait/gift assets, and SSE state all traverse the same approved HTTPS relay routes. The preserved Teke Tek renderer and lion artwork render the gift bar.

The actual public `tikmng.com` pages returned HTTP 200, with zero browser errors or failed asset requests. The gift source displayed two lion rigs and both configured gift images. The vote source displayed two hearts. Actual cached viewer portraits were served at 675×675 and 1080×1080 through HTTPS. A local synthetic gift produced 3 gift points and a separate chat vote produced 1 vote point in the remote sources; all test points and selections were restored afterward. Evidence is in `D:/TikMnG-Post-VS-20261208/qa/public-https-proof.json`, `public-https-events-proof.json`, and `https-bar-scoring.png`. The game source was updated locally, without a public game catalog release. LIVE Studio was launched for direct Add Link verification; its Windows permission prompt requires the user's approval before that check can continue. Release gate passed with 107 tests passed, one pre-existing skipped check, zero failures.


## 9 Aralık 2026 — ortak yayın bağlantısı düzeltmesi

Müşteri 8.0.17 raporunda WebSocket HTTP 200 reddi, ardından signing HTTP 429 ve yerel bekleme görülüyordu. Rapor yeniden deneme zamanını taşımadığı için bildirilen 20 saatin tam kaynağı geçmiş kayıttan doğrulanamıyor. Ortak bağlantıda upstream 2.5.0 anonim WebSocket oturum çerezi ayırımı mevcut SDK'ya yalnız bağlantı örneğinde uyarlandı; paylaşılan bağımlılıklar değiştirilmedi. Retry-After önceliği, servis saatine göre tarih hesabı ve RateLimit-Reset delta saniyesi desteklenir. Aynı bütçedeki eşzamanlı 429 uzun beklemeyi kısaltamaz; farklı açık sağlayıcı kimlik bilgisi aynı yerel engeli paylaşmaz. Üç yinelenen WebSocket reddinden sonra otomatik imza isteğine beş dakika ara verilir; aynı hesapta yeniden bağlan bu süreyi sıfırlamaz. Gerçek dış servis kotası kaldırılmadı.

Gönderi VS tools/tiktok-connection.cjs ve live-retry-policy.cjs, ortak bridge/shared/runtime/live-session.cjs ve live-failure.cjs güncellendi. Son Gönderi VS kapısı: 107 geçti, 1 mevcut atlama, 0 hata. Launcher 8.0.18 paketinde iki oyun istemcisi tek upstream bağlantısını paylaştı; gerçek yayında 10 beğeni ve 6 roomUser olayı ulaştı. Hediye/yorum teslimi ve müşterinin bilgisayarı bu denemede doğrulanmadı. Kanıt: D:/TikMnG-Live-General-20261209/probe-packaged-result.jsonl. Masaüstü uygulaması sonraki açılışta yeni yerel kodu kullanır; kullanıcı ayarları değiştirilmedi.

10 December 2026, manual profile photo delay: the picker now starts an authorized HD portrait refresh after 650 ms of typing an account name, while the user is still in the selection dialog. Submitting the name reuses that request. This only warms the portrait cache; it does not select the account, add it to the LIVE audience, or affect either score bar. A browser regression confirms the refresh starts before selection and that selection remains explicit. Targeted test passed. For `@ahgreal`, the existing 1080 px portrait is already cached and the local image route returned HTTP 200 in about 40 ms; this confirms the warm-cache path, not a fresh TikTok fetch. Cold public-profile fetches logged on 9 December took 4.1–6.4 seconds, so the UI change overlaps that external fetch with typing but cannot remove the source's cold-fetch time. The local desktop was gracefully restarted with the updated workspace source; its health endpoint is responding and LIVE is disconnected. No public release was made.

11 December 2026, tournament mode. The panel and the independent arena and winners widgets use the same desktop tournament state and one session subscription. Round duration (15 seconds by default, configurable from 5 to 180), capacity, auto start and gift selections are stored in desktop gift settings. The operator can start with two or more entrants. Each unique chat voter can vote once per match. The fifth consecutive valid vote on the same side and every follow-up vote in that streak deal five damage each. An accepted opposing vote or a new match resets the streak. One gift unit adds one point to its configured side and deals one damage, subject to the shield. A gift sent to the trailing side also heals it. Gift routing uses gift IDs. The sender's username does not select the portrait or player.

Gift/profile separation: the configured gift ID chooses the game side; the sender's profile photo and username are not attached to a fighter, score, health bar, or gift animation. A numeric sender ID is consulted only to deduplicate cumulative gift-series receipts; it is not broadcast or displayed. Gift rain uses the gift image and targets the opposing game side.

11 December 2026, public widget asset paths: the browser widget now scopes root-relative `/widget/...` image paths against its current `/overlays/<id>` base before rendering both initial state and SSE updates. This covers participant portraits and gift images in the profiles and gift-bar views, and is idempotent when the relay has already scoped a path. The HD picker/cache and scoring/event streams are unchanged. The generated widget document is cached by the running desktop process, so an already-open app needs a restart before it serves the updated widget script.

There is a 3–2–1 countdown and a fifteen-second results stage. The last-chance shield lasts up to eight seconds, capped by the match deadline. At the deadline the engine uses HP, then points, then a draw tiebreak. The left preview and winners URL show players waiting for the next round and then the final champion. Each widget hides usernames. The engine picks a random KO animation from claw, mouth, heavy impacts and egg volley once per match, excluding the preceding style. The same result drives desktop and widget visuals and audio. The control panel stores the tournament effects volume (0–100) in the desktop settings and relays it to the arena widget. Rehearsal has a separate listening level. ZzFX 1.4.0 (commit ac5a4727a44e5506a12f7340087e0b889cfd69dc) and canvas-confetti 1.9.3 are bundled with their licenses.

The two hero portraits are square and require at least 512 pixels per dimension. Queuing prepares the original using the existing portrait cache, and its version update reaches both widgets through SSE. The public tournament views do not render player names or send them in their relay snapshots. Votes and gifts apply to sides independently of participant selection. Admin controls use names to add and remove participants. Browser verification covers the HD upgrade, countdown, five-vote combo, shield, three KO variants and champion. Visual captures use two existing 1080×1080 images and simulated match input. No real LIVE gifts or votes were sent.

11 Aralık 2026, yatay turnuva görünümü ve efektler. Kontrol paneli 4–256 katılımcı arasında her tam sayıyı kabul eder. İlk turda gereken sayıda bay geçilir ve turnuva toplam katılımcı sayısından bir eksik maçla biter. Boş sıra kutusu profil seçicisini açar. Yayın görünümü iki kare HD portreyi, maç sayacını ve yaklaşan oyuncuları gösterir. Oyun ve HTTPS widget'ı aynı animasyonları kullanır. “Animasyonları dene” penceresi örnek kartlarla çalışır ve canlı yayın akışına abone olmaz.

Sohbet oyu, göndericinin mevcut küçük portresini yalnız kısa ömürlü efekt olarak taşır. HTTPS rölesi, yarışmacılar gibi oy verenin de kimliğini anonimleştirir. Kalabalıkta her yanda üç baloncuk görünür. Hediye birimi, eşleştiği tarafa tam bir puan ekler. Kombo yalnız hasarı değiştirir. Canı düşük tarafın hediyesi canı yükseltip rakibe hasar verir. Bir cana ilk düşüşte sekiz saniyelik kalkan açılır. Engellenen hediyenin adedi puana eklenir. Portre çarpışması, kalkan çarpması, iyileşme ve üç KO sesi, mevcut yerel ZzFX ile hazırlanır. Son görsel ve ses değişikliklerinin denemesi kullanıcının isteğiyle son aşamaya bırakıldı.

10 Aralık 2026, seçiciden gönderiye fotoğraf aktarımı. Seçici küçük önizlemeyi hemen gösterebilir. Örnek gönderi ve yayın widget’ı en az 512 piksellik kaynak bekler. Seçimde hazır fotoğraf sürümü hemen aktarılır. Seçili profiller için bir HD yükleme alanı ayrıldı ve sırada bekleyen bir profil seçildiğinde işi öne alınıyor. Seçicideki önbellek kontrolü ağdan fotoğraf bekleyen isteklerle aynı sırayı doldurmuyor. Görsel sürümleri doğru PNG, JPEG veya WebP türüyle sunuluyor ve geçici 404 yanıtları önbelleğe alınmıyor. Yayın hesabı doğrulandığında bağlantı durumu, widget bağlantısı yenilenirken de hemen gösteriliyor.

Oyun masaüstü kısayolundan açıldı. Önbellekteki gerçek `@ahgreal` JPEG’i 1080×1080 ölçüldü. Yerel seçim isteği 16 ms, örnek ve widget görsel uçları sırasıyla 3 ve 4 ms sürdü. İki uç aynı dosya baytlarını döndürdü. Tarayıcı regresyonu seçiciden örnek ve yayın widget’ına geçişi yerel röleyle doğruladı. Sürüm kapısı 108 başarılı, önceden mevcut bir atlama, sıfır hata. Bu turda yeni bir TikTok LIVE oturumu veya dış HTTPS bağlantısı açılarak süre ölçülmedi.

10 Aralık 2026, seçilen fotoğrafı beklemeden gösterme. Kullanıcının gösterdiği iki hesapta (`lula.cesar6`, `chery.bencomo3`) önbellek 72×72 boyutunda gerçek fotoğraf döndürdü. HD aramaları başarısız kalınca önceki 512 px koşulu gönderi kartında logoyu bırakıyordu. Gönderi ve profil widget’ı mevcut gerçek fotoğrafı küçük bir portre olarak hemen gösteriyor. HD gelirse fotoğraf tam alanı dolduruyor. Yeni sürüm yüklenirken aynı oyuncunun son görünen fotoğrafı korunuyor, seçim değiştiğinde temizleniyor. Kullanıcının iki mevcut görseliyle izole tarayıcı denemesinde seçimden karta yansıma 24–133 ms, yerel widget’a yansıma 21–71 ms ölçüldü. Açık masaüstü oturumunda Chery’nin fotoğrafı yeni açılan yerel widget’ta gözle doğrulandı. Bağlantı açıkken işlem yeniden başlatılmadı. Daha önce yüklenmiş kontrol ekranı ve HTTPS widget paketi sonraki açılışta yeni kodu alır.

10 Aralık 2026, masaüstünde HD seçim doğrulaması. Önceki küçük görsel davranışının yerine masaüstü seçimi, gerçek dosya en az 512×512 olduğunda kabul edilir. Seçici arama durumunu ve kaynak alınamadığında açık hata gösterir. Başarısız istek mevcut gönderiyi korur. Sonraki küçük LIVE görseli seçilmiş HD sürümü ezmez. Doğru profil adresinde DOM oluşmuşsa geç yüklenme hatasından sonra eldeki belge bir kez okunur. Eksik sonuçta seçili profil için ortak, süre sınırlı HTML okuyucu devreye girer. Boyut denetimi indirilen dosyada yapılır.

Kullanıcının örneğindeki iki hesap daha önce 72×72 ölçülmüştü. Boş önbellekle yapılan izole Electron denemesinde `beyz.wrr` için 1080×1080 ve `n1r_83621` için 705×705 gerçek kaynak dosyaları alındı. Aynı dosyalar masaüstü bağlantı modülünden ve normal profil seçicisinden geçirilerek örnek gönderi ile yerel widget’ta tam genişlikte doğrulandı. Gerçek LIVE bağlantısı açılmadı. Kaynak güncellemesi bir sonraki normal masaüstü açılışında etkinleşir.

10 Aralık 2026, seçim engelinin kaldırılması. Önceki HD zorunluluğu, dış kaynak başarısız olduğunda normal profil seçimini 422 ile reddediyordu. Bu koşul ve eşzamanlı HD bekleyicisi kaldırıldı. Seçim anında mevcut en iyi sürüm atanıyor ve profil kartı tam alanı kullanıyor. HD kaynak indirmesi arka planda sürüyor. Eksik HD sürümü on saniyelik aralıklarla tekrar aranabiliyor. Kabul edilmiş HD sürümü daha düşük çözünürlüklü olayla değiştirilmiyor.

Bağımsız ajan karşılaştırmasıyla iki durum düzeltildi. Zaten çalışan bir arka plan işi seçildiğinde de seçim önceliği ve HTML yedek kaynağı alıyor. Geriye düşen eski LIVE fotoğraf kimlikleri dış gözlem kaydını değiştiremiyor. Dış takipçiyle iç önbellek aynı normalleştirilmiş girdiyi ve kabul edilmiş kimliği kullanıyor. Teke Tek’in güncel ikinci orijinal klasörü kaynak listesine eklendi.

Bu turda orijinal dosyalar geçici deneme klasörü yerine gerçek masaüstü önbelleğine indirildi. `n1r_83621` 705×705 ve `beyz.wrr` 1080×1080 olarak 6,6 saniyede hazırlandı. Masaüstü kısayolundan güncel uygulama açıldı. Normal sol/sağ profil pencereleri üzerinden iki hesap seçildi ve seçimlerin kapandığı, örnek kartların ve ayrı yerel widget’ın tam boy fotoğrafları çizdiği Windows ekranında görüldü. 114 test başarılı, bir mevcut atlama, sıfır hata. Gerçek TikTok olay teslimi bu turda sınanmadı.

10 Aralık 2026, seçimden önce hazırlık ve hazır bildirimi. Profilin ilk gerçek LIVE olayında sınırlı ön hazırlık başlıyor. Görünen seçici kartları öncelikli hazırlanıyor; seçilmiş hesaplar ayrı kaynak kuyruğunu kullanıyor. Önbellek gerçek yeni dosyayı kabul ettiğinde kontrol ve yerel profil widget’ına doğrudan bildirim gidiyor. Böylece hazır dosyanın seçicideki 1,5 saniyelik veya gönderideki 1 saniyelik sonraki kontrole kalması önleniyor. Küçük bir LIVE fotoğrafı kabul edilmiş HD sürümünü düşürmüyor.

10 Aralık 2026, seçilen profile uçtan uca öncelik. Kaynak arama ve dosya indirme katmanlarında üçer iş sınırı korunuyor; arka plan işi bir yuva kullanırken iki seçime yer kalıyor. Seçilmiş hesap hem bekleyen profil aramalarının hem dosya indirmelerinin önüne geçiyor. Zaten hazırlanırken seçilen hesabın bekleyen dosya işi de yükseltiliyor. Başarısız bir arka plan araması veya CDN indirmesinin bekleme süresi ilk gerçek seçimi engellemiyor; seçilmiş isteğin tekrar başarısızlığı bekleme süresini koruyor. URL doğrulaması, gerçek dosya boyutu denetimi, kimlik/sürüm koruması ve kalıcı önbellek ortak motor üzerinden sürüyor; kurulu Teke Tek dosyaları değişmedi.

Kullanıcı isteğiyle ön izlemenin altındaki genel HTTPS/OBS açıklaması ve TikMnG widget kataloğu bağlantısı kaldırıldı. Üç ayrı yayın bağlantısı korunuyor. Oy barında yalnız yazılması gereken 1 ve 2 beyaz; sol puan mavi, sağ puan pembe. Windows masaüstünde gerçek 705×705 `n1r_83621` fotoğrafı tam kartta, kaldırılmış açıklama ve beyaz numaralar görüldü. Deneme seçimi temizlendi, tur boşta ve her iki puan sıfır bırakıldı. Bu görsel kontrol gerçek LIVE olay teslimi testi değildir. Dış kaynaktan ilk fotoğrafın edinilmesi ağ ve TikTok yanıtına bağlıdır; kuyruk önceliği sıfır saniyelik indirme garantisi sayılmaz.

Son sürüm kapısı: 121 başarılı, önceden mevcut bir sağlayıcı zaman aşımı atlaması, sıfır hata; çıkış kodu 0. Bağımsız QA’nın bulduğu çalışan işin seçilmesi, iki seçimin indirme kapasitesi ve başarısız CDN isteğinin ilk seçimde yeniden denenmesi için üç ağsız regresyon eklendi. Kanıt: `D:/TikMnG-Post-VS-20261208/qa/selected-hd-release-gate-20261210.log`. Son kaynakla masaüstü kısayolu yeniden açıldı; temiz boş tur ve sıfır hediye/oy puanı tekrar okundu. Oyun kataloğu veya Launcher sürümü yayımlanmadı.

10 Aralık 2026, `caydatokat_` bağlantı incelemesi. Gerçek masaüstü oturumu `room-discovery` hatasıyla otomatik yeniden deniyordu. İki doğrudan salt okunur keşif kontrolünde LIVE HTML yanıtı SIGI_STATE/UNIVERSAL verisi içermedi; TikTok api-live yanıtı `19881007 / user_not_found` döndürdü. Alt çizgisiz aday da aynı yanıtı verdi. Aynı istemciyle `13.flexin` kullanıcı ve oda kimliği döndürdü, fakat status 4 olduğundan bu kontrol gerçek açık yayın bağlantısı sayılmadı. Ek bir WebSocket veya imzalama isteği açılmadı. Bu bulgular genel bağlantının düzeldiğini veya hedef yayıncının çevrimdışı olduğunu kanıtlamaz. Hedefin paylaşım bağlantısı kullanıcıdan istendi; gerçek açık yayın bağlantısı doğrulaması bekliyor.

Kontrol ekranı `nextRetryAt` bulunan her hatayı sonsuz “bağlanılıyor” metniyle gizliyordu. Kaynakta hata durumu gerçek açıklamasını koruyor; yalnız aktif deneme sırasında bekleme yazısı gösteriliyor. Tarayıcı regresyonu oda keşfi, sağlayıcı kısıtı, yeni deneme ve gerçek bağlandı geçişlerini ayırıyor. Son kapı 121 başarılı, bir mevcut atlama, sıfır hata; `qa/live-status-release-gate-20261210.log`. Masaüstü kontrol penceresinde klavye yenilemesi uygulanmadığından bu son durum metni düzeltmesi bir sonraki gerçek sayfa yüklemesi/açılışında etkinleşir. Genel bağlantı değişikliği veya yayın yapılmadı.

10 Aralık 2026 — Gönderi VS masaüstü 0.1.0. Launcher kapalıyken Bağlan işlemi, mevcut relay'in yetkili cihaz kaydını ve lisans sunucusu seçimini kullanır. Electron ana süreci, imza gerektiğinde sunucudan kısa ömürlü yetki alır. Launcher açıkken mevcut yayın sahibi bağlantıyı yönetir. Yerel Bağlan rotasında eksik aktivasyon, tek yetkinin iki imza çağrısında kullanılması ve Launcher sahipliği sınandı. Launcher 8.0.19 ortak modülleriyle 5 dar test ve sürüm kapısındaki 123 test geçti. Üretim LIVE doğrulaması kullanıcıya ait.
## 10 Aralık 2026 — bağımsız masaüstü paketi

Masaüstündeki Gönderi VS kısayolu oyunun kendi GonderiVS.exe dosyasını açar. Çalışma dosyaları ve Node bağımlılıkları yanında, resources/app içindedir. Kullanıcı hesabını oyun içinden seçer. Aynı kullanıcı için zaten doğrulanmış yerel bir yayın varsa o oturum paylaşılır. Diğer durumlarda oyun kendi LIVE istemcisini kullanır. Oyun lisansını kendi Windows korumalı dosyasında saklayabilir. Bu bilgisayardaki eski ayarlar korunur.

Seçili profilin tarayıcı isteği sürerken kullanıcı adına ait asıl fotoğraf ikinci kaynaktan da aranır. İndirilen görsel boyutu ve fotoğraf kimliği doğrulanır. Testte tarayıcı yanıtı bekletilirken 1080 piksel görsel kullanıma geçti. Masaüstü paketinin açılışı ve kontrol sayfası doğrulandı. Gerçek @ahgreal denemesi unverified-live döndürdü. Bu denemede yayın odası ve gerçek olay teslimi doğrulanamadı.

## 11 Aralık 2026 — turnuva, hediye yağmuru ve galibiyet liderleri

Turnuva yayın adresi katılım, maç, üç saniyelik sonuç ve sonraki katılım ekranını aynı kaynaktan gösterir. Kazananların üst tura çıkması katılım ekranındaki ayardan kapatılabilir. Kapalıyken ilk eşleşmeler bitince yeni katılım açılır. Açıkken maç galipleri sonraki tura taşınır. Kazananlar üst turu ve final sonucunu gösterir. Ayrı Galibiyet Liderleri adresi odadaki ilk on oyuncuyu maç galibiyetiyle sıralar. Profil adı yayın görünümünde yer almaz. Tablo aynı yayın odasında yeni turnuvaya geçince korunur.

Bir defada 50 ve üzeri hediye birimi, 50 ve 100 eşiğini geçen devamlı seriler ve katalogda birim değeri en az 100 coin olan hediyeler, ilgili hediye görselini rakip karta yağdırır. Görsel olay puan ve hasar miktarını değiştirmez. Yüksek hızda efekt yoğunluğu sınırlandırılır. Sıradaki eşleşmenin iki portresi kuyrukta öne alınır. Aktif iki oyuncu için ayrılmış indirme yerleri korunur. Portre kartı yalnız doğrulanmış en az 512×512 kaynak gösterir.

Masaüstü kısayoluna güncel dosyalar kuruldu ve boş katılım ekranı doğrulandı. Sürüm kapısında 176 test geçti, mevcut bir test atlandı. Tarayıcı testleri aynı bağlantıdaki tur geçişini, lider sayısını, gerçek boyutu denetleyen HD ekranını ve rölede rakip tarafın görsel efektini kapsıyor. Mevcut tikmng.com liderler adresi HTTP 200 verdi. Gerçek TikTok LIVE hediyesi gönderilmedi.

Kullanıcının verdiği @ruzgxrs0 profilinde gerçek 1019×1019 kaynak bulundu. Ayrı ve boş önbellekli iki ölçüm 8,5 ve 11,5 saniye sürdü. Güncellenen masaüstünde hazırlama isteği ile hazır fotoğraf dosyasının alınması ve ölçülmesi birlikte yaklaşık 140 ms sürdü. Bu değer hazır önbelleğe aittir.

## 11 Aralık 2026 — manuel turnuva ve oy darbeleri

Katılım dolduğunda masaüstü sunucusu başlatma düğmesini bekler. Ayarlanabilir kapasite 4–256 kişidir. Yönetici mevcut katılım listesinden ve devam eden turnuvanın sonraki katılım listesinden oyuncu çıkarabilir. Aktif eşleşmeler korunur. Üst tur anahtarı Kazananlar widget'ının altında ve katılım sırasında değiştirilebilir. Yayın görünümü aynı adresi kullanır, maç şeridi ilk iki bekleyen eşleşmeyi ve kalan sayıyı gösterir.

Sohbet oyları can yenilemez. Art arda aynı tarafa gelen beşinci benzersiz oy ve serideki sonraki oylar 5 hasar verir. Hediye birim başına seçili tarafa 1 puan ve eksikse 1 can verir. Can 100'ü geçmez. Rakibin kalkanı hasarı durdurabilir. Puan ve can kazanımı kalkanlı rakipte de işlenir. Oy vuruşu ve üç ağır darbe, fotoğrafın ileri atılmasını, rakibin geri tepmesini ve zamanlanmış sesleri kullanır.

Katılım ekranına gerçekten yeni eklenen her profil kısa bir giriş sesi çalıştırır. Toplu eklemeler 64 ms aralıklarla duyulur. İlk ekran yüklemesi, fotoğraf güncellemesi ve tekrarlanan katılım mesajları sesi yeniden çalıştırmaz. Ses kuyruğu maç başlarken temizlenir. Animasyonları dene penceresindeki Katılım sesi düğmesi bunu iki örnek profille gösterir.

## 11 Aralık 2026 — turnuva HD yükleme

Masaüstü, herkese açık profil bilgisini mevcut yalıtılmış Electron oturumunda sayfa hazır olunca okur. Oturum ilk doğrulanmış sonucu alınca sonraki profiller için doğrudan aynı oturumu kullanır. Arka planda bekleyen profil için sayfa yükleme süresi yaklaşık beş saniye ile sınırlıdır. Eşleşmedeki iki oyuncunun öncelikli indirme kapasitesi korunur. Büyük portre için kaynak dosyanın kısa kenarı en az 512 piksel olmalıdır.

@ruzgxrs0 yayınına masaüstünden bağlanıldı. İlk turda bazı izleyiciler için yalnız 72 piksel kaynak alınmıştı. Boş önbellekli Electron ölçümünde yayıncı 1019×1019 olarak 4,2 saniyede, öncelikli iki izleyici 1,3 saniyede hazır oldu. Aynı anda istenen dört sıradaki profil 0,7–3,2 saniyede 718–1008 piksel geldi. TikTok yüksek çözünürlüklü kaynak vermediğinde kare yer tutucu görünür ve maç ilerler.

### HD ve içerik önbelleği

Turnuva önizlemesi ve yayın widget'ı, hazır küçük fotoğrafı gösterirken HD aramayı sürdürür. Gerçek boyutu tarayıcıda ölçülen HD dosyası aynı kartta görünür. Kaynak hata verirse katılımcının doğrulanmış yedek fotoğrafı kullanılır. Küçük dosya sonradan geldiğinde görünen HD kart korunur. Bu akış eşleşme, sıradaki oyuncu, liderlik ve kovboy finali görünümlerinde geçerlidir.

`src/tournament.mjs` kabul edilen oyuncuyu `entrantPortrait` ile önceden hazırlar. `tools/desktop-portraits.cjs` iki maç oyuncusu, iki katılımcı ve bir arka plan indirmesi için alan ayırır. Başarısız katılım isteği 5,5 saniye sonra bir kez yinelenir. Erken gelen HD, seçim ve kapanış durumlarında bu ek okuma atlanır. Yeni dosya bildirimi yalnız ilgili kullanıcının kayıtlarını yeniler. Aynı kimlikteki küçük resim büyük fotoğrafın yerini alamaz.

Ortak motor `tools/runtime/lib/portrait-engine.cjs` dosya içeriğine SHA-256 uygular. `user-data/portraits/content-index.json` aynı baytları yeniden kullanır. `index.json` adres özetlerini, `people-v1.json` kullanıcı ve sürüm eşleşmesini tutar. Tarayıcı fotoğrafı çözüp iki boyutu da doğrular. Kullanıcı adının, adresin ve görsel içeriğinin özetleri ayrı amaçlara hizmet eder.

İkinci canlı denemede 24 kayıtlı katılımcının yerel görüntü yanıtları tekrar özetlendi. 24/24 özet eşleşti. 23 dosyanın kısa kenarı 523–1080 piksel, birinin 72 pikseldi. 512 katılımcı isteği, indirme önceliği, geciken HD ve imzalı adres değişimi yerel test kapsamındadır. Gerçek yayında sunulmayan yüksek çözünürlük garanti edilemez.

### 11 Aralık 2026 — arena çerçevesi ve final

Yayın sahnesinin dışı şeffaftır. Lobi ve maçın eski çerçevesi, gölgesi ve renk geçişleri korunur. Yalnız zemin yaklaşık yüzde 15 şeffaftır. Portreler, can barı ve yazılar tam opaklıkta çizilir. Normal oylarda iki kartın arasındaki ölçülen mesafe saldırı animasyonunu belirler. Finalde kayıtlı kazananın kovboyu ateş eder, diğer karakter düşer. Ardından kazanan fotoğrafı ŞAMPİYON çerçevesine taşınır. Turnuva kontrolündeki “Animasyonları dene” penceresinden kovboy finali örnek profillerle açılabilir.

Kazananlar maç galibiyetlerini sayar. Şampiyonlar anahtarı açıkken yalnız turnuva şampiyonuna bir galibiyet eklenir ve widget ilk beşi gösterir. Her iki tablonun sayacı ve listesi kontrol panelinde düzenlenebilir. Bu işlemler turnuva eşleşmelerini değiştirmez. Ayar sonraki açılışa kaydedilir. Puan tabloları açılmış uygulamada yayın odası boyunca tutulur. Hediye tarafını sadece yapılandırılmış hediye kimliği belirler.

Turnuvaya sohbetten katılım ve yönetici seçimiyle girilir. Hediye serisinin tekrar denetimi olay/seri kimliklerini ve varsa sayısal gönderici kimliğini kullanır. Gönderenin kullanıcı adı, görünen adı ve fotoğrafı hediye efektine veya yayın widget'ına aktarılmaz.

## 11 Aralık 2026 — iki masaüstü oyunun HTTPS görsel kesintisi

Gönderi VS ve Turnuva aynı `desktop-runtime/resources/app` paketini paylaşır.
`tools/runtime/lib/overlay-bridge.cjs` içindeki `allowedPath`, görsel rotasını
onaylamadan önce `cinematic-assets.cjs` bağımlılığını çağırıyordu. Bu dosya kaynak
ve masaüstü paketinde eksikti. Çağrı, `forward` hata yakalamasından önce çöktüğü
ve üst dinleyicide yutulduğu için aktarım sunucusuna hiç yanıt gitmiyor; yerel
fotoğraf 200 dönerken dış görsel 15 saniye sonra 504 veriyordu.

Launcher'ın mevcut `cinematic-assets.cjs` dosyası ortak runtime'a eklendi.
Portre/hediye, durum ve salt okunur rota sınırları korundu. `src/broadcast.mjs`
profilin yedek fotoğrafını da aynı oturum kapsamına taşır. HD edinme, SHA-256
önbelleği ve puan kuralları değiştirilmedi. Hediye tarafı hediye kimliğinden
seçilir; gönderenin kullanıcı adı/fotoğrafı yarışmacıya eşlenmez.

Gerçek tikmng.com aktarımında iki portre 1080 ve 918 piksel olarak 195–298 ms
aralığında 200 döndü; bu süre hazır önbelleğin dış widget'a aktarımıdır, ilk HD
edinme süresi değildir. Yerel sentetik 3 hediye puanı dış hediye barına, birer
1/2 oyu dış oy barına ulaştı. Edge'de iki oyunun fotoğrafları, gül/TikTok
hediyeleri, aslanlar ve oy kalpleri görüldü. Gerçek LIVE hediyesi gönderilmedi.
Deneme katılımcıları, seçimler ve puanlar temizlendi.

`tests/overlay-bridge.test.mjs`, gerçek paket köprüsünü kullanıp ağsız olarak
portre/hediye için yerel fetch ve tam headers/chunk/end aktarımını doğrular;
özel API ve yol kaçışlarının reddini de kontrol eder. Bu test eksik bağımlılığı
tekrar yakalar. Tam sürüm kapısı: 199 başarılı, 1 mevcut atlama, 0 hata, çıkış 0.
Kanıtlar: `D:/TikMnG-Post-VS-20261208/qa/widget-hotfix-release-gate.log`,
`widget-asset-hotfix-proof.json`, `tournament-widget-hotfix-proof.json` ve
`widget-scoring-hotfix-proof.json`. Bu yerel masaüstü paket düzeltmesidir;
Launcher sürümü veya Render dağıtımı gerektirmez.

## 11 Aralık 2026 — Gönderi VS hediye barı aç/kapat

`giftConfig.enabled` eski kayıtlarda varsayılan olarak açıktır. Kontroldeki
“Hediye puanlaması ve hediye barı açık” anahtarı kimlik doğrulanmış
`POST /api/live/gifts-enabled` ile tur sürerken veya duraklatılmışken de değişir.
Ayar diske başarıyla yazıldıktan sonra uygulanır; yazma hatası önceki seçimi korur.
Kapatma puanları silmez; yeni hediye puanı/aktivitesi üretmez ve dış barı şeffaf
olarak gizler. Kapalıyken alınan tamamlanmış olayın aynı eventId ile tekrarı
sonradan puanlanmaz. Ücretsiz sohbet oyları, profiller, tur ve hediye seçimleri
korunur. Ayar açık widget'a SSE ile, sayfa yenilemeden ulaşır.

`tests/gift-bar-toggle.test.mjs` API yetkisi/değer doğrulaması, kalıcılık,
yazma hatası, tur/oy/profil korunması, tekrar teslim ve tarayıcıda SSE
gizle/göster için 7 kontrol içerir. Son sürüm kapısı: 206 başarılı,
1 mevcut atlama, 0 hata, çıkış 0.
Kanıt: `D:/TikMnG-Post-VS-20261208/qa/gift-bar-toggle-release-gate-final.log`.
Açık gerçek Gönderi VS oturumu LIVE'a bağlı olduğundan yeniden başlatılmadı;
yeni anahtar sonraki gerçek açılışta etkinleşir. Gerçek hediye gönderilmedi.

Ek eski `gift-picker.test.mjs` paketi ana sürüm kapısına dahil değildir.
Dört kontrolden üçünün eski kullanıcı arayüzünü bekleyen hataları, değişiklik
öncesi masaüstü kaynaklarıyla da aynen tekrarlandı: hediye dışı ayar input'ları,
kaldırılmış hediye alındı metni ve profilsiz tur başlatma varsayımı.
Bu üç hata yeni aç/kapat değişikliğine ait değildir; bu görevde eski testler
yeniden yazılmadı. Önceki durum kanıtı `qa/gift-picker-before-toggle.log`.

## 11 Aralık 2026 — yeni profil ile turu yeniden başlatma ve ayrı katılım sırası

Bitmiş turda Gönderi VS'nin bağımsız bar modu profil seçimini kabul ediyor,
fakat `finished` durumundan çıkmıyordu; kontrol düğmesi yalnız `idle` durumunda
çalıştığı için yeni maç başlatılamıyordu. Geçerli yeni profil seçimi artık temiz
`idle` turunu hazırlar; mevcut kazanan profili kalır, sayaç ve tur puanları
sıfırlanır, oylama yeni tur kimliği alır. Tur kendiliğinden başlamaz. Yinelenen
hediye olaylarının koruması ve kayıtlı ayarlar korunur. Reddedilen profil seçimi
eski sonucu değiştirmez. Sol kazanan, sağ kazanan ve beraberlik için çekirdek;
gerçek seçici → tur bitişi → yeni profil → Turu başlat akışı için tarayıcı
regresyonu mevcuttur.

Gönderi VS'nin dördüncü yayın kaynağı `view=queue` ayrı katılım sırasıdır.
`katıl`, `katil`, `KATİL`, `KATIL`, `Katil`, `Katıl` aynı komuttur. Her kişi
sırada bir kez yer alır; en çok 256 kişi FIFO sırasını korur. Ücretsiz sohbet
katılımı ve yönetici seçimi kullanılır; hediye bu sıraya kişi eklemez.
Kullanıcı adları yalnız yönetici panelindedir. Yayın kaynağı sıra numarası ve
fotoğraf gösterir; kullanıcı adları/hediye kimlikleri yayın verisinde yoktur.
P1/P2 seçimi o kişiyi sıradan çıkarır. Elle çıkarma da mümkündür.

Katılım anahtarı kapatılınca yeni katılım alınmaz, sıra kaynağı gizlenir ve
mevcut sıra korunur. Anahtar hediye/oy seçeneklerinden bağımsız ve atomik ayar
kaydı içinde kalıcıdır. Yeni doğrulanmış oda veya yayıncı değişiminde sıra
temizlenir; bir tur bitince bekleme sırası kaybolmaz. Katılan fotoğrafı ortak
önbellekte `entrantPortrait` önceliği alır; aktif iki oyuncu kapasitesini
kaplamaz. Widget en çok altı görseli eşzamanlı ister; geçici indirme hatasında
sınırlı tekrar dener, görünen küçük görseli HD yüklenene kadar korur.

Önemli yerel HTTP/1 bağlantı dersi: dördüncü önizlemeye bir SSE daha açılması,
kontrol ve ayrı oy penceresi birlikte kullanılırken altı sürekli bağlantıyı
doldurup Başlat isteğini bekletiyordu. Sıra önizlemesi artık kontrolün mevcut
SSE verisini doğrulanmış aynı kaynaklı parent mesajıyla alır; kendi SSE'sini
açmaz. Ayrı OBS/HTTPS sıra kaynağı bağımsız okunur akışını kullanır. Bu nedenle
önizleme `view=queue&preview=1`, yayın bağlantısı yalnız `view=queue` kullanır.

Test kanıtları: `qa/profile-restart-browser.log`, `qa/queue-transient-portrait-check.log`,
`qa/queue-preview-shared-stream.log`, `qa/join-queue-core-final.log` ve
`qa/queue-and-restart-release-final.log` (D:/TikMnG-Post-VS-20261208 altında).
Katılım çekirdeği 13/13; yerel HTTPS röle modeli altı komutu, gizli kimlikleri,
fotoğrafı, geçici 503 sonrası iyileşmeyi, aç/kapatı ve sıradan çıkarmayı doğrular.
Bu testlerde gerçek TikTok yorumu veya hediyesi gönderilmedi.

## 11 Aralık 2026 — tüm katılanları görme ve kesintisiz yeni tur

Sıra kayıtları artık profil seçicinin kaynaklarına da katılır. `Katılanlar`
sekmesi bekleyenleri gerçek sıra numarasıyla gösterir. Büyük odalarda 5.000
kişilik API sınırı kabul edilmiş sıra kişilerini dışarıda bırakmasın diye
bu kişiler Map'e önce alınır; diğer kaynakların fotoğraf ve etkileşim verisi
aynı kişiye birleştirilir. Yönetici listesinde arama vardır; fotoğraf güncellemesi
aynı DOM satırını korur ve bütün listeyi yeniden kurup indirmeleri başlatmaz.

Ayrı `view=queue` yayın kaynağı genişliğine göre iki sıra fotoğraf gösterir;
fazlası altı saniyede bir otomatik sayfalanır. Sıra numaraları sayfada yeniden
başlamaz. Aç/kapat, seçme ve çıkarma davranışları korunur. Yeni gerçek katılım
kontrol panelinin mevcut ses ayarına bağlı kısa bir ses üretir; ilk yükleme,
HD değişimi veya listeden çıkarma bu sesi tekrar çalmaz. Fotoğraf kaynağı ve
HD önceliklendirme yöntemi değiştirilmedi; mevcut küçük görsel korunup HD ile
yerinde yükseltilir.

Hediye ve sohbet barı önizlemeleri de kontrolün mevcut durumunu aynı kaynaklı
parent mesajıyla alır. Kontrol + profil düzenleyici toplam iki SSE açar; ayrı
hediye, sohbet ve sıra kaynaklarıyla toplam beş olur. Böylece yerel HTTP/1'in
altı bağlantı sınırı Turu başlat isteğini bekletmez. Dış widget URL'leri kendi
okunur akışlarını kullanmaya devam eder.

Sohbet barının uçlarında beyaz ArenaPixel `1 YAZ / 2 YAZ` bulunur; puan ve
kalp renkleri değişmez. Küçük yazı hareketi reduced-motion ayarına uyar.
Gönderi VS ilk pencere boyutu 1080×800 ve profil önizlemesi 520 piksel oldu;
Turnuva'nın açılış boyutu ve yayın kartlarının boyutları değişmedi. Bitmiş
turda Başlat düğmesi de kullanılabilir; yeni profil seçimi veya açıkça yeni
tur başlatma sayaç/oyları hazırlar. Bekleyen sıra ve kayıtlı ayarlar silinmez,
tur kendiliğinden başlamaz.

Hediye puanları ayrı barda, ücretsiz 1/2 oyları ayrı barda kalır. Hediye
gönderenin kullanıcı adı yarışmacı atamaz; hediye puanı Gönderi VS gönderi
kazananını belirlemez. Bu teknik ayrım platform yaptırımı olmayacağına dair
bir garanti olarak yorumlanmamalıdır.

`tests/post-flow-polish.test.mjs`: altı komut/nested kimlik biçimi, 29 kişi için
API/seçici/yönetim ve üç sayfalık widget eşliği, gerçek 640×640 dosya çözümü,
beyaz piksel yazı, beş SSE açıkken Başlat HTTP 200, hediye=33 ve sohbet=1
ayrılığı; ayrıca 5.001 kişilik odada kabul edilmiş 29 kişinin seçilebilir kalması.
`tests/score-sfx.test.mjs`: yeni sıra sesi, fotoğraf güncellemesi, çıkarma ve
sessizde olayın tekrar çalmaması. Mevcut tur geçişi/regresyon testleri de geçti.
Tam sürüm kapısı: 224 başarılı, 1 mevcut atlama, 0 hata, çıkış 0.
Kanıt: `D:/TikMnG-Post-VS-20261208/qa/post-polish-release-gate.log`.
Görsel kanıtlar `qa/post-polish-votes.png`, `qa/post-polish-queue.png` ve
`qa/post-polish-admin.png`; düz renkli fotoğraflar sentetik 640×640 test
dosyalarıdır. Gerçek TikTok yorumu/hediyesi gönderilmedi. Sesin çalınma
davranışı otomatik kontrol edildi; kullanıcı tarafından duyulan kalite
bu testin sonucu değildir.

## 12 Aralık 2026 — Turnuva hediye barı ve profil sahnesi

- Profil sahnesi mevcut `view=tournament` bağlantısını kullanır. Katılım,
  profiller, kalan kişi ve maç sayısı, eşleşme ve sonuç bu akıştadır.
- Ayrı `view=tournament-gifts` bağlantısı eski üst paneli gösterir. Her yeni
  maç iki tarafta 100 canla başlar. Sohbet oyları puan ve hasar üretir. Bir
  yapılandırılmış hediye birimi yalnız karşı bara bir hasar uygular. Hediye
  hasarı maç sonucuna yansır, hediye olayına yarışmacı veya gönderen profili
  bağlanmaz. Seri bilgisi yalnız tekrarları önler.
- Her iki kaynak mevcut HTTPS yayın aktarımını ve aynı LIVE oturumunu kullanır.
  Ayrı kaynaklar, TikTok'un moderasyon sonucunu garanti etmez.
- Her eşleşme başlangıcı üst panelin hediye toplamını ve efektini sıfırlar.
  Odanın olay ve seri kayıtları korunur. Bir seri maç değiştirirse yalnız
  sonraki maçta gelen yeni adetler işlenir.
- Turnuva aktif ve sıradaki eşleşmelerde ilk 512 piksellik sonuçtan sonra
  aynı fotoğrafın sınırlı sayıda daha büyük sürümünü arar. Hazır küçük görsel
  ekranda kalır, daha büyük sürüm doğrulanınca güncellenir. Küçük dosya sonradan
  yüklenirse görünen büyük portreyi düşürmez. SHA-256 önbelleği korunur.
- `view=tournament-alltime` tamamlanan turnuvaların şampiyonluklarını listeler.
  İlk 10 sıralanır, yönetici mevcut kayıtların sayısını düzenleyebilir veya
  kaydı kaldırabilir. Masaüstünde sürümlü `alltime-champions-v1.json` atomik
  yazılır. Yayın değişimi ve oyunun kapanması kayıtları sıfırlamaz.
- Sıralama önizlemeleri yönetici sayfasının tek olay akışından güncellenir.
  Ek önizlemeler ayrı SSE bağlantısı açmaz. Yayın kaynakları bağlantı yeniden
  açıldığında güncel durumu yeniden okur. Kısa süreli fotoğraf hatasında yedek
  görsel görünür ve asıl görsel bir kez yeniden denenir.
- Kalıcı kayıt, atomik değiştirme, bozuk dosyadan açılış, yeni şampiyonun bir
  kez sayılması, düzenleme, yeniden açılış ve oda değişimi kontrol edildi.
  Yerel tarayıcıda üç önizleme ve yayın kaynağı, kopyalama düğmeleri ve
  kompakt portre yerleşimi doğrulandı. Gerçek LIVE şampiyonluğu gözlenmedi.

### 12 Aralık — hediye hasarı ve vuruş düzeltmesi

- Üst can panelinin hasar hesabı korunur. Alt profil görüntüsü daha önce yalnız
  `source=vote` vuruşlarını oynatıyordu; hediye hasarı animasyon üretmiyordu.
  Hasar hesabı artık yalnız taraf, miktar ve yerel animasyon sıra sayısından
  oluşan anonim `source=bar` teması üretir. Hediye kodu, olay kodu, gönderen
  adı/kimliği/fotoğrafı bu temasta bulunmaz. Sohbet oylarının baloncukları korunur;
  hediye teması kullanıcı fotoğrafı baloncuğu oluşturmaz.
- Masaüstü aktarımı ortak bağlantıdan gelen `isDelta` bayrağını korur. Önceden
  bu bilgi aktarımda düşüyordu; bitmiş birim hediyeler ham seri gibi bekleyebilir
  veya sonraki delta tekrar sanılabilirdi. Native Long kimliklerinin doğrulanmış
  low/high parçaları hassasiyet kaybı olmadan okunur. Geçersiz üst alan, geçerli
  giftDetails kimliğinin okunmasını engellemez.
- Dar kontrol: 6 başarılı / 0 hata. İki ayrı gerçek tarayıcı görünümünde üst
  karşı can barı azalması ve alt vuruş efekti, anonim temas, seri/delta tekrarı,
  Long kimliği ve yeni maçta 100 can doğrulandı. Olaylar sentetiktir; gerçek LIVE
  hediyesi teslim edilmiş gibi raporlanmaz. Açık LIVE durumuna yalnız okunur
  bakıldı. Ayrı URL veya anonim temas moderasyon garantisi değildir.
## 13 Aralık 2026 — Gönderi VS katılım ve ortak sahne

- Yerel masaüstü kopyasına 14 dosya kuruldu; her dosyanın SHA-256 eşliği ve
  settings-v1.json dosyasının değişmediği doğrulandı. Kurulu yayın belgesi
  yeni lobi/VS/SAVAŞ efektleriyle derlendi. Açık Turnuva oturumuna sinyal veya
  kapatma gönderilmedi. Kayıt: D:/TikMnG-Post-VS-20261208/qa/post-arena-installed.json.
  GitHub, genel oyun kataloğu veya Launcher sürümü bu yerel önizlemede yayımlanmadı.

- Katılım açıkken kontrolün Başlat düğmesi `selection:queue` gönderir; sunucu
  aynı sıradan rastgele iki farklı kişiyi seçer. Başarılı başlangıçta yalnız
  bu iki kişi sıradan çıkarılır. Çift tıklama/çalışan tura ikinci başlangıç
  sırayı tüketmez. İkiden az kişide açıklama gösterilir; tur otomatik başlamaz.
- Katılım kapatılınca kartlardan ve sıra listesinden elle P1/P2 seçilir.
  Bekleyen sıra korunur, kapalı sıraya yeni yorum kabul edilmez. Kaydedilen
  aç/kapat ayarı mevcut atomik hediye ayar dosyasında saklanır. Eski API
  istemcilerinin açıkça seçilmiş profil başlatma yolu korunmuştur.
- Önizleme ve yayın artık ortak `participation:{enabled,count}` ile aynı
  KATIL YAZ / SIRAYA GİR ekranını çizer. Editöre özel sahte örnek gönderiler
  kaldırıldı; gerçek seçilen profillerin mevcut gönderi kartları ve HD akışı
  korunur. Sıra/profil/bar önizlemeleri için yeni SSE bağlantısı eklenmedi.
- `postArena` yalnız roundId, startedAt ve anonim {sequence,side,at} temasından
  oluşur. Profil kaynağı hediye kodunu, olay kodunu, göndereni, hediye puanını
  veya hediye yapılandırmasını almaz. Gönderen seçilen veya başka bir profile
  eşlenmez. Hediyeler ayrı barı ve anonim teması çalıştırır; mevcut gönderi
  kazananını belirleyen sohbet oyu hesabı değiştirilmedi.
- Önizleme ile paketlenmiş yayın belgesi aynı 1180ms VS → SAVAŞ! animasyonunu
  sunucu başlangıç zamanına göre gösterir. 460ms vuruşta kart ilerler, karşı
  kart silkelenir ve ışık teması oluşur. Geç açılan kaynak eski vuruşu oynatmaz.
  Hareket azaltma, sonuç animasyonuna bırakma ve tek bekleyen etki sınırı vardır.
- Kurulu yerel Nx 24.1.1 bağlandı; participation ve arena hedefleri ayrıdır,
  bulut kapalıdır. 17 çekirdek kontrol ve bir gerçek Chrome testi geçti.
  Chrome testi yerel editör ile paketlenmiş yayın belgesinde aynı sıra/çift,
  VS, gerçek kart hareketi, iki yönde temas, geç açılış, sonuç, yeni eşleşme,
  elle seçim ve hareket azaltmayı kapsar; JS hatası sıfırdır. Gerçek TikTok
  yorumu/hediyesi gönderilmedi. Değişmeyen participation tekrarında yerel
  cache hit doğrulandı; bu tekrar yeni test çalışması değildir.
- Eski elle seçim testlerinin fixture'ları artık katılımı açıkça kapatır;
  sıra önizleme testi elle seçim sırasında kapatıp sonra açar. Bu geniş eski
  test grupları tekrar çalıştırılmadı; ilgili yeni davranış dar hedeflerle sınandı.
- Görsel kayıtlar: qa/post-arena-lobby.png, post-arena-vs.png, post-arena-hit.png.


## 14 Aralık 2026 — Gönderi VS 0.1.1

Katılım ana profil sahnesinde fotoğraflı sırayı içerir; yönetimde de portreler vardır.
Süre sonunda 3420ms sonuç animasyonu tamamlanır, 3600ms'de profiller/bar/oy temizlenir.
Yeni tur Başlat ile açılır; tekrar olay kayıtları silinmez, kendi kendine başlamaz.
Hediye barı anonim temas üretir, profil görünümü hediye/gönderen/olay kodu almaz.
HD kaynak yarışında ilk küçük sonuç daha büyük ikinci kaynağı iptal ettirmiyordu;
ikinci sonuç hedef 768px gelene kadar değerlendirilir, eski kimlik HD'yi değiştiremez.

Dar Nx sonuçları: portraits-hd37, result-expiry5. Önceden değişmeyen participation17,
queue-admin6 ve arena1 yerel Chrome kontrolleri başarılıdır; tekrar çalıştırılmadı.
Arşiv dosya listesi ve SHA-256 doğrulandı. Gerçek LIVE teslimi denenmedi.
