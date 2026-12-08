using System;
using System.Reflection;
using HarmonyLib;
using UnityEngine;
using LastCall.Audio;
using LastCall.Core;
using LastCall.Player;
using LastCall.Shift;

namespace TikMnG.Market {
 // Main's delayed initialization: AddComponent<MarketVoiceHearing>().Initialize().
 // Expose Diagnostics separately from gift receipts/counters. The selected
 // device/visibility stay native; mute/presentation gates also guard
 // input packing and the native microphone-only NoiseSystem emitter.
 internal sealed class MarketVoiceHearing : MonoBehaviour {
  internal static MarketVoiceHearing Instance;
  [ThreadStatic] internal static int MicrophoneScope;
  static readonly FieldInfo RecorderField = AccessTools.Field(typeof(PlayerVoice), "recorder");
  static readonly FieldInfo BalanceField = AccessTools.Field(typeof(PlayerVoice), "balance");
  static readonly FieldInfo HealthField = AccessTools.Field(typeof(PlayerVoice), "health");
  static readonly FieldInfo SpeakingField = AccessTools.Field(typeof(PlayerVoice), "speaking");
  static readonly FieldInfo HeldField = AccessTools.Field(typeof(PlayerVoice), "heldNoise");
  static readonly FieldInfo PendingField = AccessTools.Field(typeof(PlayerVoice), "pendingNoise");
  static readonly PropertyInfo NoiseProperty = AccessTools.Property(typeof(PlayerVoice), "CurrentNoise");
  static readonly PropertyInfo RecordingProperty = AccessTools.Property(RecorderField.FieldType, "RecordingEnabled");
  static readonly PropertyInfo TransmitProperty = AccessTools.Property(RecorderField.FieldType, "TransmitEnabled");
  static readonly PropertyInfo ThresholdProperty = AccessTools.Property(RecorderField.FieldType, "VoiceDetectionThreshold");
  Harmony harmony;
  object adjustedRecorder;
  float originalThreshold, appliedThreshold, rawPeak, noise;
  double lastPulse = Double.NegativeInfinity;
  Vector3 lastPosition;
  long samples, pulses, recipients;
  int lastRecipients;
  string error = "";
  bool initialized;

  void Update(){MarketMicrophoneInput.Tick();}
  internal static bool Controls(PlayerVoice voice){
   var owner=MarketPlugin.Instance;
   return owner!=null&&owner.MicrophoneSettings!=null&&voice!=null&&voice.Object!=null&&voice.Object.IsValid&&voice.HasInputAuthority;
  }
  internal static bool CaptureAllowed(PlayerVoice voice){
   var owner=MarketPlugin.Instance;var health=HealthField.GetValue(voice) as PlayerHealth;
   return !MarketPlugin.EntranceActive&&MarketMicrophoneInput.CaptureEnabled&&(health==null||VoiceRules.InTheStore(health.IsDead,health.Escaped))&&
    (owner.Health==null||!owner.Health.Catching)&&(owner.Survival==null||!owner.Survival.DeathActive);
  }
  internal static bool PositiveSample(PlayerVoice voice){
   return CaptureAllowed(voice)&&MarketVoicePolicy.CanHear(MarketMicrophoneInput.IsOpen,MarketPresentationAudio.SuppressMicrophone,
    voice.Talking,MicrophoneLevel.Live,MicrophoneLevel.RecorderActive,MicrophoneLevel.Peak,voice.CurrentNoise);
  }
  internal static void Silence(PlayerVoice voice){
   // Stop only this local native recorder. No device/privacy/Windows settings,
   // action AudioSources, narration, or remote playback are touched.
   var recorder=RecorderField.GetValue(voice);
   if(recorder!=null){
    if((bool)TransmitProperty.GetValue(recorder,null))TransmitProperty.SetValue(recorder,false,null);
    if((bool)RecordingProperty.GetValue(recorder,null))RecordingProperty.SetValue(recorder,false,null);
   }
   ClearNoise(voice);MicrophoneLevel.Report(0f);
  }
  internal static void ClearNoise(PlayerVoice voice){
   SpeakingField.SetValue(voice,false);NoiseProperty.SetValue(voice,0f,null);
   HeldField.SetValue(voice,0f);PendingField.SetValue(voice,0f);
  }

