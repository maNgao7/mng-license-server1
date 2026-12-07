using System;
using UnityEngine;
namespace TikMnG.Market {
 // A quiet local lens motor. It never enters NoiseSystem or the effect queue.
 internal sealed class MarketCameraFoley:MonoBehaviour {
  AudioSource source;AudioClip inward,outward;IDisposable echo;
  bool wasActive;float lastFov;double nextPulse,stopAt;int starts;string direction="";
  void Start(){
   source=gameObject.AddComponent<AudioSource>();source.playOnAwake=false;source.spatialBlend=0;source.volume=.32f;source.loop=false;
   inward=Make(true);outward=Make(false);
  }
  static AudioClip Make(bool zoomIn){
   const int rate=22050;const int samples=4410;var data=new float[samples];
   for(int i=0;i<samples;i++){
    double t=(double)i/rate,p=(double)i/(samples-1),envelope=Math.Sin(Math.PI*p);envelope*=envelope;
    double frequency=zoomIn?360+140*p:500-160*p;
    data[i]=(float)(envelope*(.14*Math.Sin(2*Math.PI*frequency*t)+.035*Math.Sin(2*Math.PI*83*t)));
   }
   var clip=AudioClip.Create(zoomIn?"TikMnG lens in":"TikMnG lens out",samples,1,rate,false);clip.SetData(data,0);return clip;
  }
  void Update(){
   if(source==null)return;
   double now=Time.unscaledTimeAsDouble;
   if(echo!=null&&(!source.isPlaying||now>=stopAt)){echo.Dispose();echo=null;}
   bool active=MarketCameraZoom.Active;float fov=MarketCameraZoom.Fov;
   bool permitted=!MarketJump.InputBlocked()&&!MarketPlugin.CampaignFinished;
   if(permitted){
    if(active&&!wasActive)Pulse(true,now);
    else if(!active&&wasActive)Pulse(false,now);
    else if(active&&Mathf.Abs(fov-lastFov)>1.2f)Pulse(fov<lastFov,now);
   }else if(source.isPlaying){source.Stop();if(echo!=null){echo.Dispose();echo=null;}}
   wasActive=active;lastFov=fov;
  }
  void Pulse(bool zoomIn,double now){
   if(now<nextPulse)return;nextPulse=now+.13;
   if(echo!=null)echo.Dispose();echo=MarketPresentationAudio.Begin();stopAt=now+.25;
   source.clip=zoomIn?inward:outward;source.Play();starts++;direction=zoomIn?"in":"out";
  }
  internal object Diagnostics {get{return new{starts=starts,direction=direction,playing=source!=null&&source.isPlaying,volume=.32f,nativeNoise=false};}}
  void OnDisable(){if(source!=null)source.Stop();if(echo!=null){echo.Dispose();echo=null;}wasActive=false;}
  void OnDestroy(){OnDisable();if(inward!=null)Destroy(inward);if(outward!=null)Destroy(outward);}
 }
}
