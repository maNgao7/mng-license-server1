using System;
using System.Globalization;
using UnityEngine;
using UnityEngine.UI;

namespace TikMnG.Market
{
    /// <summary>
    /// Presentation only. Add during the plugin's safe Start bootstrap and call
    /// Render on Unity's main thread. The host owns time, phases and total wins.
    /// </summary>
    public sealed class MarketSurvivalHud : MonoBehaviour
    {
        const float CardWidth = 400f;
        // 400 x 196 reference pixels; a visible P/status hint adds 24 (220 high).
        // Below WIN: optional hint, difficulty, ten quiet segments, separate brand.
        const float CardHeight = 196f;
        const float HintHeight = 24f;
        const float WinsTop = 96f;
        const int StageCount = 10;
        static readonly Color PanelColor = new Color(.025f, .029f, .038f, .64f);
        static readonly Color Orange = new Color(.96f, .48f, .12f, 1f);
        static readonly Color Cream = new Color(1f, .97f, .90f, 1f);
        static readonly Color Warning = new Color(1f, .40f, .34f, 1f);
        static readonly Color Critical = new Color(1f, .26f, .22f, 1f);
        static readonly Color Ready = new Color(.55f, .95f, .65f, 1f);
        static readonly Color StageFilled = new Color(.72f, .52f, .48f, .92f);
        static readonly Color StageEmpty = new Color(.40f, .42f, .46f, .52f);

        GameObject overlay;
        Canvas canvas;
        RectTransform card, panel, winLabelRect, timerRect, stageBarRect, brandRect;
        Text title, timer, winLabel, winCount, note, difficulty;
        Image[] stageSegments;
        Font font;
        Sprite roundedSprite;
        Texture2D roundedTexture;
        Vector2 winLabelHome, timerHome;
        bool requestedVisible, timerUrgent, disposed;
        double displayedSecond = double.NaN;
        long displayedWins = long.MinValue;
        int displayedGoal = int.MinValue;
        int displayedStage = int.MinValue, displayedMonsterCount = int.MinValue;
        string displayedPhase, displayedHint;

        void Start()
        {
            if (!disposed && overlay == null) Build();
        }

        /// <summary>
        /// Starts at 10:00 when supplied 600 seconds; fractional seconds round up.
        /// Phases: surviving, exit_open, won, failed, idle. Zero never awards a WIN.
        /// Stage/population are supplied by the host; this HUD only displays them.
        /// Stage zero is a custom-duration round, with no filled difficulty segments.
        /// </summary>
        public void Render(bool visible, double remainingSeconds, long wins, string phase, string hint, int winGoal = 10, double totalSeconds = 600, int stage = 1, int monsterCount = 3)
        {
            if (disposed) return;
            if (overlay == null) Build();
            requestedVisible = visible;
            SetText(title, phase == "exit_open" ? "ÇIKIŞ KAPISI AÇIK" :
                phase == "failed" ? "TUR BİTTİ" : "KAÇIŞA KALAN SÜRE");
            double second = double.IsNaN(remainingSeconds) || double.IsInfinity(remainingSeconds) ?
                0 : Math.Ceiling(Math.Max(0.0, remainingSeconds));
            if (second != displayedSecond)
            {
                SetText(timer, FormatTime(remainingSeconds));
                displayedSecond = second;
            }
            timer.color = TimerColor(remainingSeconds, phase, totalSeconds);
            timerUrgent = phase == "surviving" && remainingSeconds <= 60.0 && remainingSeconds > 0.0;
            if (!timerUrgent) timerRect.anchoredPosition = timerHome;
            if (displayedWins != wins || displayedGoal != winGoal)
            {
                winCount.text = wins.ToString(CultureInfo.InvariantCulture)+" / "+winGoal.ToString(CultureInfo.InvariantCulture);
                displayedWins = wins;
                displayedGoal = winGoal;
                LayoutWins();
            }
            if (displayedPhase != phase || displayedHint != hint)
            {
                SetText(note, StatusText(phase, hint));
                displayedPhase = phase;
                displayedHint = hint;
            }
            note.color = phase == "failed" ? Warning :
                phase == "won" || phase == "exit_open" ? Ready : Cream;
            stage = stage == 0 ? 0 : Math.Max(1, Math.Min(StageCount, stage));
            monsterCount = Math.Max(0, monsterCount);
            if (displayedStage != stage || displayedMonsterCount != monsterCount)
            {
                string roundLabel = stage == 0 ? "ÖZEL TUR" : "ZORLUK " +
                    stage.ToString(CultureInfo.InvariantCulture) + " / " + StageCount.ToString(CultureInfo.InvariantCulture);
                SetText(difficulty, roundLabel + " · " +
                    monsterCount.ToString(CultureInfo.InvariantCulture) + " YARATIK");
                if (displayedStage != stage)
                    for (int i = 0; i < stageSegments.Length; i++)
                        stageSegments[i].color = i < stage ? StageFilled : StageEmpty;
                displayedStage = stage;
                displayedMonsterCount = monsterCount;
            }
            bool hasNote = note.text.Length != 0;
            if (note.gameObject.activeSelf != hasNote) note.gameObject.SetActive(hasNote);
            float height = CardHeight + (hasNote ? HintHeight : 0f);
            if (card.sizeDelta.y != height)
            {
                card.sizeDelta = new Vector2(CardWidth, height);
                panel.sizeDelta = new Vector2(CardWidth, height);
                LayoutLowerRows(hasNote);
            }
            bool show = visible && isActiveAndEnabled && !MarketPlugin.PanelOpen;
            if (overlay.activeSelf != show) overlay.SetActive(show);
        }

