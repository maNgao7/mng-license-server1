using System;
using System.Collections.Generic;
using LastCall.Monster;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace TikMnG.Market {
 // Parent hook, once in MarketPlugin.Initialize after monsterDirector.Initialize():
 // gameObject.AddComponent<MarketCreatureAppearance>().Initialize();
 // Unity drives Update; do NOT also call it from MarketPlugin.Update.
 // Optional: appearance.Apply(nativeRenderer) immediately after a native spawn.
 // Jumpscare's existing sharedMaterials copy inherits the purple textures, with
 // or without a copied lighting property block. Keep this owner alive until all
 // presentation copies have finished. Destroying it restores live source slots.
 // No Awake, Harmony patch, mesh/Animator/transform, AI, physics or noise writes.
 // Inspection: Steam build 27148530, Unity 6000.6.5f1, private preview only.
 // Monster/Visual/FunkyToon: 15609 vertices, no COLOR vertex channel, ONE atlas
 // material M_Monster_Funkytoon_MAT, Shader Graphs/Cursed_Shader. Both 2048x2048
 // FunkyToon_BaseMap and FunkyTooth_DirtColor contain pigment; Dirt_Value=.85.
 // Eyes/pupils/teeth share the atlas. Multiplying the red map by purple fails.
 // Recolour BOTH pigment maps, preserve near-neutral pixels and all alpha/value
 // detail; keep native normal, AO/mask, UVs, shader, lighting and render flags.
 internal sealed class MarketCreatureAppearance : MonoBehaviour {
  internal const int MaxRenderers = 16, MaxMaterials = 4;
  internal const int MaxTextureSide = 2048, MaxMaterialSlots = 8;
  const string BodyMaterial = "M_Monster_Funkytoon_MAT";
  const string BodyShader = "Shader Graphs/Cursed_Shader";
  const string PurpleSuffix = " (TikMnG purple)";
  sealed class Palette {
   internal Material Source, Purple;
   internal Texture2D Base, Dirt;
  }
  sealed class Binding {
   internal Renderer Renderer;
   internal Material[] Before, After;
  }
  readonly List<GameObject> roots = new List<GameObject>(256);
  readonly List<MonsterAI> monsters = new List<MonsterAI>(16);
  readonly List<Renderer> renderers = new List<Renderer>(MaxRenderers);
  readonly List<Material> materials = new List<Material>(MaxMaterialSlots);
  readonly List<Palette> palettes = new List<Palette>(MaxMaterials);
  readonly List<Binding> bindings = new List<Binding>(MaxRenderers);
  bool initialized;
  float nextScan;
  public string LastError { get; private set; }
  public int TrackedRenderers { get { return bindings.Count; } }
  public int ClonedMaterials { get; private set; }
  public long RecoloredPixels { get; private set; }

  public void Initialize() {
   if (initialized) return;
   LastError = "";
   initialized = true;
   nextScan = 0f;
  }
  void Update() {
   if (!initialized || Time.unscaledTime < nextScan) return;
   nextScan = Time.unscaledTime + .5f;
   // No arrays, LINQ, closures, material instances or GPU readbacks per frame.
   // Once five bodies are bound, only these bounded validity checks remain.
   for (int i = bindings.Count - 1; i >= 0; --i)
    if (bindings[i].Renderer == null) bindings.RemoveAt(i);
   if (bindings.Count >= (MarketPlugin.Instance==null||MarketPlugin.Instance.Survival==null?3:MarketPlugin.Instance.Survival.CreatureCount)) return;
   Refresh();
  }
  public void Refresh() {
   if (!initialized) return;
   for (int sceneIndex = 0; sceneIndex < SceneManager.sceneCount; ++sceneIndex) {
    Scene scene = SceneManager.GetSceneAt(sceneIndex);
    if (!scene.isLoaded) continue;
    // Unity's List overloads reuse storage. Initial discovery can grow scratch
    // capacity with the native scene; retained material/renderer caches are capped.
    roots.Clear();
    scene.GetRootGameObjects(roots);
    for (int rootIndex = 0; rootIndex < roots.Count; ++rootIndex) {
     monsters.Clear();
     roots[rootIndex].GetComponentsInChildren<MonsterAI>(true, monsters);
     for (int aiIndex = 0; aiIndex < monsters.Count; ++aiIndex) {
      if (monsters[aiIndex] == null) continue;
      renderers.Clear();
      monsters[aiIndex].GetComponentsInChildren<Renderer>(true, renderers);
      for (int r = 0; r < renderers.Count; ++r) Apply(renderers[r]);
     }
    }
   }
   // Scratch lists must not retain old scene objects between discoveries.
   roots.Clear(); monsters.Clear(); renderers.Clear(); materials.Clear();
  }
  public bool Apply(Renderer renderer) {
   if (!initialized || renderer == null || !(renderer is SkinnedMeshRenderer || renderer is MeshRenderer)) return false;
   for (int i = 0; i < bindings.Count; ++i)
    if (bindings[i].Renderer == renderer) return true;
   if (bindings.Count >= MaxRenderers) { LastError = "Creature appearance renderer limit reached."; return false; }
   materials.Clear();
   renderer.GetSharedMaterials(materials);
   if (materials.Count > MaxMaterialSlots) { LastError = "Unexpected native material slot count."; materials.Clear(); return false; }
   Binding binding = null;
   for (int slot = 0; slot < materials.Count; ++slot) {
    Material source = materials[slot];
    if (!Matches(source)) continue;
    Palette palette = GetPalette(source);
    if (palette == null || palette.Purple == null) continue;
    if (binding == null) binding = new Binding { Renderer = renderer, Before = materials.ToArray() };
    materials[slot] = palette.Purple;
   }
   if (binding == null) { materials.Clear(); return false; }
   binding.After = materials.ToArray();
   renderer.SetSharedMaterials(materials);
   bindings.Add(binding);
   materials.Clear();
   return true;
  }
  static bool Matches(Material material) {
   return material != null && material.shader != null && material.shader.name == BodyShader &&
    (material.name == BodyMaterial || material.name == BodyMaterial + " (Instance)") &&
    material.HasProperty("_BaseMap") && material.HasProperty("_Dirt_Base_Color");
  }
  Palette GetPalette(Material source) {
   for (int i = 0; i < palettes.Count; ++i)
    if (palettes[i].Source == source || palettes[i].Purple == source) return palettes[i];
   if (palettes.Count >= MaxMaterials) { LastError = "Creature appearance material limit reached."; return null; }
   var palette = new Palette { Source = source };
   // Cache failures too: no repeated failed readbacks/allocations every scan.
   palettes.Add(palette);
   try {
    long changedBase, changedDirt;
    palette.Base = PurpleTexture(source.GetTexture("_BaseMap") as Texture2D, out changedBase);
    palette.Dirt = PurpleTexture(source.GetTexture("_Dirt_Base_Color") as Texture2D, out changedDirt);
    if (changedBase == 0 || changedDirt == 0) throw new InvalidOperationException("Native pigment maps have no recolourable pixels.");
    palette.Purple = new Material(source);
    palette.Purple.name = BodyMaterial + PurpleSuffix;
    palette.Purple.hideFlags = HideFlags.HideAndDontSave;
    palette.Purple.SetTexture("_BaseMap", palette.Base);
    palette.Purple.SetTexture("_Dirt_Base_Color", palette.Dirt);
    // Remove the warm global tint, retaining its native maximum brightness and
    // alpha. Pigment is already purple; whites/pupils must stay neutral.
    Color tint = source.GetColor("_Color");
    float value = Mathf.Max(tint.r, Mathf.Max(tint.g, tint.b));
    palette.Purple.SetColor("_Color", new Color(value, value, value, tint.a));
    if (source.HasProperty("_Emission_Color")) {
     Color emission = source.GetColor("_Emission_Color");
     float high = Mathf.Max(emission.r, Mathf.Max(emission.g, emission.b));
     float low = Mathf.Min(emission.r, Mathf.Min(emission.g, emission.b));
     palette.Purple.SetColor("_Emission_Color", new Color(low + (high - low) * .5f, low, high, emission.a));
    }
    RecoloredPixels += changedBase + changedDirt;
    ClonedMaterials++;
   } catch (Exception exception) {
    LastError = "Creature appearance: " + exception.Message;
    DestroyPalette(palette);
   }
   return palette;
  }
  static Texture2D PurpleTexture(Texture2D source, out long changed) {
   changed = 0;
   if (source == null || source.width < 1 || source.height < 1 || source.width > MaxTextureSide || source.height > MaxTextureSide)
    throw new InvalidOperationException("Missing or unsupported native pigment texture (maximum 2048 square).");
   RenderTexture previous = RenderTexture.active, temporary = null;
   bool previousSrgb = GL.sRGBWrite;
   Texture2D result = null;
   try {
    // Native maps are NOT CPU-readable. A single full-size sRGB GPU readback
    // per pigment map avoids touching Steam assets or discarding atlas detail.
    temporary = RenderTexture.GetTemporary(source.width, source.height, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
    GL.sRGBWrite = QualitySettings.activeColorSpace == ColorSpace.Linear;
    Graphics.Blit(source, temporary);
    RenderTexture.active = temporary;
    bool mipmaps = source.mipmapCount > 1;
    result = new Texture2D(source.width, source.height, TextureFormat.RGBA32, mipmaps, false);
    result.name = source.name + PurpleSuffix;
    result.hideFlags = HideFlags.HideAndDontSave;
    result.ReadPixels(new Rect(0, 0, source.width, source.height), 0, 0, false);
    Color32[] pixels = result.GetPixels32();
    for (int i = 0; i < pixels.Length; ++i) {
     Color32 before = pixels[i], after = RecolorPixel(before);
     if (before.r != after.r || before.g != after.g || before.b != after.b) ++changed;
     pixels[i] = after;
    }
    result.SetPixels32(pixels);
    result.filterMode = source.filterMode;
    result.wrapModeU = source.wrapModeU;
    result.wrapModeV = source.wrapModeV;
    result.anisoLevel = source.anisoLevel;
    result.mipMapBias = source.mipMapBias;
    result.Apply(mipmaps, true); // Release CPU pixels, retain generated mip chain.
    return result;
   } catch { if (result != null) UnityEngine.Object.Destroy(result); throw; }
   finally {
    RenderTexture.active = previous;
    GL.sRGBWrite = previousSrgb;
    if (temporary != null) RenderTexture.ReleaseTemporary(temporary);
   }
  }
  internal static Color32 RecolorPixel(Color32 pixel) {
   int high = Math.Max(pixel.r, Math.Max(pixel.g, pixel.b));
   int low = Math.Min(pixel.r, Math.Min(pixel.g, pixel.b));
   int chroma = high - low;
   // Preserve white eyes, black pupils, teeth, near-neutral dirt and alpha.
   // HSV hue replacement at .75; max/min (value/saturation) are unchanged.
   // Blue is CREATED from red's value; this is not RGB multiplication.
   if (chroma < 12 || high < 16) return pixel;
   return new Color32((byte)(low + (chroma + 1) / 2), (byte)low, (byte)high, pixel.a);
  }
  void OnDestroy() {
   initialized = false;
   for (int i = 0; i < bindings.Count; ++i) {
    Binding binding = bindings[i];
    if (binding.Renderer == null) continue;
    materials.Clear(); binding.Renderer.GetSharedMaterials(materials);
    bool changed = false;
    for (int slot = 0; slot < materials.Count && slot < binding.After.Length; ++slot) {
     // Never undo another component's subsequent material replacement.
     if (binding.After[slot] != binding.Before[slot] && materials[slot] == binding.After[slot]) {
      materials[slot] = binding.Before[slot]; changed = true;
     }
    }
    if (changed) binding.Renderer.SetSharedMaterials(materials);
   }
   bindings.Clear(); materials.Clear(); roots.Clear(); monsters.Clear(); renderers.Clear();
   for (int i = 0; i < palettes.Count; ++i) DestroyPalette(palettes[i]);
   palettes.Clear();
  }
  static void DestroyPalette(Palette palette) {
   if (palette.Purple != null) UnityEngine.Object.Destroy(palette.Purple);
   if (palette.Base != null) UnityEngine.Object.Destroy(palette.Base);
   if (palette.Dirt != null) UnityEngine.Object.Destroy(palette.Dirt);
   palette.Purple = null; palette.Base = null; palette.Dirt = null;
  }
 }
}
