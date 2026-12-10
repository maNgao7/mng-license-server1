import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { createGithubLicenseStorage } from '../github-license-storage.js';
import { mockGithubRequest } from './fixtures/github-license-provider.mjs';

const rootPath='mng-license-backup.enc';
const encrypted=size=>JSON.stringify({v:1,iv:'test',tag:'test',data:randomBytes(size).toString('base64')});
const gitHash=data=>createHash('sha1').update(`blob ${Buffer.byteLength(data)}\0`).update(data).digest('hex');
function fixture(t,initial=encrypted(30)) {
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-capacity-'));
    t.after(()=>{assert.equal(path.dirname(root),os.tmpdir());assert.ok(path.basename(root).startsWith('tikmng-capacity-'));fs.rmSync(root,{recursive:true,force:true});});
    const file=name=>path.join(root,name+'.json');
    const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8'));
    const write=(name,data)=>fs.writeFileSync(file(name),JSON.stringify(data));
    write('github',{sha:gitHash(initial),content:Buffer.from(initial).toString('base64')});
    const calls=[];
    async function request(method,resource,body,options={}) {
        calls.push({method,resource,body});
        const response=await mockGithubRequest('https://api.github.com/repos/test/backup'+resource,
            {method,headers:{Accept:options.raw?'application/vnd.github.raw+json':'application/vnd.github+json'},...(body?{body:JSON.stringify(body)}:{})},root);
        if(response.status===404&&method==='GET')return null;
        if(!response.ok){const error=new Error('test provider '+response.status);error.githubStatus=response.status;throw error;}
        return options.raw?response.text():response.json();
    }
    return {root,read,write,request,calls,store:createGithubLicenseStorage({path:rootPath,request})};
}
const decoded=result=>Buffer.from(result.content,'base64').toString('utf8');

test('GitHub Contents 500 recovers through the atomic Git Data API after read-back', async t => {
    const f = fixture(t), before = f.read('github'), value = encrypted(100);
    let writes = 0;
    const store = createGithubLicenseStorage({path:rootPath, sleep:async()=>{},
        async request(method, resource, body, options) {
            if (method === 'PUT') {
                assert.equal(body.sha, before.sha);
                assert.equal(Buffer.from(body.content,'base64').toString(), value);
                writes++;
                throw Object.assign(new Error('provider failure'), {githubStatus:500});
            }
            return f.request(method, resource, body, options);
        }});
    const result = await store.commit(value, before.sha);
    assert.equal(writes, 1);
    assert.ok(f.calls.some(call => call.method === 'PATCH'));
    assert.equal(result.content.sha, f.read('github').sha);
    assert.equal(decoded(await store.read()), value);
});

test('a committed snapshot with a lost response succeeds without a second write', async t => {
    const f = fixture(t), before = f.read('github'), value = encrypted(100);
    let writes = 0;
    const store = createGithubLicenseStorage({path:rootPath, sleep:async()=>{},
        async request(method, resource, body, options) {
            const result = await f.request(method, resource, body, options);
            if (method === 'PUT') {
                writes++;
                throw Object.assign(new Error('provider failure after commit'), {githubStatus:500});
            }
            return result;
        }});
    assert.equal((await store.commit(value,before.sha)).content.sha, f.read('github').sha);
    assert.equal(writes, 1);
});

for (const failure of ['unreadable', 'changed', 'forbidden', 'persistent']) {
    test(`write recovery preserves records when the backup is ${failure}`, async t => {
        const f = fixture(t), before = f.read('github'), value = encrypted(100);
        let writes = 0;
        const store = createGithubLicenseStorage({path:rootPath, sleep:async()=>{},
            async request(method, resource, body, options) {
                if (method === 'PUT' || method === 'POST') {
                    writes++;
                    if (failure === 'changed') f.write('github',{sha:gitHash(value),content:Buffer.from(encrypted(50)).toString('base64')});
                    throw Object.assign(new Error('provider failure'), {githubStatus:failure === 'forbidden' ? 403 : 500});
                }
                if (failure === 'unreadable') throw new Error('read failed');
                return f.request(method, resource, body, options);
            }});
        await assert.rejects(store.commit(value,before.sha));
        assert.equal(writes, failure === 'persistent' ? 3 : 1);
        if (failure !== 'changed') assert.deepEqual(f.read('github'), before);
    });
}

