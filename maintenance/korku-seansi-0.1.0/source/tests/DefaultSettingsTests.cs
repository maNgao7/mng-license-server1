using System;
using System.IO;
namespace TikMnG.Market {
 internal static class DefaultSettingsTests {
  static int checks;static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
  static void Main(string[] args){
   string root=args[0];Directory.CreateDirectory(root);string target=Path.Combine(root,"actions.json"),bundle=Path.Combine(root,"defaults.json");
   const string defaults="{\"rules\":[1,2,3],\"account\":\"\"}";File.WriteAllText(bundle,defaults);
   Check(MarketDefaultSettings.Ensure(target,bundle,s=>{if(s!=defaults)throw new Exception();}),"Fresh defaults seeded");
   Check(File.ReadAllText(target)==defaults,"All default bytes preserved");
   File.WriteAllText(target,"user changes");
   Check(!MarketDefaultSettings.Ensure(target,bundle,s=>{throw new Exception("must not validate existing user file");}),"Update does not seed again");
   Check(File.ReadAllText(target)=="user changes","User changes untouched");
   File.WriteAllText(target,"{broken");Check(!MarketDefaultSettings.Ensure(target,bundle,s=>{}),"Broken existing record also protected");
   Check(File.ReadAllText(target)=="{broken","Broken record not silently replaced");File.Delete(target);
   bool rejected=false;try{MarketDefaultSettings.Ensure(target,bundle,s=>{throw new InvalidDataException();});}catch(InvalidDataException){rejected=true;}
   Check(rejected&&!File.Exists(target),"Invalid default cannot create partial target");
   Check(!MarketDefaultSettings.Ensure(target,bundle,s=>File.WriteAllText(target,"concurrent saved user settings")),"Concurrent user save wins");
   Check(File.ReadAllText(target)=="concurrent saved user settings","Concurrent file never replaced");
   Check(Directory.GetFiles(root,"*.tmp").Length==0,"No leftover temporary file");
   Console.WriteLine("Default settings: "+checks+" atomic seeding/preservation checks passed.");
  }
 }
}
