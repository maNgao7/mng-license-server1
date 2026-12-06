# MNG Orbit 7.1.0-preview.2

This is an isolated preview, not a public game/catalog update. The installed
7.0.4 game and its existing assets remain unchanged. LIVE delivery has not been
tested against a real account; evidence uses isolated synthetic packets.

Install the exact dependencies from package-lock.json with npm ci. Recover only
public/assets from the existing mng-orbit-7.0.4.zip at the baseline-assets.json
source URL. Verify every recovered asset against that manifest. Do not overwrite
the preview's public JavaScript/HTML/CSS with the old package files. Icons,
gift thumbnails, catalog, bridge modules and all changed sources are included.

Run tests/release-gate.ps1. The fixture in evidence/rim-showcase.html is the exact
renderer used by the preview, so it can also be opened offline. No node_modules,
asset junction, account cookie, key, user-data file or test-injection token is
part of this source snapshot. Do not enable ORBIT_QA in a distributed package.

For a local demonstration, Start-Orbit-Preview.ps1 opens a resizable Chrome app
window at 127.0.0.1:3037. B opens the standard menu. Test controls let the user
enter a mass and add an explicit synthetic MNG profile. P starts battle; H gives
the selected profile 5x movement for 15 seconds; holding left mouse feeds +50
balls every 100 ms. Right drag pans. G has no binding.

Default participants start at 300 mass. Likes default to every 100 new likes
from that viewer giving their own active profile +50 mass; both values persist
through the B menu. Gifts terminate at a separate display-only monitor and
never target a profile. Its default single slot is Gül/5655/1 coin. The gift,
ranking, largest-mass and winners widgets use separate read-only views.

Actual desktop preview data lives outside the source in LOCALAPPDATA/TikMnG/
OrbitPreview. The source snapshot contains no real viewer portraits.

Feedback revision: recover the 67 videos into public/background-library from the
existing TikTok VS 7.0.3 package in background-library.json; verify every SHA256.
The included 71 public/background-previews JPGs come from those videos and the
four Orbit videos. Static catalog fallback supports an older running preview
server without restarting it. npm dependencies stay unchanged. Q toggles a clean
HUD view without altering individual visibility preferences, timer or simulation.
Top/H and the feeding counter have separate persistent display choices. Metal
contact now pushes opponents apart before AI reengages. All 114 regressions
and actual local Chrome acceptance pass. No real LIVE test or public Orbit
package/catalog update is implied.
