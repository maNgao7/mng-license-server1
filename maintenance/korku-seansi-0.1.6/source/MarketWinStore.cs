using System;
using System.IO;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
namespace TikMnG.Market {
 internal sealed class MarketWinProgress {public int schema=4;public long wins,campaignWins;public string lastAwardedRound="",lastSettledRound="",lastStageAction="";public int lastOutcome;public int stage=1;public bool campaignComplete;}
 internal sealed class MarketWinStore {
  readonly string path;MarketWinProgress value=new MarketWinProgress();
  internal string Error {get;private set;}
  internal long Wins {get{return value.wins;}}
  internal long CampaignWins {get{return value.campaignWins;}}
  internal int Stage {get{return value.stage;}}
  internal bool CampaignComplete {get{return value.campaignComplete;}}
  internal MarketWinStore(string path){
   this.path=path;
   try{if(File.Exists(path)){
    if(new FileInfo(path).Length>32768)throw new InvalidDataException("WIN kaydı çok büyük.");
    var json=JObject.Parse(File.ReadAllText(path));
    if(json["schema"]==null||json["schema"].Type!=JTokenType.Integer||json["wins"]==null||json["wins"].Type!=JTokenType.Integer)throw new InvalidDataException("WIN kaydı eksik.");
    value=json.ToObject<MarketWinProgress>();
    if(value==null||(value.schema<1||value.schema>4)||value.lastAwardedRound==null)throw new InvalidDataException("WIN kaydı geçersiz.");
    if(value.schema==1){
     if(value.wins<0)throw new InvalidDataException("Eski WIN kaydı geçersiz.");
     value.lastSettledRound=value.lastAwardedRound;value.lastOutcome=value.lastAwardedRound.Length==0?0:1;value.schema=2;
    }else if(json["lastSettledRound"]==null||json["lastOutcome"]==null||value.lastSettledRound==null||value.lastOutcome<-1||value.lastOutcome>1
      ||(value.lastSettledRound.Length==0)!=(value.lastOutcome==0))throw new InvalidDataException("Tur sonucu kaydı geçersiz.");
    if(value.schema>=3&&(json["stage"]==null||json["stage"].Type!=JTokenType.Integer||json["campaignComplete"]==null||json["campaignComplete"].Type!=JTokenType.Boolean||value.stage<1||value.stage>MarketDifficulty.Stages||value.campaignComplete&&value.stage!=MarketDifficulty.Stages))throw new InvalidDataException("Etap kaydı geçersiz.");
    if(value.schema==4&&(json["campaignWins"]==null||json["campaignWins"].Type!=JTokenType.Integer))throw new InvalidDataException("Etap WIN kaydı geçersiz.");
    // Older totals can include many previous sessions. A new ten-stage run
    // owns a separate signed balance; never show historical -15 at stage one.
    if(value.schema<4)value.campaignWins=value.campaignComplete?10:value.stage-1;
    value.schema=4;
   }}catch(Exception e){value=new MarketWinProgress();Error="WIN kaydı okunamadı; eski dosya korunuyor: "+e.Message;}
  }
  internal bool Award(string roundId,bool staged=false){return Settle(roundId,1,staged);}
  internal bool Penalize(string roundId,bool staged=false){return Settle(roundId,-1,staged);}
  bool Settle(string roundId,int outcome,bool staged){
   if(Error!=null)throw new IOException(Error);
   if(string.IsNullOrEmpty(roundId))throw new ArgumentException("Tur kimliği yok.");
   if(value.lastSettledRound==roundId||value.lastAwardedRound==roundId)return false;
   if(staged&&value.campaignComplete)return false;
   var next=new MarketWinProgress{wins=checked(value.wins+outcome),lastSettledRound=roundId,lastOutcome=outcome,
    lastAwardedRound=outcome>0?roundId:value.lastAwardedRound,stage=value.stage,campaignComplete=value.campaignComplete,campaignWins=value.campaignWins,lastStageAction=value.lastStageAction};
   if(staged)next.campaignWins=checked(value.campaignWins+outcome);
   if(staged){if(outcome>0){if(next.stage==MarketDifficulty.Stages)next.campaignComplete=true;else next.stage++;}else next.stage=MarketDifficulty.Clamp(next.stage-1);}
   // Commit before the in-memory WIN/escape transition. A failed write must
   // never display a victory that will be lost on restart.
   MarketAtomicFile.Write(path,new UTF8Encoding(false).GetBytes(JsonConvert.SerializeObject(next)));value=next;return true;
  }
  internal bool ChangeStage(string actionId,int delta){
   if(Error!=null)throw new IOException(Error);
   if(string.IsNullOrEmpty(actionId)||actionId.Length>100||delta==0||delta<-1000000||delta>1000000)throw new ArgumentException("Etap eylemi geçersiz.");
   if(value.campaignComplete||value.lastStageAction==actionId)return false;
   int stage=MarketDifficulty.Clamp(value.stage+delta);
   // Gift stage changes are not escapes/deaths and never award WIN or finish
   // stage ten. Receipt ownership remains the long-term replay authority.
   var next=new MarketWinProgress{wins=value.wins,campaignWins=value.campaignWins,lastSettledRound=value.lastSettledRound,lastOutcome=value.lastOutcome,lastAwardedRound=value.lastAwardedRound,lastStageAction=actionId,stage=stage,campaignComplete=false};
   MarketAtomicFile.Write(path,new UTF8Encoding(false).GetBytes(JsonConvert.SerializeObject(next)));bool changed=stage!=value.stage;value=next;return changed;
  }
  internal void RestartCampaign(){
   if(Error!=null)throw new IOException(Error);
   var next=new MarketWinProgress{wins=value.wins,lastSettledRound=value.lastSettledRound,lastOutcome=value.lastOutcome,lastAwardedRound=value.lastAwardedRound,lastStageAction=value.lastStageAction,stage=1,campaignComplete=false,campaignWins=0};
   MarketAtomicFile.Write(path,new UTF8Encoding(false).GetBytes(JsonConvert.SerializeObject(next)));value=next;
  }
 }
}
