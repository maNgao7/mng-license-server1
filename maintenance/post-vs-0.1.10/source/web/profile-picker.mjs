// Editor controls are local to the keyed game preview. The copied widget stays read-only.
export function mountProfilePicker({ render }) {
  const key = new URL(location.href).searchParams.get('key');
  if (!key) return { render() {}, destroy() {} };
  const endpoint = route => `./api/${route}?key=${encodeURIComponent(key)}`;
  let snapshot, side = 'right', group = 'all', people = [], liveConnected = false, limit = 40, closed = false, selection, signature = '';
  const controls = [];
  const cards = new Map();
  let refreshing = false;
  const nextPortraitCheck = new Map();
  let portraitTimer, portraitRequest = false;
  function refreshVisiblePortraits() {
    if (!dialog.open || portraitRequest) return;
    const now = Date.now();
    const bounds = list.getBoundingClientRect();
    const names = [];
    for (const [name, card] of cards) {
      const rect = card.button.getBoundingClientRect();
      if (rect.bottom <= bounds.top || rect.top >= bounds.bottom || (nextPortraitCheck.get(name) || 0) > now) continue;
      names.push(name);
      nextPortraitCheck.set(name, now + (card.photoWidth() >= 512 ? 60000 : 18000));
      if (names.length === 12) break;
    }
    if (!names.length) return;
    portraitRequest = true;
    void fetch(endpoint('portraits'), { method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({usernames:names}), signal:AbortSignal.timeout(5000) })
      .then(response => { if (!response.ok) throw new Error('Fotoğraflar yenilenemedi.'); })
      .catch(() => names.forEach(name => nextPortraitCheck.set(name, Date.now() + 4000)))
      .finally(() => { portraitRequest = false; });
  }
  // The editor can use the full control window while the broadcast stage stays compact.
  const previewFrame = window.frameElement;
  const dialogDocument = previewFrame?.matches('iframe[data-profile-editor]')
    ? previewFrame.ownerDocument
    : document;
  const dialog = dialogDocument.createElement('dialog');
  dialog.className = 'profile-dialog';
  dialog.innerHTML = `<div class="picker-heading"><h2 id="picker-title">Bir oyuncu seç</h2><button class="picker-close" aria-label="Seçim penceresini kapat">×</button></div><div class="picker-tabs" role="tablist" aria-label="Katılımcılar"><button role="tab" data-group="all">Tümü</button><button role="tab" data-group="chat">Yazanlar</button><button role="tab" data-group="like">Beğenenler</button></div><div class="picker-people"></div><p class="picker-status" role="status"></p>`;
  dialog.setAttribute('aria-labelledby', 'picker-title');
  const joinedTab = dialogDocument.createElement('button');
  joinedTab.type = 'button'; joinedTab.role = 'tab'; joinedTab.dataset.group = 'queue'; joinedTab.textContent = 'Katılanlar';
  dialog.querySelector('.picker-tabs').prepend(joinedTab);
  const manual=document.createElement('form');manual.className='picker-manual';
  manual.innerHTML='<label>Kullanıcı adıyla ekle<input name="username" maxlength="64" placeholder="@kullaniciadi" autocomplete="off" required></label><button class="button button-quiet" type="submit">Profili getir</button>';
  let manualWarmTimer, manualWarmName='', manualWarmPromise=null;
  function warmManualPortrait(value) {
    const name=String(value||'').trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_.]{1,64}$/.test(name))return Promise.resolve(false);
    if(manualWarmName===name&&manualWarmPromise)return manualWarmPromise;
    manualWarmName=name;
    manualWarmPromise=fetch(endpoint('portraits'),{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({manualUsername:name}),signal:AbortSignal.timeout(5000)})
      .then(response=>response.ok).catch(()=>false);
    return manualWarmPromise;
  }
  manual.elements.username.addEventListener('input',()=>{
    clearTimeout(manualWarmTimer);
    const name=manual.elements.username.value.trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_.]{1,64}$/.test(name))return;
    manualWarmTimer=setTimeout(()=>{void warmManualPortrait(name);},650);
  });
  manual.addEventListener('submit',event=>{
    event.preventDefault();
    const name=manual.elements.username.value.trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_.]{1,64}$/.test(name)){status.textContent='Geçerli bir kullanıcı adı girin.';return;}
    clearTimeout(manualWarmTimer);
    // Selection itself starts or promotes the same lookup in the host.
    void select(name);
  });
  dialog.querySelector('.picker-tabs').before(manual);

  const list = dialog.querySelector('.picker-people'), status = dialog.querySelector('.picker-status');
  const selectionStatus = dialogDocument.createElement('p');
  selectionStatus.className = 'picker-status';
  selectionStatus.setAttribute('role', 'status');
  selectionStatus.hidden = true;
  manual.after(selectionStatus);
  list.addEventListener('scroll',()=>{clearTimeout(portraitTimer);portraitTimer=setTimeout(refreshVisiblePortraits,120);});
  const otherPlayer = state => (side === 'left' ? state?.opponent : state?.owner)?.username;
  async function select(username) {
    if (selection) return;
    const request = new AbortController();
    selection = request;
    selectionStatus.hidden = !username;
    selectionStatus.textContent = username ? '@' + username + ' seçiliyor…' : '';
    const submit = manual.querySelector('button');
    submit.disabled = true;
    try {
      const response = await fetch(endpoint('live/player'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ side, username }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Profil seçilemedi.');
      render(data.snapshot); dialog.close();
    } catch (error) {
      if (!request.signal.aborted) {
        selectionStatus.hidden = false;
        selectionStatus.textContent = error.name === 'TimeoutError' ? 'Profil seçimi zaman aşımına uğradı. Yeniden deneyin.' : error.message;
      }
    } finally {
      if (selection === request) selection = null;
      submit.disabled = false;
    }
  }
  function makeCard(username) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'picker-person';
    button.dataset.person = username;
    button.innerHTML = '<span class="picker-face"><span class="picker-initials" aria-hidden="true"></span><img alt="" loading="lazy"></span><span class="picker-handle"></span><span class="picker-quality"></span>';
    button.setAttribute('aria-label', '@' + username + ' profilini seç');
    button.addEventListener('click', () => select(username));
    const photo = button.querySelector('img');
    button.querySelector('.picker-initials').textContent = username.slice(0, 2).toUpperCase();
    button.querySelector('.picker-handle').textContent = '@' + username;
    const quality = button.querySelector('.picker-quality');
    const local = new URL(`./api/portrait?username=${encodeURIComponent(username)}&peek=1`, location.href);
    let source, timer;
    const photoWidth = () => photo.complete && photo.currentSrc === photo.src
      ? Math.min(photo.naturalWidth, photo.naturalHeight) : 0;
    const setQuality = () => { quality.textContent = button.disabled ? 'SEÇİLİ' : photoWidth() >= 512 ? 'HD' : 'HD hazırlanıyor'; };
    return {
      button,
      photoWidth,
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
        photo.onload = () => {
          if (Math.min(photo.naturalWidth, photo.naturalHeight) > 0) photo.dataset.ready = '';
          else delete photo.dataset.ready;
          setQuality();
        };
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
        setQuality();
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
    const found = people.filter(p => group === 'queue' ? p.joined : group === 'all' ? p.observed : liveConnected && (group === 'chat' ? p.commented : p.totalLikes > 0));
    if (group === 'queue') found.sort((a,b)=>(a.queueRank||0)-(b.queueRank||0));
    const visible = found.slice(0, limit);
    const nextSignature = JSON.stringify([side, group, liveConnected, limit, other, found.length,
      visible.map(({username, nickname, avatarUrl, avatarWidth}) => [username, nickname, avatarUrl, avatarWidth])]);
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
    if(!nodes.length){const empty=document.createElement('p');empty.className='picker-empty';empty.textContent=group!=='all'&&!liveConnected?'Bu liste aktif yayına bağlandığınızda dolacak.':group==='all'?'Sohbette yazan veya yayını beğenen izleyiciler burada görünür.':group==='chat'?'Sohbette mesaj yazanlar burada görünecek.':'Yayını beğenenler burada görünecek.';nodes.push(empty);}
    if(found.length>limit){const more=document.createElement('button');more.className='picker-more';more.textContent='Daha fazla profil göster';more.onclick=()=>{limit+=40;rows();};nodes.push(more);}
    list.querySelector('.picker-empty, .picker-more')?.remove();
    nodes.forEach((node, index) => {
      const current = list.children[index];
      if (node !== current) list.insertBefore(node, current || null);
    });
    status.textContent=visible.length+' / '+found.length+' profil · '+(side==='left'?'sol':'sağ')+' taraf';
    refreshVisiblePortraits();
  }
  async function refresh() {
    if (closed || refreshing) return;
    refreshing = true;
    try {
      const response = await fetch(endpoint('participants'), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Katılımcı listesi alınamadı.');
      const data=await response.json();people=data.participants;liveConnected=data.liveConnected===true;
      if(!closed&&dialog.open){rows();refreshVisiblePortraits();}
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
    selection?.abort();
    clearCards();
    controls.find(item => item.side === side)?.pick.focus({ preventScroll: true });
  });
  async function open(slot) {
    if (snapshot?.participation?.enabled ?? snapshot?.joinQueue?.enabled) return;
    side = slot;
    nextPortraitCheck.clear();
    group = 'all';
    limit = 40;
    signature = '';
    selectionStatus.hidden = true;
    selectionStatus.textContent = '';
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
  dialog.querySelector('.picker-tabs').onclick=event=>{const button=event.target.closest('[data-group]');if(button){group=button.dataset.group;limit=40;list.scrollTop=0;rows();}};
  function update(state){
    const previousOther = otherPlayer(snapshot);
    snapshot=state;
    const automatic = (state?.participation?.enabled ?? state?.joinQueue?.enabled) === true;
    for(const item of controls){const selected=item.side==='left'?state?.owner:state?.opponent;item.remove.hidden=automatic||!selected;item.pick.hidden=automatic;item.pick.classList.toggle('has-player',!!selected);item.pick.textContent=selected?'Profili değiştir':'Bir oyuncu seç';}
    if (automatic && dialog.open) dialog.close();
    if(dialog.open&&previousOther!==otherPlayer(state))rows();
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
  return {render:update,refreshPortraits(){if(dialog.open)void refresh();},destroy(){closed=true;selection?.abort();clearInterval(timer);clearTimeout(portraitTimer);clearTimeout(manualWarmTimer);clearCards();dialog.remove();for(const item of controls){item.pick.remove();item.remove.remove();}}};
}
