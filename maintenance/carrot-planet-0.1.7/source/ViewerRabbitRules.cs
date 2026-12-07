using System;
using System.Collections.Generic;
using System.IO;
using System.Globalization;
using System.Text;
namespace TikMnG.Carrot {
 public sealed class ViewerRabbitLeaseWindows {
  readonly Dictionary<string,long> until=new Dictionary<string,long>();
  public bool CanJoin(string username,long issuedAtMs){
   if(issuedAtMs<=0)throw new ArgumentOutOfRangeException("issuedAtMs");
   long end;return !until.TryGetValue(ViewerRabbitRules.Handle(username),out end)||issuedAtMs>=end;
  }
  public void Started(string username,long endAtMs){
   username=ViewerRabbitRules.Handle(username);
   if(!until.ContainsKey(username)&&until.Count>=50000)throw new InvalidOperationException("Katılım kimlik kaydı doldu; güvenli yeni oturum gerekiyor.");
   until[username]=endAtMs;
  }
  public void Clear(){until.Clear();}
  public void Load(string path){
   if(!File.Exists(path))return;
   if(new FileInfo(path).Length>8*1024*1024)throw new IOException("Katılım süre kaydı çok büyük.");
   var lines=File.ReadAllLines(path,Encoding.UTF8);
   if(lines.Length<1||lines[0]!="tikmng-viewer-leases-v1"||lines.Length>50001)throw new IOException("Katılım süre kaydı doğrulanamadı.");
   var parsed=new Dictionary<string,long>();
   for(int i=1;i<lines.Length;i++){
    var parts=lines[i].Split('\t');long end;
    if(parts.Length!=2||ViewerRabbitRules.Handle(parts[0])!=parts[0]||parsed.ContainsKey(parts[0])||!long.TryParse(parts[1],NumberStyles.None,CultureInfo.InvariantCulture,out end)||end<=0)throw new IOException("Katılım süre kaydı bozuk; kayıt korundu.");
    parsed.Add(parts[0],end);
   }
   until.Clear();foreach(var row in parsed)until.Add(row.Key,row.Value);
  }
  public void Save(string path){
   Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path)));
   string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
   var rows=new List<string>{"tikmng-viewer-leases-v1"};var names=new List<string>(until.Keys);names.Sort(StringComparer.Ordinal);
   foreach(var name in names)rows.Add(name+"\t"+until[name].ToString(CultureInfo.InvariantCulture));
   try{
    using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
     var bytes=new UTF8Encoding(false).GetBytes(string.Join("\n",rows)+"\n");stream.Write(bytes,0,bytes.Length);stream.Flush(true);
    }
    if(File.Exists(path))File.Replace(temp,path,path+".bak");else File.Move(temp,path);
   }finally{if(File.Exists(temp))File.Delete(temp);}
  }
 }
 public static class ViewerRabbitRules {
  public const int Capacity=256,MaxPerUse=30;
  public const float Radius=1.6f,Speed=7f;
  public const float MinSpawnDistance=50f,MaxSpawnDistance=100f;
  public static float[] SpawnDirection(float[] origin,int slot){
   var up=Unit(origin);float[] east=Math.Abs(up[1])<.9f?new[]{up[2],0f,-up[0]}:new[]{0f,up[2],-up[1]};east=Unit(east);
   float[] north={up[1]*east[2]-up[2]*east[1],up[2]*east[0]-up[0]*east[2],up[0]*east[1]-up[1]*east[0]};
   double azimuth=slot*2.3999632297,r=Math.Sqrt((double)origin[0]*origin[0]+(double)origin[1]*origin[1]+(double)origin[2]*origin[2]);
   double distance=60+30*((slot*.61803398875)%1),angle=2*Math.Asin(Math.Min(.9,distance/(2*r)));var point=new float[3];
   for(int i=0;i<3;i++)point[i]=(float)(up[i]*Math.Cos(angle)+(east[i]*Math.Cos(azimuth)+north[i]*Math.Sin(azimuth))*Math.Sin(angle));
   return Unit(point);
  }
  public static string Handle(string value) {
   string result=(value??"").Trim().TrimStart('@').ToLowerInvariant();
   bool valid=result.Length>=1&&result.Length<=64;
   foreach(char c in result)if(!((c>='a'&&c<='z')||(c>='0'&&c<='9')||c=='_'||c=='.'))valid=false;
   if(!valid)throw new ArgumentException("Katılımcı kimliği geçersiz.");
   return result;
  }
  public static void Duration(int seconds){if(seconds<1||seconds>3600)throw new ArgumentOutOfRangeException("seconds");}
  public static float[] Unit(float[] p){
   double r=Math.Sqrt((double)p[0]*p[0]+(double)p[1]*p[1]+(double)p[2]*p[2]);
   if(r<.001||double.IsNaN(r)||double.IsInfinity(r))throw new ArgumentException("Tavşan konumu geçersiz.");
   return new[]{(float)(p[0]/r),(float)(p[1]/r),(float)(p[2]/r)};
  }
  public static float Distance(float[] a,float[] b){float x=a[0]-b[0],y=a[1]-b[1],z=a[2]-b[2];return(float)Math.Sqrt(x*x+y*y+z*z);}
  public static float[] Step(float[] from,float[] to,float dt){
   float distance=Distance(from,to),fraction=distance<.001f?0:Math.Min(1,Speed*Math.Max(0,Math.Min(.1f,dt))/distance);
   return Unit(new[]{from[0]+(to[0]-from[0])*fraction,from[1]+(to[1]-from[1])*fraction,from[2]+(to[2]-from[2])*fraction});
  }
 }
}
