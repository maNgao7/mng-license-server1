using System;
using System.IO;
using System.Text.Json;

namespace TikMnG.Carrot {
 public static class RoundProgress {
  public sealed class Saved {
   public int Schema {get;set;}
   public int Wins {get;set;}
   public long TotalWins {get;set;}
   public bool RefillPending {get;set;}
  }
  static Saved current=new Saved{Schema=1};
  static string path;
  public static int Wins {get{return current.Wins;}}
  public static long TotalWins {get{return current.TotalWins;}}
  public static bool RefillPending {get{return current.RefillPending;}}
  public static string Error {get;private set;}

  public static void Bind(string slotFolder){
   string next=Path.Combine(slotFolder,"tikmng-round-progress-v1.json");
   // A fresh start can replace this same slot folder during one app session.
   // Bind is world-entry only, so reload instead of retaining stale WIN memory.
   path=next;current=new Saved{Schema=1};Error="";
   if(!File.Exists(path))return;
   try {
    if(new FileInfo(path).Length>4096)throw new InvalidDataException("WIN kaydı çok büyük.");
    var saved=JsonSerializer.Deserialize<Saved>(File.ReadAllText(path));
    if(saved==null||saved.Schema!=1||saved.Wins<0||saved.TotalWins<saved.Wins)throw new InvalidDataException("WIN kaydı doğrulanamadı.");
    current=saved;
   }catch(Exception e){Error=e.Message;}
  }

  public static void BeginWin(){
   RequireReady();
   if(current.RefillPending)return;
   var next=new Saved{Schema=1,Wins=current.Wins>=RoundSettings.TargetWins?1:checked(current.Wins+1),
    TotalWins=checked(current.TotalWins+1),RefillPending=true};
   RoundSettings.Write(path,next);current=next;
  }

  public static void CompleteRefill(){
   RequireReady();
   if(!current.RefillPending)return;
   var next=new Saved{Schema=1,Wins=current.Wins,TotalWins=current.TotalWins,RefillPending=false};
   RoundSettings.Write(path,next);current=next;
  }

  static void RequireReady(){
   if(string.IsNullOrEmpty(path)||!string.IsNullOrEmpty(Error))throw new InvalidOperationException("WIN kaydı hazır değil: "+Error);
  }
 }
}
