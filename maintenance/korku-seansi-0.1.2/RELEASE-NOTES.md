# Korku Seansı 0.1.2

The saved launcher account no longer manufactures a LIVE connect request at game entry. The player opens the native menu and may play offline; only an explicit in-game connection request starts LIVE. Recoverable LIVE status errors remain visible in the game panel without being reported as fatal native-launch readiness errors. Durable settings, storage and dispatch faults still fail visibly.

Only the bridge and owner changed in the runtime support files. Native Steam build 27201904, native compatibility pins, the mod assembly, sounds, voices, the gift guide and the twelve action defaults are byte-identical to 0.1.1. No Steam base binaries are redistributed.

Six production-owner/bridge regression tests passed, covering a saved nonempty account, explicit offline/network failure and retry, receipt deduplication and genuine durable faults. The mod release gate passed. A production GameLibrary install of 0.1.1, upgrade to 0.1.2, native preparation and launch passed with a saved account and no automatic LIVE request. Twelve saved action rows remained unchanged. These checks do not claim a real TikTok broadcast or gift test.

Launcher 8.0.10 separately fixes the package precedence bug that hid the already published Teke Tek 0.5.17 and Profil Yarışması 0.4.3 updates. Same or newer remote package metadata wins over bundled fallback data; older remote versions retain the bundled floor. Administrator preview remains unchanged. The packaged ASAR files were compared byte-for-byte with the staged source, and GitHub asset digests were checked against the local release proofs.
