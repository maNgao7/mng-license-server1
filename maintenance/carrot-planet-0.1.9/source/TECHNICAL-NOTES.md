# Carrot Planet private preview

## 0.1.9 — Steam build 27230861 (8 December 2026)

Steam demo app 5533940, depot 5533941 manifest 4319002977793046633,
uses Unity 6000.6.8f1 (237b6593792b) and IL2CPP metadata 108.

| File | SHA-256 |
| --- | --- |
| Game.exe | `97f44868d32ba2edfe5e190ddd33d89d16211fec2ad06dd64e6964118524a734` |
| UnityPlayer.dll | `590f6a7659c8229c08fc83c796515d27cb8d3bd016019faee734756914d8bfb1` |
| GameAssembly.dll | `5085eece498fd96cbefa640e5f9dc11c193f98c8f454643262ac659d8a10717e` |
| global-metadata.dat | `7561533609c0a5ae32bf045b2ee52a7069ff1c0dc524f5f3a30e315fe397a003` |

Six tool, four round and two scenery hook RVAs moved with the same signatures.
The prior RVA chains and exact hash pairs remain in place. Mixed pairs are
rejected. ServerGiantPulled still takes the golden flag and QueryRadius still
takes seven parameters. The crop offsets the mod reads are unchanged.
`CarrotField._layoutEmpty` starts at 592, beyond the mod's counters at 580/584.

This change lives in the isolated `D:/TikMnG-Dec08-Recovery/carrot` source.
Verification there includes `inspection/native-pins-and-abi.json`,
`native-acceptance.json` and the 34-step offline gate's `rules-results.json`.
The real Unity process used the packaged headless owner with an isolated
Electron profile and save root. The test opened the title and a new world,
equipped all 12 tiers, harvested with vacuum, launcher and strike, completed
WIN/refill and replayed an event ID with no second effect. It closed normally
and restored the saved tier, round wins and 1,000 pending plants. Settings and
the checked user AppData trees retained their hashes. Real LIVE and the
installed integrated launcher are separate acceptance.

The 0.1.9 ZIP contains support files. Its manifest records the original base
file checksums for local installation. The packager requires a passing
native proof for the complete pinned inputs and the exact DLL in the archive.

## 0.1.5 — 6 Aralık 2026: ekim, bekleyen profil ve 12 kademe

Yalnız oyun ZIP/katalog güncellenir; Launcher8.0.5 aynı kalır. Native beş hasat
aleti 12 kademe kullanır: patiler; yaba I/II; süpürge I/II/III; roket I/II/III;
strike I/II/III. Yeni iki native silah doğrulanmadı. Her aile içi ek kademe
dairesel alanı1.3, yarıçapı sqrt(1.3) büyütür. Son strike başlangıcı roketIII
15.6m ile eşitlenir, son20.28m. Model/ring/yerel native hasat aynı tier'e
bağlıdır. Helpers/viewers paw1.6m/30 sabit. ToolTier optional v2(-1legacy)
checkpoint sonrası native aileyi de geri seçer; native açılışın paws varsayılanı
kayıtlı kademeyi sıfırlamaz. Yeni girişlerin hash/ABI/RVA tablosu doğrulanır.

PlanetPlanting önce20m yerel boşlar, sonra uzaktaki zemin/deck HP0/Void0
slotlarını kullanır. HP255/yerleşim açılmaz, gerçek GrowOne/Push200 sayılır.
Bir milyon canlı üst sınırdır; fazlalık kalıcı FIFO'da kalır, boşluk açılınca
ekilir. PendingPlantTotal aktif kalan+işler+henüz kabul edilmemiş yeni komut;
receipt tekrarları sayılmaz. 64 işte sıra döndürülmez, bağımsız collect öne
alınabilir; 127 compound parent devam yerini kendi dequeue'sinden alır.
Ekim ve silme ayrı sayaç ve adil paylı3.6ms kare bütçesi kullanır.

PendingPlantUi yalnız toplam>0 iken katılım ipucu altında .32s aşağı animasyon
ile açılır; kompakt270x42 plaka, aynı havuç çizimi,22punto adet ve solda40birim
yuvarlak son ekim hediyesi göndereni. LastPlantGift opsiyonel v2 sunum verisi;
aktif iş sahibi değil en son kabul edilen hediye kimliği gösterilir. Sıfırda
hepsi kaybolur. Mevcut hash portre cache'i/tek tekrar kullanılan texture;
NativeImages kapasite293. Bildirim2s/5kart değişmez. B/Eylem Denemesi tekerlek
ve önceki/sonrakiyle12tier; normal kamera tekerleği korunur. Osuruk sesi aynı
seçilmiş WAV, loop .8->1 ve kısa .65->.8125 yani%25 artış; master/SFX korunur.

Kanıt outputs/carrot-update-20261206 altında. Tam mod kapısı geçti; gerçek
yerel oyun: 32.651 slot222.8m uzakta0.9s,10k silme0.6s/ekme0.4s;99.968
eşzamanlı sıra7.2s altında tükendi veHUDkayboldu. Son sentetik portre ve B
tekerlek yerelUI ile görüldü. Native süpürgeIII256, roketIII2863,strikeIII1814
hasat; milyon silme10s geri sayım tekWIN/tam1M temiz tur geçti. QA capture
inputu native StopVacuum ile .1s gönderimini kesebildiğinden nihai hasat kanıtı
doğrulanmış native server girişlerini çağırır, fiziksel basılı fare olarak
sunulmaz. Gerçek TikTok LIVE bu sürümde yeniden sınanmadı. Steam değişmedi.


## Katılım ipucu ve bildirim süresi — 5 Aralık 2026

Kullanıcının dar kapsamlı isteği: ana havuç sayacı aynı kalır; hemen altında
"Katıl yaz, tavşan ol" tek satırı görünür. NativeUi'nin mevcut 310x131 sayacı
y15'te korunur. İpucu y148, 310x20, 12 punto, ortalı; alt kenarla 2 birim
boşluk bırakır (ilk önizlemeden sonra kullanıcı 3 birim yukarı istedi).
Aynı mor renkte ince zemin açık sahnelerde okunmasını sağlar. HUD'nin görünürlük
kurallarını devralır ve fare girişini yakalamaz.

ToastFlow ömrü 1'den 2 saniyeye çıktı. Beş kart sınırı, yeni kartın eskisini
çıkarması, anında gösterim, profil/hediye/eylem bilgileri ve oyun eylemleri
aynı kaldı. İki saniye sınırı, 1.5 saniyede portreli kartın görünürlüğü,
menüde sona erme ve yoğun akış testleri güncellendi. Tam yerel sürüm kapısı ve
HUD bağlantı kontrolleri geçti. Paket sürümleri Havuç Gezegeni 0.1.4 / Launcher 8.0.4 olarak hazırlandı.
GitHub yayını kullanıcı tarafından onaylandı; Render dağıtımı kullanıcıya aittir.
Gerçek LIVE bu sunum değişikliğinde yeniden sınanmadı.

## Steam açılış uyumluluğu 0.1.3 — 5 Aralık 2026

Steam demo app5533940 build27155743 güncellemesi GameAssembly ve metadata'yı
değiştirdi. 0.1.2 mod / Launcher8.0.2 gömülü uyumluluk kanıtı yalnız27127388'i
onayladığı için güncel demo açılışı reddediliyordu. Kullanıcı yalnız açılmama
sorununun düzeltilmesini, mevcut modun aynen korunmasını istedi; yeni özellik
eklenmez. Gerçek LIVE testi kullanıcı isteğiyle atlandı.

Yeni GameAssembly SHA256: 222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7.
Metadata SHA256: d1b4423d3349b826ea9c9501bd5204417e239ad3f29b9869bb16259478b82879.
Unity6000.6.8f1 / metadata108. NativeRoundMode'un dört tam adresi yeniden
çözümlendi: StoryCheck768e40, DemoEnd.Show5c5c90, Guide.Tick60efe0,
GuideHud.Hidden60bce0. Eski tablolar ayrı kalır, karışık/unknown tablo reddedilir.
IL2CPP hazır olma getter'ları yeni binary'de de yalnız pointer okur.

Plot.Health176 aynı, RegrowAt kaldırıldığı için Ice312 ve IceMask320.
WorldSetup QueryRadius7 yanında RegrowOf imzasını da doğrular. GameControl
yeni sürümde olmayan RegrowAt'ı bir kez kontrol eder; PulledAt'a yazmaz.
Eski sürümün gerçek RegrowAt sıfırlaması korunur. 322 dar uyumluluk kontrolü
ve 28 adımlı tam mod kapısı geçti. Ayrı cp013-native kopyasında ana menü,
gerçek privatehost dünya, 1.000.000 havuç, worldReady ve açık checkpoint
doğrulandı; asıl Steam kurulumu ve kullanıcı kayıtları değiştirilmedi.

Yeni mod ZIP: 52.088.794 bayt, SHA256
33d69cdeb6f3f1ded2cce5c22a073a379f6bc0c4b94026bd2efe962dd7272b94.
Paket yalnız mod/destek dosyaları içerir; 45 Steam kaynak dosyası yalnız hash
envanterindedir. Yerel masaüstü önizlemesi de güncel Steam kopyasına uyarlandı.
Launcher8.0.3 ile aynı native kanıt eşlenir; Render dağıtımı kullanıcıya aittir.

## Gelecek oyunlar için ortak temel ve B menüsü — 4 Aralık 2026

Kullanıcının kalıcı kararı: Havuç Gezegeni'nde onaylanan B menüsü, bundan
sonraki bütün TikMnG oyunlarının arayüz ve eylem düzenleme referansıdır. Benzer
oyunda yayın, profil, hediye ve kayıt altyapısı yeniden kurulmaz; doğrulanmış
temelden başlanıp oyuna özgü oynanışa bağlanır. Bu karar global ve çalışma alanı
AGENTS.md dosyalarına da işlendi; yeni proje köküne sözleşmeyle birlikte taşınır.

