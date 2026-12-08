'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {EventEmitter}=require('node:events');
const entry=path.resolve(__dirname,'../lib/profile-contest-launch.cjs');

function fixture({legacy=false,failHost=false}={}){
    const calls={host:[],starts:[],portraitReads:[],closed:0,portraitsClosed:0,connections:0,overlays:0,ready:0};
    const directory=path.resolve('contest-handoff-fixture'),dataDirectory=path.join(directory,'data');
    const roomId='11111111-1111-4111-8111-111111111111';
    const contents=new EventEmitter();
    contents.setWindowOpenHandler=()=>{};contents.isDestroyed=()=>false;
    class Window extends EventEmitter{
        constructor(options){super();this.options=options;this.webContents=contents;}
        async loadURL(url){calls.url=url;}
        isDestroyed(){return false;}
        maximize(){}show(){}focus(){}
    }
    const host={listen:async()=> 'http://127.0.0.1:44150',close:async()=>{calls.closed++;},getRoom:()=>({live:{start:async name=>{calls.starts.push(name);return {status:'connected'};}}})};
    const createHost=async options=>{
        calls.host.push(options);
        if(failHost)throw Error('host construction failed');
        if(legacy){
            // Pre-0.4.1 createHost reads its known properties and ignores extras.
            const {port,record,dataDir,createConnection,createOverlay,profileSources}=options;
            assert.equal(port,44150);assert.equal(record,false);assert.equal(dataDir,dataDirectory);
            assert.equal(typeof createConnection,'function');assert.equal(typeof createOverlay,'function');
            assert.equal(typeof profileSources.render,'function');
        }
        return host;
    };
    const module={exports:{}};
    const scopedRequire=name=>{
        if(name==='node:fs')return {mkdirSync(){},readFileSync:()=>JSON.stringify({id:roomId}),writeFileSync(){assert.fail('Existing room identity must be reused');}};
        if(name==='./portrait-engine.cjs')return {createDesktopPortraits:()=>({get:async name=>{calls.portraitReads.push(name);return [];},close:()=>{calls.portraitsClosed++;}})};
        if(name===path.join(directory,'host.cjs'))return {createHost};
        if(['node:path','node:crypto'].includes(name))return require(name);
        throw Error('Unexpected dependency: '+name);
    };
    vm.runInNewContext(fs.readFileSync(entry,'utf8'),{module,exports:module.exports,require:scopedRequire},{filename:entry});
    const session={closed:false,disposers:new Set(),stage:async(_id,_label,action)=>action(),markReady:()=>{calls.ready++;},onProgress:()=>assert.fail('Unexpected connection warning'),close:async()=>{for(const dispose of session.disposers)await dispose();}};
    const options={directory,dataDirectory,session,BrowserWindow:Window,portraitSession:{},createConnection:()=>{calls.connections++;},createOverlay:()=>{calls.overlays++;}};
    return {launch:module.exports.launchProfileContest,calls,options,session,roomId};
}

test('contest host receives the exact optional shared-cache reader, including pending and later ready bytes',async()=>{
    const f=fixture();let ready=false;const bytes=Buffer.from('owned shared cache fixture');
    const resolvePortrait=async username=>{assert.equal(username,'alice');return ready?{bytes,source:'launcher-cache'}:null;};
    await f.launch({...f.options,resolvePortrait});
    const options=f.calls.host[0];assert.equal(options.resolvePortrait,resolvePortrait);
    assert.equal(await options.resolvePortrait('alice'),null);ready=true;
    assert.equal((await options.resolvePortrait('alice')).bytes,bytes);
    assert.equal(options.createConnection,f.options.createConnection);assert.equal(options.createOverlay,f.options.createOverlay);
    await options.profileSources.render('alice');assert.deepEqual(f.calls.portraitReads,['alice']);
    assert.equal(f.calls.connections,0);assert.equal(f.calls.overlays,0);assert.deepEqual(f.calls.starts,[]);
    assert.equal(f.calls.ready,1);assert.match(f.calls.url,new RegExp('room='+f.roomId+'&desktop=1$'));
    await f.session.close();assert.equal(f.calls.closed,1);assert.equal(f.calls.portraitsClosed,1);
});

test('omitting or supplying a non-function cache reader preserves the previous host option shape',async()=>{
    for(const value of [undefined,null,false,'not-a-reader']){
        const f=fixture({legacy:true});await f.launch({...f.options,resolvePortrait:value});
        assert.equal(Object.hasOwn(f.calls.host[0],'resolvePortrait'),false);
        assert.deepEqual(Object.keys(f.calls.host[0]).sort(),['createConnection','createOverlay','dataDir','port','profileSources','record']);
        await f.session.close();
    }
});

test('legacy host ignores the new optional property and the existing single account-start path is retained',async()=>{
    const f=fixture({legacy:true});let reads=0;
    await f.launch({...f.options,resolvePortrait:async()=>{reads++;return null;},username:'@host '});
    await Promise.resolve();await Promise.resolve();
    assert.equal(reads,0,'Launcher must not eagerly invoke a game-owned resolver');
    assert.deepEqual(f.calls.starts,['host']);assert.equal(f.calls.host.length,1);assert.equal(f.calls.connections,0);
    await f.session.close();
});

test('host construction failure still disposes the existing desktop portrait provider',async()=>{
    const f=fixture({failHost:true});await assert.rejects(f.launch({...f.options,resolvePortrait:async()=>null}),/host construction failed/);
    assert.equal(f.calls.portraitsClosed,1);assert.equal(f.calls.closed,0);assert.equal(f.calls.ready,0);
});
