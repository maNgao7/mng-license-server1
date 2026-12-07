using System;
using System.IO;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.UI;

namespace TikMnG.Market
{
    // Add/Initialize in the host's safe Start bootstrap, never Awake. Show is
    // called AFTER the first real effect. No action, sound, input or HTTP owner.
    // seconds: actual current sound unit length, or TOTAL remaining reverse time.
    internal sealed class MarketActionNotifications : MonoBehaviour
    {
        const float Width = 500, Height = 82, Gap = 7, Bottom = 205;
        const int IconLimit = 5, MaxIconBytes = 2 * 1024 * 1024;
        static readonly Color Rose = new Color(.94f, .39f, .61f, .95f);
        static readonly Color Ink = new Color(.035f, .045f, .065f, .96f);
        static readonly Color Cream = new Color(1, .96f, .97f, 1);
        readonly MarketActionNotificationModel model = new MarketActionNotificationModel();
        readonly Card[] cards = new Card[5];
        readonly Card[] ordered = new Card[6];
        readonly Icon[] icons = new Icon[IconLimit];
        sealed class Card
        {
            internal MarketActionNotificationModel.Notice State;
            internal RectTransform Root;
            internal RawImage Photo, Gift;
            internal CanvasGroup Fade;
            internal RectTransform Progress;
            internal Text Initial, Sender, Title, Source, Counter;
            internal Texture2D Owned;
            internal string SenderName = "", Avatar = "", Action = "", ActionLabel = "", SourceName = "", GiftId = "", GiftName = "", IconPath = "";
            internal int Amount, Second = -1;
            internal double NextPrefetch;
        }
        sealed class Icon
        {
            internal string Path = "";
            internal Task<byte[]> Read;
            internal Texture2D Texture;
            internal bool Failed;
        }
        Card reverseCard;
        GameObject overlay;
        Canvas canvas;
        Font font;
        Texture2D circleTexture, roundedTexture;
        Sprite circleSprite, roundedSprite;
        MarketAvatarCache cache;
        Func<string, MarketGift> lookupGift;
        string assetRoot = "", error = "";
        double nextImages;
        int shows, ended, imageFailures, errors;
        bool initialized, disposed, hidden;

        internal void Initialize(MarketAvatarCache avatarCache, Func<string, MarketGift> giftLookup)
        {
            if (disposed) return;
            cache = avatarCache; lookupGift = giftLookup;
            if (initialized) return;
            try
            {
                assetRoot = Path.GetFullPath(Path.GetDirectoryName(typeof(MarketActionNotifications).Assembly.Location));
                font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
                if (font == null) throw new InvalidOperationException("notification-font");
                circleSprite = Shape(true, out circleTexture);
                roundedSprite = Shape(false, out roundedTexture);
                overlay = new GameObject("TikMnG Market Action Notifications", typeof(RectTransform));
                overlay.SetActive(false); overlay.transform.SetParent(transform, false);
                canvas = overlay.AddComponent<Canvas>(); canvas.renderMode = RenderMode.ScreenSpaceOverlay;
                canvas.overrideSorting = true; canvas.sortingOrder = 1300;
                var scaler = overlay.AddComponent<CanvasScaler>();
                scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
                scaler.referenceResolution = new Vector2(1920, 1080); scaler.matchWidthOrHeight = .5f;
                var group = overlay.AddComponent<CanvasGroup>(); group.interactable = false; group.blocksRaycasts = false;
                for (int i = 0; i < cards.Length; i++) cards[i] = BuildCard(model.Cards[i]);
                reverseCard = BuildCard(model.Reverse);
                for (int i = 0; i < icons.Length; i++) icons[i] = new Icon();
                initialized = true;
            }
            catch (Exception) { Fault("initialize"); Release(); }
        }

        internal void Show(MarketCommand command, string actionLabel, float seconds = 2, bool reverse = false)
        {
            if (!initialized || disposed || command == null) return;
            try
            {
                double now = Time.realtimeSinceStartupAsDouble;
                // A real getter is authoritative; Show never extends the effect itself.
                var host = MarketPlugin.Instance;
                double duration = reverse && host != null && host.ReverseMouse != null ? host.ReverseMouse.Remaining : seconds;
                var state = model.Show(command.id, now, duration, reverse, command.action == "noise");
                ReleaseInactive();
                if (state == null) { Render(now); return; }
                Card card = reverse ? reverseCard : cards[state.Index];
                Bind(card, command, actionLabel);
                shows++;
                Render(now); // Initials and text are visible BEFORE image work is queued.
                Prefetch(card, now);
            }
            catch (Exception) { Fault("show"); }
        }

