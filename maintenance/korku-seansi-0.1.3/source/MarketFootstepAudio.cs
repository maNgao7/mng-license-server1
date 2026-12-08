using LastCall.Audio;
namespace TikMnG.Market {
 internal static class MarketFootstepAudio {
  internal const float SprintGain=.2f;
  // SoundCue.Volume is used by the native PlayOneShot path. Retain the existing
  // 1.2 effects gain for every other cue, including ordinary walk/sneak sounds.
  internal static float Volume(SoundId sound,float nativeVolume){
   return nativeVolume*1.2f*(sound==SoundId.FootstepSprint?SprintGain:1f);
  }
 }
}
