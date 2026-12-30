import express from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import net from "node:net";
import { lookup } from "node:dns/promises";
import { fileURLToPath } from 'node:url';
import { upgradedBootstrapState } from "./content-bootstrap.js";
import { componentCatalog, readComponentRollout } from './component-catalog.js';
import { isWithdrawnGame } from './withdrawn-games.js';
const componentRollout = readComponentRollout(fileURLToPath(new URL('.', import.meta.url)));

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_CATALOG_BYTES = 2 * 1024 * 1024;
const ASSET = /^\/content-assets\/([a-f0-9]{64})\.(mp4|webm)$/;
const defaults = JSON.parse(fs.readFileSync(new URL("./content-defaults.json", import.meta.url), "utf8"));
const profileWidgetsBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-widgets-20261219.json", import.meta.url), "utf8"));
const postVs018Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-post-vs-0.1.8.json", import.meta.url), "utf8"));
const postVsHTTPSBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-postvs-https-20261220.json", import.meta.url), "utf8"));
const pre8039Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8039.json", import.meta.url), "utf8"));
const pre8038Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8038.json", import.meta.url), "utf8"));
const pre8037Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8037.json", import.meta.url), "utf8"));
const hotfix8036Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8036.json", import.meta.url), "utf8"));
const bolge048Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-bolge-savasi-048.json", import.meta.url), "utf8"));
const fastHd20261225Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fast-hd-20261225.json", import.meta.url), "utf8"));
const profileTournament011Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-tournament-0.1.1.json", import.meta.url), "utf8"));
const profileArena011Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-arena-0.1.1.json", import.meta.url), "utf8"));
const profileArena010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-arena-0.1.0.json", import.meta.url), "utf8"));
const profileTournament010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-tournament-0.1.0.json", import.meta.url), "utf8"));
const postVs0110Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-post-vs-0.1.10.json", import.meta.url), "utf8"));
const launcher8019Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.19.json", import.meta.url), "utf8"));
const launcher8020Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.20.json", import.meta.url), "utf8"));
const launcher8018Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.18.json", import.meta.url), "utf8"));
const launcher8017Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.17.json", import.meta.url), "utf8"));
const launcher8016Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.16.json", import.meta.url), "utf8"));
const launcher8015Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.15.json", import.meta.url), "utf8"));
const launcher8014Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.14.json", import.meta.url), "utf8"));
const launcher8013Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.13.json", import.meta.url), "utf8"));
const launcher8012Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.12.json", import.meta.url), "utf8"));
const launcher8011Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.11.json", import.meta.url), "utf8"));
const launcher8010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.10.json", import.meta.url), "utf8"));
const korku011Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-korku-seansi-0.1.1.json", import.meta.url), "utf8"));
const korku010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-korku-seansi-0.1.0.json", import.meta.url), "utf8"));
const orbit710Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-orbit-7.1.0.json", import.meta.url), "utf8"));
const launcher807Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.7.json", import.meta.url), "utf8"));
const carrot016Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.6.json", import.meta.url), "utf8"));
const carrot015Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.5.json", import.meta.url), "utf8"));
const profileSplitBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-split-20261206.json", import.meta.url), "utf8"));
const carrot014Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.4.json", import.meta.url), "utf8"));
const carrot013Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.3.json", import.meta.url), "utf8"));
const profileDuel0516Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.16.json", import.meta.url), "utf8"));
const carrot012Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.2.json", import.meta.url), "utf8"));
const profileDuel0515Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.15.json", import.meta.url), "utf8"));
const profileDuel0514Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.14.json", import.meta.url), "utf8"));
const profileDuel0513Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.13.json", import.meta.url), "utf8"));
const carrot011Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.1.json", import.meta.url), "utf8"));
const carrot010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.0.json", import.meta.url), "utf8"));
const profileDuel0512Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.12.json", import.meta.url), "utf8"));
const fetih017Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.7.json", import.meta.url), "utf8"));
const profileDuel0511Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.11.json", import.meta.url), "utf8"));
const twoGames742Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-two-games-8.0.0.json", import.meta.url), "utf8"));
const widgets740Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-widgets-7.0.40.json", import.meta.url), "utf8"));
const legacyDefaults = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-6.5.17.json", import.meta.url), "utf8"));
const releasedDefaults = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.1.json", import.meta.url), "utf8"));
const hotfixBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.4.json", import.meta.url), "utf8"));
const snakeBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.5.json", import.meta.url), "utf8"));
const minecraftBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.6.json", import.meta.url), "utf8"));
const minecraftInstallBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-minecraft-7.0.3.json", import.meta.url), "utf8"));
const launcher707Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.7.json", import.meta.url), "utf8"));
const launcher709Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.9.json", import.meta.url), "utf8"));
const launcher714Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.14.json", import.meta.url), "utf8"));
const launcher715Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.15.json", import.meta.url), "utf8"));
const launcher723Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.23.json", import.meta.url), "utf8"));
const launcher724Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.24.json", import.meta.url), "utf8"));
const uslu0210Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-uslu-0.2.10.json", import.meta.url), "utf8"));
const fetih010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-fetih-0.1.0.json", import.meta.url), "utf8"));
const launcher732Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-fetih-0.1.1.json", import.meta.url), "utf8"));
const fetih012Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.2.json", import.meta.url), "utf8"));
const fetih013Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.3.json", import.meta.url), "utf8"));
const fetih015Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.5.json", import.meta.url), "utf8"));
const ring010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ring-0.1.0.json", import.meta.url), "utf8"));
const ring011Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ring-0.1.1.json", import.meta.url), "utf8"));
const ring012Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ring-0.1.2.json", import.meta.url), "utf8"));
const ring013Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ring-0.1.3.json", import.meta.url), "utf8"));
const profileContest040Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-contest-0.4.0.json", import.meta.url), "utf8"));
const profileDuel059Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.9.json", import.meta.url), "utf8"));
const fetih016Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.6.json", import.meta.url), "utf8"));
const ring014Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ring-0.1.4.json", import.meta.url), "utf8"));
const profileDuel058Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-duel-0.5.8.json", import.meta.url), "utf8"));
const prison021Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-hapisten-kac-0.2.1.json", import.meta.url), "utf8"));
const fetih014Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.4.json", import.meta.url), "utf8"));
const launcher726Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.26.json", import.meta.url), "utf8"));
const launcher725Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.25.json", import.meta.url), "utf8"));
const launcher722Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.22.json", import.meta.url), "utf8"));
const launcher721Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.21.json", import.meta.url), "utf8"));
const launcher720Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.20.json", import.meta.url), "utf8"));
const forza054Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-forza-0.5.4.json", import.meta.url), "utf8"));
const forza053Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-forza-0.5.3.json", import.meta.url), "utf8"));
const forza052Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-forza-0.5.2.json", import.meta.url), "utf8"));
const launcher717Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.17.json", import.meta.url), "utf8"));
const launcher716Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-7.0.16.json", import.meta.url), "utf8"));
const arena021Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-arena-0.1.21.json", import.meta.url), "utf8"));
const arena022Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-arena-0.1.22.json", import.meta.url), "utf8"));
const arena023Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-arena-0.1.23.json", import.meta.url), "utf8"));
const arena024Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-arena-0.1.24.json", import.meta.url), "utf8"));
const arena025Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-arena-0.1.25.json", import.meta.url), "utf8"));
const postVs010Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-post-vs-0.1.0.json", import.meta.url), "utf8"));
const korku016Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-korku-seansi-0.1.6.json", import.meta.url), "utf8"));
const ring017Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ring-0.1.7.json", import.meta.url), "utf8"));
const fetih018Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-0.1.8.json", import.meta.url), "utf8"));
const profilePostBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-profile-post-20261214.json", import.meta.url), "utf8"));
const launcher8024Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-launcher-8.0.24.json", import.meta.url), "utf8"));
const carrot0110Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-carrot-0.1.10.json", import.meta.url), "utf8"));
const postVs014Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-post-vs-0.1.4.json", import.meta.url), "utf8"));
const winterBaseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-winter-20261217.json", import.meta.url), "utf8"));
const antGarden037Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-ant-garden-0.1.37.json", import.meta.url), "utf8"));
const postVs013Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-post-vs-0.1.3.json", import.meta.url), "utf8"));
const postVs012Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-post-vs-0.1.2.json", import.meta.url), "utf8"));
const fetihProfile20261214Baseline = JSON.parse(fs.readFileSync(new URL("./content-bootstrap-pre-fetih-profile-20261214.json", import.meta.url), "utf8"));
const clone = value => structuredClone(value);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