- B oyunun içinde panel açar. Üstte yayın hesabı, Bağlan/Bağlantıyı Kes ve
  anlaşılır durum bulunur. Launcher'ın seçili hesabı ve tek yayın sahibi paylaşılır.
- Hediyeler sekmesinde her satırın eylemi, hediye görseli/adı ve miktarı net
  görünür. Miktarın birimi havuç/nesne, kademe, saniye veya kez olarak eyleme
  göre değişir. Ekle, sil, düzenle, geçerli değer kontrolü ve Kaydet korunur.
- Beğeni ve Takip ayrı sekmedir. Beğenide aynı izleyicinin her yeni eşiği yeniden
  eylem üretir. Takip tekrarları aynı oda/kişi için ikinci kez sayılmaz.
- Eylem Denemesi ayrı sekmedir; gerçek oyun etkisini ve miktarını denerken
  kaydedilmiş hediye eşleştirmelerini değiştirmez. Oyuna uygun WIN/hedef ve hazır
  hediye görseli indirme kontrolleri aynı düzende tutulur.
- Kaydedilen hediye, miktar, süre ve etkileşim ayarları sonraki açılışta kalır.
  Güncelleme/yeni tur varsayılanları kullanıcının ayarlarının üstüne yazılmaz.
- Bir olay kimliği yalnız bir kez etki eder; gerçekten yeni ikinci hediye ikinci
  etkiyi üretir. Bir serinin 1..5/kapanış-5 paketleri toplam beş birimdir; farklı
  zarf kimlikleri veya yeniden bağlanma aynı beş birimi tekrar ödüllendirmez.
- Bildirim ilk gerçek etkiyle alt ortada küçük rose/pembe kartta görünür:
  profil, ad, kaynak (hediye/beğeni/takip), hediye görseli/adedi ve uygulanan
  eylem/miktar. Havuç referansında kart ömrü 2 saniye (5 Aralık tercihi), görünür sınır 5'tir; en
  eski kart çıkar. Kart kuyruğu ile kalıcı oyun işi birbirinden bağımsızdır.
  Geç gelen profil veya tekrar çizim eylemi/bildirimi yeniden tetiklemez.

Yeniden kullanılacak somut kaynaklar (bu dosyaya göre yollar):

- `NativeMenu.cs`, `NativeUi.cs`: oyun içi panel, sekmeler ve giriş doğrulama.
  Bunlar Unity uygulamasıdır; başka motorda aynı davranışın motoruna uygun
  görünümü kullanılır. Panelin teması oyuna uyar, kullanım sırası korunur.
- `desktop.cjs` içindeki `createSettingsStore`, `bridge/lib/actions.cjs`,
  `bridge/lib/outgoing.cjs`: kalıcı ayarlar, kimlik/seri/eşik normalizasyonu,
  atomik bekleyen işler. `bridge/lib/live.cjs` ve `bridge/runtime/` tek LIVE
  sahibi, ortak oturum ve yeniden bağlanma davranışının kaynaklarıdır.
- `bridge/lib/sender-profiles.cjs`, `portraits.cjs`, `HelperPortraits.cs`,
  `ActionToast.cs`, `ToastFlow.cs`: kimliğin korunması, güvenli portre önbelleği,
  nesneye bağlı etiket ve sınırlı bildirim sunumu.
- `GameControl.cs`, `WorkJournal.cs`, `GameCheckpoint.cs`: gerçek miktarın tek
  sahibi, sınırlı kare işi, aynı kimliğe ait tekrar koruması ve kalan işin
  kayıt/yeniden açılışta sürdürülmesi. Birleşik `plant_creature` eyleminde ekim
  ile yaratık devam işi ayrı kaydedilir; yaratığın kapasitesi ekimi geciktirmez.
- `RoundFinish.cs`, `RoundProgress.cs`, `RoundSettings.cs`: geri sayım, WIN ve
  temiz tur geçişi. Havuç'taki bir milyon, 20 metre, 10 saniye, robot boyları ve
  alet sayıları her yeni oyuna zorunlu varsayılan olarak taşınmaz.
- Launcher 8.0.1 kaynak katmanındaki `lib/carrot-package.cjs`,
  `lib/carrot-owner-entry.cjs` ve `main.js`: kurulu paketin doğrulanması ve
  paketlenmiş Electron'da `--tikmng-carrot-owner` ile doğru giriş. Paketlenmiş
  çalıştırılabilire yalnız dış JS dosyası vermek oyun sahibini başlatmaz.
- `../balloon-house/TECHNICAL-NOTES.md` içindeki ortak patlatma/toplama bölümü:
  Godot teması, sınırlı efekt havuzları ve görünür değişimin gerçek miktarla eşliği.

Kontroller de yeniden kullanılır: `tests/engagement-cardinality-check.cjs`,
`repeat-delivery-check.cjs`, `shared-live-restart-check.cjs` ve
`fart-bridge-native-check.cjs` tekrar, yeni olay, seri/eşik, kapasite ve kalıcılık
senaryolarını ayırır. Yerel simülasyon, gerçek LIVE ve indirilen paket açılışı
ayrı kanıtlardır. Bir oyunda geçen test yeni motorun native adreslerini veya
başka bilgisayarı otomatik olarak doğrulamaz; yeni oyuna özgü kontrol eklenir.

### Ortak oynanış ve eylem modeli

Kullanıcı 4 Aralık'ta özellikle netleştirdi: hafızaya alınması istenen yalnız
B paneli değildir. Bir sonraki benzer oyunda aşağıdaki oynanış mantığı ve
doğrulanmış uygulaması başlangıç alınmalı; aynı tasarım ve bağlantı sorunları
baştan çözülmeye çalışılmamalıdır.

- Ana döngü: oyuncu alandaki hedefleri toplar/temizler; kalan miktar gerçek
  dünya durumundan gelir. Yayın etkileşimi oyuncuya yardım veya engel üretir.
- Silah/alet yükselt ve düşür: ayarlanan kademe gerçek eldeki alete uygulanır.
  Toplama hızı, menzil/alan, model, alan halkası ve HUD aynı seviyeye dayanır.
  En alt/üst kademe sınırları açık olmalı; çalışan örnek yalnız metin değişimi
  değildir. Yeni oyunun araç dizisi mevcut oyuna özgü diziden ayrı tanımlanır.
- Nesne ekle/sil: seçilen adet gerçek dünya hedeflerine uygulanır; boş yer ve
  kalan hedef sınırları hesaba katılır. Kabul edilen kalan iş korunur. Havuç
  örneğindeki oyuncuya yakın başlayıp dışa yayılma yeni oyunun haritasına uyar.
- Yardım çağır: yardımcı oyuncu yakınında doğar, gönderenin adı ve portresini
  taşır, ayarlanan süre boyunca toplar. Kapasitesi sınırsızdır; bir alan
  bittiğinde başka hedefe yönelir, hedef kalmazsa süre sonuna kadar bekler.
  Küçük/büyük/dev çeşitlerinde model boyutu, hız ve toplama alanı ayarlanabilir;
  yaşam süresi aynı bağımsız sayaçtan gelir.
- Engel ve kurtarma: hapis/süre azaltma, fırlatma ve yaratık gibi etkiler yeni
  oyuna uygunsa aynı miktar/kademe/saniye sözleşmesine eklenir. Birleşik eylemin
  bağımsız etkileri birbirini veya bildirimi bekletmez; aynı olay tekrar
  gelince hiçbir alt etki yeniden üretilmez.
- Tetikleyici ile etki ayrıdır: hediye, beğeni eşiği ve takip aynı doğrulanmış
  eylemi çağırır. Yeni hediye birimleri yeni hak üretir; yinelenen teslim üretmez.
  Deneme aynı uygulamayı çalıştırır, kayıtlı eşleştirmeyi değiştirmez.
- Tur sonu: gerçek hedef bitince oyuna uygun geri sayım, WIN ve temiz tur
  kurulur; ekleme eyleminin geri sayıma etkisi açık tanımlanır. Kayıtlı eylem
  ayarları korunur. Para, geliştirme ve ilerlemenin hangisinin sıfırlanacağı
  her oyunun kendi kuralıdır; Havuç kararı başka oyuna varsayılmaz.

## Published 4 December 2026 — TikMNG 8.0.1 / Havuç Gezegeni 0.1.0

GitHub main commit c411544c124a4bf15c1e532b3a17b6bda000aa86 was pushed with
[skip render]. Releases carrot-planet-0.1.0 and v8.0.1 are public; v8.0.1 is latest.
All five uploaded assets matched GitHub's SHA-256/byte counts. Public mod/setup
URLs returned 200 and the exact expected lengths; the Steam demo URL also
returned 200. Mod ZIP: 52073937 bytes,
1ac4eb289e482275d6b9cafee58ce7e21b41391e68ce26317202ab4bfedea4fd.
Setup: 308552376 bytes,
295e5032b3badd4f7a3db1a67229c2bcbcaa35aa497fe999bb3fe1db38e94b6f.

Final native package launch exposed packaged Electron's ignored loose JS path.
Launcher now dispatches --tikmng-carrot-owner before loading any normal profile
or window, verifies installed support/staged bridge bytes and runs the headless
owner. The actual final app.asar adapter opened the installed mod, prepared a
fresh real million, opened B and saved/exited normally. Full launcher gate:
566 tests, no failures/skips. Server release gate passed; 6 pre-existing skips.
20-step mod gate passed without skips. Desktop preview is updated and manifest
verification passes. All native test games/panels/connections are closed.
Render deployment was NOT performed; user will deploy the verified commit.
The computer was NOT shut down and must stay on.


## 4 December 2026 — general native / LIVE retest

The user explicitly requested another general game/LIVE test. The isolated
current-build game opened successfully on retry. Native full-round acceptance
cleared a real million, observed the 10-second countdown, awarded exactly one
WIN and refilled a fresh real million without any demo screen. Replayed command
ID was ignored. The current native 13-action acceptance passed again. Two
successive local big-flight commands maintained a continuous 100m flight and
sound without landing between them. The B-menu test button visibly planted 100
carrots and immediately showed its rose notification and angry reaction.

