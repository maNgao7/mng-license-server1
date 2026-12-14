TikMnG Fetih 0.1.9
Windows x64

Extract the entire ZIP and open Fetih.exe. Keep Fetih.pck and bridge/
beside the executable. The package boots directly into the Türkiye map
and includes the Windows engine and local LIVE bridge runtime.

Game controls
In LIVE chat, katıl/katil (including uppercase variants) adds a viewer
with 250 free soldiers once per round. A follow grants 250 soldiers once
per person/channel. Every 100 new personal likes grants another 250 soldiers.
Drag the army from the roster to an empty region to place it.
Hold H to run combat at 3× speed. Release H to return to 1×. Savaşı bitir shows
the winner, clears the map and keeps armies still waiting to be placed.
The private empty gift receiver activates with the verified LIVE connection. It reads no sender or gift ID, creates no profile, and stores no gift history. Its status is shown in Settings without a copyable URL.
Gifts have no gameplay effect. Gift senders do not join, receive troops,
gain a region, produce an action request or trigger an attack. Old pending
gift requests cannot grant troops or headquarters on a later map/round.
Use the right-hand soldier palette: drag 50-step amount tiles onto a
participant card or owned region. Enter a custom positive amount at the
bottom, select a player and press Ekle, or drag the custom tile.
The publisher's region menu still adds tanks, helicopters, jets and
headquarters manually. Adding another headquarters upgrades the same
building: level 1 produces 5 soldiers/sec, level 2 produces 10 soldiers/sec.

The B participation menu explains the free participation and manual troop rules.

Launcher integration
Set the working directory to the extraction folder and launch Fetih.exe
with no additional arguments. Reuse the one running game process.
TIKMNG_ANIMAL_PROFILE is an optional absolute writable directory. The
default is %LOCALAPPDATA%/TikMnG/FetihStandalone.
TIKMNG_FETIH_STARTUP_SIGNAL is an optional absolute file path. Create its
parent folder and use a fresh signal file per launch. The game writes
2 (boot), 3 (loading map), and 4 (first gameplay frame drawn). When the
signal is configured the launcher draws the loading UI. Treat process
exit or a launch timeout as startup failure.
Pass MNG_LIVE_OWNER_URL and MNG_LIVE_OWNER_TOKEN together to the game
child when the launcher owns LIVE. The portable bridge relays events
without opening another TikTok session. The included
bridge/runtime/owner-helper.cjs implements the existing owner adapter.
Direct launch permits an independent connection after the publisher
enters their account and clicks Bağlan.
Use the in-game Country Leaders and Army Standings buttons to copy a
TikMnG HTTPS browser-source URL. The local URLs also work with OBS on
the same PC while the game and the widget service are running.

Assets and licenses
Türkiye opens by default. Select Dünya in the map picker for the
34-region world atlas. Each map keeps its own round.
The package includes the TikMnG map art, title and victory art, music,
Turkish voice, small impact sprites and the individual gift icons.
For map and audio attribution, see licenses/assets/.
Godot licenses and credits are in licenses/. Node and package notices
are in bridge/runtime/.


Fetih 0.1.7
Army standings use a compact 348 px layout. Settings include vehicle/combat volume (0-100%, saved with the normal settings button) and a confirmed winner-widget reset. Each approved factory contributes +5 soldiers per active real second.
