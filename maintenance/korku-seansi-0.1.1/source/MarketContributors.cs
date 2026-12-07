using System;
using System.Collections.Generic;

namespace TikMnG.Market {
 internal sealed class MarketContributor {
  public string Name, Avatar;
  // Applied action units, not a gift count (seconds/lives/effects can differ).
  public long Count;
 }

 // Main-thread round model only; no downloads, LIVE ownership or presentation.
 // Call Record once at the first successful effect, never on queue/receipt or
 // after waiting for a long clip. command.amount must be the applied units.
 internal sealed class MarketContributors {
  internal const int MaxSenders = 4096, MaxEventIds = 65536;
  static readonly string[] AvatarHosts = { "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "byteoversea.com", "ibytedtos.com", "muscdn.com", "tiktok.com" };
  readonly Dictionary<string, MarketContributor> people = new Dictionary<string, MarketContributor>(StringComparer.OrdinalIgnoreCase);
  readonly List<MarketContributor> ordered = new List<MarketContributor>();
  readonly HashSet<string> events = new HashSet<string>(StringComparer.Ordinal);
  internal string RoundId { get; private set; }
  internal bool SenderOverflow { get; private set; }
  internal bool EventOverflow { get; private set; }
  internal bool Overflowed { get { return SenderOverflow || EventOverflow; } }
  internal int SenderCount { get { return ordered.Count; } }
  internal int EventCount { get { return events.Count; } }

  internal MarketContributors() { RoundId = ""; }

  // Observe Survival.Round.Id before processing queued work. Empty/transient
  // IDs and repeated observations must not erase a death-screen snapshot.
  internal void ResetRound(string roundId) {
   if (String.IsNullOrWhiteSpace(roundId)) return;
   roundId = roundId.Trim();
   if (String.Equals(RoundId, roundId, StringComparison.Ordinal)) return;
   people.Clear(); ordered.Clear(); events.Clear();
   SenderOverflow = EventOverflow = false;
   RoundId = roundId;
  }

  internal void Record(MarketCommand command) {
   if (RoundId.Length == 0 || command == null || command.source != "gift" || command.amount <= 0 || !ValidId(command.id)) return;
   string name = Sender(command.sender);
   if (name.Length == 0 || events.Contains(command.id)) return;
   // Never evict IDs and then recount a replay. Overflow makes the snapshot
   // explicitly incomplete; already tracked duplicates remain harmless.
   if (events.Count >= MaxEventIds) { EventOverflow = true; return; }
   MarketContributor person;
   if (!people.TryGetValue(name, out person)) {
    if (ordered.Count >= MaxSenders) { SenderOverflow = true; return; }
    person = new MarketContributor { Name = name, Avatar = "", Count = 0 };
    people.Add(name, person); ordered.Add(person);
   }
   events.Add(command.id);
   person.Count += (long)command.amount;
   // The bridge has already chosen its best available portrait. A newer valid
   // URL may replace it; a blank/unsafe URL never erases the known portrait.
   // The actual texture consumer must still use MarketAvatarCache.Get safely.
   string avatar = SafeAvatar(command.avatar);
   if (avatar.Length != 0) person.Avatar = avatar;
  }

  internal MarketContributor[] Snapshot() {
   var result = new MarketContributor[ordered.Count];
   for (int i = 0; i < result.Length; i++) {
    var person = ordered[i];
    result[i] = new MarketContributor { Name = person.Name, Avatar = person.Avatar, Count = person.Count };
   }
   return result;
  }

  // Match the existing bridge's normalized username, never nickname or a
  // truncated identity that could merge two different senders.
  static string Sender(string value) {
   if (value == null) return "";
   value = value.Trim();
   if (value.StartsWith("@", StringComparison.Ordinal)) value = value.Substring(1);
   if (value.Length == 0 || value.Length > 64) return "";
   foreach (char c in value) if (!(c >= 'A' && c <= 'Z') && !(c >= 'a' && c <= 'z') && !(c >= '0' && c <= '9') && c != '_' && c != '.') return "";
   return value.ToLowerInvariant();
  }
  static bool ValidId(string value) {
   if (String.IsNullOrEmpty(value) || value.Length > 100) return false;
   foreach (char c in value) if (!(c >= 'A' && c <= 'Z') && !(c >= 'a' && c <= 'z') && !(c >= '0' && c <= '9') && c != '_' && c != '-') return false;
   return true;
  }
  // Same HTTPS/CDN boundary as MarketAvatarCache; keep this model Unity-free.
  static string SafeAvatar(string value) {
   if (String.IsNullOrEmpty(value) || value.Length > 2048) return "";
   foreach (char c in value) if (Char.IsControl(c) || Char.IsWhiteSpace(c) || c == '\\') return "";
   Uri uri;
   if (!Uri.TryCreate(value, UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length != 0 || uri.IsLoopback || uri.Fragment.Length != 0 || uri.HostNameType != UriHostNameType.Dns) return "";
   string host = uri.DnsSafeHost;
   foreach (string suffix in AvatarHosts) if (String.Equals(host, suffix, StringComparison.OrdinalIgnoreCase) || host.EndsWith("." + suffix, StringComparison.OrdinalIgnoreCase)) return uri.AbsoluteUri;
   return "";
  }
 }
}
