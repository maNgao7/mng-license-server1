import express from "express";
import cors from "cors";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { fileURLToPath } from "url";
import { agencySlug, validCapacity, validAgencyDuration, createAgencyKey, parseAgencyKey,
    createAgencyReceipt, readAgencyReceipt, agencyMembers, touchAgencyMember, agencySummary,
    agencyPublisherParent, isAgencyPublisherCode } from "./agency-licenses.js";
import { agencyEntryAccess, createAgencyEntryCode, registerAgencyPortal } from "./agency-portal.js";
import { assertLicenseEditable, editLicense, renewLicense } from "./license-management.js";
import { registerContentRoutes } from "./content-management.js";
import { isWithdrawnGame } from "./withdrawn-games.js";
import { registerOverlayRelay } from "./overlay-relay.js";
import { createOverlayAuthorization } from "./overlay-authorization.js";
import { createLiveSigning } from "./live-signing.js";
import { createHttpTraffic } from "./http-traffic.js";
import { createShopierCheckout, shopierProductIds } from "./shopier-checkout.js";
import { checkShopierOffer } from "./shopier-payment.js";
import { createShopierPaymentProduct, disableShopierPaymentProduct, getShopierOrder, findShopierOrdersForProduct,
    matchShopierAutomaticPayment } from "./shopier-autopay.js";
import { readShopierOsbForm, readShopierOsb, shopierOsbReceipt, shopierAutomaticOsbReceipt, sameShopierReceipt,
    receiptIsCurrent, shopierReceiptMatchesQuote } from "./shopier-osb.js";
import { createLicenseLedger } from "./license-ledger.js";
import { createGithubLicenseStorage } from "./github-license-storage.js";
import { promoLicense, promoRecordCode, promoDeviceId, findLauncherLicense, createPromoLicense } from "./promo-license.js";
import { manualShopierUrl, salesPlans } from "./web/sales-catalog.js";
import { createLatestInstallerResolver, registerInstallerDownloads } from './release-downloads.js';
import { registerPublicWebsite, servePublicAssets, withShopierCheckout } from "./public-website.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpTraffic = createHttpTraffic();
app.use(httpTraffic.middleware);
const PORT = process.env.PORT || 4000;

// =====================================================================
// ADMIN ÅİFRESİ
// =====================================================================
const ADMIN_SIFRE = String(process.env.ADMIN_SIFRE || "").trim();
const ADMIN_OTURUM_SURESI_MS = 8 * 60 * 60 * 1000;
const adminOturumlari = new Map();

if (ADMIN_SIFRE.length < 16) {
    console.warn("GÜVENLİK: ADMIN_SIFRE tanımlı değil veya 16 karakterden kısa. Yönetici girişi devre dışı.");
}

// =====================================================================
// KALICI VERİTABANI (JSON Dosya Tabanlı)
// =====================================================================
// Render'da MNG_DATA_DIR=/var/data kullanıldığında tüm kayıtlar kalıcı diskte kalır.
// Yerelde çevre değişkeni yoksa mevcut klasör davranışı aynen korunur.
const DATA_DIR = path.resolve(process.env.MNG_DATA_DIR || __dirname);
const DB_DOSYASI = path.join(DATA_DIR, "lisanslar.json");
const LOG_DOSYASI = path.join(DATA_DIR, "aktivasyon_log.json");
const TALEPLER_DOSYASI = path.join(DATA_DIR, "talepler.json");
const KARA_LISTE_DOSYASI = path.join(DATA_DIR, "kara_liste.json");
const DOWNLOADS_DIR = path.join(DATA_DIR, "downloads");

function renderPersistentDataMounted() {
    if (process.env.RENDER !== "true" || DATA_DIR !== "/var/data") return false;
    try {
        return fs.statSync(DATA_DIR).dev !== fs.statSync(path.dirname(DATA_DIR)).dev;
    } catch {
        return false;
    }
}

const durableRenderData = renderPersistentDataMounted();
// Capture this before initialization can create an empty local file.
const useExistingDiskLedger = durableRenderData && fs.existsSync(DB_DOSYASI);
let diskLedgerReadable = !useExistingDiskLedger;

function kaliciVeriyiHazirla() {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        // İlk kalıcı disk kurulumunda mevcut lisans geçmişini bir kez diske aktarır.
        for (const dosya of ["lisanslar.json", "aktivasyon_log.json", "talepler.json", "kara_liste.json"]) {
            const hedef = path.join(DATA_DIR, dosya);
            const kaynak = path.join(__dirname, dosya);
            if (DATA_DIR !== __dirname && !fs.existsSync(hedef) && fs.existsSync(kaynak)) fs.copyFileSync(kaynak, hedef);
        }
    } catch (e) {
        console.warn("Kalıcı veri klasörü hazırlanamadı:", e.message);
    }
}
kaliciVeriyiHazirla();

let lisanslarVeritabani = [];
let aktivasyonLogVeritabani = [];
let taleplerVeritabani = [];
let karaListeVeritabani = [];
let shopierOrders = [];
let shopierCheckouts = [];

// =====================================================================
// ÜCRETSİZ GITHUB YEDEĞİ
// =====================================================================
// Render Free yeniden başlatıldığında yerel dosyaları siler. Ayrı bir
// özel GitHub deposuna AES-GCM şifreli tek bir durum dosyası yazmak bu
// sınırlamayı ücretsiz olarak aşar. Ana uygulama deposuna yazılmadığı için
// lisans kaydında otomatik Render deploy'u da tetiklenmez.
const GITHUB_BACKUP_TOKEN = String(process.env.GITHUB_LICENSE_TOKEN || process.env.GITHUB_TOKEN || "").trim();
const GITHUB_BACKUP_REPO = String(process.env.GITHUB_LICENSE_REPO || process.env.BACKUP_REPO || "").trim();
const GITHUB_BACKUP_PATH = String(process.env.GITHUB_LICENSE_PATH || "mng-license-backup.enc").trim();
const GITHUB_BACKUP_SECRET = String(process.env.GITHUB_LICENSE_KEY || process.env.BACKUP_KEY || ADMIN_SIFRE).trim();
const githubBackupEnabled = Boolean(GITHUB_BACKUP_TOKEN && GITHUB_BACKUP_REPO);
const useGithubLicenseLedger = process.env.SHOPIER_LICENSE_STORAGE === "github";
let githubBackupSha = null;
let githubBackupReady = false;
let githubBackupTimer = null;
let githubBackupQueue = Promise.resolve();

function githubBackupKey(secret = GITHUB_BACKUP_SECRET) {
    return crypto.createHash("sha256").update(`${secret}:mng-license-backup:v1`).digest();
}

function githubBackupEncrypt(value) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", githubBackupKey(), iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") });
}

function githubBackupDecrypt(value) {
    const payload = JSON.parse(value);
    if (payload.v !== 1 || !payload.iv || !payload.tag || !payload.data) throw new Error("Geçersiz GitHub yedek biçimi");
    const secrets = [...new Set([GITHUB_BACKUP_SECRET, ADMIN_SIFRE].filter(Boolean))];
    let lastError;
    for (const secret of secrets) {
        try {
            const decipher = crypto.createDecipheriv("aes-256-gcm", githubBackupKey(secret), Buffer.from(payload.iv, "base64"));
            decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
            return JSON.parse(Buffer.concat([decipher.update(Buffer.from(payload.data, "base64")), decipher.final()]).toString("utf8"));
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError || new Error("GitHub yedeği çözülemedi");
}

async function githubBackupRequest(method, resource, body, { raw = false } = {}) {
    const response = await fetch(`https://api.github.com/repos/${GITHUB_BACKUP_REPO}${resource}`, {
        method,
        headers: {
            "Accept": raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
            "Authorization": `Bearer ${GITHUB_BACKUP_TOKEN}`,
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "mng-tiktok-game-license-server",
            ...(body ? { "Content-Type": "application/json" } : {})
        },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        body: body ? JSON.stringify(body) : undefined
    });
    if (response.status === 404 && method === "GET") return null;
    if (!response.ok) {
        const error = new Error(`GitHub yedek hatası (${response.status})`);
        error.githubStatus = response.status;
        throw error;
    }
    return raw ? response.text() : response.json();
}

const githubLicenseStorage = createGithubLicenseStorage({ path:GITHUB_BACKUP_PATH, request:githubBackupRequest });

function githubBackupSnapshot() {
    return {
        version: 1,
        savedAt: Date.now(),
        licenses: lisanslarVeritabani,
        activationLogs: aktivasyonLogVeritabani.slice(-1000),
        requests: taleplerVeritabani,
        blacklist: karaListeVeritabani,
        shopierOrders,
        shopierCheckouts
    };
}

async function githubBackupLoad() {
    if (!githubBackupEnabled) return false;
    const remote = await githubLicenseStorage.read();
    if (!remote?.content) return false;
    const state = githubBackupDecrypt(Buffer.from(String(remote.content).replace(/\n/g, ""), "base64").toString("utf8"));
    if (!Array.isArray(state.licenses) || !Array.isArray(state.activationLogs) || !Array.isArray(state.requests) || !Array.isArray(state.blacklist)) throw new Error("GitHub yedeği eksik veri içeriyor");
    if (state.shopierOrders !== undefined && !Array.isArray(state.shopierOrders)) throw new Error("Shopier kayıtları geçersiz.");
    if (state.shopierCheckouts !== undefined && !Array.isArray(state.shopierCheckouts)) throw new Error("Satın alma kayıtları geçersiz.");
    lisanslarVeritabani = state.licenses;
    aktivasyonLogVeritabani = state.activationLogs;
    taleplerVeritabani = state.requests;
    karaListeVeritabani = state.blacklist;
    shopierOrders = state.shopierOrders ?? [];
    shopierCheckouts = state.shopierCheckouts ?? [];
    githubBackupSha = remote.sha || null;
    return true;
}

async function githubBackupSave(snapshot = githubBackupSnapshot()) {
    if (!githubBackupEnabled || !githubBackupReady) throw storageUnavailable();
    const encrypted = githubBackupEncrypt(snapshot);
    const content = Buffer.from(encrypted, "utf8").toString("base64");
    try {
        const result = await githubLicenseStorage.commit(encrypted, githubBackupSha);
        if (!result?.content?.sha) throw storageUnavailable();
        githubBackupSha = result.content.sha;
    } catch (error) {
        // A lost response may still mean our write was committed. Never retry
        // an uncertain write. Only an explicit conflict proves it was rejected.
        const current = await githubLicenseStorage.read().catch(() => null);
        if (current?.sha && String(current.content).replace(/\s/g, "") === content) {
            githubBackupSha = current.sha;
        } else {
            const conflict = error.githubStatus === 409;
            if (conflict || !current || current.sha !== githubBackupSha) githubBackupReady = false;
            const unavailable = storageUnavailable();
            if (conflict) unavailable.code = 'LICENSE_LEDGER_CONFLICT';
            console.warn('GitHub lisans yedeği yazılamadı:', error.githubStatus ? `HTTP ${error.githubStatus}` : 'Kayıt onayı alınamadı.');
            throw unavailable;
        }
    }
    console.log("GitHub lisans yedeği güncellendi.");
}

function storageUnavailable() {
    const error = new Error("Lisans kaydı doğrulanamadı.");
    error.status = 503;
    return error;
}

function enqueueGithubWrite(write) {
    const result = githubBackupQueue.then(write);
    githubBackupQueue = result.catch(() => {});
    return result;
}

function githubBackupSchedule() {
    if (!githubBackupEnabled || !githubBackupReady) return;
    if (useGithubLicenseLedger && githubBackupTimer) return;
    clearTimeout(githubBackupTimer);
    githubBackupTimer = setTimeout(() => {
        githubBackupTimer = null;
        enqueueGithubWrite(() => githubBackupSave()).catch(error => console.warn("GitHub yedek kuyruğu hatası:", error.message));
    }, useGithubLicenseLedger ? 30_000 : 900);
}

const licenseLedger = createLicenseLedger({
    prepare() {
        return enqueueGithubWrite(async () => {
            if (githubBackupReady) return;
            try {
                if (!await githubBackupLoad() || !githubBackupSha) throw storageUnavailable();
                githubBackupReady = true;
            } catch {
                githubBackupReady = false;
                throw storageUnavailable();
            }
        });
    },
    isConflict: error => error.code === 'LICENSE_LEDGER_CONFLICT',
    read: () => ({ licenses: lisanslarVeritabani, blacklist: karaListeVeritabani,
        activationLogs: aktivasyonLogVeritabani, shopierOrders, shopierCheckouts }),
    write({ licenses, blacklist, activationLogs, shopierOrders: orders, shopierCheckouts: checkouts }) {
        lisanslarVeritabani = licenses;
        karaListeVeritabani = blacklist;
        aktivasyonLogVeritabani = activationLogs;
        shopierOrders = orders;
        shopierCheckouts = checkouts;
    },
    checkpoint(state, publish) {
        return enqueueGithubWrite(async () => {
            if (!githubBackupSha) throw storageUnavailable();
            await githubBackupSave({ ...githubBackupSnapshot(), ...state, activationLogs: state.activationLogs.slice(-1000) });
            publish();
        });
    },
    scheduleBackup: githubBackupSchedule,
});

function durableLicenseRoute(handler) {
    if (!useGithubLicenseLedger) return handler;
    return (req, res, next) => {
        licenseLedger.transact(() => {
            if (!githubBackupSha) throw storageUnavailable();
            const sendJson = res.json;
            let body;
            res.json = value => { body = value; return res; };
            try { handler(req, res); }
            finally { res.json = sendJson; }
            return body;
        }).then(body => {
            if (body !== undefined) res.json(body);
        }).catch(next);
    };
}

async function dbYukle() {
    try {
        if (fs.existsSync(DB_DOSYASI)) {
            lisanslarVeritabani = JSON.parse(fs.readFileSync(DB_DOSYASI, "utf-8"));
            diskLedgerReadable = Array.isArray(lisanslarVeritabani);
            if ((!Array.isArray(lisanslarVeritabani) || lisanslarVeritabani.length === 0) && fs.existsSync(path.join(DATA_DIR, "lisanslar_backup.json"))) {
                try { lisanslarVeritabani = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "lisanslar_backup.json"), "utf-8")); } catch {}
            }
        } else {
            lisanslarVeritabani = [];
            dbKaydet();
        }
    } catch (e) {
        lisanslarVeritabani = [];
    }

    try {
        if (fs.existsSync(LOG_DOSYASI)) {
            aktivasyonLogVeritabani = JSON.parse(fs.readFileSync(LOG_DOSYASI, "utf-8"));
        } else {
            aktivasyonLogVeritabani = [];
            logKaydet();
        }
    } catch (e) {
        aktivasyonLogVeritabani = [];
    }

    try {
        if (fs.existsSync(TALEPLER_DOSYASI)) {
            taleplerVeritabani = JSON.parse(fs.readFileSync(TALEPLER_DOSYASI, "utf-8"));
        } else {
            taleplerVeritabani = [];
            talepKaydet();
        }
    } catch (e) {
        taleplerVeritabani = [];
    }

    try {
        if (fs.existsSync(KARA_LISTE_DOSYASI)) {
            karaListeVeritabani = JSON.parse(fs.readFileSync(KARA_LISTE_DOSYASI, "utf-8"));
        } else {
            karaListeVeritabani = [];
            karaListeKaydet();
        }
    } catch (e) {
        karaListeVeritabani = [];
    }
    let backupReadSucceeded = false;
    try {
        const restored = (useGithubLicenseLedger || !useExistingDiskLedger || !diskLedgerReadable) && await githubBackupLoad();
        backupReadSucceeded = true;
        if (restored) {
            dbKaydet();
            logKaydet();
            talepKaydet();
            karaListeKaydet();
            console.log("GitHub lisans yedeği başarıyla yüklendi.");
        } else if (githubBackupEnabled) {
            console.log("GitHub lisans yedeği henüz bulunamadı; ilk kayıtla oluşturulacak.");
        }
    } catch (error) {
        console.warn("GitHub lisans yedeği yüklenemedi, yerel veriler kullanılacak:", error.message);
    }
    githubBackupReady = backupReadSucceeded && (!useGithubLicenseLedger || Boolean(githubBackupSha));
    if (githubBackupEnabled) githubBackupSchedule();
}

function dbKaydet() {
    if (licenseLedger.isStaging()) return;
    try {
        const tmp = DB_DOSYASI + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(lisanslarVeritabani, null, 2), "utf-8");
        fs.renameSync(tmp, DB_DOSYASI);
        try { fs.writeFileSync(path.join(DATA_DIR, "lisanslar_backup.json"), JSON.stringify(lisanslarVeritabani, null, 2), "utf-8"); } catch {}
    } catch (e) {
        // Never acknowledge a license change that could not reach durable storage.
        try {
            const saved = JSON.parse(fs.readFileSync(DB_DOSYASI, "utf-8"));
            if (Array.isArray(saved)) lisanslarVeritabani = saved;
        } catch {}
        const error = new Error("Lisans kaydı diske yazılamadı.");
        error.status = 503;
        throw error;
    }
    githubBackupSchedule();
}

function logKaydet() {
    if (licenseLedger.isStaging()) return;
    try {
        const tmp = LOG_DOSYASI + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(aktivasyonLogVeritabani.slice(-1000), null, 2), "utf-8");
        fs.renameSync(tmp, LOG_DOSYASI);
    } catch (e) {}
    githubBackupSchedule();
}

function talepKaydet() {
    try {
        const tmp = TALEPLER_DOSYASI + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(taleplerVeritabani, null, 2), "utf-8");
        fs.renameSync(tmp, TALEPLER_DOSYASI);
    } catch (e) {}
    githubBackupSchedule();
}

function karaListeKaydet() {
    if (licenseLedger.isStaging()) return;
    try {
        const tmp = KARA_LISTE_DOSYASI + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(karaListeVeritabani, null, 2), "utf-8");
        fs.renameSync(tmp, KARA_LISTE_DOSYASI);
    } catch (e) {}
    githubBackupSchedule();
}

await dbYukle();

// =====================================================================
// MIDDLEWARE & STATİK DOSYALAR
// =====================================================================
app.set("trust proxy", 1);
app.disable("x-powered-by");