        internal void End(string id)
        {
            if (!initialized || disposed) return;
            try { double now = Time.realtimeSinceStartupAsDouble; model.End(id, now); ended++; ReleaseInactive(); Render(now); }
            catch (Exception) { Fault("end"); }
        }

        internal void ClearRound()
        {
            if (disposed) return;
            try
            {
                model.ClearRound();
                if (initialized) { ReleaseInactive(); ClearIcons(); overlay.SetActive(false); }
            }
            catch (Exception) { Fault("clear"); }
        }

        void Update()
        {
            if (!initialized || disposed) return;
            try
            {
                double now = Time.realtimeSinceStartupAsDouble;
                var host = MarketPlugin.Instance;
                if (host != null && host.ReverseMouse != null) model.SyncReverse(host.ReverseMouse.Remaining, now);
                model.Tick(now); ReleaseInactive(); Render(now);
                if (now >= nextImages)
                {
                    nextImages = now + .1;
                    PollIcons();
                    for (int i = 0; i < cards.Length; i++) RefreshImages(cards[i], now);
                    RefreshImages(reverseCard, now);
                }
            }
            catch (Exception) { Fault("update"); }
        }

        void Bind(Card card, MarketCommand command, string label)
        {
            string sender = MarketNotificationText.Clean(command.sender, command.source == "test" ? "Deneme" : "İzleyici");
            string avatar = command.avatar ?? "";
            if (card.SenderName != sender || card.Avatar != avatar)
            {
                ReleasePortrait(card); // Never retain another person's portrait while loading.
                card.SenderName = sender; card.Avatar = avatar; card.NextPrefetch = 0;
            }
            card.Action = MarketNotificationText.Clean(command.action, "");
            card.ActionLabel = MarketNotificationText.Clean(label, "Eylem");
            card.Amount = command.amount;
            card.GiftId = MarketNotificationText.Clean(command.giftId, "");
            card.GiftName = MarketNotificationText.Clean(command.giftName, "");
            card.SourceName = MarketNotificationText.Clean(command.source, "");
            card.IconPath = ""; card.Gift.texture = null; card.Gift.enabled = false;
            bool giftSource = String.Equals(card.SourceName, "gift", StringComparison.OrdinalIgnoreCase) || card.SourceName.Length == 0 && (card.GiftId.Length > 0 || card.GiftName.Length > 0);
            if (giftSource && lookupGift != null)
            {
                MarketGift gift = null;
                try { gift = lookupGift(card.GiftId.Length > 0 ? card.GiftId : card.GiftName); }
                catch (Exception) { Fault("gift-lookup"); }
                if (gift != null)
                {
                    card.IconPath = gift.iconPath ?? "";
                    if (card.GiftName.Length == 0) card.GiftName = MarketNotificationText.Clean(gift.name, "Hediye");
                }
            }
            Fit(card.Sender, sender);
            Fit(card.Title, card.ActionLabel);
            Fit(card.Source, giftSource ? (card.GiftName.Length > 0 ? card.GiftName : "Hediye") : SourceLabel(card.SourceName));
            Fit(card.Initial, MarketNotificationText.Initials(sender));
            card.Initial.enabled = card.Owned == null;
            if (!card.State.Reverse)
            {
                string amount = command.action == "health_add" ? "+" + command.amount + " can" : command.action == "health_remove" ? "−" + command.amount + " can" : "×" + command.amount;
                Fit(card.Counter, amount);
            }
            card.Second = -1;
        }

        static string SourceLabel(string source)
        {
            if (String.Equals(source, "like", StringComparison.OrdinalIgnoreCase)) return "Beğeni";
            if (String.Equals(source, "follow", StringComparison.OrdinalIgnoreCase)) return "Takip";
            if (String.Equals(source, "test", StringComparison.OrdinalIgnoreCase)) return "Deneme";
            return source.Length == 0 ? "Eylem" : source;
        }

