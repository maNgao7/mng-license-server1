using System;
using System.Diagnostics;
using System.Globalization;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 // Drawing only. The supplied snapshot is authoritative, including cancellation
 // by planting. The animation clock cannot finish a round or award a WIN.
 public static class RoundPresentation {
  static IntPtr plate,title,number,note,track,fill;
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static int lastCountdown=-1;static double changedAt;
  public static void Build(IntPtr root){
   if(plate!=IntPtr.Zero){Reattach(root);return;}
   plate=U.Box(root,0,0,390,230,.97f);U.Fill(plate,.16f,.09f,.25f,.97f);
   title=U.Label(plate,"",16,15,358,32,23);
   number=U.Label(plate,"",16,51,358,91,67);U.Ink(number,1f,.65f,.19f);
   note=U.Label(plate,"",16,148,358,46,14);
   track=U.Box(plate,25,207,340,7,1);U.Fill(track,.29f,.19f,.35f,1);
   fill=U.Box(track,0,0,1,7,1);U.Fill(fill,.95f,.53f,.14f,1);
   U.Display(plate,false);
  }
  public static void Reattach(IntPtr root){if(plate!=IntPtr.Zero)N.Call(root,"Add",A.Ref(plate));}
  public static void Tick(bool visible,float w,float h,int countdown,string state,long wins,int target,bool refilling){
   if(plate==IntPtr.Zero)return;
   double now=clock.Elapsed.TotalSeconds;
   if(countdown!=lastCountdown){lastCountdown=countdown;changedAt=now;}
   bool failed=state=="failed"||state=="blocked",win=state=="win";
   bool counting=!failed&&!win&&!refilling&&countdown>=0&&state=="countdown";
   bool show=visible&&(failed||win||counting||refilling);
   U.Display(plate,show);if(!show)return;
   float width=Math.Max(180,Math.Min(390,w-24)),x=(w-width)/2;
   U.Rect(plate,x,Math.Max(12,(h-230)/2),width,230);
   U.Rect(title,12,15,width-24,32);U.Length(title,"fontSize",(width<300?18:23)*1.5f);
   U.Rect(note,12,148,width-24,46);U.Length(note,"fontSize",(width<300?11:14)*1.5f);
   // A short gentle size pulse per native second, independent of frame rate.
   float pulse=counting?(float)Math.Max(0,1-(now-changedAt)/.32):0;
   U.Rect(number,12,51-pulse*3,width-24,91+pulse*6);
   U.Length(number,"fontSize",(counting?67+7*pulse:failed?28:39)*1.5f);
   string heading=failed?"TUR BEKLETİLİYOR":win?"BEREKETLİ HASAT!":refilling?"YENİ EKİM":"HASAT TAMAM!";
   string value=failed?"KONTROL GEREKLİ":win?"WIN":refilling?"HAZIRLANIYOR":Math.Min(10,Math.Max(0,countdown)).ToString(CultureInfo.InvariantCulture);
   if(width<300&&!counting)U.Length(number,"fontSize",(failed?19:24)*1.5f);
   N.Call(title,"set_text",A.String(heading));N.Call(number,"set_text",A.String(value));
   N.Call(note,"set_text",A.String(failed?"Tur durumu kontrol edilmeli.":win||refilling?"W "+Math.Max(0,wins)+"/"+Math.Max(1,target)+"\nHavuçlar yeni tura hazırlanıyor.":"Yeni havuç ekilirse sayaç durur.\nBir sonraki WIN yaklaşıyor!"));
   U.Ink(number,1f,failed?.55f:.65f,failed?.4f:.19f);
   U.Display(track,counting||refilling);
   U.Rect(track,25,207,width-50,7);
   // Count only the supplied seconds. Interpolation decorates the current step
   // but never draws the next one before the round core supplies it.
   float progress=counting?(10-Math.Min(10,Math.Max(0,countdown)))/10f:1;
   U.Rect(fill,0,0,Math.Max(1,(width-50)*progress),7);
   N.Call(plate,"BringToFront");
  }
 }
}