@memobektas was no longer LIVE; its 120-second failure report is retained and
is not a connection success. The user then authorized @burakking.ydktr. That
first LIVE run connected but exposed a genuine delay: plant_creature waited for
native wildlife capacity before enqueueing its planting. Pending amounts were
preserved, but 31 observed commands were still waiting at the observation end.
GameControl now commits planting and a deterministic, silent creature remainder
independently. Planting and its single notice start on actual crop work, without
waiting for wildlife; the creature retains its quantity and shared crop shield.
A duplicate parent cannot expand either continuation. The production harness
covers wildlife refusal, duplicate input and restart/resume (183 checks).

The corrected 20-step mod gate passed with no skips. The test game saved and
reopened normally, matching its checkpoint and retaining bank and pending work.
The second actual @burakking.ydktr LIVE observation connected in 5.563 seconds:
47 observed commands (13 gift, 3 like, 31 follow), all 47 accepted by the native
receipt journal, all with sender/profile metadata; outgoing pending=0, no native
error/checkpoint block/demo screen, and action settings unchanged. Actual rose
gift notifications were visually checked with sender portraits, gift name/count
and 10,000 / 30,000-carrot quantities. This is observational LIVE evidence, not
a purchased controlled duplicate/combo experiment. The 28 deterministic
normalization/replay/restart tests also passed again. Planting can legitimately
wait for empty crop slots within 20m; such work remains saved until the player
moves or clears room. Wildlife continuations likewise retain native capacity.

Evidence: outputs/carrot-planet-current-steam-qa-20261204/
- live-retest-2026-12-04T11-33-17-932Z.json (before correction, failed assertion)
- live-retest-2026-12-04T11-37-15-572Z.json (after correction, passed)
- native-general-results.json, current-repeat-flight-results.json
- native-round-results.json, save-reopen-after-fix.json
The desktop preview was prepared again with this correction. The old candidate1
and first final ZIP predate it and MUST NOT be published as the final release.
No GitHub publication or Render deployment has happened yet. Do not shut down
this computer; the user revoked that instruction.

## 4 December 2026 — update in progress, not yet published

Crop work is configured at 1.8x the previous bounded throughput: planting cap
512 -> 922 slots, harvesting cap 64 -> 116, scan cap 256 -> 461, shared soft
native work allowance 2 -> 3.6ms per frame. Native calls cannot be preempted;
this is the requested work-rate change, not a measured universal FPS guarantee.
The production GameControl harness covers exact final partial batches, replayed
IDs and distinct second gifts (176 checks). The first attempted native speed
benchmarks were invalidated by old control-inbox work, native exploding carrots
and the updated demo; their error reports are not performance acceptance.

Direct gift normalization now retains all message aliases. Alias-only repeats
also advance durable normalization state for gifts/likes, so M/A -> M/B -> B
cannot create a second action, including after restart. Shared-owner delta IDs
remain independent. Thirteen focused cardinality checks pass, including real
second gift IDs, cumulative 1..5/end5, repeated like thresholds, follow replay,
alias-only persistence and fail-closed capacity. The 20-step bounded mod release
gate passed on 4 December with no skips; this is offline evidence only.

Steam currently installs demo app 5533940, build 27127388 / demo 3.2.2, differing
from the original private preview's demo 2.4. Its GameAssembly SHA-256 is
1fe16be4b8cd96b3aed4d3991a90a4e069b3388391041300bcaccedf077c3682 and metadata is
14701f6d397063fdee77dec4d55cc8e87dd4c21eb4891f4c4616834b783d203e. Read-only
inspection in outputs/carrot-planet-current-steam-qa-20261204/inspection resolves
StoryCheck 0x714c40, DemoEnd.Show 0x5743f0, Guide.Tick 0x5d9c70 and GuideHud.Hidden
0x5d6640. The source verifies a complete old/new target table before hooking.
QueryRadius adds a seventh bool sowable; callers adapt with false, while the
native strike hook preserves the exact passed filter. Plot.Sparse shifts Health
168 -> 176 and Ice 312 -> 320. WorldSetup uses the matching layout; the managed
refill regression exercises both layouts (1010 checks) and protects Moving at312.
Independent inspection additionally found NetWorld.Ready moved 500 -> 652;
WorldSetup now calls the named native get_Ready getter. The 1010 refill checks
passed again after this fix; the full gate must be rerun for that final revision.

Native current-build testing first found the old RVA guard, then QueryRadius
arity, then the old Plot offsets. Those failed sessions are retained as evidence,
not reported as completed compatibility QA. The newest Plot fix has passed
compilation/offline testing but still needs a native restart and million audit.
A Windows firewall dialog on the isolated QA executable requires the user's
manual choice; the agent does not operate that security dialog. No permission
was granted automatically. Normal user saves/bindings were not used by QA.

The 0.1.0 mod-only candidate ZIP is under outputs/carrot-release-0.1.0-candidate1;
it separates shipped support files from hash-only local Steam baseFiles. It is
not a public release. Launcher 8.0.1 integration is under
outputs/launcher-update-8.0.1 and work/carrot-publication-20261204, based on
origin/main 739c00fc. Its native-compatibility flag stays false until exact-build
native acceptance. No GitHub publication, Render deployment or shutdown occurred.
The user authorizes GitHub publication only after completed tests and leaves
Render to themselves. The user subsequently REVOKED the shutdown request after
returning to the computer: DO NOT shut down the PC. Latest LIVE test account is
@memobektas, superseding @ozgurkarip for this run.

Marketing originals (not gameplay screenshots) were generated with the built-in
image tool: assets/marketing/carrot-planet-cover-v1.png and poster-v1.png.
Prompts/provenance are in assets/marketing/prompts-v1.txt. Runtime notices are in
licenses; package-mod.py never places original Steam binaries in the public ZIP.

2026-12-03. The private preview shortcut exists and native game QA has run.
The source update is validated in the isolated QA copy. Final desktop
installation and shortcut verification are recorded below. Original Steam files
remain the read-only input.
Historical evidence below describes its own source revision; current results
and remaining checks are recorded in the latest dated section.

## 3 December 2026, LIVE portraits and hand harvesting

The B menu keeps its existing owner and action settings. In the isolated
desktop preview, accepted action messages persist the source, sender handle,
source count and managed portrait key alongside the existing receipt. Verified
sender IDs share a room-scoped key for changing avatar URLs. Native inbox jobs
and timed robots use that same local portrait. The UI uses a verified handle
when the game font cannot render a nickname and keeps the initials visible
while an image loads. Older queued jobs remain readable.

The original paw click validates and removes the first carrot. The isolated
host then uses a 3.2 m native radius query and harvests up to 29 additional
normal carrots through the native server path. A short circle marks the area.
The native 1,000,000 → 999,970 test confirmed 30 real removals on one click.

The read-only `@benyigit61` observation received 13 like packets, 6 gift
packets and 1 chat message with handles and portraits. A separate pass through
the updated source accepted 14 like events and downloaded and decoded all
8 sampled profiles. The QA game showed the actual avatar on gift and like
cards and above the robot using isolated test events. The LIVE observation
did not apply actions to a game or send chat, gifts or reactions.

The final QA run cleared the planet, awarded one win, and audited exactly
1,000,000 native grown carrots at refill before play continued. The demo-end
modal was absent in the final state. The installed desktop preview opened
with a fresh bridge heartbeat in PowerShell 7 even when its parent had
`ELECTRON_RUN_AS_NODE` set. Concurrent launch and installed manifest checks
also passed.

## Create the user's shortcut

After editors finish, close this preview and its matching headless launcher.
From the workspace root, main runs:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File apps/carrot-planet/prepare-preview.ps1
```

This requires the existing private game copy. It checks the original read-only,
stages Doorstop/CoreCLR, compiles every project-root `*.cs` with `build.ps1` and
the installed Framework compiler, then publishes verified files into the closed
copy. Assets are `gifts.json` and 905 PNGs in `game/TikMnGAssets`. Root managed
dependencies come from staged dotnet: System.Text.Json, System.Text.Encodings.Web,
System.Collections, System.Linq, System.Memory and System.Runtime.CompilerServices.Unsafe.

It creates **TikMnG Carrot Planet Önizleme.lnk** in Windows DesktopDirectory
(including a redirected desktop). The shortcut runs hidden PowerShell, which
verifies files then starts the existing Electron hidden with `desktop.cjs`.
Native B is the product menu; no external BrowserWindow. Error dialogs report
startup failure or timeout. `-SkipDesktopShortcut` stages without creating it.

Main can check the manifest without launching:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File apps/carrot-planet/launch-preview.ps1 -VerifyOnly
```

Launch uses staged `game/TikMnG.Carrot.dll`, never an unstaged `.next.dll`.
Source/asset/runtime drift requires preparation again. No process is killed.
A matching running game is reused by desktop.cjs; an existing matching owner
prevents a second Electron launch. Read failures refuse unsafe duplication.
The 45-second readiness check requires fresh native control state and bridge
heartbeat, not stale files; that is not gameplay certification.

Preparation uses a separate `.prepare-*` staging directory, rechecks closed
processes before publication, and guards interrupted publication with
`preview-preparing.json`. On failure inspect the error and reprepare while closed.
Do not manually start the game during preparation. Individual file replacements
are atomic; the entire directory is not a transaction. Staging dirs are retained
for inspection. No game assets are publicly packaged or distributed.

## Paths and integrity

| Item | Location |
| --- | --- |
| Original read-only game | `D:/SteamLibrary/steamapps/common/Carrot Planet Demo` |
| Owned private preview | `outputs/carrot-planet-preview-0.1.0/game` |
| Entry point | `Doorstop.Entrypoint.Start` in `TikMnG.Carrot.dll` |
| Runtime source | `D:/TikMnG-Forza-0.5.5/public-package/support` |
| Runtime payload | winhttp.dll, dotnet, BepInEx/core/dobby.dll |
| Electron | `D:/TikMnG-Forza-0.5.5/launcher/node_modules/electron/dist/electron.exe` |
| Existing SDK modules | `outputs/launcher-update-8.0.0/launcher/node_modules` via BALLOON_NODE_MODULES |
| Gift source | `apps/balloon-house/mod/art/gifts.json` and `gifts/*.png` |
| Save/settings root | `%APPDATA%/TikMnG/CarrotPlanet/million-v3-r140-dense` via CARROT_USER_DATA |
| Launcher identity | `%APPDATA%/TikMnG/CarrotPlanet/launcher-v1` |
| Rules | `<save root>/tikmng-actions-v1.json` |
| Integrity manifest | `outputs/carrot-planet-preview-0.1.0/preview-manifest.json` |

