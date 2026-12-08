using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text.Json;
using System.Runtime.InteropServices;
using System.Linq;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 public static class GameControl {
  // +80% native crop work per frame. One shared soft time budget still bounds
  // both queues; native harvest/growth and per-command remainders stay authoritative.
  public const double CropWorkSpeedMultiplier=1.8;
  public const double CropWorkBudgetMs=2.0*CropWorkSpeedMultiplier;
  public const int PlantSlotsPerFrame=922,CollectSlotsPerFrame=116,CropScansPerFrame=461;
  sealed class PendingAction:Exception {public PendingAction(string text):base(text){}}
  static long creatureAt;static int restoredToolTier=-1;static Command lastPlantGift;
  public sealed class Command {public string Id{get;set;}public string Action{get;set;}public int Amount{get;set;}public string Text{get;set;}public string Sender{get;set;}public string SenderHandle{get;set;}public string Source{get;set;}public int TriggerCount{get;set;}public string GiftName{get;set;}public string GiftId{get;set;}public int GiftCount{get;set;}public int Triggers{get;set;}public string Avatar{get;set;}public string SourceFile;public long IssuedAtMs{get;set;}internal bool NoticeShown;internal NativeCreatures.PlantingShield PlantProtection;}
  public sealed class View {public string CarrotText="HAVUÇ · GEZEGEN BEKLENİYOR",BagText="ÇANTA · 0 / ∞",ToolText="B · Yayın ve eylemler";}
  static IntPtr player,field,world;static int frame,round;static IntPtr oldField;static long sold;static long lastWorkNotice;static readonly Queue<Command> queue=new Queue<Command>();static readonly HashSet<string> receipts=new HashSet<string>();
  static readonly Queue<int> empty=new Queue<int>();static readonly HashSet<int> emptySet=new HashSet<int>();static readonly Queue<Command> plantQueue=new Queue<Command>();static readonly Queue<Command> collectQueue=new Queue<Command>();
  static readonly HashSet<string> queuedIds=new HashSet<string>();static readonly Queue<Command> helperQueue=new Queue<Command>();static int helperLeft;static long helperAt;
  static Command activePlant,activeCollect,activeHelper;
  static bool captureQa;
  static long appearanceOrbitStarted;
  static long appearanceOrbitEnds;
  static long captureHarvestAt,captureHarvestEnd;
  static long captureToolEnds;
  static NativeWorkCommand Stored(Command c){
   if(c==null)return null;
   string text=c.Text;
   if(!string.IsNullOrEmpty(c.Sender)||!string.IsNullOrEmpty(c.SenderHandle)||!string.IsNullOrEmpty(c.Source)||
    !string.IsNullOrEmpty(c.GiftId)||c.Triggers>0||!string.IsNullOrEmpty(c.Avatar)||c.NoticeShown)
    text=JsonSerializer.Serialize(new{sender=c.Sender,senderHandle=c.SenderHandle,source=c.Source,triggerCount=c.TriggerCount,
     gift=c.GiftName,giftId=c.GiftId,count=c.GiftCount,avatar=c.Avatar,triggers=c.Triggers,noticeShown=c.NoticeShown,issuedAtMs=c.IssuedAtMs});
   return new NativeWorkCommand{Id=c.Id,Action=c.Action,Amount=c.Amount,Text=text};
  }
  static string StoredString(JsonElement obj,string key){JsonElement v;return obj.TryGetProperty(key,out v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;}
  static int StoredInt(JsonElement obj,string key){JsonElement v;int amount;return obj.TryGetProperty(key,out v)&&v.ValueKind==JsonValueKind.Number&&v.TryGetInt32(out amount)?amount:0;}
  static Command Restored(NativeWorkCommand c){
   if(c==null)return null;
   var command=new Command{Id=c.Id,Action=c.Action,Amount=c.Amount,Text=c.Text};
   if(!string.IsNullOrEmpty(c.Text)&&c.Text.StartsWith("{"))try{
    using(var d=JsonDocument.Parse(c.Text)){
     var obj=d.RootElement;
     command.Sender=StoredString(obj,"sender");command.SenderHandle=StoredString(obj,"senderHandle");
     command.Source=StoredString(obj,"source");command.TriggerCount=StoredInt(obj,"triggerCount");
     command.GiftName=StoredString(obj,"gift");command.GiftId=StoredString(obj,"giftId");command.GiftCount=StoredInt(obj,"count");
     JsonElement issued;long issuedAt;command.IssuedAtMs=obj.TryGetProperty("issuedAtMs",out issued)&&issued.TryGetInt64(out issuedAt)?issuedAt:0;
     command.Avatar=StoredString(obj,"avatar");command.Triggers=StoredInt(obj,"triggers");JsonElement shown;command.NoticeShown=obj.TryGetProperty("noticeShown",out shown)&&shown.ValueKind==JsonValueKind.True;
    }
   }catch(JsonException){}
   return command;
  }
  static string NextJobId(string id){using(var sha=System.Security.Cryptography.SHA256.Create())return BitConverter.ToString(sha.ComputeHash(System.Text.Encoding.UTF8.GetBytes(id+":next"))).Replace("-","").ToLowerInvariant();}
  static bool WorldAction(string action){return Array.IndexOf(new[]{"viewer_join","prison","prison_release","plant","collect","helper_timed","big_helper_timed","giant_helper_timed","helper_series","big_helper_series","giant_helper_series","equip","equip_tier","upgrade_tool","downgrade_tool","creature","plant_creature","machine","creature_series","unlock_tools","fart_small","fart_big"},action)>=0;}
  public static NativeWorkState CaptureWork(){return new NativeWorkState{ToolTier=NativeToolProgression.HasSelection?NativeToolProgression.CurrentTier:restoredToolTier,LastPlantGift=PendingPlantTotal>0?Stored(lastPlantGift):null,PrisonSeconds=NativePrison.Remaining,PrisonPosition=NativePrison.Origin,Queue=queue.Where(c=>WorldAction(c.Action)).Select(Stored).ToList(),PlantQueue=plantQueue.Select(Stored).ToList(),CollectQueue=collectQueue.Select(Stored).ToList(),HelperQueue=helperQueue.Select(Stored).ToList(),Receipts=new List<string>(receipts),PendingPlant=pendingPlant,PendingCollect=pendingCollect,CurrentPlantRequested=currentPlantRequested,CurrentCollectRequested=currentCollectRequested,HelperLeft=helperLeft,ActivePlant=Stored(activePlant),ActiveCollect=Stored(activeCollect),ActiveHelper=Stored(activeHelper)};}
  public static void RestoreReceipts(NativeWorkState state){foreach(var id in state.Receipts)receipts.Add(id);}
  public static void DetachWorldWork(bool removeQueued){
   if(removeQueued){var keep=queue.Where(c=>!WorldAction(c.Action)).ToArray();queue.Clear();foreach(var c in keep)queue.Enqueue(c);queuedIds.Clear();foreach(var c in keep)queuedIds.Add(c.Id);}
   plantQueue.Clear();collectQueue.Clear();helperQueue.Clear();receipts.Clear();pendingPlant=pendingCollect=currentPlantRequested=currentCollectRequested=helperLeft=0;activePlant=activeCollect=activeHelper=null;empty.Clear();emptySet.Clear();NearbyPlanting.Reset();NearbyRemoval.Reset();NativeHelpers.Reset();NativeViewerRabbits.Reset();NativeCreatures.Reset();NativeSpecialHarvest.Reset();NativeToolProgression.Reset();restoredToolTier=-1;lastPlantGift=null;NativePrison.Reset();NativeFart.Reset();
  }
  public static void RestoreWork(NativeWorkState state){restoredToolTier=state.ToolTier;lastPlantGift=Restored(state.LastPlantGift);NativePrison.Restore(state.PrisonSeconds,state.PrisonPosition);RestoreReceipts(state);foreach(var c in state.Queue){if(!queuedIds.Contains(c.Id)){queue.Enqueue(Restored(c));queuedIds.Add(c.Id);}}foreach(var c in state.PlantQueue)plantQueue.Enqueue(Restored(c));foreach(var c in state.CollectQueue)collectQueue.Enqueue(Restored(c));foreach(var c in state.HelperQueue)helperQueue.Enqueue(Restored(c));pendingPlant=state.PendingPlant;pendingCollect=state.PendingCollect;currentPlantRequested=state.CurrentPlantRequested;currentCollectRequested=state.CurrentCollectRequested;helperLeft=state.HelperLeft;activePlant=Restored(state.ActivePlant);activeCollect=Restored(state.ActiveCollect);activeHelper=Restored(state.ActiveHelper);}
  static readonly string[] names={"El · En üst seviye","Kuantum Yaba","Havuç Süpürgesi","Fırlatıcı","Güç Çekici"};
  static string ToolName(int id){return NativeToolProgression.HasSelection&&ToolProgression.Tool(NativeToolProgression.CurrentTier)==id?NativeToolProgression.Name+" · "+(NativeToolProgression.CurrentTier+1)+"/"+ToolProgression.Count:id>=0&&id<names.Length?names[id]:"Toplama Aleti";}
  static string root,io,lastBridgeMessage;static View view=new View();static Stopwatch timer=Stopwatch.StartNew();static long lastIO;static int pendingPlant,pendingCollect;static int currentCollectRequested,currentPlantRequested;static string lastResult="Hazır";static long sequence;static bool initialized;
  // A bridge heartbeat proves only that IPC is alive. A separate connected
  // status with a verified room is required; old files cannot keep LIVE green.
  internal static string ReadBridgeMessage(string folder,DateTime utcNow){
   const string unavailable="Yayın: bağlantı kapalı. Yayın durumu doğrulanamıyor.";
   try{
    string file=Path.Combine(folder,"bridge-status.json");
    if(!File.Exists(file)||new FileInfo(file).Length>16384)return unavailable;
    using(var d=JsonDocument.Parse(File.ReadAllText(file))){
     var value=d.RootElement;string state=StoredString(value,"status"),message=StoredString(value,"message");
     if(state=="connected"||state=="connecting"){
      string beat=Path.Combine(folder,"bridge-ready.json");
      if(!File.Exists(beat)||new FileInfo(beat).Length>1024)return unavailable;
      using(var b=JsonDocument.Parse(File.ReadAllText(beat))){
       JsonElement at;long stamp;
       if(!b.RootElement.TryGetProperty("at",out at)||!at.TryGetInt64(out stamp))return unavailable;
       double age=(utcNow-DateTimeOffset.FromUnixTimeMilliseconds(stamp).UtcDateTime).TotalSeconds;
       if(age< -2||age>5)return unavailable;
      }
      if(state=="connected"&&!System.Text.RegularExpressions.Regex.IsMatch(StoredString(value,"roomId")??"",@"^[1-9][0-9]{0,31}$"))return unavailable;
     }else if(state=="waiting")return "Yayın: hesap şu anda canlı yayında değil. Yeni yayın bekleniyor.";
     else if(state!="disconnected"&&state!="error")return unavailable;
     return message!=null&&message.StartsWith("Yayın:")&&message.Length<=512?message:unavailable;
    }
   }catch{return unavailable;}
  }
  static IntPtr Cl(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet",name);}
  static IntPtr Net(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet.Net",name);}
  public static void Initialize(string folder){root=folder;io=Path.Combine(root,"control");Directory.CreateDirectory(io);Directory.CreateDirectory(Path.Combine(io,"inbox"));Directory.CreateDirectory(Path.Combine(io,"outbox"));string data=Environment.GetEnvironmentVariable("CARROT_USER_DATA");if(string.IsNullOrWhiteSpace(data))data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"TikMnG","CarrotPlanet",WorldSetup.StorageSchema);RoundSettings.Initialize(data);NativeToolProgression.Install(ToolProgression.StrikeAreaPolicy.MonotonicFloor);captureQa=Environment.GetEnvironmentVariable("CARROT_QA")=="1";initialized=true;}
  public static void Enqueue(string action,int amount,string text){if(queue.Count>=128)throw new Exception("Eylem kuyruğu dolu; bekleyin.");queue.Enqueue(new Command{Id="local-"+Guid.NewGuid().ToString("N"),Action=action,Amount=amount,Text=text});}
  public static void RememberEmpty(int i){if(emptySet.Add(i)){empty.Enqueue(i);if(empty.Count>200000)emptySet.Remove(empty.Dequeue());}}
  public static View State(){return view;}
  public static long CollectedTotal {get;private set;}
  public static long PendingPlantTotal {get{return (long)pendingPlant+plantQueue.Sum(c=>(long)c.Amount)+queue.Where(c=>(c.Action=="plant"||c.Action=="plant_creature")&&c.Amount>0&&c.Amount<=WorkJournal.MaxAmount&&!receipts.Contains(c.Id)).Sum(c=>(long)c.Amount);}}
  public static bool HasPendingPlant {get{return PendingPlantTotal>0;}}
  public static Command PendingPlantGift {get{return PendingPlantTotal>0?lastPlantGift:null;}}
  public static int CurrentToolTier {get{return NativeToolProgression.CurrentTier;}}
  public static string CurrentToolName {get{return NativeToolProgression.Name;}}
  static int completedRefills;
  static void FinishRoundTick(){
   if(completedRefills!=WorldSetup.CompletedRefills){
    completedRefills=WorldSetup.CompletedRefills;round++;
    // Spatial caches only. Accepted jobs, active remainders, queued IDs and
    // receipts belong to the same world and survive the in-place new round.
    empty.Clear();emptySet.Clear();NearbyPlanting.Reset();NearbyRemoval.Reset();
    if(pendingCollect>0&&player!=IntPtr.Zero)NearbyRemoval.Begin(field,Position());
    GameCheckpoint.Changed(true);
   }
   bool ready=player!=IntPtr.Zero&&world!=IntPtr.Zero&&WorldSetup.Ready&&!GameCheckpoint.Blocked&&!GameCheckpoint.PendingClose&&!GameCheckpoint.CloseCommitted;
   int remaining=ready?N.Int(N.Call(field,"get_GrownCount")):0;
   RoundFinish.Advance(player==IntPtr.Zero?IntPtr.Zero:field,ready,remaining,HasPendingPlant);
  }
  static void Atomic(string file,string value){var tmp=file+".tmp";File.WriteAllText(tmp,value);if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);}
  static void StateFile(string value){try{Atomic(Path.Combine(io,"state.json"),value);}catch(IOException e){if((e.HResult&65535)!=32&&(e.HResult&65535)!=33)throw;}}
  static void Bridge(string action,string text){Atomic(Path.Combine(io,"outbox",(++sequence).ToString("D12")+".json"),JsonSerializer.Serialize(new Command{Id=Guid.NewGuid().ToString("N"),Action=action,Text=text}));}
  static bool Seen(string id){if(string.IsNullOrEmpty(id)||id.Length>200)throw new Exception("Geçersiz eylem kimliği.");if(receipts.Contains(id))return true;if(receipts.Count>=50000)throw new Exception("Oturum eylem sınırına ulaştı; güvenli yeni oturum açın.");return false;}
  static void RequireWorld(){if(player==IntPtr.Zero||field==IntPtr.Zero)throw new Exception("Önce Oyuna Başla ile gezegene girin.");if(!WorldSetup.Ready)throw new Exception("Gezegen hazır değil: "+WorldSetup.Failure);if(GameCheckpoint.Blocked)throw new Exception("Bekleyen eylem kaydı doğrulama bekliyor.");if(!N.Bool(N.Call(player,"get_IsHost")))throw new Exception("Eylemler yalnız kendi önizleme gezegeninizde kullanılabilir.");}
  static byte[] Position(){var transform=N.Call(player,"get_transform");return N.CopyUnboxed(N.Call(transform,"get_position"),12);}
  static void SelectTool(int id){if(Array.IndexOf(ModRules.HarvestTools,id)<0)throw new Exception("Bu modda beş toplama aleti var.");var tools=N.Call(player,"get_Tools");NativeToolProgression.SelectFamily(player,id);if(N.Byte(N.Call(tools,"get_Tool"))!=id)throw new Exception("Alet seçilemedi; oyun hazır olunca tekrar deneyin.");lastResult="Eldeki alet: "+ToolName(id);}
  static void Execute(Command command){
   if(Seen(command.Id))return;ExecuteCore(command);if((command.Action=="plant"||command.Action=="plant_creature")&&command.Source=="gift"&&(lastPlantGift==null||command.IssuedAtMs<=0||command.IssuedAtMs>=lastPlantGift.IssuedAtMs))lastPlantGift=Restored(Stored(command));receipts.Add(command.Id);if(WorldAction(command.Action))GameCheckpoint.Changed(true);
  }
  static void ExecuteCore(Command command){
   var action=command.Action;
   if(action=="qa_fart_dash"){
    if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");
    RequireWorld();NativeFart.QaDoubleSpace(player);return;
   }
   if(action=="qa_capture_upgrade"){
    if(!captureQa)throw new InvalidOperationException("Geliştirme çekimi bu oturumda etkin değil.");
    RequireWorld();
    var ui=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiRoot"),"get_Instance");
    var table=N.Call(ui,"get_UpgradeTable");
    if(command.Amount<0){N.Call(table,"SetVisible",A.B(false));return;}
    var all=N.StaticRef(Cl("Catalog"),"Upgrades");
    int count=(int)Marshal.ReadInt64(all,24);
    int selected=Math.Min(count-1,command.Amount);
    if(command.Text=="vacuum"){
     for(int i=0;i<count;i++){
      var definition=Marshal.ReadIntPtr(all,32+i*IntPtr.Size);
      string id=N.ReadText(N.RefField(definition,"Id"));
      if(id.IndexOf("vac",StringComparison.OrdinalIgnoreCase)>=0){selected=i;break;}
     }
    }
    if(selected>=0)N.Call(table,"Open",A.Ref(Marshal.ReadIntPtr(all,32+selected*IntPtr.Size)));
    return;
   }
   if(action=="qa_capture_run"){
    if(!captureQa)throw new InvalidOperationException("Koşu çekimi bu oturumda etkin değil.");
    RequireWorld();SelectTool(0);
    NativeMovement.QaCaptureRun(player);
    captureHarvestAt=timer.ElapsedMilliseconds+240;
    captureHarvestEnd=captureHarvestAt+2300;
    return;
   }
   if(action=="qa_capture_appearance"){
    if(!captureQa||player!=IntPtr.Zero)throw new InvalidOperationException("Görünüm çekimi bu oturumda etkin değil.");
    var appearance=CaptureAppearance();
    if(!N.Bool(N.Call(appearance,"get_Visible")))N.Call(appearance,"Open",A.Ref(IntPtr.Zero));
    appearanceOrbitStarted=timer.ElapsedMilliseconds;
    appearanceOrbitEnds=appearanceOrbitStarted+4200;
    return;
   }
   if(action=="qa_capture_tool"){
    if(!captureQa)throw new InvalidOperationException("Alet çekimi bu oturumda etkin değil.");
    RequireWorld();
    var tools=N.Call(player,"get_Tools");
    int equipped=N.Byte(N.Call(tools,"get_Tool"));
    if(equipped==0){NativeHandHarvest.QaUse(player,field,Position());return;}
    N.Call(tools,"Aim",A.Ref(field));
    if(equipped==1||equipped==2)captureToolEnds=timer.ElapsedMilliseconds+1400;
    if(equipped==3)N.Call(tools,"Launch");
    if(equipped==4)N.Call(tools,"CallStrike");
    return;
   }
   if(action=="qa_tool_hit"){
    if(!captureQa)throw new InvalidOperationException("Alet testi bu oturumda etkin değil.");
    RequireWorld();int tool=N.Byte(N.Call(N.Call(player,"get_Tools"),"get_Tool"));var point=NativeHarvestAim.FrontPoint(player);
    if(tool==2)N.Call(player,"RpcLogic___CmdVacuum___828333146",A.Bytes(point),A.F(.2f),A.B(true));
    else if(tool==3)N.Call(N.Static(Net("NetContent"),"get_Instance"),"LauncherBlast",A.Bytes(point),A.Ref(player),A.B(false),A.B(true));
    else if(tool==4)N.Call(N.Static(Net("NetContent"),"get_Instance"),"StrikeBlast",A.Bytes(point),A.Ref(player));
    else throw new InvalidOperationException("Bu deneme süpürge, roketatar veya güç çekici içindir.");
    lastResult="Gerçek alet hasadı denendi.";return;
   }
   if(action=="qa_world_audit"){if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");Atomic(Path.Combine(io,"world-audit.json"),JsonSerializer.Serialize(WorldSetup.AuditTemplates()));lastResult="Gerçek havuç alanları denetlendi.";return;}
   if(action=="qa_world_geometry"){if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");Atomic(Path.Combine(io,"world-geometry.json"),JsonSerializer.Serialize(WorldSetup.AuditSelectionGeometry()));return;}
   if(action=="qa_gift_image"){if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");NativeUi.OpenPanel();NativeMenu.QaChoose(command.Text??"5655");lastResult="Hediye görseli gösterildi.";return;}
   if(action=="qa_buy_upgrade"){
    if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");
    RequireWorld();
    if(!N.Bool(N.Call(world,"ServerBuy",A.Ref(player),A.I(command.Amount))))throw new Exception("Deneme geliştirmesi satın alınamadı.");
    lastResult="Deneme geliştirmesi alındı.";return;
   }
   if(action=="qa_pause"){
    if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");
    var ui=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiRoot"),"get_Instance");
    N.Call(N.Call(ui,"get_Pause"),"SetVisible",A.B(command.Amount!=0));return;
   }
   if(action=="qa_special_sample"||action=="qa_special_walk"){
    if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");
    RequireWorld();var samples=NativeSpecialHarvest.FindNearby(field,player);
    Atomic(Path.Combine(io,"special-samples.json"),JsonSerializer.Serialize(samples));
    if(action=="qa_special_walk"){
     var sample=System.Linq.Enumerable.FirstOrDefault(samples,s=>s.Kind==command.Text);
     if(sample==null)throw new Exception("Yakında istenen özel havuç bulunamadı.");
     var position=new byte[12];Buffer.BlockCopy(BitConverter.GetBytes(sample.X),0,position,0,4);Buffer.BlockCopy(BitConverter.GetBytes(sample.Y+.7f),0,position,4,4);Buffer.BlockCopy(BitConverter.GetBytes(sample.Z),0,position,8,4);
     N.Call(N.Call(N.RefField(player,"_body"),"get_Body"),"set_position",A.Bytes(position));
    }
    return;
   }
   if(action=="qa_harvest_near"){RequireWorld();foreach(var index in NearbyPlanting.QaGrown(field,Position(),Math.Max(1,Math.Min(512,command.Amount))))N.Call(player,"ServerHarvest",A.I(index),A.F(1000000f),A.I(0));lastResult="Yakındaki gerçek havuç hasadı denendi.";return;}
   if(action=="qa_paw"){RequireWorld();NativeHandHarvest.QaUse(player,field,Position());lastResult="El hasadı: "+NativeHandHarvest.LastCount;return;}
   if(action=="open_panel"){NativeUi.OpenPanel();return;}
   if(action=="qa_close_panel"||action=="qa_map_toggle"){if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");NativeUi.ClosePanel();if(action=="qa_map_toggle")N.Static(Cl("MapView"),"Cycle");return;}
   if(action=="qa_station"||action=="qa_outside"){if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");RequireWorld();var spot=N.Static(Cl("Stations"),action=="qa_station"?"SpawnPoint":"Outside",A.I(0));var body=N.Call(N.RefField(player,"_body"),"get_Body");N.Call(body,"set_position",A.Bytes(N.CopyUnboxed(spot,12)));var forward=new byte[12];Buffer.BlockCopy(BitConverter.GetBytes(action=="qa_station"?-1f:1f),0,forward,8,4);var hall=N.Static(Cl("Stations"),"Hall",A.I(0));var facing=N.CopyUnboxed(N.Call(hall,"TransformDirection",A.Bytes(forward)),12);var camera=N.Call(player,"get_Camera");N.Call(camera,"Face",A.Bytes(facing));N.SetField(camera,"_pitch",BitConverter.GetBytes(0f));N.SetField(camera,"_distance",BitConverter.GetBytes(5f));lastResult="Test konumu ayarlandı.";return;}
   if(action=="quit"){if(WorldSetup.Refilling)throw new PendingAction("Yeni tur kaydı hazırlanıyor; kapanış sırada.");N.Static(Cl("Session"),"Quit");return;}
   if(action=="open_producer"){Bridge(action,"");lastResult="Yapımcı sayfası açılıyor…";return;}
   if(action=="download_gift_poster"){Bridge(action,"");lastResult="Hediye görseli İndirilenler'e kaydediliyor…";return;}
   if(action=="connect"||action=="disconnect"||action=="open_rules"||action=="reload_rules"){Bridge(action,command.Text??"");lastResult=action=="connect"?"Yayın bağlantısı isteniyor…":"Bağlantı komutu alındı.";return;}
   if(action=="continue"||action=="new"){
    try{NativeGameStart.Open(action=="new");lastResult="Gezegen yükleniyor…";NativeUi.StartResult(true,lastResult);}
    catch(Exception e){NativeUi.StartResult(false,e.Message);throw;}
    return;
   }
   RequireWorld();
   if(action=="viewer_join"){
    bool joined;try{joined=NativeViewerRabbits.Join(world,player,field,Position(),command.Amount,command.SenderHandle,command.Sender,command.Avatar,command.IssuedAtMs);}
    catch(NativeViewerRabbits.CapacityWait e){throw new PendingAction(e.Message);}
    lastResult=joined?"İzleyici tavşan "+command.Amount+" saniyeliğine katıldı.":"Bu izleyici tavşan zaten topluyor.";
    if(joined)Announce(command,"TAVŞAN KATILDI · "+command.Amount+" SANİYE");
    return;
   }
   if(action=="fart_small"||action=="fart_big"){
    if(command.Amount<1||command.Amount>1000000)throw new Exception("Miktar 1–1.000.000 arasında olmalı.");
    if(!NativeFart.TryLaunch(player,action=="fart_big",command.Amount))throw new PendingAction("Osuruk uçuşunun hazır olması bekleniyor.");
    lastResult=action=="fart_big"?"Büyük osuruk fırlatması başladı.":"Küçük osuruk fırlatması başladı.";
    ActionToast.Add(command,action=="fart_big"?"BÜYÜK OSURUK":"KÜÇÜK OSURUK");return;
   }
   if(action=="prison"||action=="prison_release"){
    if(command.Amount<1||command.Amount>1000000)throw new Exception("Hapis süresi 1–1.000.000 saniye arasında olmalı.");
    if(action=="prison"){
     NativePrison.Add(player,command.Amount);
     lastResult=command.Amount+" saniye hapis eklendi.";
     ActionToast.Add(command,"+"+command.Amount+" SANİYE HAPİS");
    }else{
     double released=NativePrison.Release(command.Amount);
     lastResult=NativePrison.Seconds>0?"Hapis süresi azaltıldı.":"Artık özgürsün!";
     ActionToast.Add(command,released>0?"−"+Math.Ceiling(released)+" SANİYE HAPİS":"ZATEN ÖZGÜRSÜN");
    }
    return;
   }
   if(action=="equip"){SelectTool(command.Amount);return;}
   if(action=="equip_tier"){NativeToolProgression.SetTier(player,command.Amount);lastResult="Eldeki alet: "+NativeToolProgression.Name;return;}
   if(action=="upgrade_tool"||action=="downgrade_tool"){NativeToolProgression.Observe(player);int current=NativeToolProgression.CurrentTier;int next=NativeToolProgression.Shift(player,action=="upgrade_tool"?1:-1,command.Amount);lastResult="Eldeki alet: "+ToolName(ToolProgression.Tool(next));ActionToast.Add(command,next==current?"ALET SINIRINDA":Math.Abs(next-current)+" KADEME "+(next>current?"YÜKSELTTİ":"DÜŞÜRDÜ"));return;}
   if(action=="unlock_tools"){lastResult="Bütün aletler zaten açık; eylemden seçebilirsiniz.";return;}
   
   if(action=="helper_timed"||action=="big_helper_timed"||action=="giant_helper_timed"||action=="helper_series"||action=="big_helper_series"||action=="giant_helper_series"){
    int copies=Math.Max(1,command.Triggers);int seconds=command.Amount/copies;
    if(seconds<1||seconds>3600||command.Amount%copies!=0)throw new Exception("Robot süresi 1–3.600 saniye arasında olmalı.");
    if(copies>1&&queue.Count>=126)throw new PendingAction("Robot sırasının tamamlanması bekleniyor.");
    int tier=action.StartsWith("giant_")?2:action.StartsWith("big_")?1:0;
    byte[] position=Position();
    if(action=="giant_helper_series")position=NativeHelpers.GiantSiblingPoint(position,copies);
    string sender=NoticeIdentity.DisplayName(command.Sender,command.SenderHandle);
    if(sender.Length==0)sender=string.IsNullOrEmpty(command.Source)?"Deneme":"İzleyici";
    var spawn=NativeHelpers.SpawnTimed(world,player,position,seconds,command.Avatar??"",sender,tier);
    if(!spawn.Success)throw new PendingAction(spawn.Message);
    if(copies>1){var extra=Restored(Stored(command));extra.Id=NextJobId(command.Id);extra.Action=tier==2?"giant_helper_series":tier==1?"big_helper_series":"helper_series";extra.Amount=seconds*(copies-1);extra.Triggers=copies-1;extra.NoticeShown=true;queue.Enqueue(extra);}
    string robot=tier==2?"DEV ROBOT":tier==1?"BÜYÜK ROBOT":"ROBOT";
    lastResult=seconds+" saniyelik "+robot.ToLowerInvariant()+" yardımı başladı.";Announce(command,robot+" · "+seconds+" SANİYE");return;
   }
   if(action=="plant_creature"){
    if(command.Amount<1||command.Amount>1000000)throw new Exception("Miktar 1–1.000.000 arasında olmalı.");
    if(plantQueue.Count>=64)throw new PendingAction("Ekim kuyruğunda yer açılması bekleniyor.");
    // Planting must not wait for the native wildlife cap. Commit both bounded
    // continuations with the parent receipt; only the creature retries spawning.
    // Work announces the parent when the first carrot is actually planted.
    var protection=new NativeCreatures.PlantingShield(false);
    var planting=Restored(Stored(command));planting.Action="plant";planting.PlantProtection=protection;
    var creature=Restored(Stored(command));creature.Id=NextJobId(command.Id);creature.Action="creature_series";
    creature.Amount=Math.Max(1,command.Triggers);creature.Triggers=1;creature.NoticeShown=true;creature.PlantProtection=protection;
    plantQueue.Enqueue(planting);queue.Enqueue(creature);queuedIds.Add(creature.Id);
    lastResult=command.Amount.ToString("N0")+" havuç ekimi sıraya alındı; patlayan havuç ayrı sırada.";return;
   }
   if(action=="creature"||action=="creature_series"){
    if(command.Amount<1||command.Amount>1000000)throw new Exception("Miktar 1–1.000.000 arasında olmalı.");
    if(action=="plant_creature"&&queue.Count>=126)throw new PendingAction("Eylem kuyruğunun tamamlanması bekleniyor.");
    if(action=="creature"&&command.Triggers>1&&queue.Count>=WorkJournal.MaxQueue)throw new PendingAction("Patlayan havuç kuyruğunda yer açılması bekleniyor.");
    if(action=="creature_series"&&command.Amount>1&&queue.Count>=WorkJournal.MaxQueue)throw new PendingAction("Patlayan havuç kuyruğunda yer açılması bekleniyor.");
    if(action=="plant_creature"&&plantQueue.Count>=64)throw new PendingAction("Ekim kuyruğunda yer açılması bekleniyor.");
    if(timer.ElapsedMilliseconds<creatureAt)throw new PendingAction("Patlayan havuç sırasını bekliyor.");
    // A recovered series has no live crop-slot provenance. Its knockback and
    // effects can resume safely by preserving crops for those remaining blasts.
    if(command.PlantProtection==null&&action!="creature")
     command.PlantProtection=new NativeCreatures.PlantingShield(action=="creature_series");
    creatureAt=timer.ElapsedMilliseconds+400;var spawn=NativeCreatures.Spawn(player,world,command.PlantProtection);if(!spawn.Success)throw new PendingAction(spawn.Message);
    if(action=="creature_series"&&command.Amount>1){var tail=Restored(Stored(command));tail.Id=NextJobId(command.Id);tail.Amount=command.Amount-1;tail.Triggers=1;tail.NoticeShown=true;tail.PlantProtection=command.PlantProtection;queue.Enqueue(tail);queuedIds.Add(tail.Id);}
    if((action=="plant_creature"||action=="creature")&&command.Triggers>1){var extra=Restored(Stored(command));extra.Id=NextJobId(command.Id);extra.Action="creature_series";extra.Amount=Math.Min(1000000,command.Triggers-1);extra.PlantProtection=command.PlantProtection;extra.NoticeShown=true;queue.Enqueue(extra);queuedIds.Add(extra.Id);}
    Announce(command,action=="plant_creature"?command.Amount.ToString("N0",CultureInfo.GetCultureInfo("tr-TR"))+" HAVUÇ EKİLİYOR + PATLATMA":"PATLAYAN HAVUÇ ÇAĞIRDI");
    if(action=="plant_creature"){var planting=Restored(Stored(command));planting.Action="plant";planting.PlantProtection=command.PlantProtection;plantQueue.Enqueue(planting);lastResult=command.Amount.ToString("N0")+" havuç ekimi ve patlayan havuç etkin.";}else lastResult=spawn.Message;
    return;
   }
   int amount=command.Amount;if(amount<1||amount>1000000)throw new Exception("Miktar 1–1.000.000 arasında olmalı.");
   if(action=="plant"){if(plantQueue.Count>=64)throw new PendingAction("Ekim kuyruğunda yer açılması bekleniyor.");plantQueue.Enqueue(command);lastResult=amount.ToString("N0")+" havuç ekimi sıraya alındı.";return;}
   if(action=="collect"){if(collectQueue.Count>=64)throw new PendingAction("Toplama kuyruğunda yer açılması bekleniyor.");collectQueue.Enqueue(command);lastResult=amount.ToString("N0")+" havuç toplama sıraya alındı.";return;}
   throw new Exception("Bilinmeyen eylem.");
  }
  static void Announce(Command command,string message){
   if(command==null||command.NoticeShown)return;
   command.NoticeShown=true;
   ActionToast.Add(command,message);
  }
  static void Work(){
   if(player==IntPtr.Zero||field==IntPtr.Zero||!WorldSetup.Ready||GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted)return;
   if(helperLeft==0&&helperQueue.Count>0){activeHelper=helperQueue.Dequeue();helperLeft=activeHelper.Amount;NativeHelpers.Reset();}
   if(helperLeft>0&&timer.ElapsedMilliseconds>=helperAt){
    var spawn=NativeHelpers.Tick(world,player,Position());
    if(spawn.Success){helperLeft--;lastResult=spawn.Message+" · "+spawn.Distance.ToString("0.0")+" m";NativeUi.Message(lastResult);GameCheckpoint.Changed();if(helperLeft==0){ActionToast.Add(activeHelper,activeHelper.Amount+" YARDIMCI ÇAĞIRDI");activeHelper=null;}}
    else if(spawn.Status==NativeHelpers.SpawnStatus.Blocked||spawn.Status==NativeHelpers.SpawnStatus.Capacity){helperAt=timer.ElapsedMilliseconds+700;if(lastResult!=spawn.Message){lastResult=spawn.Message;NativeUi.Message(lastResult);}}
   }
   if(pendingPlant==0&&plantQueue.Count>0){activePlant=plantQueue.Dequeue();pendingPlant=activePlant.Amount;currentPlantRequested=pendingPlant;NearbyPlanting.Reset();}
   if(pendingCollect==0&&collectQueue.Count>0){activeCollect=collectQueue.Dequeue();pendingCollect=activeCollect.Amount;currentCollectRequested=pendingCollect;NearbyRemoval.Begin(field,Position());}
   if(pendingCollect>0&&NearbyRemoval.NeedsBegin(field))NearbyRemoval.Begin(field,Position());
   bool canPlant=pendingPlant>0&&N.Int(N.Call(field,"get_GrownCount"))<WorldSetup.StartingCarrots;
   var position=canPlant?Position():null;
   if(canPlant)NearbyPlanting.Update(field,position);
   var work=Stopwatch.StartNew();int scanned=0,changed=0,collected=0;
   double plantBudget=pendingCollect>0?CropWorkBudgetMs/2:CropWorkBudgetMs;
   if(canPlant){
    {int planted=0,index;
     while(planted<PlantSlotsPerFrame&&pendingPlant>0&&work.Elapsed.TotalMilliseconds<plantBudget&&NearbyPlanting.Next(field,position,out index)){
      int before=N.Int(N.Call(field,"get_GrownCount"));if(GrowOne(index)){int delta=N.Int(N.Call(field,"get_GrownCount"))-before;if(delta>0){if(activePlant.PlantProtection!=null)activePlant.PlantProtection.Record(index);pendingPlant-=Math.Min(pendingPlant,delta);changed++;planted++;Announce(activePlant,currentPlantRequested.ToString("N0",CultureInfo.GetCultureInfo("tr-TR"))+" HAVUÇ EKİLİYOR");}}
     }
    }
    if(timer.ElapsedMilliseconds-lastWorkNotice>1500){lastWorkNotice=timer.ElapsedMilliseconds;lastResult=(currentPlantRequested-pendingPlant).ToString("N0")+" havuç dikildi · "+PendingPlantTotal.ToString("N0")+" dikilmeyi bekliyor.";NativeUi.Message(lastResult);}
   }
   // Removal uses native harvest, so carrot value, basket and native effects
   // remain tied to the actual harvested slots. Work is time-bounded per frame.
   while(pendingCollect>0&&collected<CollectSlotsPerFrame&&scanned++<CropScansPerFrame&&work.Elapsed.TotalMilliseconds<CropWorkBudgetMs){
    int index;NearbyRemoval.Warm();if(!NearbyRemoval.Next(out index))break;
    if(!N.Bool(N.Call(field,"IsGrown",A.I(index))))continue;
    int before=N.Int(N.Call(field,"get_GrownCount"));N.Call(player,"ServerHarvest",A.I(index),A.F(1000000f),A.I(0));int delta=before-N.Int(N.Call(field,"get_GrownCount"));
    if(delta>0){pendingCollect-=Math.Min(pendingCollect,delta);RememberEmpty(index);changed++;collected++;Announce(activeCollect,currentCollectRequested.ToString("N0",CultureInfo.GetCultureInfo("tr-TR"))+" HAVUÇ SİLİNİYOR");}
   }
   if(currentPlantRequested>0&&pendingPlant==0){lastResult=currentPlantRequested.ToString("N0")+" havuç eklendi.";NativeUi.Message(lastResult);currentPlantRequested=0;activePlant=null;}
   if(currentCollectRequested>0&&pendingCollect==0){lastResult=currentCollectRequested.ToString("N0")+" havuç silindi.";NativeUi.Message(lastResult);currentCollectRequested=0;activeCollect=null;}
   if(N.Int(N.Call(field,"get_GrownCount"))==0&&pendingCollect>0){pendingCollect=0;currentCollectRequested=0;activeCollect=null;lastResult="Gezegende olgun havuç kalmadı.";}
   if(changed>0)GameCheckpoint.Changed();
  }
  static bool? hasPlotRegrowAt;
  static void ClearRegrowTimer(IntPtr plot,int k){
   if(hasPlotRegrowAt==false)return;
   IntPtr regrow;
   try{regrow=N.RefField(plot,"RegrowAt");hasPlotRegrowAt=true;}
   catch(Exception error){if(error.Message!="Field unavailable: RegrowAt")throw;hasPlotRegrowAt=false;return;}
   if(regrow!=IntPtr.Zero)Marshal.Copy(new[]{0f},0,IntPtr.Add(regrow,32+k*4),1);
  }
  static bool GrowOne(int index){
   if(N.Int(N.Call(field,"get_GrownCount"))>=WorldSetup.StartingCarrots)return false;
   int per=N.Int(N.Call(field,"get_PerSector"));if(per<1)return false;var plot=N.Call(field,"Materialize",A.I(index/per));int k=index%per;var hp=N.RefField(plot,"Hp");var invalid=N.RefField(plot,"Void");if(Marshal.ReadByte(hp,32+k)!=0||Marshal.ReadByte(invalid,32+k)!=0)return false;if(!WorldSetup.MarkPlantSelection(index))return false;
   var health=N.RefField(plot,"Health");if(health==IntPtr.Zero){N.Call(field,"AllocServer",A.Ref(plot));health=N.RefField(plot,"Health");}
   byte kind=Marshal.ReadByte(N.RefField(plot,"Kind"),32+k);var nativeHealth=N.Static(Cl("Catalog"),"KindHealth",A.I(kind));float max=BitConverter.ToSingle(N.CopyUnboxed(nativeHealth,4),0);Marshal.Copy(new[]{max},0,IntPtr.Add(health,32+k*4),1);
   // Build 27155743 removes RegrowAt. PulledAt is the native harvest timestamp,
   // not a replacement reset array: ServerTick uses it only at HP0/soil2.
   // WriteSoil(0) + Push(200) below already leaves that native growth path.
   ClearRegrowTimer(plot,k);
   N.Call(field,"WriteSoil",A.Ref(plot),A.I(k),A.I(0));N.Call(field,"Push",A.I(index),A.I(200),A.I(-1));return true;
  }
  static void ReadInbox(){
   foreach(string file in Directory.GetFiles(Path.Combine(io,"inbox"),"*.json")){
    if(queue.Count>=128)break;
    try{if(new FileInfo(file).Length>16384)throw new Exception("Komut sınırı aşıldı.");var c=JsonSerializer.Deserialize<Command>(File.ReadAllText(file));if(c==null||string.IsNullOrEmpty(c.Id)||c.Id.Length>200)throw new Exception("Geçersiz komut");if(queuedIds.Contains(c.Id))continue;c.SourceFile=file;queuedIds.Add(c.Id);queue.Enqueue(c);}catch(Exception e){N.Log("Rejected inbox command: "+e.Message);File.Move(file,file+".rejected");}
   }
  }
  static IntPtr CaptureAppearance(){
   var ui=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiRoot"),"get_Instance");
   return N.Call(ui,"get_Appearance");
  }
  static void TickCapture(){
   if(!captureQa)return;
   long now=timer.ElapsedMilliseconds;
   if(appearanceOrbitEnds!=0){
    var appearance=CaptureAppearance();
    var stage=N.RefField(appearance,"_stage");
    if(stage!=IntPtr.Zero&&N.Bool(N.Call(appearance,"get_Visible"))){
     float fraction=Math.Min(1f,(float)(now-appearanceOrbitStarted)/(appearanceOrbitEnds-appearanceOrbitStarted));
     N.Call(stage,"SetYaw",A.F(fraction*360));
    }
    if(now>=appearanceOrbitEnds)appearanceOrbitEnds=0;
   }
   if(player==IntPtr.Zero||field==IntPtr.Zero||!WorldSetup.Ready)return;
   if(captureHarvestAt>0&&now>=captureHarvestAt){
    captureHarvestAt=now+380<captureHarvestEnd?now+380:0;
    try{NativeHandHarvest.QaUse(player,field,Position());}catch(InvalidOperationException){}
   }
   if(captureToolEnds>0){
    var tools=N.Call(player,"get_Tools");int equipped=N.Byte(N.Call(tools,"get_Tool"));
    if(now<captureToolEnds&&(equipped==1||equipped==2)){
     N.Call(tools,"Aim",A.Ref(field));
     N.Call(tools,equipped==1?"Rake":"Vacuum",A.Ref(field));
    }else{
     if(equipped==1||equipped==2)N.Call(tools,equipped==1?"StopRake":"StopVacuum");
     captureToolEnds=0;
    }
   }
  }
  static Command NextRunnableCommand(){
   if(queue.Count==0)return null;
   if(plantQueue.Count<WorkJournal.MaxJobs||!(queue.Peek().Action=="plant"||queue.Peek().Action=="plant_creature"))return queue.Dequeue();
   // Keep capacity-blocked planting in FIFO order while collection and other
   // independent actions can still free space. No accepted job leaves capture.
   var pending=queue.ToArray();int selected=Array.FindIndex(pending,c=>c.Action!="plant"&&c.Action!="plant_creature");
   if(selected<0)return null;queue.Clear();for(int i=0;i<pending.Length;i++)if(i!=selected)queue.Enqueue(pending[i]);return pending[selected];
  }
  public static void Tick(){
   if(!initialized)return;frame++;TickCapture();GameCheckpoint.Tick();NativeExit.Tick();WorldSetup.Tick();
   player=N.Static(Net("NetPlayer"),"get_Local");field=N.Static(Cl("CarrotField"),"get_Instance");world=N.Static(Net("NetWorld"),"get_Instance");if(frame%8==1){if(player!=IntPtr.Zero&&N.Bool(N.Call(player,"get_IsHost"))){N.SetStatic(Cl("Team"),"UnlockAll",new byte[]{1});N.SetStatic(Cl("Team"),"FreeBuy",new byte[]{1});}if(field!=oldField){round++;oldField=field;empty.Clear();emptySet.Clear();NearbyPlanting.Reset();}}
   NativeMovement.Tick(player);if(frame%12==0)NativeFieldCleanup.Tick();if(player!=IntPtr.Zero&&field!=IntPtr.Zero&&WorldSetup.Ready&&!GameCheckpoint.CloseCommitted)GameCheckpoint.Enter(field);if(player!=IntPtr.Zero&&WorldSetup.Ready&&!GameCheckpoint.Blocked&&!GameCheckpoint.PendingClose&&!GameCheckpoint.CloseCommitted){NativeToolProgression.Observe(player);if(restoredToolTier>=0){NativeToolProgression.SetTier(player,restoredToolTier);restoredToolTier=-1;}}if(WorldSetup.Ready&&!GameCheckpoint.PendingClose)NativeHelpers.TickLifetimes(world);
   if(timer.ElapsedMilliseconds-lastIO>=100){lastIO=timer.ElapsedMilliseconds;ReadInbox();string message=ReadBridgeMessage(io,DateTime.UtcNow);if(message!=lastBridgeMessage){lastBridgeMessage=message;NativeUi.Message(message);lastResult=message;}}
   for(int i=0;i<4&&queue.Count>0;i++){var command=NextRunnableCommand();if(command==null)break;if((player==IntPtr.Zero||field==IntPtr.Zero||!WorldSetup.Ready||GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted)&&WorldAction(command.Action)){queue.Enqueue(command);continue;}try{Execute(command);if(command.SourceFile!=null&&File.Exists(command.SourceFile))File.Delete(command.SourceFile);queuedIds.Remove(command.Id);NativeUi.Message(lastResult);}catch(PendingAction e){queue.Enqueue(command);if(lastResult!=e.Message){lastResult=e.Message;NativeUi.Message(lastResult);}}catch(Exception e){lastResult=e.Message;NativeUi.Message(lastResult);queuedIds.Remove(command.Id);if(command.SourceFile!=null&&File.Exists(command.SourceFile)){string retained=command.SourceFile+".pending";if(!File.Exists(retained))File.Move(command.SourceFile,retained);}}}
   NativePrison.Tick(player,WorldSetup.Ready&&!GameCheckpoint.Blocked&&!GameCheckpoint.PendingClose&&!GameCheckpoint.CloseCommitted);
   NativeViewerRabbits.Tick(world,player,field,WorldSetup.Ready&&!GameCheckpoint.Blocked&&!GameCheckpoint.PendingClose&&!GameCheckpoint.CloseCommitted);
   Work();NativeSpecialHarvest.Tick(player,field);NativeSectorCleanup.Tick(player,field);FinishRoundTick();if(player!=IntPtr.Zero&&world!=IntPtr.Zero&&WorldSetup.Ready&&!GameCheckpoint.Blocked){var economy=NativeEconomy.Tick(player,world);sold=economy.TotalSold;if(economy.Status==NativeEconomy.EconomyStatus.Failed&&lastResult!=economy.Message){lastResult=economy.Message;NativeUi.Message(lastResult);}}if(frame%12!=0)return;
   int carried=0,grown=0,total=0,tool=0,upgradeLevelSum=0;float[] playerPosition=null;double bank=0,bagValue=0;bool firstPerson=false;float fov=0,cameraDistance=0,cameraPitch=0;
   if(player!=IntPtr.Zero&&field!=IntPtr.Zero){var levels=N.StaticRef(Cl("Team"),"Levels");if(levels!=IntPtr.Zero){int n=checked((int)Marshal.ReadInt64(levels,24));if(n<0||n>4096)throw new Exception("Geliştirme sayacı geçersiz.");for(int i=0;i<n;i++)upgradeLevelSum+=Marshal.ReadByte(levels,32+i);}var p=Position();playerPosition=new[]{BitConverter.ToSingle(p,0),BitConverter.ToSingle(p,4),BitConverter.ToSingle(p,8)};carried=N.Int(N.Call(player,"get_Carried"));bank=BitConverter.ToDouble(N.ReadStatic(Cl("Team"),"Bank",8),0);double harvested=BitConverter.ToDouble(N.ReadStatic(Cl("Team"),"Harvested",8),0);CollectedTotal=double.IsNaN(harvested)||double.IsInfinity(harvested)?0:(long)Math.Max(0,Math.Min(long.MaxValue,harvested));bagValue=N.Double(N.Call(player,"get_CarriedValue"));firstPerson=N.Bool(N.Call(N.Call(player,"get_Camera"),"get_FirstPerson"));cameraDistance=BitConverter.ToSingle(N.ReadField(N.Call(player,"get_Camera"),"_distance",4),0);cameraPitch=BitConverter.ToSingle(N.ReadField(N.Call(player,"get_Camera"),"_pitch",4),0);fov=BitConverter.ToSingle(N.CopyUnboxed(N.Static(Cl("GameSettings"),"get_Fov"),4),0);grown=N.Int(N.Call(field,"get_GrownCount"));total=N.Int(N.Call(field,"get_Count"));tool=N.Byte(N.Call(N.Call(player,"get_Tools"),"get_Tool"));view=new View{CarrotText=WorldSetup.Ready?grown.ToString("N0",CultureInfo.GetCultureInfo("tr-TR")):"Hazırlanıyor…",BagText=carried.ToString("N0",CultureInfo.GetCultureInfo("tr-TR"))+" / ∞",ToolText=ToolName(tool)};}
   else view=new View();
   StateFile(JsonSerializer.Serialize(new {schema=1,ready=true,inWorld=player!=IntPtr.Zero,panelOpen=NativeUi.PanelOpen(),configuredGiftRules=NativeMenu.RuleCount,fartActive=NativeFart.Active,fartRising=NativeFart.Rising,fartSoundPlaying=NativeFart.SoundPlaying,fartHeight=NativeFart.Height,fartPeakHeight=NativeFart.PeakHeight,fartLaunchCount=NativeFart.LaunchCount,fartDashCount=NativeFart.DashCount,fartDashMeters=NativeFart.DashMeters,fartActiveClouds=NativeFart.ActiveClouds,fartError=NativeFart.Error,prisonSeconds=NativePrison.Seconds,prisonRemaining=NativePrison.Remaining,prisonOrigin=NativePrison.Origin,prisonCageVisible=NativePrison.Visible,prisonWallStops=NativePrison.WallStops,prisonLockSounds=NativePrison.LockSounds,actionNoticeCount=ActionToast.ActiveCount,aimRingVisible=NativeHarvestAim.RingVisible,aimRingRadius=NativeHarvestAim.DisplayRadius,expandedStrikeBlasts=NativeHarvestAim.ExpandedBlasts,round=round,upgradeLevelSum=upgradeLevelSum,playerPosition=playerPosition,pawSequence=NativeHandHarvest.Sequence,pawHarvestCount=NativeHandHarvest.LastCount,specialHarvested=NativeSpecialHarvest.TotalHarvested,protectedBlastHits=NativeCreatures.ProtectedHits,ambientBoomersSuppressed=NativeCreatures.AmbientSuppressed,specialHarvestStatus=NativeSpecialHarvest.Status,sectorAutoCollected=NativeSectorCleanup.TotalCollected,sectorAutoCompleted=NativeSectorCleanup.SectorsCompleted,demoEndsSuppressed=NativeRoundMode.SuppressedDemoEndCount,demoEndVisible=NativeRoundMode.NativeDemoEndVisible,roundModeActive=NativeRoundMode.Active,roundModeStatus=NativeRoundMode.Status,roundState=RoundFinish.State,roundCountdown=RoundFinish.Countdown,roundWins=RoundFinish.Wins,winTarget=RoundSettings.TargetWins,lifetimeWins=RoundProgress.TotalWins,collectedTotal=CollectedTotal,roundRefilling=WorldSetup.Refilling,roundRefillPhase=WorldSetup.RefillPhase,roundRefillPlots=WorldSetup.RefillPlotsDone,roundRefills=WorldSetup.CompletedRefills,roundAudit=WorldSetup.LastRefillAudit,hasPendingPlant=HasPendingPlant,pendingPlantTotal=PendingPlantTotal,pendingPlantVisible=PendingPlantUi.Visible,pendingPlantSender=PendingPlantUi.Sender,pendingPlantPortraitShown=PendingPlantUi.PortraitShown,planetPlantPicks=PlanetPlanting.Picks,planetPlantMaxDistance=PlanetPlanting.MaxDistance,carried=carried,bank=bank,bagValue=bagValue,firstPerson=firstPerson,fov=fov,cameraDistance=cameraDistance,cameraPitch=cameraPitch,viewerRabbits=NativeViewerRabbits.Snapshots().Select(v=>new{id=v.Id,username=v.Username,sender=v.Sender,avatar=v.Avatar,appearance=v.Appearance,position=v.Position,remaining=v.Remaining,harvested=v.Harvested,moved=v.Moved,spawnDistance=v.SpawnDistance,steps=v.Steps,idleSteps=v.IdleSteps}).ToArray(),viewerRabbitHarvested=NativeViewerRabbits.TotalHarvested,viewerRabbitError=NativeViewerRabbits.Error,activeHelpers=NativeHelpers.ActiveSnapshots.Length,helpers=NativeHelpers.ActiveSnapshots.Select(h=>new{id=h.Id,scale=h.Scale,sender=h.Sender,avatar=h.Avatar,position=new[]{BitConverter.ToSingle(h.Position,0),BitConverter.ToSingle(h.Position,4),BitConverter.ToSingle(h.Position,8)}}).ToArray(),mapGlows=CarrotMapGlow.VisibleCount,reaction=NativeReactions.Current,retiredCardsHidden=NativeToolUi.RetiredCardsHidden,removalNearCount=NearbyRemoval.NearCount,removalLocalPicks=NearbyRemoval.LocalPicks,removalMaxLocalDistance=NearbyRemoval.MaxLocalDistance,checkpointBlocked=GameCheckpoint.Blocked,closePending=GameCheckpoint.PendingClose,unlimited=true,grown=grown,total=total,tool=tool,toolTier=NativeToolProgression.CurrentTier,toolTierCount=ToolProgression.Count,toolRadius=NativeToolProgression.Radius,sold=sold,pendingPlant=pendingPlant,pendingCollect=pendingCollect,worldReady=WorldSetup.Ready,worldError=WorldSetup.Failure,worldStatus=WorldSetup.Status,auditedLayouts=WorldSetup.AuditedLayouts,startingCarrots=WorldSetup.StartingCarrots,planetRadius=WorldSetup.Radius,result=lastResult,checkedAt=DateTime.UtcNow.ToString("o")}));
  }
 }
}