        void Render(double now)
        {
            var host = MarketPlugin.Instance;
            hidden = host != null && ((host.Survival != null && host.Survival.DeathActive) || (host.Health != null && host.Health.Catching));
            int count = 0;
            for (int i = 0; i < cards.Length; i++) if (cards[i].State.Active) ordered[count++] = cards[i];
            if (reverseCard.State.Active) ordered[count++] = reverseCard;
            // Six prebuilt objects, at most FIVE visible including the pinned reverse.
            for (int i = 1; i < count; i++)
            {
                Card item = ordered[i]; int at = i;
                while (at > 0 && ordered[at - 1].State.Order < item.State.Order) { ordered[at] = ordered[at - 1]; at--; }
                ordered[at] = item;
            }
            for (int i = 0; i < count; i++)
            {
                Card card = ordered[i];
                float enter=Mathf.Clamp01((float)(now-card.State.Started)/.18f);
                float leave=Mathf.Clamp01((float)model.Remaining(card.State,now)/.22f);
                card.Fade.alpha=enter*leave;
                card.Root.anchoredPosition = new Vector2((1-enter)*18, Bottom + i * (Height + Gap));
                float duration=(float)Math.Max(.01,card.State.Until-card.State.Started);
                card.Progress.sizeDelta=new Vector2((Width-24)*Mathf.Clamp01((float)model.Remaining(card.State,now)/duration),2);
                if (!card.Root.gameObject.activeSelf) card.Root.gameObject.SetActive(true);
                if (card.State.Reverse)
                {
                    int second = (int)Math.Min(Int32.MaxValue, Math.Ceiling(model.Remaining(card.State, now)));
                    if (second != card.Second) { card.Second = second; Fit(card.Counter, second + " sn"); }
                }
            }
            bool visible = count > 0 && !hidden && isActiveAndEnabled;
            if (overlay.activeSelf != visible) overlay.SetActive(visible);
        }

        void ReleaseInactive()
        {
            for (int i = 0; i < cards.Length; i++) if (cards[i] != null && !cards[i].State.Active) ClearCard(cards[i]);
            if (reverseCard != null && !reverseCard.State.Active) ClearCard(reverseCard);
        }

        void ClearCard(Card card)
        {
            if (card.Root.gameObject.activeSelf) card.Root.gameObject.SetActive(false);
            ReleasePortrait(card); card.SenderName = card.Avatar = card.IconPath = "";
            card.Gift.texture = null; card.Gift.enabled = false;
        }

        static void ReleasePortrait(Card card)
        {
            card.Photo.texture = null; card.Photo.enabled = false; card.Initial.enabled = true;
            if (card.Owned != null) { Destroy(card.Owned); card.Owned = null; }
        }

        void Prefetch(Card card, double now)
        {
            if (cache == null || card.Owned != null || card.Avatar.Length == 0 || now < card.NextPrefetch) return;
            card.NextPrefetch = now + 1; cache.Prefetch(card.Avatar);
        }

        void RefreshImages(Card card, double now)
        {
            if (!card.State.Active) return;
            if (card.Owned == null && cache != null && card.Avatar.Length > 0)
            {
                Prefetch(card, now);
                Texture2D borrowed = cache.Get(card.Avatar);
                if (borrowed != null)
                {
                    card.Owned = (Texture2D)Instantiate(borrowed);
                    card.Owned.name = "Market notification portrait (owned)";
                    card.Photo.texture = card.Owned;
                    float w = card.Owned.width, h = card.Owned.height;
                    card.Photo.uvRect = w > h ? new Rect((1 - h / w) * .5f, 0, h / w, 1) : new Rect(0, (1 - w / h) * .5f, 1, w / h);
                    card.Photo.enabled = true; card.Initial.enabled = false;
                }
            }
            if (card.IconPath.Length == 0) return;
            Icon icon = GetIcon(card.IconPath);
            if (icon != null && icon.Texture != null)
            {
                card.Gift.texture = icon.Texture;
                float w = icon.Texture.width, h = icon.Texture.height;
                // Preserve the gift's aspect without stretching or cropping it.
                card.Gift.rectTransform.sizeDelta = w > h ? new Vector2(42, 42 * h / w) : new Vector2(42 * w / h, 42);
                card.Gift.enabled = true;
            }
        }

