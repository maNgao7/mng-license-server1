using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;
namespace TikMnG.Carrot {
 // Native final shutdown updates the clock, LastSeen and dropped-object pose
 // after its completed save task. Those fields cannot change gift outcomes.
 // Every other property, including unknown future fields, remains protected.
 public static class CheckpointFingerprint {
  const long Maximum=64L*1024*1024;
  public static string RawHash(string path){if(!File.Exists(path))return "new";using(var sha=SHA256.Create())using(var stream=Open(path))return Hex(sha.ComputeHash(stream));}
  static FileStream Open(string path){var s=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read);if(s.Length>Maximum){s.Dispose();throw new InvalidDataException("Gezegen kaydı güvenli boyut sınırını aştı.");}return s;}
  static string Hex(byte[] b){return BitConverter.ToString(b).Replace("-","").ToLowerInvariant();}
  public static string ForFile(string path){return Fingerprint(path,true);}
  public static string LegacyForFile(string path){return Fingerprint(path,false);}
  public static string[] CompatibleBackupHashes(string path){
   string backup=path+".bak";
   if(!File.Exists(path)||!File.Exists(backup))return new string[0];
   try{
    // An exact old checkpoint may match the last completed native backup.
    // Accept it only when ALL current protected state also matches that backup.
    if(ForFile(path)!=ForFile(backup))return new string[0];
    return new[]{LegacyForFile(backup),RawHash(backup)};
   }catch(IOException){return new string[0];}catch(JsonException){return new string[0];}
  }
  static string Fingerprint(string path,bool current){
   if(!File.Exists(path))return "new";
   using(var input=Open(path))using(var document=JsonDocument.Parse(input)){
    var root=document.RootElement;JsonElement field,bank,harvested;
    if(root.ValueKind!=JsonValueKind.Object||!root.TryGetProperty("Field",out field)||field.ValueKind!=JsonValueKind.String||!root.TryGetProperty("Bank",out bank)||bank.ValueKind!=JsonValueKind.Number||!root.TryGetProperty("Harvested",out harvested)||harvested.ValueKind!=JsonValueKind.Number)throw new InvalidDataException("Gezegen kaydı doğrulanabilir yerel alan ve para bilgisi içermiyor.");
    using(var output=new MemoryStream()){
     using(var writer=new Utf8JsonWriter(output)){Write(writer,root,"",current);writer.Flush();}
     using(var sha=SHA256.Create())return (current?"native-v3:":"native-v2:")+Hex(sha.ComputeHash(output.ToArray()));
    }
   }
  }
  static bool Ignore(string scope,string name,bool current){
   return scope==""&&(name=="DayTime"||name=="PlaySeconds"||current&&name=="PlayersSeconds")||scope=="Players[]"&&(name=="LastSeen"||name=="Position"||name=="Heading"||current&&name=="PlaySeconds")||scope=="Capsules[]"&&(name=="Pos"||name=="Facing");
  }
  static void Write(Utf8JsonWriter writer,JsonElement element,string scope,bool current){
   if(element.ValueKind==JsonValueKind.Object){
    writer.WriteStartObject();foreach(var property in element.EnumerateObject().OrderBy(p=>p.Name,StringComparer.Ordinal)){
     if(Ignore(scope,property.Name,current))continue;writer.WritePropertyName(property.Name);Write(writer,property.Value,scope==""?property.Name:scope+"."+property.Name,current);
    }writer.WriteEndObject();
   }else if(element.ValueKind==JsonValueKind.Array){writer.WriteStartArray();foreach(var value in element.EnumerateArray())Write(writer,value,scope+"[]",current);writer.WriteEndArray();}
   else element.WriteTo(writer);
  }
 }
}
