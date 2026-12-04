# TikMnG 8.0.2 — Havuç Gezegeni 0.1.1 hotfix candidate

This is a narrow source overlay on the already documented launcher 8.0.1,
8.0.0, 7.0.41 and 7.0.40 layers. Dependencies and the single LIVE owner are
unchanged. Apply the changed files over the 8.0.1 assembled source; package
using the existing Electron 31.7.7 / electron-builder toolchain. No signing
identity discovery or automatic publication occurs during the local build.

The bundled Carrot descriptor advances to 0.1.1. A stale server descriptor
cannot downgrade a newer bundled game version, including while the user has
not yet deployed the Render server commit. Other game/media records are
preserved. Server catalogs carry the actual final installer SHA-256 and bytes;
the bundled launcher self-descriptor retains its prior baseline to avoid
embedding a circular installer hash.

Carrot now ships 13 sanitized public action bindings. Only a missing settings
file is seeded; saved user choices are never silently overwritten. Users with
an intentionally or previously saved empty list can choose `Hazır Eylemleri
Yükle` in B. Native wheel input is consumed once before CameraDrive, preserving
its collision and smoothing. Final installation testing also caught and fixed
an IL2CPP startup readiness race and a new native player-seconds save clock.

The long test library path (266 characters to native metadata) was rejected by
Unity with Failed to initialize IL2CPP. Final installation acceptance uses a
short isolated library path and never modifies original Steam files. This
hotfix still requires the supported Steam demo; Steam game binaries are not
distributed in the mod ZIP.

Check `verification/artifacts.json`, `build-result.json`, the release gate
report and Carrot 0.1.1 verification evidence before publishing. Local tests,
actual native tests and prior LIVE observations are separate evidence. This
hotfix did not buy or generate live gifts. Existing event normalization and
deduplication remain unchanged.

The user explicitly approved GitHub publication on 4 December 2026 after
reviewing the completed candidate. Render deployment remains with the user,
and the computer must not be shut down. Old public releases remain intact.
