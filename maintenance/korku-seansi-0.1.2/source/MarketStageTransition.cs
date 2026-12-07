using System;
using System.Globalization;
using UnityEngine;
using UnityEngine.UI;

namespace TikMnG.Market
{
    /// <summary>
    /// Main-thread, presentation-only overlay. Initialize() is optional/idempotent;
    /// Show(from,to) follows a committed real stage change, after respawn where
    /// applicable. Clear() on death/entrance/final/restart cancels without replay.
    /// No input, audio, game-clock, AI, persistence, or gameplay dependencies.
    /// </summary>
    internal sealed class MarketStageTransition : MonoBehaviour
    {
        // Fixed budget: 2 digits, 3 small labels, 1 local ring, 8 pooled flecks.
        const int ParticleCount = 8;
        static readonly Color Red = new Color(.98f, .26f, .22f, 1f);
        static readonly Color OldRed = new Color(.92f, .22f, .20f, 1f);
        readonly MarketStageTransitionModel model = new MarketStageTransitionModel();
        GameObject overlay;
        RectTransform viewport, ringRect;
        CanvasGroup group;
        Text oldDigit, newDigit, caption, delta, brand;
        Image ring;
        Image[] particles;
        RectTransform[] particleRects;
        Vector2[] particleDirections;
        Sprite ringSprite;
        Texture2D ringTexture;
        Font font;
        bool disposed;
        MarketStageTransitionFrame frame;

        internal void Initialize()
        {
            if (!disposed && overlay == null) Build();
        }

        internal void Show(int from, int to)
        {
            if (disposed || !isActiveAndEnabled || from <= 0 || to <= 0 || from == to) return;
            Initialize();
            model.Show(from, to);
            // Strings and font sizing change only on a new request, never Update.
            oldDigit.text = from.ToString(CultureInfo.InvariantCulture);
            newDigit.text = to.ToString(CultureInfo.InvariantCulture);
            oldDigit.fontSize = DigitSize(oldDigit.text.Length);
            newDigit.fontSize = DigitSize(newDigit.text.Length);
            int difference = model.Difference;
            delta.text = (difference > 0 ? "+" : "") +
                difference.ToString(CultureInfo.InvariantCulture) + " ZORLUK";
            overlay.SetActive(true);
            ApplyFrame();
        }

        internal void Clear()
        {
            model.Clear();
            frame = new MarketStageTransitionFrame();
            if (group != null) group.alpha = 0;
            if (overlay != null) overlay.SetActive(false);
        }

        internal object Diagnostics
        {
            get
            {
                bool visible = model.Active && isActiveAndEnabled &&
                    overlay != null && overlay.activeInHierarchy;
                return new
                {
                    active = visible, from = model.From, to = model.To,
                    starts = model.Starts, interrupts = model.Interrupts,
                    progress = model.Progress, impact = model.Impact,
                    elapsed = model.Elapsed, duration = MarketStageTransitionModel.DurationSeconds,
                    oldDigit = visible && frame.OldAlpha * frame.Alpha > .02f ? oldDigit.text : "",
                    newDigit = visible && frame.NewAlpha * frame.Alpha > .02f ? newDigit.text : "",
                    change = visible && frame.DeltaAlpha * frame.Alpha > .02f ? delta.text : "",
                    oldY = frame.OldY, newY = frame.NewY
                };
            }
        }

        void Update()
        {
            if (!model.Active || overlay == null) return;
            model.Advance(Time.unscaledDeltaTime);
            if (!model.Active)
            {
                group.alpha = 0;
                frame = new MarketStageTransitionFrame();
                overlay.SetActive(false);
                return;
            }
            ApplyFrame();
        }

        void ApplyFrame()
        {
            frame = model.Sample(viewport.rect.height * .5f);
            group.alpha = frame.Alpha;
            oldDigit.rectTransform.anchoredPosition = new Vector2(0, frame.OldY);
            oldDigit.rectTransform.localRotation = Quaternion.Euler(0, 0, frame.OldRotation);
            newDigit.rectTransform.anchoredPosition = new Vector2(0, frame.NewY);
            newDigit.rectTransform.localScale = new Vector3(frame.Scale, 1f / frame.Scale, 1);
            SetAlpha(oldDigit, OldRed, frame.OldAlpha);
            SetAlpha(newDigit, Red, frame.NewAlpha);
            SetAlpha(delta, OldRed, frame.DeltaAlpha);
            ringRect.anchoredPosition = new Vector2(0, frame.ContactY);
            ringRect.sizeDelta = new Vector2(110f + 290f * frame.Pulse, 36f + 100f * frame.Pulse);
            SetAlpha(ring, Red, frame.PulseAlpha);
            for (int i = 0; i < ParticleCount; i++)
            {
                Vector2 direction = particleDirections[i];
                float radius = 18f + (78f + i * 5f) * frame.Pulse;
                particleRects[i].anchoredPosition = new Vector2(direction.x * radius,
                    frame.ContactY + direction.y * radius * .62f);
                SetAlpha(particles[i], Red, frame.ParticleAlpha);
            }
        }