function fields(value, allowed, at) {
    if (!value || typeof value !== "object" || Array.isArray(value)
        || Object.keys(value).some(key => !allowed.includes(key))) fail(`${at}: unsupported fields.`);
}

function text(value, max, at, empty = false) {
    if (typeof value !== "string" || value.length > max || (!empty && !value.trim())
        || /[<>\x00-\x08\x0b-\x1f\x7f]/.test(value)) fail(`${at}: invalid plain text (max ${max}).`);
    return value.trim();
}

const blocked = new net.BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
    ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
    ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
    ["203.0.113.0", 24], ["224.0.0.0", 3]]) blocked.addSubnet(ip, bits, "ipv4");
const globalV6 = new net.BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
for (const [ip, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) blocked.addSubnet(ip, bits, "ipv6");

function publicAddress(address) {
    const family = net.isIP(address);
    return family === 4 ? !blocked.check(address, "ipv4")
        : family === 6 && globalV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

function parseUrl(value, at, assetsDir) {
    const raw = text(value, 2048, at);
    const local = ASSET.exec(raw);
    if (local) {
        const target = path.join(assetsDir, raw.slice("/content-assets/".length));
        if (!fs.existsSync(target) || !fs.lstatSync(target).isFile()) fail(`${at}: uploaded asset not found.`);
        return { url: raw, local, target };
    }
    let url;
    try { url = new URL(raw); } catch { fail(`${at}: HTTPS URL required.`); }
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.hash || url.port
        || /[\s\\]/.test(raw) || !host || host.endsWith(".")
        || /(^|\.)(localhost|local|internal|lan|home|test|invalid|example)$/.test(host)
        || (!net.isIP(host) && (!host.includes(".") || !/^[a-z0-9.-]+$/.test(host)))
        || (net.isIP(host) && !publicAddress(host))) fail(`${at}: public HTTPS URL without credentials required.`);
    return { url: url.href, host };
}

function catalogShape(value, assetsDir) {
    fields(value, ["schemaVersion", "revision", "publishedAt", "games", "media", "launcher"], "catalog");
    if (value.schemaVersion !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 0
        || !(value.publishedAt === null || (typeof value.publishedAt === "string"
            && !Number.isNaN(Date.parse(value.publishedAt))))) fail("Invalid catalog metadata.");
    const hosts = new Set();
    const url = (raw, at) => {
        const result = parseUrl(raw, at, assetsDir);
        if (result.host) hosts.add(result.host);
        return result;
    };
    function integrity(item, location, at, allowUnknown = true) {
        const unknown = allowUnknown && item.sha256 === null && item.bytes === null;
        if (!unknown && !(typeof item.sha256 === "string" && /^[a-f0-9]{64}$/.test(item.sha256)
            && Number.isSafeInteger(item.bytes) && item.bytes > 0 && item.bytes <= 100 * 1024 ** 3)) fail(`${at}: valid SHA-256 and bytes required together.`);
        if (location.local && (item.sha256 !== location.local[1] || item.bytes !== fs.statSync(location.target).size)) fail(`${at}: uploaded asset integrity mismatch.`);
    }
    function version(raw, at) {
        if (typeof raw !== "string" || !/^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$/.test(raw)) fail(`${at}: invalid version.`);
        return raw;
    }
    function list(items, kind, max) {
        if (!Array.isArray(items) || items.length > max) fail(`${kind}: max ${max} items.`);
        const ids = new Set();
        return items.map(item => {
            fields(item, kind === "games"
                ? ["id", "title", "description", "version", "url", "sha256", "bytes", "requirements", "resources", "files"]
                : ["id", "title", "category", "url", "sha256", "bytes"], kind);
            if (typeof item.id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(item.id)
                || ids.has(item.id) || ["__proto__", "constructor", "prototype"].includes(item.id)) fail(`${kind}: invalid or duplicate ID.`);
            ids.add(item.id);
            const location = url(item.url, `${item.id}.url`);
            integrity(item, location, item.id);
            const common = { id: item.id, title: text(item.title, 120, `${item.id}.title`), url: location.url, sha256: item.sha256, bytes: item.bytes };
            if (kind === "media") return { id: common.id, title: common.title, category: text(item.category, 60, `${item.id}.category`), url: common.url, sha256: common.sha256, bytes: common.bytes };
            if (!Array.isArray(item.resources) || item.resources.length > 8) fail(`${item.id}: max 8 resources.`);
            let files;
            if (item.files !== undefined) {
                if (!Array.isArray(item.files) || item.files.length > 256) fail(`${item.id}: max 256 patch files.`);
                const paths = new Set();
                files = item.files.map(file => {
                    fields(file, ["path", "url", "sha256", "bytes"], "file");
                    const relative = text(file.path, 240, "file.path");
                    const contentManifest = relative === ".tikmng-content.json";
                    if (relative !== file.path || (!contentManifest && relative.split("/").some(part =>
                        !/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,119}$/.test(part) || /[. ]$/.test(part)
                        || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part)))
                        || paths.has(relative.toLowerCase())) fail("file.path: unsafe or duplicate relative path.");
                    if (contentManifest && (item.files.length !== 1 || file.bytes > 16 * 1024 * 1024)) fail("Content manifest must be the sole file and fit 16 MB.");
                    paths.add(relative.toLowerCase());
                    const location = url(file.url, "file.url");
                    integrity(file, location, "file", false);
                    return { path: relative, url: location.url, sha256: file.sha256, bytes: file.bytes };
                });
            }
            return { id: common.id, title: common.title, description: text(item.description, 2000, `${item.id}.description`, true),
                version: version(item.version, item.id), url: common.url, sha256: common.sha256, bytes: common.bytes,
                requirements: text(item.requirements, 1000, `${item.id}.requirements`, true), resources: item.resources.map(resource => {
                    fields(resource, ["title", "url"], "resource");
                    return { title: text(resource.title, 120, "resource.title"), url: url(resource.url, "resource.url").url };
                }), ...(files === undefined ? {} : { files }) };
        });
    }
    const catalog = { schemaVersion: 1, revision: value.revision, publishedAt: value.publishedAt,
        games: list(value.games, "games", 64), media: list(value.media, "media", 2000) };
    if (value.launcher !== undefined) {
        fields(value.launcher, ["version", "downloadUrl", "sha256", "bytes", "changelog"], "launcher");
        const location = url(value.launcher.downloadUrl, "launcher.downloadUrl");
        if (location.local) fail("launcher.downloadUrl: HTTPS installer URL required.");
        integrity(value.launcher, location, "launcher", false);
        catalog.launcher = { version: version(value.launcher.version, "launcher"), downloadUrl: location.url,
            sha256: value.launcher.sha256, bytes: value.launcher.bytes, changelog: text(value.launcher.changelog, 4000, "launcher.changelog", true) };
    }
    if (Buffer.byteLength(JSON.stringify(catalog)) > MAX_CATALOG_BYTES) fail("Catalog exceeds 2 MB.", 413);
    if (hosts.size > 64) fail("Catalog allows at most 64 distinct URL hosts.");
    return { catalog, hosts };
}

