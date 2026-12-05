# Havuç Gezegeni 0.1.5 alet kademesi devri

Bu not alet tarafının dar teslimidir. GameControl, Bootstrap, WorkJournal,
NativeUi, NativeMenu, desktop/bridge ve release-gate değişikliklerini Main yapar.
Yeni API doğrudan journal veya LIVE/receipt verisi yazmaz. Aynı command'ın ikinci
kez Shift çalıştırmamasını mevcut GameControl receipt kapısı korumalıdır.

## Kararlaştırılan ölçek

Main `MonotonicFloor` seçti. Baseline sabitleri değiştirilmedi; explicit politika
yalnız son ailenin efektif başlangıcını yükseltir. Strike length 56m kalır.
Ek rank için yarıçap çarpanı sqrt(1.3), dairesel alan çarpanı 1.3'tür.
Rake'in native süpürme geometrisi, vacuum filtreleri, launcher bomblet davranışı,
strike hattı ve hasat hızı/hasarı native kalır. Dolayısıyla aynı tıklamada çıkan
havuç sayısının %30 artması vaat edilmez; doluluk, çizgi/örtüşme ve HP etkilidir.

| Tier (journal) | Native ToolId | Ad | Efektif yarıçap, m |
| --- | --- | --- | --- |
| 0 | 0 | Patiler | 1.6 |
| 1 | 1 | Yaba I | 5 |
| 2 | 1 | Yaba II | 5.700877 |
| 3 | 2 | Süpürge I | 8 |
| 4 | 2 | Süpürge II | 9.121403 |
| 5 | 2 | Süpürge III | 10.4 |
| 6 | 3 | Roketatar I | 12 |
| 7 | 3 | Roketatar II | 13.682105 |
| 8 | 3 | Roketatar III | 15.6 |
| 9 | 4 | Güç Çekici / Strike I | 15.6 |
| 10 | 4 | Güç Çekici / Strike II | 17.786736 |
| 11 | 4 | Güç Çekici / Strike III | 20.28 |

Onaylı eski strike tabanı 6.4m, roket I 12m idi: tek blast diskinin alanı
roketin %28.44'ü, yani %71.56 küçüktü. Roket III'e karşı daha da düşerdi.
`ApprovedBase` politikası bu eski tabanı aynen 6.4 / 7.297123 / 8.32 olarak sunar;
aile geçişinde dairesel alan düşmesini önleyen politika değildir. Main'in seçtiği
15.6m floor ilk geçişte artış yapmaz, düşüşü engeller; sonraki iki rank %30 büyür.
Strike native olarak ardışık, örtüşen blast'lar üretir; radius kıyası tüm strike
hattının toplam alanı veya farklı silahların DPS kıyası olarak sunulmamalı.

## Kurulu Steam kanıtı

Steam app5533940 / build27155743 / metadata108 kurulu dosyalardan salt okunur
incelendi. Hash çifti NativeToolProgression içindeki AssemblyHash/MetadataHash
ile aynı. Tüm hedef pointer'ları hash kontrolünden sonra, ilk hook'tan önce
RVA tablosuyla doğrulanır; eski veya unknown build fallback'i yoktur.

Enum gerçek değerleri: Paws0, Fork1, Vacuum2, Launcher3, Strike4, Hoe5,
Screwdriver6, Seeds7, GrowStrike8, Flamer9, Phone10. 5/6/7/8/10 yeni hasat
silahı değildir. ViewModel.SetTool'da Fork->_rakeHead/_rakeHandle, Vacuum->_vacuum,
Launcher->_launcher, Strike->_beacon ve Flamer->_flamer dalları doğrulandı.
Asset envanterinde fork/rake, vacuum, launcher, flamer, strike_fighter mevcut.
İki yeni hasat silahı/modeli doğrulanmadı; çekiç mesh'i veya asset uydurulmadı.
"Güç Çekici" mevcut ürün adıdır; native model beacon ve strike fighter'dır.

**Scanner alan adı:** `CarrotPlanet.CarrotField._planted`, `System.Int32[]`,
ofset128 / 0x80. `_grown`, `System.Int32[]`, ofset120 / 0x78. `_plantedTotal`
ayrı bir Int32, ofset580'dir. Native alan adı kullanılabilir; array farkı tek
başına HP/Void yasallığı veya yeni envanter slotu yaratma izni vermez.

Kanıt klasörü: `outputs/carrot-tool-progression-0.1.5/`.
metadata.json/signatures, tool-enum.json, tool-assets.json ve native-entry-paths.txt
kurulu build'e aittir. native-followup.txt rake/eldeki modellerin native yollarını
gösterir. Steam dosyalarına, gerçek kayıtlara veya oyun sürecine yazılmadı.