Required GameAssembly SHA-256:
`8f480fe62e45712b9a35190bf54e88cd1012d5b5bb7c9553bae677df48a4c758`.
Required `Game_Data/il2cpp_data/Metadata/global-metadata.dat` SHA-256:
`98f3903a0315b8ee7b45533d6708104f4608c91f61c5cc9b1663f224437591e2`.
Prepare checks both copies against these pins and compares Game.exe/UnityPlayer
against the original. Doorstop targets TikMnG.Carrot.dll, with
`coreclr_path = dotnet\coreclr.dll` and `corlib_dir = dotnet`; it does not launch
BepInEx interop. Manifest records staged binaries/assets and current mod, bridge,
catalog, Electron and direct SDK input hashes. These local integrity checks are
not signatures, a full transitive SDK audit or native compatibility proof.

## LIVE, profiles and filesystem

`desktop.cjs` owns `bridge/lib/live.cjs` and reused `bridge/runtime` normalization,
session and profile modules. Connect is explicit. Existing SDK/owner routes are
reused; no credentials or launcher accounts are copied. Gift/like/follow IDs and
Action/Amount/Text commands use `game/control/inbox`; outgoing requests use
`control/outbox`. State, status and bridge heartbeat are in `game/control`.
Logs: carrot-runtime.log, carrot-player.log, carrot-desktop.log in the private
game; preview-launch-error.log in the package root.

Profiles retain supplied ID/username/nickname/best portrait through reused
helpers; no silent-viewer identities are invented. NativeImages/ActionToast are
separate current presentation work. No portrait download/cache/render, audio or
real LIVE delivery behavior is certified by these scripts.

## Journal and checkpoint limits

WorkJournal.Save(path,state)/Load(path) are native-independent. Schema 2 persists
four FIFO command queues, up to 50,000 receipts, pending/requested amounts,
HelperLeft and nullable ActivePlant/ActiveCollect/ActiveHelper. Nonzero active
work needs a matching identity/action/requested amount; Text preserves opaque
sender/gift presentation JSON (up to 16,384 chars). No SourceFile/native pointer
is persisted. Receipts may coexist with unfinished jobs to suppress repeated
acceptance while preserving remaining work.

Save validates then flushes a unique sibling temporary file before replacing the
committed journal. Missing file means first run; invalid/legacy data returns empty
with Error and is preserved. An error state cannot silently overwrite evidence.
Integration must surface Error and suspend replay. WorldKey/CheckpointId are
caller-owned correlation values; the caller chooses a per-world journal path.

Main integrates GameCheckpoint: capture SaveSystem.PlanetOfActive before
Session.Quit, allow native quit/flush, then persist receipt/remainder/active
presentation against the actual native save hash. Mismatched checkpoint recovery
must fail closed without automatic replay. This timing still needs native QA.
Native save and journal remain separate commits: a crash between them can leave
a mutation saved without its receipt or a receipt ahead of saved mutation.
Atomic journal IO and normal-quit hash matching do not prove crash-safe
exactly-once native execution. Per-batch SaveNow may stutter; integration owns its
frequency and native behavior.

## Evidence and open verification

Earlier schema-1 pure journal harness: Framework csc with preview .NET 6
references, installed .NET 6 execution; 43 checks, compiler/harness exits 0/0.
Schema-2 active identity/presentation harness: **49 checks passed**, compile and
harness exits **0/0**. It covers FIFO/presentation round trips, 50k receipts,
active identity/action/remainder consistency, malformed/legacy data rejection,
failed atomic replacement and concurrent IO. No native execution is involved.
Both preview scripts parsed without syntax errors. Neither script entrypoint
has been invoked by this task. The catalog has 905 entries and 905 PNGs.
Read-only input inspection found the approved launcher node_modules is a
junction; external dependency hashing permits read-only links while all staging
destinations retain the no-redirect guard.

Main still owns final release-gate.ps1 on settled sources, actual preparation,
shortcut creation/click-through, native harvesting/selling/end/clean-round,
lazy install/eviction/save/reopen, checkpoint recovery and later code changes.
Source inspection, file hashes and pure journal tests do not certify them.

### Main-reported native v3 evidence, 2026-12-02

The main task reports that the new v3 world reached actualReady with exactly
1,000,000 actual grown/full carrots and matching native totals, with zero ice
and zero invalid entries. This closes the initial-world count/ice checks for
that native run only. Its HUD screenshot showed the infinite bag indicator,
wallet, restored native crosshair, gift rows and the real gift 5655 PNG.
These are main-task observations supplied in chat, not native tests or image
inspection performed by this reviewer. No artifact path/hash was supplied in
that handoff, so do not assign this evidence to a later build implicitly.

The old qa_v3 session was being quit at handoff; successful close/reopen or
pending-job persistence was not yet reported. The newest B-pulse fix and Nearby
20m planting code are explicitly not native-verified. Wallet arithmetic/sales,
helper behavior, later dense-world changes, ActionToast presentation, real LIVE
delivery/reconnect/profile/audio, native checkpoint/crash recovery and complete
round flow remain open. Older radius-200 reports remain historical.

### Read-only checkpoint scope findings, same handoff

Only this notes file was edited; no installer, launch, native/UI or test run was
performed. Findings below describe the source read at handoff and require main
fixes/validation; they are not native reproductions.

1. **P1: pending jobs cross a new-world boundary and may duplicate on reentry.**
   GameControl's field-change branch (line 122 at review) clears scan/empty/nearby
   caches, but leaves the world queues, active jobs and remaining/requested
   amounts in memory. GameCheckpoint.Enter (lines 13-15) returns immediately when
   the destination has no journal, so A's unfinished plant/collect/helper jobs
   can execute on new world B as soon as Work runs. Reentering a saved world
   calls RestoreWork (GameControl line 24), which appends PlantQueue,
   CollectQueue and HelperQueue to still-resident queues. Work dequeues those
   jobs without a receipt check, allowing a saved queued job to execute twice;
   duplicate job IDs can also make the next journal Save fail validation.
   Detach current runtime work at the world boundary while preserving its
   journal, bind pending work to a stable save/world identity, and restore a
   destination once by replacing its runtime state. Keep unassigned LIVE work
   separately so a fresh world does not automatically consume old-world jobs.

2. **P1: checkpoint entry exceptions leave a latched, unblocked field.**
   GameCheckpoint.Enter line 13 assigns `field=current; blocked=false` before
   resolving/verifying PlanetOf and its private path. If a native/path operation
   throws there, the outer tick catch logs it; subsequent Enter calls return
   because current equals field, while Work and RequireWorld see Blocked=false.
   On a failed switch, planet/journal can also retain incomplete or prior-world
   binding. Keep entry blocked until path validation and journal binding/restore
   succeed, and do not treat the field pointer as successfully entered before
   that point. Reset/detach on quit and identify saves independently of a native
   pointer that may be reused. Verify failed entry, A-to-new-B, same-world
   reentry and repeated Enter using pending work once the native UI is stable.

### Desktop shortcut re-entry fix — 2026-12-02

- Reported lock errors occurred on concurrent shortcut clicks while the first launch was still validating/starting; the first game process and fresh native/bridge heartbeat were present.
- Launch now treats a busy startup lock as an already-starting result, without a failure dialog or another game. Preparation and explicit verification still require exclusive access. Existing launcher re-entry returns before expensive file verification.
- Path validation uses direct filesystem attribute reads while retaining boundary and reparse-point checks; runtime and source hashes remain checked on a cold launch. The deployed manifest was updated only for this verified launcher script; game binaries and saves were untouched.
- Verified actual cold launch reached native UI ready. Subsequent shortcut invocation returned in 0.40 s with one game process before/after. A separate-process mutex contention regression passed; strict preparation rejection, normal lock release, path-boundary rejection and redirected-write rejection passed. Full offline release gate exit 0.
- This verifies desktop startup/re-entry only; remaining helper, planting, exit-checkpoint and real LIVE validation remain separate.

### Million-carrot round and desktop update, 2026-12-03

- NativeRoundMode verifies the pinned native methods and private local host before
  replacing story/demo goals with the mod's own round loop. Native StoryCheck
  ends at 5% mastered sectors, independent of the carrot total. The own loop
  starts ten seconds only at actual zero stock. Pending or actual planting
  cancels it. Completion awards one WIN and refills the same world to exactly
  1,000,000 audited native full-HP carrots. At that revision, wallet, equipped tool, settings and
  accepted gift receipts are retained across the refill. This was the chosen
  reset behavior because the user requested a new carrot round.
- NativeSectorCleanup harvests a sector's last 1–15 carrots after its observed
  count decreases. Actual new planting updates the baseline, protecting a new
  single-carrot patch. Work is bounded per frame and uses native ServerHarvest.
- NearbyRemoval now traverses all 735 native plots, including the nine elevated
  decks omitted by get_SectorCount's 726 ground sectors. Bounded retries handle
  late restored plots and the scanner restarts for saved pending work. This fixed
  the observed 710 healthy carrots stranded at the end of the first full test.
- Native v17 QA resumed those 710 carrots, reached zero, began countdown ten,
  planted one carrot, canceled the countdown and retained that carrot for eleven
  seconds. It then completed a WIN/refill and collected another complete million
  through the normal action. A second WIN/refill returned to an audited exact
  million. DemoEnd remained false throughout. Replaying the previous gift ID
  left the next million intact. Native quit saved cleanly and native v18/v19
  reopened that million with checkpoint work unblocked.
