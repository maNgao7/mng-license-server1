using System;
namespace TikMnG.Carrot {
 // Active arrivals only, oldest first. Monotonic wallclock seconds come from
 // the caller; neither rendering nor menu visibility owns lifetime.
 internal sealed class ToastFlow<T> where T:class {
  public const int Capacity=5;
  public const double LifetimeSeconds=2;
  internal sealed class Entry {
   public readonly T Value;
   public readonly int Slot;
   public readonly double Until;
   public Entry(T value,int slot,double until){Value=value;Slot=slot;Until=until;}
  }
  readonly Entry[] active=new Entry[Capacity];
  public int Count {get;private set;}
  public Entry this[int index] {get {if(index<0||index>=Count)throw new ArgumentOutOfRangeException("index");return active[index];}}
  public void Expire(double now){
   int kept=0,old=Count;
   for(int i=0;i<old;i++)if(now<active[i].Until)active[kept++]=active[i];
   for(int i=kept;i<old;i++)active[i]=null;
   Count=kept;
  }
  public Entry Add(T value,double now){
   if(value==null)throw new ArgumentNullException("value");
   Expire(now);
   int slot=0;
   if(Count==Capacity){
    slot=active[0].Slot;
    for(int i=1;i<Count;i++)active[i-1]=active[i];
    active[--Count]=null;
   }else{
    for(;slot<Capacity;slot++){
     bool used=false;
     for(int i=0;i<Count;i++)if(active[i].Slot==slot){used=true;break;}
     if(!used)break;
    }
   }
   var entry=new Entry(value,slot,now+LifetimeSeconds);
   active[Count++]=entry;
   return entry;
  }
 }
}
