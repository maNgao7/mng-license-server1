const { contextBridge, ipcRenderer } = require("electron");

// =====================================================================
// PRELOAD — Güvenli IPC köprüsü
// Renderer sadece bu API'ye erişebilir, Node.js API'lerine erişemez.
// =====================================================================
contextBridge.exposeInMainWorld("mngAPI", {
    workspace: (action, data) => {
        const allowed = ['snapshot', 'refresh', 'announcement-dismiss', 'install', 'cancel', 'remove', 'folder', 'media-import', 'media-folder', 'media-save', 'media-remove', 'media-test', 'media-status', 'media-remote', 'media-background', 'media-duplicate', 'source', 'tts', 'speech-status', 'speech-synthesize', 'speech-cancel', 'speech-configure'];
        allowed.push('arena-demo-refresh');
        if (!allowed.includes(action) && !['entry-pick','entry-save','entry-remove','entry-test','entry-play','entry-status','entry-reset','overlay-status', 'overlay-reconnect', 'speech-pack-install', 'speech-pack-remove', 'speech-pack-cancel', 'speech-local-select', 'speech-natural-install', 'speech-natural-cancel', 'speech-preview-save', 'gift-guide-save', 'media-sound-add', 'media-library-add'].includes(action)) return Promise.reject(new Error('Geçersiz işlem.'));
        return ipcRenderer.invoke('workspace-' + action, data);
    },
    workspaceListen: (name, callback) => {
        if (!['entry-status','progress', 'catalog', 'chat', 'media-event', 'media-downloads', 'overlay', 'live', 'voice-progress'].includes(name)) return () => {};
        const channel = 'workspace-' + name;
        const listener = (_event, data) => callback(data);
        ipcRenderer.on(channel, listener);
        return () => ipcRenderer.removeListener(channel, listener);
    },
    // Lisans işlemleri
    lisansDogrula: (kod) => ipcRenderer.invoke("lisans-dogrula", { kod }),
    lisansDurumu: () => ipcRenderer.invoke("lisans-durumu"),
    lisansTemizle: () => ipcRenderer.invoke("lisans-temizle"),

    // Uygulama başlatma
    uygulamaAc: (uygulama, options) => ipcRenderer.invoke("uygulamayi-ac", {
        uygulama,
        tiktokUser: typeof options === "object" ? options.tiktokUser : options,
        orbitSettings: typeof options === "object" ? options.orbitSettings : undefined,
        orbitTest: typeof options === "object" ? options.orbitTest : undefined,
        orbitTestLabel: typeof options === "object" ? options.orbitTestLabel : undefined
    }),
    orbitHediyeKatalogu: () => ipcRenderer.invoke("orbit-hediye-katalogu"),
    tiktokHesaplari: () => ipcRenderer.invoke("tiktok-hesaplari"),
    tiktokHesapKaydet: (username) => ipcRenderer.invoke("tiktok-hesap-kaydet", { username }),
    tiktokHesapSec: (username) => ipcRenderer.invoke("tiktok-hesap-sec", { username }),
    tiktokHesapSil: (username) => ipcRenderer.invoke("tiktok-hesap-sil", { username }),
    tiktokBaglan: (username, options) => ipcRenderer.invoke("tiktok-baglan", { username, automatic: options?.automatic === true }),
    tiktokBaglantiyiKes: () => ipcRenderer.invoke("tiktok-baglantiyi-kes"),
    tiktokBaglantiRaporu: () => ipcRenderer.invoke('tiktok-baglanti-raporu'),
    widgetBilgisi: () => ipcRenderer.invoke("widget-bilgisi"),
    widgetStudioKaydet: (type, settings, screen) => ipcRenderer.invoke('widget-studio-save', { type, settings, screen }),
    widgetStudioTest: (type, screen) => ipcRenderer.invoke('widget-studio-test', { type, screen }),
    widgetStudioSifirla: (type, screen) => ipcRenderer.invoke('widget-studio-reset', { type, screen }),
    widgetTest: () => ipcRenderer.invoke("widget-test"),
    widgetSifirla: () => ipcRenderer.invoke("widget-sifirla"),
    widgetLikeTest: () => ipcRenderer.invoke("widget-like-test"),
    widgetLikeSifirla: () => ipcRenderer.invoke("widget-like-sifirla"),
    widgetLeaderboardTest: () => ipcRenderer.invoke("widget-leaderboard-test"),
    widgetLeaderboardSifirla: () => ipcRenderer.invoke("widget-leaderboard-sifirla"),
    widgetActivitySifirla: () => ipcRenderer.invoke("widget-activity-sifirla"),
    widgetUniversalTest: (type) => ipcRenderer.invoke("widget-universal-test", { type }),
    widgetUniversalSifirla: (type) => ipcRenderer.invoke("widget-universal-reset", { type }),

    // Modüler Oyun Kurulum ve Durum Yönetimi
    oyunDurumlari: () => ipcRenderer.invoke("oyun-durumlari"),
    oyunKur: (oyun) => ipcRenderer.invoke("oyun-kur", { oyun }),
    oyunKaldir: (oyun) => ipcRenderer.invoke("oyun-kaldir", { oyun }),
    oyunKurulumIlerlemeDinle: (callback) => {
        ipcRenderer.on("oyun-kurulum-ilerleme", (event, data) => callback(data));
        return () => ipcRenderer.removeAllListeners("oyun-kurulum-ilerleme");
    },
    oyunKurulumBittiDinle: (callback) => {
        ipcRenderer.on("oyun-kurulum-bitti", (event, data) => callback(data));
        return () => ipcRenderer.removeAllListeners("oyun-kurulum-bitti");
    },

    // Yardımcılar
    hariciLinkAc: (url) => ipcRenderer.invoke("harici-link-ac", { url }),
    cihazKimlik: () => ipcRenderer.invoke("cihaz-kimlik"),
    arkaPlanVideolari: () => ipcRenderer.invoke("arka-plan-videolari"),
    onArkaPlanHazir: callback => ipcRenderer.on('arka-planlar-hazir', () => callback()),

    // Sunucudan durum olaylarını dinle
    durumDinle: (callback) => {
        ipcRenderer.on("durum", (event, data) => callback(data));
        return () => ipcRenderer.removeAllListeners("durum");
    },
    onOyunKapandi: (callback) => {
        ipcRenderer.on("oyun-kapandi", (event, data) => callback(data));
        return () => ipcRenderer.removeAllListeners("oyun-kapandi");
    },

    // Otomatik Güncelleme
    surumKontrolEt: () => ipcRenderer.invoke("surum-kontrol-et"),
    guncellemeIndirVeKur: (downloadUrl) => ipcRenderer.invoke("guncelleme-indir-ve-kur", { downloadUrl }),
    guncellemeIlerlemeDinle: (callback) => {
        ipcRenderer.on("guncelleme-ilerleme", (event, data) => callback(data));
        return () => ipcRenderer.removeAllListeners("guncelleme-ilerleme");
    },
    guncellemeBittiDinle: (callback) => {
        ipcRenderer.on("guncelleme-bitti", () => callback());
        return () => ipcRenderer.removeAllListeners("guncelleme-bitti");
    }
});