- Evidence is qa/native-round-v15-results.json and native-game/native-round-v17.log.
  One replay assertion initially read state.json during replacement and received
  null, then passed on a successful read. The runner now waits for a valid state.
  The earlier v13 coin assertion was removed from acceptance at the user's
  explicit direction that wallet discrepancies are unimportant for this update.
- Door branding uses the official logo with TikMNG above each native station
  entrance. Native v19 screenshots verified both the inner wall plate and outer
  entrance plate. The inner face has a separate 3.6m local offset to clear the
  curved inner wall. No collider or station physics was added.
- Save checkpoints use native-v2 canonical JSON identity, retaining gameplay,
  inventory and content fields while ignoring only documented timing/player and
  capsule position metadata. Real close/reopen and the separate CoreCLR
  fingerprint regression passed. Quit requested during initial loading can retry
  after save binding. Its new narrow exit regression and affected exit modes
  passed 70 checks. Publication failures still preserve their evidence.
- Final offline release-gate completed with exit 0 after the branding source
  freeze. NearbyRemoval's 3,048 narrow checks and round refill/countdown/queue
  tests passed for their recorded source hashes. Real LIVE gift/profile delivery
  and reconnection remain unverified during this update.
- Desktop startup diagnosis found `Preview input set changed. Prepare again.`
  because source updates had not been staged into the existing preview manifest.
  Final prepare-preview and launch-preview -VerifyOnly completed successfully.
  The actual Windows desktop shortcut opened exactly one production-copy game
  with fresh bridge/native state in 6.7 seconds. A second shortcut launch reused
  that game. Native UI, resumed-world entry and normal quit/save were verified.
  See qa/desktop-final-cold-launch.json, desktop-final-reentry.json,
  desktop-final-world-entry.json and desktop-final-quit.json.
- The user's existing private slot had an older unmatched inflight journal with
  304 pending local-test plant operations and four legacy local helper calls.
  Every command/receipt was verified local-* before recovery. The entire slot was
  copied into the timestamped backup named in qa/local-test-work-recovery.json.
  Only those pending local test commands were cleared, all eleven receipts were
  retained, and the native planet's bytes were verified unchanged. Reopened
  stock was 999,247, matching the existing progress. Checkpoint work unblocked.
  This was a one-off recovery, not automatic replay or a relaxation for LIVE jobs.
  Subsequent normal native quit published a completed checkpoint successfully.
- Cleanup of the standalone, undeployed tests/.economy-qa-20261203 folder was
  rejected by automatic approval review with `blocked by policy`. Those test
  artifacts remain outside the shipped file set.

### Character creation, round settings and helper revision, 2026-12-03

- Title Appearance now hides only TitleScreen._preview while its own character
  editor is visible. Native screenshots verified exactly one editor character,
  the title preview returning on close, and the illuminated arrow pointing at
  Görünüm with `Her yayıncı kendi karakterini oluşturuyor`. Arrow geometry is
  native UIElements, non-interactive, with bounded pulsing lights; no texture
  downloads or duplicate stage was added.
- RoundSettings writes an atomic schema-1 global target, default 10. RoundProgress
  writes per-slot cycle wins, lifetime wins and a pending-reset marker separately
  from the native save and work journal. Completing a target remains visible;
  the following successful WIN starts the next cycle at 1. A pending refill
  cannot award the same WIN twice after restart. Malformed evidence is retained.
- This supersedes the older retained-tool decision above: on WIN native upgrade
  levels and the equipped tool reset, the player returns to station 0, and money
  remains. The native basket shows cumulative Team.Harvested while immediate
  native sales continue. The HUD includes W current/target, and B saves the target.
- Native v21 bought a real upgrade, reopened it, equipped tool 3, spawned exactly
  one giant helper at scale 10 for five seconds, confirmed actual harvest and
  expiry, collected the remaining field, and observed actual zero -> countdown
  -> WIN -> an audited exact million. Tool and upgrade sums returned to zero;
  bank was retained. DemoEnd stayed false. Native v22 reopened WIN 1/target 2,
  wallet, collected basket tally and receipts with an unblocked checkpoint.
- The giant helper is 2.5 times the big model and uses a 20m collection radius.
  Native special-carrot QA moved the player beside Golden and Giant field slots:
  both actually disappeared, credited native money and left carried quantity 0.
  No separately held giant object was created. Ambient native boomer scheduling
  is restored; friendly NPC roots and their interaction prompts are removed.
- ESC screenshots verified retained native controls, removed crew/unstuck and
  community links, inset www.tikmng.com, and Yapımcı. Its destination is fixed
  to https://www.tiktok.com/@mangao7tv, as confirmed by the user. Appearance,
  settings, save confirmation and native menu behavior remain.
- Real @thecadyxd observation received 3 gift and 11 like packets. A separate
  actual headless-owner/native-game run applied at least 32 normalized LIVE
  actions and drained their work. Afterwards the upstream reported LIVE ended;
  the native status showed the ended/waiting/retry reason. No follow packet was
  observed. QA-only bindings and the two-WIN goal are isolated from user data.
- Shared-owner startup auto-connection is authorized only with a launch account
  and complete owner URL/token pair; standalone stays explicit. Offline tests
  verified one owner/game start and the fixed producer URL. Actual publication
  through TikMnG Launcher is a separate, unperformed operation.
- Evidence: qa/native-features-v21-results.json, golden-walk-after.json,
  giant-walk-after.json, native-v22-reopen-results.json and
  native-live-delivery-results.json. Focused tests passed 233 persistence, 28
  reset, 688 existing refill, 111 helper, 60 special-carrot/cleanup, 283 UI,
  4 wiring and 9 menu checks. Full release-gate passed after the UI/source freeze.
  Ambient encounters and NPC removal have hook/static regression coverage;
  their long-running natural timing was not separately observed in this run.

### Installed desktop startup and LIVE delivery, 2026-12-03

- Reproduced the desktop failure `Preview input set changed. Prepare again.`
  The shortcut was validating the actively edited project and running its
  launcher directly. Manifest schema 2 installs the launcher and its bridge
  into `game/TikMnGLauncher`. Normal startup verifies that installed snapshot,
  the game and the runtime. Preparation and `-VerifyOnly` also validate the
  development inputs. The installed launcher uses its staged gift catalog.
- Rebuilt and verified the private package. The actual desktop shortcut opened
  the installed game in 5.3 seconds with one game and one owner. A second launch
  reused both processes. Verified the illuminated arrow, single character in
  Appearance and 905 catalog entries. The existing 999,247-carrot save reopened
  with WIN target 10 and closed normally. The lock regression also verified that
  development-source changes cannot reject an otherwise valid installation.
- Accepted LIVE actions now retain their original IDs in the atomic, bounded
  `tikmng-outgoing-v1.json` journal before passing into the native inbox. A full
  inbox waits for capacity. Persistence errors pause LIVE and retain the accepted
  command for retry. Successfully written commands leave the journal, and a retry
  uses the same ID so the native work journal can reject duplicates. Offline
  regressions covered full inbox, reopen, journal failures and invalid evidence.
- Final offline release gate and 13 focused bridge tests passed. Live delivery
  into the game was observed before the journal addition and the last journal
  changes were verified offline after the upstream broadcast ended.
- Desktop evidence: `qa/desktop-v23-cold-launch.json`,
  `qa/desktop-v23-reentry.json`, and `qa/desktop-v23-save-and-quit.json`.

### Havuç Gezegeni title, reactions and producer chat, 2026-12-03

- The title shows the moving TikMnG name over Havuç Gezegeni. The existing
  appearance prompt and menu still work. The HUD's TikMnG text sits under
  and to the right of the carrot icon, in the marked area. Native screenshots
  confirmed the title, relocated brand and full-body Angry/Happy reactions.
- Planting shows the native Angry preset and collecting shows the native Happy
  preset after the operation succeeds. The full-body preview and local face
  reuse the native face masks (`1 << 1` and `1 << 6`). One native preview stage
  is reused and the temporary local expression is restored afterwards.
- Robot portraits stay with their owner by native bot identity; the async cache
  uses the actual sender's CDN portrait or a name-based fallback while it loads.
  A compact toast is enqueued only after the native bot exists. QA observed the
  loaded round portrait and sender toast.
- The exact case-insensitive `manga` comment from SDK sender `mangao7tv` uses
  the currently subscribed LIVE room. Each new message ID creates one durable
  command for two giant robots at 30 seconds each. Replays reuse the same ID;
  other handles, history and mismatched room packets are rejected. This was
  verified through standalone and Launcher 8 shared-owner fixtures; the older
  relays without sufficient identity/room data cannot authorize the command.
  A production TikTok comment from the real account was not replayed for testing.
- Native QA confirmed two distinct robots with the same sender/portrait key,
  an 8m initial separation, and no extra robot on replay. Two distinct commands
  created four robots, all gone after their 30-second durations. Evidence:
  `qa/native-manga-pair-results.json` and `qa/native-manga-repeat-duration-results.json`.
- Only the boomer from a combined planting action is scoped when its native
  blast runs. It skips crop damage to that action's newly planted slots and
  retains native effects and knockback. Standard and ambient boomers still use
  their normal crop damage. Recovering a partial combined series without its
  native slot provenance keeps the blast effect and conservatively skips crop
  damage for those remaining blasts. The real test planted 128 and recorded
  eight actual protected blast hits in `qa/native-combo-protection-results.json`.

## Timed prison and rescue gifts (3 December 2026)

The B menu exposes Hapse At and Hapisten Kurtar both as gift bindings and in
Eylem Denemesi. Each binding defaults to one second, configurable up to 3,600
seconds per gift. The normal gift bridge applies streak increments and durable
command IDs. One cage extends on additional gifts and rescue subtracts time down
to zero. Its anchor follows the planet's local vertical. The player can walk
inside the walls. Camera obstruction casts ignore those walls.

The bars and lock use the game's mesh builder. The short two-part latch clip
uses the game's effects player after the animated drop lands. An accepted
extension of a closed cage plays one latch per command. Restoring a saved cage
does not replay the drop or latch. The optional clock and anchor share the
existing work checkpoint with gift receipts. A new round clears the cage.