        void LateUpdate()
        {
            if (overlay == null || !overlay.activeInHierarchy || winLabelRect == null) return;
            // Physical pixels at every viewport size; no alpha/scale flashing.
            // Only the urgent timer moves; the brand and WIN row stay anchored.
            float scale = Mathf.Max(.01f, canvas.scaleFactor);
            double now = Time.unscaledTimeAsDouble;
            winLabelRect.anchoredPosition = winLabelHome;
            timerRect.anchoredPosition = timerUrgent ? timerHome + new Vector2(
                (float)Math.Sin(now * 9.0) * 1.25f / scale,
                (float)Math.Sin(now * 7.0) * .75f / scale) : timerHome;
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

        void Build()
        {
            // No Awake/static UI creation: Unity's text subsystem must be ready.
            try
            {
                font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
                if (font == null) throw new InvalidOperationException("Market HUD: LegacyRuntime.ttf bulunamadı.");
                roundedSprite = MakeRoundedSprite();
                overlay = new GameObject("TikMnG Market Survival HUD", typeof(RectTransform));
                overlay.SetActive(false);
                overlay.transform.SetParent(transform, false);
                canvas = overlay.AddComponent<Canvas>();
                canvas.renderMode = RenderMode.ScreenSpaceOverlay;
                canvas.overrideSorting = true;
                // MarketMenu's actual order is 32760. B and its modals stay above.
                canvas.sortingOrder = 1200;
                CanvasScaler scaler = overlay.AddComponent<CanvasScaler>();
                scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
                scaler.referenceResolution = new Vector2(1920f, 1080f);
                scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
                scaler.matchWidthOrHeight = .5f;
                CanvasGroup group = overlay.AddComponent<CanvasGroup>();
                group.interactable = false;
                group.blocksRaycasts = false;
                // No GraphicRaycaster or EventSystem: this overlay never takes input.
                // Quiet dark plate, a soft local shadow and one hairline; no bright frame.
                card = Rect(overlay.transform, "Countdown card", 0f, 46f, CardWidth, CardHeight);
                panel = Box(card, "Dark plate", 0f, 0f, CardWidth, CardHeight, PanelColor);
                Shadow shadow = panel.gameObject.AddComponent<Shadow>();
                shadow.effectColor = new Color(0f, 0f, 0f, .24f);
                shadow.effectDistance = new Vector2(0f, -2f);
                shadow.useGraphicAlpha = true;
                Box(panel, "Quiet top light", 0f, 0f, 120f, 1f, new Color(.78f, .79f, .82f, .26f));
                title = Label(panel, "Countdown title", "KAÇIŞA KALAN SÜRE", 0f, 10f, 364f, 24f, 17);
                title.fontStyle = FontStyle.Normal;
                title.color = new Color(.78f, .81f, .85f, 1f);
                timer = Label(panel, "Countdown", "10:00", 0f, 34f, 364f, 58f, 50);
                timerRect = timer.rectTransform;
                timerHome = timerRect.anchoredPosition;
                winLabel = Label(panel, "WIN", "WIN", 0f, WinsTop, 48f, 30f, 22);
                winLabel.color = new Color(.74f, .78f, .83f, 1f);
                winLabelRect = winLabel.rectTransform;
                winCount = Label(panel, "Total wins", "0", 0f, WinsTop, 276f, 30f, 22);
                winCount.resizeTextForBestFit = true;
                winCount.resizeTextMinSize = 14;
                winCount.resizeTextMaxSize = 22;
                note = Label(panel, "Phase hint", "", 0f, 128f, 364f, HintHeight, 14);
                note.fontStyle = FontStyle.Normal;
                note.gameObject.SetActive(false);
                difficulty = Label(panel, "Difficulty", "ZORLUK 1 / 10 · 3 YARATIK", 0f, 128f, 364f, 22f, 14);
                difficulty.fontStyle = FontStyle.Normal;
                difficulty.color = new Color(.76f, .79f, .82f, 1f);
                stageBarRect = Rect(panel, "Difficulty segments", 0f, 154f, 216f, 4f);
                stageSegments = new Image[StageCount];
                for (int i = 0; i < stageSegments.Length; i++)
                    stageSegments[i] = Box(stageBarRect, "Stage " + (i + 1), -99f + i * 22f,
                        0f, 18f, 4f, i == 0 ? StageFilled : StageEmpty).GetComponent<Image>();
                Text brand = Label(panel, "Brand", "TikMnG", 0f, 166f, 100f, 22f, 16);
                brandRect = brand.rectTransform;
                brand.fontStyle = FontStyle.Normal;
                brand.color = new Color(.63f, .69f, .76f, 1f);
                LayoutWins();
                LayoutLowerRows(false);
            }
            catch
            {
                ReleaseOwnedObjects();
                throw;
            }
        }

        void LayoutWins()
        {
            // Centre the complete signed WIN/goal row directly below the timer.
            float width = Mathf.Clamp(winCount.preferredWidth + 4f, 44f, 276f);
            float left = -(48f + 8f + width) * .5f;
            winLabelHome = new Vector2(left + 24f, -WinsTop);
            winLabelRect.anchoredPosition = winLabelHome;
            winCount.rectTransform.sizeDelta = new Vector2(width, 30f);
            winCount.rectTransform.anchoredPosition = new Vector2(left + 56f + width * .5f, -WinsTop);
        }

        void LayoutLowerRows(bool hasNote)
        {
            float offset = hasNote ? HintHeight : 0f;
            difficulty.rectTransform.anchoredPosition = new Vector2(0f, -(128f + offset));
            stageBarRect.anchoredPosition = new Vector2(0f, -(154f + offset));
            brandRect.anchoredPosition = new Vector2(0f, -(166f + offset));
        }

        static string FormatTime(double remainingSeconds)
        {
            if (double.IsNaN(remainingSeconds) || double.IsInfinity(remainingSeconds)) return "00:00";
            double seconds = Math.Ceiling(Math.Max(0.0, remainingSeconds));
            return Math.Floor(seconds / 60.0).ToString("00", CultureInfo.InvariantCulture) + ":" +
                (seconds % 60.0).ToString("00", CultureInfo.InvariantCulture);
        }

        static Color TimerColor(double remainingSeconds, string phase, double totalSeconds)
        {
            if (phase == "failed") return Warning;
            if (phase == "won" || phase == "exit_open") return Ready;
            if (phase == "surviving")
            {
                if (remainingSeconds <= 0.0) return Ready;
                if (double.IsNaN(remainingSeconds) || double.IsInfinity(remainingSeconds)) return Cream;
                // The ten-minute mode warms continuously; the final minute is
                // a steady, high-contrast red. Only the host can open the exit.
                if(remainingSeconds<=60)return Critical;
                float heat = Mathf.Clamp01((float)((totalSeconds - remainingSeconds) / Math.Max(1,totalSeconds-60)));
                return heat < .5f ? Color.Lerp(Cream, Orange, heat * 2f) :
                    Color.Lerp(Orange, Critical, (heat - .5f) * 2f);
            }
            return Cream;
        }

        static string StatusText(string phase, string hint)
        {
            string status = phase == "won" ? "+1 WIN" :
                phase == "failed" ? "YAKALANDIN" : phase == "exit_open" ? "ÇIKIŞ AÇILDI" : "";
            // Mandatory phase text cannot be replaced by a host hint. Keep the
            // optional hint short and plain so the small card stays readable.
            string detail = (hint ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
            int limit = status.Length == 0 ? 30 : 30 - status.Length - 3;
            if (detail.Length > limit) detail = detail.Substring(0, Math.Max(0, limit - 1)) + "…";
            return status.Length == 0 ? detail : detail.Length == 0 || detail == status ? status : status + " · " + detail;
        }

        static void SetText(Text label, string value)
        {
            if (label.text != value) label.text = value;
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

        RectTransform Box(Transform parent, string name, float x, float y, float width, float height, Color color)
        {
            RectTransform rect = Rect(parent, name, x, y, width, height);
            Image image = rect.gameObject.AddComponent<Image>();
            image.sprite = roundedSprite;
            image.type = Image.Type.Sliced;
            image.color = color;
            image.raycastTarget = false;
            return rect;
        }

        Text Label(Transform parent, string name, string value, float x, float y, float width, float height, int size)
        {
            Text label = Rect(parent, name, x, y, width, height).gameObject.AddComponent<Text>();
            label.font = font;
            label.fontSize = size;
            label.fontStyle = FontStyle.Bold;
            label.color = Cream;
            label.text = value;
            label.alignment = TextAnchor.MiddleCenter;
            label.horizontalOverflow = HorizontalWrapMode.Overflow;
            label.verticalOverflow = VerticalWrapMode.Truncate;
            label.supportRichText = false;
            label.raycastTarget = false;
            return label;
        }

        Sprite MakeRoundedSprite()
        {
            const int side = 32, radius = 8;
            roundedTexture = new Texture2D(side, side, TextureFormat.RGBA32, false);
            roundedTexture.name = "Market Survival HUD rounded";
            roundedTexture.hideFlags = HideFlags.HideAndDontSave;
            roundedTexture.wrapMode = TextureWrapMode.Clamp;
            roundedTexture.filterMode = FilterMode.Bilinear;
            Color[] pixels = new Color[side * side];
            for (int y = 0; y < side; y++) for (int x = 0; x < side; x++)
            {
                float dx = Mathf.Max(Mathf.Abs(x + .5f - side / 2f) - (side / 2f - radius), 0f);
                float dy = Mathf.Max(Mathf.Abs(y + .5f - side / 2f) - (side / 2f - radius), 0f);
                pixels[y * side + x] = new Color(1f, 1f, 1f, Mathf.Clamp01(radius + .5f - Mathf.Sqrt(dx * dx + dy * dy)));
            }
            roundedTexture.SetPixels(pixels);
            roundedTexture.Apply(false, true);
            Sprite sprite = Sprite.Create(roundedTexture, new UnityEngine.Rect(0f, 0f, side, side),
                new Vector2(.5f, .5f), 100f, 0, SpriteMeshType.FullRect, new Vector4(radius, radius, radius, radius));
            sprite.hideFlags = HideFlags.HideAndDontSave;
            return sprite;
        }

        void ReleaseOwnedObjects()
        {
            if (overlay != null) { overlay.SetActive(false); Destroy(overlay); }
            if (roundedSprite != null) Destroy(roundedSprite);
            if (roundedTexture != null) Destroy(roundedTexture);
            overlay = null;
            canvas = null;
            card = panel = winLabelRect = timerRect = stageBarRect = brandRect = null;
            title = timer = winLabel = winCount = note = difficulty = null;
            stageSegments = null; // All ten images are children of the owned overlay.
            roundedSprite = null;
            roundedTexture = null;
            font = null; // Built-in font is shared; never destroy it.
            displayedSecond = double.NaN;
            displayedWins = long.MinValue;
            displayedGoal = int.MinValue;
            displayedStage = displayedMonsterCount = int.MinValue;
            displayedPhase = displayedHint = null;
        }
    }
}