const izinliKaynaklar = new Set([
    "https://mng-license-server1.onrender.com",
    "https://tikmng.com",
    "http://localhost:4000",
    "http://127.0.0.1:4000",
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
    ...String(process.env.CORS_ORIGINS || "").split(",").map(v => v.trim()).filter(Boolean)
]);

app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" }
}));

const overlayAuthorize = createOverlayAuthorization({
    licenses: () => lisanslarVeritabani,
    blacklist: () => karaListeVeritabani,
    resolveLicense: findLauncherLicense,
});
const overlaySecret = String(process.env.OVERLAY_RELAY_SECRET || '').trim() || (ADMIN_SIFRE.length >= 16
    ? crypto.createHash('sha256').update('TikMnG-overlay-relay-v1:' + ADMIN_SIFRE).digest('hex') : '');
const overlayRelay = overlaySecret.length >= 32 ? registerOverlayRelay(app, {
    secret: overlaySecret, authorize: overlayAuthorize,
    revalidate: claims => {
        const license = lisanslarVeritabani.find(item => crypto.createHash('sha256').update('TikMnG-overlay-owner:' + item.kod).digest('hex') === claims.ownerId);
        return license ? overlayAuthorize({ licenseCode: license.promo_code || license.kod, deviceId: claims.deviceId }) : false;
    }
}) : null;
app.get('/api/overlay/health', (_req, res) => res.json({ available: Boolean(overlayRelay), protocolVersion: 1 }));
if (!overlayRelay) app.post('/api/overlay/session', (_req, res) => res.status(503).json({ error: 'overlay-not-configured' }));

app.use(cors({
    origin(origin, callback) {
        if (!origin || izinliKaynaklar.has(origin)) return callback(null, true);
        return callback(new Error("Bu kaynağa CORS izni verilmedi"));
    },
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-Admin-Token"],
    credentials: true
}));

app.use("/api/admin/lisanslar-senkronize", adminKontrol, express.json({ limit: "8mb" }));
app.use("/api/admin/content", adminKontrol, express.json({ limit: "2mb" }));
app.use(express.json({ limit: "64kb" }));
const issueLiveSigningToken = createLiveSigning({
    apiKey: process.env.EULER_API_KEY, accountId: process.env.EULER_ACCOUNT_ID,
    authorize: body => {
        const { licenseCode, deviceId, activationToken } = body;
        if (typeof activationToken !== 'string' || !activationToken || activationToken.length > 8192) return false;
        const owner = overlayAuthorize(body);
        if (!owner) return false;
        const code = licenseCode.trim().toUpperCase(), device = deviceId.trim();
        const record = findLauncherLicense(lisanslarVeritabani, code, device);
        return record && !karaListeVeritabani.includes(record.kod)
            && aktivasyonTokenDogrula(code, device, record.bitis_zamani, activationToken) && owner.ownerId;
    }
});
app.post('/api/live/signing-token', rateLimit({ windowMs: 60000, limit: 100, legacyHeaders: false }), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { res.json(await issueLiveSigningToken(req.body)); }
    catch (error) {
        if (error.retryAfter) res.set('Retry-After', String(error.retryAfter));
        const known = [403, 429, 502, 503].includes(error.status);
        res.status(known ? error.status : 502).json({ error: known ? error.message : 'live-signing-unavailable' });
    }
});
registerAgencyPortal(app, {
    licenses: () => lisanslarVeritabani, blacklist: () => karaListeVeritabani,
    save: dbKaydet, durableRoute: durableLicenseRoute,
    adminKontrol, findAgency: ajansBul,
    configured: () => ADMIN_SIFRE.length >= 16,
    storageReady: () => useGithubLicenseLedger ? githubBackupReady && Boolean(githubBackupSha)
        : process.env.RENDER !== "true" || (durableRenderData && diskLedgerReadable),
});
registerContentRoutes(app, { dataDir: DATA_DIR, adminKontrol });

const shopierToken = String(process.env.SHOPIER_API_TOKEN || "").trim();
const shopierPaymentSource = process.env.SHOPIER_PAYMENT_SOURCE || "api";
const shopierSelfServiceEnabled = process.env.SHOPIER_SELF_SERVICE_ENABLED === "true";
const shopierScope = process.env.SHOPIER_SALES_SCOPE || "all";
const shopierPlans = shopierScope === "all" ? salesPlans
    : shopierScope === "individual" ? salesPlans.filter(plan => plan.kind === "individual") : [];
const shopierProducts = shopierProductIds(process.env.SHOPIER_PRODUCT_IDS, shopierPlans);
const shopierClaimSecret = String(process.env.SHOPIER_CLAIM_SECRET || "").trim();
const shopierOsbCredentials = {
    username: String(process.env.SHOPIER_OSB_USERNAME || "").trim(),
    secret: String(process.env.SHOPIER_OSB_SECRET || "").trim(),
};
const useShopierOsb = shopierPaymentSource === "osb";
const shopierOsbConfigured = useShopierOsb && shopierScope === "individual" && useGithubLicenseLedger
    && Boolean(shopierOsbCredentials.username && shopierOsbCredentials.secret);
const shopierAutomaticCheckout = shopierOsbConfigured && Boolean(shopierToken);
let shopierOsbLastTest = null;
const shopierIndividualCodePattern = /^MNGS-[A-F0-9]{20}$/;
function shopierStorageAvailable() {
    return useGithubLicenseLedger ? githubBackupReady && Boolean(githubBackupSha) : durableRenderData && diskLedgerReadable;
}
function findShopierOsbPaidOrder(quote) {
    const receipt = shopierOrders.find(order => shopierReceiptMatchesQuote(order, quote) && receiptIsCurrent(order, Date.now()));
    if (!receipt?.consumed) return receipt;
    return lisanslarVeritabani.some(license => license.shopier?.orderId === receipt.orderId
        && license.shopier?.reference === receipt.reference) ? receipt : null;
}
async function prepareShopierPayment(quote) {
    if (!shopierStorageAvailable()) throw storageUnavailable();
    const product = await createShopierPaymentProduct({
        apiToken: shopierToken, templateProductId: quote.productId, quote,
    });
    const session = { ...quote, baseProductId: quote.productId, productId: product.productId, automatic: true };
    try {
        await licenseLedger.transact(() => {
            if (!shopierStorageAvailable()) throw storageUnavailable();
            shopierCheckouts = shopierCheckouts.filter(item => Date.now() - item.createdAt < 30 * 86_400_000);
            shopierCheckouts.push(session);
        });
    } catch (error) {
        await disableShopierPaymentProduct({ apiToken: shopierToken, productId: product.productId })
            .catch(() => console.warn("Shopier checkout product could not be closed after a storage failure."));
        throw error;
    }
    return session;
}
function recordShopierReceipt(receipt) {
    return licenseLedger.transact(() => {
        if (!shopierStorageAvailable()) throw storageUnavailable();
        const seen = shopierOrders.find(order => order.orderId === receipt.orderId || order.reference === receipt.reference);
        if (seen) return sameShopierReceipt(seen, receipt);
        const delivered = lisanslarVeritabani.some(license => license.shopier?.orderId === receipt.orderId
            || license.shopier?.reference === receipt.reference);
        if (!delivered) {
            shopierOrders = shopierOrders.filter(order => receiptIsCurrent(order, receipt.receivedAt));
            shopierOrders.push(receipt);
        }
        return true;
    });
}
async function recordShopierAutomaticOrder(orderId) {
    const order = await getShopierOrder({ apiToken: shopierToken, orderId });
    if (!order) return false;
    for (const session of shopierCheckouts) {
        const receipt = matchShopierAutomaticPayment(order, session);
        if (receipt) return recordShopierReceipt(receipt);
    }
    return false;
}
const shopierPaymentLookups = new Map();
async function findShopierPaidOrder(quote) {
    const receipt = findShopierOsbPaidOrder(quote);
    if (receipt || !quote.automatic) return receipt;
    if (!shopierCheckouts.some(item => item.reference === quote.reference && item.productId === quote.productId)) return null;
    let lookup = shopierPaymentLookups.get(quote.reference);
    if (!lookup || Date.now() - lookup.startedAt >= 5000) {
        const request = findShopierOrdersForProduct({ apiToken: shopierToken, productId: quote.productId })
            .then(async orders => {
                for (const order of orders) {
                    const payment = matchShopierAutomaticPayment(order, quote);
                    if (payment) return recordShopierReceipt(payment);
                }
                return false;
            }).catch(error => {
                // A signed notification can still confirm this checkout when order reads are forbidden.
                if (error?.shopierStatus === 401 || error?.shopierStatus === 403) return false;
                throw error;
            });
        lookup = { startedAt: Date.now(), request };
        shopierPaymentLookups.set(quote.reference, lookup);
        if (shopierPaymentLookups.size > 1000) shopierPaymentLookups.delete(shopierPaymentLookups.keys().next().value);
    }
    await lookup.request;
    return findShopierOsbPaidOrder(quote);
}
const shopierCheckout = process.env.SHOPIER_SALES_ENABLED === "true" && shopierStorageAvailable()
    && ADMIN_SIFRE.length >= 16 && shopierClaimSecret.length >= 32 && shopierProducts
    && (shopierOsbConfigured || (shopierPaymentSource === "api" && shopierToken))
    ? createShopierCheckout({
        secret: shopierClaimSecret, apiToken: shopierToken, products: shopierProducts,
        findPaidOrder: useShopierOsb ? findShopierPaidOrder : undefined,
        preparePayment: shopierAutomaticCheckout ? prepareShopierPayment : undefined,
        licenses: () => lisanslarVeritabani,
        issueCode({ agency, owner }) {
            for (let attempt = 0; attempt < 30; attempt++) {
                const code = agency ? createAgencyKey(owner, ADMIN_SIFRE)
                    : `MNGS-${crypto.randomBytes(10).toString("hex").toUpperCase()}`;
                if (!lisanslarVeritabani.some(license => license.kod === code)) return code;
            }
            throw new Error("Yeni lisans kodu oluşturulamadı.");
        },
        saveLicense(license) {
            if (useGithubLicenseLedger) {
                return licenseLedger.transact(() => {
                    if (!shopierStorageAvailable() || lisanslarVeritabani.some(existing => existing.kod === license.kod
                        || existing.shopier?.orderId === license.shopier.orderId || existing.shopier?.reference === license.shopier.reference)) {
                        throw storageUnavailable();
                    }
                    if (useShopierOsb) {
                        const receipt = shopierOrders.find(order => order.orderId === license.shopier.orderId
                            && order.reference === license.shopier.reference);
                        if (!receipt || receipt.consumed) throw storageUnavailable();
                        receipt.consumed = true;
                    }
                    lisanslarVeritabani.unshift(license);
                });
            }
            const previous = lisanslarVeritabani;
            lisanslarVeritabani = [license, ...previous];
            try { dbKaydet(); }
            catch (error) { lisanslarVeritabani = previous; throw error; }
        }
    }) : null;

function shopierCheckoutMode() {
    if (!shopierCheckout || !shopierStorageAvailable()) return "closed";
    return shopierScope === "individual" ? "shopier-individual" : "shopier";
}

const shopierRateLimit = rateLimit({ windowMs: 60_000, limit: 15, legacyHeaders: false });
const shopierReadinessLimit = rateLimit({ windowMs: 60_000, limit: 3, legacyHeaders: false });
app.get("/api/admin/shopier/hazirlik", adminKontrol, shopierReadinessLimit, async (_req, res) => {
    res.set("Cache-Control", "no-store");
    const paketler = await Promise.all(shopierPlans.map(async ({ id, kind, period, seats, priceMinor }) => {
        const paket = kind === "agency" ? `Ajans / ${seats} yayıncı`
            : period === "weekly" ? "Bireysel / haftalık" : "Bireysel / aylık";
        let durum = "Shopier anahtarı veya ürün eşlemesi eksik";
        let shopierHata;
        if (useShopierOsb) {
            durum = !shopierOsbConfigured || !shopierProducts ? "Shopier bildirim ayarı veya ürün eşlemesi eksik"
                : shopierOsbLastTest ? "İmzalı test bildirimi alındı" : "Bildirim testi bekleniyor";
        } else if (shopierToken && shopierProducts) {
            try {
                const available = await checkShopierOffer({ apiToken: shopierToken, productId: shopierProducts[id], priceMinor });
                durum = available ? "Uygun" : "Ürün, fiyat veya stok kontrol edilmeli";
            } catch (error) {
                if (Number.isInteger(error?.shopierStatus)) {
                    shopierHata = { kod: error.shopierStatus, yanit: error.shopierResponseType };
                }
                durum = error?.shopierStatus === 401 || error?.shopierStatus === 403
                    ? "Shopier anahtarı reddedildi" : "Shopier yanıtı alınamadı";
            }
        }
        return { paket, fiyatTL: priceMinor / 100, durum, shopierHata };
    }));
    res.json({
        canliSatisAcik: shopierSelfServiceEnabled && shopierCheckoutMode() !== "closed",
        satisKapsami: shopierScope,
        odemeKaynagi: shopierPaymentSource,
        shopierBildirimAyariHazir: shopierOsbConfigured,
        sonShopierBildirimTesti: shopierOsbLastTest,
        shopierAnahtariGirildi: Boolean(shopierToken),
        urunEslemesiGecerli: Boolean(shopierProducts),
        kodGuvenlikAyariGecerli: shopierClaimSecret.length >= 32,
        kaliciLisansKaydiHazir: shopierStorageAvailable(),
        paketler,
    });
});

app.get("/admin/shopier-eslestir", adminKontrol, (_req, res) => {
    res.set("Cache-Control", "no-store").type("html").send(`<!doctype html><html lang="tr">
        <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Shopier siparişini eşleştir</title>
        <form method="POST" action="/api/admin/shopier/eslestir">
        <label>Sipariş numarası<input name="orderId" required pattern="[0-9]{1,30}"></label>
        <label>Satın alma oturumu<textarea name="token" required maxlength="2048"></textarea></label>
        <button type="submit">Ödenmiş siparişi doğrula ve lisansı teslim et</button></form></html>`);
});
app.post("/api/admin/shopier/eslestir", adminKontrol,
    express.urlencoded({ extended: false, limit: "8kb", parameterLimit: 3 }), async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
        const quote = shopierCheckout?.readQuote(req.body?.token);
        if (!quote || !/^\d{1,30}$/.test(req.body?.orderId || "") || !shopierToken) {
            return res.status(400).json({ error: "Sipariş ve satın alma oturumunu kontrol edin." });
        }
        const order = await getShopierOrder({ apiToken: shopierToken, orderId: req.body.orderId });
        const receipt = order && matchShopierAutomaticPayment(order, quote);
        if (!receipt || !await recordShopierReceipt(receipt)) {
            return res.status(409).json({ error: "Ödenmiş paket bu oturumla eşleştirilemedi." });
        }
        const result = await shopierCheckout.redeem(req.body.token);
        if (result) res.cookie("tikmng_checkout", req.body.token, {
            httpOnly: true, secure: process.env.RENDER === "true" || req.secure,
            sameSite: "lax", path: "/", maxAge: 30 * 86_400_000,
        });
        return result ? res.json(result) : res.status(409).json({ error: "Lisans teslimi doğrulanamadı." });
    } catch (error) {
        next(error);
    }
});

app.post("/api/shopier/osb",
    express.urlencoded({ extended: false, limit: "32kb", parameterLimit: 8 }),
    express.raw({ type: "multipart/form-data", limit: "32kb" }), (req, res, next) => {
    res.set("Cache-Control", "no-store").type("text");
    if (!shopierOsbConfigured || !shopierProducts) return res.status(503).send("unavailable");
    if (!req.is(["application/x-www-form-urlencoded", "multipart/form-data"])) {
        console.warn("Shopier OSB rejected: unsupported-media-type");
        return res.status(415).send("unsupported media type");
    }
    readShopierOsbForm(req.body, req.get("content-type")).then(form => {
        const event = readShopierOsb(form, shopierOsbCredentials,
            reason => console.warn("Shopier OSB rejected:", reason));
        if (!event) return res.status(403).send("invalid notification");
        if (Number(event.istest) === 1) {
            shopierOsbLastTest = new Date().toISOString();
            console.log("Shopier OSB signed test accepted.");
            return res.send("success");
        }
        const receivedAt = Date.now();
        const receipt = shopierAutomaticOsbReceipt(event, shopierCheckouts, receivedAt)
            ?? shopierOsbReceipt(event, shopierProducts, receivedAt);
        if (!receipt) {
            if (shopierAutomaticCheckout && /^\d{1,30}$/.test(String(event.orderid))) {
                return recordShopierAutomaticOrder(String(event.orderid)).then(() => res.send("success"));
            }
            return res.send("success");
        }
        if (!shopierCheckout || !shopierStorageAvailable()) return res.status(503).send("unavailable");
        return recordShopierReceipt(receipt)
            .then(accepted => accepted ? res.send("success") : res.status(409).send("conflicting notification"));
    }).catch(next);
});