        Icon GetIcon(string relative)
        {
            for (int i = 0; i < icons.Length; i++) if (icons[i].Path == relative) return icons[i];
            for (int i = 0; i < icons.Length; i++)
            {
                Icon icon = icons[i];
                if (icon.Read != null || IconInUse(icon.Path)) continue;
                if (icon.Texture != null) { Destroy(icon.Texture); icon.Texture = null; }
                icon.Path = relative; icon.Failed = false;
                string root = assetRoot, path = relative;
                // Local files only. At most five worker reads; no image I/O in Show.
                icon.Read = Task.Run(delegate { return ReadIcon(root, path); });
                return icon;
            }
            return null;
        }

        bool IconInUse(string path)
        {
            if (path.Length == 0) return false;
            for (int i = 0; i < cards.Length; i++) if (cards[i].State.Active && cards[i].IconPath == path) return true;
            return reverseCard.State.Active && reverseCard.IconPath == path;
        }

        void PollIcons()
        {
            for (int i = 0; i < icons.Length; i++)
            {
                Icon icon = icons[i];
                if (icon.Read == null || !icon.Read.IsCompleted) continue;
                byte[] data = null;
                if (icon.Read.IsFaulted) { var observed = icon.Read.Exception; }
                else if (!icon.Read.IsCanceled) data = icon.Read.Result;
                icon.Read = null;
                if (!IconInUse(icon.Path)) { icon.Path = ""; continue; }
                if (data == null) { icon.Failed = true; imageFailures++; continue; }
                Texture2D texture = null;
                try
                {
                    texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
                    if (!ImageConversion.LoadImage(texture, data, true) || texture.width > 1024 || texture.height > 1024) throw new IOException();
                    texture.name = "Market notification gift (owned)"; texture.wrapMode = TextureWrapMode.Clamp;
                    icon.Texture = texture; texture = null;
                }
                catch (Exception) { icon.Failed = true; imageFailures++; }
                finally { if (texture != null) Destroy(texture); }
            }
        }

