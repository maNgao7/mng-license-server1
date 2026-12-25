Profil Arenası 0.1.0 — Windows x64

Separate score duel with one continuous chat/gift bar, manual profile selection,
bottom-centred nickname plaques, one incumbent series badge and a short WIN
presentation. The winner stays on the original side; defeat or replacement
resets the streak. Ties keep the incumbent. Gift sender data stays in the bar
projection; accepted chat votes retain the anonymous profile impact.

The self-contained Windows ZIP carries Electron, production modules, static
assets and application source under resources/app. No portrait cache, live
session, activation file or sender credentials are shipped. The recipient
uses their own valid TikMnG activation. Data lives in the local user's
TikMnG/ProfileArena directory. The Desktop ZIP has the same SHA-256 as the
published game asset. See release.json for the exact bytes and digest.

Validation: 38 targeted game checks, 7 Launcher adapter checks and 2 server
catalog/migration checks passed. The actual portable EXE opened with fresh
state. Its approved profiles, bar and winners HTTPS documents returned 200
and mounted in a real browser. The public game ZIP passed archive integrity
checks; packaged game sources matched the working source. All seven changed
Launcher files match the actual app.asar; the other 16 game registrations
are preserved.

Previous LIVE observation: @tenhaa.34 connected. A later snapshot measured
47 source-provided portrait files, 43 with a short edge of at least 512px;
four other retrieval/measurement attempts failed. This is not a guarantee
that every account supplies HD. Two real gift events were received while
the round was idle; a completed real-gift scoring match is not claimed.

Launcher 8.0.33 is required for the new game registration and uses the existing
single shared LIVE owner. Game widget and save namespaces remain independent
from Gönderi VS and Profil Turnuvası. Render deployment is performed by the
user after the source commit is pushed.

Source review files are in source/. The exact complete production application,
runtime modules and gift assets can also be recovered from the release ZIP.
