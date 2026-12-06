(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const root=document.createElement('section');root.id='orbitBMenu';root.className='orbit-b-menu';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Yayın ve Eylemler');root.dataset.orbitHotkeysBlock='';
 root.innerHTML=`<div class="orbit-b-dialog">
 <header class="orbit-b-head"><div><small>MNG ORBIT</small><h2>Yayın ve Eylemler</h2></div><button type="button" data-close>Kapat · B</button></header>
 <form class="orbit-b-connect"><label for="orbitBUsername">Yayın hesabı</label><div><span>@</span><input id="orbitBUsername" autocomplete="off" placeholder="kullaniciadi" required></div><button type="submit" id="orbitBConnect">Bağlan</button><button type="button" id="orbitBDisconnect">Bağlantıyı Kes</button></form>
 <p id="orbitBStatus" class="orbit-b-status" role="status">Yayın bağlantısı kapalı</p>
 <nav class="orbit-b-tabs" role="tablist"><button type="button" role="tab" data-tab="gifts">Hediyeler</button><button type="button" role="tab" data-tab="engagement">Beğeni ve Takip</button><button type="button" role="tab" data-tab="tests">Eylem Denemesi</button></nav>
 <div class="orbit-b-body">
 <section id="orbitB-gifts" role="tabpanel"></section>
 <section id="orbitB-engagement" role="tabpanel" hidden>
 <p class="orbit-b-description">İzleyiciler 300 kütleyle katılır. Kütleyle birlikte vuruş gücü ve dayanıklılık artar.</p>
 <div class="orbit-b-rule"><div><strong>Katıl yazarak katılım</strong><small>katıl, KATIL, Katıl ve katil yazımları</small></div><label class="orbit-b-switch"><input id="orbitBChat" type="checkbox" checked> Açık</label></div>
 <div class="orbit-b-rule"><div><strong>Beğeniyle katılım ve büyüme</strong><small>İlk eşikte 300 kütleyle katılır; oyundayken her yeni eşikte kendi profili büyür.</small></div><label class="orbit-b-switch"><input id="orbitBLikes" type="checkbox" checked> Açık</label><label class="orbit-b-quantity"><span>Eşik</span><input id="orbitBLikeThreshold" type="number" min="1" max="100000" value="100"> beğeni</label><label class="orbit-b-quantity"><span>Her eşikte</span><input id="orbitBLikeReward" type="number" min="1" max="100000" value="50"> kütle</label></div>
 <div class="orbit-b-rule"><div><strong>Takiple katılım</strong><small>Her yeni izleyici bir kez katılır</small></div><label class="orbit-b-switch"><input id="orbitBFollow" type="checkbox" checked> Açık</label></div>
 <button type="button" id="orbitBSave" class="orbit-b-save">Ayarları Kaydet</button><span id="orbitBSaveStatus" role="status"></span>
 </section>
 <section id="orbitB-tests" role="tabpanel" hidden>
 <p class="orbit-b-description">Denemeler hediye seçimini değiştirmez. Bağlantı olmadan da deneyebilirsin.</p>
 <div class="orbit-b-test"><div><strong>İstediğin kütleyle dene</strong><small>Yeni test profili · Can, güç ve çevre efekti bu kütleyle oluşur</small><div class="orbit-b-mass-presets"><button type="button" data-mass="300">300</button><button type="button" data-mass="500">500</button><button type="button" data-mass="1000">1.000</button><button type="button" data-mass="2500">2.500</button><button type="button" data-mass="5000">5.000</button></div></div><label class="orbit-b-quantity"><input id="orbitBTestMass" type="number" min="300" max="1000000" step="1" value="300"> kütle</label><button type="button" id="orbitBTestMassButton">Dene</button></div>
 <div class="orbit-b-test"><div><strong>Katılımcı ekle</strong><small>300 kütle · test profili</small></div><button type="button" data-test="join">Dene</button></div>
 <div class="orbit-b-test"><div><strong>Top ver</strong><small>Her top +50 kütle · oyunda sol tuşu basılı tut</small></div><button type="button" data-test="grow">Dene</button></div>
 <div class="orbit-b-test"><div><strong>Hızlandır</strong><small>Seçili profil · 5× hız · 15 saniye · H</small></div><button type="button" data-test="boost">Dene</button></div>
 <div class="orbit-b-test"><div><strong>Savaşı başlat</strong><small>Çarpışmalarda can azalır · Son kalan kazanır · P</small></div><button type="button" data-test="start">Dene</button></div>
 <p id="orbitBTestStatus" role="status"></p>
 </section></div>
 <footer><span>Sağ tuş: etrafa bak · Sol tuş: top ver · H: 5× · P: başlat · Q: görünüm</span><button type="button" data-close>Oyuna Dön</button></footer>
 </div>`;
 document.body.append(root);
 const gifts=$('displayGiftSettings');gifts.hidden=false;$('orbitB-gifts').append(gifts);
 const saveArea=document.createElement('div'),menuFooter=root.querySelector('.orbit-b-dialog>footer');saveArea.className='orbit-b-pref-save';saveArea.append($('orbitBSave'),$('orbitBSaveStatus'));menuFooter.insertBefore(saveArea,menuFooter.querySelector('button'));
 let active='gifts',previousFocus=null;
 function select(tab){active=['gifts','engagement','tests'].includes(tab)?tab:'gifts';saveArea.hidden=active!=='engagement';root.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===active;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});['gifts','engagement','tests'].forEach(id=>$('orbitB-'+id).hidden=id!==active);}
 function refresh(){
  $('orbitBStatus').textContent=$('connectionState')?.textContent||$('introStatus')?.textContent||'Yayın bağlantısı kapalı';
  $('orbitBConnect').disabled=$('connectButton')?.disabled===true;
 }
 function open(tab='gifts'){
  previousFocus=document.activeElement;root.hidden=false;select(tab);
  if($('orbitGameSettings'))$('orbitGameSettings').hidden=true;
  $('orbitBUsername').value=$('username')?.value||'';
  const p=window.OrbitControls?.getParticipation?.();if(p){$('orbitBChat').checked=p.chatEnabled!==false;$('orbitBLikes').checked=p.likesEnabled!==false;$('orbitBFollow').checked=p.followEnabled!==false;$('orbitBLikeThreshold').value=p.likeThreshold||100;$('orbitBLikeReward').value=p.likeReward||50;}
  refresh();root.querySelector('[data-tab="'+active+'"]').focus();
 }
 function close(){document.activeElement?.blur?.();root.hidden=true;$('displayGiftPicker').hidden=true;previousFocus?.focus?.();}
 window.OrbitMenu=Object.freeze({open,close,toggle(){root.hidden?open(active):close();},get isOpen(){return !root.hidden;}});
 root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>select(b.dataset.tab));root.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);
 root.querySelector('form').onsubmit=e=>{e.preventDefault();const username=$('orbitBUsername').value.trim().replace(/^@/,'');if(!username)return;$('username').value=username;if(window.OrbitControls?.connect)window.OrbitControls.connect(username);else $('connectForm').requestSubmit();refresh();};
 $('orbitBDisconnect').onclick=()=>{if(window.OrbitControls?.disconnect)window.OrbitControls.disconnect();else $('disconnectButton').click();refresh();};
 $('orbitBSave').onclick=()=>{
  const input=$('orbitBLikeThreshold'),reward=$('orbitBLikeReward');if(!input.reportValidity()||!reward.reportValidity())return;
  const api=window.OrbitControls;if(!api?.updateParticipation){$('orbitBSaveStatus').textContent='Ayarlar henüz hazır değil.';return;}
  try{api.updateParticipation({chatEnabled:$('orbitBChat').checked,likesEnabled:$('orbitBLikes').checked,followEnabled:$('orbitBFollow').checked,likeThreshold:Number(input.value),likeReward:Number(reward.value)});$('orbitBSaveStatus').textContent='Ayarlar kaydedildi.';}catch{$('orbitBSaveStatus').textContent='Ayarlar kaydedilemedi.';}
 };
 root.querySelectorAll('[data-test]').forEach(b=>b.onclick=()=>{const api=window.OrbitControls;if(!api)return;const action=b.dataset.test;let result;if(action==='join')result=api.joinTest?.();if(action==='grow')result=api.growSelected();if(action==='boost')result=api.boostSelected();if(action==='start')result=api.startBattle();$('orbitBTestStatus').textContent=result===false?'Önce oyunda bir profil seç.':'Deneme uygulandı.';});
 root.querySelectorAll('[data-mass]').forEach(b=>b.onclick=()=>{$('orbitBTestMass').value=b.dataset.mass;});
 $('orbitBTestMassButton').onclick=()=>{if(!$('orbitBTestMass').reportValidity())return;const result=window.OrbitControls?.previewMass(Number($('orbitBTestMass').value));$('orbitBTestStatus').textContent=result?'Test profili '+result.mass.toLocaleString('tr-TR')+' kütleyle eklendi.':'Deneme uygulanamadı.';};
 $('gameSettingsButton').addEventListener('click',()=>open(active));
 new MutationObserver(refresh).observe($('connectionState'),{childList:true,subtree:true,characterData:true});
 document.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  const editing=e.target?.closest?.('input,textarea,select,[contenteditable="true"]');
  if(e.key==='Escape'&&!root.hidden){e.preventDefault();close();return;}
  if(e.key.toLowerCase()==='b'&&!editing&&$('introScreen')?.classList.contains('hidden')){e.preventDefault();e.stopPropagation();window.OrbitMenu.toggle();}
 },true);
 for(const name of ['pointerdown','pointerup','pointermove','wheel','mousedown','contextmenu'])root.addEventListener(name,e=>{e.stopPropagation();if(name==='contextmenu')e.preventDefault();});
 root.addEventListener('keydown',e=>e.stopPropagation());
 addEventListener('orbit-feeding',e=>{const detail=e.detail||{},box=$('orbitFeedingStatus');if(!box)return;box.hidden=!detail.count;$('orbitFeedingCount').textContent=(Number(detail.count)||0).toLocaleString('tr-TR')+' TOP';$('orbitFeedingMass').textContent='+'+(Number(detail.mass)||0).toLocaleString('tr-TR')+' KÜTLE';box.classList.toggle('feeding-active',detail.active===true);});
})();
