using System;
using System.Collections.Generic;

namespace TikMnG.Market
{
    // Public fields also support Unity's JsonUtility; persistence belongs to the host.
    [Serializable]
    public sealed class MarketGift
    {
        public string id = "";
        public string name = "";
        public int coins;
        // PNG path relative to the mod assembly directory, never a URL or absolute path.
        public string iconPath = "";
    }

    [Serializable]
    public sealed class MarketRule
    {
        public string giftId = "";
        public string action = "noise";
        public int amount = 1;
        public string soundId = "";
        public float durationSeconds = 0;
        public float volumePercent = 180;
        public float startSeconds = 0;
        public float endSeconds = 0; // Zero means the natural clip end.
    }

    [Serializable]
    public sealed class MarketEngagement
    {
        public bool enabled = false;
        public int threshold = 100;
        public string action = "noise";
        public int amount = 1;
        public string soundId = "";
        public float durationSeconds = 0;
        public float volumePercent = 180;
        public float startSeconds = 0;
        public float endSeconds = 0; // Zero means the natural clip end.
    }

    [Serializable]
    public sealed class MarketSound
    {
        public string id = "";
        public string title = "";
        public string file = "";
        public string assetSha256 = "";
        public float seconds;
    }

    [Serializable]
    public sealed class MarketSettings
    {
        public int schema = 1;
        public string account = "";
        public int escapeSeconds = 600;
        public int winGoal = 10;
        public bool stagedDifficulty = true;
        public bool giftContinuity = false;
        public List<MarketRule> rules = new List<MarketRule>();
        public MarketEngagement like = new MarketEngagement();
        public MarketEngagement follow = new MarketEngagement();
    }

    public interface IMarketMenuHost
    {
        MarketSettings Settings { get; }
        IList<MarketGift> Gifts { get; }
        IList<MarketSound> Sounds { get; }
        string SoundImportStatus { get; }
        void ImportSound();
        void OpenUserSoundsFolder();
        void ExportGiftGuide();
        string ConnectionStatus { get; }
        string GameStatus { get; }
        bool CanStart { get; }
        void StartGame();
        void SaveSettings(MarketSettings value);
        void ApplyRoundSettings(int seconds, int winGoal, bool stagedDifficulty);
        void SetGiftContinuity(bool enabled);
        void Connect(string account);
        void Disconnect();
        void TestNoise();
        void TestSound(string soundId, float durationSeconds, float volumePercent, float startSeconds = 0, float endSeconds = 0);
        void PreviewSound(string soundId, float volumePercent, float startSeconds = 0, float endSeconds = 0);
        void StopSoundPreview();
        void TestJumpscare();
        void TestReverseMouse(int seconds);
        void TestHealth(string action, int amount);
        void TestStage(string action, int amount);
        void TestRule(MarketRule rule);
    }
}
