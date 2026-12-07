# Teke Tek Profil 0.5.16 — 5 December 2026

Pausing freezes only the countdown. Completed configured gifts continue scoring
exactly once while running or paused. Resume, reset-clock and round transitions
retain the existing event receipt set. Deadline/winner calculation and the zero
bar presentation at the end of a completed round retain their existing behavior.

Both local and launcher controls add **Süreyi sıfırla** beside Duraklat. It reads
the existing seconds/minutes duration editor, resets only the countdown and
preserves profiles, scores, gift configuration and activity. A paused clock stays
paused; a running clock continues from the new duration. A completed clock moves
back to idle without selecting a new player or automatically starting a round.
The new POST reset-timer endpoints use the existing local control authorization.
Invalid durations do not change state. The existing score-reset action is separate.

The remote lions were not missing from CSS or the ZIP. Launcher 8.0.2 sends an
img-src 'self' policy, which blocks the approved embedded PNG data URI. The server
relay hotfix permits data images only in Teke Tek HTML documents, preserving the
upstream script/connect directives, sandbox, base/object/form isolation and all
other widget policies. This needs the accompanying Render server deployment;
installing only the game ZIP does not update that header. No launcher installer
rebuild is required. The leading lion's flame also stays active while paused.

Regression tests exercise paused scoring/replay through the core, shared event
controller, both HTTP control routes and both real browser control buttons.
The split-source test now sends the real strict Launcher CSP through the server's
policy builder, uses opaque-origin CORS behavior, checks actual PNG screenshot
pixels for both lion faces, tests both bar widths, both leading sides and a tie,
and sends a new gift while the remote clock is paused. The local fixture stream
is not an observed real TikTok LIVE gift test.

User rules, selected gifts, portrait cache/selection, copy addresses, hidden names,
hidden FPS/status labels and one launcher-owned LIVE subscription are preserved.
Only profile-duel advances to 0.5.16; other games and launcher 8.0.2 are unchanged.
