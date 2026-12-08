using System;
using System.IO;
using System.Linq;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using System.Text.RegularExpressions;
using BepInEx;
using HarmonyLib;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.SceneManagement;
using Fusion;
using LastCall.Player;
using LastCall.Shift;
using LastCall.Monster;
using LastCall.Noise;
using LastCall.Audio;
using LastCall.UI;
namespace TikMnG.Market {
 [BepInPlugin("com.tikmng.lastcallmarket","TikMnG Last Call Market","0.1.0")]
 public sealed class MarketPlugin : BaseUnityPlugin,IMarketMenuHost {
  internal static MarketPlugin Instance;
  internal static bool PanelOpen {get{return Instance!=null&&Instance.menu!=null&&Instance.menu.IsOpen;}}
  internal static bool EntranceActive {get{return Instance!=null&&(Instance.titleMenu==null||Instance.titleMenu.BlocksPlay);}}
  internal static bool CampaignFinished {get{return Instance!=null&&Instance.survival!=null&&Instance.survival.CampaignFinished;}}
  internal string GameRoot,DataRoot,Controls;
  MarketMenu menu;MarketSurvival survival;MarketPlayerHealth health;MarketMonsterDirector monsterDirector;Harmony harmony;float nextPoll,nextHide,nextDiagnostics;
  readonly MarketStartPolicy startup=new MarketStartPolicy();
  readonly MarketActionContinuity continuity=new MarketActionContinuity(Guid.NewGuid().GetHashCode()&int.MaxValue);
  internal bool ActionsBlocked {get{var d=Director();var p=LocalPlayer();return continuity.Blocked||CampaignFinished||(survival!=null&&survival.DeathActive)||(d!=null&&(d.Phase==MatchPhase.RunFail||d.Phase==MatchPhase.Results))||(p!=null&&p.GetComponent<PlayerHealth>().IsDead);}}
  int cancelledActions;
  static bool ControlCommand(MarketCommand c){return c.action!=null&&c.action.StartsWith("qa_",StringComparison.Ordinal);}
  bool CancelCommand(MarketCommand c){return continuity.Reject(settings.giftContinuity,c.actionEpoch,c.blockedAtEnqueue,ControlCommand(c));}
  void RecordCancellation(MarketCommand c){WriteJson(ReceiptPath(c.id),new{id=c.id,status="cancelled",action=c.action,message="Önceki tur eylemi · Hediye devamlılığı kapalı"});cancelledActions++;}
  void CancelWaiting(Queue<MarketCommand> queue){int count=queue.Count;for(int i=0;i<count;i++){var c=queue.Peek();if(CancelCommand(c)){RecordCancellation(c);queue.Dequeue();}else{queue.Dequeue();queue.Enqueue(c);}}}
  void MaintainContinuity(){try{if(!settings.giftContinuity){CancelWaiting(commands);CancelWaiting(scares);CancelWaiting(reversals);CancelWaiting(healthActions);CancelWaiting(stageActions);}WriteState();}catch(Exception e){gameStatus="Eylem tur kaydı: "+e.GetBaseException().Message;Logger.LogWarning(gameStatus);}}
  internal void ActionRoundBegan(){continuity.Begin();if(cameraVision!=null)cameraVision.ResetRound();if(survival!=null){notificationRound=survival.Round.Id;notifiedGifts.Clear();if(notifications!=null)notifications.ClearRound();Contributors.ResetRound(survival.Round.Id);}MaintainContinuity();}
  internal void ActionRoundEnded(){continuity.End();if(notifications!=null)notifications.ClearRound();MaintainContinuity();}
  MarketSettings settings=new MarketSettings();
  readonly List<MarketGift> gifts=new List<MarketGift>();
  readonly List<MarketSound> sounds=new List<MarketSound>();
  string bundledSounds;
  MarketSoundPreview soundPreview;
  MarketUserSoundLibrary userSounds;
  MarketGiftGuide giftGuide;
  string soundImportStatus="";
  internal MarketAvatarCache AvatarCache;
  internal readonly MarketContributors Contributors=new MarketContributors();
  MarketActionNotifications notifications;
  MarketStoryVoice story;
  MarketTitleMenu titleMenu;MarketAnnouncerVoice announcer;MarketCreatureAppearance appearance;
  MarketCameraFoley cameraFoley;
  MarketCameraPresentation cameraVision;
  string notificationRound="";
  readonly HashSet<string> notifiedGifts=new HashSet<string>(StringComparer.Ordinal);
  int soundStarts,soundCompletions,lastSoundBlocks;bool soundActive,soundLooping;
  string lastSoundId="",lastSoundCommand="";float lastSoundPercent,lastSoundDuration,lastSoundStart,lastSoundEnd;MarketSoundGain soundGain;
  readonly Queue<MarketCommand> commands=new Queue<MarketCommand>();
  readonly Queue<MarketCommand> scares=new Queue<MarketCommand>();
  readonly Queue<MarketCommand> reversals=new Queue<MarketCommand>();
  readonly Queue<MarketCommand> healthActions=new Queue<MarketCommand>();
  readonly Queue<MarketCommand> stageActions=new Queue<MarketCommand>();bool stageBusy;
  readonly Queue<MarketCommand> qaControls=new Queue<MarketCommand>();bool qaBusy;
  readonly DateTime processBegan=System.Diagnostics.Process.GetCurrentProcess().StartTime.ToUniversalTime();
  bool healthBusy;
  bool reverseBusy;
  string connection="Bağlı değil",gameStatus="Ana menü · B: Yayın ve eylemler";
  bool commandBusy,scareBusy,settingsBroken;int nativeNoiseEmissions;string lastNoiseId="";Vector3 lastNoisePosition;
  public MarketSettings Settings {get{return settings;}}
  public IList<MarketGift> Gifts {get{return gifts;}}
  public IList<MarketSound> Sounds {get{return sounds;}}
  public string SoundImportStatus {get{return userSounds!=null&&userSounds.Busy?userSounds.Status:soundImportStatus;}}
  public void ImportSound(){
   if(userSounds==null)throw new InvalidOperationException("Özel ses kütüphanesi hazırlanıyor.");
   StopSoundPreview();soundImportStatus="Ses seçiliyor…";
   userSounds.Import(ImportedSound,menu==null?null:menu.UserSoundImportName);
  }
  public void OpenUserSoundsFolder(){if(userSounds!=null)userSounds.OpenUserSoundsFolder();}
  public void ExportGiftGuide(){if(giftGuide!=null)giftGuide.Export(message=>{gameStatus=message;if(menu!=null)menu.GiftGuideNotice(message);});}
  void ImportedSound(MarketSoundImportResult result){
   soundImportStatus=result.Success?"Ses eklendi: "+result.Sound.title:result.Cancelled?"Ses seçimi iptal edildi.":"Ses eklenemedi: "+result.Error;
   if(result.Success){sounds.RemoveAll(x=>MarketUserSoundStore.IsCustomId(x.id));sounds.AddRange(userSounds.Entries);}
   if(menu!=null)menu.RefreshUserSoundList();
  }
  public string ConnectionStatus {get{return connection;}}
  public string GameStatus {get{return ReverseMouse!=null&&ReverseMouse.Remaining>0?"Fare bakışı ters · kalan "+Math.Ceiling(ReverseMouse.Remaining)+" saniye":gameStatus;}}
  public bool CanStart {get{var d=Director();return d!=null&&(d.Phase==MatchPhase.Lobby||d.RunOver);}}
  public void StartGame(){
   var d=Director();if(d==null||!CanStart||titleMenu!=null&&titleMenu.Starting)throw new InvalidOperationException("Market başlangıç alanı hazır değil.");
   menu.SetOpen(false);if(ReverseMouse!=null)ReverseMouse.ResetRound();
   startup.Admit();
   if(titleMenu!=null&&titleMenu.BlocksPlay)titleMenu.BeginPlay();
   if(announcer!=null)announcer.Say("good_luck");
   if(d.RunOver)d.RequestNewRun(false);
   if(health!=null)health.BeginRound();
   var player=LocalPlayer();
   if(startup.ShouldStart(d.Phase==MatchPhase.Lobby,player!=null&&player.Object!=null&&player.Object.IsValid))d.RequestStart();
   gameStatus="Yeni kaçış turu başlatılıyor";
  }
  internal void OpenLivePanel(){menu.SetOpen(true);}
  internal void WelcomeAnnouncer(){if(announcer!=null)announcer.Say("welcome");}
  internal void Announce(string id){if(announcer!=null)announcer.Say(id);}
  internal static bool EntranceSettings {get{return Instance!=null&&Instance.titleMenu!=null&&Instance.titleMenu.SettingsOpen;}}
  internal MarketSurvival Survival {get{return survival;}}
  internal MarketPlayerHealth Health {get{return health;}}
  internal void NarrateRecovery(){if(story!=null)story.NoteRecovery();}
  internal void NarrateCatch(){if(story!=null)story.NoteCatch();}
  internal void CloseForCatch(){if(menu!=null)menu.SetOpen(false);StopSoundPreview();}
  internal MarketJump Jump;
  MarketWindow window;
  MarketVoiceHearing voiceHearing;
  internal ReverseMouseInput ReverseMouse;
  internal void RestartPatrol(ShiftDirector director){if(ReverseMouse!=null)ReverseMouse.ResetRound();if(monsterDirector!=null){monsterDirector.ConfigurePopulation(survival==null?3:survival.CreatureCount);monsterDirector.RestartContinuousRound(director);}}
  internal MarketMicrophoneSettings MicrophoneSettings;
  internal bool QaWalking,QaSprinting;internal float QaWalkYaw;
  int qaWalkSteps,qaSprintSteps,qaWalkFrames,qaSprintFrames;
  float qaMaxStepLoudness,qaPeakWalkSpeed,qaPeakSprintSpeed;
  bool QA {get{return Environment.GetEnvironmentVariable("MARKET_QA")=="1";}}
  bool initialized;
  static ShiftDirector cachedDirector;static PlayerMotor cachedPlayer;
  static float nextDirectorLookup,nextPlayerLookup;
  void Awake(){Instance=this;}
  IEnumerator Start(){
   // BepInEx starts before Unity's font/text subsystem is ready. Creating an
   // InputField in Awake could crash inside native TextGenerator.Populate.
   yield return null;
   while(!SceneManager.GetActiveScene().isLoaded)yield return null;
   Initialize();initialized=true;
  }
  void Initialize(){
   Instance=this;GameRoot=Paths.GameRootPath;
   DataRoot=Environment.GetEnvironmentVariable("MARKET_USER_DATA");
   if(string.IsNullOrWhiteSpace(DataRoot))DataRoot=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"TikMnG","LastCallMarket","v1");
   DataRoot=Path.GetFullPath(DataRoot);Controls=Path.Combine(GameRoot,"control");
   foreach(var folder in new[]{DataRoot,Controls,Path.Combine(Controls,"inbox"),Path.Combine(Controls,"outbox"),Path.Combine(DataRoot,"receipts"),Path.Combine(DataRoot,"sounds")})Directory.CreateDirectory(folder);
   userSounds=gameObject.AddComponent<MarketUserSoundLibrary>();userSounds.Initialize(DataRoot);
   giftGuide=gameObject.AddComponent<MarketGiftGuide>();
   LoadSounds();sounds.AddRange(userSounds.Entries);soundImportStatus=userSounds.Status;
   AvatarCache=gameObject.AddComponent<MarketAvatarCache>();AvatarCache.Initialize(DataRoot);
   try{var path=Path.Combine(DataRoot,"tikmng-actions-v1.json");MarketDefaultSettings.Ensure(path,Path.Combine(Path.GetDirectoryName(typeof(MarketPlugin).Assembly.Location),"TikMnGAssets","default-actions-v1.json"),text=>Validate(JsonConvert.DeserializeObject<MarketSettings>(text)));if(File.Exists(path)){settings=JsonConvert.DeserializeObject<MarketSettings>(File.ReadAllText(path));Validate(settings);}}catch(Exception e){Logger.LogError("Ayarlar korunarak durduruldu: "+e.Message);settings=new MarketSettings();settingsBroken=true;gameStatus="Kayıt okunamadı; dosya korunuyor.";}
   // Only effects durably queued before playback may resume. An interrupted
   // applying effect is ambiguous and must never run a second time automatically.
   foreach(var file in Directory.GetFiles(Path.Combine(DataRoot,"receipts"),"*.json")){
    try{var saved=JsonConvert.DeserializeObject<MarketReceipt>(ReadSmall(file));
     if(saved.status=="queued"&&saved.command!=null){if(settings.giftContinuity)QueueCommand(saved.command);else RecordCancellation(saved.command);}
     else if(saved.status=="queued"||saved.status=="applying")WriteJson(file,new{id=saved.id,status="error",message="Oyun eylem sırasında kapandı; tekrar çalıştırılmadı."});
    }catch(Exception e){gameStatus="Eylem kaydı okunamadı: "+e.Message;Logger.LogWarning(gameStatus);}
   }
   try{
    var rows=JsonConvert.DeserializeObject<List<MarketGift>>(File.ReadAllText(Path.Combine(GameRoot,"TikMnGAssets","gifts.json")));
    foreach(var gift in rows)if(Regex.IsMatch(gift.id??"","^[0-9]{1,20}$")){gift.iconPath=Path.Combine("TikMnGAssets","gifts",gift.id+".png");gifts.Add(gift);}
   }catch(Exception e){Logger.LogWarning("Hediye kataloğu: "+e.Message);}
   MicrophoneSettings=new MarketMicrophoneSettings(DataRoot);
   ReverseMouse=new ReverseMouseInput();
   harmony=new Harmony("com.tikmng.lastcallmarket");harmony.PatchAll(typeof(MarketPatches));
   soundPreview=gameObject.AddComponent<MarketSoundPreview>();soundPreview.Initialize(ResolveSound);
   menu=gameObject.AddComponent<MarketMenu>();menu.Initialize(this);
   health=gameObject.AddComponent<MarketPlayerHealth>();health.Initialize();
   Jump=gameObject.AddComponent<MarketJump>();
   survival=gameObject.AddComponent<MarketSurvival>();survival.Initialize(DataRoot);
   monsterDirector=gameObject.AddComponent<MarketMonsterDirector>();monsterDirector.Initialize();
   appearance=gameObject.AddComponent<MarketCreatureAppearance>();appearance.Initialize();
   cameraFoley=gameObject.AddComponent<MarketCameraFoley>();
   cameraVision=gameObject.AddComponent<MarketCameraPresentation>();cameraVision.Initialize();
   gameObject.AddComponent<MarketStoreBranding>();
   voiceHearing=gameObject.AddComponent<MarketVoiceHearing>();voiceHearing.Initialize();
   window=gameObject.AddComponent<MarketWindow>();window.Initialize(DataRoot);
   notifications=gameObject.AddComponent<MarketActionNotifications>();notifications.Initialize(AvatarCache,id=>gifts.FirstOrDefault(g=>g.id==id||String.Equals(g.name,id,StringComparison.OrdinalIgnoreCase)));
   story=gameObject.AddComponent<MarketStoryVoice>();story.Initialize(DataRoot);
   announcer=gameObject.AddComponent<MarketAnnouncerVoice>();announcer.Initialize(DataRoot);
   titleMenu=gameObject.AddComponent<MarketTitleMenu>();titleMenu.Initialize(this);
   Application.runInBackground=true;
   if(QA)NoiseSystem.Emitted+=AuditMovementNoise;
   Logger.LogInfo("TIKMNG_MARKET_READY · offline sound survival; native AI retained");
  }
  static void Validate(MarketSettings value){
   if(value==null||value.schema!=1||value.rules==null||value.like==null||value.follow==null)throw new ArgumentException("Ayar biçimi desteklenmiyor.");
   if(value.escapeSeconds<1||value.escapeSeconds>86400||value.winGoal<1||value.winGoal>100000)throw new ArgumentException("Kaçış süresi 1–86400 saniye; WIN hedefi 1–100000 olmalı.");
   if(value.rules.Count>128)throw new ArgumentException("En fazla 128 hediye satırı kaydedilebilir.");
   var seen=new HashSet<string>();
   foreach(var rule in value.rules){if(rule==null||!Regex.IsMatch(rule.giftId??"","^[1-9][0-9]{0,19}$")||!seen.Add(rule.giftId)||!IsAction(rule.action))throw new ArgumentException("Hediye satırını kontrol edin; aynı hediye iki satırda olamaz.");ValidateAmount(rule.action,rule.amount);ValidateSound(rule.action,rule.soundId,true);MarketSoundOptions.Validate(rule.durationSeconds,rule.volumePercent);MarketSoundOptions.ValidateRange(rule.startSeconds,rule.endSeconds);}
   foreach(var item in new[]{value.like,value.follow}){if(!IsAction(item.action))throw new ArgumentException("Etkileşim eylemi geçersiz.");ValidateAmount(item.action,item.amount);ValidateSound(item.action,item.soundId,item.enabled);MarketSoundOptions.Validate(item.durationSeconds,item.volumePercent);MarketSoundOptions.ValidateRange(item.startSeconds,item.endSeconds);}
   if(value.like.threshold<1||value.like.threshold>100000)throw new ArgumentException("Beğeni eşiği 1–100.000 olmalı.");
  }
  static bool IsAction(string action){return action=="noise"||action=="jumpscare"||action=="reverse_mouse"||action=="health_add"||action=="health_remove"||IsStage(action);}
  static void ValidateAmount(string action,int amount){int max=action=="reverse_mouse"?3600:1000;if(amount<1||amount>max)throw new ArgumentException(action=="reverse_mouse"?"Ters fare süresi 1–3600 saniye olmalı.":"Eylem miktarı 1–1000 kez olmalı.");}
  static void ValidateSound(string action,string id,bool enabled){if(!string.IsNullOrEmpty(id)&&!Regex.IsMatch(id,"^[a-zA-Z0-9_-]{1,64}$"))throw new ArgumentException("Ses kimliği geçersiz.");}
  public void SaveSettings(MarketSettings value){if(settingsBroken)throw new InvalidOperationException("Okunamayan kayıt korunuyor; üzerine yazılmadı.");Validate(value);WriteJson(Path.Combine(DataRoot,"tikmng-actions-v1.json"),value);settings=JsonConvert.DeserializeObject<MarketSettings>(JsonConvert.SerializeObject(value));gameStatus="Eylemler kaydedildi; sonraki açılışta korunacak.";}
  public void ApplyRoundSettings(int seconds,int winGoal,bool stagedDifficulty){
   var next=JsonConvert.DeserializeObject<MarketSettings>(JsonConvert.SerializeObject(settings));next.escapeSeconds=seconds;next.winGoal=winGoal;
   next.stagedDifficulty=stagedDifficulty;SaveSettings(next);if(survival!=null)survival.ApplyEscapeSettings(seconds);gameStatus="Zorluk, kaçış süresi ve WIN hedefi kaydedildi.";
  }
  public void SetGiftContinuity(bool enabled){var next=JsonConvert.DeserializeObject<MarketSettings>(JsonConvert.SerializeObject(settings));next.giftContinuity=enabled;SaveSettings(next);if(!enabled)MaintainContinuity();}
  void Request(string action,string account){WriteJson(Path.Combine(Controls,"outbox","request-"+Guid.NewGuid().ToString("N")+".json"),new{id=Guid.NewGuid().ToString("N"),action=action,account=account});}
  public void Connect(string account){account=(account??"").Trim().TrimStart('@').ToLowerInvariant();if(!Regex.IsMatch(account,"^[a-z0-9_.]{2,32}$"))throw new ArgumentException("Geçerli yayın hesabını yazın.");settings.account=account;SaveSettings(settings);Request("connect",account);connection="Bağlantı isteği gönderildi";}
  public void Disconnect(){Request("disconnect",settings.account);connection="Bağlantı kesiliyor";}
  public void TestNoise(){if(commands.Count>=100)throw new InvalidOperationException("Deneme kuyruğu dolu.");QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action="test_noise",amount=1,sender="Deneme",source="test"});}
  public void TestSound(string soundId,float durationSeconds,float volumePercent,float startSeconds=0,float endSeconds=0){ValidateSound("noise",soundId,true);MarketSoundOptions.Validate(durationSeconds,volumePercent);MarketSoundOptions.ValidateRange(startSeconds,endSeconds);ResolveSound(soundId);QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action="noise",soundId=soundId,durationSeconds=durationSeconds,volumePercent=volumePercent,startSeconds=startSeconds,endSeconds=endSeconds,amount=1,sender="Deneme",source="test"});}
  public void PreviewSound(string soundId,float volumePercent,float startSeconds=0,float endSeconds=0){if(!PanelOpen)return;ValidateSound("noise",soundId,true);soundPreview.Play(soundId,volumePercent,startSeconds,endSeconds);}
  public void StopSoundPreview(){if(soundPreview!=null)soundPreview.Stop();}
  public void TestJumpscare(){var player=LocalPlayer();if(player==null||player.GetComponent<PlayerHealth>().IsDead)throw new InvalidOperationException("Jumpscare için canlı turu bekleyin.");StopSoundPreview();QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action="jumpscare",amount=1,sender="Deneme",source="test"});}
  public void TestReverseMouse(int seconds){ValidateAmount("reverse_mouse",seconds);QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action="reverse_mouse",amount=seconds,sender="Deneme",source="test"});}
  public void TestHealth(string action,int amount){if(action!="health_add"&&action!="health_remove")throw new ArgumentException("Can eylemi geçersiz.");ValidateAmount(action,amount);QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action=action,amount=amount,sender="Deneme",source="test"});}
  public void TestStage(string action,int amount){if(!IsStage(action))throw new ArgumentException("Etap eylemi geçersiz.");ValidateAmount(action,amount);StopSoundPreview();QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action=action,amount=amount,sender="Deneme",source="test"});}
  public void TestRule(MarketRule rule){
   if(rule==null||!IsAction(rule.action))throw new ArgumentException("Denenecek eylemi seçin.");
   ValidateAmount(rule.action,rule.amount);MarketSoundOptions.Validate(rule.durationSeconds,rule.volumePercent);MarketSoundOptions.ValidateRange(rule.startSeconds,rule.endSeconds);
   if(rule.action=="noise"&&!string.IsNullOrEmpty(rule.soundId)){ValidateSound(rule.action,rule.soundId,true);ResolveSound(rule.soundId);}
   var player=LocalPlayer();var director=Director();
   if(player==null||director==null||director.Phase!=MatchPhase.ShiftActive||player.GetComponent<PlayerHealth>().IsDead)throw new InvalidOperationException("Market hazırlanıyor; tur başladığında tekrar deneyin.");
   StopSoundPreview();QueueCommand(new MarketCommand{id="test-"+Guid.NewGuid().ToString("N"),action=rule.action=="noise"&&string.IsNullOrEmpty(rule.soundId)?"test_noise":rule.action,amount=rule.amount,soundId=rule.soundId,durationSeconds=rule.durationSeconds,volumePercent=rule.volumePercent,startSeconds=rule.startSeconds,endSeconds=rule.endSeconds,sender="Deneme",source="test"});
  }
  static bool IsHealth(string action){return action=="health_add"||action=="health_remove";}
  static bool IsStage(string action){return action=="stage_up"||action=="stage_down";}
  int PendingCount {get{return commands.Count+scares.Count+reversals.Count+healthActions.Count+stageActions.Count+qaControls.Count;}}
  void QueueCommand(MarketCommand command){if(!ValidId(command.id))throw new InvalidDataException("Geçersiz olay kimliği.");if(command.actionEpoch==0)command.actionEpoch=command.blockedAtEnqueue?-1:continuity.Epoch;if(CancelCommand(command)){RecordCancellation(command);return;}if(PendingCount>=100)throw new InvalidOperationException("Eylem kuyruğu dolu; kabul edilmiş işler korunuyor.");(QA&&ControlCommand(command)?qaControls:IsStage(command.action)?stageActions:IsHealth(command.action)?healthActions:command.action=="reverse_mouse"?reversals:command.action=="jumpscare"?scares:commands).Enqueue(command);}
  void Update(){
   if(!initialized)return;
   if(!PanelOpen&&soundPreview!=null&&soundPreview.Active)soundPreview.Stop();
   var current=Director();var local=LocalPlayer();
   if(survival!=null&&notificationRound!=survival.Round.Id){notificationRound=survival.Round.Id;notifiedGifts.Clear();if(notifications!=null)notifications.ClearRound();}
   if(!EntranceActive&&survival!=null){
    if(announcer!=null)announcer.Tick(survival.Round.Id,survival.Round.Phase,survival.Round.Remaining,survival.Round.Limit);
    if(story!=null)story.Tick(survival.Round.Id,survival.Round.Phase,survival.Round.Remaining,survival.Round.Limit,local!=null&&!local.GetComponent<PlayerHealth>().IsDead);
   }
   if(survival!=null)Contributors.ResetRound(survival.Round.Id);
   if(ReverseMouse.Remaining>0&&(current==null||current.Phase!=MatchPhase.ShiftActive||local==null||local.GetComponent<PlayerHealth>().IsDead))ReverseMouse.ResetRound();
   if(monsterDirector!=null)monsterDirector.Tick();
   if(Time.unscaledTime>=nextPoll){nextPoll=Time.unscaledTime+.1f;Poll();}
   if(QA&&!qaBusy&&qaControls.Count>0)StartCoroutine(Apply(qaControls.Dequeue()));
   bool playing=!EntranceActive&&!ActionsBlocked&&current!=null&&current.Phase==MatchPhase.ShiftActive;
   if(!commandBusy&&commands.Count>0&&(playing||QA&&commands.Peek().action.StartsWith("qa_",StringComparison.Ordinal)))StartCoroutine(Apply(commands.Dequeue()));
   if(playing){
    if(!stageBusy&&stageActions.Count>0&&health!=null&&!health.Catching)StartCoroutine(Apply(stageActions.Dequeue()));
    if(!scareBusy&&scares.Count>0)StartCoroutine(Apply(scares.Dequeue()));
    if(!reverseBusy&&reversals.Count>0)StartCoroutine(Apply(reversals.Dequeue()));
    if(!healthBusy&&healthActions.Count>0)StartCoroutine(Apply(healthActions.Dequeue()));
   }
   var director=Director();
   if(startup.ShouldStart(director!=null&&director.Phase==MatchPhase.Lobby,director!=null&&local!=null&&local.Object!=null&&local.Object.IsValid)){
    director.RequestStart();gameStatus="Market açılıyor · yaratıklar yayına bağlanmadan devriyeye çıkacak.";
   }
   if(Time.unscaledTime>=nextHide){nextHide=Time.unscaledTime+.5f;HideExtras();}
  }
  void HideExtras(){
   foreach(var type in new[]{typeof(LastCall.UI.AbilityBar),typeof(PhaseBoard),typeof(ShoppingListPanel),typeof(BriefingCard),typeof(ShiftTitleCard),typeof(FloorPlanHud),typeof(ScreenMarkers),typeof(CrewRoster),typeof(CrewNames)}){
    if(!typeof(Component).IsAssignableFrom(type))continue;
    foreach(var item in UnityEngine.Object.FindObjectsByType(type,FindObjectsInactive.Exclude))MarketPatches.HideGraphics((Component)item);
   }
  }
  internal static ShiftDirector Director(){
   if(cachedDirector!=null&&ShiftDirector.Ready(cachedDirector)&&cachedDirector.HasStateAuthority)return cachedDirector;
   if(Time.unscaledTime<nextDirectorLookup)return null;nextDirectorLookup=Time.unscaledTime+.2f;
   cachedDirector=UnityEngine.Object.FindObjectsByType<ShiftDirector>().FirstOrDefault(x=>ShiftDirector.Ready(x)&&x.HasStateAuthority);return cachedDirector;
  }
  internal static PlayerMotor LocalPlayer(){
   if(cachedPlayer!=null&&cachedPlayer.Object!=null&&cachedPlayer.Object.IsValid&&cachedPlayer.HasInputAuthority)return cachedPlayer;
   if(Time.unscaledTime<nextPlayerLookup)return null;nextPlayerLookup=Time.unscaledTime+.2f;
   cachedPlayer=UnityEngine.Object.FindObjectsByType<PlayerMotor>().FirstOrDefault(x=>x.Object!=null&&x.Object.IsValid&&x.HasInputAuthority);return cachedPlayer;
  }
  void Poll(){
   try{
    var statusPath=Path.Combine(Controls,"live-status.json");
    if(File.Exists(statusPath)){var status=JsonConvert.DeserializeObject<MarketLiveStatus>(ReadSmall(statusPath));connection=StatusText(status);}
    foreach(var path in Directory.GetFiles(Path.Combine(Controls,"inbox"),"command-*.json")){
     if(PendingCount>=100)break;
     var command=JsonConvert.DeserializeObject<MarketCommand>(ReadSmall(path));
     if(command==null||!ValidId(command.id))throw new InvalidDataException("Olay kimliği geçersiz.");
     if(command.actionEpoch==0&&!ControlCommand(command)&&File.GetLastWriteTimeUtc(path)<processBegan)command.blockedAtEnqueue=true;
     if(!File.Exists(ReceiptPath(command.id))){if(command.action=="jumpscare")AvatarCache.Prefetch(command.avatar);WriteJson(ReceiptPath(command.id),new{id=command.id,status="queued",command=command});QueueCommand(command);}
     File.Delete(path);
    }
    WriteState();
    if(Time.unscaledTime>=nextDiagnostics){nextDiagnostics=Time.unscaledTime+1;WriteDiagnostics();}
   }catch(Exception e){gameStatus=e.Message;Logger.LogWarning("Control: "+e.Message);}
  }
  static string StatusText(MarketLiveStatus status){
   if(status==null)return "Bağlı değil";
   DateTime heartbeat;if(!DateTime.TryParse(status.at,null,System.Globalization.DateTimeStyles.RoundtripKind,out heartbeat)||DateTime.UtcNow-heartbeat.ToUniversalTime()>TimeSpan.FromSeconds(8))return "Yayın bağlantısı hizmeti yanıt vermiyor";
   switch(status.status){case "connected":return "Bağlandı · @"+status.username;case "connecting":case "waiting":return "Bağlanıyor · "+status.message;case "error":return "Bağlantı hatası · "+status.message;default:return "Bağlı değil";}
  }
  static bool ValidId(string id){return Regex.IsMatch(id??"","^[a-zA-Z0-9_-]{1,100}$");}
  string ReceiptPath(string id){if(!ValidId(id))throw new InvalidDataException("Geçersiz olay kimliği.");return Path.Combine(DataRoot,"receipts",id+".json");}
  static string ReadSmall(string path){using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){if(file.Length>32768)throw new InvalidDataException("Denetim dosyası çok büyük.");using(var reader=new StreamReader(file))return reader.ReadToEnd();}}
  IEnumerator Apply(MarketCommand command){
   bool control=QA&&ControlCommand(command),stage=IsStage(command.action),scare=command.action=="jumpscare",reverse=command.action=="reverse_mouse",vital=IsHealth(command.action);if(control)qaBusy=true;else if(stage)stageBusy=true;else if(vital)healthBusy=true;else if(reverse)reverseBusy=true;else if(scare)scareBusy=true;else commandBusy=true;var work=ApplyInner(command);string failure=null;bool cancelled=false;
   try{
    while(true){
     if(CancelCommand(command)){cancelled=true;break;}
     if(!ControlCommand(command)&&ActionsBlocked){yield return null;continue;}
     bool more=false;object next=null;
     try{more=work.MoveNext();if(more)next=work.Current;}catch(Exception e){failure=e.Message;}
     if(failure!=null||!more)break;
     yield return next;
    }
   }finally{if(control)qaBusy=false;else if(stage)stageBusy=false;else if(vital)healthBusy=false;else if(reverse)reverseBusy=false;else if(scare)scareBusy=false;else commandBusy=false;var disposable=work as IDisposable;if(disposable!=null)disposable.Dispose();}
   if(cancelled){RecordCancellation(command);}
   else if(failure!=null){gameStatus=failure;Logger.LogWarning("Effect error: "+failure);WriteJson(ReceiptPath(command.id),new{id=command.id,status="error",message=failure});}
   else WriteJson(ReceiptPath(command.id),new{id=command.id,status="accepted",action=command.action,amount=command.amount});
  }
  IEnumerator ApplyInner(MarketCommand command){
   AudioClip clip=null,segment=null;GameObject playing=null;
   try{
    WriteJson(ReceiptPath(command.id),new{id=command.id,status="applying",note="Interrupted effects are never automatically replayed."});
    if(command.action=="qa_start_game"&&QA){StartGame();}
    else if(command.action=="qa_entrance_settings"&&QA){if(command.amount==1)titleMenu.OpenSettings();else titleMenu.CloseSettings();}
    else if(command.action=="qa_open_menu"&&QA){menu.SetOpen(true);}
    else if(command.action=="qa_close_menu"&&QA){menu.SetOpen(false);}
    else if(command.action=="qa_preview_sound"&&QA){PreviewSound(command.soundId,command.volumePercent);}
    else if(command.action=="qa_preview_stop"&&QA){StopSoundPreview();}
    else if(command.action=="qa_preview_cancel"&&QA){PreviewSound(command.soundId,command.volumePercent);StopSoundPreview();}
    else if(command.action=="qa_install_avatar"&&QA){AvatarCache.InstallQaPortrait(command.avatar,File.ReadAllBytes(Path.Combine(DataRoot,"qa-avatar.png")));}
    else if(command.action=="qa_contributor_fixture"&&QA){Contributors.Record(new MarketCommand{id=command.id,source="gift",sender=String.IsNullOrEmpty(command.sender)?"demo.viewer":command.sender,avatar=command.avatar,amount=1});}
    else if(command.action=="qa_microphone"&&QA){LastCall.Core.GameSettings.PushToTalk=command.amount!=0;}
    else if(command.action=="qa_window_mode"&&QA){window.SetBorderless(command.amount!=0);}
    else if(command.action=="qa_story_reload"&&QA){if(story!=null)story.ReloadSelection();}
    else if(command.action=="qa_presentation_guard"&&QA){using(MarketPresentationAudio.Begin()){double end=Time.realtimeSinceStartupAsDouble+1;while(Time.realtimeSinceStartupAsDouble<end)yield return null;}}
    else if(command.action=="qa_stamina"&&QA){
     var rules=new StaminaState(1,true,30);for(int i=0;i<6000;i++){rules=StaminaRules.Step(rules,true,.02f,new StaminaSettings(10,2,.5f,.25f));if(rules.Current!=10||rules.Exhausted||!StaminaRules.CanSprint(rules))throw new InvalidOperationException("Sınırsız stamina kontrolü geçmedi.");}gameStatus="Stamina denemesi geçti";
    }
    else if(command.action=="qa_move"&&QA){
     var player=LocalPlayer();if(player==null||player.GetComponent<PlayerHealth>().IsDead)throw new InvalidOperationException("Canlı deneme oyuncusu yok.");
     menu.SetOpen(false);QaWalkYaw=player.transform.eulerAngles.y;QaSprinting=command.amount==2;QaWalking=true;
     try{float until=Time.unscaledTime+Mathf.Clamp(command.durationSeconds,.5f,4);while(Time.unscaledTime<until){
      var velocity=player.GetComponent<NetworkCharacterController>().Velocity;velocity.y=0;
      if(player.CurrentGait==Gait.Sprint){qaSprintFrames++;qaPeakSprintSpeed=Mathf.Max(qaPeakSprintSpeed,velocity.magnitude);}
      else if(player.CurrentGait==Gait.Walk){qaWalkFrames++;qaPeakWalkSpeed=Mathf.Max(qaPeakWalkSpeed,velocity.magnitude);}
      yield return null;
     }}
     finally{QaWalking=false;QaSprinting=false;}
    }
    else if(command.action=="qa_pause_regression"&&QA){
     menu.SetOpen(false);
     var pause=UnityEngine.Object.FindObjectsByType<PauseMenu>().FirstOrDefault();if(pause==null)throw new InvalidOperationException("ESC menüsü hazır değil.");
     var root=AccessTools.Field(typeof(PauseMenu),"menuRoot").GetValue(pause) as GameObject;
     var panel=AccessTools.Field(typeof(PauseMenu),"settingsPanel").GetValue(pause) as SettingsPanel;
     AccessTools.Method(typeof(PauseMenu),"SetOpen").Invoke(pause,new object[]{true});
     float until=Time.unscaledTime+.7f;while(Time.unscaledTime<until)yield return null;
     if(!root.activeInHierarchy||!root.GetComponentsInChildren<UnityEngine.UI.Text>(true).Any(x=>x.enabled&&x.text.Length>0))throw new InvalidOperationException("ESC menü yazıları gizlendi.");
     AccessTools.Method(typeof(PauseMenu),"ShowSettings").Invoke(pause,new object[]{true});
     until=Time.unscaledTime+.7f;while(Time.unscaledTime<until)yield return null;
     if(!panel.gameObject.activeInHierarchy||!panel.GetComponentsInChildren<UnityEngine.UI.Text>(true).Any(x=>x.enabled&&x.text.Length>0))throw new InvalidOperationException("ESC ayar yazıları gizlendi.");
     AccessTools.Method(typeof(PauseMenu),"SetOpen").Invoke(pause,new object[]{false});gameStatus="ESC menüsü ve ayar görünürlüğü denemesi geçti";
    }
    else if((command.action=="qa_near_monster"||command.action=="qa_contact_monster"||command.action=="qa_hearing_emitter")&&QA){
     var player=LocalPlayer();var candidates=UnityEngine.Object.FindObjectsByType<MonsterAI>().Where(x=>x.Object!=null&&x.Object.IsValid);
     // QA-only emitter placement chooses a back-row native creature so that
     // the five-creature layout can prove measured 100m hearing coverage.
     // Native AI positions, hearing and navigation are never moved or faked.
     var monster=command.action=="qa_hearing_emitter"?candidates.OrderByDescending(x=>x.transform.position.z).FirstOrDefault():candidates.FirstOrDefault();
     if(player==null||monster==null)throw new InvalidOperationException("Deneme sahnesi hazır değil.");
     float distance=command.action=="qa_contact_monster"?2:14;
     UnityEngine.AI.NavMeshHit hit;if(!UnityEngine.AI.NavMesh.SamplePosition(monster.transform.position+Vector3.back*distance,out hit,command.action=="qa_contact_monster"?3:10,UnityEngine.AI.NavMesh.AllAreas))throw new InvalidOperationException("Yakında yürünebilir alan bulunamadı.");
     player.GetComponent<NetworkCharacterController>().Teleport(hit.position+Vector3.up*.1f,player.transform.rotation);
    }
    else if(command.action=="qa_advance"&&QA){if(command.amount<0||command.amount>600)throw new ArgumentException("QA süre aralığı geçersiz.");survival.FastForward(command.amount);}
    else if(command.action=="qa_toggle_timer"&&QA){survival.ToggleTimer();}
    else if(command.action=="qa_round_settings"&&QA){ApplyRoundSettings(command.amount,settings.winGoal,false);}
    else if(command.action=="qa_stage_mode"&&QA){ApplyRoundSettings(settings.escapeSeconds,settings.winGoal,command.amount!=0);}
    else if(command.action=="qa_continuity"&&QA){SetGiftContinuity(command.amount!=0);}
    else if(command.action=="qa_campaign_restart"&&QA){survival.RestartCampaign();}
    else if(command.action=="qa_exit_inside"&&QA){QaExitPosition(-Mathf.Clamp(command.amount,2,8));}
    else if(command.action=="qa_exit_outside"&&QA){QaExitPosition(2);}
    else if(command.action=="qa_walk_exit"&&QA){
     if(survival.ExitDoor==null)throw new InvalidOperationException("Çıkış hazır değil.");
     menu.SetOpen(false);QaWalkYaw=Quaternion.LookRotation(survival.ExitOutward).eulerAngles.y;QaWalking=true;
     string startedInRound=survival.Round.Id;
     try{float until=Time.unscaledTime+2.5f;while(Time.unscaledTime<until&&Director()!=null&&Director().Phase==MatchPhase.ShiftActive&&survival.Round.Id==startedInRound)yield return null;}
     finally{QaWalking=false;}
    }
    else if(command.action=="qa_catch"&&QA){var player=LocalPlayer();if(player==null)throw new InvalidOperationException("Oyuncu yok.");player.GetComponent<PlayerHealth>().Kill(null);}
    else if(command.action=="qa_new_round"&&QA){StartGame();}
    else if(command.action=="qa_ai_pause"&&QA){monsterDirector.SetQaPaused(true);}
    else if(command.action=="qa_ai_resume"&&QA){monsterDirector.SetQaPaused(false);}
    else if(command.action=="qa_jump"&&QA){if(!Jump.Request())throw new InvalidOperationException("Zıplamak için oyun açık ve oyuncu hayatta olmalı.");}
    else if(command.action=="qa_double_jump"&&QA){
     if(!Jump.Request())throw new InvalidOperationException("İlk zıplama kabul edilmedi.");
     double next=Time.unscaledTimeAsDouble+.11;while(Time.unscaledTimeAsDouble<next)yield return null;
     if(!Jump.Request())throw new InvalidOperationException("İkinci Space kabul edilmedi.");
     next=Time.unscaledTimeAsDouble+.8;while(Time.unscaledTimeAsDouble<next)yield return null;
    }
    else if(command.action=="qa_look"&&QA){var player=LocalPlayer();if(player==null)throw new InvalidOperationException();player.GetComponent<PlayerInputReader>().FaceTowards(player.transform.position+Vector3.up*(command.amount==1?20:1.6f)+player.transform.forward*(command.amount==1?2:20));}
    else if(command.action=="qa_zoom"&&QA){MarketCameraZoom.QaInput(command.amount!=0,command.volumePercent-180,command.durationSeconds);}
    else if(command.action=="qa_night_vision"&&QA){cameraVision.QaNightVision(command.amount!=0);}
    else if(command.action=="qa_camera_target"&&QA){
     var p=LocalPlayer();if(p==null)throw new InvalidOperationException("Kamera denemesi için oyuncu hazır değil.");
     var m=UnityEngine.Object.FindObjectsByType<MonsterAI>().Where(x=>x.Object!=null&&x.Object.IsValid).OrderByDescending(x=>(x.transform.position-p.transform.position).sqrMagnitude).FirstOrDefault();
     if(m==null)throw new InvalidOperationException("Kamera denemesi için yaratık hazır değil.");
     p.GetComponent<PlayerInputReader>().FaceTowards(m.transform.position+Vector3.up*1.6f);
    }
    else if(command.action=="qa_sign_inventory"&&QA){
     var rows=new List<object>();
     foreach(var sign in UnityEngine.Object.FindObjectsByType<LastCall.Store.LocalizedSign>())foreach(var text in sign.GetComponentsInChildren<UnityEngine.UI.Text>(true))rows.Add(new{kind="AisleSign",text=text.text,name=text.name,parent=text.transform.parent.name,active=text.gameObject.activeInHierarchy,position=new[]{text.transform.position.x,text.transform.position.y,text.transform.position.z},size=new[]{text.rectTransform.rect.width,text.rectTransform.rect.height},overflow=text.cachedTextGenerator.characterCountVisible<text.text.Length,logo=text.transform.parent.Find("TikMnG sign logo")!=null});
     foreach(var text in UnityEngine.Object.FindObjectsByType<TMPro.TMP_Text>())if(text is TMPro.TextMeshPro||text.canvas!=null&&text.canvas.renderMode==RenderMode.WorldSpace)rows.Add(new{kind=text.GetType().Name,text=text.text,name=text.name,parent=text.transform.parent==null?"":text.transform.parent.name,position=new[]{text.transform.position.x,text.transform.position.y,text.transform.position.z},size=new[]{text.rectTransform.rect.width,text.rectTransform.rect.height}});
     foreach(var text in UnityEngine.Object.FindObjectsByType<TextMesh>())rows.Add(new{kind="TextMesh",text=text.text,name=text.name,parent=text.transform.parent==null?"":text.transform.parent.name,position=new[]{text.transform.position.x,text.transform.position.y,text.transform.position.z}});
     WriteJson(Path.Combine(DataRoot,"qa-signs.json"),rows);
    }
    else if(command.action=="qa_import_sound"&&QA){
     string extension=command.soundId=="mp3"?"mp3":command.soundId=="ogg"?"ogg":"wav";
     MarketSoundImportResult imported=null;userSounds.ImportFile(Path.Combine(DataRoot,"qa-custom."+extension),x=>{imported=x;ImportedSound(x);},"Yerel deneme sesi "+extension);
     while(imported==null)yield return null;if(!imported.Success)throw new InvalidOperationException(imported.Error);
    }
    else if(command.action=="qa_rearview"&&QA){MarketRearView.QaInput(command.amount!=0,command.durationSeconds);}
    else if(command.action=="qa_reverse_probe"&&QA){ReverseMouseProbe.Run(this);}
    else if(command.action=="qa_quit"&&QA){Application.Quit();}
    else if(command.action=="test_noise"||command.action=="noise"&&string.IsNullOrEmpty(command.soundId)){
     if(command.amount<1||command.amount>1000)throw new ArgumentException("Deneme miktarı 1–1000 olmalı.");
     for(int n=0;n<command.amount;n++)Emit(command,true);
     Contributors.Record(command);Present(command,"Yerel Gürültü");
    }
    else if(IsStage(command.action)){
     if(command.amount<1||command.amount>1000000)throw new ArgumentException("Etap miktarı geçersiz.");
     bool changed=survival.ShiftStage(command.id,command.action=="stage_up"?command.amount:-command.amount);
     if(changed)Contributors.Record(command);
     Present(command,(changed?"Zorluk değişti":"Zorluk sınırında")+" · "+survival.Stage+" / 10");
     gameStatus="Zorluk "+survival.Stage+" / 10 · WIN değişmedi";
    }
    else if(IsHealth(command.action)){
     int beforeLives=health.Value.Lives;
     health.ApplyAction(command.action,command.amount);
     Contributors.Record(command);
     Present(command,(command.action=="health_add"?"Can artırıldı":"Can azaltıldı")+" · "+health.Value.Lives+" can");
     gameStatus=command.action=="health_remove"&&beforeLives==1?"Son can korunuyor · yalnız yaratık yakalarsa kaybedilir":(command.action=="health_add"?"Can artırıldı · ":"Can azaltıldı · ")+health.Value.Lives+" can";
    }
    else if(command.action=="reverse_mouse"){
     var player=LocalPlayer();var director=Director();
     if(player==null||director==null||director.Phase!=MatchPhase.ShiftActive||player.GetComponent<PlayerHealth>().IsDead)throw new InvalidOperationException("Ters fare için markette canlı bir tur başlatın.");
     ReverseMouse.Effect.Extend(command.id,command.amount,Time.realtimeSinceStartupAsDouble);
     Contributors.Record(command);
     Present(command,"Ters fare",2,true);
     gameStatus="Ters fare uygulandı; süre sonunda normal bakışa dönülür.";
    }
    else if(command.action=="jumpscare"){
     if(command.amount<1||command.amount>1000000)throw new ArgumentException("Jumpscare adedi geçersiz.");
     for(int n=0;n<command.amount;n++){
      if(LocalPlayer()==null)throw new InvalidOperationException("Önce markete girin.");
      int beforeScare=MarketJumpscare.Count;
      bool presented=false;
      var effect=MarketJumpscare.Show(command.avatar,command.sender);try{while(effect.MoveNext()){if(MarketJumpscare.Count>beforeScare){Contributors.Record(command);if(!presented){Present(command,"Jumpscare",2);presented=true;}}yield return effect.Current;}}finally{var disposable=effect as IDisposable;if(disposable!=null)disposable.Dispose();}
     }
    }
    else if(command.action=="noise"){
     if(command.amount<1||command.amount>1000000)throw new ArgumentException("Ses adedi geçersiz.");
     MarketSoundOptions.Validate(command.durationSeconds,command.volumePercent);
     MarketSoundOptions.ValidateRange(command.startSeconds,command.endSeconds);
     var sound=ResolveSound(command.soundId);
     using(var request=UnityWebRequestMultimedia.GetAudioClip(new Uri(sound).AbsoluteUri,AudioType.WAV)){
      var load=request.SendWebRequest();while(!load.isDone)yield return null;
      if(request.result!=UnityWebRequest.Result.Success)throw new IOException("Ses yüklenemedi: "+request.error);
      clip=DownloadHandlerAudioClip.GetContent(request);
     }
     if(clip==null||clip.length<=0||clip.length>120)throw new InvalidDataException("Ses süresi 0–120 saniye olmalı.");
     segment=MarketSoundSlice.Cut(clip,command.startSeconds,command.endSeconds);
     for(int n=0;n<command.amount;n++){
      var player=LocalPlayer();if(player==null)throw new InvalidOperationException("Oyuncu henüz markette değil.");
      var go=new GameObject("TikMnG Gift Sound");playing=go;SceneManager.MoveGameObjectToScene(go,player.gameObject.scene);go.transform.SetParent(player.transform,false);
      float duration=MarketSoundOptions.RangeDuration(clip.length,command.durationSeconds,command.startSeconds,command.endSeconds);
      var source=go.AddComponent<AudioSource>();source.clip=segment;source.spatialBlend=0;source.volume=1;source.playOnAwake=false;source.loop=duration>segment.length;
      var gain=go.AddComponent<MarketSoundGain>();gain.Multiplier=command.volumePercent/100f;soundGain=gain;
      lastSoundId=command.soundId;lastSoundCommand=command.id;lastSoundPercent=command.volumePercent;lastSoundDuration=duration;lastSoundStart=command.startSeconds;lastSoundEnd=MarketSoundOptions.SegmentEnd(clip.length,command.startSeconds,command.endSeconds);soundActive=true;soundLooping=source.loop;soundStarts++;source.Play();
      Contributors.Record(command);
      var soundInfo=sounds.FirstOrDefault(s=>s.id==command.soundId);Present(command,soundInfo==null?"Ses efekti":soundInfo.title,Mathf.Max(2,duration));
      double end=Time.realtimeSinceStartupAsDouble+duration,nextNoise=0;
      while(Time.realtimeSinceStartupAsDouble<end){
       player=LocalPlayer();var current=Director();
       if(player==null||current==null||current.Phase!=MatchPhase.ShiftActive||player.GetComponent<PlayerHealth>().IsDead)break;
       if(Time.realtimeSinceStartupAsDouble>=nextNoise&&command.volumePercent>0){Emit(command,false,command.volumePercent/100f);nextNoise=Time.realtimeSinceStartupAsDouble+.3;}
       yield return null;
      }
      source.Stop();lastSoundBlocks=gain.Blocks;soundActive=false;soundGain=null;soundCompletions++;
      UnityEngine.Object.Destroy(go);playing=null;
     }
     if(notifications!=null)notifications.End(command.id);
    }else throw new ArgumentException("Desteklenmeyen eylem.");
   }finally{if(command.action=="noise"&&notifications!=null)notifications.End(command.id);if(playing!=null){soundActive=false;soundGain=null;UnityEngine.Object.Destroy(playing);}if(segment!=null&&segment!=clip)UnityEngine.Object.Destroy(segment);if(clip!=null)UnityEngine.Object.Destroy(clip);}
  }
  void Present(MarketCommand command,string label,float seconds=2,bool reverse=false){
   // Presentation is independent of receipt/delivery: a failed card must never
   // replay or cancel a real sound, scare, life change or reverse-mouse action.
   try{
    if(notifications!=null)notifications.Show(command,label,seconds,reverse);
    if(command.source=="gift"&&notifiedGifts.Count<65536&&notifiedGifts.Add(command.id)&&story!=null)story.NoteGift();
   }catch(Exception e){Logger.LogWarning("Eylem sunumu: "+e.GetBaseException().Message);}
  }
  void QaExitPosition(float side){
   var player=LocalPlayer();var door=survival.ExitDoor;
   if(player==null||door==null)throw new InvalidOperationException("Çıkış hazır değil.");
   Vector3 target=door.Centre+survival.ExitOutward*side+Vector3.up*.15f;
   player.GetComponent<NetworkCharacterController>().Teleport(target,Quaternion.LookRotation(survival.ExitOutward));
   var input=player.GetComponent<PlayerInputReader>();if(input!=null)input.FaceTowards(door.Centre+Vector3.up*1.5f);
  }
  void LoadSounds(){
   bundledSounds=Path.Combine(Path.GetDirectoryName(typeof(MarketPlugin).Assembly.Location),"TikMnGAssets","sounds");
   try{sounds.AddRange(MarketSoundAssets.Load(bundledSounds));}
   catch(Exception e){gameStatus="Ses kataloğu yüklenemedi: "+e.Message;Logger.LogError(gameStatus);}
  }
  static string HashFile(string file){return MarketSoundAssets.HashFile(file);}
  string ResolveSound(string id){
   if(!Regex.IsMatch(id??"","^[a-zA-Z0-9_-]{1,64}$"))throw new InvalidOperationException("Bu eylem için ses efekti henüz seçilmedi.");
   if(MarketUserSoundStore.IsCustomId(id))return userSounds.ResolvePath(id);
   var bundled=sounds.FirstOrDefault(x=>x.id==id);
   var file=bundled!=null?Path.Combine(bundledSounds,bundled.file):Path.Combine(DataRoot,"sounds",id+".wav");
   if(!File.Exists(file))throw new FileNotFoundException("Seçilen ses dosyası yok.");
   if(bundled!=null&&HashFile(file)!=bundled.assetSha256)throw new InvalidDataException("Seçilen ses dosyası doğrulanamadı.");
   if(new FileInfo(file).Length>20*1024*1024)throw new InvalidDataException("Ses dosyası 20 MB sınırını aşıyor.");return file;
  }
  void Emit(MarketCommand command,bool audible,float strength=1){
   var player=LocalPlayer();var director=Director();
   if(player==null||director==null||director.Phase!=LastCall.Shift.MatchPhase.ShiftActive)throw new InvalidOperationException("Önce markette oyunu başlatın.");
   lastNoisePosition=player.transform.position+Vector3.up*1.6f;
   NoiseSystem.Emit(lastNoisePosition,10f*strength,player.gameObject,audible?SoundId.Whistle:SoundId.None);
   if(monsterDirector!=null)monsterDirector.HearActionSound(lastNoisePosition,player.gameObject,strength);
   nativeNoiseEmissions++;lastNoiseId=command.id;gameStatus="Gürültü oyuncunun bulunduğu yerde oluştu";
  }
  void WriteState(){
   var director=Director();var player=LocalPlayer();
   var monster=UnityEngine.Object.FindObjectsByType<MonsterAI>().FirstOrDefault(x=>x.Object!=null&&x.Object.IsValid);
   var exit=survival==null?null:survival.ExitDoor;
   WriteJson(Path.Combine(Controls,"state.json"),new{schema=1,at=DateTime.UtcNow.ToString("o"),ready=true,actionEpoch=continuity.Epoch,actionsBlocked=ActionsBlocked,giftContinuity=settings.giftContinuity,panelOpen=PanelOpen,phase=director==null?"title":director.Phase.ToString(),timeLeft=director==null?0:director.TimeLeft,goals=director==null?0:director.ListCount,stamina=player==null?-1:player.StaminaFraction,staminaSteps=MarketPatches.StaminaSteps,hiddenGraphics=MarketPatches.HudGraphicsHidden,player=player==null?null:Position(player.transform.position),dead=player!=null&&(bool)player.GetComponent<PlayerHealth>().IsDead,jumpscareCount=MarketJumpscare.Count,jumpscareActive=MarketJumpscare.Active,monster=monster==null?null:new{state=monster.State.ToString(),position=Position(monster.transform.position)},nativeNoiseEmissions=nativeNoiseEmissions,lastNoiseId=lastNoiseId,lastNoisePosition=Position(lastNoisePosition),status=gameStatus,survival=survival==null?null:new{phase=survival.Round.Phase,remaining=survival.Round.Remaining,roundId=survival.Round.Id,wins=survival.Wins,error=survival.Error,exit=exit==null?null:new{position=Position(exit.Centre),outward=Position(survival.ExitOutward),state=exit.State,jammed=exit.Jammed,width=exit.Width,height=exit.Height}},doors=QA?LastCall.Store.MarketDoor.Live.Where(x=>x!=null).Select(x=>new{name=x.name,position=Position(x.Centre),normal=Position(x.Normal),width=x.Width}).ToArray():null});
  }
  void WriteDiagnostics(){
   var player=LocalPlayer();var voice=player==null?null:player.GetComponent<PlayerVoice>();
   var monsters=UnityEngine.Object.FindObjectsByType<MonsterAI>().Where(x=>x.Object!=null&&x.Object.IsValid).ToArray();
   var hud=UnityEngine.Object.FindObjectsByType<MarketSurvivalHud>().FirstOrDefault();
   var canvas=hud==null?null:hud.GetComponentInChildren<Canvas>();
   WriteJson(Path.Combine(Controls,"diagnostics.json"),new{
    at=DateTime.UtcNow.ToString("o"),survivalHudVisible=canvas!=null&&canvas.gameObject.activeInHierarchy,
    automaticStartRequests=startup.Requests,
    entrance=titleMenu==null?null:titleMenu.Diagnostics,
    announcer=announcer==null?null:announcer.Diagnostics,
    window=window==null?null:window.Diagnostics,
    cameraZoom=MarketCameraZoom.Diagnostics,
    cameraFoley=cameraFoley==null?null:cameraFoley.Diagnostics,
    cameraVision=cameraVision==null?null:cameraVision.Diagnostics,
    userSounds=new{count=userSounds==null?0:userSounds.Entries.Count,status=SoundImportStatus,busy=userSounds!=null&&userSounds.Busy},
    rearView=MarketRearView.Diagnostics,
    rearWhistlesSuppressed=MarketPatches.RearWhistlesSuppressed,
    creatureAppearance=appearance==null?null:new{renderers=appearance.TrackedRenderers,materials=appearance.ClonedMaterials,recoloredPixels=appearance.RecoloredPixels,error=appearance.LastError},
    death=survival==null?null:survival.DeathDiagnostics,
    campaign=survival==null?null:survival.CampaignDiagnostics,
    stageTransition=survival==null?null:survival.TransitionDiagnostics,
    actionContinuity=new{enabled=settings.giftContinuity,epoch=continuity.Epoch,blocked=ActionsBlocked,cancelled=cancelledActions,pending=PendingCount},
    microphoneHearing=voiceHearing==null?null:voiceHearing.Diagnostics,
    soundRange=new{startSeconds=lastSoundStart,endSeconds=lastSoundEnd},
    contributors=new{roundId=Contributors.RoundId,senders=Contributors.SenderCount,events=Contributors.EventCount,overflow=Contributors.Overflowed},
    scareRendering=new{frames=MarketJumpscare.RenderFrames,duration=MarketJumpscare.Duration,error=MarketJumpscare.LastError},
    survivalTimer=survival==null?null:new{running=survival.Clock.Running,keyPresses=survival.TimerKeyPresses,limit=survival.Round.Limit,remaining=survival.Round.Remaining,configuredSeconds=settings.escapeSeconds,winGoal=settings.winGoal},
    noiseGraphics=MarketPatches.VisibleNoiseGraphics(),carts=UnityEngine.Object.FindObjectsByType<LastCall.Items.ShoppingCart>().Length,
    movement=player==null?null:new{gait=player.CurrentGait.ToString(),silentStrideQueries=MarketPatches.SilentStrideQueries,aiFootstepLoudness=0,walkSteps=qaWalkSteps,sprintSteps=qaSprintSteps,maxStepLoudness=qaMaxStepLoudness,walkFrames=qaWalkFrames,sprintFrames=qaSprintFrames,peakWalkSpeed=qaPeakWalkSpeed,peakSprintSpeed=qaPeakSprintSpeed},
    health=health==null?null:new{lives=health.Value.Lives,capacity=health.Value.Capacity,hitAge=double.IsNegativeInfinity(health.Value.LastHit)?9999:Time.unscaledTimeAsDouble-health.Value.LastHit},
    healthEffects=health==null?null:health.EffectsDiagnostics,
    catchRecovery=health==null?null:health.Diagnostics,
    exitGuideVisible=survival!=null&&survival.GuideVisible,
    exitLighting=survival==null?null:survival.ExitLighting,
    roundCycle=survival==null?null:new{started=survival.RoundsStarted,automaticRestarts=survival.AutomaticRestarts,centre=Position(survival.Centre),idealCentre=Position(survival.IdealCentre)},
    jump=Jump==null?null:new{count=Jump.Count,landings=Jump.Landings,inFlight=Jump.InFlight,peakRise=Jump.PeakRise,bursts=Jump.Bursts,burstMetres=Jump.BurstTravelled},
    reverseMouse=ReverseMouse==null?null:ReverseMouse.Diagnostics,
    patrol=monsterDirector==null?null:monsterDirector.DiagnosticState,
    microphone=new{recorderActive=MicrophoneLevel.RecorderActive,live=MicrophoneLevel.Live,peak=MicrophoneLevel.Peak,deviceCount=Microphone.devices.Length,pushToTalk=LastCall.Core.GameSettings.PushToTalk,open=MarketMicrophoneInput.IsOpen,toggles=MarketMicrophoneInput.ToggleCount,captureEnabled=MarketMicrophoneInput.CaptureEnabled,gameNoise=voice==null?0:voice.CurrentNoise,talking=voice!=null&&voice.Talking},
    audio=new{master=AudioListener.volume,sfx=LastCall.Core.GameSettings.SfxVolume,effectsMultiplier=1.2,selectedSounds=sounds.Count,soundActive=soundActive,soundLooping=soundLooping,soundStarts=soundStarts,soundCompletions=soundCompletions,lastSoundId=lastSoundId,lastSoundCommand=lastSoundCommand,volumePercent=lastSoundPercent,durationSeconds=lastSoundDuration,gainMultiplier=soundGain==null?lastSoundPercent/100f:soundGain.Multiplier,filterBlocks=soundGain==null?lastSoundBlocks:soundGain.Blocks},
    soundPreview=soundPreview==null?null:soundPreview.Diagnostics,
    actionNotifications=notifications==null?null:notifications.Diagnostics,
    storyVoice=story==null?null:story.Diagnostics,
    presentationAudio=new{microphoneSuppressed=MarketPresentationAudio.SuppressMicrophone},
    jumpscarePresentation=new{active=MarketJumpscare.Active,count=MarketJumpscare.Count,volumePercent=MarketJumpscare.VolumePercent,gainMultiplier=MarketJumpscare.GainMultiplier,filterBlocks=MarketJumpscare.FilterBlocks,portraitVisible=MarketJumpscare.PortraitVisible,portraitShows=MarketJumpscare.PortraitShows,sender=MarketJumpscare.LastSender,portraitSize=MarketJumpscare.PortraitSize,renderFrames=MarketJumpscare.RenderFrames,duration=MarketJumpscare.Duration,audioCue=MarketScareAudio.LastCue,audioSeconds=MarketScareAudio.LastSeconds,audioStarts=MarketScareAudio.Starts,lastError=MarketJumpscare.LastError},
    avatars=AvatarCache==null?null:AvatarCache.Diagnostics,
    monsters=monsters.Select(x=>new{state=x.State.ToString(),position=Position(x.transform.position),visibleMeshes=x.GetComponentsInChildren<Renderer>().Count(y=>y.enabled&&y.gameObject.activeInHierarchy),onNavMesh=x.GetComponent<UnityEngine.AI.NavMeshAgent>()!=null&&x.GetComponent<UnityEngine.AI.NavMeshAgent>().isOnNavMesh}).ToArray()
   });
  }
  static float[] Position(Vector3 p){return new[]{p.x,p.y,p.z};}
  void AuditMovementNoise(NoiseEvent noise){
   var player=LocalPlayer();if(player==null||noise.Source!=player.gameObject)return;
   if(noise.Sound==SoundId.FootstepWalk)qaWalkSteps++;
   else if(noise.Sound==SoundId.FootstepSprint)qaSprintSteps++;
   else if(noise.Sound!=SoundId.FootstepSneak)return;
   qaMaxStepLoudness=Mathf.Max(qaMaxStepLoudness,noise.Loudness);
  }
  internal static void WriteJson(string path,object value){
   MarketAtomicFile.Write(path,System.Text.Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(value)));
  }
  void OnDestroy(){MarketRearView.ResetRound();NoiseSystem.Emitted-=AuditMovementNoise;if(harmony!=null)harmony.UnpatchSelf();cachedDirector=null;cachedPlayer=null;nextDirectorLookup=nextPlayerLookup=0;Instance=null;}
 }
 internal sealed class MarketCommand {public string id,action,soundId,sender,avatar,source,giftName,giftId;public int actionEpoch;public bool blockedAtEnqueue;public int amount=1;public float durationSeconds=0,volumePercent=180,startSeconds=0,endSeconds=0;}
 internal sealed class MarketLiveStatus {public string status,username,message,roomId,at;}
 internal sealed class MarketReceipt {public string id,status;public MarketCommand command;}
}
