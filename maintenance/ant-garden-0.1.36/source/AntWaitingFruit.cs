using System;
using System.Collections.Generic;
namespace TikMnG.Ant {
 public sealed class WaitingFruitBatch {
  public string Sender{get;set;}public string Avatar{get;set;}public string EventId{get;set;}public long Count{get;set;}
 }
 public static class AntWaitingFruit {
  static readonly List<WaitingFruitBatch> batches=new List<WaitingFruitBatch>();
  public static IEnumerable<WaitingFruitBatch> Views {get{return batches;}}
  public static void Clear(){batches.Clear();}
  public static void Add(long count,string sender,string avatar,string id){if(count<=0)return;batches.Add(new WaitingFruitBatch{Count=count,Sender=string.IsNullOrWhiteSpace(sender)?"Yayıncı":sender,Avatar=avatar,EventId=id});}
  public static void Consume(long count){while(count>0&&batches.Count>0){var b=batches[0];long n=Math.Min(count,b.Count);b.Count-=n;count-=n;if(b.Count==0)batches.RemoveAt(0);}}
  public static List<WaitingFruitBatch> Save(){return new List<WaitingFruitBatch>(batches);}
  public static void Restore(List<WaitingFruitBatch> saved,long expected){
   Clear();long sum=0;if(saved!=null)foreach(var b in saved){if(b==null||b.Count<=0||b.Count>expected-sum){Clear();sum=0;break;}sum+=b.Count;batches.Add(b);}
   if(sum!=expected){Clear();Add(expected,"Önceki bekleyen meyveler",null,null);}
  }
 }
}
