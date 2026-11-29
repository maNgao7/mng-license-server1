# Kaynak ve paket

`source/` son kodu ve testleri içerir. Değişmeyen yaklaşık 47 MB görsel/ses varlığı tekrar Git içine konulmadı. Bunlar v7.0.10 sürümünün `profile-contest-0.3.0.zip` arşivinden alınır; eski arşiv SHA-256 ve her varlığın özeti `assets-baseline.json` içindedir. Varlıkları `source/dist/assets/` altına koyup mevcut `image-size` 2.0.4 ve `parse5` 8.0.1 bağımlılıklarıyla `node build-release.cjs` çalıştırılır. Esbuild geliştirme aracıdır; oyun yeni bağımlılık istemez. Dağıtım ZIP'i yalnız dist/, host.cjs ve package.json içerir.

Yerel QA testleri mevcut TikMnG launcher geliştirme kaynağını ve Electron/Playwright araçlarını kullanır. Kayıtlar izole qa/ dizinine gider. Gerçek canlı testten önce başka SDK oturumu kapatılır; hiçbir test yayına mesaj göndermez veya hediye satın almaz. Tam kaynak dosyalarının byte özeti ve dağıtım doğrulaması package-contents.json içindedir. Render dağıtımını kullanıcı yapar.
