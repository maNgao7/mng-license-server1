// Editor controls are local to the keyed game preview. The copied widget stays read-only.
export function mountProfilePicker({ render }) {
  const key = new URL(location.href).searchParams.get('key');
  if (!key) return { render() {}, destroy() {} };
  const endpoint = route => `./api/${route}?key=${encodeURIComponent(key)}`;
  let snapshot, side = 'right', group = 'all', people = [], liveConnected = false, limit = 40, closed = false, pending = false, signature = '';
  const controls = [];
  const cards = new Map();
  let refreshing = false;
  const refreshed=new Set();
  let portraitTimer,needPortraitRefresh=false;
  function refreshVisiblePortraits(){
    if(!dialog.open)return;
    const bounds=list.getBoundingClientRect();
    const names=[...cards].filter(([,card])=>{const r=card.button.getBoundingClientRect();return r.bottom>bounds.top&&r.top<bounds.bottom;}).map(([name])=>name).filter(name=>!refreshed.has(name)).slice(0,12);
    if(!names.length)return;names.forEach(name=>refreshed.add(name));
    void fetch(endpoint('portraits'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usernames:names})}).catch(()=>{});
  }
  // The editor can use the full control window while the broadcast stage stays compact.
  const previewFrame = window.frameElement;
  const dialogDocument = previewFrame?.matches('iframe[data-profile-editor]')
    ? previewFrame.ownerDocument
    : document;
  const dialog = dialogDocument.createElement('dialog');
  dialog.className = 'profile-dialog';
  dialog.innerHTML = `<div class="picker-heading"><h2 id="picker-title">Bir oyuncu seç</h2><button class="picker-close" aria-label="Seçim penceresini kapat">×</button></div><div class="picker-tabs" role="tablist" aria-label="Katılımcılar"><button role="tab" data-group="all">Tümü</button><button role="tab" data-group="gift">Hediye atanlar</button><button role="tab" data-group="chat">Yazanlar</button><button role="tab" data-group="like">Beğenenler</button></div><div class="picker-people"></div><p class="picker-status" role="status"></p>`;
  dialog.setAttribute('aria-labelledby', 'picker-title');
  const list = dialog.querySelector('.picker-people'), status = dialog.querySelector('.picker-status');
  list.addEventListener('scroll',()=>{clearTimeout(portraitTimer);portraitTimer=setTimeout(refreshVisiblePortraits,120);});
  const otherPlayer = state => (side === 'left' ? state?.opponent : state?.owner)?.username;
  async function select(username) {
    if (pending) return;
    pending = true;
    try {
      const response = await fetch(endpoint('live/player'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ side, username }) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Profil seçilemedi.');
      render(data.snapshot); dialog.close();
    } catch (error) { status.textContent = error.message; }
    finally { pending = false; }
  }
  function makeCard(username) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'picker-person';
    button.dataset.person = username;
    button.innerHTML = '<span class="picker-face"><span>👤</span><img alt="" loading="lazy"></span><span class="picker-quality"></span>';
    button.setAttribute('aria-label', 'Bu profili seç');
    button.addEventListener('click', () => select(username));
    const photo = button.querySelector('img');
    const quality = button.querySelector('.picker-quality');
    const local = new URL(`./api/portrait?username=${encodeURIComponent(username)}`, location.href);
    let source, timer;
    const setQuality = () => {
      quality.textContent = button.disabled ? 'SEÇİLİ' : Math.min(photo.naturalWidth, photo.naturalHeight) >= 512 ? 'HD' : '';
    };
    return {
      button,
      update(profile, selected) {
        button.disabled = selected;
        setQuality();
        let next = new URL(local);
        try { if (profile.avatarUrl) next = new URL(profile.avatarUrl, location.href); } catch {}
        if (source === next.href) return;
        source = next.href;
        clearTimeout(timer);
        delete photo.dataset.ready;
        let retry = 0;
        let current = next;
        photo.onload = () => { photo.dataset.ready = ''; setQuality(); };
        photo.onerror = () => {
          delete photo.dataset.ready;
          setQuality();
          if (current.origin !== local.origin || current.pathname !== local.pathname) {
            current = new URL(local);
            photo.src = current.href;
            return;
          }
          const delays = [350, 750, 1500, 3000];
          if (retry === delays.length) return;
          timer = setTimeout(() => {
            current.searchParams.set('retry', String(retry));
            photo.src = current.href;
          }, delays[retry++]);
        };
        photo.src = source;
      },
      dispose() {
        clearTimeout(timer);
        photo.onload = photo.onerror = null;
        button.remove();
      },
    };
  }
  function rows() {
    for (const button of dialog.querySelectorAll('[data-group]')) button.setAttribute('aria-selected', String(button.dataset.group === group));
    const other = otherPlayer(snapshot);
    const found = people.filter(p => group === 'all' ? p.observed : liveConnected && (group === 'gift' ? p.gifted || p.coins > 0 : group === 'chat' ? p.commented : p.totalLikes > 0));
    const visible = found.slice(0, limit);
    const nextSignature = JSON.stringify([side, group, liveConnected, limit, other, found.length,
      visible.map(({username, nickname, avatarUrl}) => [username, nickname, avatarUrl])]);
    if (signature === nextSignature) return;
    signature = nextSignature;
    const names = new Set(visible.map(profile => profile.username));
    for (const [username, card] of cards) {
      if (names.has(username)) continue;
      card.dispose();
      cards.delete(username);
    }
    const nodes = visible.map(profile => {
      let card = cards.get(profile.username);
      if (!card) {
        card = makeCard(profile.username);
        cards.set(profile.username, card);
      }
      card.update(profile, profile.username === other);
      return card.button;
    });
    if(!nodes.length){const empty=document.createElement('p');empty.className='picker-empty';empty.textContent=group!=='all'&&!liveConnected?'Bu liste aktif yayına bağlandığınızda dolacak.':group==='all'?'Yayına katılan veya etkileşim gönderen ilk izleyici burada görünecek.':group==='gift'?'Yayından hediye atanlar burada görünecek.':group==='chat'?'Yayından mesaj yazanlar burada görünecek.':'Yayından beğenenler burada görünecek.';nodes.push(empty);}
    if(found.length>limit){const more=document.createElement('button');more.className='picker-more';more.textContent='Daha fazla profil göster';more.onclick=()=>{limit+=40;rows();};nodes.push(more);}
    list.querySelector('.picker-empty, .picker-more')?.remove();
    nodes.forEach((node, index) => {
      const current = list.children[index];
      if (node !== current) list.insertBefore(node, current || null);
    });
    status.textContent=found.length+' profil · '+(side==='left'?'sol':'sağ')+' taraf';
    if(needPortraitRefresh&&cards.size){needPortraitRefresh=false;refreshVisiblePortraits();}
  }
  async function refresh() {
    if (closed || refreshing) return;
    refreshing = true;
    try {
      const response = await fetch(endpoint('participants'), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Katılımcı listesi alınamadı.');
      const data=await response.json();people=data.participants;liveConnected=data.liveConnected===true;if(!closed&&dialog.open)rows();
    } catch {
      signature = '';
      if (dialog.open) status.textContent = 'Katılımcı listesi alınamadı. Yeniden deneniyor…';
    }
    finally { refreshing = false; }
  }
  function clearCards() {
    for (const card of cards.values()) card.dispose();
    cards.clear();
  }
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearCards();
    controls.find(item => item.side === side)?.pick.focus({ preventScroll: true });
  });
  async function open(slot) {
    side = slot;
    refreshed.clear();needPortraitRefresh=true;
    group = 'all';
    limit = 40;
    signature = '';
    people = [];
    dialog.dataset.side = side;
    dialog.querySelector('h2').textContent = (side === 'left' ? 'Sol' : 'Sağ') + ' · Bir oyuncu seç';
    dialog.showModal();
    rows();
    list.scrollTop = 0;
    dialog.querySelector('[data-group="all"]').focus({ preventScroll: true });
    await refresh();
  }
  dialog.querySelector('.picker-close').onclick=()=>dialog.close();
  dialog.querySelector('.picker-tabs').onclick=event=>{const button=event.target.closest('[data-group]');if(button){group=button.dataset.group;limit=40;needPortraitRefresh=true;rows();list.scrollTop=0;}};
  function update(state){
    const previousOther = otherPlayer(snapshot);
    snapshot=state;const locked=!['idle','finished'].includes(state?.phase);
    for(const item of controls){const selected=item.side==='left'?state?.owner:state?.opponent;item.pick.disabled=locked;item.remove.disabled=locked;item.remove.hidden=!selected;item.pick.classList.toggle('has-player',!!selected);item.pick.textContent=selected?'Profili değiştir':'Bir oyuncu seç';}
    if(dialog.open){if(locked)dialog.close();else if(previousOther!==otherPlayer(state))rows();}
  }
  function installControls() {
    document.querySelector('.duel-stage').setAttribute('data-profile-editor', '');
    dialogDocument.body.append(dialog);
    for(const slot of ['left','right']){
      const card=document.querySelector('.duelist-'+slot),pick=document.createElement('button'),remove=document.createElement('button');
      pick.className='player-select';pick.type='button';pick.setAttribute('aria-haspopup','dialog');pick.setAttribute('aria-label',(slot==='left'?'Sol':'Sağ')+' oyuncu seç');pick.onclick=()=>open(slot);
      remove.className='player-remove';remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',(slot==='left'?'Sol':'Sağ')+' profili kaldır');
      remove.onclick=()=>{side=slot;void select(null);};card.append(pick,remove);controls.push({side:slot,pick,remove});
    }
    if (snapshot) update(snapshot);
  }
  // Authorization and picker readiness depend only on the local game.
  // A slow broadcast URL lookup must not prevent either side from opening.
  let initializing = false, denied = false;
  async function initialize() {
    if (closed || initializing || denied || controls.length) return;
    initializing = true;
    try {
      const response = await fetch(endpoint('participants'), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (response.status === 403) denied = true;
      if (!response.ok) return;
      await response.json();
      if (!closed) installControls();
    } catch {
      // The next tick retries transient failures.
    } finally { initializing = false; }
  }
  void initialize();
  const timer = setInterval(() => {
    if (!controls.length) void initialize();
    else if (dialog.open) void refresh();
  }, 1500);
  return {render:update,destroy(){closed=true;clearInterval(timer);clearTimeout(portraitTimer);clearCards();dialog.remove();for(const item of controls){item.pick.remove();item.remove.remove();}}};
}