app.get("/shopier-checkout.html", (_req, res) => res.redirect(302, "/satin-al"));
app.get("/satin-al/odeme", shopierRateLimit, (req, res) => {
    res.set("Cache-Control", "no-store").set("Referrer-Policy", "no-referrer");
    const quote = shopierCheckout?.readQuote(req.query.token);
    if (!quote?.automatic || !/^[1-9]\d{0,19}$/.test(quote.productId) || !shopierStorageAvailable()
        || !shopierCheckouts.some(item => item.reference === quote.reference && item.productId === quote.productId)) {
        return res.status(400).type("text").send("Ödeme oturumu bulunamadı. TikMnG satın alma sayfasından tekrar başlayın.");
    }
    // Opening the product does not append it to an existing Shopier basket.
    return res.redirect(303, `https://www.shopier.com/${quote.productId}`);
});
app.get("/satin-al", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const mode = shopierCheckoutMode();
    const existing = shopierCheckout?.readQuote(cookieDegeri(req, "tikmng_checkout"));
    const recovering = existing && (req.query.plan === undefined || req.query.plan === existing.planId);
    if (mode === "closed" || (!shopierSelfServiceEnabled && !recovering)
        || (req.query.plan !== undefined && !shopierPlans.some(plan => plan.id === req.query.plan))) {
        return res.redirect(302, manualShopierUrl(req.query.plan) || "/#fiyatlandirma");
    }
    fs.readFile(path.join(__dirname, "web", "shopier-checkout.html"), "utf8", (error, html) => {
        if (error) return next(error);
        res.type("html").send(withShopierCheckout(html, mode));
    });
});
app.use("/api/shopier", shopierRateLimit, (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!shopierCheckout || !shopierStorageAvailable()) return res.status(503).json({ error: "Çevrimiçi satış şu anda kullanılamıyor." });
    next();
});
app.post("/api/shopier/checkout", (req, res, next) => {
    if (!shopierSelfServiceEnabled) {
        return res.status(410).json({ error: "Yeni lisans siparişleri Shopier üzerinden alınır. TikMnG fiyatlandırma sayfasından paketini seç." });
    }
    let checkout;
    try { checkout = shopierCheckout.open(req.body?.planId, req.body?.username); }
    catch (error) { return next(error); }
    if (!checkout) return res.status(400).json({ error: "Paket ve kullanıcı adını kontrol et." });
    if (useShopierOsb) return Promise.resolve(checkout).then(result => {
        res.cookie("tikmng_checkout", result.token, {
            httpOnly: true, secure: process.env.RENDER === "true" || req.secure,
            sameSite: "lax", path: "/", maxAge: 30 * 86_400_000,
        });
        return res.status(201).json(result);
    }).catch(next);
    checkShopierOffer({ apiToken: shopierToken, productId: shopierProducts[req.body.planId], priceMinor: checkout.amountMinor })
        .then(available => available ? res.status(201).json(checkout)
            : res.status(409).json({ error: "Paket şu anda satın alınamıyor." }))
        .catch(next);
});
app.get("/api/shopier/current", (req, res) => {
    const checkout = shopierCheckout.resume(cookieDegeri(req, "tikmng_checkout"));
    return checkout ? res.json(checkout) : res.status(204).end();
});
app.post("/api/shopier/redeem", (req, res, next) => {
    shopierCheckout.redeem(req.body?.token, req.body?.orderId).then(result => {
        if (result) return res.json(result);
        return res.status(409).json({ error: useShopierOsb
            ? "Ödeme onayı bekleniyor. Onay geldiğinde lisansın bu ekranda görünecek."
            : "Sipariş henüz doğrulanamadı. Sipariş numarasını ve Shopier’e yazdığın referansı kontrol et." });
    }).catch(next);
});
app.get("/admin/lucide.js", (req, res) => {
    res.sendFile(path.join(__dirname, "node_modules/lucide/dist/umd/lucide.min.js"));
});

// Public website routes and assets.
registerPublicWebsite(app, {
    webRoot: path.join(__dirname, "web"),
    fallbackHome: path.join(__dirname, "index.html"),
    checkoutMode: () => shopierSelfServiceEnabled ? shopierCheckoutMode() : "closed"
});

app.use((req, res, next) => {
    if (req.url.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
    }
    next();
});

app.get(["/agency", "/agency/", "/agency.html"], (_req, res) => {
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    res.sendFile(path.join(__dirname, "web", "agency.html"));
});

app.use(servePublicAssets(path.join(__dirname, "web")));
// Admin Paneli
app.use("/admin", express.static(path.join(__dirname, "admin", "public")));
app.get(["/admin", "/admin/*"], (req, res) => {
    res.sendFile(path.join(__dirname, "admin", "public", "index.html"));
});
app.use("/admin-assets", express.static(path.join(__dirname, "admin", "public")));

function cookieDegeri(req, ad) {
    const cookies = String(req.headers.cookie || "").split(";");
    for (const cookie of cookies) {
        const [key, ...parts] = cookie.trim().split("=");
        if (key === ad) return decodeURIComponent(parts.join("="));
    }
    return "";
}

function adminCookieAyarla(req, res, token, maxAgeSeconds) {
    const secure = req.secure || req.headers["x-forwarded-proto"] === "https";
    const parts = [
        `mng_admin_session=${encodeURIComponent(token)}`,
        "HttpOnly",
        "SameSite=Strict",
        "Path=/",
        `Max-Age=${maxAgeSeconds}`
    ];
    if (secure) parts.push("Secure");
    res.setHeader("Set-Cookie", parts.join("; "));
}

function adminKontrol(req, res, next) {
    const token = cookieDegeri(req, "mng_admin_session");
    const expiresAt = adminOturumlari.get(token);
    if (!token || !expiresAt || expiresAt <= Date.now()) {
        if (token) adminOturumlari.delete(token);
        return res.status(401).json({ error: "Yönetici oturumu gerekli" });
    }
    next();
}

// =====================================================================
// YARDIMCI SÜRE FONKSİYONLARI (Dakika, Gün, Sınırsız)
// =====================================================================
// sureObj: { birim: "dakika"|"gun"|"sinirsiz", miktar: number }
function sureMsHesapla(sureObj) {
    if (!sureObj || sureObj.birim === "sinirsiz" || sureObj.miktar === -1) {
        return -1; // Sınırsız
    }
    if (sureObj.birim === "dakika") {
        return sureObj.miktar * 60 * 1000;
    }
    // Varsayılan gün
    return sureObj.miktar * 24 * 60 * 60 * 1000;
}

function lisansKoduUret(sureObj) {
    let prefix = "MNG";
    if (sureObj.birim === "sinirsiz") prefix = "MNGINF";
    else if (sureObj.birim === "dakika") prefix = `MNG${sureObj.miktar}M`;
    else prefix = `MNG${sureObj.miktar}D`;

    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    const sig = crypto.createHmac("sha256", ADMIN_SIFRE)
                      .update(`${prefix}-${rand}`)
                      .digest("hex")
                      .substring(0, 6)
                      .toUpperCase();
    return `${prefix}-${rand}-${sig}`;
}

function kodKriptoKontrol(kod) {
    if (!kod || typeof kod !== "string") return null;
    if (isAgencyPublisherCode(kod)) return { recordRequired: true };
    const namedAgency = parseAgencyKey(kod.trim().toUpperCase(), ADMIN_SIFRE);
    if (namedAgency) return namedAgency;
    const parcalar = kod.trim().toUpperCase().split("-");
    if (parcalar.length !== 3) return null;
    const [prefix, rand, sig] = parcalar;
    const beklenenSig = crypto.createHmac("sha256", ADMIN_SIFRE)
                              .update(`${prefix}-${rand}`)
                              .digest("hex")
                              .substring(0, 6)
                              .toUpperCase();
    if (sig !== beklenenSig) return null;

    if (prefix === "MNGINF") {
        return { birim: "sinirsiz", miktar: -1 };
    }
    const matchMin = prefix.match(/^MNG(\d+)M$/);
    if (matchMin) {
        return { birim: "dakika", miktar: parseInt(matchMin[1], 10) };
    }
    const matchDay = prefix.match(/^MNG(\d+)D$/);
    if (matchDay) {
        return { birim: "gun", miktar: parseInt(matchDay[1], 10) };
    }
    const matchAjans = prefix.match(/^MNGAJANS(\d+)(M\d+|D\d+|INF)$/);
    if (matchAjans) {
        const maxCihaz = parseInt(matchAjans[1], 10);
        const tail = matchAjans[2];
        if (tail === "INF") return { tip: "ajans", max_cihaz: maxCihaz, birim: "sinirsiz", miktar: -1 };
        if (tail.startsWith("M")) return { tip: "ajans", max_cihaz: maxCihaz, birim: "dakika", miktar: parseInt(tail.slice(1), 10) };
        if (tail.startsWith("D")) return { tip: "ajans", max_cihaz: maxCihaz, birim: "gun", miktar: parseInt(tail.slice(1), 10) };
    }
    return null;
}

function aktivasyonTokenUret(kod, deviceId, bitisZamani, lisans) {
    if (lisans?.tip === "ajans" && parseAgencyKey(kod, ADMIN_SIFRE)?.recordRequired) {
        return createAgencyReceipt({ ...lisans, bitis_zamani: bitisZamani }, deviceId, ADMIN_SIFRE);
    }
    const raw = `${kod.trim().toUpperCase()}:${deviceId.trim()}:${bitisZamani || "INF"}`;
    return crypto.createHmac("sha256", ADMIN_SIFRE).update(raw).digest("hex");
}

function aktivasyonTokenDogrula(kod, deviceId, bitisZamani, token) {
    if (!kod || !deviceId || !token) return false;
    if (readAgencyReceipt(token, kod, deviceId, bitisZamani, ADMIN_SIFRE)) return true;
    const beklenen = aktivasyonTokenUret(kod, deviceId, bitisZamani);
    return token === beklenen;
}

function sureliDurumGuncelle(lisans) {
    if (lisans.sure_birim === "sinirsiz" || lisans.sure_miktar === -1) {
        return lisans;
    }

    if (lisans.durum === "aktif" && lisans.bitis_zamani && Date.now() > lisans.bitis_zamani) {
        lisans.durum = "suresi_doldu";
        dbKaydet();
    }
    return lisans;
}

function prepareAgencyPublisher(license, deviceId, start) {
    if (!license.agency_parent_id && !isAgencyPublisherCode(license.kod)) return null;
    const parent = agencyPublisherParent(license, lisanslarVeritabani, karaListeVeritabani);
    if (!parent || license.tip !== "tekil") return { valid: false, reason: "revoked", message: "Ajans erişimi kapalı." };
    if (parent.engelli_cihazlar?.includes(deviceId) || (license.cihaz_kimlik && license.cihaz_kimlik !== deviceId)) {
        return { valid: false, reason: "device_mismatch", message: "Bu yayıncı lisansı bu bilgisayarda kullanılamaz." };
    }
    if (!start && parent.durum !== "aktif") return { valid: false, reason: "invalid_license", message: "Lisans henüz başlamadı." };
    const previous = JSON.stringify([parent, license]);
    // The first publisher starts the shared agency period without adding a direct device seat.
    if (start && parent.durum === "beklemede") {
        const time = Date.now();
        const duration = sureMsHesapla({ birim: parent.sure_birim, miktar: parent.sure_miktar });
        parent.durum = "aktif";
        parent.aktivasyon_zamani = time;
        parent.bitis_zamani = duration === -1 ? null : time + duration;
    }
    license.sure_birim = parent.sure_birim;
    license.sure_miktar = parent.sure_miktar;
    if (license.bitis_zamani !== parent.bitis_zamani) {
        license.bitis_zamani = parent.bitis_zamani;
        delete license.activation_token;
    }
    if (license.durum === "suresi_doldu" && license.aktivasyon_zamani) license.durum = "aktif";
    if (!start && previous !== JSON.stringify([parent, license])) dbKaydet();
    return null;
}

function logEkle(lisansKod, cihazKimlik, islem, ip) {
    try {
        aktivasyonLogVeritabani.push({
            id: Date.now() + "_" + Math.random().toString(36).substr(2, 5),
            lisans_kod: lisansKod,
            cihaz_kimlik: cihazKimlik,
            islem: islem,
            zaman: Date.now(),
            ip: ip || null
        });
        logKaydet();
    } catch (e) {}
}

// =====================================================================
// SÜRÜM BİLGİLERİ & İNDİRME LİNKLERİ
// =====================================================================
const EN_GUNCEL_SURUM = "8.0.39";
const EN_DUSUK_SURUM = "1.0.0";
const SETUP_INDIRME_LINKI = "https://github.com/maNgao7/mng-license-server1/releases/download/v8.0.39/TikMnG-Setup-8.0.39.exe";
const PORTABLE_INDIRME_LINKI = "https://github.com/maNgao7/mng-license-server1/releases/download/v8.0.39/TikMnG-8.0.39-Portable.exe";
const SETUP_WEB_LINKI = 'https://tikmng.com/download/setup';
const resolveLatestInstaller = createLatestInstallerResolver({ fallbackUrl: SETUP_INDIRME_LINKI });
const VARSAYILAN_PAKET_LINKLERI = Object.freeze({
    BACKGROUNDS: "https://drive.usercontent.google.com/download?id=1VHwmK2Lt-DN6jVYB1Gp2sbeW6hU_rgB6&export=download&confirm=t",
    MNG_ORBIT: "https://github.com/maNgao7/mng-license-server1/releases/download/v6.5.16/mng-orbit.zip",
    BATTLE_ROYALE: "https://github.com/maNgao7/mng-license-server1/releases/download/minecraft-install-20261027/battle-royale-7.0.4.zip",
    SNOW_WAR: "https://github.com/maNgao7/mng-license-server1/releases/download/minecraft-install-20261027/snow-war-7.0.4.zip",
    PENALTY_KICK: "https://github.com/maNgao7/mng-license-server1/releases/download/v6.5.10/penalty-kick.zip",
    TIGHTROPE_BALANCE: "https://github.com/maNgao7/mng-license-server1/releases/download/v6.5.10/tightrope-balance.zip",
    ZOMBIE_WAR: "https://github.com/maNgao7/mng-license-server1/releases/download/zombie-war-6.5.17/zombie-war.zip"
});

