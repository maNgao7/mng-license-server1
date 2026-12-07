using System;
using UnityEngine;
using UnityEngine.AI;
using Fusion;
using LastCall.Net;
using LastCall.Store;
using LastCall.Player;
using LastCall.Shift;
namespace TikMnG.Market {
 internal static class MarketRoundSpawn {
  internal static bool TryCentre(ShiftDirector director,PlayerMotor player,out Vector3 position,out Vector3 ideal){
   position=ideal=Vector3.zero;
   var sync=director==null?null:director.GetComponent<StoreSeedSync>();
   if(sync==null||!sync.IsUpToDate||sync.ActiveMap==null||player==null)return false;
   var map=sync.ActiveMap;var store=map as StoreMap;
   Rect area=map.PatrolArea;
   // StoreMap's patrol bounds start past the checkout apron. The requested
   // centre is the whole store's geometric centre, including that front zone.
   if(store!=null&&store.Generator!=null){var config=store.Generator.Config;ideal=new Vector3(config.StoreWidth*.5f,map.transform.position.y,config.StoreDepth*.5f);}
   else ideal=new Vector3(area.center.x,map.transform.position.y,area.center.y);
   var controller=player.GetComponent<CharacterController>();
   float radius=controller==null?.45f:controller.radius;
   float height=controller==null?1.8f:controller.height;
   float best=float.PositiveInfinity;
   var route=new NavMeshPath();NavMeshHit origin;
   bool hasOrigin=NavMesh.SamplePosition(player.transform.position,out origin,4,NavMesh.AllAreas);
   // A shelf can occupy the exact centre. Pick the nearest connected point
   // with room for the real player capsule, instead of teleporting into stock.
   for(int ring=0;ring<=10;ring++){
    int samples=ring==0?1:24;
    for(int index=0;index<samples;index++){
     float angle=index*Mathf.PI*2/samples;Vector3 probe=ideal+new Vector3(Mathf.Cos(angle),0,Mathf.Sin(angle))*ring*.75f;
     NavMeshHit hit;if(!NavMesh.SamplePosition(probe,out hit,.85f,NavMesh.AllAreas)||Mathf.Abs(hit.position.y-ideal.y)>1.5f)continue;
     float distance=(hit.position-ideal).sqrMagnitude;if(distance>=best)continue;
     if(hasOrigin&&(!NavMesh.CalculatePath(origin.position,hit.position,NavMesh.AllAreas,route)||route.status!=NavMeshPathStatus.PathComplete))continue;
     Vector3 lower=hit.position+Vector3.up*(radius+.12f),upper=hit.position+Vector3.up*(Mathf.Max(radius,height-radius)+.12f);
     bool blocked=false;
     foreach(var obstacle in Physics.OverlapCapsule(lower,upper,radius+.04f,~0,QueryTriggerInteraction.Ignore)){
      if(obstacle.transform.IsChildOf(player.transform)||obstacle.GetComponentInParent<LastCall.Monster.MonsterAI>()!=null)continue;
      blocked=true;break;
     }
     if(blocked)continue;
     best=distance;position=hit.position+Vector3.up*.1f;
    }
   }
   return !float.IsPositiveInfinity(best);
  }
  internal static void Place(PlayerMotor player,Vector3 centre){
   player.GetComponent<NetworkCharacterController>().Teleport(centre,Quaternion.identity);
   var input=player.GetComponent<PlayerInputReader>();if(input!=null)input.FaceTowards(centre+Vector3.forward*10+Vector3.up*1.6f);
  }
 }
}
