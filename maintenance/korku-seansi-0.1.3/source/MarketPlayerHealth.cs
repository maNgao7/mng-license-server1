using System;
using System.Collections;
using System.Linq;
using System.Reflection;
using Fusion;
using LastCall.Monster;
using UnityEngine;
using UnityEngine.UI;
using HarmonyLib;
using LastCall.UI;
using LastCall.Player;
using LastCall.Shift;
namespace TikMnG.Market {
 internal sealed class MarketPlayerHealth : MonoBehaviour {
  internal readonly SurvivalHealth Value=new SurvivalHealth();
  MarketHealthHud hud;MarketHealthEffects effects;float nextNoiseLayout;bool forcingNativeDeath;
  internal bool Catching {get;private set;}
  internal MonsterAI CurrentCatcher {get;private set;}
  PlayerHealth caughtPlayer;PlayerView caughtView;Coroutine recovery;
  Vector3 caughtPosition,rigPosition;Quaternion caughtRotation,rigRotation;
  Transform rig;Camera caughtCamera;float fieldOfView,duration;int generation,presentations,recoveries,nativeFrames,fatalPresentations,fatalFrames;string error="";
  internal bool FatalAnimationCompleted {get;private set;}
  static readonly MethodInfo DeathChanged=AccessTools.Method(typeof(PlayerView),"OnDeathChanged");
  static readonly MethodInfo ClearDarkness=AccessTools.Method(typeof(PlayerView),"ClearCaughtDarkness");
  static readonly FieldInfo DeathSeen=AccessTools.Field(typeof(PlayerView),"deathSeen");
  static readonly FieldInfo Monster=AccessTools.Field(typeof(PlayerView),"monster");
  static readonly FieldInfo FirstRig=AccessTools.Field(typeof(PlayerView),"firstPersonRig");
  static readonly PropertyInfo Catcher=AccessTools.Property(typeof(PlayerHealth),"CatcherId");
  static readonly PropertyInfo CaughtSeconds=AccessTools.Property(typeof(PlayerView),"CaughtSeconds");
  internal void Initialize(){hud=gameObject.AddComponent<MarketHealthHud>();effects=gameObject.AddComponent<MarketHealthEffects>();}
  internal void BeginRound(){generation++;if(recovery!=null){StopCoroutine(recovery);recovery=null;}RestoreView();Catching=false;CurrentCatcher=null;FatalAnimationCompleted=false;Value.Reset();if(effects!=null)effects.ResetRound();}
  internal object EffectsDiagnostics {get{return effects==null?null:effects.Diagnostics;}}
  internal bool AllowNativeKill(PlayerHealth victim,NetworkObject catcher=null){
   if(forcingNativeDeath)return true;
   if(victim==null||victim.Object==null||!victim.Object.IsValid||!victim.HasInputAuthority||victim.IsDead)return true;
   var director=MarketPlugin.Director();
   if(director==null||director.Phase!=MatchPhase.ShiftActive)return true;
   if(Catching||Time.unscaledTimeAsDouble<Value.InvulnerableUntil)return false;
   var ai=catcher==null?null:catcher.GetComponent<MonsterAI>();
   if(ai==null)ai=UnityEngine.Object.FindObjectsByType<MonsterAI>().Where(x=>x.Object!=null&&x.Object.IsValid&&x.HasStateAuthority).OrderBy(x=>(x.transform.position-victim.transform.position).sqrMagnitude).FirstOrDefault();
   var view=victim.GetComponent<PlayerView>();
   if(ai==null||view==null){error="Yakalanma görünümü hazır değil.";Debug.LogWarning(error);return Value.Hit(Time.unscaledTimeAsDouble);}
   caughtPlayer=victim;caughtView=view;CurrentCatcher=ai;Catching=true;error="";
   caughtPosition=victim.transform.position;caughtRotation=victim.transform.rotation;
   try{StartPresentation();recovery=StartCoroutine(Recover(generation));}
   catch(Exception e){error="Yakalanma görünümü: "+e.GetBaseException().Message;Debug.LogError(error);RestoreView();Catching=false;CurrentCatcher=null;return Value.Hit(Time.unscaledTimeAsDouble);}
   return false;
  }
  void StartPresentation(){
   MarketRearView.ResetRound();MarketPlugin.Instance.CloseForCatch();if(MarketPlugin.Instance.Jump!=null)MarketPlugin.Instance.Jump.ResetRound();Catcher.SetValue(caughtPlayer,CurrentCatcher.Object.Id,null);Monster.SetValue(caughtView,CurrentCatcher);
   var rigObject=FirstRig.GetValue(caughtView) as GameObject;rig=rigObject==null?null:rigObject.transform;
   if(rig!=null){rigPosition=rig.localPosition;rigRotation=rig.localRotation;caughtCamera=rig.GetComponentInChildren<Camera>();if(caughtCamera!=null)fieldOfView=caughtCamera.fieldOfView;}
   DeathSeen.SetValue(caughtView,false);DeathChanged.Invoke(caughtView,new object[]{true});
   // Native Render now follows its original PlayCaught path without declaring a
   // real death, which would end the solo match on the first recoverable catch.
   DeathSeen.SetValue(caughtView,false);duration=(float)CaughtSeconds.GetValue(caughtView,null);presentations++;MarketPlugin.Instance.NarrateCatch();
  }
  internal bool Blocks(PlayerMotor motor){return Catching&&caughtPlayer!=null&&motor!=null&&motor.gameObject==caughtPlayer.gameObject;}
  internal bool RejectNativeContact(MonsterAI monster){
   if(Catching||FatalAnimationCompleted||Value.Lives<=0||Time.unscaledTimeAsDouble<Value.InvulnerableUntil||MarketPlugin.EntranceActive||MarketPlugin.CampaignFinished)return true;
   var player=MarketPlugin.LocalPlayer();if(player==null||monster==null)return true;
   var delta=player.transform.position-monster.transform.position;delta.y=0;
   return delta.sqrMagnitude>36; // stale rewound contact cannot grab a distant player
  }
  internal void ApplyAction(string action,int amount){
   var player=MarketPlugin.LocalPlayer();var director=MarketPlugin.Director();
   var victim=player==null?null:player.GetComponent<PlayerHealth>();
   if(victim==null||director==null||director.Phase!=MatchPhase.ShiftActive||victim.IsDead)throw new InvalidOperationException("Can eylemi için canlı bir tur başlatın.");
   if(action=="health_add"){Value.Add(amount);return;}
   if(action!="health_remove")throw new ArgumentException("Can eylemi geçersiz.");
   if(!Value.Remove(amount,Time.unscaledTimeAsDouble))return;
   var catcher=CurrentCatcher==null?null:CurrentCatcher.Object;
   generation++;if(recovery!=null){StopCoroutine(recovery);recovery=null;}RestoreView();Catching=false;CurrentCatcher=null;
   forcingNativeDeath=true;try{victim.Kill(catcher);}finally{forcingNativeDeath=false;}
  }
  internal void NoteNativeFrame(PlayerView view){if(Catching&&view==caughtView&&view.InCaughtSequence){nativeFrames++;if(Value.Lives==1)fatalFrames++;}}
  IEnumerator Recover(int token){
   bool died=false;
   try{
    float end=Time.time+duration;double timeout=Time.unscaledTimeAsDouble+Math.Max(1,duration)+5;
    do{yield return null;}while(token==generation&&caughtView!=null&&Time.time<end&&Time.unscaledTimeAsDouble<timeout);
    if(token!=generation||caughtPlayer==null||!caughtPlayer.Object.IsValid)yield break;
    died=Value.Hit(Time.unscaledTimeAsDouble);
    if(died){
     // Keep the store alive until the real grab/throw has finished. Native
     // solo RunFail may otherwise replace the last caught view immediately.
     FatalAnimationCompleted=true;fatalPresentations++;
     forcingNativeDeath=true;try{caughtPlayer.Kill(CurrentCatcher==null?null:CurrentCatcher.Object);}finally{forcingNativeDeath=false;}
     DeathSeen.SetValue(caughtView,true); // the finished grab must not start twice
    }else{
     bool moved=MarketMonsterDirector.Instance!=null&&MarketMonsterDirector.Instance.RelocateAllAfterCatch(CurrentCatcher);
     if(!moved){error="Yakalayan yaratık güvenli noktaya taşınamadı.";Debug.LogWarning(error);}
     var controller=caughtPlayer.GetComponent<NetworkCharacterController>();if(controller!=null)controller.Teleport(caughtPosition,caughtRotation);
     recoveries++;if(MarketPlugin.Instance!=null)MarketPlugin.Instance.NarrateRecovery();
    }
   }finally{if(!died)RestoreView();Catching=false;CurrentCatcher=null;recovery=null;}
  }
  void RestoreView(){
   if(caughtView!=null){DeathSeen.SetValue(caughtView,true);DeathChanged.Invoke(caughtView,new object[]{false});ClearDarkness.Invoke(caughtView,null);}
   if(rig!=null){rig.localPosition=rigPosition;rig.localRotation=rigRotation;}if(caughtCamera!=null)caughtCamera.fieldOfView=fieldOfView;
   if(caughtPlayer!=null&&caughtPlayer.Object!=null&&caughtPlayer.Object.IsValid)Catcher.SetValue(caughtPlayer,default(NetworkId),null);
   caughtPlayer=null;caughtView=null;rig=null;caughtCamera=null;
  }
  internal object Diagnostics {get{return new{active=Catching,presentations=presentations,recoveries=recoveries,nativeFrames=nativeFrames,fatalPresentations=fatalPresentations,fatalFrames=fatalFrames,fatalAnimationCompleted=FatalAnimationCompleted,durationSeconds=duration,catcher=CurrentCatcher==null||CurrentCatcher.Object==null?"":CurrentCatcher.Object.Id.ToString(),position=new[]{caughtPosition.x,caughtPosition.y,caughtPosition.z},error=error};}}
  void OnDisable(){BeginRound();}
  void Update(){
   if(hud==null)return;var director=MarketPlugin.Director();
   hud.Render(director!=null&&!MarketPlugin.EntranceActive&&!MarketPlugin.CampaignFinished,Value.Lives,(float)(Time.unscaledTimeAsDouble-Value.LastHit),Value.Capacity);
   if(effects!=null)effects.Render(Value.Lives,Value.Capacity,director!=null&&director.Phase==MatchPhase.ShiftActive&&!MarketPlugin.EntranceActive&&!LastCall.Core.GameMenuState.IsOpen&&!MarketPlugin.PanelOpen);
   if(Time.unscaledTime>=nextNoiseLayout){
    nextNoiseLayout=Time.unscaledTime+.5f;
    foreach(var native in UnityEngine.Object.FindObjectsByType<PlayerHud>()){
     var label=AccessTools.Field(typeof(PlayerHud),"noiseLabel").GetValue(native) as Graphic;
     var segments=AccessTools.Field(typeof(PlayerHud),"noiseSegments").GetValue(native) as Image[];
     if(label!=null&&segments!=null){hud.PlaceNoiseMeter(label,segments);break;}
    }
   }
  }
 }
}
