 'use strict';
const $=id=>document.getElementById(id);
const names={plant:'Havuç ek',collect:'Havuç topla',upgrade_tool:'Aleti yükselt',downgrade_tool:'Aleti düşür',helper:'Yardımcı robot',show_remaining:'Kalan havuçları göster',sell:'İstasyonda çantayı sat'};
let rules=[],catalog=[],loaded=false,dirty=false,selected='',lastSettings='';
let editVersion=0,saving=false;
const icons=new Map();
for(const id of ['action','testAction','likeAction','followAction'])for(const [value,label]of Object.entries(names))$(id).append(new Option(label,value));
function limit(action){return /_tool$/.test(action)?3:action==='helper'?3:['show_remaining','sell'].includes(action)?1:1000000;}
function fields(actionId,amountId,labelId){const action=$(actionId).value,input=$(amountId);input.max=limit(action);if(Number(input.value)>limit(action))input.value=limit(action);if(labelId)$(labelId).textContent=/_tool$/.test(action)?'Kaç kademe?':action==='helper'?'Kaç yardımcı yuvası?':['show_remaining','sell'].includes(action)?'Bir kez uygula':'Havuç miktarı';}
function notice(e,id='notice'){$(id).textContent=e?.message||String(e);}
function mark(){editVersion++;dirty=true;if(!saving)$('save').textContent='Değişiklikleri Kaydet';}
async function icon(img,id){if(!id){img.hidden=true;return;}try{if(!icons.has(id))icons.set(id,window.carrot.icon(id));const value=await icons.get(id);if(img.dataset.gift!==id)return;img.src=value;img.hidden=!value;}catch{img.hidden=true;}}
function giftImage(id){const img=document.createElement('img');img.alt='';img.hidden=true;img.dataset.gift=id;icon(img,id);return img;}
function choose(id,close=true){selected=id;if(close)$('giftId').value=id;const gift=catalog.find(g=>g.id===id);$('selectedName').textContent=gift?.name||('Hediye '+id);$('selectedCoins').textContent=gift?`${gift.coins??'?'} coin · ID ${id}`:`ID ${id}`;$('selectedIcon').dataset.gift=id;icon($('selectedIcon'),id);if(close)$('giftModal').hidden=true;}
function render(){const target=$('rules');target.replaceChildren();$('empty').hidden=rules.length>0;rules.forEach((r,index)=>{const gift=catalog.find(g=>g.id===r.giftId),row=document.createElement('div');row.className='binding';row.append(giftImage(r.giftId));const info=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('small');title.textContent=gift?.name||`Hediye ${r.giftId}`;detail.textContent=`${names[r.action]} · ${r.amount.toLocaleString('tr-TR')} ${/_tool$/.test(r.action)?'kademe':r.action==='helper'?'yuva':['sell','show_remaining'].includes(r.action)?'kez':'havuç'}`;info.append(title,detail);const remove=document.createElement('button');remove.textContent='Kaldır';remove.onclick=()=>{rules.splice(index,1);mark();render();};row.append(info,remove);target.append(row);});}
function catalogView(){const query=$('giftSearch').value.trim().toLocaleLowerCase('tr'),matches=catalog.filter(g=>`${g.name} ${g.coins} ${g.id}`.toLocaleLowerCase('tr').includes(query));const grid=$('giftGrid');grid.replaceChildren();for(const gift of matches.slice(0,120)){const b=document.createElement('button');b.className='gift';b.append(giftImage(gift.id));const label=document.createElement('span'),coins=document.createElement('small');label.textContent=gift.name||gift.id;coins.textContent=`${gift.coins??'?'} coin`;b.append(label,coins);b.onclick=()=>choose(gift.id);grid.append(b);}$('catalogCount').textContent=`${matches.length} hediye${matches.length>120?' · İlk 120 gösteriliyor; aramayla daralt':''}`;}
function receive(value){$('status').textContent=value.status.message;$('launcher').textContent=value.launcher.message;catalog=value.gifts||[];const fingerprint=JSON.stringify(value.settings);if(!dirty&&!saving&&(!loaded||fingerprint!==lastSettings)){rules=value.settings.rules.map(r=>({...r}));const x=value.settings.interactions;$('likes').checked=x.like.enabled;$('threshold').value=x.like.threshold;$('likeAction').value=x.like.action;$('likeAmount').value=x.like.amount;$('follow').checked=x.follow.enabled;$('followAction').value=x.follow.action;$('followAmount').value=x.follow.amount;loaded=true;lastSettings=fingerprint;render();}if(selected)choose(selected,false);if(value.catalogError)notice(value.catalogError);}
window.carrot.state(receive);window.carrot.getState().then(receive).catch(notice);
$('chooseGift').onclick=()=>{$('giftModal').hidden=false;catalogView();$('giftSearch').focus();};$('closePicker').onclick=()=>{$('giftModal').hidden=true;};$('giftSearch').oninput=catalogView;
$('giftId').onchange=()=>{const id=$('giftId').value.trim();if(/^[1-9]\d{0,19}$/.test(id))choose(id);};
$('action').onchange=()=>{fields('action','amount','amountLabel');$('amountHint').textContent=/_tool$/.test($('action').value)?'Dört alet arasında 1, 2 veya 3 kademe seç.':'Belirlediğin miktar her hediye için uygulanır.';};$('action').onchange();
$('testAction').onchange=()=>fields('testAction','testAmount','testAmountLabel');
for(const prefix of ['like','follow'])$(prefix+'Action').oninput=$(prefix+'Action').onchange=()=>{fields(prefix+'Action',prefix+'Amount');mark();};
for(const id of ['likes','threshold','likeAmount','follow','followAmount'])$(id).oninput=$(id).onchange=mark;
$('add').onclick=()=>{try{const action=$('action').value,amount=Number($('amount').value),giftId=$('giftId').value.trim();if(!/^[1-9]\d{0,19}$/.test(giftId))throw Error('Önce bir hediye seç.');if(!Number.isSafeInteger(amount)||amount<1||amount>limit(action))throw Error('Miktarı veya kademe sayısını kontrol et.');const rule={giftId,action,amount},at=rules.findIndex(r=>r.giftId===giftId);if(at>=0)rules[at]=rule;else rules.push(rule);mark();render();notice('Eylem eklendi. Kalıcı olması için ayarları kaydet.');}catch(e){notice(e);}};
$('save').onclick=async()=>{
 if(saving)return;
 const version=editVersion;
 const snapshot={rules:rules.map(rule=>({...rule})),interactions:{like:{enabled:$('likes').checked,threshold:Number($('threshold').value),action:$('likeAction').value,amount:Number($('likeAmount').value)},follow:{enabled:$('follow').checked,action:$('followAction').value,amount:Number($('followAmount').value)}}};
 saving=true;$('save').disabled=true;$('save').textContent='Kaydediliyor…';
 try{
  const saved=await window.carrot.save(snapshot);
  // A response acknowledges only the submitted draft, never edits made later.
  dirty=editVersion!==version;lastSettings=JSON.stringify(saved);
  $('save').textContent=dirty?'Değişiklikleri Kaydet':'Ayarlar Kaydedildi';
  notice(dirty?'Ayarlar kaydedildi. Yeni değişikliklerin için tekrar kaydet.':'Hediye eylemleri kaydedildi.');
 }catch(e){$('save').textContent=dirty?'Değişiklikleri Kaydet':'Ayarları Kaydet';notice(e);}
 finally{saving=false;$('save').disabled=false;}
};
$('test').onclick=async()=>{try{const action=$('testAction').value,amount=Number($('testAmount').value);if(!Number.isSafeInteger(amount)||amount<1||amount>limit(action))throw Error('Deneme miktarını kontrol et.');await window.carrot.test({action,amount});notice('Deneme oyuna gönderildi. Sonucu oyun ekranında görebilirsin.','testNotice');}catch(e){notice(e,'testNotice');}};
function tab(tests){$('actionsPane').hidden=tests;$('testsPane').hidden=!tests;$('actionsTab').setAttribute('aria-selected',String(!tests));$('testsTab').setAttribute('aria-selected',String(tests));}
$('actionsTab').onclick=()=>tab(false);$('testsTab').onclick=()=>tab(true);
$('connect').onclick=async()=>{try{await window.carrot.connect($('username').value);}catch(e){notice(e);}};$('disconnect').onclick=()=>window.carrot.disconnect().catch(notice);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('giftModal').hidden)$('giftModal').hidden=true;else window.carrot.close();}});
