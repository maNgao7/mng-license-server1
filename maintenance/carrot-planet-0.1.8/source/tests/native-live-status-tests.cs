using System;
using System.IO;
using System.Text.Json;
using TikMnG.Carrot;
public static class NativeLiveStatusTests {
 static int checks;
 static void Check(bool good,string label){checks++;if(!good)throw new Exception(label);}
 public static void Main(string[] args){
  string folder=args[0],status=Path.Combine(folder,"bridge-status.json"),beat=Path.Combine(folder,"bridge-ready.json");
  Directory.CreateDirectory(folder);var now=new DateTime(2026,12,6,10,0,0,DateTimeKind.Utc);long stamp=new DateTimeOffset(now).ToUnixTimeMilliseconds();
  Action<string,string> snapshot=(state,room)=>File.WriteAllText(status,JsonSerializer.Serialize(new{status=state,roomId=room,message=state=="connected"?"Yayın: doğrulanmış odaya bağlı.":"Yayın: "+state}));
  Action<long> heartbeat=at=>File.WriteAllText(beat,JsonSerializer.Serialize(new{at=at}));
  Func<string> read=()=>GameControl.ReadBridgeMessage(folder,now);
  Check(read().Contains("doğrulanamıyor"),"missing status");
  heartbeat(stamp);Check(read().Contains("doğrulanamıyor"),"fresh IPC alone is not LIVE");
  snapshot("connected","7560000000000000001");Check(read().Contains("odaya bağlı"),"fresh verified room");
  Check(GameControl.ReadBridgeMessage(folder,now.AddSeconds(6)).Contains("doğrulanamıyor"),"stale status after bridge crash");
  heartbeat(stamp-5001);Check(read().Contains("doğrulanamıyor"),"stale heartbeat");
  heartbeat(stamp+3000);Check(read().Contains("doğrulanamıyor"),"future heartbeat");
  File.Delete(beat);Check(read().Contains("doğrulanamıyor"),"missing heartbeat");
  File.WriteAllText(beat,"{");Check(read().Contains("doğrulanamıyor"),"broken heartbeat");
  File.WriteAllText(beat,"{\"at\":\"today\"}");Check(read().Contains("doğrulanamıyor"),"wrong heartbeat type");
  heartbeat(stamp);foreach(string room in new[]{"","0","-1","other-room"}){snapshot("connected",room);Check(read().Contains("doğrulanamıyor"),"unverified room "+room);}
  snapshot("connecting","");Check(read()=="Yayın: connecting","current search is distinct from LIVE");
  foreach(string state in new[]{"ready","alive","unknown"}){snapshot(state,"");Check(read().Contains("doğrulanamıyor"),"IPC status "+state);}
  snapshot("waiting","");Check(read().Contains("canlı yayında değil"),"offline is explicit");
  File.Delete(beat);snapshot("disconnected","");Check(read()=="Yayın: disconnected","explicit disconnected without heartbeat");
  snapshot("error","");Check(read()=="Yayın: error","preserve actual failure without heartbeat");
  File.WriteAllText(status,"{");Check(read().Contains("doğrulanamıyor"),"broken status");
  File.WriteAllText(status,new string('x',16385));Check(read().Contains("doğrulanamıyor"),"bounded status read");
  heartbeat(stamp);snapshot("connected","7560000000000000001");Check(read().Contains("odaya bağlı"),"recover on fresh verified status");
  Console.WriteLine("NATIVE_LIVE_STATUS checks="+checks+" failures=0; production GameControl, no native calls");
 }
}
