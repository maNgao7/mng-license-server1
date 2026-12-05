# TikMnG GitHub araç rehberi

## 17 Kasım 2026: tekrarları azaltan Godot ön kontrolü

Seçim: [GDScript Toolkit](https://github.com/Scony/godot-gdscript-toolkit),
MIT, kararlı **4.5.0**; kaynak commit `b7a4935fc6483d51837f7080598dad456f4f7645`.
Kaynak `D:/TikMnG-GitHub-Araclari/godot-gdscript-toolkit-4.5.0` içinde;
çalışan araç ayrı Python ortamı `D:/TikMnG-GitHub-Araclari/gdtoolkit-runtime-4.5.0`
içine `gdtoolkit==4.5.0` olarak kuruldu. Bu araç sürümü oyunun Godot 4.3
motorunu yükseltmez ve oyun paketine eklenmez.

`tools/quick-code-check.py --project D:/TikMnG/Animal-Times-Live` komutunu
bu ortamın `Scripts/python.exe` dosyasıyla çalıştır. `gdparse` bir süreçte
GDScript sözdizimini; mevcut Node `--check` JavaScript sözdizimini inceler.
Oyun, kod davranışı veya yayın bağlantısı çalıştırılmaz. Başarılı dosya
hash'leri, araç/bağımlılık sürümleri ve kontrol betiği hash'iyle önbelleklenir;
değişen veya başarısız dosya tekrar kontrol edilir. `--fresh` önbelleği atlar.
Otomatik formatlama kullanılmaz.

İlk yerel ölçüm: 23 dosya / 1,354 saniye; değişmeyen 23 dosya / 0,075 saniye.
Bu sayılar yalnız sözdizimi ön kontrolüdür, tam oyun testinin süresi veya genel
tasarruf yüzdesi değildir. Kasıtlı bozuk dosya ile önbellek geçersizliği,
başarısızlığın yeniden denenmesi ve düzeltilen dosyanın okunması doğrulandı.

Karşılaştırma: [gdstyle](https://github.com/atelico/gdstyle) hızlı bağımsız bir
stil/lexer aracıdır; mevcut projeyi gereksiz yeniden biçimlendirmek için
kullanılmadı. [gdscript-analyzer](https://github.com/reactive-ui-toolkit/gdscript-analyzer)
tip ve sahne analizi sunar, ancak hazır motor tanımları 4.5/4.7; bu 4.3 modunda
tek doğruluk kapısı yapılmadı. [Nx affected ve caching](https://nx.dev/docs/features/ci-features/affected)
değişiklikten etkilenen işleri seçer; bu ayrı mod için tüm projeyi Nx'e
taşımak gerekmedi. Bu üç alternatif incelendi, kurulmadı.

Sıra: hızlı statik kontrol → etkilenen davranışın dar testi → teslimde tam
sürüm kapısı ve bir oyun içi görsel/ses kontrolü. Sözdizimi sonucu piksel
kalitesini, sesin uygunluğunu, canlı hediye teslimini veya savaş doğruluğunu
kanıtlamaz. Başarılı tam testleri aynı dosyalarla gereksiz tekrarlama.

9 Kasım 2026 tarihinde indirilen kaynaklar `D:/TikMnG-GitHub-Araclari` klasöründe.
Tablodaki Git commit’leri yerelde doğrulandı. Her kopyada kaynak reponun lisans
dosyası bulunuyor. Bir varlığı oyun paketine alırken o varlığın kendi lisansını
da kontrol et. İndirilen kaynaklar araştırma ve yönetici ön izleme denemeleri
için ayrı tutuluyor. Bir aracı bağımlılık olarak eklerken uyumlu bir yayımlanmış
sürümü ve ilgili kilit dosyasını kullan.

| Yerel klasör | Kaynak ve lisans | Git commit | TikMnG’de ilk kullanım |
| --- | --- | --- | --- |
| `three-r170` | [Three.js](https://github.com/mrdoob/three.js), MIT | `beab9e845f9e5ae11d648f55b24a0e910b56a85a` | Frog River ve Frog Mountain’ın mevcut `three@0.170.0` sürümüyle uyumlu kamera, ışık, gölge ve model yükleme örnekleri. |
| `three-postprocessing` | [Postprocessing](https://github.com/pmndrs/postprocessing), Zlib | `a1f103559d15cf56cbcbb15d4373711b09418f3f` | Bir web oyununda hediye anına kısa, seçici parlama ve renk geçişi ekle. Aynı sahnede efekt açık ve kapalıyken kare süresini ölç. Yayımlanan 6.39.6 sürümünün Three.js aralığı r170’i kapsıyor. |
| `gltf-transform` | [glTF Transform](https://github.com/donmccurdy/glTF-Transform), MIT | `8e2a94a2616d293c4b503d0fb6a4b42e6ec7c62f` | Bir 3D varlığın GLB kopyasını optimize et. Boyut, malzeme, dokular ve animasyonların önceki ve sonraki hâlini karşılaştır. Yükleyicinin desteklediği sıkıştırmayı kullan. |
| `rive-web-runtime` | [Rive Web](https://github.com/rive-app/rive-wasm), MIT çalışma zamanı | `be94ed4a07f92d4d84aaff67cf01e3783034e24c` | Bir PK temasında eldiven vuruşunu ve 2×/3× animasyonunu mevcut olaylara ve bitiş zamanına bağla. Hazırlanan `.riv` dosyasını ve çalışma zamanını ön izleme ile gerçek widget URL’sinde doğrula. |
| `unity-vfx-samples` | [Unity Visual Effect Graph Samples](https://github.com/Unity-Technologies/VisualEffectGraph-Samples), Unity Companion License ve ayrı varlık lisansları | `bcd800405c1b019654a0af3b4b8bd68fec590b4b` | BonFire, GenieMagicLamp, Portal ve SmokePortal örneklerinden roket alevi, duman ve ışın katmanlarını incele. Örnek proje Unity `6000.0.23f1` kullanıyor. Efekti Forza’nın mevcut render düzeni ve mod sürümüyle ayrı oyun kopyasında doğrula. |
| `bepinex` | [BepInEx](https://github.com/BepInEx/BepInEx), LGPL-2.1 | `dbc82f05b8ea34833de5b6a723eb60dd8398e0b1` | Turkish Forza’nın kullandığı BepInEx yükleme zincirini, eklenti başlatmayı ve IL2CPP günlüklerini incele. Denemeyi oyuna uygun mimari ve sürümle yap. |
| `harmonyx` | [HarmonyX](https://github.com/BepInEx/HarmonyX), MIT | `217cc408cc3909ee67c727a2d782bede84f6c2b1` | Bir Unity metodu için dar kapsamlı yama yazarken imzayı, eklentinin yüklenmesini ve yeniden başlatma sonrasını doğrula. Forza’da mevcut fizik ve yapay zekâ davranışını koru. |
| `cpp2il` | [Cpp2IL](https://github.com/SamboyCoding/Cpp2IL), MIT | `b5ad444b82267cb1e4b88b8b373c008105bdea52` | Yaratık Arena’da `Failed to Execute Cpp2IL` benzeri açılış hatasında oyun sürümü, metadata, mimari ve MelonLoader’ın kullandığı Cpp2IL sürümünü eşleştirerek hatayı ayrı kopyada tekrar üret. |
| `playwright` | [Playwright](https://github.com/microsoft/playwright), Apache-2.0 | `84e2bdcaa5a6e4a9e8afcbe8b1bca4ff8a8cb69a` | Mevcut `tests/admin-browser-check.cjs` yerel testiyle başla. Widget ön izlemesini ve kopyalanan widget URL’sini sabit ekran boyutlarında ayrı ayrı sınayıp onaylı görsellerle karşılaştır. |
| `fast-check` | [fast-check](https://github.com/dubzzz/fast-check), MIT | `cd9c1884e8a39fe945600fbcda1ec92d518feaa0` | Mevcut `node --test` testlerine tekrarlı hediye, bağlantı yenileme ve tur geçişi olay dizileri ekle. Başarısız örneğin tekrar üretim bilgilerini sakla. |

## Yerel kopyaların kapsamı

- [ast-grep](https://github.com/ast-grep/ast-grep) kaynakları
  `D:/TikMnG-GitHub-Araclari/ast-grep` içinde, commit
  `c7e005c685241c21fcd36d69ca38e037c9da7c0a`. Windows CLI 0.51.2,
  `D:/TikMnG-GitHub-Araclari/ast-grep-cli/node_modules/.bin/ast-grep.cmd`
  yolunda çalışır. Normal metin aramasında `rg`, fonksiyon çağrısı ve kod
  yapısı aranırken `ast-grep` kullan. Çıktıyı ilgili dosya veya klasörle sınırla.
  Hapisten Kaç’ta kelepçe durumunu değiştiren iki çağrı bu yolla bulundu.

- [Magic Tools](https://github.com/ellisonleao/magictools), oyun geliştirme
  kaynak kataloğu. Yerel kopya `D:/TikMnG-GitHub-Araclari/magictools`, commit
  `a17696eb44d327a8aa89278f6eb1c9e205368fbf`. Yeni bir oyun veya efekt için önce
  ilgili başlığa bak. Örneğin Hapisten Kaç için `Texture Tools`, `Animation`,
  `Voxel Editors` ve `Audio` bölümleri işimize yarar. Bir varlığı pakete
  almadan önce kaynağında lisans ve motor uyumluluğunu doğrula. Katalog oyun
  paketlerine bağımlılık olarak eklenmez.

- RTK 1.2.0 Windows kullanıcısı için kuruldu ve Codex CLI bağlantısı kaydedildi.
  Uzun komut çıktılarında kullanılır. Hatada tam çıktı ve çıkış kodu kontrol edilir.
- fast-check 4.10.2, Teke Tek Profil'in geliştirme bağımlılığına sabitlendi.
  `tests/release-gate.ps1` puan testini otomatik çalıştırır. Bu test,
  tekrarlanan hediye kimliklerinin ikinci kez puan yazmadığını kontrol eder.

- Klonlar son commit’e kadar sığ indirildi. Three.js `r170` etiketinde ve
  `src`, `build`, `examples/jsm` ve `test` dizinleriyle sınırlı. Etiketteki
  commit yerelde doğrulandı.
- Unity kopyasında paket ve proje ayarları, ortak HDRP ve SampleLoader
  dizinleri ile tablodaki dört örnek indirildi. Bu kopya kaynak incelemesi
  içindir. Bir örneği Unity’de açmak için ortak sahne varlıklarının tamamı,
  Unity paketleri ve varsa Git LFS nesneleri gerekebilir. Git, GenieMagicLamp
  içindeki `Fire_7x7.tga` dosyasında LFS uyarısı veriyor. Dosyanın ham Git
  nesne kimliği, indirilen commit’teki dosyayla aynı.

## Sonraki değişiklikte uygulanacak sıra

1. İlgili oyun veya widget’ın mevcut giriş noktasını ve testlerini bul. Yayın
   bağlantısı, olay normalizasyonu ve profil önbelleği için ortak kodu kullan.
2. Görsel değişikliği tek bir sahnede dene. Ön izleme ile kopyalanan bağlantının
   sabit test verisiyle aynı görünümü verdiğini kontrol et. PK’da dört profil,
   gerçek olayla başlayan 2×/3×, süre bitişi ve eldivenin ayrı bildirimi için
   örnek hazırla.
3. Puan ve oyun durumunu mevcut otomatik testlerde sınayıp yinelenen olayların
   bir kez işlendiğini doğrula. Unity modunda ayrı bir oyun kopyasında gerçek
   açılış, bekleme, başlatma ve temiz turu dene.
4. Projenin mevcut yayın kontrolünü çalıştır. Sentetik olay, canlı yayın ve
   kullanıcının gördüğü/duyduğu sonucu ayrı kaydet. Kullanıcı incelemesi için
   yönetici ön izlemesini kullan.

## Fragman üretimi

10 Kasım 2026 denetimi ve kalıcı anlatıcı tercihi `VIDEO-URETIM-REHBERI.md`
dosyasında. Remotion `v4.0.542` resmî kaynakları ayrıca
`D:/TikMnG-GitHub-Araclari/remotion-source-4.0.542` içine indirildi.
Commit `8fe67926dca6a9829622b281769da8097ef81fcf`. Mevcut fragman projesindeki
kurulu paketler aynı sürümde doğrulandı ve proje başarıyla paketlendi.
İndirilmiş araçların tamamı otomatik olarak oyunlara entegre değildir;
kanıta dayalı kullanım tablosu video rehberinde bulunur.

Remotion Agent Skills, `D:/TikMnG-GitHub-Araclari/remotion-skills` altında
`1af7e69a2a613437d46095924057970a6a7df40d` commit’inde saklanıyor. İlk Türkçe
fragmanın düzenlenebilir Remotion projesi `D:/TikMnG-Yaratik-Arena-Fragman`
klasöründe. Aynı sahne listesi, logo, altyazı ve iki video oranı sonraki oyun
ve web sitesi tanıtımları için kullanılabilir.

## Genel güncelleme 7.0.25 kaynakları

- electron-builder resmî kaynakları `D:/TikMnG-GitHub-Araclari/electron-builder`, commit `b5a4e64c2a0ce2fd2d2f1521a39efb0952e1ec94`. Güncelleyici önbellek düzeltmesini incelemek için `packages/electron-updater` ve resmî otomatik güncelleme belgeleri indirildi. Launcher çalışma bağımlılığı `electron-updater@6.8.10` sürümüne sabitlendi; kaynak reposunun tamamı uygulamaya eklenmedi.
- TikTok Live Connector `v2.4.4` kaynakları `D:/TikMnG-GitHub-Araclari/tiktok-live-connector-2.4.4`, commit `cdd671596c1b7f064f246e56d868d80843e8c276`. Bağlantı durumları kurulu sürümle aynı kaynak üzerinden incelendi. Mevcut ortak oturum ve tekrar koruması korunuyor.
- Mevcut Playwright, fast-check ve BepInEx/HarmonyX kaynakları sırasıyla gerçek uygulama önizlemesi, yinelenen olay testleri ve Hapisten Kaç mod paketi için kullanılıyor. İndirilmiş repo ile gerçek çalışma bağımlılığı ayrıdır.

## Genel güncelleme 7.0.26 araçları

30 yeni kaynak `D:/TikMnG-GitHub-Araclari` altında. Her klonun adresi, commit'i,
konumu ve kullanım amacı `outputs/general-update-7.0.26/tool-download-results.json`
içinde kayıtlı. RTK bu sürümün test çıktısını özetledi. Mevcut Playwright,
Electron, ASAR, WebSocket ve TikTok Live Connector kurulumları açılış, paket
bütünlüğü ve yayın kontrollerinde kullanıldı.

- RTK, delta, actionlint, gitleaks ve jq geliştirme çıktısı ve kontrol için.
- Lighthouse, Lighthouse CI, web-vitals, axe-core, pixelmatch, hyperfine, mitata ve autocannon ölçüm için. Yük testleri yerel veya yetkili test ortamında çalıştırılır.
- Electron ASAR, Electron Fuses, Electron Quick Start ve ws masaüstü paketleri ve yerel yayın köprüsü için.
- Unity Performance Benchmark Reporter, Tracy, meshoptimizer, Basis Universal, glTF Sample Assets, Godot örnekleri, Phaser ve PixiJS oyun geliştirme için.
- FFmpeg, HandBrake, Remotion şablonu, Subtitle Edit ve Kdenlive video üretimi için.

Bu araçların kaynak kopyaları launcher yükleme paketine dahil edilmez.

## 17 Kasım 2026 araç ve ajan seçkisi

[31 yeni GitHub deposu ve yerel kullanım rehberi](D:/TikMnG-GitHub-Araclari/ARAC-KULLANIMI.md) kaynak commit'lerini, kurulmuş araçları, ajan rollerini ve doğrulanan işlemleri gösterir. Oyun, video, profil ve SEO işinde yalnızca ilgili bölümü kullan. Yeni araçları mevcut oyuna almadan önce ayrı kopyada doğrula.