// Her güncellemede eklenen/değişen özellikler listesi
const SURUM_NOTLARI = [
    "v8.0.39: Oto İhale yeni oyun olarak eklendi. 53 otomobil ve 15 motosikleti sanal açık artırmaya çıkar, teklifleri B menüsünden ayarla.",
    "v8.0.38: Bacak Temizleme kütüphaneden kaldırıldı. Diğer oyunlar ve kayıtlar korundu.",
    "v8.0.37: Sivilce Savaşı, Bacak Temizleme ve Paspas Ustası oyun kütüphanesine eklendi.",
    "v8.0.36: Bölge Savaşı penceresinin ses gelirken gizli kalması düzeltildi.",
    "v8.0.35: Bölge Savaşı eklendi. İki kale, altı hazır hediye, ayarlanabilir başlangıç orduları ve çevrimdışı deneme.",
    "v8.0.29: Yılbaşı teması; oyun ve widget kütüphanesi düzenlemeleri; profil oyunlarının HD ve hediye akışı; ortak pencere açılış düzeltmesi.",
    "v8.0.28: Karınca Bahçesi kurulumundaki Invalid package hatası giderildi. Geçerli indirme yeniden kullanılır, kayıtlı eylemler ve hediyeler korunur.",
    "v8.0.27: Karınca Bahçesi yeni oyun olarak eklendi. Tek tam paket, kayıtlı B eylemleri, 905 hediye görseli ve hazır hediye görseli indirme.",
    "v8.0.26: Profil Puanlama güncellerken doğru oyun paketi seçilir. Daha yeni bir paket yayımlanırsa güncelleme sınırlı olarak otomatik devam eder. HD fotoğraflar ve en yüksek puan widget düzeltmeleri korunur. Fetih 0.1.9 bağımsız hediye alıcısı genel kataloğa eklendi.",
    "v8.0.25: Profil Puanlama yayın widget’ı en yüksek puanları ve oyunun HD fotoğrafını gösterir. Gönderi VS HD fotoğrafları, katılım sırası ve temiz tur geçişi güncellendi.",
    "v8.0.24: Teke Tek profil fotoğrafları hızlandırıldı. Seçilen iki oyuncu için ayrı HD arama ve indirme kapasitesi ayrıldı. Hazır küçük fotoğraf beklemeden görünür; gerçek HD geldiğinde önizleme ve yayın widget’ı birlikte yenilenir. Geç gelen küçük görsel HD’yi düşürmez. Oynanış, hediye barları ve kayıtlı ayarlar korunur.",
    "v8.0.7: Yeni kurulumda yalnız son eklenen oyun duyurulur; eski duyuru kuyruğu ve tekrar gösterimler kaldırıldı.",
    "v8.0.5: TikTok VS ve Profil Yarışması ayrı profil ve hediye barı bağlantıları; yandan profil seçimi, logo örnekleri ve yenilenen web oyun kataloğu.",
    "v8.0.4: Havuç Gezegeni sayacının altında katılım yazısı; eylem bildirimleri iki saniye görünür. Kayıtlı ayarlar ve ilerleme korunur.",
"v8.0.3: Havuç Gezegeni Steam demosunun 27155743 derlemesiyle uyumlu açılır. Mevcut oyun davranışı ve kayıtlı ayarlar korunur.",
"v8.0.2: Havuç Gezegeni hazır eylem ayarları yeni kurulumlara eklendi; fare tekerleğiyle kamera yakınlaştırma düzeltildi. Kayıtlı kişisel ayarlar korunur.",
    "v8.0.1: Havuç Gezegeni eklendi. Ekim/silme hızlandırıldı; tekrarlanan olaylar için koruma ve canlı yayın testleri tamamlandı.",
    "v8.0.0: Yukarı Bak ve Lazer Köprü eklendi. Web ve TikMnG oyunları ayrıldı. Aynı yayın hesabını yeniden seçmenin bağlantıyı kesmesi düzeltildi. Yukarı Bak hazır hediye görseli ve düzenlenebilir WIN ayarları içerir.",
    "v7.0.41: Eksik sunucu adresi dosyasının lisans girişini engellemesi düzeltildi. Launcher, dosya bulunmasa da doğru HTTPS lisans ve widget sunucusuna bağlanır. Kurulu oyunlar, lisans ve ayarlar korunur.",
    "v7.0.37: TikTok bağlantısında doğrudan HTTPS, IPv4/IPv6 geçişi, zaman aşımı ve yeniden deneme yönetimi iyileştirildi. Yayın Hesabı ekranına kişisel bilgi içermeyen Bağlantı raporunu kopyala düğmesi eklendi. Mevcut oyunlar ve ayarlar korunur.",
    "v7.0.36: FETİH sayfasındaki İzleyici dilekleri düğmesi kurulum örneğini açar. FETİH 0.1.5’te hediye takviyelerini Ekle düğmesiyle, toplu saldırıları ayrı ayrı onaylayabilirsiniz. Videolu yayın rehberi oyunun üst menüsündedir.",
    "v7.0.35: Fetih 0.1.4 ile sohbetten ücretsiz katılım ve yenilenen yayın rehberi.",
    "v7.0.34: Minecraft Yılan Oyunu sayfasına anlatım videosu eklendi.",
    "v7.0.33: Oyun açılışında isteğe bağlı indirmeler beklenmez. Hediye görselleri daha hızlı hazırlanır. Yayın widgetları bağlantı kesintilerinde daha kararlı çalışır ve küçük launcher güncellemeleri için paket yapısı iyileştirildi.",
    "v7.0.31: Oyun açma isteği hemen gönderiliyor. Yaratık Arena ve Turkish Forza dosyaları daha hızlı doğrulanıyor. Turkish Forza, pist hazır olduğunda açılış müziğinin sonunu beklemeden açılıyor.",
    "v7.0.30: Kavanoz widgetlarında biriken ve yeni gelen hediyelerin gösterimi düzeltildi. Kopyalanan yayın bağlantıları bağlı yayın sunucusunun HTTPS adresini kullanır.",
    "v7.0.29: Fetih oyun sayfasına tanıtım ve kurulum videosu eklendi.",
    "v7.0.28: Fetih genel yayında. Steam gerektirmeyen oyun paketi, altı adımlı yayın rehberi ve indirilebilir hediye görseli.",
    "v7.0.27: Hapisten Kaç kurulum videosu ve son 30 dakikada uyarı veren lisans geri sayımı.",
    "v7.0.26: Oyun açılışı, yayın bağlantısı ve web kataloğu iyileştirmeleri.",
    "v7.0.25: Hapisten Kaç 0.2.0 ve Teke Tek Profil 0.5.7. Oyun kataloğu ve güncel kurulum indirmesi yenilendi.",
    "v7.0.24: Ayrı TikMnG widget bağlantıları ve Yaratık Arena 0.1.31.",
    "v7.0.23: Oyun kurulum videoları, hediye tasarımı ve Yaratık Arena 0.1.30.",
    "v7.0.22: Turkish Forza 0.5.6, sesli yorum ve kalıcı Racon widget güncellemeleri.",
    "v7.0.21: Uslu Yaratık ve indirilebilir hazır hediye görseli eklendi.",
    "v7.0.20: Turkish Forza beğeniyle katılım, yarışçı fotoğrafları ve yarış sırasında ESC ayarları iyileştirildi.",
    "v7.0.19: Turkish Forza hediye hızı, sollama, bitiş kamerası, yarışçı fotoğrafları ve açılış kilidi güncellendi.",
    "v7.0.18: Turkish Forza geri sayım sesi, BAŞLA ekranı, canlı profil fotoğrafları ve serbest kamera motor sesi düzeltildi.",
    "v7.0.17: Turkish Forza ayrı Node.js kurulumu gerektirmez. Yaratık Arena güncelleme akışı iyileştirildi ve turu bitiren oyuncunun portresi geri getirildi.",
    "v7.0.16: Turkish Forza ve Teke Tek Profil eklendi. Yaratık Arena 0.1.28, canlı PK efektleri ve katılımcı başına izleyici sayısı güncellendi.",
    "v7.0.15: Yeni oyun Yaratık Arena eklendi. Önce Steam'den ücretsiz Can 'Em All Demo kurulmalıdır; oyun sayfasında demo bağlantısı ve Kurulumu kontrol et düğmesi bulunur. İlk açılışta gereken oyun dosyaları yerel Steam kurulumundan hazırlanır; orijinal oyun mod paketinde dağıtılmaz.",
    "v7.0.15: Yeni kurulumda kişi başına her 100 beğeni ve ilk takip 5 yaratık gönderir. Parfüm 25, Blue Bead 10 yaratık gönderir. Pencereli tam ekran, TikMnG açılışı ve indirilebilir güncel hediye görseli eklendi. Önceden kaydedilmiş özel ayarlar, lisanslar ve yayın bağlantıları korunur.",
    "v7.0.14: Viral Benim için Altın Hazine, Kristal Yörünge ve Alev Mührü animasyonlu çerçeveleri eklendi. Çerçeve tek ayardan seçilir; profil büyük ve tam daire kalır. Mevcut kanatlar ve kayıtlı eşikler korunur. Giriş sesi seçilebilir.",
    "v7.0.14: Hediye havai fişeğinde patlamadan sonra yalnızca kullanıcı adı görünür ve kaybolur. Coin/beğeni listeleri yakınlaştırıldı, birim yazıları kaldırıldı. Racon Kralı profili büyütüldü, Yayın Güzeli profil hizası düzeltildi. Kavanoz varsayılan sınırı 200; boyut tek hediyenin coin değerine göre kontrollü büyür.",
    "v7.0.14: Yeni çerçevelerde yalnızca seçilen tasarım yüklenir; puan ve hediye değişimi görselleri yeniden indirmez veya 3D sahneyi yeniden kurmaz. Canlı veri kayıpsız değişiklik protokolünü kullanır. Widget HTML ve animasyon dosyaları sıkıştırılır; yetkili sürümlü tasarım dosyaları özel önbelleğe uygundur. Güvenlik yalıtımı, lisanslar, profil kalitesi ve kullanıcı ayarları korunur. Fatura tasarrufu kullanıma bağlıdır.",
    "v7.0.13: Kartopu Savaşı 7.0.6 ayrı oyun güncellemesiyle hediye gönderenlerin kimlikleri ve büyük katılım dalgalarının doğma konumları düzeltildi. Ortak motor yeniden indirilmez; kayıtlı oyun ayarları korunur.",
    "v7.0.13: Yeni düşük trafikli widget protokolü, bütün listeyi ve değişmeyen profil fotoğraflarını tekrar göndermek yerine yalnızca değişen puanı veya olayı taşır. Bağlantı yenilenmesinde, kaynak sıfırlamasında ve veri uyuşmazlığında otomatik tam eşitleme korunur.",
    "v7.0.13: Görünen sıralama satırları ve gerekli sıfırlama kayıtları taşınır; kavanoz geçmişi her olayda yeniden gönderilmez. Eşzamanlı aynı sorgular birleştirilir. Oyun widgetlarında profil öğeleri korunur; puan artışı bütün fotoğrafları yeniden indirmez. Kalite, lisans ve kayıtlı ayarlar korunur; tasarruf kullanıma bağlıdır.",
    "v7.0.13: Widget başlıkları değiştirilebilir. Viral Benim tek hediyenin coin değerine göre lider seçer; profil alanı büyütüldü ve animasyonlu temalar eklendi. PK tarafı, profil sırası ve boşluğu ayarlanabilir. Coin/beğeni listeleri hizalandı, kavanoz görselleri hediyenin birim değerine göre boyutlanır. Eylem çarkı yalnızca seçilen hediyeyle açılıp sonucu gösterdikten sonra gizlenir.",
    "v7.0.13: Özel giriş videolarına büyük Oynat düğmesi eklendi; mevcut yayın bağlantısında oynar, otomatik giriş hakkını veya tekrar süresini tüketmez. Hediye tasarımının üst sırası soldan başlar, web demoları kaldırıldı ve oyun ayrıntıları genişletildi. Güncellemeden sonra açık Live Studio bağlantı kaynaklarını bir kez yenileyin; URL'ler değişmez.",
    "v7.0.12: Değişmeyen widget verileri tekrar gönderilmez; puan, hediye ve ayar değişiklikleri bekleyen bağlantıya iletilir. Sayaçlar yerelde ilerler. Boş video kaynakları sık sorgu yerine olay bekler; gerçek yayın kaynakları arka planda çalışır.",
    "v7.0.12: Orijinal profil fotoğrafları ve sürümlü yerel medya için özel tarayıcı önbelleği iyileştirildi. Uygun kısa videolar yüklenen kopyadan yeniden oynatılır; kalite düşürülmez. Gizli galeri ön izlemeleri durur. Mevcut oyunlar, lisanslar ve ayarlar korunur. Trafik tasarrufu kullanıma bağlıdır; toplam fatura için sabit yüzde veya ücret garantisi yoktur.",
    "v7.0.11: Canlı PK dört köşe görünümü, gerçek yayıncı profilleri ve maç bazında tek seferlik galibiyet sayacı. Racona Girenler için altı çerçeve, belirgin başlık ve tüm kalıcı havuzu dolaşan liste eklendi.",
    "v7.0.11: Eylem Çarkı hediye gelince görünür, rastgele sonucu gösterip kaybolur. Yeni Yayın Süresi widget'ında sekiz hediye için ayrı süre belirlenebilir. Sayaç duraklatılabilir; TikTok yayınını zorla açık tutmaz.",
    "v7.0.11: Okur ve Ema taşınabilir WebAssembly ses motoruna geçirildi; ek Visual C++ kurulumu gerekmez. Eksik seçili ses paketi etkinleştirme sırasında kurulur. Yaygın emojiler Türkçe adlarıyla okunur.",
    "v7.0.11: Etkileşim bildirimlerinde kişi başı beğeni eşiği ve hediye başlıkları denetlenir. Penaltı, hediye itici, son hediyeler ve havai fişek kimlik alanları yenilendi. Widget veri yanıtları küçültüldü; oyunlar ve kayıtlı ayarlar korunur.",
    "v7.0.10: Yeni oyun Profil Yarışması: iki, üç veya dört profil yan yana yarışır. İzleyici çerçeve numarasıyla taraf seçer; sonraki her hediyesi seçtiği kişiye coin değeri kadar puan kazandırır. Ayarlanabilir süre, duraklatma, 30 çerçeve, hediye bildirimleri, kazanan ekranı ve saydam HTTPS widget bulunur. Java veya başka launcher gerekmez.",
    "v7.0.10: Racon Kralı, Yayın Güzeli, Yayın Yakışıklısı ve Etkileşim Bildirimleri için altı işlemeli çerçeve seçeneği eklendi. Profil fotoğrafları orijinal yüksek çözünürlüklü kaynaklardan çözümlenir; küçük fotoğraf büyük olanın üzerine yazılmaz. Kaynakta bulunmayan kalite yapay olarak üretilmez.",
    "v7.0.10: Beğeni sıralaması, Racona Girenler, canlı PK, beğeni şelalesi ve hediye havai fişeği görünümü yenilendi. Yayın Arkadaşları yorum yapanları ve beğenenleri de alır; yoğun yayında kişiler dönüşümlü gösterilir. Hediye kavanozunun taşma hareketi düzenlendi.",
    "v7.0.10: Büyük Gelişmiş Doğal Türkçe motoru ve indirme arayüzü kaldırıldı. Okur ve Ema korunur; eski büyük motor seçimi Okur'a geçirilirken okuma kitlesi ve diğer ayarlar saklanır. Sesli yorumların açık/kapalı kontrolü büyütüldü. Lisanslar, oyun kayıtları, videolar ve özel giriş ayarları korunur; uygulamayı kaldırmanız gerekmez.",
    "v7.0.9: Minecraft oyunları ortak Java ve oyun motorunu bir kez kurup paylaşır; TLauncher gerekmez. Sonraki oyunlar yalnızca oyuna özel paketi indirir. İlk kurulum ortak motoru da içerir. Yeni biçim yalnızca uyumlu launcher'a sunulur; kurulu oyunlar, kayıtlar ve hediye ayarları korunur.",
    "v7.0.9: Video kuyruğu, yeniden bağlanma ve özel giriş videolarının tekrar aralığı düzenlendi. Değişmeyen videolar ve onaylı hediye görselleri özel tarayıcı önbelleğini kullanabilir; canlı olaylar ve ayarlar önbelleğe alınmaz. Performans donanım, internet ve video kodlamasına bağlıdır.",
    "v7.0.9: Sesli Yorumlar için isteğe bağlı küfür filtresi ve seçilebilir başlangıç işareti eklendi. Hayran kulübü mesajdaki FANS rozeti, kulüp seviyesi veya gözlenen Beni Sev girişiyle tanınır; TikTok'un göndermediği üyelik bilgisi tahmin edilmez.",
    "v7.0.9: Racona Girenler widget'ı seçilen hediyenin adetlerini X olarak sıralar. İlk üç kişi özel koltuklarda görünür. Havuz yayın ve uygulama kapandıktan sonra korunur; kullanıcı aranabilir, X artırılıp azaltılabilir ve kişiler silinebilir. Düzenleme sırasında gelen hediyeler kaybolmaz.",
    "v7.0.9: Racon Kralı, Yayın Güzeli ve Yayın Yakışıklısı hediye eşleşmeleri düzeltildi. Canlı PK widget'ı resmî sol/sağ takım puanlarını, büyük skorları ve profilleri gösterir; ikiye iki takım bilgisi gelmezse gruplar tahmin edilmez.",
    "v7.0.9: Yılan oyununda ayarlanabilir daralmayla zemin dıştan içe yok olur; yılanlar güvenli iç alana yönelir, zeminsiz kalanlar düşerek elenir. Duraklatma daralma saatini durdurur; yeni turda zemin yenilenir. Kartopu Savaşı yarışmacıları yayıncıyı hedeflemez veya ona hasar vermez; P bildirimi üst-ortadadır.",
    "v7.0.9: Oyun güncellemesi varsa önce Güncelle gösterilir ve tamamlanmadan Oyna açılmaz. Yeni hediye tasarımlarında kontur 3, üst sıra soldan başlangıç oldu. WhatsApp destek ve TikTok profil bağlantıları eklendi. Mevcut lisans ve özel ayarlar korunur.",
    "v7.0.8: Racon Kralı, Yayın Güzeli ve Yayın Yakışıklısı eklendi. Her widget için ayrı saydam HTTPS yayın bağlantısı ve hediye seçimi bulunur; seçilen hediyeyi en son gönderenin profili görünür.",
    "v7.0.8: Üç yeni widgetta başlık ile kullanıcı adı animasyonlu olarak dönüşümlü gösterilir. Yeni widget duyurusu kapatıldıktan sonra tekrar açılmaz. Viral Benim başlığı büyütüldü ve profilin arkasındaki hediye görseli ortalandı.",
    "v7.0.8: Özel Giriş Videoları bölümü eklendi. Kullanıcı adına özel yüklenen veya HTTPS adresinden eklenen videolar; ilk girişte, yorumda, seçilen hediyede veya etkileşimde oynatılabilir. İlk giriş videosu yayın başına bir kez oynar; takip tetikleyicisi kaldırıldı.",
    "v7.0.8: Özel giriş videosu ancak oynatılmaya başladığında kullanılmış sayılır. Geç açılan yayın kaynağı, kısa bağlantı kesintisi ve kaybolan oynatma onayı için kuyruk ve sınırlı tekrar denemesi eklendi; test oynatımı ilk giriş hakkını tüketmez.",
    "v7.0.8: Sesli Yorumlar ilk ses yüklenirken yorumları bekletir. Geçici ses üretim hatasında sınırlı tekrar denenir, başarısız tek yorum diğerlerini silmez; zaman aşımında kalan ses işi iptal edilir. Kullanıcı adları okunmaz.",
    "v7.0.8: Yalnızca MNG Crowd Control oyun listesinden kaldırıldı. Diğer 15 oyun, kurulu oyun dosyaları, lisanslar, kayıtlı videolar, hediye eşleştirmeleri ve yayın bağlantıları korunur; oyun paketleri bu sürümde değişmedi.",
    "v7.0.7: Sesli Sürüş açılışında aynı paketin iki kez doğrulanması kaldırıldı; gerçek testte oyun ve hediye menüsü 47,8 saniye yerine 20,4 saniyede hazırlandı. Güvenlik kontrolleri korunur; süre donanıma göre değişir.",
    "v7.0.7: Güncelleme açıklamaları Türkçe ve ayrı maddeler halinde gösterilir; indirme yüzdesindeki uzun ondalık sayılar kısaltılır. İndirme türü ve süreleri gizli bağlantı içermeyen yerel tanılama kaydına yazılır.",
    "v7.0.7: PUBG ve Kartopu 7.0.4 oyun paketlerinde sıfırdan kurulumu engelleyen boş Java geçici dosyası/ZIP boyut uyuşmazlığı düzeltildi. Hediye eylemleri, diğer oyunlar, lisanslar, yayın/widget bağlantıları ve kayıtlı ayarlar korunur.",
    "v7.0.6 — Saydam yayın widgetları, altı hareketli Viral Benim kanadı ve düzenlenebilir coin eşikleri; daha okunaklı coin/beğeni sıralamaları ve belirgin cam kavanoz. Minecraft Yılan Oyunu 0.16.0: yakın takip, görünür hız izleri ve büyüme bildirimi, gerçek oyuncu üzerinde eylem laboratuvarı. O savaşı başlatır, Tab yayıncıyı oyuna alır. Dosya doğrulama/indirme sınırlı paralellik kullanır; güncelleme sırasında arka plan medya indirmesi bekler. Kayıtlı ayarlar ve diğer oyunlar korunur.",
    "v7.0.5 — Acil düzeltme: Vak Vak Jump tekrarlanan 100 beğenide ve takipte 50 metre; ayrı geri götürme seçenekleri ve kalıcı kayıt. Sesli Sürüş onaylı 13 hediye, GG/külah 1 saniye, eksik hediye satırlarının yedekli onarımı. Gerekli iki oyun paketi oynamadan önce güncellenir. Launcher açıkken güncelleme kontrolü ve doğrulanmış yedek kurulum yolu eklendi. 7.0.1/7.0.2'de bildirim gelmiyorsa güncel kurulumu bir kez mevcut uygulamanın üzerine çalıştırın; lisanslar ve oyunlar korunur.",
    "v7.0.4 — Steam, Minecraft ve TikMnG (Web) kategorileri düzenlendi. Sesli Sürüş, Gelene Geçene ve Vak Vak Jump Steam bölümünde. Windows kurulum yolu hatası ve güncelleme denetimi düzeltildi. Kurulu oyunlar, lisanslar ve eşleştirmeler korunur; oyun paketleri değişmedi.",
    "v7.0.3 — Güncelleme denetimindeki eksik çalışma zamanı bağımlılığı düzeltildi. Oyunlar, lisanslar ve kayıtlı eşleştirmeler korunur; oyun paketleri yeniden indirilmez.",
    "v7.0.2 — Minecraft Yılan Oyunu ile 16 oyun, yenilenen yayın widgetları, düşük coinlerde animasyonlu kanatlar, saydam ve taşan hediye kavanozu, ayarlanabilir 100 beğeni bildirimi, tekrar olay/ses koruması, tek seferlik yeni oyun duyurusu ve belirgin oyun hazırlık adımları. Oyun güncellemeleri dosya doğrulamasıyla bağımsız indirilir; oyunlar, ayarlar ve hediye eşleştirmeleri korunur.",
    "v7.0.1 — Video ve ses kütüphaneleri ayrıldı. Eklediğim Eylemler sekmesinde hediye eşleştirmeleri, oyun kapsamı ve etkinlik durumu görülebilir. Arka plan indirmeleri açık ön izlemeyi ve aramayı sıfırlamaz. Kayıtlı oyunlar, sesler ve eşleştirmeler korunur.",
    "v7.0.0 — 15 oyunluk yeni kütüphane, büyük özel kapaklar, oyuna özel sayfalar, ortak oyun açılış ekranı, Sesli Sürüş eklentisi, ayrı indirilen 165 video ve 120 ses efekti, arka plan medya indirmesi, ayrı ses paketleri ve yenilenen hediye tasarım aracı. Oyunlar ve kayıtlı ayarlar korunur.",
    "v6.5.17 — Yenilenen TikMnG launcher; oyun ve widget galerileri, tek HTTPS medya bağlantısı, oyuna özel video/hediye eylemleri, 13 yayın widgetı, canlı yayın yeniden bağlanma, bağımsız oyun güncellemeleri ve 10 yerel Türkçe ses stiliyle yayımlandı. Kurulu oyunlar ve kullanıcı ayarları korunur.",
    "v6.5.16 — Minecraft, PUBG ve Minecraft Kartopu Savaşı launcher'a eklendi. İki oyun gömülü Java oyun motoruyla kurulabilir; yayıncı ayarları güncellemelerde korunur. Orbit karşılaşması ayarlanabilir kişi sayısına ulaştığında başlar; beklerken oyuncular yalnızca hediyelerle büyür. Launcher sürüm kontrolü GitHub sürümünü de doğrular.",
    "v6.5.15 — Widget galerisine TikTok kullanıcı adıyla doğrudan bağlanma, bağlantı durumunu görme ve bağlantıyı kesme eklendi. Tüm widgetlar launcher'ın ortak canlı bağlantısını kullanır; otomatik yayıncı bağlantısı yapılmaz. Oyun paketleri değişmedi.",
    "v6.5.14 — Zombie War: her 100 beğenide 5 zombi, takipte 5 zombi; sabit hediye eylemleri, 15 saniye hasar almadan sonra can yenileme ve daha hızlı zombi üretimi. Diğer oyun paketleri değişmedi.",
    "v6.5.13 — Zombie War: güncel TikTok mesaj biçimi düzeltildi. Gerçek beğeni paket adedi sayılır; her izleyicinin her 100 beğenisi yeniden eylemi tetikler. Bütün hediyelerde seri ilerlemesi ve seri bitişi aynı toplamdan sayılır, tekrar bildirimler miktarı katlamaz. Yalnızca Zombie War oyun paketi yenilenir.",
    "v6.5.12 — Zombie War canlı olayları tekilleştirildi: tek hediye yalnızca bir kez uygulanır, tekrar kullanılan TikTok mesaj kimlikleri beğeni sayacını durdurmaz ve her 100 beğeni yeniden 2 zombi çağırır. Gül 2, Nazar Boncuğu 5 zombi; takip 2 zombi ve tek Mishka kuralı kalıcılaştırıldı.",
    "v6.5.11 — Zombie War oyun paketi güncellemesi: 100 beğeni yayın toplamından sayılır; takip ve hediyeler sabit adetlerle çalışır; bölgesel hediye kimlikleri ad eşleşmesiyle kurtarılır. Launcher yalnızca Zombie War paketini yeniden indirir.",
    "v6.5.10 — Zombie War Java HTTP/2 uyumsuzluğu giderildi; çalışan yayın servisinin ikinci kez başlatılması önlendi. Oyun paketlerine sürüm doğrulaması, Süper Lig görsele uygun kalıcı hediyeler, tek tek düşen hediyeli cam kavanoz ve büyük dağınık launcher baloncukları eklendi.",
    "v6.5.9 — Zombie War oturum bağlantısı, Dengesiz Yayıncı denge ayarları, Süper Lig ve yayın widgetları güncellendi.",
    "v6.5.8 — Dengesiz Yayıncı ve TikMnG Zombie War eklendi. Düşüşten sonra sıfırdan başlatma, fiziksel hediye kavanozu, dönen Viral Benim profili, hayvanlı yayın arkadaşları, sıfırdan yayın sayacı ve Orbit arka plan seçimi düzeltmeleri hazırlandı.",
    "v6.5.7 — Pony Katırı paket doğrulaması düzeltildi; ortak arka plan paketi TikTok VS Profil ve Profil Puanlama içinde yeniden görünür hale getirildi.",
    "v6.5.6 — Görünür ve yönlendirmeli Windows kurulumu, güçlendirilmiş oyun paketi doğrulaması, güncellenmiş Süper Lig ve MNG Orbit paketleri eklendi.",
    "v6.5.5 — Modüler kurulum: Launcher yeniden kompakt kart düzenine döndü; oyunlar launcher paketinden ayrıldı ve gerektiğinde tek tek indirilebilir hale geldi. Süper Lig düz şut koridoru ile yeni hediye şablonu, Vak Vak Jump için MNG Frog River güncel kaynağı ve 10 saniyelik bekleme bakışı, TikTok LIVE Studio uyumlu .html localhost widget bağlantıları ve otomatik arka plan paketi eklendi.",
    "v6.5.2 — TikMnG marka geçişi ve Süper Lig penaltı düzeltmesi: Kalecinin iki yanındaki direk içi hedef koridorlarında şutlar düz gider; nişan çizgisi ile top fiziği aynı sonucu verir. Pony Katırı ve MNG Dodge Hunter düzenlemeleri korunurken Vak Vak Jump'ın yeni masaüstü sürümü sonraki güncellemeye ayrıldı.",
    "v6.5.1 — Launcher oyun kartları birbirinden ayrıldı: MNG Pony Life mercan-altın yarış temasına, MNG Duck Hunt ördek simgeli limon-yeşil karnaval temasına kavuştu. Normal ve ajans lisansları için kalıcı arşiv havuzu güçlendirildi; yönetici paneli ve özel veriler güvenli oturum korumasına alındı.",
    "v6.5.0 — İki Yeni Oyun: MNG Pony Life ve MNG Duck Hunt launcher'a eklendi. Pony Life'ta hızlanan atlar için gökkuşağı izi, elle yarış bitirme ve yenilenen lunapark sahnesi; Gelene Geçene'de sıcak hava balonu terminali ve yeni kalıcı canavar dengesi eklendi.",
    "v6.1.2 — Oyun Başlatma Kolaylığı: Canlı yayında olma zorunluluğu kaldırıldı (test ve internetsiz modda dahi doğrudan başlatma), Widget önizleme animasyonları ve iframe bağlantıları güvenceye alındı, UTF-8 BOM otomatik temizleme ve kalıcı hafızalı sıralama sistemi.",
    "v6.1.1 — Canlı Yayın Köprü ve Mod Düzeltmesi (ES Module Hatası Giderildi), TikTok VS Profil Uyumlu 3000 Portlu Kalıcı Widget Sistemi, İlk 3 Kürsülü En Çok Coin Atanlar Liderlik Widget'ı, Yönetici Paneli Gerçek İptal/Silme ve Kaydırmasız Tam Tablo Görünümü.",
    "v6.0.9 — Gelene Geçene Canlı Yayın Köprü ve Başlatma Onarımı: TikTok canlı yayın köprüsü başlatma kontrolü ve port yönetimi güçlendirildi; Unturned mod içi köprü önceliği sağlandı; dinamik köprü sürüm uyumluluğu ve yönetici paneli ses/canlı paket görselleştirmesi tamamlandı.",
    "v6.0.8 — Kalkan 500 HP & Mavi Aura, Flash Körlük Süre Ayarı, Kurtuluş Terminali P Tuşu Güçlendirmesi, Balon Uçuşu Yumuşak Kararma (Fade to Black), Çoklu Yayıncı Ajans Lisansları, WhatsApp İletişim Hattı, Kalıcı Lisans Koruma ve Senkronizasyon Sistemi.",
    "v6.0.7 — Gelene Geçene HD Profil & Gösterişli Zafer Ekranları: Profil avatarları 128x128 anti-aliased HD kesim ve dinamik renklere kavuşturuldu; yayıncı elendiğinde altın taçlı ve neon çerçeveli Katil Ekranı; balon görevi tamamlandığında dev renkli YAYINCI KAZANDI (WINNER) zafer şeridi; TikTok Live Studio için 0.0.0.0/127.0.0.1 uyumlu ve tekrarlı adetli (örn: 2x TikTok) canlı hediye widgetları eklendi; Launcher kart hover efektleri ayrıştırıldı ve manifesto başlığı altın kontürlü şeffaf stile güncellendi.",
    "v6.0.6 — Gelene Geçene Canlı Yayın Etkileşim Onarımı: Yayına bağlandıktan sonra hediye, beğeni ve takip ile canavarların spawn olmasını engelleyen motor zombi döngüsü (ZombieManager) ve JSON deserialization/regex eşleme hatası giderildi; unmapped hediyeler için otomatik canavar yönlendirmesi ve havuzlu beğeni sayacı eklendi.",
    "v6.0.5 — Gelene Geçene Kesin Bağlantı Kontrolü: TikTok köprüsü cevap vermeden oyun açılmaz; temiz kurulumlarda doğru bağımlılık klasörü kullanılır ve ayrıntılı bağlantı günlüğü tutulur.",
    "v6.0.5 — Anlık Canlı Etkileşim: Hediye, beğeni ve takip olaylarının oyuna ulaşmasını engelleyen eski paket algılama sorunu giderildi; yayıncı ayarları güncellemede korunur.",
    "v6.0.5 — Yeni Hediye Tasarımcısı: Üst, sol ve sağ hediye alanları; tam ekran 630 hediyelik katalog; özel alt yazı, renk ve küçük görsel desteği web ve launcher'a birlikte eklendi.",
    "v6.0.5 — Canlı Yayın Widgetları: Gelen Hediye artık tek olayın en yüksek coin rekorunu profil ve hediye görseliyle gösterir; beğeni kürsüsü büyütüldü ve sıkılaştırıldı.",
    "v6.0.2 — Gelene Geçene Canlı Olay Düzeltmesi: Eski mod DLL'lerinin olay kuyruğunu tüketmesi engellendi; hediye, beğeni ve takip olayları güvenli biçimde işleniyor.",
    "v6.0.2 — Ortak 630 Hediyelik Katalog: Gerçek görseller, adlar ve coin değerleri bütün oyunlarda tek kaynaktan sunuluyor.",
    "v6.0.2 — Tasarım ve Widgetlar: Hediye alt yazısı/küçük görsel düzenleme, widget önizleme düzeltmesi ve localhost bağlantıları eklendi.",
    "v6.0.2 — Şövalye Savaşı: Her kılıç darbesi yalnızca tek hedefe vurur ve savaş sesi yenilendi.",
    "v6.0.1 — Gelene Geçene Canlı Olay Onarımı: TikTok'un gerçek hediye kimliği ile yerel katalog kimliği farklı olduğunda Türkçe/İngilizce ad ve görsel dosyası üzerinden güvenli eşleştirme eklendi.",
    "v6.0.1 — Kesintisiz Yayın Bağlantısı: Hediye, beğeni ve takip bağlantısı koptuğunda oyun otomatik yeniden bağlanır; takip olaylarının çift işlenmesi engellendi ve olay kuyruğu korumaya alındı.",
    "v6.0.1 — TikTok Login Kit Hazırlığı: Gizlilik Politikası ve Kullanım Koşulları yayıma hazırlandı; resmî hesap girişi için güvenli OAuth altyapısı hazırlanıyor.",
    "v6.0.0 — Gelene Geçene: Unturned tabanlı yeni hayatta kalma oyunu launcher'a eklendi. Steam kurulumu denetlenir, mod KUR düğmesiyle otomatik yerleştirilir ve OYNA ile başlatılır.",
    "v6.0.0 — Canlı Etkileşim Güvenilirliği: Değiştirilen hediyelerin kimlik eşleşmesi, Türkçe ad eşleşmesi ve kişi bazlı beğeni sayaçları düzeltildi; 100'ü aşan beğeniler artık kaybolmaz.",
    "v6.0.0 — Ortak Yayıncı Hesabı ve Widget Havuzu: Launcher'da hesap ekleme/değiştirme, kalıcı En İyi Hediye widget'ı ve TikTok Live Studio bağlantısı eklendi.",
    "v6.0.0 — 67 Sessiz Video Arka Planı: 19 yeni video sessiz, döngüye uygun biçimde eklendi; MNG Orbit seçicisinde hareketli ön izlemeler gösterilir.",
    "v5.0.5 — Coin → Kütle Ayarları: Orbit'te 1 coin başına kütle ve 1/50/100/500/1000 coin çarpanları kalıcı ayarlara taşındı. Büyük coinli tek hediyeler, aynı coin toplamındaki küçük hediyelerden daha güçlü büyür.",
    "v5.0.5 — Kalıcı Lisans Geçmişi: Lisanslar, aktivasyonlar ve talepler Render kalıcı diskte saklanır; süresi dolan kodlar silinmez, listede geçmişiyle kalır.",
    "v5.0.5 — Şövalye Savaşı Tur Kontrolü: Süre, başlat/duraklat/yeniden başlat, seçilebilir haritalar, savaş sesleri ve En Çok Asker Sahibi OBS widget'ı eklendi.",
    "v5.0.2 — MNG Orbit Alan Büyüklüğü & Koruma Kalkanı: Orbit ayarlarından oyun alanı boyutu ayarlanabilir; yeni katılan oyunculara kalkan ve sekme mekaniği eklendi; P tuşuyla profil silme bilgilendirmesi eklendi. PNG Hediye Tasarımcısı görsel yükleme hatası düzeltildi. Şövalye Savaşı başlangıçta temiz harita ile başlar; Yeni Oyun rozeti Şövalye Savaşı'na devredildi. Yönetici panelinde lisans listesi ve kalan süreler eksiksiz görülebilir.",
    "v5.0.1 — MNG Orbit Açılış Onarımı: Orbit sunucusunun açılmasını engelleyen sözdizimi hatası giderildi; oyun ve hediye kataloğu yeniden sorunsuz başlar.",
    "v5.0.1 — Hediye Tasarım Oluştur: Launcher içindeki PNG tasarım aracı tam hediye kataloğunu gösterir; yatay, soldan dikey ve sağdan dikey düzenler eklendi.",
    "v5.0.1 — Şövalye Turnuvası: Tur galibiyetleri canlı listeye bağlandı ve OBS için ayrı Şövalye Galipleri widget bağlantısı eklendi.",
    "v5.0.0 — Şövalye Savaşı & PNG Hediye Tasarımcısı Dev Güncellemesi: Yeni 'Şövalye Savaşı' strateji oyunu entegre edildi; askerlerin üzerinde canlı profil avatarları; hediye-asker kuralları ve galip sayacı (+/-); Launcher'a 'Hediye Tasarımı (PNG)' motoru eklendi; Admin Paneli'ne Dakika/Saat/Gün/Ay/Yıl özel süre belirleme eklendi; TikTok VS filtre animasyonları tamir edildi; MNG Crowd Control hediye ve arama sistemi eksiksiz yenilendi.",
    "v4.0.6 — MNG Orbit Gelişmiş Tur & Hediye Güncellemesi: Türkiye'ye özel 630 hediyelik tam Türkçe hediye kataloğu entegre edildi; arama motoru güçlendirildi; Yörünge Liderleri bağlantıyı kesin altına hizalandı; Turu Bitir butonu ve patlama ses efektleri eklendi.",
    "v4.0.5 — MNG Orbit Tam Onarım: Bağlantı ve oyun alanı çizim döngüsü hatasız başlatıldı; 48 canlı video arka planı eksiksiz açıldı; özel video/resim yükleme garanti altına alındı.",
    "v4.0.5 — MNG Orbit Devasa Özel Hediye Kartları: Ekranın sağ dikey ortasında dev Çay ve Money Gun kartları; 600+ hediye içerisinden istenen hediye ile değiştirilebilir dinamik eylem sistemi!",
    "v4.0.5 — MNG Crowd Control Temiz UI: Alttaki hediye butonları kaldırıldı; ayarlar menüsünden tüm hediye eylemleri detaylı liste halinde yapılandırılabilir.",
    "v4.0.2 — Launcher Temizleme: OBS Widget Linki butonları launcher kartlarından kaldırıldı; widget linkleri artık oyun içinden kopyalanabilir.",
    "v4.0.2 — Widget'lar Herkese Özel: Her kullanıcı kendi bilgisayarında çalıştırdığında widget bağlantıları yalnızca o kullanıcıya özel olarak çalışır.",
    "v4.0.0 — MNG Orbit Kütle ve Büyüme Devrimi: Gönderilen coin değeriyle tam orantılı ve belirgin kütle artışı; 2x Hızlan Çay ve Herkesi Parçala Money Gun sabit izleyici kartları.",
    "v4.0.0 — Süre Alanı Büyütmesi ve Kalıcı Reklam: @maNgao7tv reklamı ve genişletilmiş süre alanı.",
    "v4.0.0 — Kendi Arka Planını Yükleme: Orbit, TikTok VS ve Crowd Control oyunlarına video ve resim yükleme özelliği.",
    "v4.0.0 — OBS Widget Kusursuz Bağlantı: Profil resmi hatası giderildi, Launcher'a OBS Link Kopyala butonları eklendi.",
    "v4.0.0 — MNG Crowd Control Gelişmiş Can ve Akıllı Saldırı: Engellere can havuzu, takipçi saldırı mekaniği ve canlı HUD eklendi.",
    "v4.0.0 — TikTok VS Siyah-Beyaz ve Işık Efekti: CSS kuralları ve slot efektleri tamir edildi.",
    "v3.5.5 — Yeni Oyun Tanıtımı: Savaş Alanı strateji oyunu launcher ve web sitesine eklendi; izleyiciler hediyeleriyle asker birlikleri üretip canlı yayında savaşacak!",
    "v3.5.5 — Kusursuz Yükleme & Oyna Akışı: YÜKLE butonu bağımsız dahili kurulum motoruyla güçlendirildi; %0-%100 kesintisiz indirme ve anında OYNA geçişi garanti altına alındı.",
    "v3.5.5 — Özgün Kart Işıkları & Ateş Turuncusu Efekti: MNG Crowd Control kartına özel canlı ateş turuncusu hover ve neon parlama eklendi.",
    "v3.5.5 — Web İnteraktif Oyun Demoları: Web sitesinde tüm oyunların bilgileri, dinamik demo alanları ve anlık simülasyonları eklendi.",
    "v3.5.1 — Modüler Oyun Kurulumu: MNG Crowd Control artık harici indirilebilir modüler paket olarak sunulur; kurulum dosyası hafifletildi ve 'KUR / YÜKLE' butonu ile tek tıkla yüklenir.",
    "v3.5.1 — Oyun Kapanış & Yeniden Giriş Onarımı: Oyundan çıkıldığında arka plan sunucusu ve bağlantılar anında temizlenir; butonlar serbest bırakılarak tekrar oyuna giriş pürüzsüz hale getirildi.",
    "v3.5.1 — Profil, İsim & Engel Boyut Ayarları: Ayarlar paneline 'Genel Engel Boyutu' ve 'Profil & İsim Boyutu' sürgüleri eklendi. Geniş ekranlarda bile profil resimleri ve kullanıcı adları devasa ve net ölçeklenebilir.",
    "v3.5.0 — Yeni Oyunumuz: MNG Crowd Control İnteraktif Hayatta Kalma Oyunu yayına alındı!",
    "v3.5.0 — 1v1 Arena Düellosu & Mega Boss: 50 hediye puanında veya Para Tabancası ile en çok hediye atan izleyici dev patron olarak sahaya iner, çevre temizlenir, ekran genişler ve yayıncının hasarı 1.5x katına çıkar!",
    "v3.5.0 — Belirgin Kullanıcı Adları & Hediye Rozetleri: Engel ve bossların üzerinde gönderen kişinin net kullanıcı adı ve hediye puanı gösterilir.",
    "v3.5.0 — Arka Plan Kararma Koruması: Video döngüsü, hata algılama ve görünürlük kurtarıcıları ile arka plan asla kaybolmaz.",
    "v3.5.0 — TikTok VS Yeni Hediye Efektleri: Beyaz Parlama, Siyah-Beyaz ve Neon efektleri hem oyunda hem de OBS widget'larında çalışır.",
    "v3.5.0 — Launcher 4'lü Yan Yana Kart Düzeni: Tüm oyun kartları tek satırda yan yana dizildi, pencere boyutu optimize edildi.",
    "v3.0.0 — MNG Orbit Profesyonel Ayarlar & Özel Kütle: Her hediyeye istenen kütle elle yazılabilir, önerilen kütle butonları eklendi (+150 Gül, +300 Kalp, +500 Buket, +1100 Çay, +1600 Şapka ve Bıyık).",
    "v3.0.0 — MNG Orbit Hediye & Görsel Donması Çözüldü: Buket, Çay, Şapka ve popüler tüm Türkçe hediyelerin PNG eşleşmesi düzeltildi; hediye seçimi asla dondurmaz.",
    "v3.0.0 — MNG Orbit Beğeni & Takip Giriş Kuralları: Takip giriş kütlesi, beğeni giriş barajı (ör. 100 beğeni) ve sonrasında sürekli beğendikçe kütle artışı eksiksiz ayarlanabilir.",
    "v3.0.0 — Haritayı Parçala Güçlendirildi: Harita parçalama tetiklendiğinde arenadaki tüm oyuncular anında parçalanır.",
    "v3.0.0 — MNG Orbit Arka Plan Sorunu Düzeltildi: Arka plan seçiminde 40+ video eşzamanlı oynatma kaldırıldı, GPU kilitlenmesi bitti; arka plan seçimi kusursuz ve kalıcı çalışır.",
    "v3.0.0 — OBS Kazananlar & Sıralama Widget'ı: Kazananlar widget'ı küçük profil avatarları, kullanıcı adı ve X galibiyet sayacıyla en çok kazanandan küçüğe sıralanır.",
    "v3.0.0 — TikTok VS OBS Widget & Profil Puanlama: OBS VS widget altındaki hediye slotları onarıldı; puanlamada eksik/kırık avatarlar için renkli baş harf SVG sistemi ve takipçileri otomatik ekleme devreye alındı.",
    "v2.0.3 - MNG Orbit Hediye Değiştir: Her hediye için tek, sade bir görsel seçme penceresi eklendi. Seçim ve arama oyun akışını dondurmaz.",
    "v2.0.3 - Kaliteli Hediye Görselleri: Hediye küçük resimleri yerel yüksek kaliteli katalogdan hızlı yüklenir ve önbelleğe alınır.",
    "v2.0.3 - Lisans Koruması: Güncelleme kurulurken aktif lisans bilgisi aynı bilgisayarda yedeklenir; lisans ve oyun ayarları korunur.",
    "v2.0.2 — MNG Orbit Hediye Seçimi: Hediye görselleri artık küçük, hızlı ve aranabilir sayfalarla yüklenir; seçim sonrası oyun donmaz veya çökmez.",
    "v2.0.2 — Güncelleme Ekranı: İndirme tamamlandığında TikMnG markalı tam ekran güncelleniyor ekranı ve hareketli ilerleme göstergesi görünür.",
    "v2.0.1 — Otomatik Başlatma Düzeltildi: Launcher açıldığında TikTok VS Profil oyununa otomatik girme sorunu çözüldü, kullanıcı istediği oyunu seçer.",
    "v2.0.1 — MNG Orbit Tüm Hediyeler Aktif: TikTok VS Profil kütüphanesindeki tüm popüler yerel hediyeler entegre edildi, aranabilir ve eksiksiz görünüyor.",
    "v2.0.1 — Anında Ses Tepkisi (0 ms): Yutma ve büyüme sesleri donanımsal 0 ms Web Audio ile anında çalar.",
    "v2.0.0 — Büyük Sürüm: MNG Orbit hediye listesi donması tamamen giderildi, sessiz güncelleme sistemi, kıvılcım rozet sistemi ve web sitesi temizliği.",
    "v2.0.0 — MNG Orbit Hediye Donma Giderildi: Hediye seçim listesi açılırken oyun artık asla donmuyor; görsel sayısı optimize edildi, DOM güncellemesi ertelendi.",
    "v2.0.0 — Sessiz & Temiz Güncelleme: Güncellemeler hiçbir kurulum penceresi açmadan, lisans ve verileriniz korunarak arka planda uygulanır.",
    "v2.0.0 — Kıvılcım Rozeti: Yeni eklenen oyunlar parlak animasyonlu rozet ile gösterilir.",
    "v2.0.0 — Web Sitesi Temizliği: Henüz çıkmayan oyun kartları kaldırıldı; yeni oyun eklendiğinde site güncellenecek.",
    "v1.9.2 — Türkçe Karakter ve Yazı Düzeltmeleri: Tüm oyun içi ve arayüzdeki bozuk Türkçe karakterler tamamen onarıldı.",
    "v1.9.2 — Web Sitesi & Soru/Öneri Sistemi: TikTok & Discord temalı yeni interaktif web portalı ve geri bildirim sistemi eklendi.",
    "v1.9.1 — MNG Orbit Donma Düzeltildi: Ayarlar açılınca oyun artık donmuyor; hediye görselleri sadece seçim açıldığında yükleniyor.",
    "v1.9.1 — Kullanıcı Adı Hatırlama: Bağlan ekranında son kullanıcı adı otomatik dolu geliyor.",
    "v1.9.1 — Oyun Büyük Ekran: Tüm oyunlar artık tam ekran (maximize) açılıyor.",
    "v1.9.1 — WebSocket Kararlılık: Bağlantı koptuğunda baloncuklar kaybolmuyor, yeniden bağlantı daha hızlı.",
    "v1.9.0 — KUR / YÜKLE Butonu: Oyunlar artık isteğe bağlı kurulabilir; mevcut kurulu oyunlara asla dokunmaz.",
    "v1.9.0 — MNG Orbit Ayarları Büyütüldü: Ayarlar paneli tam genişliğe alındı, sürükleme iptal edildi.",
    "v1.9.0 — MNG Orbit Yutma Sesi: Biri içine çekildiğinde 0 ms gecikmeyle anında yutma sesi çalar.",
    "v1.9.0 — MNG Orbit Kazanan Ekranı: Profil fotoğrafı ekranın 2/3'ünü kaplayacak büyüklükte gösterilir.",
    "v1.9.0 — MNG Orbit Kalıcı Kurallar: Takip = 250 kütle, İlk 100 beğeni = 200 kütle girişi, Her 100 beğeni = +150 kütle.",
    "TikTok Profil VS 1.7: OBS VS widget'ına canlı geri sayım ve tur sonu kazanan ekranı eklendi.",
    "MNG Orbit Final: Oyun içi hediye ayarları, çalışan hediye görselleri ve Haritayı Parçala testi eklendi.",
    "MNG Orbit Ayarları: Takip, beğeni ve hediye büyüme değerleri launcher'dan düzenlenebilir.",
    "MNG Orbit: Hediye, beğeni ve takip etkileşimleriyle büyüyen canlı arena oyunu.",
    "Tek Tıkla Bağlan: TikTok kullanıcı adını bir kez kaydet — oyun açıldığında otomatik bağlanır.",
    "Otomatik Yeniden Bağlanma: İnternet koptuğunda uygulama kendiliğinden yayına tekrar bağlanır."
];

