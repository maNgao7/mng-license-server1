using System;
namespace TikMnG.Market {
 // Only initial/explicit lobby entry starts the store, never a LIVE event.
 public sealed class MarketStartPolicy {
  bool requested;
  public bool Admitted {get;private set;}
  public void Admit(){Admitted=true;}
  public int Requests {get;private set;}
  public bool ShouldStart(bool lobby,bool ready){
   if(!lobby){requested=false;return false;}
   if(!Admitted||!ready||requested)return false;
   requested=true;Requests++;return true;
  }
 }
}