async function checkHosts(hosts) {
    await Promise.all([...hosts].map(async host => {
        if (net.isIP(host)) return;
        let addresses;
        let timer;
        try {
            addresses = await Promise.race([lookup(host, { all: true }), new Promise((resolve, reject) => {
                timer = setTimeout(() => reject(new Error("DNS timeout")), 5000);
            })]);
        } catch { fail("URL host could not be verified."); }
        finally { clearTimeout(timer); }
        if (!addresses.length || addresses.some(({ address }) => !publicAddress(address))) fail("URL must resolve only to public addresses.");
    }));
}

function atomicWrite(filename, contents) {
    const temporary = `${filename}.${crypto.randomUUID()}.tmp`;
    let fd;
    try {
        fd = fs.openSync(temporary, "wx", 0o600);
        fs.writeFileSync(fd, contents);
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = undefined;
        fs.renameSync(temporary, filename);
    } finally {
        if (fd !== undefined) fs.closeSync(fd);
        fs.rmSync(temporary, { force: true });
    }
}

function videoHeader(buffer, extension) {
    if (extension === "mp4") {
        const size = buffer.length >= 16 ? buffer.readUInt32BE(0) : 0;
        return size >= 16 && size <= buffer.length && size <= 4096 && size % 4 === 0
            && buffer.toString("ascii", 4, 8) === "ftyp"
            && /^(isom|iso[2-9]|mp4[12]|avc1|dash|M4V |MSNV|qt  )$/.test(buffer.toString("ascii", 8, 12));
    }
    if (buffer.length < 8 || buffer.readUInt32BE(0) !== 0x1a45dfa3) return false;
    function vint(offset, id = false) {
        if (offset >= buffer.length || !buffer[offset]) return null;
        let width = 1;
        while (width <= 8 && !(buffer[offset] & (1 << (8 - width)))) width++;
        if (width > (id ? 4 : 8) || offset + width > buffer.length) return null;
        let value = id ? buffer[offset] : buffer[offset] & ((1 << (8 - width)) - 1);
        for (let i = 1; i < width; i++) value = value * 256 + buffer[offset + i];
        return Number.isSafeInteger(value) ? { value, end: offset + width } : null;
    }
    const header = vint(4);
    if (!header || header.value > 4096 || header.end + header.value > buffer.length) return false;
    const end = header.end + header.value;
    let offset = header.end;
    let webm = false;
    while (offset < end) {
        const id = vint(offset, true);
        const size = id && vint(id.end);
        if (!size || size.end + size.value > end) return false;
        if (id.value === 0x4282) {
            if (buffer.toString("ascii", size.end, size.end + size.value) !== "webm") return false;
            webm = true;
        }
        offset = size.end + size.value;
    }
    return webm;
}

