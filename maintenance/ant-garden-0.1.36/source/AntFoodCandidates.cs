using System;using System.Collections.Generic;
namespace TikMnG.Ant {
 public sealed class AntFoodCandidates {
  public struct Entry {public int Id;public float Distance;}
  sealed class Order:IComparer<Entry>{public int Compare(Entry a,Entry b){int d=a.Distance.CompareTo(b.Distance);return d!=0?d:a.Id.CompareTo(b.Id);}}
  static readonly Order order=new Order();readonly Entry[] items;int limit;
  public int Count {get;private set;}
  public AntFoodCandidates(int capacity){if(capacity<1)throw new ArgumentOutOfRangeException("capacity");items=new Entry[capacity];}
  public void Reset(int maximum){Count=0;limit=Math.Max(0,Math.Min(items.Length,maximum));}
  public void Offer(int id,float distance){
   if(limit==0||float.IsNaN(distance)||float.IsInfinity(distance)||distance<0)return;
   var value=new Entry{Id=id,Distance=distance};int at;
   if(Count<limit){at=Count++;while(at>0){int p=(at-1)/2;if(order.Compare(items[p],value)>=0)break;items[at]=items[p];at=p;}items[at]=value;return;}
   if(order.Compare(value,items[0])>=0)return;
   at=0;while(true){int child=at*2+1;if(child>=Count)break;if(child+1<Count&&order.Compare(items[child+1],items[child])>0)child++;if(order.Compare(value,items[child])>=0)break;items[at]=items[child];at=child;}items[at]=value;
  }
  public void Sort(){Array.Sort(items,0,Count,order);}
  public Entry this[int index]{get{if(index<0||index>=Count)throw new ArgumentOutOfRangeException("index");return items[index];}}
 }
}
