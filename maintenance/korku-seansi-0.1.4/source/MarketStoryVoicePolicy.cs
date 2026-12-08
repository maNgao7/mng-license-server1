using System;
using System.Collections.Generic;

namespace TikMnG.Market {
 // Pure round cue policy. Times are monotonic real seconds supplied by host.
 // It owns no game state, gift receipts, profiles, sound assets or AI hearing.
 internal sealed class MarketStoryVoicePolicy {
  internal const int Capacity=8;
  internal const double GiftCooldown=39,DeathDelay=5.5;
  internal static readonly string[] CueIds={"entry","monster","discovery","five_minutes","thirty_seconds","gift_stop","gift_why","idle","death","close_call","quiet","gift_leave","first_catch","gift_help"};
  sealed class Cue {internal string Id;internal double Due,Expires;}
  readonly Queue<Cue> queue=new Queue<Cue>();
  Cue urgent;
  readonly HashSet<string> fired=new HashSet<string>(StringComparer.Ordinal);
  string round="";
  double entered,previousRemaining,initialLimit,lastActivity,lastGift=Double.NegativeInfinity,lastNow;
  int gifts,reactions,idleReactions;
  double lastRecovery=Double.NegativeInfinity;
  bool active,dead,observed,sessionStarted,introRound;
  internal string RoundId {get{return round;}}
  internal int Pending {get{return queue.Count+(urgent==null?0:1);}}
  internal bool Dead {get{return dead;}}
  internal static bool Known(string id){return Array.IndexOf(CueIds,id)>=0;}
  static bool Finite(double value){return !Double.IsNaN(value)&&!Double.IsInfinity(value);}
  void Add(string id,double now,double delay=0){
   if(Pending<Capacity)queue.Enqueue(new Cue{Id=id,Due=now+delay,Expires=now+delay+20});
  }
  void Once(string id,double now){if(fired.Add(id))Add(id,now);}
  internal void Tick(string roundId,string phase,double remaining,double limit,bool alive,double now){
   if(String.IsNullOrWhiteSpace(roundId)||!Finite(now)||now<0||!Finite(remaining)||!Finite(limit)||limit<=0||remaining<0)return;
   now=Math.Max(lastNow,now);lastNow=now;
   bool running=phase=="surviving"||phase=="exit_open";
   if(round!=roundId){
    // A transient lobby/failed observation cannot start a narrated round.
    if(!running||!alive)return;
    // The opening belongs only to this session's first admitted round. A win,
    // death, stage change or campaign restart must not defer/rearm its lines.
    introRound=!sessionStarted;sessionStarted=true;
    round=roundId;queue.Clear();urgent=null;fired.Clear();gifts=reactions=idleReactions=0;lastRecovery=Double.NegativeInfinity;dead=false;observed=false;
    initialLimit=limit;entered=lastActivity=now;lastGift=Double.NegativeInfinity;
   }
   active=running&&alive&&!dead;
   if(phase=="failed"){
    if(!dead){dead=true;active=false;queue.Clear();urgent=null;Add("death",now,DeathDelay);}
    return;
   }
   // A temporarily unavailable local player is not proof of a death. Main's
   // authoritative failed phase supplies that cue on its next observation.
   if(!alive){queue.Clear();urgent=null;active=false;return;}
   if(!running){queue.Clear();urgent=null;active=false;return;}
   if(dead)return;
   if(!observed){if(introRound)Once("entry",now);previousRemaining=remaining;observed=true;}
   if(introRound){
    if(now-entered>=13)Once("monster",now);
    if(now-entered>=39)Once("discovery",now);
   }
   // Only a crossing earns the cue. A short round or a duration setting change
   // is never described as five minutes remaining or replayed retroactively.
   if(limit!=initialLimit){initialLimit=limit;previousRemaining=remaining;}
   else {
    if(initialLimit>300&&previousRemaining>300&&remaining<=300)Once("five_minutes",now);
    if(initialLimit>30&&previousRemaining>30&&remaining<=30)Once("thirty_seconds",now);
   }
   previousRemaining=remaining;
   if(now-lastActivity>=104){Add(idleReactions++%2==0?"idle":"quiet",now);lastActivity=now;}
  }
  internal void NoteGift(double now){
   if(!active||dead||!Finite(now)||now<lastNow)return;
   lastActivity=now;gifts=(gifts+1)%3;
   if(gifts!=0||now-lastGift<GiftCooldown)return;
   string[] responses={"gift_stop","gift_why","gift_leave","gift_help"};
   Add(responses[reactions++%responses.Length],now);lastGift=now;
  }
  internal void NoteRecovery(double now){
   if(!active||dead||!Finite(now)||now<lastNow||now-lastRecovery<39)return;
   Add("close_call",now,1);lastRecovery=lastActivity=now;
  }
  internal bool NoteCatch(double now){
   if(!active||dead||!Finite(now)||now<lastNow||!fired.Add("first_catch"))return false;
   if(Pending>=Capacity&&queue.Count>0)queue.Dequeue();
   urgent=new Cue{Id="first_catch",Due=now,Expires=now+5.5};lastRecovery=lastActivity=now;return true;
  }
  internal bool TryTake(double now,bool blocked,out string id){
   return TryTake(now,cue=>blocked,out id);
  }
  internal bool TryTake(double now,Func<string,bool> blocked,out string id){
   id=null;
   if(!Finite(now))return false;
   while(queue.Count>0&&queue.Peek().Expires<now)queue.Dequeue();
   if(urgent!=null&&urgent.Expires<now)urgent=null;
   var cue=urgent??(queue.Count==0?null:queue.Peek());
   if(cue==null||cue.Due>now||blocked(cue.Id))return false;
   if(urgent!=null)urgent=null;else queue.Dequeue();
   if(dead&&cue.Id!="death")return false;
   id=cue.Id;lastActivity=now;return true;
  }
  internal void DiscardPending(){queue.Clear();urgent=null;}
 }
}
