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
  public static string ForFile(string path){
   if(!File.Exists(path))return "new";
   using(var input=Open(path))using(var document=JsonDocument.Parse(input)){
    var root=document.RootElement;JsonElement field,bank,harvested;
    if(root.ValueKind!=JsonValueKind.Object||!root.TryGetProperty("Field",out field)||field.ValueKind!=JsonValueKind.String||!root.TryGetProperty("Bank",out bank)||bank.ValueKind!=JsonValueKind.Number||!root.TryGetProperty("Harvested",out harvested)||harvested.ValueKind!=JsonValueKind.Number)throw new InvalidDataException("Gezegen kaydı doğrulanabilir yerel alan ve para bilgisi içermiyor.");
    using(var output=new MemoryStream()){
     using(var writer=new Utf8JsonWriter(output)){Write(writer,root,"");writer.Flush();}
     using(var sha=SHA256.Create())return "native-v2:"+Hex(sha.ComputeHash(output.ToArray()));
    }
   }
  }
  static bool Ignore(string scope,string name){
   return scope==""&&(name=="DayTime"||name=="PlaySeconds")||scope=="Players[]"&&(name=="LastSeen"||name=="Position"||name=="Heading")||scope=="Capsules[]"&&(name=="Pos"||name=="Facing");
  }
  static void Write(Utf8JsonWriter writer,JsonElement element,string scope){
   if(element.ValueKind==JsonValueKind.Object){
    writer.WriteStartObject();foreach(var property in element.EnumerateObject().OrderBy(p=>p.Name,StringComparer.Ordinal)){
     if(Ignore(scope,property.Name))continue;writer.WritePropertyName(property.Name);Write(writer,property.Value,scope==""?property.Name:scope+"."+property.Name);
    }writer.WriteEndObject();
   }else if(element.ValueKind==JsonValueKind.Array){writer.WriteStartArray();foreach(var value in element.EnumerateArray())Write(writer,value,scope+"[]");writer.WriteEndArray();}
   else element.WriteTo(writer);
  }
 }
}
