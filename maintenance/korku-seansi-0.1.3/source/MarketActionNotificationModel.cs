using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace TikMnG.Market
{
    // Presentation deadlines only: this model cannot execute or replay a command.
    internal sealed class MarketActionNotificationModel
    {
        internal const int Capacity = 5;
        internal sealed class Notice
        {
            internal readonly int Index;
            internal readonly bool Reverse;
            internal string Id = "";
            internal bool Active;
            internal double Until, MinimumUntil, Started;
            internal long Order;
            internal Notice(int index, bool reverse) { Index = index; Reverse = reverse; }
        }

        internal readonly Notice[] Cards = new Notice[Capacity];
        internal readonly Notice Reverse = new Notice(-1, true);
        internal int Evicted { get; private set; }
        internal int Upserts { get; private set; }
        double clock;
        long order;

        internal MarketActionNotificationModel()
        {
            for (int i = 0; i < Capacity; i++) Cards[i] = new Notice(i, false);
        }

        internal int Count
        {
            get { int count = Reverse.Active ? 1 : 0; for (int i = 0; i < Capacity; i++) if (Cards[i].Active) count++; return count; }
        }

        double Clock(double now)
        {
            if (Double.IsNaN(now) || Double.IsInfinity(now) || now < 0) throw new ArgumentOutOfRangeException("now");
            clock = Math.Max(clock, now); return clock;
        }

        internal Notice Show(string id, double now, double seconds, bool reverse, bool noise)
        {
            now = Clock(now); Tick(now);
            if (String.IsNullOrEmpty(id)) return null;
            if (Double.IsNaN(seconds) || Double.IsInfinity(seconds)) seconds = reverse ? 0 : 2;
            Notice card = null;
            if (reverse)
            {
                if (seconds <= 0) { Reverse.Active = false; return null; }
                card = Reverse;
            }
            else
            {
                for (int i = 0; i < Capacity; i++) if (Cards[i].Active && Cards[i].Id == id) { card = Cards[i]; break; }
                if (card == null)
                {
                    int limit = Reverse.Active ? Capacity - 1 : Capacity;
                    int count = Count - (Reverse.Active ? 1 : 0);
                    if (count >= limit) EvictOldest();
                    for (int i = 0; i < Capacity; i++) if (!Cards[i].Active) { card = Cards[i]; break; }
                }
            }
            if (!card.Active || card.Id != id) {card.Order = ++order;card.Started=now;}
            else Upserts++;
            card.Id = id; card.Active = true;
            card.MinimumUntil = now + (reverse ? 0 : 2);
            // Reverse seconds is an authoritative TOTAL REMAINING snapshot, never an increment.
            card.Until = now + (reverse ? seconds : noise ? Math.Max(2, seconds) : 2);
            while (Count > Capacity) EvictOldest();
            return card;
        }

        void EvictOldest()
        {
            Notice oldest = null;
            for (int i = 0; i < Capacity; i++) if (Cards[i].Active && (oldest == null || Cards[i].Order < oldest.Order)) oldest = Cards[i];
            if (oldest != null) { oldest.Active = false; Evicted++; }
        }

        internal void SyncReverse(double remaining, double now)
        {
            now = Clock(now);
            if (!Reverse.Active) return; // A getter must never resurrect an expired/cleared sender.
            if (Double.IsNaN(remaining) || Double.IsInfinity(remaining) || remaining <= 0) Reverse.Active = false;
            else Reverse.Until = now + remaining;
        }

        internal void End(string id, double now)
        {
            now = Clock(now);
            if (String.IsNullOrEmpty(id)) return;
            // Reverse is owned by the real countdown, not a unit completion callback.
            for (int i = 0; i < Capacity; i++)
                if (Cards[i].Active && Cards[i].Id == id) Cards[i].Until = Math.Min(Cards[i].Until, Math.Max(now, Cards[i].MinimumUntil));
            Tick(now);
        }

        internal void Tick(double now)
        {
            now = Clock(now);
            for (int i = 0; i < Capacity; i++) if (Cards[i].Active && now >= Cards[i].Until) Cards[i].Active = false;
            if (Reverse.Active && now >= Reverse.Until) Reverse.Active = false;
        }

        internal double Remaining(Notice card, double now) { return card.Active ? Math.Max(0, card.Until - Clock(now)) : 0; }
        internal void ClearRound()
        {
            for (int i = 0; i < Capacity; i++) { Cards[i].Active = false; Cards[i].Id = ""; }
            Reverse.Active = false; Reverse.Id = "";
        }
    }

    internal static class MarketNotificationText
    {
        // One line, no rich-text interpretation. Preserve Unicode clusters, including
        // combining marks, surrogate pairs, emoji modifiers, flags and ZWJ sequences.
        internal static string Clean(string value, string fallback)
        {
            if (String.IsNullOrEmpty(value)) return fallback;
            var text = new StringBuilder();
            for (int i = 0; i < value.Length && text.Length < 1024; i++)
            {
                char c = value[i];
                if (Char.IsHighSurrogate(c))
                {
                    if (i + 1 < value.Length && Char.IsLowSurrogate(value[i + 1])) { text.Append(c); text.Append(value[++i]); }
                    else text.Append('\uFFFD');
                }
                else if (Char.IsLowSurrogate(c)) text.Append('\uFFFD');
                else if (Char.IsWhiteSpace(c) || Char.IsControl(c)) text.Append(' ');
                else if (!(c >= '\u202A' && c <= '\u202E') && !(c >= '\u2066' && c <= '\u2069') && c != '\u200E' && c != '\u200F') text.Append(c);
            }
            string result = text.ToString().Trim();
            return result.Length == 0 ? fallback : result;
        }

        static int Scalar(string value, int at) { return Char.IsHighSurrogate(value[at]) && at + 1 < value.Length && Char.IsLowSurrogate(value[at + 1]) ? Char.ConvertToUtf32(value, at) : value[at]; }
        static int Step(string value, int at) { return at + (Scalar(value, at) > 65535 ? 2 : 1); }
        static bool Regional(int scalar) { return scalar >= 0x1F1E6 && scalar <= 0x1F1FF; }
        static int ElementEnd(string value, int at)
        {
            bool regional = Regional(Scalar(value, at));
            int end = Step(value, at);
            if (regional && end < value.Length && Regional(Scalar(value, end))) end = Step(value, end);
            while (end < value.Length)
            {
                int scalar = Scalar(value, end);
                UnicodeCategory category = CharUnicodeInfo.GetUnicodeCategory(value, end);
                if (category == UnicodeCategory.NonSpacingMark || category == UnicodeCategory.SpacingCombiningMark || category == UnicodeCategory.EnclosingMark || scalar >= 0x1F3FB && scalar <= 0x1F3FF || scalar >= 0xE0020 && scalar <= 0xE007F)
                    end = Step(value, end);
                else if (scalar == 0x200D && end + 1 < value.Length) end = Step(value, end + 1);
                else break;
            }
            return end;
        }

        internal static string Initials(string name)
        {
            name = Clean(name, "?").TrimStart('@');
            if (name.Length == 0) return "?";
            string first = name.Substring(0, ElementEnd(name, 0));
            int next = name.LastIndexOf(' ');
            if (next >= 0 && next + 1 < name.Length) first += name.Substring(next + 1, ElementEnd(name, next + 1) - next - 1);
            return first.ToUpperInvariant();
        }

        internal static string Fit(string value, float width, Func<string, float> measure)
        {
            value = Clean(value, "");
            if (measure(value) <= width) return value;
            const string ellipsis = "\u2026";
            if (measure(ellipsis) > width) return "";
            var ends = new List<int>();
            for (int at = 0; at < value.Length; ) { at = ElementEnd(value, at); ends.Add(at); }
            int low = 0, high = Math.Max(0, ends.Count - 1);
            while (low < high)
            {
                int mid = (low + high + 1) / 2;
                string candidate = (mid == 0 ? "" : value.Substring(0, ends[mid - 1])) + ellipsis;
                if (measure(candidate) <= width) low = mid; else high = mid - 1;
            }
            return (low == 0 ? "" : value.Substring(0, ends[low - 1]).TrimEnd()) + ellipsis;
        }
    }
}