function surumKarsilastir(v1, v2) {
    if (!v1) return -1;
    const p1 = String(v1).split(".").map(n => parseInt(n, 10) || 0);
    const p2 = String(v2).split(".").map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
        const n1 = p1[i] || 0;
        const n2 = p2[i] || 0;
        if (n1 > n2) return 1;
        if (n1 < n2) return -1;
    }
    return 0;
}

// Sürüm Kontrolü API'si (Launcher kontrol eder)
app.get("/api/version", (req, res) => {
    res.json({
        latestVersion: EN_GUNCEL_SURUM,
        minVersion: EN_DUSUK_SURUM,
        downloadUrl: SETUP_INDIRME_LINKI,
        webUrl: SETUP_WEB_LINKI,
        changelog: SURUM_NOTLARI
    });
});

// =====================================================================
// MÜÅTERİ LİSANS DOÄRULAMA APİSİ (Launcher Bağlantısı)
// =====================================================================

function promoRegistrationAvailable() {
    if (useGithubLicenseLedger || process.env.RENDER === "true") return shopierStorageAvailable();
    return true;
}

app.get("/api/promo-license", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!promoLicense.enabled || karaListeVeritabani.includes(promoLicense.code)) return res.status(404).json({ available: false });
    if (!promoRegistrationAvailable()) return res.status(503).json({ available: false });
    res.json({ code: promoLicense.code, days: promoLicense.days });
});

const promoRegistrationLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 60,
    legacyHeaders: false,
    standardHeaders: "draft-8",
    skip(req) {
        const { code, deviceId } = req.body || {};
        return typeof code !== "string" || code.trim().toUpperCase() !== promoLicense.code
            || typeof deviceId !== "string" || !promoDeviceId.test(deviceId.trim())
            || Boolean(findLauncherLicense(lisanslarVeritabani, promoLicense.code, deviceId.trim()));
    },
    message: { valid: false, reason: "rate_limited", message: "Çok fazla deneme kaydı açıldı. Daha sonra tekrar deneyin." },
});

app.post("/api/license/verify", promoRegistrationLimit, durableLicenseRoute((req, res) => {
    let { code, deviceId, clientVersion } = req.body;
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;

    // Sürüm kontrolü (Çok eski sürümleri engelle)
    if (clientVersion && surumKarsilastir(clientVersion, EN_DUSUK_SURUM) < 0) {
        return res.json({
            valid: false,
            reason: "update_required",
            latestVersion: EN_GUNCEL_SURUM,
            downloadUrl: SETUP_INDIRME_LINKI,
            changelog: SURUM_NOTLARI,
            message: `âš ï¸ YENİ GÜNCELLEME MEVCUT (v${EN_GUNCEL_SURUM})! Lütfen güncel sürümü indirin.`
        });
    }

    if (typeof code !== "string" || !code.trim() || code.length > 160
        || typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 256) {
        return res.json({
            valid: false,
            reason: "invalid_license",
            message: "Lütfen lisans kodunuzu eksiksiz girin."
        });
    }

    deviceId = deviceId.trim();
    const temizKod = String(code).trim().toUpperCase();

    // Entry credentials must never reach launcher recovery or activation logs.
    if (temizKod.startsWith("MNGA-")) return res.json({ valid: false, reason: "invalid_license", message: "Panel giriş kodu oyun lisansı değildir." });

    // Kara liste kontrolü
    if (karaListeVeritabani.includes(temizKod)) {
        logEkle(temizKod, deviceId, "red_kara_liste", ip);
        return res.json({
            valid: false,
            reason: "revoked",
            message: "Bu lisans kalıcı olarak iptal edilmiştir."
        });
    }

    let lisans = findLauncherLicense(lisanslarVeritabani, temizKod, deviceId);
    if (!lisans && temizKod === promoLicense.code) {
        if (!promoLicense.enabled || !promoDeviceId.test(deviceId)) {
            return res.json({ valid: false, reason: "invalid_license", message: "Deneme lisansı kullanılamıyor." });
        }
        if (!promoRegistrationAvailable()) throw storageUnavailable();
        lisans = createPromoLicense(deviceId);
        lisanslarVeritabani.unshift(lisans);
    }

    // Kendi Kendini Kurtaran Lisans: Eğer sunucu yeniden başladığında lisanslar.json sıfırlandıysa
    // kriptografik olarak imzalanmış geçerli kodları anında otomatik kurtarır!
    if (!lisans && !shopierIndividualCodePattern.test(temizKod) && !promoRecordCode.test(temizKod)) {
        const kriptoBilgi = kodKriptoKontrol(temizKod);
        if (kriptoBilgi && !kriptoBilgi.recordRequired) {
            lisans = {
                id: Date.now() + "_" + Math.random().toString(36).substr(2, 6),
                kod: temizKod,
                tip: kriptoBilgi.tip || "tekil",
                ajans_adi: kriptoBilgi.tip === "ajans" ? (kriptoBilgi.ajans_adi || "Otomatik Kurtarılan Ajans") : null,
                max_cihaz: kriptoBilgi.max_cihaz || 1,
                cihazlar: [],
                sure_birim: kriptoBilgi.birim,
                sure_miktar: kriptoBilgi.miktar,
                durum: "beklemede",
                olusturma_zamani: Date.now(),
                aktivasyon_zamani: null,
                bitis_zamani: null,
                cihaz_kimlik: null,
                notlar: "Kriptografik Doğrulandı"
            };
            lisanslarVeritabani.unshift(lisans);
            dbKaydet();
        }
    }

    if (!lisans) {
        logEkle(temizKod, deviceId, "red_gecersiz", ip);
        return res.json({
            valid: false,
            reason: "invalid_license",
            message: "Geçersiz lisans kodu."
        });
    }

    if (lisans.tip === "ajans" && lisans.engelli_cihazlar?.includes(deviceId)) {
        return res.json({ valid: false, reason: "device_mismatch", message: "Bu cihazın ajans erişimi yönetici tarafından kaldırıldı." });
    }

    sureliDurumGuncelle(lisans);

    if (lisans.durum === "iptal" || lisans.durum === "arsivlendi") {
        logEkle(temizKod, deviceId, "red_iptal", ip);
        return res.json({
            valid: false,
            reason: "revoked",
            message: "Bu lisans iptal edilmiş."
        });
    }

    const publisherError = prepareAgencyPublisher(lisans, deviceId, true);
    if (publisherError) return res.json(publisherError);

    if (lisans.durum === "suresi_doldu") {
        logEkle(temizKod, deviceId, "red_sure_doldu", ip);
        return res.json({
            valid: false,
            reason: "expired",
            message: "Lisansınızın süresi dolmuş."
        });
    }

    if (lisans.tip === "ajans" && !agencyMembers(lisans).some(item => item.cihaz_kimlik === deviceId)
        && agencySummary(lisans, lisanslarVeritabani).bos < 1) {
        logEkle(temizKod, deviceId, "red_ajans_kapasite_dolu", ip);
        return res.json({ valid: false, reason: "agency_limit_reached", message: "Bu ajans lisansının yayıncı kapasitesi dolmuştur." });
    }

    // 1. İLK AKTİVASYON (Süre sadece ilk aktivasyonda başlar!)
    if (lisans.durum === "beklemede") {
        const simdi = Date.now();
        const sureMs = sureMsHesapla({ birim: lisans.sure_birim, miktar: lisans.sure_miktar });
        let bitisZamani = null;

        if (sureMs !== -1) {
            bitisZamani = simdi + sureMs;
        }
        if (lisans.agency_parent_id) bitisZamani = lisans.bitis_zamani;

        lisans.durum = "aktif";
        lisans.aktivasyon_zamani = simdi;
        lisans.bitis_zamani = bitisZamani;
        const token = aktivasyonTokenUret(temizKod, deviceId, bitisZamani, lisans);
        if (lisans.tip === "ajans") {
            touchAgencyMember(lisans, deviceId, true);
        } else {
            lisans.cihaz_kimlik = deviceId;
        }
        if (lisans.tip !== "ajans") lisans.activation_token = token;

        dbKaydet();
        logEkle(temizKod, deviceId, "ilk_aktivasyon", ip);

        const remainingSeconds = bitisZamani ? Math.max(0, Math.floor((bitisZamani - simdi) / 1000)) : -1;
        const isUnlimited = (lisans.sure_birim === "sinirsiz" || lisans.sure_miktar === -1);

        return res.json({
            valid: true,
            expiresAt: bitisZamani,
            activationToken: token,
            remainingDays: isUnlimited ? -1 : Math.ceil(remainingSeconds / 86400),
            remainingSeconds: remainingSeconds,
            isUnlimited: isUnlimited,
            message: "Lisans başarıyla aktifleştirildi."
        });
    }

    // 2. DAHA ÖNCE AKTİF EDİLMİÅ LİSANS
    if (lisans.durum === "aktif") {
        if (lisans.tip === "ajans") {
            const members = agencyMembers(lisans);
            if (!members.some(item => item.cihaz_kimlik === deviceId)) {
                if (agencySummary(lisans, lisanslarVeritabani).bos < 1) {
                    logEkle(temizKod, deviceId, "red_ajans_kapasite_dolu", ip);
                    return res.json({
                        valid: false,
                        reason: "agency_limit_reached",
                        message: "Bu ajans lisansının maksimum yayıncı kapasitesi (" + lisans.max_cihaz + ") dolmuştur."
                    });
                }
                logEkle(temizKod, deviceId, "ajans_yeni_cihaz_baglandi", ip);
            }
            touchAgencyMember(lisans, deviceId, true);
        } else {
            if (!lisans.cihaz_kimlik) {
                lisans.cihaz_kimlik = deviceId;
                lisans.activation_token = aktivasyonTokenUret(temizKod, deviceId, lisans.bitis_zamani);
                dbKaydet();
                logEkle(temizKod, deviceId, "cihaz_baglandi", ip);
            } else if (lisans.cihaz_kimlik !== deviceId) {
                logEkle(temizKod, deviceId, "red_cihaz_uyusmazligi", ip);
                return res.json({
                    valid: false,
                    reason: "device_mismatch",
                    message: "Bu lisans başka bir bilgisayara kayıtlı."
                });
            }
        }
        const simdi = Date.now();
        let remainingSeconds = -1;

        if (lisans.bitis_zamani) {
            const kalanMs = lisans.bitis_zamani - simdi;
            if (kalanMs <= 0) {
                lisans.durum = "suresi_doldu";
                dbKaydet();
                return res.json({
                    valid: false,
                    reason: "expired",
                    message: "Lisansınızın süresi dolmuş."
                });
            }
            remainingSeconds = Math.max(0, Math.floor(kalanMs / 1000));
        }

        logEkle(temizKod, deviceId, "dogrulama", ip);
        const isUnlimited = (lisans.sure_birim === "sinirsiz" || lisans.sure_miktar === -1);
        const token = lisans.tip === "ajans" ? aktivasyonTokenUret(temizKod, deviceId, lisans.bitis_zamani, lisans)
            : (lisans.activation_token || aktivasyonTokenUret(temizKod, deviceId, lisans.bitis_zamani));
        if (lisans.tip !== "ajans") lisans.activation_token = token;
        dbKaydet();

        return res.json({
            valid: true,
            expiresAt: lisans.bitis_zamani,
            activationToken: token,
            remainingDays: isUnlimited ? -1 : Math.ceil(remainingSeconds / 86400),
            remainingSeconds: remainingSeconds,
            isUnlimited: isUnlimited,
            message: "Lisans geçerli."
        });
    }

    return res.json({ valid: false, reason: "invalid_license", message: "Geçersiz lisans kodu." });
}));

