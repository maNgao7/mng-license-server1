using System;
using System.IO;
using System.Text;
using Newtonsoft.Json;
namespace TikMnG.Market {
 internal sealed class MarketMicrophonePreferences {
  [JsonProperty(Required=Required.Always)]public int schema=1;
  public bool pushToTalk=false; // Legacy schema-1 mute alias; never a held key.
  public bool? open;
 }
 internal sealed class MarketMicrophoneSettings {
  readonly string path;MarketMicrophonePreferences value=new MarketMicrophonePreferences();string error;
  internal bool IsOpen {get{return value.open??!value.pushToTalk;}}
  internal bool PushToTalk {get{return !IsOpen;}}
  internal string Error {get{return error;}}
  internal MarketMicrophoneSettings(string dataRoot){
   path=Path.Combine(dataRoot,"microphone-v1.json");
   try{if(File.Exists(path)){if(new FileInfo(path).Length>32768)throw new InvalidDataException("Mikrofon kaydı çok büyük.");value=JsonConvert.DeserializeObject<MarketMicrophonePreferences>(File.ReadAllText(path));if(value==null||value.schema!=1)throw new InvalidDataException("Mikrofon kayıt biçimi geçersiz.");}}
   catch(Exception e){value=new MarketMicrophonePreferences{open=false};error=e.Message;}
  }
  internal void SetPushToTalk(bool enabled){
   SetOpen(!enabled);
  }
  internal void SetOpen(bool enabled){
   // Closing must take effect even when disk persistence fails. Explicit input
   // may recover a corrupt file; merely loading it never overwrites evidence.
   value=new MarketMicrophonePreferences{open=enabled,pushToTalk=!enabled};
   try{MarketAtomicFile.Write(path,new UTF8Encoding(false).GetBytes(JsonConvert.SerializeObject(value)));error=null;}
   catch(Exception e){error=e.Message;throw;}
  }
 }
}
