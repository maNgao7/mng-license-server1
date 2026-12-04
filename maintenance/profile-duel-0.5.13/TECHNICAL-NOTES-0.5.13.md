# Teke Tek Profil 0.5.13

## Presentation contract

- Two read-only URLs share one existing controller and one Launcher LIVE subscription. `view=profiles` is the default and displays circular portraits and a centered clock. `view=bar` displays the original red-left/green-right balance rail, numerical scores and the two inward-facing lion heads. Only the active leader breathes flame; ties, pause and results close both mouths.
- Copy buttons preserve channel and relay authentication parameters. A relay `key` remains read-only; it never enables participant editing in the remote document. Launcher 8.0.2 already inlines the installed game's renderer and CSS, so no installer update or new widget type is needed.
- Player usernames remain internal identity keys, not visible labels or searchable inputs. The publisher account field remains for choosing the LIVE. Portrait selection, removal, pagination and image retry use the existing participant/profile cache. Missing portraits retain a neutral silhouette.
- `/api/participants` additionally returns `liveConnected`, true only for the selected publisher. Cached observed participants remain in Tümü. Gift/chat/like categories remain empty while disconnected and use the current audience while connected. Existing room-change clearing and cached portrait rules are retained.
- Scoring, event deduplication, persisted gift/point configuration, timer and winner ownership were not changed. The two read-only views never ingest or score LIVE events themselves.

## Verification and release

Run `tests/release-gate.ps1` for game regressions. The split-view test uses the unmodified Launcher 8.0.2 overlay builder and transport, preserved under test fixtures only. These files are excluded from the game ZIP. All example people and events are local test fixtures; they are not evidence of a real TikTok LIVE test.

The release catalog advances only profile-duel to 0.5.13 from the exact rev2026120402 baseline. Launcher remains 8.0.2. Customized administrator catalogs are not overwritten. Render deployment is left to the user. Rollback is the previous immutable profile-duel 0.5.12 package descriptor.

Splitting browser sources and changing visible text cannot establish or guarantee a TikTok moderation outcome. No actual violation notice was available for diagnosis.