test('legacy small backups retain their format; legacy large inline files are read by immutable blob',async t=>{
    for(const size of [100,850_000]) {
        const value=encrypted(size),f=fixture(t,value);
        assert.equal(decoded(await f.store.read()),value);
        if(size>100)assert.ok(f.calls.some(c=>c.resource.startsWith('/git/blobs/')));
    }
});

test('large encrypted snapshots atomically publish small parts and restore through a fresh store',async t=>{
    const f=fixture(t),before=f.read('github'),value=encrypted(1_000_000);
    const result=await f.store.write(value,before.sha);
    const manifest=JSON.parse(decoded(f.read('github')));
    assert.equal(manifest.v,2);assert.ok(manifest.parts.length>=3);
    assert.ok(manifest.parts.every(p=>p.bytes<=512_000));
    assert.ok(Buffer.byteLength(JSON.stringify(manifest))<900_000);
    assert.equal(result.content.sha,f.read('github').sha);
    assert.equal(decoded(await createGithubLicenseStorage({path:rootPath,request:f.request}).read()),value);
    const objects=f.read('git-objects'),tree=objects.trees[objects.commits[objects.head].tree.sha];
    assert.equal(tree[rootPath],result.content.sha);
    for(const part of manifest.parts)assert.ok(Object.values(tree).includes(part.sha),'every part must be reachable in the committed tree');
    assert.equal(f.calls.filter(c=>c.method==='PATCH').length,1);
    assert.equal(f.calls.find(c=>c.method==='PATCH').body.force,false);
});

test('failure before publishing the manifest leaves the old backup authoritative',async t=>{
    const f=fixture(t),before=f.read('github');let uploads=0;
    const store=createGithubLicenseStorage({path:rootPath,request:(method,resource,...args)=>{
        if(method==='POST'&&resource==='/git/blobs'&&++uploads===2)throw new Error('interrupted upload');
        return f.request(method,resource,...args);
    }});
    await assert.rejects(store.write(encrypted(1_000_000),before.sha),/interrupted/);
    assert.deepEqual(f.read('github'),before);assert.equal(f.calls.some(c=>c.method==='PATCH'),false);
    assert.equal(decoded(await f.store.read()),decoded(before));
});

test('a simultaneous branch writer wins without having its data overwritten',async t=>{
    const f=fixture(t),before=f.read('github'),winner=encrypted(750_000);let raced=false;
    const loser=createGithubLicenseStorage({path:rootPath,request:async(method,resource,...args)=>{
        if(method==='PATCH'&&!raced){raced=true;await f.store.write(winner,before.sha);}
        return f.request(method,resource,...args);
    }});
    await assert.rejects(loser.write(encrypted(750_000),before.sha),e=>e.githubStatus===409);
    assert.equal(decoded(await f.store.read()),winner);
});

test('a missing or corrupt part fails closed without replacing any backup',async t=>{
    const f=fixture(t);await f.store.write(encrypted(750_000),f.read('github').sha);
    const authoritative=f.read('github'),manifest=JSON.parse(decoded(authoritative));
    const objects=f.read('git-objects');objects.blobs[manifest.parts[0].sha]=Buffer.from('corrupt').toString('base64');f.write('git-objects',objects);
    await assert.rejects(createGithubLicenseStorage({path:rootPath,request:f.request}).read(),/bütünlüğü/);
    assert.deepEqual(f.read('github'),authoritative);
    delete objects.blobs[manifest.parts[0].sha];f.write('git-objects',objects);
    await assert.rejects(createGithubLicenseStorage({path:rootPath,request:f.request}).read(),/bütünlüğü/);
});

test('old revisions and malformed manifests never trigger an unconditional overwrite',async t=>{
    const f=fixture(t),before=f.read('github');
    await assert.rejects(f.store.write(encrypted(750_000),'stale-sha'),e=>e.githubStatus===409);
    assert.deepEqual(f.read('github'),before);assert.equal(f.calls.some(c=>c.method==='PATCH'),false);
    const invalid=JSON.stringify({v:2,format:'tikmng-encrypted-parts',bytes:1,sha256:'0'.repeat(64),parts:[{sha:'../../escape',bytes:1,sha256:'0'.repeat(64)}]});
    f.write('github',{sha:gitHash(invalid),content:Buffer.from(invalid).toString('base64')});
    await assert.rejects(f.store.read(),/bütünlüğü/);
});

test('growing, shrinking and growing again preserves the current revision and backup',async t=>{
    const f=fixture(t);
    for(const size of [750_000,20,800_000]){
        const value=encrypted(size);
        await f.store.write(value,f.read('github').sha);
        assert.equal(decoded(await f.store.read()),value);
    }
});