Private native QA exercised the one-second B-menu test, 100-second action,
duplicate delivery, sprint at the wall, partial rescue, expiry, save/reopen
and the next clean one-million-carrot round. Results are under the preview's
qa/prison-native-{actions,restore-expiry,round,menu-result}.json. The effects
playback call was observed. Real LIVE gift delivery and the sound heard on a
viewer's device were not tested.

## Centered rapid notices and forward harvest marker (3 December 2026)

ActionToast now retains the five newest applied results for one second each,
using a monotonic wallclock. New arrivals evict the oldest at capacity. All
five native views stay bottom-centered above the equipped tool, with a rose
outline, sender identity/portrait, trigger label, gift image/name/count and the
applied action amount. Expiry continues through menus. Angry/happy reactions
keep their independent 3.2-second presentation. The texture pool is bounded at
36 slots to accommodate the five portrait/gift pairs alongside menu/helper UI.

The hand marker is a 1.6m radius disc anchored 2.4m in front of the player,
using the camera's horizontal heading and the native planet surface. The
hand's native aim selection and up-to-30 harvest query share that center.
Other tools show their native target centers. The fifth Strike tool now uses
56m length and 6.4m impact radius, doubling both former dimensions. Its ready
and cooling previews are blue. A thread-scoped wrapper expands only the local
host's native StrikeBlast query and matching native effect. Normal hand,
robot, planting and other-owner queries keep their own radii.

The local release gate passed, including 34 harvest-aim checks, 10,052 flow
checks and 110 notification presentation checks. Native QA confirmed a
30-carrot fixed-forward hand harvest, a 19-impact expanded strike, compact
profile/gift/like cards, and the next one-million-carrot round during earlier
prison verification. A 45-second real connection to 2fan.live received nine
gift packets, twelve like packets and one chat message. A subsequent native
headless-owner session applied real like events with temporary QA bindings
and populated portrait files. Some first-arrival portraits may load after
their short card expires. The identity fallback remains available immediately.

QA action bindings were deactivated and the test game was exited normally.
No remote LIVE gift settings were changed. The desktop preview is staged via
prepare-preview.ps1. Public Steam content redistribution is outside this mod.
Fresh headless startup now writes disconnected status before any explicit
connection, replacing a stale connected status from the previous run. The
headless regression confirms this without opening LIVE.


### Preview character isolation, 3 December 2026

- Native title and appearance previews share layer 29 and the main preview spot.
  Hiding a UI texture alone does not isolate what a preview camera can render.
  NativePreviewIsolation assigns title/editor models, accessories and pedestals
  to layers 30/31 and limits each camera to its own layer. Visibility switches
  the active stage; the native rig and saved appearance remain owned by the game.
  Replaces the old one-time +32 transform shift, avoiding cumulative offsets and
  stale pointer caching when the editor stage is destroyed/recreated.
- The actual helper passed 27 transition/replacement/null/destroyed-stage checks.
  Native QA observed a single character on title, appearance, rabbit/robot body
  change, close/reopen and clothes tab. Full local release gate passed. Native
  evidence: qa/preview-isolation-native-20261203.json. No new LIVE claim.
- Fart menu preparation is retained under qa/pending-fart-menu and is excluded
  from this preview until the user selects audio and the native actions exist.
  Ten separately sourced MP3 audition previews are in
  outputs/havuc-gezegeni-ses-secimi-20261203 with SOURCES.json; none installed.


### Selected fart actions and sustained sound, 3 December 2026

- User selected audition 02 (Small Fart) from the local ten-sample audition.
  The short 24kHz mono PCM copy is used once for a manual double-Space dash.
  For upward gift flights, selected-fart-sustain.wav extends only its active
  0.28-0.52 second body with pitch-preserving FFmpeg atempo, then gently levels
  RMS. This avoids looping the original quiet tail and restarting every 0.95s.
  The 7.057s sustained clip exceeds the 3.82s hard ascent sound deadline, so no
  clip restart occurs during a normal 100m launch. Native source volume stays
  constant and follows GameSettings master/SFX values; audio stops at the apex,
  blocked UI, world detach, reset or timeout. The short dash source stays separate.
  Audio source/provenance hashes are kept in assets/audio; regeneration uses
  tools/prepare-fart-sustain.py and the existing local FFmpeg installation.
- Native PlayerMotor.RocketJump, radial gravity 20 and original collisions/landing
  remain in charge. No hover or transform teleport. Initial native QA measured
  24.999924m and 99.99831m peaks, then grounded/no playing audio. Double-Space
  chooses movement direction (camera heading fallback), boosts for 0.6s at
  25m/s, then removes its own horizontal boost. Native geometry can stop a dash.
- Green native pooled PuffRing particles originate behind the rabbit. Smoke was
  increased to nine initial puffs and three every 75ms for the big action, with
  larger soft puffs and a bounded maximum of 48 tracked puff slots. This does
  not allocate a mesh or a persistent particle object for every incoming gift.
- B lists Küçük Osuruk and Büyük Osuruk, unit kez and default one. Gift combos,
  likes and follow use the shared bridge. A count N is one active flight plus
  a deterministic persisted N-1 remainder; busy events remain pending. Toasts
  are submitted after RocketJump succeeds. No source/identity is synthesized.
- Pure input/trajectory/WAV/envelope, native command queue and bridge regressions
  are included in release-gate.ps1. Synthetic/native-local tests and real LIVE
  are separate; no new real LIVE delivery/profile test is claimed by this change.

- Final native revision: sustained source stayed playing on every sampled rising
  state, then stopped at apex/landing; 99.99974m big peak. Forward glide measured
  14.9996m in open terrain and its one-shot stopped. A count-two small flight
  series plus a duplicate incoming ID completed exactly twice. Dense green
  smoke was observed behind the rabbit; tracked smoke peaked at 48. Both action
  choices/count unit were visible in the real B menu. Evidence is retained in
  qa/fart-final-native-results.json and the matching time series. Test panels
  and the QA game were closed normally before staging. Actual keyboard timing
  is covered by the tap classifier tests and synthetic QA tap sequence; the
  measured native glide used that sequence, not a claimed physical key test.


### Audio selection correction, 3 December 2026

The user rejected the stretched selected-fart-sustain.wav as robotic. Do not
reuse extreme time stretching for this action. Audition 02 remains the short
sound choice; the long upward-flight sound needs a separate naturally long
recording. Four unmodified source MP3 previews were downloaded and decoded in
outputs/havuc-gezegeni-uzun-ses-secimi-20261203 with exact URLs, hashes and measured
durations in SOURCES.json (5.97, 7.26, 11.34 and 7.18 seconds). These are awaiting
the user's choice and have not replaced the staged game's long sound yet.

### Approved recording 04, 3 December 2026

The user selected Morning Fart from the four natural long audition recordings,
omitting exactly the first three seconds for every fart action. This supersedes
audition 02 and the rejected stretched sustain described above. Source MP3 SHA-256:
594aa7428cc560c9fa4464b068ff8792fb84681adf31fdd8f0d296113ed244f5.

- `selected-fart-long.wav`: unchanged decoded PCM from frame 72000 onward at
  24 kHz mono, 4.181792 seconds. Used for both upward flight actions.
- `selected-fart-short.wav`: first 0.65 seconds of that same trimmed recording,
  with only a 12ms end fade. Used for the double-Space forward glide.
- No time stretch, pitch change, RMS leveling, synthesized tone or repeated
  fragment. The full long clip exceeds the ascent deadline, avoiding a restart.
  The legacy `tools/prepare-fart-sustain.py` now prepares only this approved
  recording; provenance and output hashes are in `selected-fart-source.json`.
- Independent source regression compares the entire long PCM against a fresh
  source decode after exactly 3 seconds. Short prefix matches the same source.
  Full local release gate passed. Native QA saw sound on all 19 rising samples,
  a 99.99945m peak, then stopped audio. Short audio started/stopped once with one
  synthetic double-tap glide. Evidence: qa/fart-choice4-native-big.json and
  qa/fart-choice4-native-short.json. No new real LIVE or hardware-key claim.

### Last-carrot navigation, 3 December 2026

NativeCarrotGuide is a read-only HUD direction arrow with surface distance,
automatically enabled for 1..25,000 real grown carrots. It is hidden above that
threshold, at zero, during world setup/refill, and while B/ESC/Tab or another
native modal hides normal gameplay. The existing map glow is preserved.

Targets come from real native grown plot counts and nonzero/nonvoid HP, with
native IsGrown validation. Pos arrays remain rooted with pointer-sized handles
while scanned. Search prioritizes nearby plot centres and continuously refines
the live target using the player's current position. No old-origin winner is
restored at sweep completion. There is one shared soft 1.2ms scan budget, at most
one native plot materialization and 128 live points per frame; plot ranking is
incremental. A native call cannot be preempted by the soft budget. One fixed
arrow is reused; no per-carrot UI or gameplay/save/count changes.

CarrotGuideRules has 1,345 pure checks, including the exact 25,000 boundary,
menus/zero, bearings on rotated hemispheres, altitude-independent great-circle
distance, and same/antipodal points. Initial native QA observed the arrow at
24,714, retargeting after harvesting, suppression in B/ESC/both Tab map views,
and suppression after planting to 25,713 and after the next million-carrot round.
Final runtime refinement is checked separately in qa/guide-native-final.json.
That revision kept a validated grown target while the player travelled 18.24m,
completed 33 incremental sweeps, hid the arrow at an observed zero/countdown 10,
then started a fresh real 1,000,000-carrot round with one added WIN and no demo
screen. The largest measured scan was 3.41ms including a non-preemptible native
call; 1.2ms is a soft loop budget, not a hard frame-time guarantee. A 1,000-carrot
batch did not happen to remove that revision's selected target, so its unchanged
target was not counted as a second retarget proof. The earlier explicit native
retarget observation is retained in qa/guide-native-results.json. QA closed and
saved normally. No real LIVE traffic was generated for these navigation checks.

### Fresh start versus continue, 3 December 2026

