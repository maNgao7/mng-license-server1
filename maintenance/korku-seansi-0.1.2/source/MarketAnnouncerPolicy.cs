using System;
namespace TikMnG.Market {
 public sealed class MarketAnnouncerPolicy {
  string round="";double previous,limit;bool warned;
  public bool Tick(string id,string phase,double remaining,double configured){
   if(String.IsNullOrWhiteSpace(id)||Double.IsNaN(remaining)||Double.IsInfinity(remaining)||remaining<0||configured<=0||Double.IsNaN(configured)||Double.IsInfinity(configured))return false;
   if(phase!="surviving"&&phase!="exit_open")return false;
   if(round!=id){round=id;previous=remaining;limit=configured;warned=false;return false;}
   if(limit!=configured){limit=configured;previous=remaining;return false;}
   bool announce=!warned&&configured>60&&previous>60&&remaining<=60;previous=remaining;
   if(announce)warned=true;return announce;
  }
 }
}
