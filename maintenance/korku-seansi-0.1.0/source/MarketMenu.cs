using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.UI;
using UnityEngine.UI;

namespace TikMnG.Market
{
    /// <summary>
    /// Managed, runtime UGUI adaptation of Carrot Planet's 900 x 620 B panel.
    /// Attach to a bootstrap-owned object, then call Initialize on Unity's main thread.
    /// The host owns connection, persistence and gameplay; this component owns only UI.
    /// </summary>
    public sealed class MarketMenu : MonoBehaviour
    {
        const string NoiseAction = "noise";
        const string NoiseName = "Gürültü / Ses efekti";
        const string JumpscareAction = "jumpscare";
        const string ReverseAction = "reverse_mouse";
        const string HealthAddAction = "health_add";
        const string HealthRemoveAction = "health_remove";
        const string StageUpAction="stage_up",StageDownAction="stage_down";
        const string SoundRangeMessage = "Süre: 0 (doğal) veya 0,1–120 saniye. Ses düzeyi: %0–300 (varsayılan %180).";
        const string RoundRangeMessage = "Dakika: 0–1440, saniye: 0–59; toplam: 1–86400 saniye. WIN hedefi: 1–100000.";
        const string TrimRangeMessage = "Ses kesitinin başlangıcı bitişten küçük ve ikisi de klibin içinde olmalı.";
        const int RowsPerPage = 3, GiftsPerPage = 12, ActionsPerPage = 6, MaximumRules = 128;
        const int MaximumIconBytes = 2 * 1024 * 1024, MaximumIconSide = 1024;
        const int IconCacheLimit = 32;
        static readonly Color PanelColor = new Color(.12f, .075f, .22f, .99f);
        static readonly Color Purple = new Color(.31f, .15f, .51f, 1);
        static readonly Color Orange = new Color(.96f, .48f, .12f, 1);
        static readonly Color Cream = new Color(1, .97f, .90f, 1);
        static readonly Color Yellow = new Color(1, .82f, .47f, 1);
        static readonly Color InputColor = new Color(.22f, .12f, .31f, 1);
        static readonly Color ModalColor = new Color(.18f, .09f, .28f, 1);

        sealed class RuleView
        {
            internal GameObject root;
            internal Button action, gift, settings, test;
            internal RawImage icon;
            internal Text name, sound, missingIcon, unit;
            internal InputField amount;
            internal VolumeView volume;
        }

        sealed class VolumeView
        {
            internal GameObject root;
            internal Slider slider;
            internal Text value;
        }

        sealed class GiftView
        {
            internal GameObject root;
            internal RawImage icon;
            internal Text name, coins, missingIcon;
        }

        sealed class ActionOption
        {
            internal string action, soundId, title, detail;
        }

        IMarketMenuHost host;
        MarketSettings draft;
        readonly List<string> amountDrafts = new List<string>();
        readonly List<MarketGift> catalog = new List<MarketGift>();
        readonly List<MarketGift> filtered = new List<MarketGift>();
        readonly List<MarketSound> soundCatalog = new List<MarketSound>();
        readonly List<ActionOption> filteredActions = new List<ActionOption>();
        readonly Button[] actionButtons = new Button[ActionsPerPage];
        readonly Text[] actionTitles = new Text[ActionsPerPage], actionDetails = new Text[ActionsPerPage];
        readonly Dictionary<string, Texture2D> icons = new Dictionary<string, Texture2D>(StringComparer.OrdinalIgnoreCase);
        readonly HashSet<string> failedIcons = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        readonly RuleView[] rows = new RuleView[RowsPerPage];
        readonly GiftView[] cards = new GiftView[GiftsPerPage];
        readonly InputField[] engagementAmounts = new InputField[2];
        readonly Button[] engagementEnabled = new Button[2], engagementActions = new Button[2];
        readonly Button[] engagementSettings = new Button[2];
        readonly Text[] engagementSounds = new Text[2];
        readonly Text[] engagementUnits = new Text[2];
        readonly VolumeView[] engagementVolumes = new VolumeView[2];
        readonly List<Selectable> navigation = new List<Selectable>();
        readonly Dictionary<MarketMenuHover, Func<Vector2>> hoverRanges = new Dictionary<MarketMenuHover, Func<Vector2>>();

        GameObject overlay, giftsPane, engagementPane, testPane, picker, actionPicker, soundSettings, roundSettings, modalShield;
        CanvasGroup baseGroup;
        CanvasScaler scaler;
        RectTransform panel;
        Font font;
        Sprite panelSprite, buttonSprite;
        Texture2D panelTexture, buttonTexture;
        InputField account, search, likeThreshold;
        InputField reverseTestSeconds;
        InputField healthTestAmount;
        InputField actionSearch, soundDuration, soundVolume, soundTestSeconds, soundTestVolume;
        InputField userSoundName;
        Text userSoundStatus;
        InputField escapeMinutes, escapeRemainderSeconds, roundWinGoal;
        Button roundSettingsButton;
        Button difficultyButton;
        bool roundStagedDifficulty;
        Text roundSettingsFeedback, roundWinSummary;
        Button winSummaryButton;
        Button continuityButton;
        MarketSoundRange soundRange;
        Text soundNaturalLength, soundStartLabel, soundEndLabel;
        VolumeView soundModalVolume;
        string editingSoundId = "";
        float testStartSeconds, testEndSeconds, previewStartSeconds, previewEndSeconds;
        bool previewTrim;
        float previewTrimStart, previewTrimEnd;
        Button testTrimButton;
        Button soundPreviewToggle;
        Button previousActions, nextActions, selectTestSound, testSoundButton;
        Text actionPageLabel, emptyActions, soundSettingsTitle, soundSettingsFeedback, testSoundDetail;
        Button saveButton, playButton, giftsTab, previousRules, nextRules, previousGifts, nextGifts;
        Text emptyRules, rulePageLabel, giftPageLabel, emptyGifts, feedback, status;
        int rulePage, giftPage, actionPage, editingGift = -1, activeTab;
        bool soundsOnly, allowJumpscareChoice;
        string testSoundId = "";
        bool binding, cursorCaptured, usingOwnedEventSystem;
        CursorLockMode previousCursorLock;
        bool previousCursorVisible, previousEventSystemEnabled;
        GameObject ownedEventObject, previousSelection;
        EventSystem previousEventSystem, activeEventSystem;
        Action<string, string> actionChoice;
        Action<float, float, float, float> soundSettingsChoice;
        float nextStatusUpdate;
        int lastWidth = -1, lastHeight = -1;
        string assetRoot;
        VolumeView testVolume;
        MarketMenuHover previewHover;
        string previewSoundId = "";
        float previewVolume;
        bool previewPlaying;
        int previewBlockedFrame = -1;

        Texture2D menuBrandTexture;
        public bool IsOpen { get; private set; }
        public void GiftGuideNotice(string message){Notify(message);}
        // The host may pass this optional name to library.Import(callback, name).
        public string UserSoundImportName { get { return userSoundName == null ? "" : userSoundName.text; } }

