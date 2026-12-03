import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = file => JSON.parse(fs.readFileSync(new URL('../'+file,import.meta.url)));
test('Fetih 0.1.7 preserves every other published descriptor and pins the verified package', () => {
    const before=read('content-bootstrap-pre-fetih-0.1.7.json'),current=read('content-defaults.json');
    const game=current.games.find(row=>row.id==='fetih'),archive=read('maintenance/fetih-0.1.7/package-contents.json');
    assert.equal(game.version,'0.1.7');
    assert.equal(game.url,'https://github.com/maNgao7/mng-license-server1/releases/download/fetih-0.1.7/Fetih-Windows-x64.zip');
    assert.equal(game.sha256,archive.sha256);assert.equal(game.bytes,archive.bytes);
    assert.deepEqual(current,read('web/content-catalog-7.0.0.json'));
    assert.deepEqual(current,{...before,revision:2026120302,publishedAt:current.publishedAt,games:before.games.map(row=>row.id===game.id?{...row,version:game.version,url:game.url,sha256:game.sha256,bytes:game.bytes}:row)});
});
