import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
const before=read('content-bootstrap-pre-two-games-8.0.0.json'),after=read('content-defaults.json');
test('8.0.0 adds two verified games and preserves every previous game and media descriptor',()=>{
    assert.equal(after.revision,2026120201);
    assert.deepEqual(after.games.filter(g=>!['yukari-bak','lazer-kopru'].includes(g.id)),before.games);
    assert.deepEqual(after.media,before.media);
    for(const id of ['yukari-bak','lazer-kopru']) {
        const row=after.games.find(g=>g.id===id);
        assert.equal(row.version,'0.1.0');assert.match(row.sha256,/^[a-f0-9]{64}$/);
        assert.ok(Number.isSafeInteger(row.bytes)&&row.bytes>0);
        assert.ok(row.url.startsWith(`https://github.com/maNgao7/mng-license-server1/releases/download/${id}-0.1.0/`));
    }
    assert.deepEqual(after,read('web/content-catalog-7.0.0.json'));
});
test('the exact released baseline upgrades once; an administrator edit never gets overwritten',()=>{
    const state={draft:structuredClone(before),published:structuredClone(before)};
    assert.deepEqual(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),{draft:after,published:after});
    state.draft.games[0].description='Administrator edited this';
    assert.equal(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),null);
    assert.equal(upgradedBootstrapState({draft:after,published:after},before,after,{allowReleasedBaseline:true}),null);
});