User reproduction was confirmed in the normal preview log: all five native
slots were used, so `new` raised "Beş kayıt da dolu" and did not Host. The error
only went to the hidden B status, while `continue` always selected slot zero.
Selecting a different free slot also made the two menu choices inconsistent.

`NativeGameStart.Open` now uses the primary slot for both choices. Continue
forgets native loaded SaveData, validates the pre-Host checkpoint and opens that
slot. Fresh start first atomically moves the complete previous primary folder
into the same private root's `tikmng-start-backups/<UTC>-<GUID>/slot1`, then
prepares and hosts a clean primary slot. It never deletes a save or overwrites
one of the other four slots. Global settings, appearance, action bindings and
LIVE ownership remain at their existing locations. Active world, unfinished
close, busy native save, invalid slot path and failed backup veto Host. The
normal menu keeps start errors visible below its choices. RoundProgress.Bind
reloads its world-entry path so replacing the same slot cannot retain WIN memory.

Evidence: 51 storage/native-routing checks including five occupied slots,
verbatim malformed/inflight evidence, repeated unique backup, blocked destination
and wrong paths; 236 persistence checks including same-path fresh WIN reset.
Actual native UI "En Baştan Başla" was clicked on a private copy of all five
occupied user slots. Initial WORLD_ACTUAL_READY audited exactly 1,000,000 healthy
carrots. Incoming real likes/gifts then changed that QA planet as expected.
After normal save/quit, continue restored 999,455 carrots, bank/harvested 555 and
tool 4. A second fresh start without LIVE reset to 1,000,000 carrots, money,
harvested, WINs and upgrades zero, tool 0. Two old primary folders were retained
and slots 2..5 stayed byte-identical. Reports: qa/fresh-start-native-initial.json,
qa/fresh-start-native-continue.json. All tests used a copied private QA root;
the normal user's five save folders were not reset by testing.

### alibisakinol LIVE and action acceptance, 3 December 2026

- Actual headless launcher connected to @alibisakinol on attempt 1 in about 7.9s.
  The first count-only observation received 8 gift, 46 like, 1 follow and 17 chat
  packets, with identity/portrait metadata present in 72 packets. No connection
  failure transition was seen. A separate later connection also reached connected.
  Reports: qa/alibisakinol-live-observation.json, qa/alibisakinol-second-connect.json.
- Real gift upgrades, repeated like-driven harvest and follow-driven planting
  reached native gameplay. Real sender/like/follow toast identity and a portrait
  were observed. 22 new native portrait PNGs were present during the final check;
  a downloaded LIVE image also rendered on a locally requested robot and toast.
  A new identity may initially show its letter while its asynchronous image loads.
- All 13 native B actions completed separately: exact 200 removal and 100 planting;
  four-step up/down; small/big/giant helper spawn, native harvest and timed expiry;
  creature and protected compound planting; prison/release; 25m/100m fart flights
  with playing then stopped sound. The local native report is
  qa/all-actions-native-results.json. Offline action normalization additionally
  checked all 13 for gift amounts, duplicate IDs, repeated same-user like
  thresholds and follow dedup: qa/all-actions-bridge-matrix.json.
- A multi-gift creature defect was found: its bridge deliberately sends amount 1
  plus Triggers N, while GameControl previously ignored N for plain creature.
  It now persists N-1 as a bounded deterministic native series; each successful
  series spawn records its own receipt and next remainder. Parent retransmission
  cannot expand it again. Offline real GameControl harness now passes 583 checks;
  native final QA confirmed three successful receipts and an ignored duplicate
  parent: qa/creature-combo-native-final.json.
- The full local release gate passed. Synthetic action tests, observed real LIVE
  packets and visual checks are distinct; all 13 were not purchased individually
  as real gifts. These sessions establish behavior on this device, not universal
  future network/TikTok availability. LIVE was disconnected and QA saved/closed
  normally. Combined report: qa/start-live-complete-results.json.

### B menu input recovery, 3 December 2026

The user's normal session showed a valid first gift row and an empty second
amount. CaptureRows previously validated every visible row during navigation,
so tabs, action/gift selection and adding a row repeatedly failed. NativeMenu
now retains incomplete amount drafts across those operations and validates when
saving. Amount errors reveal the row/page and queue focus after the mouse has
released. Missing or duplicate gifts reveal the relevant gift picker. Test
commands use their own selected action and quantity. The save control is visible
on gift/engagement tabs. Grouped Turkish integers such as 10.000 and 1.234 are
accepted, with the existing per-action limits preserved.

Empty/invalid usernames receive a Turkish message and focus the account field
before a LIVE request can be queued. Valid usernames trim whitespace and @.
Disabled incomplete engagement settings restore the last saved valid values in
both the display and JSON. Reselecting an action with the same quantity unit
preserves its amount. Validation messages remain visible for four seconds.
NativeUi retains the latest suppressed status and displays it after that period,
while GameControl consumes each changed bridge status once.

The executable menu-input regression runs production NativeMenu with an in-memory
native UI double. Its 30 checks cover incomplete drafts, off-page validation,
unchanged files after failure, normalized quantities, manual test dispatch,
username validation, disabled/active engagement errors, repeated action selection,
and missing/duplicate gifts. The full bounded release gate passed with that test
included. This harness does not implement Unity input or actual LIVE.

Real UI checks used only qa/b-panel-input-a39cb60f8b8049999ff361ceab3a3377.
The earlier UI revision connected to @alibisakinol, accepted 1.234 in Havuç Sil,
and logged exactly 1,234 removed. Incoming LIVE engagement also modified that QA
planet, so an isolated final carrot count was not used as proof of the amount.
Saved 10.000 reloaded as 10000 after restart. The user confirmed physical B opens
the menu; automated printable B injection was not used as physical-key proof.
On the final DLL, real UI verified delayed username/amount focus, visible row
errors, working tabs, hidden test-tab Save, a second @alibisakinol connection,
restoration of connected status after validation, and a disabled blank like
amount restoring its saved 1000 before saving. LIVE was disconnected and the
normal Oyundan Çık button closed the QA game and launcher.

The updated deliverable remains the existing private desktop preview. Its
manifest covers the installed DLL and headless launcher. A portable public mod
installer and clean installation on another device have not been verified.

### Repeated LIVE actions and saved defaults, 3 December 2026

Direct SDK normalization now prefers the original message ID over a transport
wrapper ID. Like/follow receipts retain all supplied message aliases, so mirrored
wrappers cannot advance an engagement threshold again. SDK decoded historical
objects are rejected for gifts, likes and follows before action dispatch. Gift
series still use cumulative maxima and apply only new increments, without
waiting for a final series packet. A later genuine threshold from the same
viewer remains eligible.

Normalization receipts, cumulative gift maxima and like remainders are persisted
with pending outgoing commands in one atomic schema-1 commit. Startup loads the
saved action settings first, then restores compatible like progress. Changed
like rules clear incompatible remainders. Invalid state fails closed and keeps
its evidence. Legacy pending files without normalization remain readable.
Unsaved normalization progress also prevents a clean launcher exit when its
publication fails, even if no threshold/action was produced by that packet.
An already baselined verified room stays eligible after the shared owner's
journal changes or an HTTP 409/retry, so its first fresh gift/like/follow is not
silently drained. Initial attach and changed/unverified rooms still baseline
their backlog. Stable IDs skipped during baselining remain skipped across later
journal replacements/reconnects (bounded 50,000, fail closed without eviction).
The deterministic shared-owner restart regression covers initial/changed-room
backlog replay, same-room fresh events, hydrated dedup and HTTP error recovery.

Existing saved settings remain authoritative: no update seed overwrites the
user's bindings. The normal 13-rule settings file was byte-identical to the
pre-update SHA-256 13331C6416C84C67939149EFECE3811E8F8CFD5CD45D0C69B4A7496A348706BB.
The settings regression reopens chosen gift quantities and like/follow settings
three times. These are this installation's defaults; this change does not
publish the user's settings as defaults for other installations.

Native fart commands now pass their entire count to one finite powered flight.
Additional counts extend its energy clock while preserving the original radial
origin/apex; they do not queue another landing and RocketJump. Each count adds
one existing ascent duration (about 3.17s for big and 1.59s for small at 20ms
physics). All supported counts contribute, without a silent 120s truncation.
Native gravity/collision own the final fall. The existing approved recording,
loop and cloud pool are retained during powered ascent/hold. LaunchCount remains
an accepted-command diagnostic; it is not a count of physical RocketJump calls.

Plant/collect notices are emitted on the first actual slot change. Compound
plant/creature and multi-helper series announce once, with the presentation flag
stored in the work journal and propagated to continuation jobs. Completion
status is separate from the toast. Local planting processes up to 512 slots per
frame within its existing 2ms shared budget instead of throttling 24 every 40ms.
The 20m empty-slot legality and bounded native work remain intact; an action
waiting for legal empty ground announces when it can actually start planting.

Evidence in the private preview's qa directory:
- repeat-native-results.json: actual 2,000 removal, ignored same-ID replay,
  immediate notice while work remained, and 200 compound planting with one
  notice and no delayed completion notice. Its initial flight summary is NOT an
  acceptance result: partial diagnostic file reads and the accepted-command
  counter were misinterpreted by that first observer.
- repeat-flight-native-results.json supersedes that flight observation: two
  accepted commands of two big counts each kept native height at 100m during
  the hold, sound powered continuously, then landed normally by 20.5s. No native
  fart error was reported. The observer retries partial diagnostic reads.
- repeat-live-native-results.json: the actual headless launcher connected to
  @serkanwstt on attempt 1 in about 5.6s. One observed 100-like threshold produced
  one 1,000-carrot compound action with sender/name and cached avatar metadata;
  no outgoing work or planting remained after the observation. No real gift
  packet arrived, so purchased gift-series behavior is covered by replay tests,
  not a purchased live gift in this session.
- repeat-round-native-results.json: native million removal, countdown, one WIN,
  refill to exactly 1,000,000, no demo modal, and an ignored old command after
  refill. Native gameplay/tests use an isolated QA data root, never the user's
  normal save. Menu input, native motor double, persistence and repeat-delivery
  checks remain part of the bounded release gate.
