using System;
using System.IO;
using System.Text.Json;
using System.Collections.Generic;
namespace TikMnG.Ant {
 public sealed class WinActionReceipt {public string Id{get;set;}public int Delta{get;set;}}
 public sealed class AntWinProgress {
  public int Schema{get;set;}public int Wins{get;set;}public int Target{get;set;}public bool RefillPending{get;set;}
  public bool ClearFruitPending{get;set;}public List<WinActionReceipt> Actions{get;set;}
  public const float ClearSeconds=10;
  public float Countdown{get;private set;}
  public float Celebration{get;private set;}
  public int CelebrationDelta{get;private set;}
  public string AwardText{get{return (CelebrationDelta<0?"−":"+")+Math.Abs(CelebrationDelta).ToString();}}
  public bool IsCounting{get{return !RefillPending&&Countdown>0&&Countdown<ClearSeconds;}}
  public int DisplaySeconds{get{return Math.Max(1,Math.Min(10,(int)Math.Ceiling(Countdown)));}}
  public AntWinProgress(){Schema=1;Target=10;Countdown=ClearSeconds;Actions=new List<WinActionReceipt>();}
  public bool Complete{get{return Wins>=Target;}}
  public float Fraction{get{return Math.Max(0,Math.Min(1,(float)Wins/Math.Max(1,Target)));}}
  public void SetTarget(int value){if(value<1||value>1000000000)throw new ArgumentOutOfRangeException("value","WIN hedefi 1–1.000.000.000 olmalı.");Target=value;}
  public void CancelCountdown(){Countdown=ClearSeconds;}
  public bool ApplyAction(string id,int delta){
   if(string.IsNullOrEmpty(id)||id.Length>200||delta==0||delta<-1000000000||delta>1000000000)throw new ArgumentException("WIN eylemi geçersiz.");
   if(Actions==null)Actions=new List<WinActionReceipt>();foreach(var action in Actions)if(action.Id==id){if(action.Delta!=delta)throw new ArgumentException("WIN eylemi değişmiş.");return false;}
   if(Actions.Count>=50000)throw new InvalidOperationException("WIN kayıt sınırı dolu; eylem bekliyor.");
   Wins=delta>0?(int)Math.Min(1000000000L,(Complete?0:Wins)+(long)delta):Math.Max(0,Wins+delta);
   CancelCountdown();CelebrationDelta=delta;Celebration=2.4f;
   if(delta>0){RefillPending=true;ClearFruitPending=true;}
   Actions.Add(new WinActionReceipt{Id=id,Delta=delta});return true;
  }
  public bool Advance(bool empty,float seconds){
   if(seconds>0&&!float.IsNaN(seconds)&&!float.IsInfinity(seconds))Celebration=Math.Max(0,Celebration-seconds);
   if(RefillPending)return true;
   if(!empty){CancelCountdown();return false;}
   if(seconds<=0||float.IsNaN(seconds)||float.IsInfinity(seconds))return false;
   Countdown=Math.Max(0,Countdown-seconds);if(Countdown>0)return false;
   Wins=Complete?1:Wins+1;RefillPending=true;Celebration=2.4f;CelebrationDelta=1;return true;
  }
  public void Refilled(){RefillPending=false;ClearFruitPending=false;CancelCountdown();}
 }
 public static class AntWin {
  static AntWinProgress progress=new AntWinProgress();
  public static AntWinProgress Progress{get{return progress;}private set{progress=value;}}
  static string path;static bool freshSession;
  public static void Initialize(string root){
   path=Path.Combine(root,"tikmng-win-v1.json");Progress=new AntWinProgress();freshSession=true;
   if(!File.Exists(path))return;
   try{var saved=JsonSerializer.Deserialize<AntWinProgress>(File.ReadAllText(path));if(saved==null||saved.Schema!=1||saved.Target<1||saved.Target>1000000000||saved.Wins<0||saved.Wins>1000000000||saved.Actions!=null&&saved.Actions.Count>50000)throw new Exception("WIN kaydı geçersiz");var ids=new HashSet<string>();foreach(var receipt in saved.Actions??new List<WinActionReceipt>())if(receipt==null||string.IsNullOrEmpty(receipt.Id)||receipt.Id.Length>200||receipt.Delta==0||receipt.Delta<-1000000000||receipt.Delta>1000000000||!ids.Add(receipt.Id))throw new Exception("WIN makbuzu geçersiz");Progress=saved;Progress.CancelCountdown();}
   catch(Exception e){File.Copy(path,path+".invalid-"+DateTime.UtcNow.Ticks,false);NativeRuntime.Log("WIN safe defaults: "+e.Message);}
  }
  static void Persist(){string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";try{File.WriteAllText(temp,JsonSerializer.Serialize(Progress));if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);}finally{if(File.Exists(temp))File.Delete(temp);}}
  public static void SetTarget(int target){int prior=Progress.Target;try{Progress.SetTarget(target);Persist();}catch{Progress.Target=prior;throw;}}
  public static void ResetWins(){var previous=Progress;Progress=new AntWinProgress{Target=previous.Target,Actions=previous.Actions};try{Persist();}catch{Progress=previous;throw;}}
  public static void ApplyAction(string id,int delta){Progress.ApplyAction(id,delta);Persist();}
  public static void Tick(float dt){
   // Startup already creates a fresh garden. A saved award is never awarded twice.
   if(freshSession){freshSession=false;if(Progress.RefillPending){if(Progress.ClearFruitPending)AntGame.NewRound(true);Progress.Refilled();Persist();}}
   bool empty=!AntNativeFood.IsPreparing&&AntGame.Remaining==0&&AntNativeFood.PendingAdd==0&&AntNativeFood.ExcessWaiting==0&&AntNativeFood.InFlight==0&&AntVacuumEffects.ActiveCount==0;
   if(!Progress.Advance(empty,AntShell.HasStarted&&!AntMenu.IsOpen&&!AntShell.SettingsOpen?dt:0))return;
   Persist(); // Commit exactly one WIN before refilling; retry pending work on failure.
   AntGame.NewRound(Progress.ClearFruitPending);Progress.Refilled();Persist();
  }
 }
}
