import { createHash } from 'node:crypto';

const INLINE_BYTES = 900_000;
const PART_BYTES = 512_000;
const digest = data => createHash('sha256').update(data).digest('hex');
const gitHash = data => createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
const gitSha = value => /^[a-f0-9]{40}$/.test(value || '');
const encodePath = value => value.split('/').map(encodeURIComponent).join('/');
function invalid() { return new Error('Lisans yedeğinin bütünlüğü doğrulanamadı.'); }
function conflict() {
    const error = new Error('Lisans yedeğinin sürümü değişti.');
    error.githubStatus = 409;
    return error;
}

// Small existing v1 backups retain their original format and API. Large backups
// publish all encrypted parts and their manifest with one fast-forward commit.
export function createGithubLicenseStorage({ path, request,
    sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
    const contents = '/contents/' + encodePath(path);
    const cache = new Map();
    function remember(sha, data) {
        cache.delete(sha);
        cache.set(sha, data);
        if (cache.size > 32) cache.delete(cache.keys().next().value);
    }
    async function read() {
        const root = await request('GET', contents);
        if (!root) return null;
        let data;
        if (root.content) data = Buffer.from(root.content.replace(/\s/g, ''), 'base64');
        else if (gitSha(root.sha) && root.encoding === 'none') {
            data = Buffer.from(await request('GET', '/git/blobs/' + root.sha, undefined, { raw: true }));
            if (gitHash(data) !== root.sha) throw invalid();
        } else throw invalid();
        const manifest = JSON.parse(data.toString('utf8'));
        if (manifest.v !== 2 || manifest.format !== 'tikmng-encrypted-parts') {
            return { ...root, content: data.toString('base64') };
        }
        if (!Number.isSafeInteger(manifest.bytes) || manifest.bytes < 1 || !Array.isArray(manifest.parts)
            || !manifest.parts.length || !/^[a-f0-9]{64}$/.test(manifest.sha256 || '')) throw invalid();
        let total = 0;
        for (const part of manifest.parts) {
            if (!gitSha(part.sha) || !Number.isSafeInteger(part.bytes) || part.bytes < 1 || part.bytes > PART_BYTES
                || !/^[a-f0-9]{64}$/.test(part.sha256 || '')) throw invalid();
            total += part.bytes;
        }
        if (total !== manifest.bytes) throw invalid();
        const pieces = [];
        for (const part of manifest.parts) {
            let bytes = cache.get(part.sha);
            if (!bytes) {
                const blob = await request('GET', '/git/blobs/' + part.sha);
                if (blob?.encoding !== 'base64' || typeof blob.content !== 'string') throw invalid();
                bytes = Buffer.from(blob.content.replace(/\s/g, ''), 'base64');
            }
            if (bytes.length !== part.bytes || gitHash(bytes) !== part.sha || digest(bytes) !== part.sha256) throw invalid();
            remember(part.sha, bytes);
            pieces.push(bytes);
        }
        const encrypted = Buffer.concat(pieces);
        if (digest(encrypted) !== manifest.sha256) throw invalid();
        return { ...root, content: encrypted.toString('base64') };
    }

    async function write(encrypted, expectedSha, { useGitData = false } = {}) {
        const bytes = Buffer.from(encrypted, 'utf8');
        if (bytes.length <= INLINE_BYTES && !useGitData) {
            return request('PUT', contents, { message:'MNG lisans verisi yedegi', content:bytes.toString('base64'),
                ...(expectedSha ? { sha:expectedSha } : {}) });
        }
        const repo = await request('GET', '');
        if (typeof repo?.default_branch !== 'string' || !repo.default_branch) throw invalid();
        const branch = encodePath(repo.default_branch);
        const refPath = '/git/ref/heads/' + branch;
        const ref = await request('GET', refPath);
        const head = ref?.object?.sha;
        if (!gitSha(head)) throw invalid();
        const previous = await request('GET', contents + '?ref=' + head);
        if ((previous?.sha || null) !== (expectedSha || null)) throw conflict();
        const base = await request('GET', '/git/commits/' + head);
        if (!gitSha(base?.tree?.sha)) throw invalid();
        const tree = [], parts = [];
        async function blob(data) {
            const result = await request('POST', '/git/blobs', { content:data.toString('base64'), encoding:'base64' });
            if (result?.sha !== gitHash(data)) throw invalid();
            return result.sha;
        }
        for (let offset = 0; offset < bytes.length; offset += PART_BYTES) {
            const data = bytes.subarray(offset, offset + PART_BYTES);
            const sha = await blob(data);
            tree.push({ path:`${path}.parts/${String(parts.length).padStart(6, '0')}.enc`, mode:'100644', type:'blob', sha });
            parts.push({ sha, bytes:data.length, sha256:digest(data) });
            remember(sha, data);
        }
        const manifest = Buffer.from(JSON.stringify({ v:2, format:'tikmng-encrypted-parts', bytes:bytes.length,
            sha256:digest(bytes), parts }));
        if (manifest.length > INLINE_BYTES) throw invalid();
        const sha = await blob(manifest);
        tree.push({ path, mode:'100644', type:'blob', sha });
        const nextTree = await request('POST', '/git/trees', { base_tree:base.tree.sha, tree });
        if (!gitSha(nextTree?.sha)) throw invalid();
        const commit = await request('POST', '/git/commits', { message:'MNG lisans verisi yedegi', tree:nextTree.sha, parents:[head] });
        if (!gitSha(commit?.sha)) throw invalid();
        try {
            await request('PATCH', '/git/refs/heads/' + branch, { sha:commit.sha, force:false });
        } catch (error) {
            // GitHub can return 422 for a non-fast-forward update. Only a
            // confirmed moved branch turns that rejection into a retryable CAS.
            if (error.githubStatus === 422) {
                const current = await request('GET', refPath).catch(() => null);
                if (gitSha(current?.object?.sha) && current.object.sha !== head) throw conflict();
            }
            throw error;
        }
        return { content:{ sha } };
    }
    async function commit(encrypted, expectedSha) {
        const content = Buffer.from(encrypted, 'utf8').toString('base64');
        for (let attempt = 0; ; attempt++) {
            try {
                return await write(encrypted, expectedSha, {useGitData:attempt > 0});
            } catch (error) {
                // A failed response may follow a successful commit. Confirm the
                // exact snapshot before retrying the same compare-and-swap.
                const current = await read().catch(() => null);
                if (current?.sha && current.content?.replace(/\s/g, '') === content) {
                    return { content: { sha: current.sha } };
                }
                // A changed revision after an uncertain write cannot prove
                // whether our snapshot committed before another writer.
                if (current?.sha && current.sha !== expectedSha) throw error;
                if (attempt >= 2 || current?.sha !== expectedSha
                    || ![500, 502, 503, 504].includes(error.githubStatus)) throw error;
                await sleep(400 * (attempt + 1));
            }
        }
    }
    return { read, write, commit };
}
