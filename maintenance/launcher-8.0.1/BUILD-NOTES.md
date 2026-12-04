# TikMnG 8.0.1 — Havuç Gezegeni

Narrow overlay on the documented launcher 8.0.0 layers (7.0.40 / 7.0.41 /
8.0.0). Assembled source: outputs/launcher-update-8.0.1/launcher. Existing
Electron 31.7.7 and updater 6.8.10 dependencies are retained. Based on origin/main
739c00fc; subsequent Teke Tek 0.5.12 and Fetih 0.1.7 remain unchanged.

Carrot 0.1.0 is a runtime-only ZIP. Steam app 5533940 build 27127388 is required.
Original Steam files are copied locally and hash-verified; they are never shipped
by us. B contains action/gift/engagement settings and the original downloadable
gift-guide PNG. Normal saved data remains in the existing AppData path.

The packaged executable uses --tikmng-carrot-owner before loading any launcher
window/profile. Electron packaged apps ignore a loose JS argument, so launching
an external desktop.cjs directly is insufficient. The owner mode verifies both
the indexed support and staged bridge code, resolves only its bundled dependency
root, and then loads the headless owner. The real final app.asar adapter was
exercised with the installed ZIP: native ready, fresh million, B panel and normal
save/exit all passed. Generated game/saves are allowed only for installed-package
verification; unlisted immutable files remain rejected.

The bundled catalog includes Carrot's final package integrity. Its launcher
self-descriptor retains the verified 8.0.0 baseline because an installer cannot
embed its own final SHA-256. Server content-defaults/web catalog and latest.yml
advertise the actual final 8.0.1 installer; all game/media descriptors remain
identical. Migration recognizes only the exact pre-Carrot released baseline;
custom administrator draft/published content stays untouched.

Native acceptance and observational LIVE results are in
maintenance/carrot-planet-0.1.0/verification and TECHNICAL-NOTES.md. Real LIVE
found compound planting delayed behind wildlife capacity; planting and silent
creature continuations now commit independently with the same parent receipt.
The corrected LIVE run observed 47 commands: 13 gift, 3 like, 31 follow. All
47 were accepted natively, source/profile metadata was present and settings
were unchanged. This is not a controlled purchased duplicate/combo experiment.
Deterministic replay/combo/engagement tests provide that separate evidence.

Roll back to launcher v8.0.0 and the pre-Carrot bootstrap if opening/installing
fails. Do not change or roll back user saves/action settings. Unknown future
Steam builds fail visibly until separately inspected and verified. The user
authorizes GitHub publication after checks and leaves Render deployment to
himself. DO NOT shut down the computer; the old shutdown instruction was revoked.