## Public API / bağlantı

```csharp
// Bootstrap.Stat mevcut delegate'inin tek dönüş satırı; ikinci Stats hook'u yok.
return NativeToolProgression.StatValue(name, value);

// GameControl.Initialize içinde, mevcut Bootstrap Stat kurulumundan SONRA:
NativeToolProgression.Install(ToolProgression.StrikeAreaPolicy.MonotonicFloor);

// Doğrulanmış checkpoint/dünya girişinden sonra:
NativeToolProgression.Observe(player);
if (savedTier >= 0) NativeToolProgression.SetTier(player, savedTier);

// Execute receipt kontrolünün içinde, yükselt/düşür eylemi:
int before = NativeToolProgression.CurrentTier;
int after = NativeToolProgression.Shift(player, direction, command.Amount);
int appliedSteps = Math.Abs(after - before);

// Eski equip komutları native aile ID'si taşımaya devam eder:
NativeToolProgression.SelectFamily(player, nativeTool);

// HUD: NativeToolProgression.Name; tanılama/journal: CurrentTier, Radius.
// Turun native reset'i hazırlandıktan sonra:
NativeToolProgression.SetTier(player, 0);
// Dünya çıkışı: snapshot yakalandıktan sonra:
NativeToolProgression.Reset();
```

Tier 0..11; native ID hâlâ 0..4. Legacy family gezinmesi ModRules.NextTool'da
korunur ama upgrade/downgrade dalı artık Shift kullanır. Tier alanı yoksa
ToolProgression.FirstTier(nativeTool) ilk rank'a geçirir. Invalid kayıt tier'i
SetTier tarafından reddedilir; clamp ile sessiz veri onarımı yapılmaz.
Observe aynı ailede tier'i korur, native hotkey ile başka aileye geçildiğinde
o ailenin ilk rank'ını alır. Restore yalnız checkpoint doğrulamasından sonra ve
bir kez yapılmalı; native aile/journal uyuşmazlığı Main'in kapısında kalır.
Native seçim başarısızsa yeni tier commit edilmez. Kapalı/bloklu checkpoint'te
API eylem uygulamaz. Tierde tekrarlı journal restore native Select'i yeniden
çalıştırmaz; aile içi geçiş native cooldown'ı yeniden başlatmaz.

Journal için öneri toolProgressionSchema1 + toolTier0..11 idi. Main kendi
opsiyonel v2 ToolTier alanını seçti: -1 legacy, 0..11 gerçek tier. Bu katmanda
ayrı schema dosyası veya private kayıt yaratılmadı. Kaydın sahibi WorkJournal.

PlayerTools.Update ve server rake/vacuum/launcher callback'leri thread-scope
açar. StatValue yalnız yerel oyuncu ve doğru ailenin üç alanını değiştirir;
nested/başka sahip scope'u ve exception sonrası durum korunur. PawDamage,
PawReach, BotReach, helper/viewer paw, damage/cooldown/salvo değiştirilmez.
NativeHandHarvest.Radius ve HarvestArea.Radius(int) sabit taban olarak kalır.

ViewModel/ToolHold LateUpdate önce önceki mod ölçeğini geri alır, native pozu
çalıştırır, sonra gerçek mevcut model transform'una rank ölçeğini uygular.
Rake kafa X'i zaten native ForkWidth'ten gelir; ikinci kez çarpılmaz. Pati,
tavşan gövdesi, helper ve fizik collider'ları ölçeklenmez. Model prefab'ı
üretilmez; native Select/SetTool kendi doğrulanmış model ailesini seçer.

## Dar doğrulama

```powershell
& apps/carrot-planet/tests/tool-progression-check.ps1
& apps/carrot-planet/tests/harvest-aim-check.ps1
python apps/carrot-planet/tests/tool-native-evidence-check.py --metadata-json outputs/carrot-tool-progression-0.1.5/metadata.json --result outputs/carrot-tool-progression-0.1.5/native-evidence-results.json
```

İlk ikisi native transport taklididir; sonuncu gerçek kurulu dosya hash'i,
metadata enum/alanları ve altı hook'un exact instance ABI/RVA'sını kontrol eder.
Gerçek Unity/Dobby kurulumu, çizilen modeller, gerçek HP/hasat, normal açılış,
LIVE ve save/reopen bu görevde çalıştırılmadı. Bunlar Main'e ait kabul adımları.
Full release-gate, oyun başlatma, Steam'e yazma ve publish yapılmadı.