        static byte[] ReadIcon(string root, string relative)
        {
            try
            {
                if (String.IsNullOrEmpty(relative) || relative.Length > 1024 || Path.IsPathRooted(relative) || relative.IndexOf(':') >= 0 || !String.Equals(Path.GetExtension(relative), ".png", StringComparison.OrdinalIgnoreCase)) return null;
                string full = Path.GetFullPath(Path.Combine(root, relative.Replace('\\', Path.DirectorySeparatorChar).Replace('/', Path.DirectorySeparatorChar)));
                string prefix = root.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
                if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return null;
                string walk = root;
                foreach (string part in full.Substring(prefix.Length).Split(Path.DirectorySeparatorChar))
                {
                    walk = Path.Combine(walk, part);
                    if ((File.GetAttributes(walk) & FileAttributes.ReparsePoint) != 0) return null;
                }
                byte[] data;
                using (var stream = new FileStream(full, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    if (stream.Length < 33 || stream.Length > MaxIconBytes) return null;
                    data = new byte[(int)stream.Length]; int offset = 0;
                    while (offset < data.Length) { int n = stream.Read(data, offset, data.Length - offset); if (n == 0) return null; offset += n; }
                }
                byte[] signature = { 137, 80, 78, 71, 13, 10, 26, 10 };
                for (int i = 0; i < signature.Length; i++) if (data[i] != signature[i]) return null;
                if (Big32(data, 8) != 13 || Big32(data, 12) != 0x49484452) return null;
                uint w = Big32(data, 16), h = Big32(data, 20);
                return w > 0 && h > 0 && w <= 1024 && h <= 1024 ? data : null;
            }
            catch (Exception) { return null; }
        }
        static uint Big32(byte[] data, int at) { return (uint)data[at] << 24 | (uint)data[at + 1] << 16 | (uint)data[at + 2] << 8 | data[at + 3]; }

        Card BuildCard(MarketActionNotificationModel.Notice state)
        {
            var card = new Card(); card.State = state;
            card.Root = Rect(overlay.transform, state.Reverse ? "Persistent reverse notification" : "Pooled action notification", 0, 0, Width, Height);
            card.Root.anchorMin = card.Root.anchorMax = card.Root.pivot = new Vector2(.5f, 0);
            card.Fade=card.Root.gameObject.AddComponent<CanvasGroup>();card.Fade.blocksRaycasts=false;card.Fade.interactable=false;
            Plate(card.Root, "Rose frame", 0, 0, Width, Height, Rose);
            Plate(card.Root, "Dark inset", 1, -1, Width - 2, Height - 2, Ink);
            var line=Rect(card.Root,"Notice lifetime",12,-Height+4,Width-24,2);card.Progress=line;
            var progress=line.gameObject.AddComponent<Image>();progress.color=new Color(.98f,.56f,.72f,.85f);progress.raycastTarget=false;
            RectTransform portrait = Rect(card.Root, "Circular sender", 13, -12, 56, 56);
            var image = portrait.gameObject.AddComponent<Image>(); image.sprite = circleSprite; image.color = new Color(.31f, .12f, .24f); image.raycastTarget = false;
            portrait.gameObject.AddComponent<Mask>().showMaskGraphic = true;
            card.Photo = Rect(portrait, "Sender portrait", 0, 0, 56, 56).gameObject.AddComponent<RawImage>(); card.Photo.raycastTarget = false; card.Photo.enabled = false;
            card.Initial = Label(portrait, "Initials fallback", 3, -5, 50, 46, 21, Cream); card.Initial.alignment = TextAnchor.MiddleCenter;
            card.Sender = Label(card.Root, "Sender username", 82, -7, 322, 20, 15, new Color(1,.65f,.78f)); card.Sender.fontStyle = FontStyle.Bold;
            card.Title = Label(card.Root, "Action and sound", 82, -27, 322, 24, 19, Cream); card.Title.fontStyle = FontStyle.Bold;
            card.Source = Label(card.Root, "Gift or source", 82, -52, 322, 19, 13, new Color(.67f,.74f,.82f));
            card.Gift = Rect(card.Root, "Local gift icon", 442, -8, 40, 40).gameObject.AddComponent<RawImage>(); card.Gift.raycastTarget = false; card.Gift.enabled = false;
            card.Counter = Label(card.Root, "Amount or remaining seconds", 416, -53, 70, 19, 15, Cream); card.Counter.alignment = TextAnchor.MiddleRight;
            card.Root.gameObject.SetActive(false);
            return card;
        }

        static RectTransform Rect(Transform parent, string name, float x, float y, float w, float h)
        {
            var rect = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>(); rect.SetParent(parent, false);
            rect.anchorMin = rect.anchorMax = rect.pivot = new Vector2(0, 1); rect.anchoredPosition = new Vector2(x, y); rect.sizeDelta = new Vector2(w, h); return rect;
        }
        void Plate(Transform parent, string name, float x, float y, float w, float h, Color color)
        {
            var image = Rect(parent, name, x, y, w, h).gameObject.AddComponent<Image>();
            image.sprite = roundedSprite; image.type = Image.Type.Sliced; image.color = color; image.raycastTarget = false;
        }
        Text Label(Transform parent, string name, float x, float y, float w, float h, int size, Color color)
        {
            var text = Rect(parent, name, x, y, w, h).gameObject.AddComponent<Text>();
            text.font = font; text.fontSize = size; text.color = color; text.supportRichText = false; text.raycastTarget = false;
            text.alignment = TextAnchor.MiddleLeft; text.horizontalOverflow = HorizontalWrapMode.Overflow; text.verticalOverflow = VerticalWrapMode.Truncate;
            return text;
        }
        static void Fit(Text text, string value)
        {
            TextGenerationSettings settings = text.GetGenerationSettings(new Vector2(0, text.rectTransform.sizeDelta.y));
            string fitted = MarketNotificationText.Fit(value, text.rectTransform.sizeDelta.x - 2,
                delegate(string candidate) { return text.cachedTextGeneratorForLayout.GetPreferredWidth(candidate, settings) / text.pixelsPerUnit; });
            if (text.text != fitted) text.text = fitted;
        }
        static Sprite Shape(bool circle, out Texture2D texture)
        {
            const int side = 64; float radius = circle ? 32 : 10;
            texture = new Texture2D(side, side, TextureFormat.RGBA32, false); texture.wrapMode = TextureWrapMode.Clamp;
            var pixels = new Color[side * side];
            for (int y = 0; y < side; y++) for (int x = 0; x < side; x++)
            {
                float dx = Mathf.Max(Mathf.Abs(x + .5f - side * .5f) - (side * .5f - radius), 0);
                float dy = Mathf.Max(Mathf.Abs(y + .5f - side * .5f) - (side * .5f - radius), 0);
                pixels[y * side + x] = new Color(1, 1, 1, Mathf.Clamp01(radius - Mathf.Sqrt(dx * dx + dy * dy)));
            }
            texture.SetPixels(pixels); texture.Apply(false, true);
            return Sprite.Create(texture, new Rect(0, 0, side, side), new Vector2(.5f, .5f), 100, 0, SpriteMeshType.FullRect, circle ? Vector4.zero : new Vector4(10, 10, 10, 10));
        }

        internal object Diagnostics
        {
            get
            {
                try
                {
                    int owned = 0, iconCount = 0, pending = 0, count = 0;
                    var rows = new object[model.Count];
                    double now = Time.realtimeSinceStartupAsDouble;
                    for (int i = 0; i < cards.Length + 1; i++)
                    {
                        Card card = i == cards.Length ? reverseCard : cards[i];
                        if (card == null) continue;
                        if (card.Owned != null) owned++;
                        if (!card.State.Active) continue;
                        rows[count++] = new { id = card.State.Id, sender = card.SenderName, action = card.Action, actionLabel = card.ActionLabel,
                            giftId = card.GiftId, giftName = card.GiftName, source = card.SourceName, amount = card.Amount,
                            reverse = card.State.Reverse, remainingSeconds = model.Remaining(card.State, now),
                            portraitReady = card.Owned != null, giftIconReady = card.Gift.texture != null,
                            visible = overlay != null && overlay.activeInHierarchy && card.Root.gameObject.activeSelf,
                            senderText = card.Sender.text, actionText = card.Title.text, sourceText = card.Source.text, counterText = card.Counter.text };
                    }
                    for (int i = 0; i < icons.Length; i++) if (icons[i] != null) { if (icons[i].Texture != null) iconCount++; if (icons[i].Read != null) pending++; }
                    return new { initialized = initialized, activeCount = model.Count, visibleCount = hidden || overlay == null || !overlay.activeInHierarchy ? 0 : model.Count,
                        capacity = 5, pooledCards = initialized ? 5 : 0, persistentReverseCards = initialized ? 1 : 0, hidden = hidden,
                        reverseRemaining = model.Remaining(model.Reverse, now), sender = reverseCard == null ? "" : reverseCard.SenderName,
                        ownedPortraits = owned, ownedGiftIcons = iconCount, pendingIconReads = pending, imageCapacity = IconLimit,
                        shows = shows, upserts = model.Upserts, ended = ended, evicted = model.Evicted, imageFailures = imageFailures, errors = errors, error = error, cards = rows };
                }
                catch (Exception) { return new { initialized = initialized, error = "diagnostics", errors = errors }; }
            }
        }

        void Fault(string stage) { errors++; error = stage; if (errors == 1) Debug.LogWarning("TikMnG Market notification presentation: " + stage); }
        void OnDisable() { if (overlay != null) overlay.SetActive(false); }
        void OnDestroy() { if (disposed) return; disposed = true; model.ClearRound(); Release(); }
        void ClearIcons()
        {
            for (int i = 0; i < icons.Length; i++) if (icons[i] != null)
            {
                Icon icon = icons[i];
                if (icon.Texture != null) { Destroy(icon.Texture); icon.Texture = null; }
                // Keep pending reads in their fixed slots until drained. A round reset
                // cannot accumulate background jobs or attach a previous round's icon.
                icon.Path = ""; icon.Failed = false;
            }
        }
        void Release()
        {
            for (int i = 0; i < cards.Length; i++) if (cards[i] != null) ReleasePortrait(cards[i]);
            if (reverseCard != null) ReleasePortrait(reverseCard);
            ClearIcons();
            if (overlay != null) { Destroy(overlay); overlay = null; }
            if (circleSprite != null) { Destroy(circleSprite); circleSprite = null; }
            if (roundedSprite != null) { Destroy(roundedSprite); roundedSprite = null; }
            if (circleTexture != null) { Destroy(circleTexture); circleTexture = null; }
            if (roundedTexture != null) { Destroy(roundedTexture); roundedTexture = null; }
            initialized = false;
        }
    }
}