  internal void Initialize() {
   if (initialized) return;
   if (Instance != null && Instance != this) throw new InvalidOperationException("Microphone hearing already has an owner.");
   Instance = this;
   harmony = new Harmony("com.tikmng.lastcallmarket.microphone-hearing");
   harmony.PatchAll(typeof(MarketVoiceHearingPatches));
   initialized = true;
  }
  internal bool BeforeMicrophone(PlayerVoice voice) {
   if (!initialized || MarketPlugin.Instance == null || voice == null || voice.Object == null || !voice.Object.IsValid || !voice.HasInputAuthority) return false;
   var balance = BalanceField.GetValue(voice) as BalanceConfig;
   var recorder = RecorderField.GetValue(voice);
   if (balance == null || recorder == null) return false;
   // The native detector gates VoiceRules.Noise BEFORE it is called. Lower
   // only this recorder's detection threshold to match our computation; gain
   // alone cannot make a sample reach a branch the old detector rejects.
   if (!System.Object.ReferenceEquals(recorder, adjustedRecorder)) {
    RestoreThreshold();
    originalThreshold = (float)ThresholdProperty.GetValue(recorder, null);
    adjustedRecorder = recorder;
   }
   appliedThreshold = MarketVoicePolicy.RawThreshold(balance.VoiceQuietDb);
   if (Math.Abs((float)ThresholdProperty.GetValue(recorder, null) - appliedThreshold) > .0000001f) ThresholdProperty.SetValue(recorder, appliedThreshold, null);
   return true;
  }
  internal void AfterMicrophone(PlayerVoice voice) {
   samples++;
   rawPeak = MicrophoneLevel.Live ? MicrophoneLevel.Peak : 0f;
   noise = voice.CurrentNoise;
   // Native visibility, selected device and detector remain authoritative.
   // A muted/presentation sample or detector hangover must not enter either
   // the extension or the native packed-voice NoiseSystem pipeline.
   if (!voice.HasStateAuthority || !PositiveSample(voice)) return;
   var director = MarketPlugin.Director();
   var health = HealthField.GetValue(voice) as PlayerHealth;
   var owner = MarketPlugin.Instance;
   if (director == null || director.Phase != MatchPhase.ShiftActive || health == null || !VoiceRules.InTheStore(health.IsDead, health.Escaped) || owner == null || owner.Health != null && owner.Health.Catching) return;
   double now = Time.unscaledTimeAsDouble;
   if (!MarketVoicePolicy.Due(now, lastPulse, noise) || MarketMonsterDirector.Instance == null) return;
   // Snapshot only a real positive native microphone sample. No receipt,
   // synthetic sound, AudioSource changes, or silent current-player tracking.
   var position = voice.transform.position + Vector3.up * 1.6f;
   lastRecipients = MarketMonsterDirector.Instance.HearActionSound(position, voice.gameObject, Math.Min(1f, noise / 10f));
   lastPulse = now; lastPosition = position; pulses++; recipients += lastRecipients;
  }
  internal object Diagnostics {
   get { return new { initialized = initialized, open = MarketMicrophoneInput.IsOpen, captureEnabled = MarketMicrophoneInput.CaptureEnabled, presentationSuppressed = MarketPresentationAudio.SuppressMicrophone,
    toggleCount = MarketMicrophoneInput.ToggleCount, settingsError = MarketPlugin.Instance==null||MarketPlugin.Instance.MicrophoneSettings==null?null:MarketPlugin.Instance.MicrophoneSettings.Error,
    gain = MarketVoicePolicy.Gain, quietDb = MarketVoicePolicy.QuietDb,
    rawThreshold = appliedThreshold, rawPeak = rawPeak, boostedPeak = MarketVoicePolicy.Amplify(rawPeak), noise = noise,
    intervalSeconds = MarketVoicePolicy.PulseInterval, samples = samples, pulses = pulses,
    lastRecipients = lastRecipients, recipients = recipients,
    position = pulses == 0 ? null : new[] { lastPosition.x, lastPosition.y, lastPosition.z },
    age = pulses == 0 ? -1 : Time.unscaledTimeAsDouble - lastPulse, error = error }; }
  }
  void RestoreThreshold() {
   if (adjustedRecorder == null) return;
   try {
    if (Math.Abs((float)ThresholdProperty.GetValue(adjustedRecorder, null) - appliedThreshold) < .0000001f) ThresholdProperty.SetValue(adjustedRecorder, originalThreshold, null);
   } catch (Exception e) { error = e.GetBaseException().Message; }
   adjustedRecorder = null;
  }
  void OnDestroy() {
   RestoreThreshold();
   if (harmony != null) harmony.UnpatchSelf();
   if (Instance == this) Instance = null;
  }
 }
 internal static class MarketVoiceHearingPatches {
  [HarmonyPatch(typeof(PlayerVoice), "UpdateMicrophone"), HarmonyPrefix]
  static bool BeforeMicrophone(PlayerVoice __instance, out bool __state) {
   __state=false;MarketMicrophoneInput.Tick();
   if(MarketVoiceHearing.Controls(__instance)&&!MarketVoiceHearing.CaptureAllowed(__instance)){
    MarketVoiceHearing.Silence(__instance);return false;
   }
   var hearing = MarketVoiceHearing.Instance;
   __state = hearing != null && hearing.BeforeMicrophone(__instance);
   if (__state) MarketVoiceHearing.MicrophoneScope++;
   return true;
  }
  [HarmonyPatch(typeof(PlayerVoice), "TakeVoice"), HarmonyPrefix]
  static bool PackMicrophone(PlayerVoice __instance,ref byte __result){
   if(!MarketVoiceHearing.Controls(__instance)||MarketVoiceHearing.PositiveSample(__instance))return true;
   if(!MarketVoiceHearing.CaptureAllowed(__instance))MarketVoiceHearing.Silence(__instance);
   else MarketVoiceHearing.ClearNoise(__instance);
   __result=0;return false;
  }
  [HarmonyPatch(typeof(PlayerVoice), "FixedUpdateNetwork"), HarmonyPrefix]
  static bool NativeMicrophoneNoise(PlayerVoice __instance){
   if(!MarketVoiceHearing.Controls(__instance))return true;
   // Input.Voice/pendingNoise can contain a pre-mute sample. Do not drain it
   // during suppression or replay it after reopening on silent input.
   if(MarketVoiceHearing.PositiveSample(__instance))return true;
   if(!MarketVoiceHearing.CaptureAllowed(__instance))MarketVoiceHearing.Silence(__instance);
   else MarketVoiceHearing.ClearNoise(__instance);
   return false;
  }
  [HarmonyPatch(typeof(PlayerVoice), "UpdateMicrophone"), HarmonyPostfix]
  static void AfterMicrophone(PlayerVoice __instance, bool __state) {
   var hearing = MarketVoiceHearing.Instance;
   if (__state && hearing != null) hearing.AfterMicrophone(__instance);
  }
  [HarmonyPatch(typeof(PlayerVoice), "UpdateMicrophone"), HarmonyFinalizer]
  static void EndMicrophone(bool __state) { if (__state) MarketVoiceHearing.MicrophoneScope--; }
  [HarmonyPatch(typeof(VoiceRules), "Noise"), HarmonyPrefix]
  static void SensitiveMicrophone(ref float amplitude, ref float quietDb) {
   if (MarketVoiceHearing.Instance == null || MarketPlugin.Instance == null || MarketVoiceHearing.MicrophoneScope <= 0) return;
   amplitude = MarketVoicePolicy.Amplify(amplitude);
   quietDb = MarketVoicePolicy.EffectiveQuiet(quietDb);
  }
 }
}
