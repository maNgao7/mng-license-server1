'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');
if(process.env.WINDOW_LOG) console.log=console.error=(...items)=>fs.appendFileSync(process.env.WINDOW_LOG,items.map(x=>x.stack||x).join(' ')+'\n');
const src = process.env.PACKAGED || path.resolve(__dirname,'..');
const {GameLaunchSession} = require(src+'/lib/game-launch-session.cjs');
const {createGameLiveServer} = require(src+'/lib/game-live-server.cjs');
const {createGameAnnouncements} = require(src+'/lib/game-announcements.cjs');
const {launch, supports, validatePackageDirectory, verifyPackageDirectory} = require(src+'/lib/cleaning-games.cjs');
const games = require(src+'/lib/published-games.json').games;
const defaults = require(src+'/lib/catalog-defaults.json');
const ids = ['oto-ihale','sivilce-savasi','paspas-ustasi'];
const withdrawn = require(src+'/lib/withdrawn-games.cjs');
assert(withdrawn('bacak-temizleme'));
assert(!supports('bacak-temizleme'));
for(const game of ids) assert(!withdrawn(game));
for(const list of [games,defaults.games,require(src+'/lib/game-resources.json').games]) {
    assert(!list.some(g=>g.id==='bacak-temizleme'));
    for (const id of ids) assert.equal(list.filter(g=>g.id===id).length,1);
}
const data = new Map();
const announcements = createGameAnnouncements({games,store:data});
assert.deepEqual(announcements.pending(),[{id:'oto-ihale-0.1.3',gameId:ids[0]}]);
announcements.dismiss(announcements.pending()[0].id);
assert.deepEqual(announcements.pending(),[]);
assert.equal(supports('__proto__'),false);
assert.equal(supports('bolge-savasi'),false);
const root = process.argv[2];
async function test(id) {
    const game = games.find(g=>g.id===id);
    assert(supports(id));
    assert.equal(defaults.games.filter(g=>g.id===id).length,1);
    assert.equal(defaults.games.find(g=>g.id===id).sha256,game.sha256);
    assert(fs.statSync(path.join(src,'renderer/assets/game-covers',id+'.webp')).size>1000);
    if(!root) return;
    const installed = JSON.parse(fs.readFileSync(path.join(root,id,'admin-check.json'),'utf8'));
    const directory = installed.dir;
    assert.equal(game.sha256,installed.sha256);
    assert(validatePackageDirectory(directory,id));
    assert(!validatePackageDirectory(directory,ids[(ids.indexOf(id)+1)%ids.length]));
    await assert.rejects(verifyPackageDirectory(directory,id,{version:'0.0.0'}),/sürümü/);
    const home = fs.mkdtempSync(path.join(root,'window-'+id+'-'));
    const session = new GameLaunchSession({game:id,title:game.title});
    let count = 0;
    session.ensureLive = async () => { throw Error('Unexpected live connection'); };
    try {
        const result = await launch({id,directory,session,getStatus:()=>({status:'disconnected'}),observe:()=>()=>{},
            createSharedServer:options=>{count++;return createGameLiveServer(options)},
            spawnProcess:(executable,args,options)=>{
                const env = options.env;
                assert.equal(Boolean(env.MNG_SHARED_LIVE_TOKEN && env.MNG_SHARED_LIVE_URL),true);
                assert(!env.MNG_TIKTOK_USER);
                for(const key of ['USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP']) {
                    env[key]=path.join(home,key);
                    fs.mkdirSync(env[key],{recursive:true});
                }
                return spawn(executable,args,options);
            }});
        assert.equal(result.basarili,true);
        assert.equal(count,1);
        await delay(16500);
        if(session.error) throw session.error;
        assert(session.ready && !session.closed && session.nativeChild.exitCode===null);
        assert.equal(session.children.size,1);
        console.log('PASS visible',id,installed.version,'shared',count);
    } finally {
        await session.close();
        if(session.cleanupError) throw session.cleanupError;
    }
    await verifyPackageDirectory(directory,id,{version:installed.version});
    console.log('PASS clean',id);
}
(async()=>{
    for(const id of ids) if(!process.argv[3]||process.argv[3]===id) await test(id);
    console.log('PASS catalog & announcement');
})().catch(e=>{console.error(e);process.exitCode=1;});