- repeat-reopen-native-results.json: the final installed native build reopened
  the last saved 999,692 carrots, bank and one WIN with no checkpoint block or
  pending work. Replaying the old million-clear ID after reopening changed
  nothing. The saved count is below the earlier refill snapshot because native
  background/special harvesting continued before the normal close; reopening
  preserved the actual saved state rather than resetting it.
- Final installed build connected to @serkanwstt again at 20:55:08 UTC. A real
  LIVE-triggered 10,000-carrot collection command was queued once at 20:55:09
  and completed at 20:55:10. These settings assign that amount/action to a gift,
  not engagement. This is additional real gift-path evidence, not proof that a
  purchased five-count combo was exercised. LIVE was disconnected and the QA
  game then saved/closed using the normal window-close control.

### Downloadable user gift guide, 3 December 2026

The user's GEZEGEN-HAVUC-1796326159964.png is bundled verbatim as
assets/presentation/gift-guide.png (SHA-256
160A20ACFAD53B92B1296F3409EA4C32BED54523871F992820FE29BC9FDFDCF1).
The in-game B menu has Hediye Görselini İndir beside its tabs. This sends a
fixed request to the existing headless owner; Electron resolves the current
Windows Downloads folder. It writes TikMNG-Havuc-Gezegeni-Hediyeler.png without
overwriting existing files, reuses an identical download, and chooses a suffix
if the filename is occupied by different content. Request text cannot select a
path or URL. The native B footer reports success/failure. It works without LIVE
and without validating or saving incomplete gift rows. The supplied image does
not silently replace the user's current bindings or quantities.

Preview preparation and its manifest include the original PNG. Headless route
tests check the exact exported bytes, occupied filenames, repeat-click reuse,
unchanged settings and no extra window/LIVE connection; the native menu harness
checks dispatch while a gift amount is incomplete.
Actual final B UI click displayed the saved-to-Downloads success message;
the exported file's SHA-256 equals the bundled original. A repeat click reused
that same file. The final menu font was visually checked, and the final 18-step
bounded release gate passed including the headless download route tests.

### Published-install hotfix 0.1.1, 4 December 2026

The publisher's saved rules were local AppData, while the 0.1.0 installer only
shipped an empty default list. A sanitized public `assets/settings/default-actions-v1.json`
now contains the 13 approved gift/action/quantity bindings and engagement rules.
Both the headless owner and direct native startup seed only a missing settings
file atomically. Existing custom, intentionally empty or corrupt files are not
silently replaced. An empty native B menu offers `Hazır Eylemleri Yükle` as an
explicit recovery choice; it preserves existing engagement settings. The public
bundle contains no account, profile or connection credentials.

Native wheel consumption previously let CameraDrive override the custom zoom
target. Input is now sampled once per frame immediately before CameraDrive;
native scroll is suppressed at that consumption point while retaining collision
and smoothing. Isolated fresh-user native acceptance displayed all 13 rules.
Real wheel input moved the target from 5 to 9.8m, actual distance to 9.749m,
then reversed to a 6.2m target and 6.344m actual distance. This is separate from
the 227 native seam and 11 pure zoom assertions.

The final 25-step mod release gate passed. Native local acceptance exercised all 13
action kinds, ignored repeated command IDs, and completed a full million-carrot
round: 10-second countdown, exactly one WIN, exactly 1,000,000 refill and no demo
modal. These hotfix checks were offline; previous documented LIVE evidence is
not presented as a new purchased-gift test. The publisher's personal settings
file was preserved. Package version is 0.1.1; launcher version is 8.0.2.

Final installation acceptance also caught a native startup race: a non-null
IL2CPP domain is not a readiness signal. RuntimeStartup now checks the corlib
and published native main thread before domain lookup/thread attachment. The
current hash-pinned build's two exported readiness getters were inspected as
simple pointer reads. Five pure readiness checks guard premature attachment.

Reopen acceptance exposed demo 3.2.2 clocks PlayersSeconds at the root and
PlaySeconds in each player. Native final shutdown may update them after the
close task commits. CheckpointFingerprint native-v3 excludes only these
additional clocks at their exact paths; fields, money,
harvest totals, equipment, receipts and unknown properties remain protected.
The exact native-v2 and raw-hash readers remain available for old checkpoints.
An old completed checkpoint may also match the native .bak file, but only if
the current primary and that backup match under every v3 protected field.
This restores clock-only late saves without skipping field/bank/work integrity.
Inflight or otherwise mismatched checkpoints still fail closed. Full native snapshot
mutation tests and close/restore tests are now included in the release gate.

The deliberately long installation test directory produced a 266-character
metadata path and Unity's own Failed to initialize IL2CPP dialog. A short
isolated library directory is used for final native installation acceptance.
This is distinct from the earlier mod-thread initialization race. Original
Steam files and publisher settings remain untouched by both test cases.


### Viewer rabbit helpers 0.1.2, 4 December 2026

Standalone katıl / katil chat commands accept Turkish I variants and any case. The same LIVE owner, room/freshness guards, sender cache, durable normalized receipts and outgoing queue are reused. A valid distinct viewer leases one rabbit for 60 seconds by default. B / Beğeni ve Takip now includes enabled and minute+second fields (1–3600 seconds). Existing gift rules and deliberately saved values are preserved.

These are native visual rabbit prefabs with seeded, varied CharacterAppearance, native RabbitRig and AnimGraph, matching the local player's visual scale. They are not extra NetPlayers/network owners or colliders. Read-only metadata confirms Randomized is static (0x96) and ForVillager is instance (0x86); exact Object.Instantiate(Object) and component signatures avoid generic/overload ambiguity. Game assets remain in the user's verified local Steam installation and are not shipped.

The current player position is captured when each rabbit spawns. Spherical placement targets a nearby 60–90m band and validates actual native distance within the requested 50–100m range. Native Surface owns terrain height. Helpers continuously walk/turn along remaining crop lanes, harvesting while moving with the first-level hand radius 1.6m and max30 per use. ServerHarvest tool0 applies real crop/economy state. Global bounded crop-query work is shared fairly; appearance/movement never add fake carrots. Upgrading the local tool does not upgrade viewer hands.

256 concurrent actor slots and 266 overhead portrait slots (10 existing robots +256 viewers) support the measured 100-viewer case. The native texture pool is292 (portraits +12 picker +4 gift rows +10 toast textures). Portaits use existing cached PNGs/circular rendering and retry without blocking a join. Actors expire on their own monotonic lease clock, do not extend on active repeats, and can rejoin on a genuinely newer message after expiry. World exit destroys only owned scene clones and frees GC handles.

joinIssuedAtMs is captured once at chat normalization, retained through the outgoing envelope and native IssuedAtMs/WorkJournal text. Native completed lease windows remain in a bounded versioned private viewer-rabbit-leases-v1.txt, flushed and atomically replaced with a backup. This rejects queued active-time messages even after expiry and process reopen. A corrupt history fails closed. World commands received during blocked/pending/committed close stay in the readable JSON inbox for re-entry; they are not stranded as .pending files.

Random unforced Boomer spawns during normal harvesting are suppressed at Wildlife.Spawn. The verified ServerPopped caller ignores a null return. Explicit plant/creature actions use a thread-local dispatch scope and keep native blast/movement/protection. Native forced calls, wanderers and clovers stay intact. Existing like/follow plant_creature rules are unchanged.

Local native tests are distinct from real LIVE delivery. See verification: 100 actual native rabbits, 60-second expiry, at least334m continuous walking in the first50s, 100 appearance variants, native crop reduction, 59.995–89.811m spawn distances, normal expiry/rejoin and native process reopen with an old queued timestamp. Example portrait images are synthetic fixtures. No new real TikTok gift/chat test or Render deployment was performed for this release.

5 Aralık yayın sonucu: GitHub main ve carrot-planet-0.1.3 / v8.0.3 etiketleri
124b8f2eb62edd0f2232562d1984e28f21e46be3 commit'inde. Her iki release açık,
latest v8.0.3. Üç ana indirme HTTP200 ve doğru boyutta. Tam milyon turu /
ekim-silme / paketlenmiş launcher kayıt yeniden açılışı geçti. Mod28adım,
launcher568test, sunucu kapısı exit0 (6 mevcut skip). Render yapılmadı.
Kanıt: outputs/carrot-update-20261205/publication.json.

### Steam 27175814 opening and offline LIVE status — 6 December 2026

0.1.6 pins GameAssembly 4b762c1a1ba34e1537142e44c34709bdba8ef06ad9d6dfe405d03c2fe1dc4ef2 and metadata 65f6b63747054c5a76aa95772d0c904d4048b3cb29043d7f7b3e7c91f874a593. All ten round/tool hook RVAs changed; signatures and crop layouts stayed intact. NativeToolProgression retains the independently verified 27155743 pair/table and rejects mixed pairs. NativeRoundMode verifies the new full pair before selecting its new complete table.

ContentView now owns _comets instead of _comet/_cometRock. NativeFieldCleanup hides each actual CometLook.Crater/Rock using a bounded 256-entry Object[] and the explicit ICollection.CopyTo overload. One reusable GC handle is released on world exit; no guessed Dictionary Entry stride or crop/save mutation is used.

Standalone SDK and Launcher LIVE owners verify room status before connected and every ten seconds thereafter; failed/ended verification clears connected. Shared clients consume the same owner's state and do not open another TikTok connection. Desktop carries roomId to native B; stale bridge files and a fresh IPC heartbeat without a verified room cannot display connected. Event receipts, gift quantities, saved bindings and private save schema are unchanged.

Launcher 8.0.6 is necessary here because published 8.0.5 embeds the old exact native proof and rejects a new-build game package. Other game/widget rendering, dependencies and launcher main/preload remain unchanged. Original Steam files stay read-only. Isolated old-save, runtime, bridge and release evidence lives under outputs/carrot-016-hotfix. Local/synthetic actions are not real LIVE delivery. Render remains user-owned.