app.post("/api/license/check", durableLicenseRoute((req, res) => {
    let { code, deviceId, activationToken, expiresAt, clientVersion } = req.body;

    // Sürüm kontrolü (Çok eski sürümleri engelle)
    if (clientVersion && surumKarsilastir(clientVersion, EN_DUSUK_SURUM) < 0) {
        return res.json({
            valid: false,
            reason: "update_required",
            latestVersion: EN_GUNCEL_SURUM,
            downloadUrl: SETUP_INDIRME_LINKI,
            changelog: SURUM_NOTLARI,
            message: `âš ï¸ YENİ GÜNCELLEME MEVCUT (v${EN_GUNCEL_SURUM})! Lütfen güncel sürümü indirin.`
        });
    }

    if (typeof code !== "string" || !code.trim() || code.length > 160
        || typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 256) {
        return res.json({ valid: false, reason: "invalid_license" });
    }

    deviceId = deviceId.trim();
    const temizKod = String(code).trim().toUpperCase();

    // Entry credentials must never reach launcher recovery or activation logs.
    if (temizKod.startsWith("MNGA-")) return res.json({ valid: false, reason: "invalid_license", message: "Panel giriş kodu oyun lisansı değildir." });

    // Kara liste kontrolü
    if (karaListeVeritabani.includes(temizKod)) {
        return res.json({ valid: false, reason: "revoked", message: "Bu lisans kalıcı olarak iptal edilmiştir." });
    }

    let lisans = findLauncherLicense(lisanslarVeritabani, temizKod, deviceId);

    // Kendi Kendini Onaran / Kurtaran Senkronizasyon:
    // Eğer Render yeniden başladıysa ve lisanslar.json sıfırlandıysa,
    // istemcinin sunduğu aktivasyon tokeni ile bitiş zamanı matematiksel olarak doğrulanır.
    if (!lisans && activationToken && temizKod !== promoLicense.code
        && !shopierIndividualCodePattern.test(temizKod) && !promoRecordCode.test(temizKod)) {
        const tokenGecerli = aktivasyonTokenDogrula(temizKod, deviceId, expiresAt, activationToken);
        if (tokenGecerli) {
            const keyInfo = readAgencyReceipt(activationToken, temizKod, deviceId, expiresAt, ADMIN_SIFRE) || kodKriptoKontrol(temizKod);
            if (keyInfo?.recordRequired) return res.json({ valid: false, reason: "invalid_license", message: "Ajans kaydı yedekten geri yüklenmeli." });
            lisans = {
                id: "restore_" + Date.now(),
                kod: temizKod,
                tip: keyInfo?.tip || "tekil",
                ajans_adi: keyInfo?.ajans_adi || (keyInfo?.tip === "ajans" ? "Otomatik Kurtarılan Ajans" : null),
                max_cihaz: keyInfo?.max_cihaz || 1,
                cihazlar: [],
                ajans_kurtarma: keyInfo?.tip === "ajans",
                sure_birim: keyInfo?.tip === "ajans" ? keyInfo.birim : (expiresAt ? "gun" : "sinirsiz"),
                sure_miktar: keyInfo?.tip === "ajans" ? keyInfo.miktar : (expiresAt ? Math.max(1, Math.ceil((Number(expiresAt) - Date.now()) / 86400000)) : -1),
                durum: (expiresAt && Date.now() > Number(expiresAt)) ? "suresi_doldu" : "aktif",
                olusturma_zamani: Date.now(),
                aktivasyon_zamani: keyInfo?.aktivasyon_zamani || Date.now(),
                bitis_zamani: expiresAt ? Number(expiresAt) : null,
                cihaz_kimlik: deviceId,
                activation_token: activationToken,
                notlar: "Otomatik Kurtarılan Lisans"
            };
            if (lisans.tip === "ajans") touchAgencyMember(lisans, deviceId);
            lisanslarVeritabani.unshift(lisans);
            dbKaydet();
        }
    }

    if (!lisans) return res.json({ valid: false, reason: "invalid_license", message: "Geçersiz lisans kodu." });

    sureliDurumGuncelle(lisans);

    if (lisans.durum === "iptal" || lisans.durum === "arsivlendi") return res.json({ valid: false, reason: "revoked", message: "Bu lisansın erişimi kapatılmış." });
    if (lisans.tip === "ajans") {
        if (lisans.engelli_cihazlar?.includes(deviceId)) {
            return res.json({ valid: false, reason: "device_mismatch", message: "Bu cihazın ajans erişimi kaldırıldı." });
        }
        const registered = agencyMembers(lisans).some(item => item.cihaz_kimlik === deviceId);
        // A recovered agency can restore other previously signed members, within its seat limit.
        if (!registered && lisans.ajans_kurtarma
            && aktivasyonTokenDogrula(temizKod, deviceId, lisans.bitis_zamani, activationToken)
            && agencySummary(lisans, lisanslarVeritabani).bos > 0) {
            touchAgencyMember(lisans, deviceId);
            dbKaydet();
        } else if (!registered) {
            return res.json({ valid: false, reason: "device_mismatch", message: "Bu cihaz ajans lisansına kayıtlı değil. Lisans koduyla giriş yapın." });
        }
    } else if (lisans.cihaz_kimlik && lisans.cihaz_kimlik !== deviceId) {
        return res.json({ valid: false, reason: "device_mismatch", message: "Bu lisans başka bir bilgisayara kayıtlı." });
    }

    const publisherError = prepareAgencyPublisher(lisans, deviceId, false);
    if (publisherError) return res.json(publisherError);

    if (lisans.durum === "suresi_doldu") return res.json({ valid: false, reason: "expired", message: "Lisansınızın süresi dolmuş." });

    if (lisans.durum === "aktif") {
        const simdi = Date.now();
        let remainingSeconds = -1;

        if (lisans.bitis_zamani) {
            const kalanMs = lisans.bitis_zamani - simdi;
            if (kalanMs <= 0) {
                lisans.durum = "suresi_doldu";
                dbKaydet();
                return res.json({ valid: false, reason: "expired", message: "Lisansınızın süresi dolmuş." });
            }
            remainingSeconds = Math.max(0, Math.floor(kalanMs / 1000));
        }

        const isUnlimited = (lisans.sure_birim === "sinirsiz" || lisans.sure_miktar === -1);
        const token = lisans.tip === "ajans" ? aktivasyonTokenUret(temizKod, deviceId, lisans.bitis_zamani, lisans)
            : (lisans.activation_token || aktivasyonTokenUret(temizKod, deviceId, lisans.bitis_zamani));
        if (lisans.tip === "ajans") {
            touchAgencyMember(lisans, deviceId);
            dbKaydet();
        }

        return res.json({
            valid: true,
            expiresAt: lisans.bitis_zamani,
            activationToken: token,
            remainingDays: isUnlimited ? -1 : Math.ceil(remainingSeconds / 86400),
            remainingSeconds: remainingSeconds,
            isUnlimited: isUnlimited
        });
    }

    return res.json({ valid: false, reason: "invalid_license", message: "Lisans aktif değil." });
}));

// =====================================================================
// WEB SİTESİ LİSANS TALEP APİSİ
// =====================================================================

app.post(["/api/talep-gonder", "/api/talep"], (req, res) => {
    const { ad, tiktok_kullanici, iletisim, mesaj, tur, konu } = req.body;
    if (typeof ad !== "string" || !ad.trim() || ad.length > 120
        || typeof iletisim !== "string" || !iletisim.trim() || iletisim.length > 240
        || [tiktok_kullanici, mesaj, konu, tur].some(value => value !== undefined && typeof value !== "string")
        || (mesaj || "").length > 5000 || (konu || "").length > 240) {
        return res.status(400).json({ error: "Lütfen adınızı ve iletişim bilginizi girin." });
    }

    const yeniTalep = {
        id: Date.now() + "_" + Math.random().toString(36).substr(2, 5),
        tur: tur === "öneri" ? "oneri" : (tur || "lisans"), // lisans | soru | oneri | hata
        konu: (konu || "").trim(),
        ad: ad.trim(),
        tiktok_kullanici: (tiktok_kullanici || "").trim(),
        iletisim: iletisim.trim(),
        mesaj: (mesaj || "").trim(),
        tarih: Date.now(),
        durum: "bekliyor" // bekliyor | onaylandi
    };

    taleplerVeritabani.unshift(yeniTalep);
    talepKaydet();

    const cevapMesaji = yeniTalep.tur === "oneri"
        ? "Harika öneriniz için çok teşekkür ederiz! Yönetim ekibimiz önerinizi inceleyecek."
        : yeniTalep.tur === "soru"
        ? "Sorunuz başarıyla iletildi! En kısa sürede sizinle iletişime geçilecektir."
        : "Talebiniz yöneticiye iletildi! En kısa sürede sizinle iletişime geçilecektir.";

    res.json({ basarili: true, success: true, mesaj: cevapMesaji, message: cevapMesaji });
});

// =====================================================================
// DOSYA İNDİRME ENDPOINTLERİ
// =====================================================================

registerInstallerDownloads(app, resolveLatestInstaller);

app.get("/download/portable", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, PORTABLE_INDIRME_LINKI);
});

app.get("/download/backgrounds.zip", (req, res) => {
    const hariciLink = String(process.env.BACKGROUND_DOWNLOAD_URL || VARSAYILAN_PAKET_LINKLERI.BACKGROUNDS).trim();
    if (hariciLink) return res.redirect(hariciLink);
    const paket = path.join(DOWNLOADS_DIR, "backgrounds-v6.5.5.zip");
    if (fs.existsSync(paket)) return res.download(paket, "TikMnG-Arka-Planlar-6.5.5.zip");
    res.status(404).json({ error: "Arka plan paketi henüz yüklenmedi." });
});

app.get("/download/game/:gameZip", (req, res) => {
    const dosya = req.params.gameZip;
    if (!/^[a-z0-9-]+\.zip$/i.test(dosya)) return res.status(400).json({ error: "Geçersiz paket adı." });
    if (isWithdrawnGame(dosya.slice(0, -4).toLowerCase())) {
        return res.status(410).json({ error: "Bu oyun kütüphaneden kaldırıldı." });
    }
    const oyunAdi = dosya.replace(/\.zip$/i, "").toUpperCase().replace(/-/g, "_");
    const hariciLink = String(process.env[`GAME_DOWNLOAD_${oyunAdi}_URL`] || VARSAYILAN_PAKET_LINKLERI[oyunAdi] || "").trim();
    if (hariciLink) return res.redirect(hariciLink);
    const zipYolu = path.join(DOWNLOADS_DIR, "games", dosya);
    if (fs.existsSync(zipYolu)) {
        return res.download(zipYolu);
    }
    const altYolu = path.join(DOWNLOADS_DIR, dosya);
    if (fs.existsSync(altYolu)) {
        return res.download(altYolu);
    }
    const rootZip = path.join(__dirname, dosya);
    if (fs.existsSync(rootZip)) {
        return res.download(rootZip);
    }
    res.status(404).json({ error: "Oyun paketi bulunamadı: " + dosya });
});

// =====================================================================
// ADMİN APİLERİ
// =====================================================================

const adminGirisSiniri = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: "Çok fazla hatalı giriş yapıldı. 15 dakika sonra tekrar deneyin." }
});

function guvenliEsit(a, b) {
    const left = Buffer.from(String(a || ""), "utf8");
    const right = Buffer.from(String(b || ""), "utf8");
    return left.length === right.length && crypto.timingSafeEqual(left, right);
}

app.post("/api/admin/giris", adminGirisSiniri, (req, res) => {
    const { sifre } = req.body;
    if (ADMIN_SIFRE.length < 16) return res.status(503).json({ error: "Yönetici girişi sunucuda yapılandırılmamış" });
    if (!guvenliEsit(sifre, ADMIN_SIFRE)) return res.status(403).json({ error: "Yanlış şifre" });

    const token = crypto.randomBytes(32).toString("base64url");
    adminOturumlari.set(token, Date.now() + ADMIN_OTURUM_SURESI_MS);
    adminCookieAyarla(req, res, token, Math.floor(ADMIN_OTURUM_SURESI_MS / 1000));
    res.json({ ok: true, expiresIn: ADMIN_OTURUM_SURESI_MS });
});

app.get("/api/admin/oturum", adminKontrol, (req, res) => {
    res.json({ ok: true });
});

app.post("/api/admin/cikis", (req, res) => {
    const token = cookieDegeri(req, "mng_admin_session");
    if (token) adminOturumlari.delete(token);
    adminCookieAyarla(req, res, "", 0);
    res.json({ ok: true });
});

// Yeni Lisans Oluştur (1 dk, 10 dk, 20 dk, 1 gün, 3 gün, 7 gün, 30 gün, sınırsız)
app.post("/api/admin/lisans-olustur", adminKontrol, durableLicenseRoute((req, res) => {
    const { sure_birim, sure_miktar, notlar, ad } = req.body;
    // sure_birim: "dakika" | "gun" | "sinirsiz"
    // sure_miktar: number (örn 1, 10, 20, 1, 3, 7, 30, -1)

    const birim = sure_birim || "gun";
    const miktar = Number(sure_miktar);

    if (!validAgencyDuration(birim, miktar)) {
        return res.status(400).json({ error: "Geçersiz süre miktarı!" });
    }
    if ((ad !== undefined && (typeof ad !== "string" || ad.trim().length > 80))
        || (notlar !== undefined && (typeof notlar !== "string" || notlar.length > 1000))) {
        return res.status(400).json({ error: "İsim en fazla 80, not en fazla 1000 karakter olabilir." });
    }

    const sureObj = { birim, miktar: birim === "sinirsiz" ? -1 : miktar };

    let kod;
    let deneme = 0;
    while (deneme < 30) {
        const aday = lisansKoduUret(sureObj);
        if (!lisanslarVeritabani.some(l => l.kod === aday)) {
            kod = aday;
            break;
        }
        deneme++;
    }
    if (!kod) {
        return res.status(503).json({ error: "Benzersiz lisans kodu oluşturulamadı. Lütfen tekrar deneyin." });
    }

    const simdi = Date.now();
    const sureMs = sureMsHesapla(sureObj);
    const bitisZamani = sureMs === -1 ? null : simdi + sureMs;

    const yeniLisans = {
        id: Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        kod: kod,
        sure_birim: birim,
        sure_miktar: sureObj.miktar,
        durum: "beklemede",
        olusturma_zamani: simdi,
        aktivasyon_zamani: null,
        bitis_zamani: null,
        cihaz_kimlik: null,
        musteri_adi: (ad || "").trim(),
        notlar: (notlar || "").trim()
    };

    lisanslarVeritabani.unshift(yeniLisans);
    dbKaydet();

    let sureEtiketi = "";
    if (birim === "sinirsiz") sureEtiketi = "Sınırsız";
    else if (birim === "dakika") sureEtiketi = `${miktar} Dakikalık`;
    else sureEtiketi = `${miktar} Günlük`;

    res.json({
        kod,
        durum: "beklemede",
        sure_etiketi: sureEtiketi,
        mesaj: `${sureEtiketi} lisans oluşturuldu: ${kod}`
    });
}));