        void Build()
        {
            try
            {
                font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
                if (font == null) throw new InvalidOperationException("Market transition: LegacyRuntime.ttf unavailable.");
                overlay = new GameObject("TikMnG Difficulty Collision", typeof(RectTransform),
                    typeof(Canvas), typeof(CanvasScaler), typeof(CanvasGroup));
                overlay.SetActive(false);
                overlay.transform.SetParent(transform, false);
                viewport = overlay.GetComponent<RectTransform>();
                Canvas canvas = overlay.GetComponent<Canvas>();
                canvas.renderMode = RenderMode.ScreenSpaceOverlay;
                canvas.overrideSorting = true;
                // Above the HUD; below entrance, B, campaign victory and death.
                canvas.sortingOrder = 1500;
                CanvasScaler scaler = overlay.GetComponent<CanvasScaler>();
                scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
                scaler.referenceResolution = new Vector2(1920, 1080);
                // Expand keeps the complete centre composition inside narrow,
                // wide and compact windows without any resolution/OS changes.
                scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.Expand;
                group = overlay.GetComponent<CanvasGroup>();
                group.interactable = false;
                group.blocksRaycasts = false;
                group.alpha = 0;
                // No GraphicRaycaster, EventSystem, Selectable or fullscreen plate.
                MakeRing();
                ring = ImageAt("Local impact ring", 0, 0, 110, 36);
                ring.sprite = ringSprite;
                ringRect = ring.rectTransform;
                particles = new Image[ParticleCount];
                particleRects = new RectTransform[ParticleCount];
                particleDirections = new Vector2[ParticleCount];
                for (int i = 0; i < ParticleCount; i++)
                {
                    float angle = 22.5f + i * 45f;
                    float radians = angle * Mathf.Deg2Rad;
                    particleDirections[i] = new Vector2(Mathf.Cos(radians), Mathf.Sin(radians));
                    particles[i] = ImageAt("Impact fleck " + i, 0, 0, 5 + i % 3, 2);
                    particleRects[i] = particles[i].rectTransform;
                    particleRects[i].localRotation = Quaternion.Euler(0, 0, angle);
                }
                oldDigit = Label("Departing difficulty", "", 0, 0, 660, 350, 272, OldRed);
                newDigit = Label("Actual difficulty", "", 0, 0, 660, 350, 272, Red);
                caption = Label("Difficulty caption", "ZORLUK", 0, -160, 660, 50, 30,
                    new Color(.92f, .34f, .33f));
                delta = Label("Actual stage difference", "", 0, -203, 660, 36, 20, OldRed);
                brand = Label("Brand", "TikMnG", 0, -244, 300, 30, 15,
                    new Color(.57f, .60f, .65f));
                brand.fontStyle = FontStyle.Normal;
            }
            catch
            {
                ReleaseOwnedObjects();
                throw;
            }
        }

        Text Label(string name, string text, float x, float y, float width, float height,
            int size, Color color)
        {
            RectTransform r = Rect(name, x, y, width, height);
            Text label = r.gameObject.AddComponent<Text>();
            label.font = font;
            label.fontSize = size;
            label.fontStyle = FontStyle.Bold;
            label.alignment = TextAnchor.MiddleCenter;
            label.horizontalOverflow = HorizontalWrapMode.Overflow;
            label.verticalOverflow = VerticalWrapMode.Overflow;
            label.supportRichText = false;
            label.raycastTarget = false;
            label.text = text;
            label.color = color;
            Shadow shadow = r.gameObject.AddComponent<Shadow>();
            shadow.effectColor = new Color(.015f, .013f, .025f, .85f);
            shadow.effectDistance = new Vector2(2, -4);
            shadow.useGraphicAlpha = true;
            return label;
        }

        Image ImageAt(string name, float x, float y, float width, float height)
        {
            Image image = Rect(name, x, y, width, height).gameObject.AddComponent<Image>();
            image.raycastTarget = false;
            image.color = Color.clear;
            return image;
        }

        RectTransform Rect(string name, float x, float y, float width, float height)
        {
            RectTransform r = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
            r.SetParent(overlay.transform, false);
            r.anchorMin = r.anchorMax = r.pivot = new Vector2(.5f, .5f);
            r.anchoredPosition = new Vector2(x, y);
            r.sizeDelta = new Vector2(width, height);
            return r;
        }

        void MakeRing()
        {
            const int side = 128;
            ringTexture = new Texture2D(side, side, TextureFormat.RGBA32, false);
            ringTexture.name = "TikMnG local transition ring";
            ringTexture.wrapMode = TextureWrapMode.Clamp;
            ringTexture.filterMode = FilterMode.Bilinear;
            Color32[] pixels = new Color32[side * side];
            for (int y = 0; y < side; y++)
                for (int x = 0; x < side; x++)
                {
                    float dx = x - 63.5f, dy = y - 63.5f;
                    float distance = Mathf.Abs(Mathf.Sqrt(dx * dx + dy * dy) - 57f);
                    byte alpha = (byte)Mathf.RoundToInt(255f * Mathf.Clamp01(1.5f - distance));
                    pixels[y * side + x] = new Color32(255, 255, 255, alpha);
                }
            ringTexture.SetPixels32(pixels);
            ringTexture.Apply(false, true);
            ringSprite = Sprite.Create(ringTexture, new Rect(0, 0, side, side),
                new Vector2(.5f, .5f), 100);
        }

        static int DigitSize(int length) { return length <= 2 ? 272 : Math.Max(72, 610 / length); }

        static void SetAlpha(Graphic graphic, Color color, float alpha)
        {
            color.a = alpha;
            graphic.color = color;
        }

        void OnDisable() { Clear(); }

        void OnDestroy()
        {
            disposed = true;
            Clear();
            ReleaseOwnedObjects();
        }

        void ReleaseOwnedObjects()
        {
            if (overlay != null) { overlay.SetActive(false); Destroy(overlay); }
            if (ringSprite != null) Destroy(ringSprite);
            if (ringTexture != null) Destroy(ringTexture);
            overlay = null;
            viewport = ringRect = null;
            group = null;
            ring = null;
            oldDigit = newDigit = caption = delta = brand = null;
            particles = null;
            particleRects = null;
            particleDirections = null;
            ringSprite = null;
            ringTexture = null;
            font = null; // Shared builtin font is borrowed, never destroyed.
        }
    }
}