        // Import callbacks must call this after updating host.Sounds. Never Initialize/LoadDraft:
        // text fields, eleven saved rules and unrelated unsaved changes remain owned by the user.
        public void RefreshUserSoundList()
        {
            if (host == null) return;
            RefreshSounds();
            if (actionPicker != null && actionPicker.activeSelf) FilterActions();
            RefreshTestSound();
            RefreshStatus();
        }
        [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
        bool bDown;

        public void Initialize(IMarketMenuHost value)
        {
            if (value == null) throw new ArgumentNullException("value");
            // Read the host before replacing an already usable menu.
            MarketSettings settings = CopySettings(value.Settings);
            StopPreview();
            host = value;
            draft = settings;
            if (overlay == null) Build();
            RefreshCatalog();
            LoadDraft();
            ShowTab(0);
            RefreshStatus();
        }

        public void SetOpen(bool value)
        {
            if(value&&MarketPlugin.CampaignFinished)return;
            if (value && MarketPlugin.Instance != null && MarketPlugin.Instance.Health != null && MarketPlugin.Instance.Health.Catching) return;
            if (value && MarketPlugin.Instance != null && MarketPlugin.Instance.Survival != null && MarketPlugin.Instance.Survival.DeathActive) return;
            if (value && host == null) throw new InvalidOperationException("Initialize must be called before opening MarketMenu.");
            if (IsOpen == value) return;
            if (value)
            {
                if (!isActiveAndEnabled) throw new InvalidOperationException("MarketMenu must be enabled before opening.");
                previousCursorLock = Cursor.lockState;
                previousCursorVisible = Cursor.visible;
                cursorCaptured = true;
                IsOpen = true;
                overlay.SetActive(true);
                FitScreen();
                AcquireEventSystem();
                RefreshCatalog();
                RenderRows();
                RenderEngagement();
                RefreshTestSound();
                CloseModal();
                RefreshStatus();
                RefreshNavigation(giftsTab.gameObject);
                SetMenuCursor();
            }
            else
            {
                StopPreview();
                IsOpen = false;
                if (overlay != null) overlay.SetActive(false);
                ReleaseEventSystem();
                RestoreCursor();
            }
        }

        void Update()
        {
            if (host == null) return;
            Keyboard keyboard = Keyboard.current;
            uint foregroundProcess;GetWindowThreadProcessId(GetForegroundWindow(),out foregroundProcess);
            bool foreground=foregroundProcess==(uint)System.Diagnostics.Process.GetCurrentProcess().Id;
            short native=GetAsyncKeyState(66);
            bool down=(native&0x8000)!=0;
            bool pressed=(keyboard!=null&&keyboard.bKey.wasPressedThisFrame)||((native&1)!=0)||(down&&!bDown);
            if (foreground&&pressed&&!EditingText()) SetOpen(!IsOpen);
            bDown=down;
            if (!IsOpen) return;
            if (!foreground) StopPreview();
            if (activeEventSystem == null || !activeEventSystem.isActiveAndEnabled) AcquireEventSystem();
            if (keyboard != null && keyboard.escapeKey.wasPressedThisFrame)
            {
                MarketPatches.EscapeConsumedFrame=Time.frameCount;
                if (picker.activeSelf || actionPicker.activeSelf || soundSettings.activeSelf || roundSettings.activeSelf) CloseModal();
                else SetOpen(false);
                return;
            }
            if (keyboard != null && keyboard.tabKey.wasPressedThisFrame)
                MoveFocus(keyboard.leftShiftKey.isPressed || keyboard.rightShiftKey.isPressed ? -1 : 1);
            FitScreen();
            if (Time.unscaledTime >= nextStatusUpdate)
            {
                nextStatusUpdate = Time.unscaledTime + .25f;
                RefreshStatus();
            }
        }

        void LateUpdate()
        {
            if (IsOpen) { SetMenuCursor(); UpdateSoundPreview(); }
        }

        void OnApplicationFocus(bool focused) { if (!focused) StopPreview(); }

        void OnDisable()
        {
            if (IsOpen) SetOpen(false);
            else StopPreview();
        }

        void OnDestroy()
        {
            StopPreview();
            ReleaseEventSystem();
            RestoreCursor();
            if (ownedEventObject != null) Destroy(ownedEventObject);
            if (overlay != null) Destroy(overlay);
            foreach (Texture2D texture in icons.Values) if (texture != null) Destroy(texture);
            icons.Clear();
            if (panelSprite != null) Destroy(panelSprite);
            if (buttonSprite != null) Destroy(buttonSprite);
            if (panelTexture != null) Destroy(panelTexture);
            if (buttonTexture != null) Destroy(buttonTexture);
            if (menuBrandTexture != null) Destroy(menuBrandTexture);
        }

        void Build()
        {
            assetRoot = Path.GetFullPath(Path.GetDirectoryName(typeof(MarketMenu).Assembly.Location));
            font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (font == null) font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            panelSprite = RoundedSprite(20, out panelTexture);
            buttonSprite = RoundedSprite(12, out buttonTexture);
            overlay = new GameObject("TikMnG Market B Menu", typeof(RectTransform));
            overlay.SetActive(false);
            overlay.transform.SetParent(transform, false);
            Canvas canvas = overlay.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 32760;
            scaler = overlay.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ConstantPixelSize;
            overlay.AddComponent<GraphicRaycaster>();
            Image shade = overlay.AddComponent<Image>();
            shade.color = new Color(.025f, .01f, .05f, .60f);
            shade.raycastTarget = true;
            panel = Box(overlay.transform, "Panel", 0, 0, 900, 620, PanelColor);
            panel.anchorMin = panel.anchorMax = panel.pivot = new Vector2(.5f, .5f);
            panel.anchoredPosition = new Vector2(0,-27);
            RectTransform brand=Rect(panel,"TikMnG brand",338,-54,224,46);
            string logoPath=Path.Combine(assetRoot,"TikMnGAssets","menu-logo.png");
            if(File.Exists(logoPath)){
                menuBrandTexture=new Texture2D(2,2,TextureFormat.RGBA32,false);
                if(ImageConversion.LoadImage(menuBrandTexture,File.ReadAllBytes(logoPath),true)){
                    var logo=Rect(brand,"TikMnG logo",0,0,46,46).gameObject.AddComponent<RawImage>();
                    logo.texture=menuBrandTexture;logo.raycastTarget=false;
                }
            }
            Text brandName=Label(brand,"TikMnG",58,1,166,44,29);brandName.fontStyle=FontStyle.Bold;brandName.alignment=TextAnchor.MiddleLeft;
            float brandWidth=58+brandName.preferredWidth;
            brand.sizeDelta=new Vector2(brandWidth,46);brand.anchoredPosition=new Vector2((900-brandWidth)*.5f,54);
            RectTransform baseRoot = Rect(panel, "Content", 0, 0, 900, 620);
            baseGroup = baseRoot.gameObject.AddComponent<CanvasGroup>();
            RectTransform header = Box(baseRoot, "Header", 0, 0, 900, 52, Orange);
            Text heading=Label(header,"Yayın ve Eylemler",248,8,404,36,25);heading.color=new Color(.17f,.06f,.25f,1);heading.alignment=TextAnchor.MiddleCenter;
            winSummaryButton=MakeButton(header,"WIN · AYARLAR",18,7,220,OpenRoundSettings);
            ButtonLabel(winSummaryButton).fontSize=15;
            MakeButton(header, "Kapat · B", 760, 7, 122, delegate { SetOpen(false); });
            Label(baseRoot, "Yayın hesabı", 18, 67, 130, 32, 16);
            account = Input(baseRoot, "", 151, 65, 413, false);
            account.characterLimit = 33;
            MakeButton(baseRoot, "Bağlan", 575, 63, 135, Connect);
            MakeButton(baseRoot, "Bağlantıyı Kes", 722, 63, 160, delegate
            {
                host.Disconnect();
                Notify("Bağlantıyı kesme isteği gönderildi.");
                RefreshStatus();
            });
            giftsTab = MakeButton(baseRoot, "Hediyeler", 18, 115, 180, delegate { ShowTab(0); });
            MakeButton(baseRoot, "Beğeni ve Takip", 209, 115, 205, delegate { ShowTab(1); });
            MakeButton(baseRoot, "Eylem Denemesi", 425, 115, 215, delegate { ShowTab(2); });
            // The requested host has no poster export capability. Keep the reference
            // position without inventing a download, network request or success state.
            continuityButton=MakeButton(baseRoot,"",652,115,230,delegate{
                bool next=!host.Settings.giftContinuity;
                try{host.SetGiftContinuity(next);draft.giftContinuity=next;RefreshStatus();Notify(next?"Ölümden kalan eylemler yeni turda devam eder.":"Ölümden kalan eylemler yeni tura taşınmaz.");}
                catch(Exception e){Notify("Kaydedilemedi: "+e.Message);}
            });
            ButtonLabel(continuityButton).fontSize=12;

            giftsPane = Rect(baseRoot, "Gifts", 14, 165, 872, 370).gameObject;
            engagementPane = Rect(baseRoot, "Engagement", 14, 165, 872, 370).gameObject;
            testPane = Rect(baseRoot, "Tests", 14, 165, 872, 370).gameObject;
            BuildRows();
            BuildEngagement();
            BuildTests();
            saveButton = MakeButton(baseRoot, "Eylemleri Kaydet", 18, 550, 260, Save);
            saveButton.image.color = new Color(.27f, .59f, .25f, 1);
            feedback = Label(baseRoot, "Eylem ve ses ayarlarını seçip kaydet.", 287, 548, 220, 40, 12);
            feedback.color = Yellow;
            var guideButton=MakeButton(baseRoot,"Hediye görselini indir",510,550,190,delegate{host.ExportGiftGuide();});
            ButtonLabel(guideButton).fontSize=12;
            playButton=MakeButton(baseRoot, "Oyuna Dön", 711, 550, 171, delegate { if(host.CanStart)host.StartGame();SetOpen(false); });
            status = Label(baseRoot, "", 18, 591, 860, 23, 13);
            modalShield = Box(panel, "Modal shield", 0, 0, 900, 620, new Color(0, 0, 0, .40f)).gameObject;
            modalShield.GetComponent<Image>().raycastTarget = true;
            BuildActionPicker();
            BuildGiftPicker();
            BuildSoundSettings();
            BuildRoundSettings();
            CloseModal();
        }

        void BuildRows()
        {
            Transform parent = giftsPane.transform;
            Label(parent, "Hediye, eylem ve miktarı seç.", 6, 0, 337, 31, 16);
            roundSettingsButton = MakeButton(parent, "WIN ve Süre Ayarları", 355, 0, 275, OpenRoundSettings);
            MakeButton(parent, "+ Yeni Eylem", 646, 0, 212, AddRule);
            Label(parent, "EYLEM", 12, 44, 200, 22, 12);
            Label(parent, "HEDİYE", 235, 44, 270, 22, 12);
            Label(parent, "MİKTAR / SÜRE", 516, 44, 124, 22, 12);
            Label(parent, "SES", 643, 44, 70, 22, 12);
            Label(parent, "DENEME", 722, 44, 66, 22, 12);
            for (int i = 0; i < RowsPerPage; i++)
            {
                int slot = i;
                RuleView row = new RuleView();
                RectTransform root = Box(parent, "Rule " + i, 4, 74 + i * 88, 856, 82, new Color(.12f, .075f, .22f, .7f));
                row.root = root.gameObject;
                RectTransform actionArea = Rect(root, "Sound action area " + i, 8, 10, 207, 66);
                BindPreview(actionArea.gameObject, delegate
                {
                    MarketRule rule = VisibleRule(slot);
                    return rule != null && HasSound(rule.action, rule.soundId) ? rule.soundId : "";
                }, delegate { MarketRule rule = VisibleRule(slot); return rule == null ? 180 : rule.volumePercent; }, delegate
                {
                    MarketRule rule = VisibleRule(slot);
                    return rule == null ? Vector2.zero : new Vector2(rule.startSeconds, rule.endSeconds);
                });
                row.action = MakeButton(actionArea, "", 0, 0, 207, delegate
                {
                    int index = rulePage * RowsPerPage + slot;
                    MarketRule rule = draft.rules[index];
                    OpenActions(delegate(string action, string soundId)
                    {
                        if (rule.soundId != soundId) { rule.startSeconds = 0; rule.endSeconds = 0; }
                        rule.action = action; rule.soundId = soundId; RenderRows();
                    }, true, false);
                });
                ButtonLabel(row.action).fontSize = 14;
                ButtonLabel(row.action).horizontalOverflow = HorizontalWrapMode.Wrap;
                row.volume = MakeVolumeSlider(actionArea, "Gift volume " + i, 0, 43, 207, delegate(float volume)
                {
                    if (binding) return;
                    MarketRule rule = VisibleRule(slot);
                    if (rule == null || !HasSound(rule.action, rule.soundId)) return;
                    rule.volumePercent = volume;
                    row.volume.value.text = VolumeLabel(volume);
                    row.sound.text = Detail(rule.action, rule.soundId, rule.durationSeconds, volume, rule.startSeconds, rule.endSeconds);
                });
                row.gift = MakeButton(root, "", 225, 10, 280, delegate { OpenGifts(rulePage * RowsPerPage + slot); });
                row.icon = RawIcon(row.gift.transform, 4, 1, 36, 36);
                row.missingIcon = Label(row.gift.transform, "Görsel\nyok", 4, 1, 36, 36, 8);
                row.name = Label(row.gift.transform, "", 42, 0, 233, 21, 14);
                row.sound = Label(row.gift.transform, "", 42, 21, 233, 15, 10);
                row.sound.color = Yellow;
                row.amount = Input(root, "1", 517, 11, 68, true);
                row.amount.onValueChanged.AddListener(delegate(string text)
                {
                    int index = rulePage * RowsPerPage + slot;
                    if (!binding && index < amountDrafts.Count) amountDrafts[index] = text;
                });
                row.unit = Label(root, "kez", 589, 12, 46, 34, 12);
                row.settings = MakeButton(root, "Ses ayarı", 643, 10, 70, delegate
                {
                    MarketRule rule = draft.rules[rulePage * RowsPerPage + slot];
                    OpenSoundSettings(rule.soundId, rule.durationSeconds, rule.volumePercent, rule.startSeconds, rule.endSeconds, delegate(float seconds, float volume, float start, float end)
                    {
                        rule.durationSeconds = seconds; rule.volumePercent = volume;
                        rule.startSeconds = start; rule.endSeconds = end; RenderRows();
                    });
                });
                ButtonLabel(row.settings).fontSize = 12;
                row.test = MakeButton(root, "Dene", 722, 10, 66, delegate { TestVisibleRule(slot); });
                row.test.gameObject.name = "Test rule " + i;
                MakeButton(root, "×", 802, 10, 38, delegate
                {
                    int index = rulePage * RowsPerPage + slot;
                    draft.rules.RemoveAt(index);
                    amountDrafts.RemoveAt(index);
                    rulePage = Math.Min(rulePage, LastPage(draft.rules.Count, RowsPerPage));
                    RenderRows();
                });
                rows[i] = row;
            }
            emptyRules = Label(parent, "+ Yeni Eylem ile bir satır ekle.\nHediye, eylem ve miktar aynı satırda görünür.", 40, 117, 790, 113, 21);
            previousRules = MakeButton(parent, "Önceki", 4, 340, 132, delegate { rulePage = Math.Max(0, rulePage - 1); RenderRows(); });
            rulePageLabel = Label(parent, "", 146, 342, 580, 28, 14);
            nextRules = MakeButton(parent, "Sonraki", 728, 340, 132, delegate
            {
                rulePage = Math.Min(LastPage(draft.rules.Count, RowsPerPage), rulePage + 1);
                RenderRows();
            });
        }

        void BuildEngagement()
        {
            Transform parent = engagementPane.transform;
            Label(parent, "Beğeni ve takip geldiğinde ne olsun?", 12, 0, 840, 35, 21);
            Label(parent, "Her sesi adıyla seç; süre ve ses düzeyini bu eşleşmeye özel ayarla.", 12, 36, 840, 34, 14);
            for (int i = 0; i < 2; i++)
            {
                int slot = i;
                float y = 75 + i * 90;
                Label(parent, i == 0 ? "BEĞENİ" : "TAKİP", 12, y, 180, 26, 15);
                engagementEnabled[i] = MakeButton(parent, "", 12, y + 32, 115, delegate
                {
                    MarketEngagement item = Engagement(slot);
                    item.enabled = !item.enabled;
                    ButtonLabel(engagementEnabled[slot]).text = item.enabled ? "Açık" : "Kapalı";
                });
                RectTransform actionArea = Rect(parent, "Engagement sound area " + i, 142, y + 20, 310, 66);
                BindPreview(actionArea.gameObject, delegate
                {
                    MarketEngagement item = Engagement(slot);
                    return HasSound(item.action, item.soundId) ? item.soundId : "";
                }, delegate { return Engagement(slot).volumePercent; }, delegate { return new Vector2(Engagement(slot).startSeconds, Engagement(slot).endSeconds); });
                engagementActions[i] = MakeButton(actionArea, "", 0, 0, 310, delegate
                {
                    OpenActions(delegate(string action, string soundId)
                    {
                        if (Engagement(slot).soundId != soundId) { Engagement(slot).startSeconds = 0; Engagement(slot).endSeconds = 0; }
                        Engagement(slot).action = action;
                        Engagement(slot).soundId = soundId;
                        RenderEngagement();
                    }, true, false);
                });
                ButtonLabel(engagementActions[i]).fontSize = 14;
                ButtonLabel(engagementActions[i]).horizontalOverflow = HorizontalWrapMode.Wrap;
                engagementVolumes[i] = MakeVolumeSlider(actionArea, "Engagement volume " + i, 0, 43, 310, delegate(float volume)
                {
                    if (binding) return;
                    MarketEngagement item = Engagement(slot);
                    if (!HasSound(item.action, item.soundId)) return;
                    item.volumePercent = volume;
                    engagementVolumes[slot].value.text = VolumeLabel(volume);
                    engagementSounds[slot].text = Detail(item.action, item.soundId, item.durationSeconds, volume, item.startSeconds, item.endSeconds);
                });
                engagementAmounts[i] = Input(parent, "1", 470, y + 34, 90, true);
                engagementUnits[i] = Label(parent, "kez", 568, y + 34, 65, 35, 14);
                engagementSettings[i] = MakeButton(parent, "Ses ayarı", 647, y + 32, 186, delegate
                {
                    MarketEngagement item = Engagement(slot);
                    OpenSoundSettings(item.soundId, item.durationSeconds, item.volumePercent, item.startSeconds, item.endSeconds, delegate(float seconds, float volume, float start, float end)
                    {
                        item.durationSeconds = seconds; item.volumePercent = volume;
                        item.startSeconds = start; item.endSeconds = end; RenderEngagement();
                    });
                });
                engagementSounds[i] = Label(parent, "", 470, y + 4, 363, 22, 11);
                engagementSounds[i].color = Yellow;
            }
            Label(parent, "Her kaç beğenide?", 12, 254, 245, 30, 16);
            likeThreshold = Input(parent, "100", 270, 252, 160, true);
            Label(parent, "Her yeni beğeni eşiği ayrı tetikler.\nEylemleri Kaydet ile bu ayarları da kaydet.", 12, 301, 840, 62, 15);
        }

        void BuildTests()
        {
            Transform parent = testPane.transform;
            Label(parent, "Oyun içindeki sonucu dene; hediye ayarların değişmez.", 8, 0, 840, 42, 18);
            RectTransform actionArea = Rect(parent, "Test sound area", 18, 50, 398, 66);
            BindPreview(actionArea.gameObject, delegate { return testSoundId; }, delegate
            {
                float volume;
                return TrySoundFloat(soundTestVolume.text, out volume) ? volume : float.NaN;
            }, delegate { return new Vector2(testStartSeconds, testEndSeconds); });
            selectTestSound = MakeButton(actionArea, "Ses seç ▾", 0, 0, 398, delegate
            {
                OpenActions(delegate(string action, string soundId)
                {
                    if (testSoundId != soundId) { testStartSeconds = 0; testEndSeconds = 0; }
                    testSoundId = soundId; RefreshTestSound();
                }, false, true);
            });
            selectTestSound.gameObject.name = "Test sound selection";
            ButtonLabel(selectTestSound).horizontalOverflow = HorizontalWrapMode.Wrap;
            testVolume = MakeVolumeSlider(actionArea, "Test volume", 0, 43, 398, delegate(float volume)
            {
                if (!binding) soundTestVolume.text = FormatFloat(volume);
            });
            testSoundButton = MakeButton(parent, "Seçilen Sesi Dene", 433, 50, 238, TestSelectedSound);
            testTrimButton = MakeButton(parent, "Kesit ayarı", 682, 50, 151, OpenTestSoundSettings);
            testSoundDetail = Label(parent, "", 433, 91, 400, 24, 13);
            testSoundDetail.color = Yellow;
            Label(parent, "Tekrar (sn)", 18, 120, 112, 35, 14);
            soundTestSeconds = Input(parent, "0", 137, 120, 90, true);
            soundTestSeconds.gameObject.name = "Test sound duration seconds";
            Label(parent, "0 = kesit bir kez · en çok 120", 236, 120, 220, 35, 13);
            Label(parent, "Ses düzeyi (%)", 465, 120, 140, 35, 14);
            soundTestVolume = Input(parent, "180", 612, 120, 90, true);
            soundTestVolume.gameObject.name = "Test sound volume percent";
            soundTestVolume.onValueChanged.AddListener(delegate(string text)
            {
                float volume;
                if (!binding && TrySoundFloat(text, out volume) && ValidVolume(volume))
                    SetVolumeView(testVolume, volume, FindSound(testSoundId) != null);
            });
            Label(parent, "%0–300", 714, 120, 119, 35, 14);
            Label(parent, "Kesit ayarı: başlangıç ve bitişi çizgiden seç. Tekrar süresi uzunsa kesit döngüye girer.\nBu deneme değerleri hediye, beğeni ve takip eşleşmelerine kaydedilmez.", 18, 161, 815, 40, 13);
            MakeButton(parent, "Yerel Gürültüyü Dene", 18, 207, 398, delegate
            {
                StopPreview();
                host.TestNoise();
                Notify("Yerel gürültü denemesi istendi.");
                SetOpen(false);
            });
            MakeButton(parent, "Jumpscare Denemesi", 433, 207, 400, delegate
            {
                StopPreview();
                // The host implements the instant visual-only effect. No caught,
                // death, kill or AI/teleport API is accessed by the menu.
                host.TestJumpscare();
                Notify("Jumpscare denemesi istendi.");
                SetOpen(false);
            });
            MakeButton(parent, "Ters Fareyi Dene", 18, 264, 330, delegate
            {
                int seconds;
                if (!TryQuantity(reverseTestSeconds.text, out seconds) || seconds > 3600)
                    throw new InvalidOperationException("Ters fare denemesi 1–3600 saniye olmalı.");
                StopPreview();
                host.TestReverseMouse(seconds);
                SetOpen(false);
            });
            reverseTestSeconds = Input(parent, "10", 375, 266, 140, true);
            Label(parent, "saniye · 1–3600", 532, 264, 285, 36, 15);
            MakeButton(parent, "Can artır · Dene", 18, 316, 240, delegate { TestHealthAction(HealthAddAction); });
            MakeButton(parent, "Can azalt · Dene", 273, 316, 240, delegate { TestHealthAction(HealthRemoveAction); });
            healthTestAmount = Input(parent, "1", 530, 318, 90, true);
            healthTestAmount.gameObject.name = "Test health amount";
            Label(parent, "can · 1–1000", 635, 316, 198, 36, 15);
            var stageUpTest=MakeButton(parent,"Etap artır · Dene",18,357,240,delegate{host.TestStage(StageUpAction,1);SetOpen(false);});
            var stageDownTest=MakeButton(parent,"Etap azalt · Dene",273,357,240,delegate{host.TestStage(StageDownAction,1);SetOpen(false);});
            ((RectTransform)stageUpTest.transform).sizeDelta=new Vector2(240,28);ButtonLabel(stageUpTest).fontSize=14;
            ((RectTransform)stageDownTest.transform).sizeDelta=new Vector2(240,28);ButtonLabel(stageDownTest).fontSize=14;
            Label(parent,"±1 zorluk · WIN değişmez",530,354,303,30,13);
        }

        void BuildActionPicker()
        {
            actionPicker = Box(panel, "Action picker", 95, 65, 710, 487, ModalColor).gameObject;
            Label(actionPicker.transform, "Eylemi seç", 15, 8, 260, 32, 22);
            MakeButton(actionPicker.transform, "Ses Ekle", 360, 6, 145, delegate { StopPreview(); host.ImportSound(); });
            MakeButton(actionPicker.transform, "Ses Klasörü", 515, 6, 180, delegate { StopPreview(); host.OpenUserSoundsFolder(); });
            Label(actionPicker.transform, "Yeni ses adı (boş: dosya)", 15, 51, 245, 30, 14);
            userSoundName = Input(actionPicker.transform, "", 270, 51, 425, false);
            userSoundName.characterLimit = 160;
            actionSearch = Input(actionPicker.transform, "", 15, 95, 560, false);
            actionSearch.gameObject.name = "Action search";
            actionSearch.onValueChanged.AddListener(delegate { if (!binding) FilterActions(); });
            MakeButton(actionPicker.transform, "Ara", 590, 93, 105, FilterActions);
            for (int i = 0; i < ActionsPerPage; i++)
            {
                int slot = i;
                Button button = MakeButton(actionPicker.transform, "", 15 + i % 2 * 350, 145 + i / 2 * 67, 330, delegate { PickAction(slot); });
                button.gameObject.name = "Action option " + i;
                ((RectTransform)button.transform).sizeDelta = new Vector2(330, 59);
                actionButtons[i] = button;
                BindPreview(button.gameObject, delegate
                {
                    int index = actionPage * ActionsPerPage + slot;
                    return index < filteredActions.Count && HasSound(filteredActions[index].action, filteredActions[index].soundId) ? filteredActions[index].soundId : "";
                }, delegate { return 180; });
                actionTitles[i] = Label(button.transform, "", 8, 2, 314, 35, 15);
                actionDetails[i] = Label(button.transform, "", 8, 37, 314, 20, 11);
                actionDetails[i].color = Yellow;
            }
            emptyActions = Label(actionPicker.transform, "", 15, 177, 680, 120, 18);
            previousActions = MakeButton(actionPicker.transform, "Önceki", 15, 353, 140, delegate { actionPage = Math.Max(0, actionPage - 1); RenderActions(); });
            actionPageLabel = Label(actionPicker.transform, "", 165, 355, 380, 32, 14);
            nextActions = MakeButton(actionPicker.transform, "Sonraki", 555, 353, 140, delegate
            {
                actionPage = Math.Min(LastPage(filteredActions.Count, ActionsPerPage), actionPage + 1);
                RenderActions();
            });
            userSoundStatus = Label(actionPicker.transform, "", 15, 399, 680, 28, 13);
            userSoundStatus.color = Yellow;
            MakeButton(actionPicker.transform, "Geri", 15, 433, 680, CloseModal);
        }

        void BuildSoundSettings()
        {
            soundSettings = Box(panel, "Sound settings", 145, 60, 610, 500, ModalColor).gameObject;
            Transform parent = soundSettings.transform;
            Label(parent, "Ses ayarı · bu eşleşmeye özel", 20, 8, 570, 32, 22);
            soundSettingsTitle = Label(parent, "", 20, 44, 570, 34, 17);
            soundSettingsTitle.color = Yellow;
            soundNaturalLength = Label(parent, "", 20, 80, 570, 24, 14);
            RectTransform rangeRoot = Rect(parent, "Sound trim range", 32, 110, 546, 40);
            Image rangeHit = rangeRoot.gameObject.AddComponent<Image>();
            rangeHit.color = Color.clear;
            rangeHit.raycastTarget = true;
            RectTransform track = Rect(rangeRoot, "Track area", 8, 0, 530, 40);
            Box(track, "Track", 0, 17, 530, 6, InputColor);
            RectTransform selected = Box(track, "Selected range", 0, 0, 0, 6, Orange);
            RectTransform startHandle = Box(track, "Start handle", 0, 0, 14, 28, Cream);
            RectTransform endHandle = Box(track, "End handle", 0, 0, 14, 28, Yellow);
            soundRange = rangeRoot.gameObject.AddComponent<MarketSoundRange>();
            soundRange.track = track; soundRange.selection = selected;
            soundRange.startHandle = startHandle; soundRange.endHandle = endHandle;
            soundRange.targetGraphic = rangeHit;
            soundRange.transition = Selectable.Transition.None;
            soundRange.changed = RefreshSoundRangeLabels;
            soundStartLabel = Label(parent, "", 20, 151, 280, 24, 14);
            soundEndLabel = Label(parent, "", 310, 151, 280, 24, 14);
            Label(parent, "Uçları sürükle · Enter: uç seç · ← →: ince ayar", 20, 176, 570, 22, 13);
            Label(parent, "Çalma / tekrar (sn)", 20, 210, 195, 35, 16);
            soundDuration = Input(parent, "0", 230, 210, 95, true);
            soundDuration.gameObject.name = "Binding sound duration seconds";
            MakeButton(parent, "−0,1", 340, 208, 105, delegate { StepSoundField(soundDuration, -.1f, true); });
            MakeButton(parent, "+0,1", 460, 208, 130, delegate { StepSoundField(soundDuration, .1f, true); });
            Label(parent, "0 = seçili kesit bir kez · 0,1–120 sn = kes / döngüde çal", 20, 249, 570, 28, 13);
            Label(parent, "Ses düzeyi (%)", 20, 286, 195, 35, 17);
            soundVolume = Input(parent, "180", 230, 286, 95, true);
            soundVolume.gameObject.name = "Binding sound volume percent";
            MakeButton(parent, "−1", 340, 284, 105, delegate { StepSoundField(soundVolume, -1, false); });
            MakeButton(parent, "+1", 460, 284, 130, delegate { StepSoundField(soundVolume, 1, false); });
            soundModalVolume = MakeVolumeSlider(parent, "Modal volume", 20, 328, 570, delegate(float volume)
            {
                if (!binding) soundVolume.text = FormatFloat(volume);
            });
            soundVolume.onValueChanged.AddListener(delegate(string text)
            {
                float volume;
                if (TrySoundFloat(text, out volume) && ValidVolume(volume)) SetVolumeView(soundModalVolume, volume, true);
            });
            soundSettingsFeedback = Label(parent, "", 20, 354, 570, 32, 13);
            soundSettingsFeedback.color = Yellow;
            soundPreviewToggle = MakeButton(parent, "Oynat", 20, 392, 180, delegate
            {
                if (previewTrim) StopPreview();
                else PreviewSoundRange();
            });
            MakeButton(parent, "Tam ses", 215, 392, 180, delegate
            {
                soundRange.Configure(soundRange.NaturalSeconds, 0, 0); RefreshSoundRangeLabels();
            });
            MakeButton(parent, "Vazgeç", 20, 446, 180, CloseModal);
            MakeButton(parent, "Uygula", 215, 446, 375, ApplySoundSettings);
        }

        void BuildRoundSettings()
        {
            roundSettings = Box(panel, "Escape and WIN settings", 145, 85, 610, 455, ModalColor).gameObject;
            Transform parent = roundSettings.transform;
            Label(parent, "WIN ve Süre Ayarları", 20, 6, 570, 34, 22);
            roundWinSummary=Label(parent,"",20,38,570,25,16);roundWinSummary.color=Yellow;
            difficultyButton=MakeButton(parent,"",20,72,570,delegate{roundStagedDifficulty=!roundStagedDifficulty;RefreshDifficultyChoice();});
            Label(parent,"1. etap: 5 dk / 3 yaratık → 10. etap: 14 dk / 12 yaratık\nKaçış: +1 etap · Ölüm: −1 etap (en az 1)",20,115,570,50,15).color=Yellow;
            Label(parent, "Özel kaçış süresi", 20, 176, 180, 35, 17);
            escapeMinutes = Input(parent, "10", 210, 176, 105, true);
            escapeMinutes.gameObject.name = "Escape minutes";
            Label(parent, "dakika", 320, 176, 75, 35, 14);
            escapeRemainderSeconds = Input(parent, "0", 400, 176, 85, true);
            escapeRemainderSeconds.gameObject.name = "Escape remainder seconds";
            Label(parent, "saniye", 490, 176, 100, 35, 14);
            Label(parent, "Özel süre yalnız standart etaplar kapalıyken kullanılır.", 20, 215, 570, 28, 13);
            Label(parent, "WIN hedefi", 20, 255, 180, 35, 17);
            roundWinGoal = Input(parent, "10", 210, 255, 160, true);
            roundWinGoal.gameObject.name = "WIN goal";
            Label(parent, "1–100000 WIN", 380, 255, 210, 35, 14);
            Label(parent, "Uygula: zorluk ve WIN ayarı hemen kaydedilir.", 20, 300, 570, 35, 15).color = Yellow;
            roundSettingsFeedback = Label(parent, "", 20, 338, 570, 46, 13);
            roundSettingsFeedback.color = Yellow;
            MakeButton(parent, "Vazgeç", 20, 398, 180, CloseModal);
            MakeButton(parent, "Uygula", 215, 398, 375, ApplyRoundSettings);
        }
        void RefreshDifficultyChoice(){ButtonLabel(difficultyButton).text="Standart 10 Etap: "+(roundStagedDifficulty?"AÇIK":"KAPALI · Özel süre");escapeMinutes.interactable=escapeRemainderSeconds.interactable=!roundStagedDifficulty;}

        void OpenRoundSettings()
        {
            CloseModal();
            escapeMinutes.text = (draft.escapeSeconds / 60).ToString(CultureInfo.InvariantCulture);
            escapeRemainderSeconds.text = (draft.escapeSeconds % 60).ToString(CultureInfo.InvariantCulture);
            roundWinGoal.text = draft.winGoal.ToString(CultureInfo.InvariantCulture);
            roundStagedDifficulty=draft.stagedDifficulty;RefreshDifficultyChoice();
            roundSettingsFeedback.text = "Ek Kaydet gerekmez; diğer kaydedilmemiş eylemler korunur.";
            roundSettings.SetActive(true);
            modalShield.SetActive(true);
            baseGroup.interactable = baseGroup.blocksRaycasts = false;
            RefreshNavigation(escapeMinutes.gameObject);
        }

        void ApplyRoundSettings()
        {
            int seconds, goal;
            if (!TryRoundSettings(escapeMinutes.text, escapeRemainderSeconds.text, roundWinGoal.text, out seconds, out goal))
            {
                roundSettingsFeedback.text = RoundRangeMessage;
                return;
            }
            try { host.ApplyRoundSettings(seconds, goal, roundStagedDifficulty); }
            catch (Exception error) { roundSettingsFeedback.text = "Uygulanamadı: " + error.Message; return; }
            draft.escapeSeconds = seconds;
            draft.winGoal = goal;
            draft.stagedDifficulty=roundStagedDifficulty;
            CloseModal();
            Notify("Kaçış süresi ve WIN hedefi uygulandı, kaydedildi.");
        }

        static bool ValidRoundSettings(int seconds, int goal) { return seconds >= 1 && seconds <= 86400 && goal >= 1 && goal <= 100000; }

        static bool TryRoundSettings(string minutesText, string secondsText, string goalText, out int totalSeconds, out int goal)
        {
            totalSeconds = goal = 0;
            int minutes, seconds;
            if (!int.TryParse((minutesText ?? "").Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out minutes) || minutes < 0 || minutes > 1440 ||
                !int.TryParse((secondsText ?? "").Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out seconds) || seconds < 0 || seconds > 59 ||
                !TryQuantity(goalText, out goal)) return false;
            totalSeconds = minutes * 60 + seconds;
            return ValidRoundSettings(totalSeconds, goal);
        }

        void BuildGiftPicker()
        {
            picker = Box(panel, "Gift picker", 14, 161, 872, 389, ModalColor).gameObject;
            search = Input(picker.transform, "", 18, 12, 560, false);
            search.characterLimit = 100;
            search.onValueChanged.AddListener(delegate { if (!binding) FilterGifts(); });
            MakeButton(picker.transform, "Ara", 588, 10, 100, FilterGifts);
            MakeButton(picker.transform, "Geri", 702, 10, 150, CloseModal);
            for (int i = 0; i < GiftsPerPage; i++)
            {
                int slot = i;
                Button cardButton = MakeButton(picker.transform, "", 18 + i % 4 * 210, 60 + i / 4 * 89, 200, delegate { PickGift(slot); });
                ((RectTransform)cardButton.transform).sizeDelta = new Vector2(200, 83);
                GiftView card = new GiftView();
                card.root = cardButton.gameObject;
                card.icon = RawIcon(cardButton.transform, 76, 2, 46, 46);
                card.missingIcon = Label(cardButton.transform, "Görsel yok", 60, 2, 80, 46, 10);
                card.name = Label(cardButton.transform, "", 3, 48, 194, 18, 12);
                card.coins = Label(cardButton.transform, "", 3, 66, 194, 15, 10);
                cards[i] = card;
            }
            emptyGifts = Label(picker.transform, "", 18, 120, 834, 140, 20);
            previousGifts = MakeButton(picker.transform, "Önceki", 18, 340, 160, delegate { giftPage = Math.Max(0, giftPage - 1); RenderGifts(); });
            giftPageLabel = Label(picker.transform, "", 190, 341, 480, 32, 14);
            nextGifts = MakeButton(picker.transform, "Sonraki", 692, 340, 160, delegate
            {
                giftPage = Math.Min(LastPage(filtered.Count, GiftsPerPage), giftPage + 1);
                RenderGifts();
            });
        }

        void LoadDraft()
        {
            binding = true;
            account.text = draft.account ?? "";
            amountDrafts.Clear();
            foreach (MarketRule rule in draft.rules) amountDrafts.Add(rule.amount.ToString(CultureInfo.InvariantCulture));
            for (int i = 0; i < 2; i++)
            {
                MarketEngagement item = Engagement(i);
                engagementAmounts[i].text = item.amount.ToString(CultureInfo.InvariantCulture);
            }
            likeThreshold.text = draft.like.threshold.ToString(CultureInfo.InvariantCulture);
            binding = false;
            rulePage = 0;
            RenderEngagement();
            RefreshTestSound();
            Notify(draft.schema == 1 ? "Eylem ve ses ayarlarını seçip kaydet." : "Ayar sürümü desteklenmiyor; kayıt kapalı.");
        }

        void ShowTab(int tab)
        {
            activeTab = tab;
            CloseModal();
            giftsPane.SetActive(tab == 0);
            engagementPane.SetActive(tab == 1);
            testPane.SetActive(tab == 2);
            saveButton.gameObject.SetActive(tab != 2);
            RenderRows();
            RenderEngagement();
            RefreshTestSound();
            RefreshNavigation(null);
        }

        void AddRule()
        {
            if (draft.rules.Count >= MaximumRules) throw new InvalidOperationException("En fazla 128 hediye eylemi eklenebilir.");
            // No default gift or custom sound is assigned.
            draft.rules.Add(new MarketRule());
            amountDrafts.Add("1");
            rulePage = LastPage(draft.rules.Count, RowsPerPage);
            RenderRows();
            Notify("Yeni satırda eylemi, hediyeyi ve miktarı seç.");
        }

        void RenderRows()
        {
            StopPreview();
            binding = true;
            for (int i = 0; i < RowsPerPage; i++)
            {
                int index = rulePage * RowsPerPage + i;
                RuleView row = rows[i];
                bool exists = index < draft.rules.Count;
                row.root.SetActive(exists);
                if (!exists) { row.icon.texture = null; continue; }
                MarketRule rule = draft.rules[index];
                MarketGift gift = FindGift(rule.giftId);
                ButtonLabel(row.action).text = ActionLabel(rule.action, rule.soundId);
                row.name.text = gift == null ? (string.IsNullOrEmpty(rule.giftId) ? "Hediye Seç ▾" : "Katalogda yok: " + rule.giftId) : GiftName(gift) + " · " + gift.coins + " coin";
                row.sound.text = Detail(rule.action, rule.soundId, rule.durationSeconds, rule.volumePercent, rule.startSeconds, rule.endSeconds);
                row.settings.gameObject.SetActive(HasSound(rule.action, rule.soundId));
                SetVolumeView(row.volume, rule.volumePercent, HasSound(rule.action, rule.soundId));
                row.unit.text = Unit(rule.action);
                SetIcon(row.icon, row.missingIcon, gift);
                row.amount.text = amountDrafts[index];
            }
            binding = false;
            emptyRules.gameObject.SetActive(draft.rules.Count == 0);
            rulePageLabel.text = (rulePage + 1) + " / " + (LastPage(draft.rules.Count, RowsPerPage) + 1);
            previousRules.interactable = rulePage > 0;
            nextRules.interactable = rulePage < LastPage(draft.rules.Count, RowsPerPage);
            TrimIcons();
            RefreshNavigation(null);
        }

        void RenderEngagement()
        {
            StopPreview();
            for (int i = 0; i < 2; i++)
            {
                MarketEngagement item = Engagement(i);
                ButtonLabel(engagementEnabled[i]).text = item.enabled ? "Açık" : "Kapalı";
                ButtonLabel(engagementActions[i]).text = ActionLabel(item.action, item.soundId);
                engagementSounds[i].text = Detail(item.action, item.soundId, item.durationSeconds, item.volumePercent, item.startSeconds, item.endSeconds);
                engagementUnits[i].text = Unit(item.action);
                engagementSettings[i].gameObject.SetActive(HasSound(item.action, item.soundId));
                SetVolumeView(engagementVolumes[i], item.volumePercent, HasSound(item.action, item.soundId));
            }
            RefreshNavigation(null);
        }

        void OpenActions(Action<string, string> choose, bool allowJumpscare, bool onlySounds)
        {
            CloseModal();
            RefreshSounds();
            actionChoice = choose;
            allowJumpscareChoice = allowJumpscare;
            soundsOnly = onlySounds;
            picker.SetActive(false);
            actionPicker.SetActive(true);
            modalShield.SetActive(true);
            baseGroup.interactable = baseGroup.blocksRaycasts = false;
            binding = true;
            actionSearch.text = "";
            binding = false;
            FilterActions();
            RefreshNavigation(actionSearch.gameObject);
        }

        void FilterActions()
        {
            string query = actionSearch.text.Trim();
            filteredActions.Clear();
            if (!soundsOnly)
            {
                AddActionOption(NoiseAction, "", "Yerel Gürültü", NoiseName + " · 1–1000 kez", query);
                if (allowJumpscareChoice) AddActionOption(JumpscareAction, "", "Jumpscare", "Anlık görsel etki · ses %300", query);
                AddActionOption(ReverseAction, "", "Ters Fare", "1–3600 saniye · süreye eklenir", query);
                AddActionOption(HealthAddAction, "", "Can artır", "1–1000 can · anında eklenir", query);
                AddActionOption(HealthRemoveAction, "", "Can azalt", "1–1000 can · anında azaltılır", query);
                AddActionOption(StageUpAction,"","Etap artır","+1 veya seçilen kademe · yeni etap hemen başlar",query);
                AddActionOption(StageDownAction,"","Etap azalt","−1 veya seçilen kademe · yeni etap hemen başlar",query);
            }
            foreach (MarketSound sound in soundCatalog)
                AddActionOption(NoiseAction, sound.id, SoundName(sound), "Ses efekti · doğal süre " + NaturalDurationLabel(sound.seconds) + " saniye", query);
            actionPage = 0;
            RenderActions();
        }

        void AddActionOption(string action, string soundId, string title, string detail, string query)
        {
            CompareInfo comparer = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;
            if (query.Length > 0 && comparer.IndexOf(title, query, CompareOptions.IgnoreCase) < 0 &&
                soundId.IndexOf(query, StringComparison.OrdinalIgnoreCase) < 0 &&
                comparer.IndexOf(detail, query, CompareOptions.IgnoreCase) < 0) return;
            filteredActions.Add(new ActionOption { action = action, soundId = soundId, title = title, detail = detail });
        }

        void RenderActions()
        {
            StopPreview();
            for (int i = 0; i < ActionsPerPage; i++)
            {
                int index = actionPage * ActionsPerPage + i;
                bool exists = index < filteredActions.Count;
                actionButtons[i].gameObject.SetActive(exists);
                if (!exists) continue;
                actionTitles[i].text = filteredActions[index].title;
                actionDetails[i].text = filteredActions[index].detail;
            }
            emptyActions.gameObject.SetActive(filteredActions.Count == 0);
            emptyActions.text = soundsOnly && soundCatalog.Count == 0 ? "Ses kataloğu henüz yüklenmedi." : "Aramana uyan eylem bulunamadı.";
            actionPageLabel.text = (actionPage + 1) + " / " + (LastPage(filteredActions.Count, ActionsPerPage) + 1) + " · " + filteredActions.Count + " eylem";
            previousActions.interactable = actionPage > 0;
            nextActions.interactable = actionPage < LastPage(filteredActions.Count, ActionsPerPage);
            RefreshNavigation(null);
        }

        void PickAction(int slot)
        {
            int index = actionPage * ActionsPerPage + slot;
            if (slot < 0 || slot >= ActionsPerPage || index >= filteredActions.Count) return;
            ActionOption option = filteredActions[index];
            Action<string, string> choice = actionChoice;
            CloseModal();
            if (choice != null) choice(option.action, option.soundId);
        }

        void OpenSoundSettings(string soundId, float seconds, float volume, float start, float end, Action<float, float, float, float> apply)
        {
            CloseModal();
            MarketSound sound = FindSound(soundId);
            if (sound == null) throw new InvalidOperationException("Kesit ayarı için katalogdan ses seç.");
            editingSoundId = soundId;
            soundSettingsChoice = apply;
            soundSettingsTitle.text = SoundLabel(soundId);
            soundDuration.text = FormatFloat(seconds);
            soundVolume.text = FormatFloat(volume);
            SetVolumeView(soundModalVolume, volume, true);
            soundRange.Configure(sound.seconds, start, end);
            RefreshSoundRangeLabels();
            soundSettingsFeedback.text = "Uygula taslağı günceller; kalıcı kayıt için Eylemleri Kaydet.";
            soundSettings.SetActive(true);
            modalShield.SetActive(true);
            baseGroup.interactable = baseGroup.blocksRaycasts = false;
            RefreshNavigation(soundRange.gameObject);
        }

        void RefreshSoundRangeLabels()
        {
            // Dragging never starts/reloads audio. Audition the new selection with Dinle.
            if (previewTrim) StopPreview();
            soundNaturalLength.text = "Doğal uzunluk: " + NaturalDurationLabel(soundRange.NaturalSeconds) + " saniye";
            soundStartLabel.text = "Başlangıç: " + NaturalDurationLabel(soundRange.StartSeconds) + " sn";
            soundEndLabel.text = "Bitiş: " + NaturalDurationLabel(soundRange.EffectiveEnd) + " sn" + (soundRange.EndSeconds == 0 ? " · doğal" : "");
        }

        void PreviewSoundRange()
        {
            float volume;
            if (!ValidTrim(editingSoundId, soundRange.StartSeconds, soundRange.EndSeconds) ||
                !TrySoundFloat(soundVolume.text, out volume) || !ValidVolume(volume))
            {
                soundSettingsFeedback.text = TrimRangeMessage + " " + SoundRangeMessage;
                return;
            }
            StopPreview();
            previewTrimStart = soundRange.StartSeconds;
            previewTrimEnd = soundRange.EndSeconds;
            previewTrim = true;
            ButtonLabel(soundPreviewToggle).text = "Durdur";
        }

        void OpenTestSoundSettings()
        {
            float seconds, volume;
            if (!TrySoundInputs(soundTestSeconds, soundTestVolume, out seconds, out volume)) throw new InvalidOperationException(SoundRangeMessage);
            OpenSoundSettings(testSoundId, seconds, volume, testStartSeconds, testEndSeconds, delegate(float duration, float gain, float start, float end)
            {
                soundTestSeconds.text = FormatFloat(duration); soundTestVolume.text = FormatFloat(gain);
                testStartSeconds = start; testEndSeconds = end; RefreshTestSound();
            });
        }

        void StepSoundField(InputField field, float step, bool duration)
        {
            float value;
            if (!TrySoundFloat(field.text, out value) || (duration ? !ValidDuration(value) : !ValidVolume(value)))
            {
                soundSettingsFeedback.text = SoundRangeMessage;
                return;
            }
            // Round only stepping arithmetic; typed/saved values retain their precision.
            value = (float)Math.Round(Mathf.Clamp(value + step, 0, duration ? 120 : 300), 4);
            if (duration && value > 0 && value < .1f) value = step < 0 ? 0 : .1f;
            field.text = FormatFloat(value);
            soundSettingsFeedback.text = "Uygula taslağı günceller; kalıcı kayıt için Eylemleri Kaydet.";
        }

        void ApplySoundSettings()
        {
            float seconds, volume;
            if (!TrySoundInputs(soundDuration, soundVolume, out seconds, out volume))
            {
                soundSettingsFeedback.text = SoundRangeMessage;
                return;
            }
            float start = soundRange.StartSeconds, end = soundRange.EndSeconds;
            if (!ValidTrim(editingSoundId, start, end)) { soundSettingsFeedback.text = TrimRangeMessage; return; }
            Action<float, float, float, float> apply = soundSettingsChoice;
            CloseModal();
            if (apply != null) apply(seconds, volume, start, end);
            Notify("Ses ayarı taslağa uygulandı. Kalıcı kayıt için Eylemleri Kaydet.");
        }

        void RefreshTestSound()
        {
            StopPreview();
            MarketSound sound = FindSound(testSoundId);
            float volume;
            SetVolumeView(testVolume, TrySoundFloat(soundTestVolume.text, out volume) && ValidVolume(volume) ? volume : 180, sound != null);
            ButtonLabel(selectTestSound).text = sound == null ? "Ses seç ▾" : SoundName(sound) + " ▾";
            testSoundButton.interactable = sound != null;
            testTrimButton.interactable = sound != null;
            testSoundDetail.text = sound != null ? "Doğal: " + NaturalDurationLabel(sound.seconds) + " sn · Kesit: " +
                NaturalDurationLabel(testStartSeconds) + "–" + NaturalDurationLabel(testEndSeconds == 0 ? sound.seconds : testEndSeconds) + " sn" :
                soundCatalog.Count == 0 ? "Ses kataloğu henüz yüklenmedi." : soundCatalog.Count + " ses hazır · denemek için adıyla seç.";
        }

        void TestSelectedSound()
        {
            if (FindSound(testSoundId) == null) throw new InvalidOperationException("Katalogdan denenecek sesi seç.");
            float seconds, volume;
            if (!TrySoundInputs(soundTestSeconds, soundTestVolume, out seconds, out volume)) throw new InvalidOperationException(SoundRangeMessage);
            if (!ValidTrim(testSoundId, testStartSeconds, testEndSeconds)) throw new InvalidOperationException(TrimRangeMessage);
            StopPreview();
            host.TestSound(testSoundId, seconds, volume, testStartSeconds, testEndSeconds);
            Notify("Ses denemesi istendi: " + SoundLabel(testSoundId));
            SetOpen(false);
        }

        void TestHealthAction(string action)
        {
            int amount;
            if (!IsHealthAction(action) || !TryQuantity(healthTestAmount.text, out amount) || amount > MaximumAmount(action))
                throw new InvalidOperationException("Can denemesi: 1–1000 can girin.");
            StopPreview();
            host.TestHealth(action, amount);
            SetOpen(false);
        }

        void TestVisibleRule(int slot)
        {
            if (slot < 0 || slot >= RowsPerPage) return;
            MarketRule source = VisibleRule(slot);
            if (source == null) return;
            if (!KnownAction(source.action)) throw new InvalidOperationException("Denemek için satırın eylemini seçin.");
            int amount;
            int index = rulePage * RowsPerPage + slot;
            if (!TryQuantity(amountDrafts[index], out amount) || amount > MaximumAmount(source.action))
            {
                RefreshNavigation(rows[slot].amount.gameObject);
                throw new InvalidOperationException("Satır denemesi: 1–" + MaximumAmount(source.action) + " " + Unit(source.action) + " girin.");
            }
            if (!ValidDuration(source.durationSeconds) || !ValidVolume(source.volumePercent))
                throw new InvalidOperationException(SoundRangeMessage);
            if (HasSound(source.action, source.soundId) && FindSound(source.soundId) == null)
                throw new InvalidOperationException("Denenecek sesi katalogdan yeniden seçin.");
            if (HasSound(source.action, source.soundId) && !ValidTrim(source.soundId, source.startSeconds, source.endSeconds))
                throw new InvalidOperationException(TrimRangeMessage);
            // Gift selection and saving are deliberately independent of this audition.
            MarketRule test = new MarketRule
            {
                giftId = source.giftId, action = source.action, amount = amount, soundId = source.soundId,
                durationSeconds = source.durationSeconds, volumePercent = source.volumePercent,
                startSeconds = source.startSeconds, endSeconds = source.endSeconds
            };
            StopPreview();
            host.TestRule(test);
            Notify("Deneme istendi: " + ActionLabel(test.action, test.soundId).Replace(" ▾", "") + " · " + amount + " " + Unit(test.action));
            SetOpen(false);
        }

        void OpenGifts(int index)
        {
            CloseModal();
            editingGift = index;
            RefreshCatalog();
            actionPicker.SetActive(false);
            picker.SetActive(true);
            modalShield.SetActive(true);
            baseGroup.interactable = baseGroup.blocksRaycasts = false;
            binding = true;
            search.text = "";
            binding = false;
            FilterGifts();
            RefreshNavigation(search.gameObject);
        }

        void CloseModal()
        {
            StopPreview();
            actionChoice = null;
            soundSettingsChoice = null;
            if (picker != null) picker.SetActive(false);
            if (actionPicker != null) actionPicker.SetActive(false);
            if (soundSettings != null) soundSettings.SetActive(false);
            if (roundSettings != null) roundSettings.SetActive(false);
            if (modalShield != null) modalShield.SetActive(false);
            if (baseGroup != null) baseGroup.interactable = baseGroup.blocksRaycasts = true;
            RefreshNavigation(null);
        }

        void PickGift(int slot)
        {
            int index = giftPage * GiftsPerPage + slot;
            if (editingGift < 0 || editingGift >= draft.rules.Count || index >= filtered.Count) return;
            draft.rules[editingGift].giftId = filtered[index].id;
            CloseModal();
            RenderRows();
        }

        void RefreshCatalog()
        {
            catalog.Clear();
            failedIcons.Clear();
            try
            {
                IList<MarketGift> source = host.Gifts;
                HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);
                if (source != null) foreach (MarketGift gift in source)
                {
                    if (gift == null || string.IsNullOrWhiteSpace(gift.id) || !seen.Add(gift.id)) continue;
                    catalog.Add(new MarketGift { id = gift.id, name = gift.name, coins = gift.coins, iconPath = gift.iconPath });
                }
            }
            catch (Exception error) { Notify("Hediye kataloğu okunamadı: " + error.Message); }
            RefreshSounds();
        }