// Ajans Lisansı Oluştur (Çoklu Yayıncı)
app.post("/api/admin/ajans-lisansi-olustur", adminKontrol, durableLicenseRoute((req, res) => {
    res.set("Cache-Control", "no-store");
    const { ajans_adi, max_yayinci, sure_birim, sure_miktar, notlar, panel_lisansi } = req.body;
    const birim = sure_birim || "gun";
    const miktar = Number(sure_miktar);
    const maxYayinci = Number(max_yayinci);
    const ajansAdi = typeof ajans_adi === "string" ? ajans_adi.trim() : "";

    if (!ajansAdi || ajansAdi.length > 80 || !agencySlug(ajansAdi)) {
        return res.status(400).json({ error: "Ajans adı 1–80 karakter olmalı ve en az bir harf veya rakam içermeli." });
    }
    if (!validCapacity(max_yayinci)) {
        return res.status(400).json({ error: "Yayıncı kapasitesi 1–1000 arasında tam sayı olmalı." });
    }
    if (!validAgencyDuration(birim, miktar)) {
        return res.status(400).json({ error: "Geçerli bir lisans süresi seçin." });
    }
    if (notlar !== undefined && (typeof notlar !== "string" || notlar.length > 1000)) {
        return res.status(400).json({ error: "Not en fazla 1000 karakter olabilir." });
    }

    const sureObj = { birim, miktar: birim === "sinirsiz" ? -1 : miktar };
    let kod;
    do { kod = createAgencyKey(ajansAdi, ADMIN_SIFRE); }
    while (lisanslarVeritabani.some(license => license.kod === kod));
    const simdi = Date.now();
    const panelKodu = panel_lisansi === true ? createAgencyEntryCode() : null;

    const yeniLisans = {
        id: Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        kod: kod,
        tip: "ajans",
        ajans_adi: ajansAdi,
        max_cihaz: maxYayinci,
        cihazlar: [],
        yayinci_kayitlari: [],
        engelli_cihazlar: [],
        sure_birim: birim,
        sure_miktar: sureObj.miktar,
        durum: panelKodu ? "aktif" : "beklemede",
        olusturma_zamani: simdi,
        aktivasyon_zamani: panelKodu ? simdi : null,
        bitis_zamani: panelKodu && birim !== "sinirsiz" ? simdi + sureMsHesapla(sureObj) : null,
        cihaz_kimlik: null,
        notlar: (notlar || "").trim(),
        ...(panelKodu ? { agency_portal_access: agencyEntryAccess(panelKodu, simdi) } : {})
    };

    lisanslarVeritabani.unshift(yeniLisans);
    dbKaydet();

    let sureEtiketi = "";
    if (birim === "sinirsiz") sureEtiketi = "Sınırsız";
    else if (birim === "dakika") sureEtiketi = miktar + " Dakikalık";
    else sureEtiketi = miktar + " Günlük";

    res.json({
        kod,
        ...(panelKodu ? { panel_kodu: panelKodu } : {}),
        durum: yeniLisans.durum,
        sure_etiketi: sureEtiketi,
        max_yayinci: maxYayinci,
        ajans_adi: yeniLisans.ajans_adi,
        mesaj: (ajans_adi || "Ajans") + " için " + maxYayinci + " kişilik " + sureEtiketi + " ajans lisansı oluşturuldu: " + kod
    });
}));

// Lisansları Senkronize Et / Yedekten Geri Yükle
app.post("/api/admin/lisanslar-senkronize", adminKontrol, durableLicenseRoute((req, res) => {
    const { lisanslar } = req.body;
    if (!Array.isArray(lisanslar)) return res.status(400).json({ error: "Geçersiz lisans verisi!" });
    if (lisanslar.some(l => !l || typeof l.kod !== "string" || l.kod.length > 160
        || (l.tip === "ajans" && !validCapacity(l.max_cihaz)))) {
        return res.status(400).json({ error: "Yedek dosyasında geçersiz lisans veya ajans kapasitesi var." });
    }
    const birlesik = lisanslarVeritabani.slice();
    const kodIndeksleri = new Map();
    birlesik.forEach((l, index) => {
        if (!kodIndeksleri.has(l.kod)) kodIndeksleri.set(l.kod, index);
    });
    let eklenen = 0;
    for (const gelen of lisanslar) {
        if (!gelen.kod) continue;
        const mevcutIndex = kodIndeksleri.get(gelen.kod);
        if (mevcutIndex === undefined) {
            kodIndeksleri.set(gelen.kod, birlesik.length);
            birlesik.push(gelen);
            eklenen++;
        } else {
            const mevcut = birlesik[mevcutIndex];
            if (gelen.notlar && !mevcut.notlar && mevcut.durum !== "arsivlendi") {
                birlesik[mevcutIndex] = { ...mevcut, notlar: gelen.notlar };
            }
        }
    }
    // Pending child codes reserve seats alongside legacy direct devices. Validate the
    // entire proposed merge before replacing records or filling existing notes.
    const ayrilanKoltuklar = new Map();
    for (const l of birlesik) {
        if (typeof l.agency_parent_id === "string" && l.agency_parent_id.trim()
            && !["iptal", "arsivlendi"].includes(l.durum)) {
            ayrilanKoltuklar.set(l.agency_parent_id, (ayrilanKoltuklar.get(l.agency_parent_id) || 0) + 1);
        }
    }
    if (birlesik.some(l => l.tip === "ajans" && (!validCapacity(l.max_cihaz)
        || agencyMembers(l).length + (ayrilanKoltuklar.get(l.id) || 0) > Number(l.max_cihaz)))) {
        return res.status(400).json({ error: "Yedek dosyasında geçersiz lisans veya ajans kapasitesi var." });
    }
    lisanslarVeritabani = birlesik;
    dbKaydet();
    res.json({ basarili: true, eklenen, toplam: lisanslarVeritabani.length });
}));

app.get("/api/admin/lisanslar", adminKontrol, durableLicenseRoute((req, res) => {
    lisanslarVeritabani.forEach(l => sureliDurumGuncelle(l));
    res.setHeader("Cache-Control", "no-store");
    res.json(lisanslarVeritabani.map(l => l.tip === "ajans" ? { ...l, kullanim: agencySummary(l, lisanslarVeritabani) } : l));
}));

function ajansBul(req, res) {
    const license = lisanslarVeritabani.find(l => l.kod === req.params.kod.toUpperCase());
    if (!license || license.tip !== "ajans") {
        res.status(404).json({ error: "Ajans lisansı bulunamadı." });
        return null;
    }
    if (req.method !== "GET") assertLicenseEditable(license);
    return license;
}

function ajansDetayi(license) {
    const members = agencyMembers(license).map(member => {
        const history = aktivasyonLogVeritabani.filter(log => log.lisans_kod === license.kod
            && log.cihaz_kimlik === member.cihaz_kimlik
            && ["ilk_aktivasyon", "ajans_yeni_cihaz_baglandi", "dogrulama"].includes(log.islem));
        return { ...member,
            ilk_giris: history.length ? Math.min(member.ilk_giris || Infinity, ...history.map(log => log.zaman)) : member.ilk_giris,
            son_kontrol: Math.max(member.son_kontrol || 0, ...history.map(log => log.zaman)) || null
        };
    });
    return { kod: license.kod, ajans_adi: license.ajans_adi, ...agencySummary(license, lisanslarVeritabani),
        panel_erisim_var: license.agency_portal_access?.version === 1 && Boolean(license.agency_portal_access.hash),
        yayincilar: members, engelli_cihazlar: license.engelli_cihazlar || [],
        panel_yayincilari: lisanslarVeritabani.filter(item => item.agency_parent_id === license.id).map(item => ({
            ad: item.musteri_adi, durum: item.durum, ilk_giris: item.aktivasyon_zamani,
            erisim_duraklatildi: item.agency_paused === true
        })) };
}

app.get("/api/admin/ajans/:kod", adminKontrol, (req, res) => {
    const license = ajansBul(req, res);
    if (!license) return;
    res.setHeader("Cache-Control", "no-store");
    res.json(ajansDetayi(license));
});

app.post("/api/admin/ajans/:kod/kapasite", adminKontrol, durableLicenseRoute((req, res) => {
    const license = ajansBul(req, res);
    if (!license) return;
    const capacity = Number(req.body.max_yayinci);
    if (!validCapacity(req.body.max_yayinci)) return res.status(400).json({ error: "Kapasite 1–1000 arasında tam sayı olmalı." });
    if (capacity < agencySummary(license, lisanslarVeritabani).kullanilan) {
        return res.status(409).json({ error: "Kapasite kayıtlı yayıncı sayısından az olamaz. Önce ilgili cihazların erişimini kaldırın." });
    }
    license.max_cihaz = capacity;
    if (license.aktivasyon_zamani) license.cihaz_kimlik = `Ajans (${agencyMembers(license).length}/${capacity})`;
    dbKaydet();
    logEkle(license.kod, null, "ajans_kapasite_" + capacity, req.ip);
    res.json(ajansDetayi(license));
}));

app.post("/api/admin/ajans/:kod/yayinci", adminKontrol, durableLicenseRoute((req, res) => {
    const license = ajansBul(req, res);
    if (!license) return;
    const { deviceId, ad } = req.body;
    if (typeof ad !== "string" || ad.trim().length > 80) return res.status(400).json({ error: "Yayıncı adı en fazla 80 karakter olabilir." });
    const members = agencyMembers(license);
    const member = members.find(item => item.cihaz_kimlik === deviceId);
    if (!member) return res.status(404).json({ error: "Yayıncı kaydı bulunamadı." });
    member.ad = ad.trim();
    license.yayinci_kayitlari = members;
    dbKaydet();
    res.json(ajansDetayi(license));
}));

app.post("/api/admin/ajans/:kod/erisim", adminKontrol, durableLicenseRoute((req, res) => {
    const license = ajansBul(req, res);
    if (!license) return;
    const { deviceId, engelli } = req.body;
    if (typeof deviceId !== "string" || !deviceId || deviceId.length > 256 || typeof engelli !== "boolean") {
        return res.status(400).json({ error: "Geçersiz cihaz işlemi." });
    }
    const members = agencyMembers(license);
    const blocked = new Set(license.engelli_cihazlar || []);
    if (engelli) {
        if (!members.some(item => item.cihaz_kimlik === deviceId)) return res.status(404).json({ error: "Yayıncı kaydı bulunamadı." });
        blocked.add(deviceId);
        license.yayinci_kayitlari = members.filter(item => item.cihaz_kimlik !== deviceId);
        license.cihazlar = license.yayinci_kayitlari.map(item => item.cihaz_kimlik);
    } else {
        blocked.delete(deviceId);
    }
    license.engelli_cihazlar = [...blocked];
    if (license.aktivasyon_zamani) license.cihaz_kimlik = `Ajans (${agencyMembers(license).length}/${license.max_cihaz})`;
    dbKaydet();
    logEkle(license.kod, deviceId, engelli ? "ajans_erisim_kaldirildi" : "ajans_engel_kaldirildi", req.ip);
    res.json(ajansDetayi(license));
}));

app.post(["/api/admin/lisans/:kod/iptal", "/api/admin/lisans-iptal/:kod"], adminKontrol, durableLicenseRoute((req, res) => {
    const kod = req.params.kod.toUpperCase();
    const lisans = lisanslarVeritabani.find(l => l.kod === kod);
    if (!lisans) return res.status(404).json({ error: "Lisans bulunamadı." });
    assertLicenseEditable(lisans);

    lisans.durum = "iptal";
    delete lisans.agency_paused;
    if (lisans.tip === "ajans") lisans.agency_session_version = (Number(lisans.agency_session_version) || 0) + 1;
    if (!karaListeVeritabani.includes(kod)) {
        karaListeVeritabani.push(kod);
        karaListeKaydet();
    }
    dbKaydet();
    res.json({ mesaj: "Lisans iptal edildi." });
}));

app.post(["/api/admin/lisans/:kod/aktif-et", "/api/admin/lisans-aktif/:kod"], adminKontrol, durableLicenseRoute((req, res) => {
    const kod = req.params.kod.toUpperCase();
    const lisans = lisanslarVeritabani.find(l => l.kod === kod);
    if (!lisans) return res.status(404).json({ error: "Lisans bulunamadı." });
    assertLicenseEditable(lisans);

    if (lisans.agency_parent_id && lisans.durum === "iptal") {
        const parent = lisanslarVeritabani.find(l => l.id === lisans.agency_parent_id && l.tip === "ajans");
        if (!parent || !validCapacity(parent.max_cihaz) || agencySummary(parent, lisanslarVeritabani).bos < 1) {
            return res.status(409).json({ error: "Ajans yayıncı kapasitesi dolu veya ajans kaydı geçersiz." });
        }
    }

    karaListeVeritabani = karaListeVeritabani.filter(k => k !== kod);
    karaListeKaydet();

    if (lisans.aktivasyon_zamani) {
        if (lisans.sure_birim === "sinirsiz" || (lisans.bitis_zamani && Date.now() < lisans.bitis_zamani)) {
            lisans.durum = "aktif";
        } else {
            lisans.durum = "suresi_doldu";
        }
    } else {
        lisans.durum = "beklemede";
    }

    dbKaydet();
    res.json({ mesaj: "Lisans tekrar aktif edildi.", durum: lisans.durum });
}));

app.post("/api/admin/lisans/:kod/duzenle", adminKontrol, durableLicenseRoute((req, res) => {
    const index = lisanslarVeritabani.findIndex(l => l.kod === req.params.kod.toUpperCase());
    if (index === -1) return res.status(404).json({ error: "Lisans bulunamadı." });
    const updated = editLicense(lisanslarVeritabani[index], req.body);
    lisanslarVeritabani[index] = updated;
    dbKaydet();
    logEkle(updated.kod, null, req.body.sure ? "lisans_sure_" + req.body.sure.islem : "lisans_bilgi_duzenlendi", req.ip);
    res.json({ basarili: true, lisans: updated });
}));

app.post("/api/admin/lisans/:kod/yenile", adminKontrol, durableLicenseRoute((req, res) => {
    const index = lisanslarVeritabani.findIndex(l => l.kod === req.params.kod.toUpperCase());
    if (index === -1) return res.status(404).json({ error: "Lisans bulunamadı." });
    const updated = renewLicense(lisanslarVeritabani[index]);
    lisanslarVeritabani[index] = updated;
    dbKaydet();
    logEkle(updated.kod, null, "lisans_yenilendi", req.ip);
    res.json({ basarili: true, lisans: updated });
}));

app.delete("/api/admin/lisans/:kod", adminKontrol, durableLicenseRoute((req, res) => {
    const kod = req.params.kod.toUpperCase();
    const lisans = lisanslarVeritabani.find(l => l.kod === kod);
    if (!lisans) return res.status(404).json({ error: "Lisans bulunamadı." });

    lisans.durum = "arsivlendi";
    if (lisans.tip === "ajans") lisans.agency_session_version = (Number(lisans.agency_session_version) || 0) + 1;
    lisans.arsivlenme_zamani = Date.now();
    if (!karaListeVeritabani.includes(kod)) {
        karaListeVeritabani.push(kod);
        karaListeKaydet();
    }
    dbKaydet();
    logEkle(kod, null, "lisans_kalici_silindi", req.ip);
    res.json({ mesaj: "Lisans listeden kaldırıldı ve erişimi kalıcı olarak kapatıldı.", durum: lisans.durum });
}));

// Gelen Talepleri Listele
app.get("/api/admin/talepler", adminKontrol, (req, res) => {
    res.json(taleplerVeritabani);
});

app.delete("/api/admin/talep/:id", adminKontrol, (req, res) => {
    const id = req.params.id;
    taleplerVeritabani = taleplerVeritabani.filter(t => t.id !== id);
    talepKaydet();
    res.json({ mesaj: "Talep silindi." });
});

app.get("/api/admin/istatistikler", adminKontrol, durableLicenseRoute((req, res) => {
    lisanslarVeritabani.forEach(l => sureliDurumGuncelle(l));
    const toplam = lisanslarVeritabani.filter(l => l.durum !== "arsivlendi").length;
    const aktif = lisanslarVeritabani.filter(l => l.durum === "aktif").length;
    const beklemede = lisanslarVeritabani.filter(l => l.durum === "beklemede").length;
    const iptal = lisanslarVeritabani.filter(l => l.durum === "iptal").length;
    const doldu = lisanslarVeritabani.filter(l => l.durum === "suresi_doldu").length;
    const bekleyenTalep = taleplerVeritabani.length;
    res.json({ toplam, aktif, beklemede, iptal, doldu, bekleyenTalep });
}));

app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: Date.now() });
});

app.get('/api/admin/http-traffic', adminKontrol, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(httpTraffic.snapshot(req.query.hours));
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status || 500;
    res.status(status).json({ error: error.publicMessage ? error.message : status === 503
        ? (req.method === "GET" ? "Lisans kayıtları şu an okunamadı. Listeyi yenileyin."
            : "Lisans kaydı doğrulanamadı. Tekrar oluşturmadan önce listeyi yenileyin.")
        : status === 413 ? "Yedek dosyası çok büyük. En fazla 8 MB yükleyebilirsiniz."
        : status === 400 ? "Gönderilen veri okunamadı." : "Sunucu işlemi tamamlayamadı." });
});

// =====================================================================
// CANLI TUTMA BOTU (Render 7/24 Uyanık Tutucu - KeepAlive Bot)
// =====================================================================
const CANLI_URL = "https://mng-license-server1.onrender.com/";

function pingBot() {
    try {
        const lib = CANLI_URL.startsWith("https") ? https : http;
        lib.get(CANLI_URL, (res) => {
            // Sunucu uyanık tutuldu
        }).on("error", () => {});
    } catch {}
}

// Her 10 dakikada bir istek atarak Render'ı asla uyutmaz
setInterval(pingBot, 10 * 60 * 1000);

// Sunucuyu Başlat
const webServer = app.listen(PORT, process.env.HOST || "0.0.0.0", () => {
    console.log("");
    console.log("==================================================");
    console.log("  TikMnG — Web Sitesi & Lisans Sunucusu");
    console.log(`  Web Portalı : http://localhost:${PORT}`);
    console.log(`  Admin Paneli : http://localhost:${PORT}/admin`);
    console.log(`  İndirme Linki: http://localhost:${PORT}/download/setup`);
    console.log("==================================================");
    console.log("");
});
overlayRelay?.attach(webServer);

