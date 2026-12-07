'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('actual audition diagnostics never reads AudioSource.time without an assigned clip', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'market-preview-diagnostics-'));
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('market-preview-diagnostics-'));
    fs.rmSync(root, { recursive: true, force: true });
  });
  // Compile the unchanged production class against inert managed stand-ins.
  // A forbidden time read throws, representing Unity 6000's repeated warning.
  // No Unity/game process, audio device, playback or connection is exercised.
  const harness = String.raw`
using System;
using System.Collections;
using System.Reflection;
namespace UnityEngine {
 public class Object { public static void Destroy(Object value) {} }
 public class Transform { public void SetParent(Transform parent,bool world) {} }
 public class MonoBehaviour : Object {
  public Transform transform=new Transform();
  public void StartCoroutine(IEnumerator routine) {}
 }
 public class GameObject : Object {
  public Transform transform=new Transform();
  public GameObject(string name) {}
  public T AddComponent<T>() { return (T)Activator.CreateInstance(typeof(T),true); }
 }
 public class AudioClip : Object { public float length=8; }
 public class AudioSource : Object {
  public AudioClip clip; public bool playOnAwake,loop,isPlaying;
  public float spatialBlend,volume,Position; public int TimeReads,PlayCalls;
  public float time { get { TimeReads++; if(clip==null)throw new Exception("AudioSource.time without clip");return Position; } }
  public void Play() { PlayCalls++;isPlaying=true; }
  public void Stop() { isPlaying=false; }
 }
 public enum AudioType { WAV }
 public static class Debug { public static void LogWarning(string value) {} }
}
namespace UnityEngine.Networking {
 public class Pending { public bool isDone=true; }
 public class UnityWebRequest : IDisposable {
  public enum Result { Success }
  public Result result; public string error="";
  public Pending SendWebRequest() { return new Pending(); }
  public void Dispose() {}
 }
 public static class UnityWebRequestMultimedia {
  public static UnityWebRequest GetAudioClip(string uri,UnityEngine.AudioType type) { return new UnityWebRequest(); }
 }
 public static class DownloadHandlerAudioClip {
  public static UnityEngine.AudioClip GetContent(UnityWebRequest request) { return new UnityEngine.AudioClip(); }
 }
}
namespace TikMnG.Market {
 internal class MarketSoundGain : UnityEngine.Object { public float Multiplier;public int Blocks; }
 internal static class MarketSoundSlice {
  public static UnityEngine.AudioClip Cut(UnityEngine.AudioClip original,float start,float end) { return original; }
 }
 internal static class PreviewDiagnosticsTests {
  static int checks;
  static void Check(bool ok,string message) { if(!ok)throw new Exception(message);checks++; }
  static void Set(MarketSoundPreview preview,string name,object value) {
   typeof(MarketSoundPreview).GetField(name,BindingFlags.Instance|BindingFlags.NonPublic).SetValue(preview,value);
  }
  static float Time(MarketSoundPreview preview) {
   var snapshot=preview.Diagnostics;
   return (float)snapshot.GetType().GetProperty("timeSeconds").GetValue(snapshot,null);
  }
  public static void Main() {
   var preview=new MarketSoundPreview();
   Check(Time(preview)==0,"Uninitialized preview must report zero time.");
   var source=new UnityEngine.AudioSource();Set(preview,"source",source);
   for(int poll=0;poll<50;poll++)Check(Time(preview)==0,"Idle diagnostics must report zero.");
   Check(source.TimeReads==0,"Idle polling must never read the native time getter.");
   Set(preview,"loading",true);Set(preview,"selected","pending");
   Check(Time(preview)==0,"A pending load has no assigned clip.");
   var clip=new UnityEngine.AudioClip();Set(preview,"clip",clip);
   Check(Time(preview)==0,"A cached clip is insufficient when source.clip is null.");
   Check(source.TimeReads==0,"Pending/cached polling touched native time.");
   source.clip=clip;source.Position=2.75f;Set(preview,"loading",false);
   Check(Time(preview)==2.75f,"An assigned paused clip must preserve its time.");
   source.isPlaying=true;Check(Time(preview)==2.75f,"An assigned playing clip must preserve its time.");
   Check(source.TimeReads==2,"Valid diagnostic reads should occur exactly once each.");
   preview.Stop();
   for(int poll=0;poll<50;poll++)Check(Time(preview)==0,"Stopped diagnostics must report zero.");
   Check(source.TimeReads==2,"Stop must remove the clip before any further native time read.");
   Check(source.PlayCalls==0,"Diagnostics must not start playback.");
   Console.WriteLine("Sound preview diagnostics: "+checks+" checks passed; no native audio playback.");
  }
 }
}`;
  const source = path.join(root, 'PreviewDiagnosticsTests.cs');
  const exe = path.join(root, 'PreviewDiagnosticsTests.exe');
  fs.writeFileSync(source, harness);
  const compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
  const compiled = spawnSync(compiler, ['/nologo', '/langversion:5', '/target:exe', '/out:' + exe,
    path.resolve(__dirname, '../MarketSoundPreview.cs'), path.resolve(__dirname, '../MarketSoundOptions.cs'), source],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const result = spawnSync(exe, [], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /checks passed; no native audio playback/);
});