        void RefreshSounds()
        {
            soundCatalog.Clear();
            try
            {
                IList<MarketSound> source = host.Sounds;
                HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);
                if (source != null) foreach (MarketSound sound in source)
                {
                    if (sound == null || string.IsNullOrWhiteSpace(sound.id) || !seen.Add(sound.id)) continue;
                    soundCatalog.Add(new MarketSound { id = sound.id, title = sound.title, file = sound.file, assetSha256 = sound.assetSha256, seconds = sound.seconds });
                }
            }
            catch (Exception error) { Notify("Ses kataloğu okunamadı: " + error.Message); }
        }

        void FilterGifts()
        {
            string query = search.text.Trim();
            filtered.Clear();
            CompareInfo comparer = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;
            foreach (MarketGift gift in catalog)
                if (query.Length == 0 || comparer.IndexOf(gift.name ?? "", query, CompareOptions.IgnoreCase) >= 0 ||
                    gift.id.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0 || gift.coins.ToString(CultureInfo.InvariantCulture) == query)
                    filtered.Add(gift);
            giftPage = 0;
            RenderGifts();
        }

        void RenderGifts()
        {
            for (int i = 0; i < GiftsPerPage; i++)
            {
                int index = giftPage * GiftsPerPage + i;
                GiftView card = cards[i];
                bool exists = index < filtered.Count;
                card.root.SetActive(exists);
                if (!exists) { card.icon.texture = null; continue; }
                MarketGift gift = filtered[index];
                card.name.text = GiftName(gift);
                card.coins.text = gift.coins + " coin";
                SetIcon(card.icon, card.missingIcon, gift);
            }
            emptyGifts.gameObject.SetActive(filtered.Count == 0);
            emptyGifts.text = catalog.Count == 0 ? "Yerel hediye kataloğu henüz yok.\nKatalog geldiğinde gerçek hediyeler burada listelenir." : "Aramana uyan hediye bulunamadı.";
            giftPageLabel.text = (giftPage + 1) + " / " + (LastPage(filtered.Count, GiftsPerPage) + 1) + "  ·  " + filtered.Count + " hediye";
            previousGifts.interactable = giftPage > 0;
            nextGifts.interactable = giftPage < LastPage(filtered.Count, GiftsPerPage);
            TrimIcons();
            RefreshNavigation(null);
        }