// One synchronous state replacement commits draft and published together. Revision files are never overwritten.
export function registerContentRoutes(app, { dataDir, adminKontrol }) {
    const assetsDir = path.join(dataDir, "content-assets");
    const revisionsDir = path.join(dataDir, "content-revisions");
    const stateFile = path.join(dataDir, "content-state.json");
    const backupFile = path.join(dataDir, "content-state.backup.json");
    fs.mkdirSync(assetsDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(revisionsDir, { recursive: true, mode: 0o700 });
    let state;
    function load(filename) {
        const saved = JSON.parse(fs.readFileSync(filename, "utf8"));
        fields(saved, ["draft", "published"], "state");
        return { draft: catalogShape(saved.draft, assetsDir).catalog, published: catalogShape(saved.published, assetsDir).catalog };
    }
    if (fs.existsSync(stateFile) || fs.existsSync(backupFile)) {
        try { state = load(stateFile); }
        catch {
            try { state = load(backupFile); atomicWrite(stateFile, JSON.stringify(state)); }
            catch { throw new Error("Content storage could not be loaded."); }
        }
    } else {
        const initial = catalogShape(defaults, assetsDir).catalog;
        state = { draft: clone(initial), published: clone(initial) };
        atomicWrite(stateFile, JSON.stringify(state));
    }
    const currentDefaults = catalogShape(defaults, assetsDir).catalog;
    const upgraded = upgradedBootstrapState(state, catalogShape(pre8039Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(pre8038Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(pre8037Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(hotfix8036Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(bolge048Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fastHd20261225Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileTournament011Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileArena011Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileArena010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileTournament010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVs0110Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVsHTTPSBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVs018Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileWidgetsBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(winterBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVs014Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(antGarden037Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVs013Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVs012Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetihProfile20261214Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profilePostBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8024Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot0110Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih018Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(ring017Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(korku016Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(postVs010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8020Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8019Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8018Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8017Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8016Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8015Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8014Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8013Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8012Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8011Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher8010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(korku011Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(korku010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(orbit710Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher807Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot016Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot015Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileSplitBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot014Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot013Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel0516Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot012Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel0515Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel0514Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel0513Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot011Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(carrot010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel0512Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih017Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel0511Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(twoGames742Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(widgets740Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileContest040Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel059Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih016Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(ring014Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(ring013Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(ring012Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(ring011Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(ring010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(profileDuel058Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih015Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(prison021Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih014Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih013Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih012Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher732Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(fetih010Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(uslu0210Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher726Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher725Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher724Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher723Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher722Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher721Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher720Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(forza054Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(forza053Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(forza052Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher717Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher716Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(arena025Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(arena024Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(arena023Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(arena022Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(arena021Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher715Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher714Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher709Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(launcher707Baseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(minecraftInstallBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(minecraftBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(snakeBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(hotfixBaseline, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true })
        || upgradedBootstrapState(state, catalogShape(legacyDefaults, assetsDir).catalog, currentDefaults)
        || upgradedBootstrapState(state, catalogShape(releasedDefaults, assetsDir).catalog, currentDefaults, { allowReleasedBaseline: true });
    if (upgraded) {
        atomicWrite(backupFile, JSON.stringify(state));
        atomicWrite(stateFile, JSON.stringify(upgraded));
        state = upgraded;
    }
    let highestRevision = Math.max(state.draft.revision, state.published.revision);
    for (const name of fs.readdirSync(revisionsDir)) {
        if (/^\d+\.json$/.test(name)) highestRevision = Math.max(highestRevision, Number(name.slice(0, -5)));
    }
    function nextRevision() {
        const revision = highestRevision + 1;
        if (!Number.isSafeInteger(revision)) fail("Revision limit reached.", 409);
        return revision;
    }
    function save(next) {
        atomicWrite(backupFile, JSON.stringify(state));
        atomicWrite(stateFile, JSON.stringify(next));
        state = next;
        highestRevision = Math.max(highestRevision, state.draft.revision, state.published.revision);
    }
    function expected(body) {
        if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) fail("expectedRevision is required.");
        if (body.expectedRevision !== state.draft.revision) fail("Catalog changed. Reload before saving or publishing.", 409);
    }
    const route = handler => async (req, res) => {
        res.set("Cache-Control", "no-store");
        try { await handler(req, res); }
        catch (error) {
            if (!res.headersSent && !res.destroyed) res.status(error.status || 503).json({ error: error.status ? error.message : "Content storage unavailable." });
        }
    };
    app.get("/api/content/catalog", (req, res) => {
        const selected = componentCatalog(state.published, req.get('X-TikMnG-Content'), componentRollout);
        const withdrawn = new Set(['crowd-control', 'battle-game', 'penalty-kick', 'tightrope-balance']);
        const body = JSON.stringify({ ...selected, games: selected.games.filter(game => !withdrawn.has(game.id) && !isWithdrawnGame(game.id)) });
        res.set({ "Cache-Control": "no-store", ETag: `"${crypto.createHash("sha256").update(body).digest("hex")}"` }).type("json").send(body);
    });
    app.get("/api/admin/content", adminKontrol, route((req, res) => res.json(state)));
    app.put("/api/admin/content", adminKontrol, route(async (req, res) => {
        fields(req.body, ["draft", "expectedRevision"], "request");
        expected(req.body);
        const { catalog, hosts } = catalogShape(req.body.draft, assetsDir);
        await checkHosts(hosts);
        expected(req.body);
        const revision = nextRevision();
        save({ draft: { ...catalog, revision, publishedAt: null }, published: state.published });
        res.json(state);
    }));
    app.post("/api/admin/content/publish", adminKontrol, route(async (req, res) => {
        fields(req.body, ["expectedRevision"], "request");
        expected(req.body);
        const { catalog, hosts } = catalogShape(state.draft, assetsDir);
        await checkHosts(hosts);
        expected(req.body);
        const revision = nextRevision();
        const published = { ...catalog, revision, publishedAt: new Date().toISOString() };
        const snapshot = path.join(revisionsDir, `${revision}.json`);
        let created = false;
        try {
            const fd = fs.openSync(snapshot, "wx", 0o600);
            created = true;
            try { fs.writeFileSync(fd, JSON.stringify(published)); fs.fsyncSync(fd); }
            finally { fs.closeSync(fd); }
            save({ draft: clone(published), published });
        } catch (error) {
            if (created) fs.rmSync(snapshot, { force: true });
            throw error;
        }
        res.json(state);
    }));

    let activeUploads = 0;
    app.post("/api/admin/content/upload", adminKontrol, route(async (req, res) => {
        const filename = req.query.filename;
        if (typeof filename !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,119}\.(mp4|webm)$/i.test(filename)) fail("Invalid video filename.");
        const extension = filename.split(".").pop().toLowerCase();
        if (req.headers["content-type"]?.toLowerCase() !== `video/${extension}` || req.headers["content-encoding"]) fail("Send an unencoded video/mp4 or video/webm body.", 415);
        const declared = req.headers["content-length"];
        if (declared !== undefined && (!/^\d+$/.test(declared) || Number(declared) > MAX_UPLOAD_BYTES)) fail("Video exceeds 100 MB.", 413);
        if (activeUploads >= 2) fail("Two uploads are already in progress.", 429);
        activeUploads++;
        const temporary = path.join(assetsDir, `.${crypto.randomUUID()}.tmp`);
        let handle;
        let bytes = 0;
        let header = Buffer.alloc(0);
        let verified = false;
        const hash = crypto.createHash("sha256");
        try {
            handle = await fs.promises.open(temporary, "wx", 0o600);
            for await (const chunk of req.iterator({ destroyOnReturn: false })) {
                bytes += chunk.length;
                if (bytes > MAX_UPLOAD_BYTES) fail("Video exceeds 100 MB.", 413);
                if (!verified) {
                    header = Buffer.concat([header, chunk.subarray(0, 4096 - header.length)]);
                    if (header.length === 4096) {
                        if (!videoHeader(header, extension)) fail("Video header does not match its type.", 415);
                        verified = true;
                    }
                }
                hash.update(chunk);
                // FileHandle writes can be partial; keep backpressure until the whole chunk is stored.
                let offset = 0;
                while (offset < chunk.length) offset += (await handle.write(chunk, offset, chunk.length - offset)).bytesWritten;
            }
            if (!bytes || (!verified && !videoHeader(header, extension))) fail("Video header does not match its type.", 415);
            await handle.sync();
            await handle.close();
            handle = undefined;
            const sha256 = hash.digest("hex");
            const target = path.join(assetsDir, `${sha256}.${extension}`);
            try { fs.linkSync(temporary, target); }
            catch (error) { if (error.code !== "EEXIST" || fs.statSync(target).size !== bytes) throw error; }
            res.status(201).json({ id: sha256, url: `/content-assets/${sha256}.${extension}`, sha256, bytes });
        } finally {
            if (handle) await handle.close();
            fs.rmSync(temporary, { force: true });
            activeUploads--;
            if (!req.complete) req.resume();
        }
    }));
    const serveAssets = express.static(assetsDir, { dotfiles: "deny", index: false, redirect: false, fallthrough: false,
        immutable: true, maxAge: "1y", setHeaders(res) {
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        } });
    app.use("/content-assets", (req, res, next) => {
        if (!["GET", "HEAD"].includes(req.method) || !ASSET.test(`/content-assets${req.url}`)) return res.status(404).json({ error: "Asset not found." });
        serveAssets(req, res, error => {
            if (!error) return next();
            if (error.status === 416 && error.headers?.["Content-Range"]) res.set("Content-Range", error.headers["Content-Range"]);
            res.status(error.status === 416 ? 416 : 404).json({ error: "Asset not available." });
        });
    });
    // These names are private even if a future broad static/fallback handler is added.
    app.use(["/content-state.json", "/content-state.backup.json", "/content-revisions", "/content-defaults.json", "/content-management.js"], (req, res) => res.sendStatus(404));
}
