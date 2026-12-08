'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8').replace(/^\uFEFF/,''));
test('release defaults retain all twelve chosen gift/action/sound/trim settings',()=>{
 const saved=read('assets/default-actions-v1.json');
 assert.equal(saved.account,'');assert.equal(saved.rules.length,12);assert.equal(saved.like.enabled,true);assert.equal(saved.follow.enabled,true);
 const catalog=read('assets/sounds/catalog.json'),ids=new Set(catalog.sounds.map(s=>s.id));
 for(const rule of saved.rules)if(rule.soundId)assert.ok(ids.has(rule.soundId),rule.soundId);
 const expected={'5655':['noise','yetersiz-bakiye-iett',1],'5319':['noise','clash-royale',1],'5658':['noise','benekli-ayhan-2021',1],'5282':['health_add','',1],'8913':['health_remove','',1],'17473':['reverse_mouse','',10],'5879':['noise','original04',1],'5303':['noise','original03',1],'5486':['stage_up','',1],'5660':['stage_down','',1],'7934':['jumpscare','',1],'5994':['noise','memati-elma',1]};
 for(const rule of saved.rules)assert.deepEqual([rule.action,rule.soundId,rule.amount],expected[rule.giftId]);
 const validated=require('../bridge/settings.cjs').validateSettings(saved);assert.deepEqual(validated.rules,saved.rules);
});
test('gift poster is a full-size PNG and the B menu exposes saving it',()=>{
 const bytes=fs.readFileSync(path.join(root,'assets/gift-guide.png'));
 assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),7378);assert.equal(bytes.readUInt32BE(20),2155);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),read('assets/gift-guide.json').sha256);
 assert.match(fs.readFileSync(path.join(root,'MarketMenu.cs'),'utf8'),/Hediye görselini indir/);
 assert.match(fs.readFileSync(path.join(root,'tools/SoundFilePicker.cs'),'utf8'),/SaveFileDialog/);
});
