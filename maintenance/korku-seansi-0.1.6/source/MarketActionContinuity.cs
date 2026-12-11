using System;
namespace TikMnG.Market {
 internal sealed class MarketActionContinuity {
  internal int Epoch {get;private set;}
  internal bool Blocked {get;private set;}
  bool started;
  internal MarketActionContinuity(int epoch){Epoch=Math.Max(1,epoch);}
  internal void Begin(){if(started&&!Blocked)Advance();started=true;Blocked=false;}
  internal void End(){if(Blocked)return;Blocked=true;Advance();}
  void Advance(){Epoch=Epoch==int.MaxValue?1:Epoch+1;}
  internal bool Reject(bool carry,int epoch,bool blockedAtEnqueue,bool control){return !control&&!carry&&epoch!=Epoch;}
 }
}