        void Connect()
        {
            string name = AccountName(account.text, false);
            host.Connect(name);
            Notify("Bağlantı isteği gönderildi.");
            RefreshStatus();
        }

        void Save()
        {
            if (draft.schema != 1) throw new InvalidOperationException("Ayar sürümü desteklenmiyor; mevcut kayıt korunuyor.");
            MarketSettings candidate = CopySettings(draft);
            if (!ValidRoundSettings(candidate.escapeSeconds, candidate.winGoal))
            {
                ShowTab(0);
                OpenRoundSettings();
                roundSettingsFeedback.text = RoundRangeMessage;
                throw new InvalidOperationException(RoundRangeMessage);
            }
            candidate.account = AccountName(account.text, true);
            HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < candidate.rules.Count; i++)
            {
                MarketRule rule = candidate.rules[i];
                string error = null;
                if (FindGift(rule.giftId) == null) error = (i + 1) + ". satırın hediyesini seçin.";
                else if (!seen.Add(rule.giftId)) error = "Aynı hediye iki satırda olamaz: " + GiftName(FindGift(rule.giftId));
                else if (!KnownAction(rule.action)) error = (i + 1) + ". satırın eylemini seçin.";
                else if (!TryQuantity(amountDrafts[i], out rule.amount) || rule.amount > MaximumAmount(rule.action)) error = (i + 1) + ". satır: 1–" + MaximumAmount(rule.action) + " " + Unit(rule.action) + " girin.";
                else if (!ValidDuration(rule.durationSeconds) || !ValidVolume(rule.volumePercent)) error = (i + 1) + ". satır: " + SoundRangeMessage;
                else if (HasSound(rule.action, rule.soundId) && FindSound(rule.soundId) == null) error = (i + 1) + ". satırın sesini katalogdan yeniden seçin.";
                else if (HasSound(rule.action, rule.soundId) && !ValidTrim(rule.soundId, rule.startSeconds, rule.endSeconds)) error = (i + 1) + ". satır: " + TrimRangeMessage;
                if (error != null)
                {
                    ShowTab(0);
                    rulePage = i / RowsPerPage;
                    RenderRows();
                    RefreshNavigation(rows[i % RowsPerPage].amount.gameObject);
                    throw new InvalidOperationException(error);
                }
            }
            for (int i = 0; i < 2; i++)
            {
                MarketEngagement item = i == 0 ? candidate.like : candidate.follow;
                if (!KnownAction(item.action) || !TryQuantity(engagementAmounts[i].text, out item.amount) || item.amount > MaximumAmount(item.action))
                {
                    ShowTab(1);
                    RefreshNavigation(engagementAmounts[i].gameObject);
                    throw new InvalidOperationException((i == 0 ? "Beğeni" : "Takip") + ": 1–" + MaximumAmount(item.action) + " " + Unit(item.action) + " girin.");
                }
                if (!ValidDuration(item.durationSeconds) || !ValidVolume(item.volumePercent) ||
                    (HasSound(item.action, item.soundId) && (FindSound(item.soundId) == null || !ValidTrim(item.soundId, item.startSeconds, item.endSeconds))))
                {
                    ShowTab(1);
                    RefreshNavigation(engagementActions[i].gameObject);
                    throw new InvalidOperationException((i == 0 ? "Beğeni" : "Takip") + ": katalogdan ses seçin. " + SoundRangeMessage);
                }
            }
            if (!TryQuantity(likeThreshold.text, out candidate.like.threshold))
            {
                ShowTab(1);
                RefreshNavigation(likeThreshold.gameObject);
                throw new InvalidOperationException("Beğeni eşiği pozitif tam sayı olmalı.");
            }
            // Give the host its own snapshot: neither edits nor tests mutate Settings.
            host.SaveSettings(CopySettings(candidate));
            draft = candidate;
            Notify("Eylemler kaydedildi.");
        }

        void RefreshStatus()
        {
            try
            {
                if (userSoundStatus != null) userSoundStatus.text = host.SoundImportStatus ?? "";
                if(playButton!=null)ButtonLabel(playButton).text=host.CanStart?"Oyuna Başla":"Oyuna Dön";
                var owner=MarketPlugin.Instance;long wins=owner==null||owner.Survival==null?0:owner.Survival.Wins;
                int goal=host.Settings.winGoal;
                if(continuityButton!=null)ButtonLabel(continuityButton).text="Hediye devamlılığı: "+(host.Settings.giftContinuity?"AÇIK":"KAPALI");
                if(winSummaryButton!=null)ButtonLabel(winSummaryButton).text="WIN  "+wins.ToString(CultureInfo.InvariantCulture)+" / "+goal.ToString(CultureInfo.InvariantCulture)+"  ·  AYARLAR";
                if(roundWinSummary!=null)roundWinSummary.text="Mevcut WIN: "+wins+"     Hedef: "+goal+"     Kalan: "+Math.Max(0,goal-wins);
                string connection = host.ConnectionStatus;
                string game = host.GameStatus;
                status.text = "B · " + (string.IsNullOrWhiteSpace(connection) ? "Bağlantı durumu alınamadı" : connection) +
                    " · " + (string.IsNullOrWhiteSpace(game) ? "Oyun durumu alınamadı" : game);
            }
            catch (Exception error) { status.text = "B · Durum okunamadı: " + error.Message; }
        }

        void Notify(string message) { if (feedback != null) feedback.text = message; }
        MarketRule VisibleRule(int slot)
        {
            int index = rulePage * RowsPerPage + slot;
            return index >= 0 && index < draft.rules.Count ? draft.rules[index] : null;
        }

        void BindPreview(GameObject area, Func<string> soundId, Func<float> volume, Func<Vector2> range = null)
        {
            Image hit = area.GetComponent<Image>();
            if (hit == null) { hit = area.AddComponent<Image>(); hit.color = Color.clear; }
            hit.raycastTarget = true; // Includes the gap between button and slider.
            MarketMenuHover hover = area.AddComponent<MarketMenuHover>();
            hover.menu = this;
            hover.soundId = soundId;
            hover.volumePercent = volume;
            if (range != null) hoverRanges.Add(hover, range);
        }

        internal void BeginSoundHover(MarketMenuHover hover)
        {
            if (Time.frameCount <= previewBlockedFrame || !CanPreview(hover)) return;
            previewHover = hover;
        }

        internal void EndSoundHover(MarketMenuHover hover)
        {
            if (previewHover == hover) previewHover = null;
        }

        bool CanPreview(MarketMenuHover hover)
        {
            if (!IsOpen || !isActiveAndEnabled || !Application.isFocused || hover == null || !hover.isActiveAndEnabled || !hover.hovered) return false;
            if (actionPicker.activeSelf) return hover.transform.IsChildOf(actionPicker.transform);
            if (picker.activeSelf || soundSettings.activeSelf || roundSettings.activeSelf || !baseGroup.interactable) return false;
            return hover.transform.IsChildOf(giftsPane.transform) || hover.transform.IsChildOf(engagementPane.transform) || hover.transform.IsChildOf(testPane.transform);
        }

        void UpdateSoundPreview()
        {
            // Resolve all pointer enter/exit and slider events once after UI updates.
            // A late exit from an old area cannot stop the newly hovered area.
            if (!previewTrim && previewHover == null) { if (previewPlaying) StopPreview(); return; }
            if (Time.frameCount <= previewBlockedFrame) return;
            if (previewTrim ? !IsOpen || !Application.isFocused || !soundSettings.activeSelf : !CanPreview(previewHover)) { StopPreview(); return; }
            try
            {
                string id = previewTrim ? editingSoundId : previewHover.soundId();
                float volume;
                if (previewTrim) { if (!TrySoundFloat(soundVolume.text, out volume)) { StopPreview(); return; } }
                else volume = previewHover.volumePercent();
                Func<Vector2> getRange;
                Vector2 range = previewTrim ? new Vector2(previewTrimStart, previewTrimEnd) :
                    hoverRanges.TryGetValue(previewHover, out getRange) ? getRange() : Vector2.zero;
                if (FindSound(id) == null || !ValidVolume(volume) || !ValidTrim(id, range.x, range.y)) { StopPreview(); return; }
                if (previewPlaying && previewSoundId == id && previewVolume == volume && previewStartSeconds == range.x && previewEndSeconds == range.y) return;
                if (previewPlaying && previewSoundId != id) { host.StopSoundPreview(); previewPlaying = false; }
                previewPlaying = true; // A failed start also gets explicit cleanup.
                host.PreviewSound(id, volume, range.x, range.y);
                previewSoundId = id;
                previewVolume = volume;
                previewStartSeconds = range.x; previewEndSeconds = range.y;
            }
            catch (Exception error)
            {
                StopPreview();
                Notify("Ses önizlemesi açılamadı: " + error.Message);
                Debug.LogWarning("TikMnG Market preview: " + error.Message);
            }
        }

        void StopPreview()
        {
            bool stop = previewPlaying;
            previewPlaying = false;
            previewTrim = false;
            if (soundPreviewToggle != null) ButtonLabel(soundPreviewToggle).text = "Oynat";
            previewHover = null;
            previewSoundId = "";
            previewBlockedFrame = Time.frameCount;
            if (!stop || host == null) return;
            try { host.StopSoundPreview(); }
            catch (Exception error) { Debug.LogWarning("TikMnG Market preview stop: " + error.Message); }
        }

        MarketEngagement Engagement(int slot) { return slot == 0 ? draft.like : draft.follow; }
        MarketGift FindGift(string id) { return catalog.Find(delegate(MarketGift gift) { return gift.id == id; }); }
        MarketSound FindSound(string id) { return soundCatalog.Find(delegate(MarketSound sound) { return sound.id == id; }); }
        static string GiftName(MarketGift gift) { return string.IsNullOrWhiteSpace(gift.name) ? gift.id : gift.name; }
        static string SoundName(MarketSound sound) { return string.IsNullOrWhiteSpace(sound.title) ? sound.id : sound.title; }
        static bool IsHealthAction(string action) { return action == HealthAddAction || action == HealthRemoveAction; }
        static bool IsStageAction(string action){return action==StageUpAction||action==StageDownAction;}
        static bool KnownAction(string action) { return action == NoiseAction || action == JumpscareAction || action == ReverseAction || IsHealthAction(action)||IsStageAction(action); }
        static int MaximumAmount(string action) { return action == ReverseAction ? 3600 : 1000; }
        static string Unit(string action) { return action == ReverseAction ? "saniye" : IsHealthAction(action) ? "can" : IsStageAction(action)?"etap":"kez"; }
        string Detail(string action, string sound, float seconds, float volume, float start = 0, float end = 0)
        {
            if (HasSound(action, sound) && (start != 0 || end != 0))
            {
                MarketSound clip = FindSound(sound);
                return NaturalDurationLabel(start) + "–" + (end == 0 ? clip == null ? "son" : NaturalDurationLabel(clip.seconds) : NaturalDurationLabel(end)) +
                    " sn · " + VolumeLabel(volume) + (seconds == 0 ? "" : " · tekrar " + NaturalDurationLabel(seconds) + " sn");
            }
            return IsStageAction(action)?"1–1000 etap · 1–10 sınırında · WIN değişmez":action == ReverseAction ? "1–3600 saniye · süreye eklenir" : action == HealthAddAction ? "1–1000 can · anında eklenir" :
                action == HealthRemoveAction ? "1–1000 can · anında azaltılır" : action == JumpscareAction ? "Anlık görsel etki · ses %300" :
                HasSound(action, sound) ? (seconds == 0 ? "Doğal süre" : FormatFloat(seconds) + " saniye") + " · %" + FormatFloat(volume) : "Yerel oyun gürültüsü";
        }
        string ActionLabel(string action, string sound)
        {
            return action == NoiseAction ? SoundLabel(sound) + " ▾" : action == JumpscareAction ? "Jumpscare ▾" : action == ReverseAction ? "Ters Fare ▾" :
                action == HealthAddAction ? "Can artır ▾" : action == HealthRemoveAction ? "Can azalt ▾" :action==StageUpAction?"Etap artır ▾":action==StageDownAction?"Etap azalt ▾": "Eylem seç ▾";
        }
        string SoundLabel(string id)
        {
            if (string.IsNullOrWhiteSpace(id)) return "Yerel Gürültü";
            MarketSound sound = FindSound(id);
            return sound == null ? "Katalogda yok: " + id : SoundName(sound);
        }
        static bool HasSound(string action, string id) { return action == NoiseAction && !string.IsNullOrWhiteSpace(id); }
        bool ValidTrim(string soundId, float start, float end)
        {
            MarketSound sound = FindSound(soundId);
            return sound != null && ValidSoundRange(start, end, sound.seconds);
        }
        static bool ValidSoundRange(float start, float end, float natural)
        {
            return !float.IsNaN(start) && !float.IsInfinity(start) && !float.IsNaN(end) && !float.IsInfinity(end) &&
                !float.IsNaN(natural) && !float.IsInfinity(natural) && natural > 0 && start >= 0 && end >= 0 &&
                start < (end == 0 ? natural : end) && (end == 0 || end <= natural);
        }
        static string FormatFloat(float value) { return value.ToString("R", CultureInfo.GetCultureInfo("tr-TR")); }
        static bool ValidDuration(float value) { return value == 0 || (!float.IsNaN(value) && !float.IsInfinity(value) && value >= .1f && value <= 120); }
        static bool ValidVolume(float value) { return !float.IsNaN(value) && !float.IsInfinity(value) && value >= 0 && value <= 300; }
        static bool TrySoundFloat(string input, out float value)
        {
            string text = (input ?? "").Trim();
            NumberStyles style = NumberStyles.Float; // Decimal comma/dot, without thousands separators.
            bool parsed = float.TryParse(text, style, CultureInfo.GetCultureInfo("tr-TR"), out value) ||
                float.TryParse(text, style, CultureInfo.InvariantCulture, out value);
            return parsed && !float.IsNaN(value) && !float.IsInfinity(value);
        }
        static bool TrySoundInputs(InputField secondsInput, InputField volumeInput, out float seconds, out float volume)
        {
            seconds = volume = 0;
            return TrySoundFloat(secondsInput.text, out seconds) && ValidDuration(seconds) &&
                TrySoundFloat(volumeInput.text, out volume) && ValidVolume(volume);
        }
        static int LastPage(int count, int size) { return Math.Max(0, (count - 1) / size); }

        static string AccountName(string input, bool allowEmpty)
        {
            string value = (input ?? "").Trim();
            if (value.StartsWith("@", StringComparison.Ordinal)) value = value.Substring(1);
            if (allowEmpty && value.Length == 0) return "";
            if (!Regex.IsMatch(value, @"^[A-Za-z0-9_.]{2,32}$"))
                throw new InvalidOperationException("Yayın hesabına 2–32 karakterli kullanıcı adını yaz. Harf, rakam, nokta veya alt çizgi kullan.");
            return value.ToLowerInvariant();
        }

        static bool TryQuantity(string input, out int value)
        {
            string digits = (input ?? "").Trim();
            if (Regex.IsMatch(digits, @"^[0-9]{1,3}(?:\.[0-9]{3})+$")) digits = digits.Replace(".", "");
            return int.TryParse(digits, NumberStyles.None, CultureInfo.InvariantCulture, out value) && value > 0;
        }

        static MarketSettings CopySettings(MarketSettings source)
        {
            if (source == null) return new MarketSettings();
            MarketSettings copy = new MarketSettings { schema = source.schema, account = source.account ?? "", escapeSeconds = source.escapeSeconds,
                winGoal = source.winGoal, stagedDifficulty=source.stagedDifficulty,giftContinuity=source.giftContinuity, like = CopyEngagement(source.like), follow = CopyEngagement(source.follow) };
            if (source.rules != null) foreach (MarketRule rule in source.rules)
                copy.rules.Add(rule == null ? new MarketRule() : new MarketRule { giftId = rule.giftId, action = rule.action, amount = rule.amount, soundId = rule.soundId,
                    durationSeconds = rule.durationSeconds, volumePercent = rule.volumePercent, startSeconds = rule.startSeconds, endSeconds = rule.endSeconds });
            return copy;
        }

        static MarketEngagement CopyEngagement(MarketEngagement source)
        {
            return source == null ? new MarketEngagement() : new MarketEngagement
            {
                enabled = source.enabled, threshold = source.threshold, action = source.action, amount = source.amount, soundId = source.soundId,
                durationSeconds = source.durationSeconds, volumePercent = source.volumePercent, startSeconds = source.startSeconds, endSeconds = source.endSeconds
            };
        }

        // Existing new-Input UI systems are reused. A legacy/missing system is
        // replaced only while the menu is open, then restored with its selection.
        void AcquireEventSystem()
        {
            if (activeEventSystem != null && activeEventSystem.isActiveAndEnabled) return;
            EventSystem current = EventSystem.current;
            previousEventSystem = current;
            previousEventSystemEnabled = current != null && current.enabled;
            previousSelection = current != null ? current.currentSelectedGameObject : null;
            InputSystemUIInputModule input = current != null ? current.GetComponent<InputSystemUIInputModule>() : null;
            if (input != null && input.isActiveAndEnabled && input.actionsAsset != null)
            {
                activeEventSystem = current;
                usingOwnedEventSystem = false;
                return;
            }
            if (ownedEventObject == null)
            {
                ownedEventObject = new GameObject("TikMnG Market Menu EventSystem");
                ownedEventObject.SetActive(false);
                ownedEventObject.transform.SetParent(transform, false);
                ownedEventObject.AddComponent<EventSystem>();
                InputSystemUIInputModule module = ownedEventObject.AddComponent<InputSystemUIInputModule>();
                module.AssignDefaultActions();
            }
            if (current != null) current.enabled = false;
            ownedEventObject.SetActive(true);
            activeEventSystem = ownedEventObject.GetComponent<EventSystem>();
            EventSystem.current = activeEventSystem;
            usingOwnedEventSystem = true;
        }

        void ReleaseEventSystem()
        {
            if (activeEventSystem == null && !usingOwnedEventSystem) return;
            if (activeEventSystem != null) activeEventSystem.SetSelectedGameObject(null);
            if (usingOwnedEventSystem && ownedEventObject != null) ownedEventObject.SetActive(false);
            if (previousEventSystem != null)
            {
                if (usingOwnedEventSystem) previousEventSystem.enabled = previousEventSystemEnabled;
                if (previousEventSystem.isActiveAndEnabled)
                {
                    EventSystem.current = previousEventSystem;
                    if (previousSelection != null && previousSelection.activeInHierarchy) previousEventSystem.SetSelectedGameObject(previousSelection);
                }
            }
            previousEventSystem = activeEventSystem = null;
            previousSelection = null;
            usingOwnedEventSystem = false;
        }

        bool EditingText()
        {
            if (!IsOpen || activeEventSystem == null) return false;
            GameObject selected = activeEventSystem.currentSelectedGameObject;
            InputField field = selected == null ? null : selected.GetComponentInParent<InputField>();
            return field != null && field.isFocused;
        }

        void RefreshNavigation(GameObject preferred)
        {
            if (!IsOpen || activeEventSystem == null || panel == null) return;
            Transform scope = picker != null && picker.activeSelf ? picker.transform : actionPicker != null && actionPicker.activeSelf ? actionPicker.transform :
                soundSettings != null && soundSettings.activeSelf ? soundSettings.transform :
                roundSettings != null && roundSettings.activeSelf ? roundSettings.transform : panel;
            navigation.Clear();
            foreach (Selectable item in scope.GetComponentsInChildren<Selectable>(false))
                if (item.isActiveAndEnabled && item.IsInteractable()) navigation.Add(item);
            for (int i = 0; i < navigation.Count; i++)
            {
                Navigation links = new Navigation();
                links.mode = Navigation.Mode.Explicit;
                links.selectOnUp = links.selectOnLeft = navigation[(i + navigation.Count - 1) % navigation.Count];
                links.selectOnDown = links.selectOnRight = navigation[(i + 1) % navigation.Count];
                if (navigation[i] is Slider || navigation[i] is MarketSoundRange) links.selectOnLeft = links.selectOnRight = null;
                navigation[i].navigation = links;
            }
            GameObject selected = activeEventSystem.currentSelectedGameObject;
            if (preferred != null) activeEventSystem.SetSelectedGameObject(preferred);
            else if (navigation.Count > 0 && !navigation.Exists(delegate(Selectable item) { return item.gameObject == selected; }))
                activeEventSystem.SetSelectedGameObject(navigation[0].gameObject);
        }

        void MoveFocus(int direction)
        {
            if (activeEventSystem == null || navigation.Count == 0) return;
            GameObject selected = activeEventSystem.currentSelectedGameObject;
            int index = navigation.FindIndex(delegate(Selectable item) { return item.gameObject == selected; });
            index = (index + direction + navigation.Count) % navigation.Count;
            activeEventSystem.SetSelectedGameObject(navigation[index].gameObject);
        }

        void FitScreen()
        {
            if (Screen.width == lastWidth && Screen.height == lastHeight) return;
            lastWidth = Screen.width;
            lastHeight = Screen.height;
            // Carrot's native UI uses a 1.5 scale. Shrink uniformly for compact windows.
            scaler.scaleFactor = Mathf.Max(.1f, Mathf.Min(1.5f, Mathf.Min((lastWidth - 16f) / 900f, (lastHeight - 16f) / 680f)));
        }

        static void SetMenuCursor() { Cursor.lockState = CursorLockMode.None; Cursor.visible = true; }
        void RestoreCursor()
        {
            if (!cursorCaptured) return;
            Cursor.lockState = previousCursorLock;
            Cursor.visible = previousCursorVisible;
            cursorCaptured = false;
        }

        void SetIcon(RawImage image, Text missing, MarketGift gift)
        {
            Texture2D texture = gift == null ? null : LoadIcon(gift.iconPath);
            image.texture = texture;
            image.enabled = texture != null;
            missing.gameObject.SetActive(texture == null && gift != null);
            if (texture != null)
            {
                // Fit without stretching non-square catalog images.
                RectTransform rect = (RectTransform)image.transform;
                float side = image.transform.parent.GetComponent<RectTransform>().sizeDelta.y > 50 ? 46 : 36;
                float fit = side / Mathf.Max(texture.width, texture.height);
                rect.sizeDelta = new Vector2(texture.width * fit, texture.height * fit);
                rect.anchoredPosition = new Vector2(side == 46 ? 76 : 4, side == 46 ? -2 : -1) + new Vector2((side - rect.sizeDelta.x) / 2, -(side - rect.sizeDelta.y) / 2);
            }
        }

        Texture2D LoadIcon(string relative)
        {
            if (string.IsNullOrWhiteSpace(relative) || relative.Length > 1024 || failedIcons.Contains(relative)) return null;
            Texture2D texture = null;
            try
            {
                string fullPath = SafeIconPath(relative);
                if (icons.TryGetValue(fullPath, out texture)) return texture;
                byte[] data;
                using (FileStream stream = File.OpenRead(fullPath))
                {
                    if (stream.Length < 33 || stream.Length > MaximumIconBytes) throw new IOException("PNG boyutu geçersiz.");
                    data = new byte[(int)stream.Length];
                    int offset = 0;
                    while (offset < data.Length)
                    {
                        int count = stream.Read(data, offset, data.Length - offset);
                        if (count == 0) throw new EndOfStreamException();
                        offset += count;
                    }
                }
                byte[] signature = { 137, 80, 78, 71, 13, 10, 26, 10 };
                for (int i = 0; i < signature.Length; i++) if (data[i] != signature[i]) throw new IOException("PNG imzası geçersiz.");
                if (data[12] != 73 || data[13] != 72 || data[14] != 68 || data[15] != 82) throw new IOException("PNG başlığı geçersiz.");
                uint width = BigEndian(data, 16), height = BigEndian(data, 20);
                if (width == 0 || height == 0 || width > MaximumIconSide || height > MaximumIconSide) throw new IOException("PNG ölçüsü geçersiz.");
                texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
                if (!ImageConversion.LoadImage(texture, data, true)) throw new IOException("PNG çözümlenemedi.");
                texture.name = "Market gift icon";
                texture.wrapMode = TextureWrapMode.Clamp;
                icons.Add(fullPath, texture);
                return texture;
            }
            catch (Exception error)
            {
                if (texture != null) Destroy(texture);
                failedIcons.Add(relative);
                Debug.LogWarning("TikMnG Market: hediye görseli yüklenemedi: " + error.Message);
                return null;
            }
        }

        string SafeIconPath(string relative)
        {
            if (Path.IsPathRooted(relative) || relative.IndexOf(':') >= 0 || !string.Equals(Path.GetExtension(relative), ".png", StringComparison.OrdinalIgnoreCase))
                throw new IOException("Yalnız mod klasörü içindeki göreli PNG yolları kullanılabilir.");
            string normalized = relative.Replace('\\', Path.DirectorySeparatorChar).Replace('/', Path.DirectorySeparatorChar);
            string full = Path.GetFullPath(Path.Combine(assetRoot, normalized));
            string prefix = assetRoot.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) throw new IOException("Görsel yolu mod klasörü dışında.");
            string walk = assetRoot;
            foreach (string part in full.Substring(prefix.Length).Split(Path.DirectorySeparatorChar))
            {
                walk = Path.Combine(walk, part);
                if ((File.GetAttributes(walk) & FileAttributes.ReparsePoint) != 0) throw new IOException("Bağlantılı görsel yolları kullanılamaz.");
            }
            return full;
        }

        static uint BigEndian(byte[] data, int at)
        {
            return ((uint)data[at] << 24) | ((uint)data[at + 1] << 16) | ((uint)data[at + 2] << 8) | data[at + 3];
        }

        void TrimIcons()
        {
            if (icons.Count <= IconCacheLimit) return;
            HashSet<Texture> visible = new HashSet<Texture>();
            foreach (RuleView row in rows) if (row != null && row.root.activeSelf) visible.Add(row.icon.texture);
            foreach (GiftView card in cards) if (card != null && card.root.activeSelf) visible.Add(card.icon.texture);
            List<string> remove = new List<string>();
            foreach (KeyValuePair<string, Texture2D> entry in icons)
                if (!visible.Contains(entry.Value) && icons.Count - remove.Count > IconCacheLimit) remove.Add(entry.Key);
            foreach (string key in remove) { Destroy(icons[key]); icons.Remove(key); }
        }

        RectTransform Rect(Transform parent, string name, float x, float y, float width, float height)
        {
            RectTransform rect = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
            rect.SetParent(parent, false);
            rect.anchorMin = rect.anchorMax = rect.pivot = new Vector2(0, 1);
            rect.anchoredPosition = new Vector2(x, -y);
            rect.sizeDelta = new Vector2(width, height);
            return rect;
        }

        RectTransform Box(Transform parent, string name, float x, float y, float width, float height, Color color)
        {
            RectTransform rect = Rect(parent, name, x, y, width, height);
            Image image = rect.gameObject.AddComponent<Image>();
            image.sprite = panelSprite;
            image.type = Image.Type.Sliced;
            image.color = color;
            image.raycastTarget = false;
            return rect;
        }

        Text Label(Transform parent, string text, float x, float y, float width, float height, int size)
        {
            Text label = Rect(parent, "Label", x, y, width, height).gameObject.AddComponent<Text>();
            label.font = font;
            label.text = text;
            label.fontSize = size;
            label.color = Cream;
            label.alignment = TextAnchor.MiddleCenter;
            label.horizontalOverflow = HorizontalWrapMode.Wrap;
            label.verticalOverflow = VerticalWrapMode.Truncate;
            label.supportRichText = false; // Account/catalog/host strings are plain text.
            label.raycastTarget = false;
            return label;
        }

        Button MakeButton(Transform parent, string text, float x, float y, float width, Action click)
        {
            RectTransform rect = Box(parent, text.Length == 0 ? "Button" : text, x, y, width, 38, Purple);
            Image image = rect.GetComponent<Image>();
            image.sprite = buttonSprite;
            image.raycastTarget = true;
            Button button = rect.gameObject.AddComponent<Button>();
            button.targetGraphic = image;
            ColorBlock colors = button.colors;
            colors.normalColor = Color.white;
            colors.highlightedColor = new Color(1.12f, 1.12f, 1.12f, 1);
            colors.selectedColor = new Color(1.08f, 1.08f, 1.08f, 1);
            colors.pressedColor = new Color(.8f, .8f, .8f, 1);
            colors.disabledColor = new Color(.6f, .6f, .6f, .6f);
            colors.fadeDuration = .08f;
            button.colors = colors;
            Text label = Label(rect, text, 0, 0, width, 38, width < 130 ? 14 : 17);
            label.horizontalOverflow = HorizontalWrapMode.Overflow;
            button.onClick.AddListener(delegate
            {
                try { if (click != null) click(); }
                catch (Exception error) { Notify(error.Message); Debug.LogWarning("TikMnG Market menu: " + error.Message); }
            });
            Navigation links = new Navigation();
            links.mode = Navigation.Mode.None;
            button.navigation = links;
            return button;
        }

        static Text ButtonLabel(Button button) { return button.GetComponentInChildren<Text>(); }

        VolumeView MakeVolumeSlider(Transform parent, string name, float x, float y, float width, Action<float> change)
        {
            VolumeView view = new VolumeView();
            RectTransform group = Rect(parent, name, x, y, width, 22);
            view.root = group.gameObject;
            float railWidth = width - 58;
            RectTransform rail = Rect(group, "Volume slider", 0, 0, railWidth, 22);
            Image hit = rail.gameObject.AddComponent<Image>();
            hit.color = Color.clear;
            hit.raycastTarget = true;
            Box(rail, "Track", 0, 9, railWidth, 4, InputColor);
            RectTransform fillArea = Rect(rail, "Fill area", 6, 9, railWidth - 12, 4);
            RectTransform fill = Box(fillArea, "Fill", 0, 0, 0, 0, Orange);
            fill.anchorMin = Vector2.zero;
            fill.anchorMax = Vector2.one;
            fill.sizeDelta = fill.anchoredPosition = Vector2.zero;
            RectTransform handleArea = Rect(rail, "Handle area", 6, 0, railWidth - 12, 22);
            RectTransform handle = Box(handleArea, "Handle", 0, 0, 12, -6, Cream);
            handle.pivot = new Vector2(.5f, .5f);
            handle.anchoredPosition = Vector2.zero;
            Slider slider = rail.gameObject.AddComponent<Slider>();
            view.slider = slider;
            slider.direction = Slider.Direction.LeftToRight;
            slider.minValue = 0;
            slider.maxValue = 300;
            slider.wholeNumbers = false;
            slider.fillRect = fill;
            slider.handleRect = handle;
            slider.targetGraphic = handle.GetComponent<Image>();
            slider.SetValueWithoutNotify(180);
            view.value = Label(group, "%180", railWidth + 4, 0, 54, 22, 12);
            view.value.color = Yellow;
            Navigation links = new Navigation();
            links.mode = Navigation.Mode.None;
            slider.navigation = links;
            slider.onValueChanged.AddListener(delegate(float value)
            {
                // Compact display and 0.1-percent dragging; modal text retains exact values.
                value = (float)Math.Round(value, 1);
                slider.SetValueWithoutNotify(value);
                view.value.text = VolumeLabel(value);
                if (change != null) change(value);
            });
            return view;
        }

        static string VolumeLabel(float value) { return "%" + value.ToString("0.#", CultureInfo.GetCultureInfo("tr-TR")); }
        static string NaturalDurationLabel(float value) { return value.ToString("0.##", CultureInfo.GetCultureInfo("tr-TR")); }

        static void SetVolumeView(VolumeView view, float volume, bool visible)
        {
            view.root.SetActive(visible);
            view.slider.SetValueWithoutNotify(ValidVolume(volume) ? volume : 0);
            view.value.text = VolumeLabel(volume);
        }

        InputField Input(Transform parent, string value, float x, float y, float width, bool number)
        {
            RectTransform rect = Rect(parent, "Input", x, y, width, 35);
            Image background = rect.gameObject.AddComponent<Image>();
            background.sprite = buttonSprite;
            background.type = Image.Type.Sliced;
            background.color = InputColor;
            InputField input = rect.gameObject.AddComponent<InputField>();
            input.targetGraphic = background;
            Text text = Label(rect, "", 8, 0, width - 16, 35, 17);
            text.alignment = TextAnchor.MiddleLeft;
            text.horizontalOverflow = HorizontalWrapMode.Overflow;
            text.color = new Color(1, .96f, .86f, 1);
            input.textComponent = text;
            input.lineType = InputField.LineType.SingleLine;
            input.characterLimit = number ? 16 : 100;
            input.contentType = InputField.ContentType.Standard;
            input.text = value;
            input.selectionColor = new Color(.96f, .48f, .12f, .45f);
            input.customCaretColor = true;
            input.caretColor = Cream;
            Navigation links = new Navigation();
            links.mode = Navigation.Mode.None;
            input.navigation = links;
            return input;
        }

        RawImage RawIcon(Transform parent, float x, float y, float width, float height)
        {
            RawImage image = Rect(parent, "Gift icon", x, y, width, height).gameObject.AddComponent<RawImage>();
            image.raycastTarget = false;
            return image;
        }

        static Sprite RoundedSprite(int radius, out Texture2D texture)
        {
            int side = radius * 4;
            texture = new Texture2D(side, side, TextureFormat.RGBA32, false);
            texture.name = "Market UI rounded " + radius;
            texture.wrapMode = TextureWrapMode.Clamp;
            texture.filterMode = FilterMode.Bilinear;
            Color[] pixels = new Color[side * side];
            for (int y = 0; y < side; y++) for (int x = 0; x < side; x++)
            {
                float dx = Mathf.Max(Mathf.Abs(x + .5f - side / 2f) - (side / 2f - radius), 0);
                float dy = Mathf.Max(Mathf.Abs(y + .5f - side / 2f) - (side / 2f - radius), 0);
                pixels[y * side + x] = new Color(1, 1, 1, Mathf.Clamp01(radius + .5f - Mathf.Sqrt(dx * dx + dy * dy)));
            }
            texture.SetPixels(pixels);
            texture.Apply(false, true);
            return Sprite.Create(texture, new UnityEngine.Rect(0, 0, side, side), new Vector2(.5f, .5f), 100, 0, SpriteMeshType.FullRect, new Vector4(radius, radius, radius, radius));
        }
    }
}
