import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import { once } from "node:events";
import { WebSocket } from "ws";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { agencySlug, createAgencyKey, parseAgencyKey, validCapacity, agencySummary } from "../agency-licenses.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const secret = crypto.randomBytes(32).toString("hex");
const temporaryDirectories = new Set();
test('ID-less legacy agency summaries do not count unrelated individual licenses as reserved seats', () => {
    const legacy={tip:'ajans',max_cihaz:1,cihazlar:['legacy-device']};
    assert.deepEqual(agencySummary(legacy,[legacy,{kod:'UNRELATED',durum:'beklemede'}]),{kullanilan:1,kapasite:1,bos:0});
});
after(() => {
    for (const dir of temporaryDirectories) {
        if (dir.startsWith(path.join(os.tmpdir(), "tikmng-agency-test-"))) fs.rmSync(dir, { recursive: true, force: true });
    }
});

async function fixture(t, initial = [], directory, nodeArgs = []) {
    const dir = directory || fs.mkdtempSync(path.join(os.tmpdir(), "tikmng-agency-test-"));
    temporaryDirectories.add(dir);
    if (!directory) {
        for (const name of ["lisanslar", "lisanslar_backup", "aktivasyon_log", "talepler", "kara_liste"]) {
            fs.writeFileSync(path.join(dir, name + ".json"), JSON.stringify(name.startsWith("lisanslar") ? initial : []));
        }
    }
    const port = await new Promise(resolve => {
        const probe = net.createServer().listen(0, "127.0.0.1", () => {
            const port = probe.address().port;
            probe.close(() => resolve(port));
        });
    });
    const env = { ...process.env, PORT: String(port), HOST: "127.0.0.1", ADMIN_SIFRE: secret, MNG_DATA_DIR: dir };
    for (const name of ["GITHUB_TOKEN", "GITHUB_LICENSE_TOKEN", "GITHUB_LICENSE_REPO", "BACKUP_REPO"]) env[name] = "";
    const child = spawn(process.execPath, [...nodeArgs, "server.js"], { cwd: root, env, stdio: "ignore", windowsHide: true });
    let stopped = false;
    const stop = async () => {
        if (stopped || child.exitCode !== null || child.signalCode !== null) return;
        stopped = true;
        await new Promise(resolve => { child.once("exit", resolve); child.kill(); });
    };
    t.after(stop);
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i++) {
        try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
        if (child.exitCode !== null) throw new Error("Fixture server exited before startup.");
        await new Promise(resolve => setTimeout(resolve, 40));
        if (i === 99) throw new Error("Fixture server startup timed out.");
    }
    const login = await fetch(base + "/api/admin/giris", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sifre: secret }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];
    async function request(route, body, admin = false, method = body === undefined ? "GET" : "POST") {
        const response = await fetch(base + route, { method, headers: { "Content-Type": "application/json", ...(admin ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, data: await response.json() };
    }
    return { request, dir, base, stop, async create(overrides = {}) {
        const result = await request("/api/admin/ajans-lisansi-olustur", { ajans_adi: "Trend Ajans", max_yayinci: 20, sure_birim: "gun", sure_miktar: 30, ...overrides }, true);
        assert.equal(result.status, 200);
        return result.data.kod;
    } };
}

const verify = (f, code, deviceId) => f.request("/api/license/verify", { code, deviceId, clientVersion: "6.5.16" });
const check = (f, code, deviceId, token = {}) => f.request("/api/license/check", { code, deviceId, clientVersion: "6.5.16", ...token });
const detail = (f, code) => f.request(`/api/admin/ajans/${code}`, undefined, true);
test('LIVE signing requires an active device receipt on the HTTP route, including for a cached lease', async t => {
    // Replace exactly the provider in this child. Everything from license
    // activation to validation, HTTP registration and lease caching runs normally.
    const providerFixture = `
        process.env.EULER_API_KEY = 'test-only';
        process.env.EULER_ACCOUNT_ID = '12';
        const realFetch = globalThis.fetch;
        globalThis.fetch = (url, options) => String(url) === 'https://api.eulerstream.com/accounts/12/jwt/create'
          ? Promise.resolve(Response.json({token:'fixture-lease-123'})) : realFetch(url, options);
    `;
    const f = await fixture(t, [], undefined, ['--import', 'data:text/javascript,' + encodeURIComponent(providerFixture)]);
    const code = await f.create(), deviceId = 'live-device';
    const { data } = await verify(f, code, deviceId);
    const body = { licenseCode: code, activationToken: data.activationToken, deviceId, username: 'host' };
    assert.ok(body.activationToken);
    const url = '/api/live/signing-token';
    const issued = await f.request(url, body);
    assert.equal(issued.status, 200);
    assert.equal(issued.data.token, 'fixture-lease-123');
    for (const change of [{ deviceId: 'other' }, { activationToken: 'invalid' }])
        assert.equal((await f.request(url, { ...body, ...change })).status, 403);
});
const publisherLicense = (parent, overrides = {}) => ({
    schema_version: 1, id: crypto.randomUUID(), kod: `MNGP-${crypto.randomBytes(10).toString("hex").toUpperCase()}`,
    tip: "tekil", agency_parent_id: parent.id, musteri_adi: "Test publisher",
    sure_birim: parent.sure_birim, sure_miktar: parent.sure_miktar, durum: "beklemede",
    olusturma_zamani: Date.now(), aktivasyon_zamani: null, bitis_zamani: null, cihaz_kimlik: null,
    ...overrides
});
const legacyKey = prefix => {
    const payload = `${prefix}-A1B2C3`;
    return `${payload}-${crypto.createHmac("sha256", secret).update(payload).digest("hex").slice(0, 6).toUpperCase()}`;
};

test("agency key fits the deployed launcher, uses the entered name and rejects tampering", () => {
    assert.equal(agencySlug("Işık Çığ Özel Ajans"), "ISIKCIGOZELAJANS");
    const key = createAgencyKey("Trend Ajans", secret);
    assert.match(key, /^TRENDAJ-/);
    assert.ok(key.length <= 25);
    assert.ok(!key.includes("HYPE"));
    assert.match(createAgencyKey("Hype", secret), /^HYPE-/);
    assert.deepEqual(parseAgencyKey(key, secret), { tip: "ajans", recordRequired: true });
    for (const altered of [key.replace("TREND", "OTHER"), key.slice(0, -1) + (key.endsWith("0") ? "1" : "0")]) assert.equal(parseAgencyKey(altered, secret), null);
    for (const invalid of [0, -1, 1001, 1.5, "20x", "", null, {}, true]) assert.equal(validCapacity(invalid), false);
});

test('deployed server mounts authenticated overlay sessions and WebSocket relay without activating new seats', async t => {
    const f=await fixture(t);const code=await f.create({max_yayinci:2});
    const health=await fetch(f.base+'/api/overlay/health');
    assert.equal(health.status,200);assert.deepEqual(await health.json(),{available:true,protocolVersion:1});
    const body={licenseCode:code,deviceId:'overlay-device',installationId:'synthetic-installation',channel:'synthetic-channel'};
    const session=()=>fetch(f.base+'/api/overlay/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal((await session()).status,403);
    assert.equal((await detail(f,code)).data.kullanilan,0,'Overlay creation cannot consume an agency seat');
    assert.equal((await verify(f,code,'overlay-device')).data.valid,true);
    const response=await session();assert.equal(response.status,200);const data=await response.json();
    assert.ok(!Buffer.from(data.ticket.split('.')[0],'base64url').toString().includes(code));
    assert.equal((await fetch(f.base+data.path+'/widget/state')).status,503);
    const ws=new WebSocket(f.base.replace('http:','ws:')+'/api/overlay/bridge',{headers:{Authorization:'Bearer '+data.ticket}});
    ws.on('error',()=>{});t.after(()=>ws.terminate());await once(ws,'open');
    ws.on('message',raw=>{
        const message=JSON.parse(raw);if(message.type!=='request')return;
        assert.equal(new URL(message.path,f.base).searchParams.get('channel'),'synthetic-channel');
        assert.equal(message.path.includes('caller-key'),false);
        ws.send(JSON.stringify({type:'headers',id:message.id,status:200,headers:{'content-type':'application/json'}}));
        ws.send(JSON.stringify({type:'chunk',id:message.id,data:Buffer.from('{"ready":true}').toString('base64')}));
        ws.send(JSON.stringify({type:'end',id:message.id}));
    });
    const publicResponse=await fetch(f.base+data.path+'/widget/state?key=caller-key',{headers:{Origin:'null'}});
    assert.equal(publicResponse.status,200);assert.deepEqual(await publicResponse.json(),{ready:true});
    assert.equal(publicResponse.headers.get('access-control-allow-origin'),'*');
    assert.equal((await detail(f,code)).data.kullanilan,1);
});

test("20 seats admit exactly 20 different devices, not 21; every device passes later checks", async t => {
    const f = await fixture(t);
    const code = await f.create();
    const pending = (await f.request("/api/admin/lisanslar", undefined, true)).data[0];
    assert.equal(pending.aktivasyon_zamani, null);
    assert.equal(pending.bitis_zamani, null);
    const tokens = [];
    for (let i = 0; i < 20; i++) {
        const result = (await verify(f, code, `device-${i}`)).data;
        assert.equal(result.valid, true);
        tokens.push(result.activationToken);
    }
    assert.equal(new Set(tokens).size, 20);
    assert.equal((await verify(f, code, "device-20")).data.reason, "agency_limit_reached");
    assert.equal((await check(f, code, "unknown-device")).data.valid, false);
    assert.equal((await verify(f, code.toLowerCase(), " device-3 ")).data.valid, true);
    for (let i = 0; i < 20; i++) assert.equal((await check(f, code, `device-${i}`, { activationToken: tokens[i] })).data.valid, true);
    const agency = (await detail(f, code)).data;
    assert.equal(agency.kullanilan, 20);
    assert.equal(agency.bos, 0);
    assert.equal(agency.yayincilar[3].giris_sayisi, 2);
    assert.ok(agency.yayincilar.every(member => member.ilk_giris && member.son_kontrol));
});

test("concurrent first registrations cannot overbook a capacity of five", async t => {
    const f = await fixture(t);
    const code = await f.create({ max_yayinci: 5 });
    const results = await Promise.all(Array.from({ length: 25 }, (_, i) => verify(f, code, `parallel-${i}`)));
    assert.equal(results.filter(result => result.data.valid).length, 5);
    assert.equal((await detail(f, code)).data.kullanilan, 5);
});

test("agency management is authenticated, capacity changes persist and blocked members stay blocked", async t => {
    const f = await fixture(t);
    const code = await f.create({ max_yayinci: 2 });
    const first = (await verify(f, code, "first")).data;
    await verify(f, code, "second");
    assert.equal((await f.request(`/api/admin/ajans/${code}`)).status, 401);
    for (const action of ["kapasite", "yayinci", "erisim"]) assert.equal((await f.request(`/api/admin/ajans/${code}/${action}`, {})).status, 401);
    assert.equal((await f.request(`/api/admin/ajans/${code}/kapasite`, { max_yayinci: 1 }, true)).status, 409);
    assert.equal((await f.request(`/api/admin/ajans/${code}/kapasite`, { max_yayinci: 3 }, true)).status, 200);
    assert.equal((await verify(f, code, "third")).data.valid, true);
    await f.request(`/api/admin/ajans/${code}/yayinci`, { deviceId: "second", ad: "Yayinci Deniz" }, true);
    await f.request(`/api/admin/ajans/${code}/erisim`, { deviceId: "first", engelli: true }, true);
    assert.equal((await verify(f, code, "first")).data.valid, false);
    assert.equal((await check(f, code, "first", { activationToken: first.activationToken, expiresAt: first.expiresAt })).data.valid, false);
    assert.equal((await verify(f, code, "fourth")).data.valid, true);
    const saved = (await f.request("/api/admin/lisanslar", undefined, true)).data;
    const stale = { ...saved[0], max_cihaz: 100, cihazlar: ["first"] };
    await f.request("/api/admin/lisanslar-senkronize", { lisanslar: [stale] }, true);
    assert.equal((await detail(f, code)).data.kapasite, 3);
    await f.stop();
    const restarted = await fixture(t, [], f.dir);
    const after = (await detail(restarted, code)).data;
    assert.equal(after.kullanilan, 3);
    assert.equal(after.yayincilar.find(member => member.cihaz_kimlik === "second").ad, "Yayinci Deniz");
    assert.equal((await verify(restarted, code, "first")).data.valid, false);
    assert.equal((await check(restarted, code, "second")).data.valid, true);
    await restarted.request(`/api/admin/ajans/${code}/erisim`, { deviceId: "first", engelli: false }, true);
    assert.equal((await verify(restarted, code, "first")).data.reason, "agency_limit_reached");
});

test("creation rejects invalid capacities, names and durations without creating records", async t => {
    const f = await fixture(t);
    const valid = { ajans_adi: "Test", max_yayinci: 20, sure_birim: "gun", sure_miktar: 30 };
    for (const patch of [{ max_yayinci: -1 }, { max_yayinci: 20.5 }, { max_yayinci: 1001 }, { max_yayinci: "20abc" }, { ajans_adi: "" }, { ajans_adi: "x".repeat(81) }, { sure_miktar: 0 }, { sure_miktar: -3 }, { sure_miktar: 1.5 }, { sure_birim: "unknown" }, { notlar: {} }]) {
        assert.equal((await f.request("/api/admin/ajans-lisansi-olustur", { ...valid, ...patch }, true)).status, 400);
    }
    assert.equal((await f.request("/api/admin/lisanslar", undefined, true)).data.length, 0);
    assert.equal((await verify(f, {}, {})).data.valid, false);
    assert.equal((await check(f, "test", {})).data.valid, false);
});

test("exhausted individual key collisions fail before insertion and preserve the existing license", async t => {
    const preloadDir = fs.mkdtempSync(path.join(os.tmpdir(), "tikmng-agency-test-"));
    temporaryDirectories.add(preloadDir);
    const preload = path.join(preloadDir, "fixed-license-random.mjs");
    fs.writeFileSync(preload, `import crypto from "node:crypto";
const randomBytes = crypto.randomBytes.bind(crypto);
crypto.randomBytes = (size, ...args) => size === 3 && args.length === 0
    ? Buffer.from("abcdef", "hex") : randomBytes(size, ...args);
`);
    const f = await fixture(t, [], undefined, ["--import", pathToFileURL(preload).href]);
    const body = { sure_birim: "gun", sure_miktar: 30, ad: "Original" };
    const first = await f.request("/api/admin/lisans-olustur", body, true);
    assert.equal(first.status, 200);
    assert.match(first.data.kod, /^MNG30D-ABCDEF-/);
    const before = fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8");
    const rejected = await f.request("/api/admin/lisans-olustur", { ...body, ad: "Must not insert" }, true);
    assert.equal(rejected.status, 503);
    assert.ok(rejected.data.error);
    assert.equal(rejected.data.kod, undefined);
    assert.equal(fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8"), before);
    const licenses = (await f.request("/api/admin/lisanslar", undefined, true)).data;
    assert.equal(licenses.length, 1);
    assert.equal(licenses[0].kod, first.data.kod);
    assert.equal(licenses[0].musteri_adi, "Original");
    assert.equal((await verify(f, first.data.kod, "collision-original")).data.valid, true);
    assert.equal((await f.request("/api/admin/lisans-olustur", { ...body, sure_miktar: 7 }, true)).status, 200);
});

test("backup merge validates all direct devices and child reservations before any record or note changes", async t => {
    const f = await fixture(t);
    const code = await f.create({ max_yayinci: 2 });
    assert.equal((await verify(f, code, "direct-device")).data.valid, true);
    const parent = (await f.request("/api/admin/lisanslar", undefined, true)).data[0];
    const sync = lisanslar => f.request("/api/admin/lisanslar-senkronize", { lisanslar }, true);
    async function rejectUnchanged(lisanslar) {
        const before = (await f.request("/api/admin/lisanslar", undefined, true)).data;
        const disk = fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8");
        assert.equal((await sync(lisanslar)).status, 400);
        assert.equal(fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8"), disk);
        assert.deepEqual((await f.request("/api/admin/lisanslar", undefined, true)).data, before);
    }
    const first = publisherLicense(parent);
    const second = publisherLicense(parent);
    const unrelated = { ...publisherLicense(parent), agency_parent_id: undefined };
    const staleParent = { ...parent, max_cihaz: 1000, cihazlar: [], notlar: "Must remain absent on rejection" };
    await rejectUnchanged([unrelated, staleParent, first, second]);
    const newParent = { ...parent, id: crypto.randomUUID(), kod: createAgencyKey("Imported", secret), max_cihaz: 1, cihazlar: [] };
    await rejectUnchanged([publisherLicense(newParent), publisherLicense(newParent), newParent]);
    await rejectUnchanged([{ ...newParent, cihazlar: ["one", "two"] }]);
    const merged = await sync([first, first, publisherLicense(parent, { durum: "iptal" }),
        publisherLicense(parent, { durum: "arsivlendi" }), { ...staleParent, notlar: "Saved after validation" }]);
    assert.equal(merged.status, 200);
    assert.equal(merged.data.eklenen, 3);
    const usage = (await detail(f, code)).data;
    assert.equal(usage.kapasite, 2);
    assert.equal(usage.kullanilan, 2);
    assert.equal(usage.bos, 0);
    assert.deepEqual(usage.yayincilar.map(member => member.cihaz_kimlik), ["direct-device"]);
    assert.equal((await f.request("/api/admin/lisanslar", undefined, true)).data.find(l => l.kod === code).notlar,
        "Saved after validation");
    await rejectUnchanged([unrelated, second]);
});

test("backup import exceeds 10000 records with an idless legacy agency and retains the 8 MB limit", async t => {
    const f = await fixture(t);
    const lisanslar = Array.from({ length: 10001 }, (_, i) => ({
        id: `import-${i}`, kod: `IMPORT-${i}`, durum: "beklemede", sure_birim: "sinirsiz", sure_miktar: -1
    }));
    const legacy = { kod: createAgencyKey("Legacy", secret), tip: "ajans", ajans_adi: "Legacy without id",
        max_cihaz: 1, cihazlar: [], durum: "beklemede", sure_birim: "sinirsiz", sure_miktar: -1 };
    lisanslar.push(legacy);
    const merged = await f.request("/api/admin/lisanslar-senkronize", { lisanslar }, true);
    assert.equal(merged.status, 200);
    assert.equal(merged.data.eklenen, lisanslar.length);
    assert.equal(merged.data.toplam, lisanslar.length);
    const before = fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8");
    const saved = JSON.parse(before);
    assert.equal(saved.length, lisanslar.length);
    assert.deepEqual(saved.find(l => l.kod === legacy.kod), legacy);
    // The parser rejects oversized JSON before the merge handler changes records.
    const login = await fetch(f.base + "/api/admin/giris", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sifre: secret }) });
    assert.equal(login.status, 200);
    const oversized = await fetch(f.base + "/api/admin/lisanslar-senkronize", { method: "POST",
        headers: { "Content-Type": "application/json", Cookie: login.headers.get("set-cookie").split(";")[0] },
        body: JSON.stringify({ lisanslar: [], padding: "x".repeat(8 * 1024 * 1024) }) });
    assert.equal(oversized.status, 413);
    await oversized.text();
    assert.equal(fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8"), before);
});

test("both admin reactivation aliases require a free child seat and preserve revocation on rejection", async t => {
    for (const legacy of [false, true]) {
        const f = await fixture(t);
        const code = await f.create({ max_yayinci: 1 });
        const parent = (await f.request("/api/admin/lisanslar", undefined, true)).data[0];
        const first = publisherLicense(parent), replacement = publisherLicense(parent);
        const sync = lisanslar => f.request("/api/admin/lisanslar-senkronize", { lisanslar }, true);
        assert.equal((await sync([first])).status, 200);
        if (!legacy) assert.equal((await verify(f, first.kod, "returning-device")).data.valid, true);
        const revoke = kod => f.request(`/api/admin/lisans/${kod}/iptal`, {}, true);
        const reopen = () => f.request(legacy ? `/api/admin/lisans-aktif/${first.kod}`
            : `/api/admin/lisans/${first.kod}/aktif-et`, {}, true);
        assert.equal((await revoke(first.kod)).status, 200);
        assert.equal((await sync([replacement])).status, 200);
        const before = (await f.request("/api/admin/lisanslar", undefined, true)).data;
        const disk = fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8");
        const blacklist = fs.readFileSync(path.join(f.dir, "kara_liste.json"), "utf8");
        assert.equal((await reopen()).status, 409);
        assert.equal(fs.readFileSync(path.join(f.dir, "lisanslar.json"), "utf8"), disk);
        assert.equal(fs.readFileSync(path.join(f.dir, "kara_liste.json"), "utf8"), blacklist);
        assert.deepEqual((await f.request("/api/admin/lisanslar", undefined, true)).data, before);
        assert.equal((await verify(f, first.kod, "returning-device")).data.reason, "revoked");
        assert.equal((await revoke(replacement.kod)).status, 200);
        const reopened = await reopen();
        assert.equal(reopened.status, 200);
        assert.equal(reopened.data.durum, legacy ? "beklemede" : "aktif");
        assert.equal((await reopen()).status, 200);
        const usage = (await detail(f, code)).data;
        assert.equal(usage.kapasite, 1);
        assert.equal(usage.kullanilan, 1);
        assert.equal(usage.bos, 0);
        assert.equal((await verify(f, first.kod, "returning-device")).data.valid, true);
    }
});

test("legacy agency and individual keys remain compatible; signed new keys can recover", async t => {
    const f = await fixture(t);
    const oldAgency = legacyKey("MNGAJANS2D30");
    for (const device of ["legacy-one", "legacy-two"]) {
        assert.equal((await verify(f, oldAgency, device)).data.valid, true);
        assert.equal((await check(f, oldAgency, device)).data.valid, true);
    }
    assert.equal((await verify(f, oldAgency, "legacy-third")).data.valid, false);
    const individual = legacyKey("MNG7D");
    assert.equal((await verify(f, individual, "single")).data.valid, true);
    assert.equal((await check(f, individual, "single")).data.valid, true);
    assert.equal((await verify(f, individual, "other")).data.reason, "device_mismatch");
    const signed = await f.create({ ajans_adi: "Restore", max_yayinci: 2, sure_birim: "sinirsiz", sure_miktar: -1 });
    assert.equal((await verify(f, signed, "new-restore")).data.valid, true);
});

test("token-only recovery retains agency type and capacity for multiple members", async t => {
    const f = await fixture(t);
    const code = await f.create({ max_yayinci: 2 });
    const members = [];
    for (const deviceId of ["recover-one", "recover-two"]) {
        const result = (await verify(f, code, deviceId)).data;
        members.push({ deviceId, activationToken: result.activationToken, expiresAt: result.expiresAt });
    }
    const recovered = await fixture(t);
    for (const member of members) assert.equal((await check(recovered, code, member.deviceId, member)).data.valid, true);
    assert.equal((await detail(recovered, code)).data.kapasite, 2);
    assert.equal((await detail(recovered, code)).data.kullanilan, 2);
    assert.equal((await detail(recovered, code)).data.ajans_adi, "Trend Ajans");
    const tampered = members[0].activationToken.replace(/^MNG2\./, "MNG2.X");
    const noRecord = await fixture(t);
    assert.equal((await check(noRecord, code, members[0].deviceId, { activationToken: tampered, expiresAt: members[0].expiresAt })).data.valid, false);
    assert.equal((await verify(recovered, code, "recover-third")).data.reason, "agency_limit_reached");
});

test("revoked, expired and archived agencies reject both verification paths", async t => {
    const f = await fixture(t);
    const code = await f.create();
    await verify(f, code, "revoked-device");
    await f.request(`/api/admin/lisans/${code}/iptal`, {}, true);
    assert.equal((await verify(f, code, "revoked-device")).data.reason, "revoked");
    assert.equal((await check(f, code, "revoked-device")).data.reason, "revoked");
    await f.request(`/api/admin/lisans/${code}/aktif-et`, {}, true);
    assert.equal((await check(f, code, "revoked-device")).data.valid, true);
    await f.request(`/api/admin/lisans/${code}`, {}, true, "DELETE");
    assert.equal((await check(f, code, "revoked-device")).data.reason, "revoked");
    const expired = await fixture(t, [{ kod: "EXPIRED-TEST", tip: "ajans", max_cihaz: 2, cihazlar: ["expired-device"], durum: "aktif", sure_birim: "gun", sure_miktar: 1, bitis_zamani: Date.now() - 10000 }]);
    assert.equal((await verify(expired, "EXPIRED-TEST", "expired-device")).data.reason, "expired");
    assert.equal((await check(expired, "EXPIRED-TEST", "expired-device")).data.reason, "expired");
});

test("a failed durable write is an error and does not consume a seat", async t => {
    const f = await fixture(t);
    const code = await f.create({ max_yayinci: 1 });
    const obstruction = path.join(f.dir, "lisanslar.json.tmp");
    fs.mkdirSync(obstruction);
    assert.equal((await verify(f, code, "blocked-write")).status, 503);
    fs.rmdirSync(obstruction);
    assert.equal((await detail(f, code)).data.kullanilan, 0);
    assert.equal((await verify(f, code, "successful-write")).data.valid, true);
});

test("admin assets are reachable, private data stays behind session auth, and public requests work", async t => {
    const f = await fixture(t);
    for (const asset of ["/", "/admin/", "/admin/dashboard.css", "/admin/dashboard.js", "/admin/lucide.js"]) assert.equal((await fetch(f.base + asset)).status, 200);
    for (const route of ["/api/admin/lisanslar", "/api/admin/talepler", "/api/admin/istatistikler", "/api/admin/http-traffic"]) assert.equal((await f.request(route)).status, 401);
    const sent = await f.request("/api/talep-gonder", { ad: "Test", iletisim: "test@example.invalid", tur: "lisans", mesaj: "Agency inquiry" });
    assert.equal(sent.data.basarili, true);
    assert.equal((await f.request("/api/admin/talepler", undefined, true)).data.length, 1);
});

test("expired individual licenses renew on the same key and device; active renewals preserve paid time", async t => {
    const f = await fixture(t);
    const created = await f.request("/api/admin/lisans-olustur", { ad: "Deniz", sure_birim: "gun", sure_miktar: 7, notlar: "Ilk not" }, true);
    const code = created.data.kod;
    const original = (await verify(f, code, "renew-device")).data;
    const edit = body => f.request(`/api/admin/lisans/${code}/duzenle`, body, true);
    const renew = () => f.request(`/api/admin/lisans/${code}/yenile`, {}, true);
    assert.equal((await f.request(`/api/admin/lisans/${code}/duzenle`, { ad: "Unauthorized" })).status, 401);
    assert.equal((await f.request(`/api/admin/lisans/${code}/yenile`, {})).status, 401);
    const renamed = (await edit({ ad: "Yeni isim", notlar: "Belirgin not" })).data.lisans;
    assert.equal(renamed.musteri_adi, "Yeni isim");
    assert.equal(renamed.bitis_zamani, original.expiresAt);
    assert.equal(renamed.kod, code);
    await edit({ sure: { islem: "azalt", birim: "gun", miktar: 8 } });
    assert.equal((await check(f, code, "renew-device", original)).data.reason, "expired");
    const before = Date.now();
    const renewed = (await renew()).data.lisans;
    assert.equal(renewed.durum, "aktif");
    assert.equal(renewed.sure_miktar, 7);
    assert.ok(renewed.bitis_zamani >= before + 7 * 86400000);
    const cached = (await check(f, code, "renew-device", { activationToken: original.activationToken, expiresAt: original.expiresAt })).data;
    assert.equal(cached.valid, true);
    assert.equal(cached.expiresAt, renewed.bitis_zamani);
    assert.notEqual(cached.activationToken, original.activationToken);
    assert.equal((await verify(f, code, "another-device")).data.reason, "device_mismatch");
    const activeRenewal = (await renew()).data.lisans;
    assert.equal(activeRenewal.bitis_zamani, renewed.bitis_zamani + 7 * 86400000);
    const increased = (await edit({ sure: { islem: "ekle", birim: "dakika", miktar: 60 } })).data.lisans;
    assert.equal(increased.bitis_zamani, activeRenewal.bitis_zamani + 3600000);
    assert.equal(increased.sure_miktar, 7);
    const decreased = (await edit({ sure: { islem: "azalt", birim: "dakika", miktar: 30 } })).data.lisans;
    assert.equal(decreased.bitis_zamani, increased.bitis_zamani - 1800000);
    const replaced = (await edit({ sure: { islem: "ayarla", birim: "gun", miktar: 3 } })).data.lisans;
    assert.equal(replaced.sure_miktar, 3);
    assert.ok(Math.abs(replaced.bitis_zamani - Date.now() - 3 * 86400000) < 2000);
    assert.equal((await renew()).data.lisans.bitis_zamani, replaced.bitis_zamani + 3 * 86400000);
    await f.stop();
    const restarted = await fixture(t, [], f.dir);
    const record = (await restarted.request("/api/admin/lisanslar", undefined, true)).data[0];
    assert.equal(record.musteri_adi, "Yeni isim");
    assert.equal(record.notlar, "Belirgin not");
    assert.equal(record.sure_miktar, 3);
    assert.equal((await check(restarted, code, "renew-device")).data.valid, true);
});

test("agency renewal and rename preserve every registered device and the original key", async t => {
    const f = await fixture(t);
    const code = await f.create({ max_yayinci: 2 });
    const oldReceipt = (await verify(f, code, "agency-one")).data;
    await verify(f, code, "agency-two");
    const edited = await f.request(`/api/admin/lisans/${code}/duzenle`, { ad: "Yeni Ajans", notlar: "Yeni yetkili", sure: { islem: "ayarla", birim: "gun", miktar: 7 } }, true);
    assert.equal(edited.data.lisans.kod, code);
    assert.equal(edited.data.lisans.ajans_adi, "Yeni Ajans");
    const renewed = await f.request(`/api/admin/lisans/${code}/yenile`, {}, true);
    for (const device of ["agency-one", "agency-two"]) {
        const result = (await check(f, code, device, { activationToken: oldReceipt.activationToken, expiresAt: oldReceipt.expiresAt })).data;
        assert.equal(result.valid, true);
        assert.equal(result.expiresAt, renewed.data.lisans.bitis_zamani);
    }
    assert.equal((await detail(f, code)).data.kullanilan, 2);
    assert.equal((await verify(f, code, "agency-third")).data.reason, "agency_limit_reached");
});

test("deleted unlimited licenses cannot be reopened, renewed, edited or resurrected by stale backups", async t => {
    const f = await fixture(t);
    const code = (await f.request("/api/admin/lisans-olustur", { ad: "Silinecek", sure_birim: "sinirsiz", sure_miktar: -1 }, true)).data.kod;
    const token = (await verify(f, code, "unlimited-device")).data;
    assert.equal(token.isUnlimited, true);
    const stale = (await f.request("/api/admin/lisanslar", undefined, true)).data;
    await f.request(`/api/admin/lisans/${code}`, {}, true, "DELETE");
    for (const route of [`/api/admin/lisans/${code}/aktif-et`, `/api/admin/lisans-aktif/${code}`, `/api/admin/lisans/${code}/iptal`, `/api/admin/lisans-iptal/${code}`, `/api/admin/lisans/${code}/yenile`, `/api/admin/lisans/${code}/duzenle`]) {
        assert.equal((await f.request(route, { sure: { islem: "ayarla", birim: "sinirsiz", miktar: -1 } }, true)).status, 410);
    }
    assert.equal((await verify(f, code, "unlimited-device")).data.reason, "revoked");
    assert.equal((await check(f, code, "unlimited-device", { activationToken: token.activationToken, expiresAt: null })).data.reason, "revoked");
    await f.request("/api/admin/lisanslar-senkronize", { lisanslar: stale }, true);
    const deleted = (await f.request("/api/admin/lisanslar", undefined, true)).data;
    assert.equal(deleted[0].durum, "arsivlendi");
    assert.equal((await f.request("/api/admin/istatistikler", undefined, true)).data.toplam, 0);
    const restored = await fixture(t, deleted);
    assert.equal((await verify(restored, code, "unlimited-device")).data.reason, "revoked");
    assert.equal((await check(restored, code, "unlimited-device")).data.reason, "revoked");
    await f.stop();
    const restarted = await fixture(t, [], f.dir);
    assert.equal((await verify(restarted, code, "unlimited-device")).data.reason, "revoked");
});

test("pending durations start only at first activation and invalid edits are atomic", async t => {
    const f = await fixture(t);
    const code = await f.create();
    const route = `/api/admin/lisans/${code}/duzenle`;
    for (const sure of [{ islem: "unknown", birim: "gun", miktar: 7 }, { islem: "ayarla", birim: "gun", miktar: 0 }, { islem: "ayarla", birim: "gun", miktar: -7 }, { islem: "ayarla", birim: "gun", miktar: 1.5 }]) {
        assert.equal((await f.request(route, { ad: "Should not save", sure }, true)).status, 400);
    }
    assert.equal((await f.request(`/api/admin/lisans/${code}/yenile`, {}, true)).status, 409);
    assert.equal((await detail(f, code)).data.ajans_adi, "Trend Ajans");
    const changed = await f.request(route, { sure: { islem: "ayarla", birim: "gun", miktar: 7 } }, true);
    assert.equal(changed.data.lisans.durum, "beklemede");
    assert.equal(changed.data.lisans.bitis_zamani, null);
    assert.equal(changed.data.lisans.aktivasyon_zamani, null);
    const activated = (await verify(f, code, "pending-first")).data;
    assert.ok(Math.abs(activated.expiresAt - Date.now() - 7 * 86400000) < 2000);
    await f.request(`/api/admin/lisans/${code}/iptal`, {}, true);
    assert.equal((await f.request(`/api/admin/lisans/${code}/yenile`, {}, true)).status, 409);
    await f.request(route, { sure: { islem: "ayarla", birim: "sinirsiz", miktar: -1 } }, true);
    assert.equal((await verify(f, code, "pending-first")).data.reason, "revoked");
});

test("changing unlimited individual licenses to finite time issues a finite recovery receipt", async t => {
    const f = await fixture(t);
    const code = (await f.request("/api/admin/lisans-olustur", { sure_birim: "sinirsiz", sure_miktar: -1 }, true)).data.kod;
    await verify(f, code, "converted-device");
    await f.request(`/api/admin/lisans/${code}/duzenle`, { sure: { islem: "ayarla", birim: "gun", miktar: 2 } }, true);
    const finite = (await check(f, code, "converted-device")).data;
    assert.equal(finite.valid, true);
    assert.equal(finite.isUnlimited, false);
    const restored = await fixture(t);
    const result = (await check(restored, code, "converted-device", { activationToken: finite.activationToken, expiresAt: finite.expiresAt })).data;
    assert.equal(result.isUnlimited, false);
    assert.equal(result.expiresAt, finite.expiresAt);
});
