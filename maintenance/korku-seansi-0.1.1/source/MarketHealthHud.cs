using System;
using System.Globalization;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace TikMnG.Market
{
    /// <summary>Presentation only. The host owns lives, hit age and gameplay.</summary>
    public sealed class MarketHealthHud : MonoBehaviour
    {
        const int MaxSegments = 10;
        const int MaximumLives = 1000000;
        const float HitDuration = .35f;
        static readonly Color Dark = new Color(.025f, .035f, .045f, .68f);
        static readonly Color Empty = new Color(.16f, .15f, .18f, 1f);
        static readonly Color Healthy = new Color(.31f, .91f, .65f, 1f);
        static readonly Color Wounded = new Color(1f, .66f, .22f, 1f);
        static readonly Color Critical = new Color(1f, .29f, .25f, 1f);
        readonly Image[] tracks = new Image[MaxSegments];
        readonly Image[] segments = new Image[MaxSegments];
        readonly Image[] glints = new Image[MaxSegments];
        GameObject overlay;
        Image plate, edge;
        Text label, count;
        Sprite roundedSprite;Texture2D roundedTexture;
        Font font;
        bool started, disposed, requestedVisible;
        int requestedLives = 3, requestedCapacity = 3;
        int displayedLives = -1, displayedCapacity = -1;
        float requestedHitAge = -1f;
        RectTransform noiseRoot;
        Graphic attachedNoiseLabel;
        Text microphoneStatus;bool? shownMicrophone;
        sealed class NoiseLayout {
            internal RectTransform rect; internal Transform parent;
            internal Vector2 anchorMin, anchorMax, pivot, position, size;
            internal Vector3 scale; internal Quaternion rotation;
            internal Text text; internal int fontSize; internal TextAnchor alignment;
        }
        readonly List<NoiseLayout> noiseLayouts = new List<NoiseLayout>();

        public void PlaceNoiseMeter(Graphic nativeLabel, Image[] nativeSegments)
        {
            if (!started || disposed || nativeLabel == null || nativeSegments == null) return;
            if (attachedNoiseLabel == nativeLabel && noiseRoot != null) return;
            ReleaseNoise();
            if (overlay == null) Build();
            noiseRoot = Rect(overlay.transform, "Native noise above health", 0, 0, 380, 54);
            noiseRoot.anchorMin = noiseRoot.anchorMax = noiseRoot.pivot = new Vector2(.5f, 0);
            noiseRoot.anchoredPosition = new Vector2(0, 122);
            MoveNoise(nativeLabel, new Vector2(0, 27), new Vector2(380, 28));
            var text = nativeLabel as Text;
            if (text != null) { text.alignment = TextAnchor.MiddleCenter; text.fontSize = 21; }
            microphoneStatus=Rect(noiseRoot,"V microphone status",0,0,360,28).gameObject.AddComponent<Text>();
            microphoneStatus.font=font;microphoneStatus.fontSize=16;microphoneStatus.alignment=TextAnchor.MiddleCenter;microphoneStatus.raycastTarget=false;shownMicrophone=null;
            var micRect=microphoneStatus.rectTransform;micRect.anchorMin=micRect.anchorMax=micRect.pivot=new Vector2(.5f,0);micRect.anchoredPosition=new Vector2(0,-116);micRect.sizeDelta=new Vector2(360,28);
            float width = (300f - Mathf.Max(0, nativeSegments.Length - 1) * 3f) / Mathf.Max(1, nativeSegments.Length);
            for (int i = 0; i < nativeSegments.Length; i++)
                if (nativeSegments[i] != null) MoveNoise(nativeSegments[i], new Vector2(-150f + width * .5f + i * (width + 3f), 6), new Vector2(width, 11));
            attachedNoiseLabel = nativeLabel;
        }
        void MoveNoise(Graphic graphic, Vector2 position, Vector2 size)
        {
            var rect = graphic.rectTransform;
            var text = graphic as Text;
            noiseLayouts.Add(new NoiseLayout { rect = rect, parent = rect.parent, anchorMin = rect.anchorMin, anchorMax = rect.anchorMax,
                pivot = rect.pivot, position = rect.anchoredPosition, size = rect.sizeDelta, scale = rect.localScale, rotation = rect.localRotation,
                text = text, fontSize = text == null ? 0 : text.fontSize, alignment = text == null ? TextAnchor.MiddleCenter : text.alignment });
            rect.SetParent(noiseRoot, false); rect.anchorMin = rect.anchorMax = rect.pivot = new Vector2(.5f, 0);
            rect.anchoredPosition = position; rect.sizeDelta = size; rect.localScale = Vector3.one; rect.localRotation = Quaternion.identity;
            graphic.raycastTarget = false;
        }
        void ReleaseNoise()
        {
            foreach (var old in noiseLayouts) {
                if (old.rect == null) continue;
                if (old.parent == null) { Destroy(old.rect.gameObject); continue; }
                old.rect.SetParent(old.parent, false); old.rect.anchorMin = old.anchorMin; old.rect.anchorMax = old.anchorMax;
                old.rect.pivot = old.pivot; old.rect.anchoredPosition = old.position; old.rect.sizeDelta = old.size;
                old.rect.localScale = old.scale; old.rect.localRotation = old.rotation;
                if (old.text != null) { old.text.fontSize = old.fontSize; old.text.alignment = old.alignment; }
            }
            noiseLayouts.Clear(); attachedNoiseLabel = null;microphoneStatus=null;shownMicrophone=null;
            if (noiseRoot != null) Destroy(noiseRoot.gameObject); noiseRoot = null;
        }

        void Start()
        {
            if (disposed) return;
            started = true;
            Build();
            Apply();
        }

        /// <summary>
        /// Main-thread API. Up to ten segments represent the current capacity.
        /// The counter always shows exact lives/capacity. Hit ages in [0, .35) briefly
        /// tint this bar only; negative/non-finite ages mean no hit emphasis.
        /// Calls before Start are cached without touching Unity's text subsystem.
        /// </summary>
        public void Render(bool visible, int lives, float hitAge, int capacity = 3)
        {
            if (disposed) return;
            requestedVisible = visible;
            requestedCapacity = Mathf.Clamp(capacity, 1, MaximumLives);
            requestedLives = Mathf.Clamp(lives, 0, requestedCapacity);
            requestedHitAge = hitAge;
            if (!started) return;
            if (overlay == null) Build();
            Apply();
        }

        void Apply()
        {
            if(microphoneStatus!=null){bool open=MarketMicrophoneInput.IsOpen;if(shownMicrophone!=open){microphoneStatus.text=open?"MİKROFON AÇIK · V":"MİKROFON KAPALI · V";microphoneStatus.color=open?Healthy:Wounded;shownMicrophone=open;}}
            float pulse = !float.IsNaN(requestedHitAge) && !float.IsInfinity(requestedHitAge) &&
                requestedHitAge >= 0f && requestedHitAge < HitDuration ?
                1f - requestedHitAge / HitDuration : 0f;
            float ratio = (float)requestedLives / requestedCapacity;
            Color state = ratio > 2f / 3f ? Healthy : ratio > 1f / 3f ? Wounded : Critical;
            if (displayedLives != requestedLives || displayedCapacity != requestedCapacity) {
                LayoutSegments();
                count.text = requestedLives.ToString(CultureInfo.InvariantCulture) + " / " + requestedCapacity.ToString(CultureInfo.InvariantCulture);
                displayedLives = requestedLives; displayedCapacity = requestedCapacity;
            }
            for (int i = 0; i < MaxSegments; i++) {
                segments[i].color = Color.Lerp(state, Critical, pulse * .6f);
                glints[i].color = new Color(1,1,1,.16f+pulse*.15f);
            }
            count.color=state;
            label.color = Color.Lerp(new Color(.84f, .82f, .86f, 1f), Critical, pulse);
            plate.color = Color.Lerp(Dark, new Color(.23f, .045f, .05f, .92f), pulse);
            edge.color = Color.Lerp(new Color(.6f, .75f, .8f, .22f), Critical, pulse);
            overlay.SetActive(requestedVisible && isActiveAndEnabled);
        }

        void LayoutSegments()
        {
            int visible = Mathf.Min(MaxSegments, requestedCapacity);
            float width = (324f - (visible - 1) * 6f) / visible;
            for (int i = 0; i < MaxSegments; i++) {
                tracks[i].gameObject.SetActive(i < visible);
                float fill = i < visible ? Mathf.Clamp01((float)requestedLives / requestedCapacity * visible - i) : 0f;
                segments[i].gameObject.SetActive(fill > 0f);
                float fillWidth = (width - 4f) * fill;
                glints[i].gameObject.SetActive(fillWidth > 2f);
                if (i >= visible) continue;
                float left = -162f + i * (width + 6f);
                tracks[i].rectTransform.anchoredPosition = new Vector2(left + width * .5f, -38f);
                tracks[i].rectTransform.sizeDelta = new Vector2(width, 20f);
                segments[i].rectTransform.anchoredPosition = new Vector2(left + 2f + fillWidth * .5f, -40f);
                segments[i].rectTransform.sizeDelta = new Vector2(fillWidth, 16f);
                glints[i].rectTransform.anchoredPosition = new Vector2(left + 2f + fillWidth * .5f, -40f);
                glints[i].rectTransform.sizeDelta = new Vector2(Mathf.Max(0, fillWidth - 2f), 5f);
            }
        }

        void Build()
        {
            try
            {
                font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
                if (font == null) throw new InvalidOperationException("Market health HUD: LegacyRuntime.ttf bulunamadı.");
                roundedSprite=MakeRounded();
                overlay = new GameObject("TikMnG Market Health HUD", typeof(RectTransform));
                overlay.SetActive(false);
                overlay.transform.SetParent(transform, false);
                Canvas canvas = overlay.AddComponent<Canvas>();
                canvas.renderMode = RenderMode.ScreenSpaceOverlay;
                canvas.overrideSorting = true;
                canvas.sortingOrder = 1200; // B menu and modals are at 32760.
                CanvasScaler scaler = overlay.AddComponent<CanvasScaler>();
                scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
                scaler.referenceResolution = new Vector2(1920f, 1080f);
                scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
                scaler.matchWidthOrHeight = .5f;
                CanvasGroup group = overlay.AddComponent<CanvasGroup>();
                group.interactable = false;
                group.blocksRaycasts = false;
                // No raycaster, EventSystem, input callbacks or gameplay dependencies.
                RectTransform root = Rect(overlay.transform, "Health plate", 0f, 0f, 360f, 70f);
                root.anchorMin = root.anchorMax = root.pivot = new Vector2(.5f, 0f);
                root.anchoredPosition = new Vector2(0f, 34f);
                plate = root.gameObject.AddComponent<Image>();
                plate.sprite=roundedSprite;plate.type=Image.Type.Sliced;
                plate.color = Dark;
                plate.raycastTarget = false;
                Shadow shadow = root.gameObject.AddComponent<Shadow>();
                shadow.effectColor = new Color(0f, 0f, 0f, .4f);
                shadow.effectDistance = new Vector2(0f, -3f);
                shadow.useGraphicAlpha = true;
                edge = Box(root, "Quiet edge", 0f, 0f, 324f, 1f, Empty);
                label = Rect(root, "Health caption", -130f, 10f, 64f, 22f).gameObject.AddComponent<Text>();
                label.font = font;
                label.fontSize = 14;label.text="CAN";
                label.fontStyle = FontStyle.Bold;
                label.alignment = TextAnchor.MiddleLeft;
                label.horizontalOverflow = HorizontalWrapMode.Overflow;
                label.verticalOverflow = VerticalWrapMode.Truncate;
                label.supportRichText = false;
                label.raycastTarget = false;
                count=Rect(root,"Health remaining",40f,9f,244f,23f).gameObject.AddComponent<Text>();
                count.font=font;count.fontSize=17;count.fontStyle=FontStyle.Bold;count.alignment=TextAnchor.MiddleRight;count.raycastTarget=false;
                count.horizontalOverflow=HorizontalWrapMode.Overflow;count.verticalOverflow=VerticalWrapMode.Truncate;count.supportRichText=false;
                for (int i = 0; i < MaxSegments; i++) {
                    tracks[i]=Box(root,"Life track "+i,0,38f,104f,20f,Empty);Round(tracks[i]);
                    segments[i] = Box(root, "Life " + (i + 1), 0, 40f, 100f, 16f, Empty);Round(segments[i]);
                    glints[i]=Box(root,"Soft light "+i,0,40f,98f,5f,new Color(1,1,1,.16f));Round(glints[i]);
                }
                displayedLives = displayedCapacity = -1;
            }
            catch
            {
                ReleaseOwnedObjects();
                throw;
            }
        }

        static RectTransform Rect(Transform parent, string name, float x, float y, float width, float height)
        {
            RectTransform rect = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
            rect.SetParent(parent, false);
            rect.anchorMin = rect.anchorMax = rect.pivot = new Vector2(.5f, 1f);
            rect.anchoredPosition = new Vector2(x, -y);
            rect.sizeDelta = new Vector2(width, height);
            return rect;
        }

        static Image Box(Transform parent, string name, float x, float y, float width, float height, Color color)
        {
            Image image = Rect(parent, name, x, y, width, height).gameObject.AddComponent<Image>();
            image.color = color;
            image.raycastTarget = false;
            return image;
        }
        void Round(Image image){image.sprite=roundedSprite;image.type=Image.Type.Sliced;}
        Sprite MakeRounded(){
            const int side=32;const float radius=9;
            roundedTexture=new Texture2D(side,side,TextureFormat.RGBA32,false);roundedTexture.wrapMode=TextureWrapMode.Clamp;roundedTexture.filterMode=FilterMode.Bilinear;
            var pixels=new Color[side*side];for(int y=0;y<side;y++)for(int x=0;x<side;x++){
                float dx=Mathf.Max(Mathf.Abs(x+.5f-side*.5f)-(side*.5f-radius),0),dy=Mathf.Max(Mathf.Abs(y+.5f-side*.5f)-(side*.5f-radius),0);
                pixels[y*side+x]=new Color(1,1,1,Mathf.Clamp01(radius+.5f-Mathf.Sqrt(dx*dx+dy*dy)));
            }
            roundedTexture.SetPixels(pixels);roundedTexture.Apply(false,true);
            return Sprite.Create(roundedTexture,new UnityEngine.Rect(0,0,side,side),new Vector2(.5f,.5f),100,0,SpriteMeshType.FullRect,new Vector4(10,10,10,10));
        }

        void OnEnable()
        {
            if (overlay != null) overlay.SetActive(requestedVisible);
        }

        void OnDisable()
        {
            if (overlay != null) overlay.SetActive(false);
        }

        void OnDestroy()
        {
            disposed = true;
            ReleaseOwnedObjects();
        }

        void ReleaseOwnedObjects()
        {
            ReleaseNoise();
            if (overlay != null) { overlay.SetActive(false); Destroy(overlay); }
            overlay = null;
            plate = edge = null;
            label = count = null;
            for (int i = 0; i < segments.Length; i++) {tracks[i]=null;segments[i] = null;glints[i]=null;}
            if(roundedSprite!=null)Destroy(roundedSprite);roundedSprite=null;
            if(roundedTexture!=null)Destroy(roundedTexture);roundedTexture=null;
            font = null; // Shared built-in font; never destroy it.
        }
    }
}
