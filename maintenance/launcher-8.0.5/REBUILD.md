# Yayını yeniden hazırlama

Ürün kaynakları source/ altında, oyun ZIP SHA-256 ve boyutları package descriptor dosyalarındadır. Paketlere kullanıcı verisi, QA oturumu veya örnek kişi fotoğrafı eklenmez.

Launcher 8.0.5 yalnız iki yeni VS görünümü için gerekli uyumluluğu içerir. Dört ürün dosyası lib/game-widget-host.cjs, lib/game-widget-specs.cjs, lib/native-game-widget.cjs ve renderer/widgets/native/vs-split.html dosyalarıdır. Ek değişiklikler sürüm, katalog ve build/test kaynaklarıdır. Mevcut Teke Tek ve Havuç davranışı korunur.

Tam gate testleri eski sürüm dosyalarını da inceleyen regresyonlar içerir. Yerel .release-test-context dizinindeki launcher, launcher-7.0.40, profile-duel-0.5.10, hapisten-kac-package, launcher-update-8.0.4 ve tiktok-vs-split-preview-7.0.5 junction hedefleri tests/release-gate.ps1 içindeki eşlemelere göre kurulmalıdır. Junction dosyaları arşivlenmez; tarihsel JSON fixture ve native kabul kanıtı arşivlenir. Üretim paketinin parçası değildirler.

Onaylanan iki oyunun tam kaynakları ve manifestleri komşu maintenance/profile-contest-0.4.2 ve maintenance/tiktok-vs-7.0.5 dizinlerindedir. Native oyun ve launcher testleri yerel kontrollü olay kullanır; gerçek LIVE ya da Render dağıtımı sonucu olarak sunulmaz.
