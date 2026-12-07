# Last Call Market private mod

## Latest 7 December public mod release

- User explicitly chose a Steam-demo-required mod release (app 5603940), not
  redistribution of the original game. Ship only TikMnG support/runtime files;
  recipient's verified Steam files are copied locally into a separate game.
  Never modify Steam or upload native/decompiled files.
- Latest saved actions are now TWELVE rows, SHA256
  9C7C322B14A5941C422FC2A0590F54DD20A718B6A03C8B4F7B2E26F6D2FF7918.
  This supersedes all older eleven/eight/two-row snapshots. Ship exact rule,
  trim/gain/count/engagement settings in assets/default-actions-v1.json with
  only the published account blank. MarketDefaultSettings seeds atomically
  only if no user record exists. Existing/corrupt/concurrent user files win.
- User's exact original gift-guide.png is downloadable in B through a native
  save dialog and through the Launcher resource. No recreation/resizing of the
  downloadable PNG; preserve its hash/dimensions (7378x2155).
- Two verified native kinds are blind MonsterAI and sight/hearing Rifleman.
  Current mod intentionally spawns only MonsterAI copies for sound survival.

Workspace AGENTS.md applies. User specifically requests the exact approved
Carrot Planet B menu, including its colors and theme. Do not restyle it.

## Latest 7 December camera and user sound preference

- B header stays centered with a small original TikMnG logo immediately above.
  Hide countdown HUD behind the open B panel to avoid overlapping the logo.
  All native LocalizedSign aisle boards use TikMnG + the logo on BOTH faces,
  within the original world canvas/board bounds. Reuse native atlas masking,
  frame and depth; never replace exit/HUD/product labels. Build native masks
  in English too. Refresh/language changes retain branding.
- Entry/monster/discovery character lines belong only to the session's FIRST
  valid round; death, stage change and campaign restart do not rearm them.
  A fresh process permits introduction again. Keep minute/stage/event reactions.
  Jumpscare is now 300% / gain 3, preserving saved actions, MonsterTag sound,
  profile face and native hearing/microphone isolation.
- NEVER call GetOpenFileName inside Unity Mono: real UI QA crashed in ntdll.
  The compiled STA SoundFilePicker helper owns the Windows dialog separately,
  returns a base64 local path and exits with the parent game. Await without
  blocking frames. Cancel/failure do not mutate actions or custom catalog.
  Build copies menu-logo.png and compiles the helper beside the mod DLL.

- User's latest real saved file contains ELEVEN gift rows, with likes/follows
  enabled. Protect the latest file, not the old eight/two-row recovery snapshot.
  SHA baseline is outputs/last-call-market-camera-20261207/protected-settings.json.
  Importing a sound or refreshing its picker must never call LoadDraft or save
  different action mappings. Normal settings and campaign progress stay intact.
- RMB hold opens camcorder viewfinder; release restores native FOV/normal HUD.
  Lower-right hint is E · Gece görüşüne geç, then E · Normal görüşe dön. E
  toggles only inside the held camera; menus/catch/death/focus hide the overlay.
- User rejected opaque yellow monster fills as ugly/cluttered. Use readable thin
  yellow contours with restrained inner detail, following camera movement each
  rendered frame. Native mesh pose sampling may be throttled; screen projection
  must not trail camera/zoom at ten Hz. Preserve native models, AI and hearing.
- Latest zoom correction: the user found 10x per notch too abrupt/excessive.
  Use 1.55x focal length per notch and 6–95 degree FOV range. Lens travel is
  smoothly damped in logarithmic focal space (0.09s time constant), including
  entry into RMB view. Target updates and smoothing advance at most once per
  rendered frame; release/guards still restore native FOV immediately.
  Input System +/-1 and Windows +/-120 both equal one notch; preserve fractions.
  Sign lettering now has 17.5% more height budget and mildly brighter white
  (.88,.88,.89), without changing boards or logo size.
- Lens motor foley is quiet presentation audio, never native AI noise, with a
  short microphone echo guard. It must not interrupt story/gift/native channels.
- Ses Ekle / Ses Klasörü live in the action picker. Local WAV/MP3/OGG imports
  decode into canonical bounded PCM WAV with content IDs custom_<56 hex>, in
  DataRoot/user-sounds/catalog-v1.json. Existing named effect trim/gain/play/test
  behavior is reused. 64 custom clips, 20 MB input/output, 120 seconds maximum.
  Cancellation, invalid files and duplicate import never mutate action rules.

## Latest 6 December rear view and difficulty collision

- Hold Q for a full rear camera view; release restores the exact native forward
  pose. Movement/input/network yaw stay forward. Suppress the local native
  TryWhistle hook; Q must not lure creatures. Preserve RMB zoom, native pitch,
  bob, FOV and physics. Menu/focus/resize/catch/death guards restore the camera
  and require release before a blocked hold can activate again.
- MarketRearView owns only the native firstPersonRig camera transform and a
  complete quaternion lease. Restore before native PlayerView.Render and apply
  after native feel/zoom. Never rotate PlayerMotor, cameraPivot or input yaw.
- stage_up / stage_down are optional B actions for gifts, likes and follows,
  with direct +/-1 buttons in Tests. Do not add or replace saved gift rows.
  Apply the configured stage amount immediately, clamp 1–10, start the new
  real duration/population/three-life round. Stage gifts never award WIN or
  complete stage ten. At either bound a no-op must not reset the timer.
- Dedicated stage queue avoids waiting behind a long sound. Preserve receipts,
  one-event/one-effect and default-off continuity. A stage transition cancels
  old pending work by the same epoch rule; accepted quantities stay atomic.
- Natural exit/death and stage actions show MarketStageTransition only AFTER
  the committed stage change/respawn: large bold red numeral, ZORLUK and a
  signed change. Up enters from above and knocks the old digit down; down
  enters from below and knocks it up. 3.6 seconds, latest transition wins,
  fixed pooled presentation, no AI/noise/input/persistence side effects.
- Empty soundId on noise means the offered Yerel Gürültü native action. It is
  valid for saved gifts/likes/follows. Reject unsafe nonempty IDs and fail an
  unavailable named clip; never reject the legitimate native choice at save.
- This task recovered EIGHT existing gift rows from the still-open B draft,
  including exact trim/gain/amounts, then restored the observed enabled native
  noise like rule (threshold 100) and enabled jumpscare follow. Never restore
  the stale two-row pre-recovery JSON. Normal user progress stage 2 / WIN 1
  must not be replaced by isolated test progress.
- Evidence and protected recovered settings digest live under
  outputs/last-call-market-rear-stage-20261206. Pure policy tests, injected
  native QA and real physical keyboard/LIVE observations remain distinct.

## Latest corrections: per-campaign WIN, optional carry and +20% speed

- Stage HUD/B/final uses schema-4 campaignWins, starting zero for a new ten-stage
  series. Old signed historical wins remain preserved separately for custom
  mode; old -15 must not appear as a new stage-one balance. New campaign deaths
  still subtract one and may become negative. Explicit final Restart resets
  current campaignWins to zero, stage one, preserving historical totals.
- B Hediye devamlılığı is an immediate persisted boolean, DEFAULT OFF. An
  ended round retires its epoch. Off cancels old active/queued effects and
  records terminal cancelled receipts; they must never replay after respawn.
  On retains pending work. A genuinely new gift arriving AFTER death belongs
  to the new epoch, waits safely through the death screen, then runs once.
  Do not silently discard newly sent death-screen gifts with known current
  epoch. Unknown legacy backlog is marked stale; old dispatch digests stay
  unchanged. Receipt cancellation is terminal in the bridge, never an error
  that resends the effect. Reconnection keeps the original enqueue epoch.
- Existing gift, sound, like/follow mappings are not replaced by QA fixtures.
  User declined further recovery of missing old mappings and will re-enter
  them. Do not invent their selections or merge unrelated test bindings.
- Monster multiplier is now 2.07 (1.725 x1.20); sprint multiplier 1.344
  (1.12 x1.20), observed sprint ~7.3926 and native Hunt 12.42. Walk/sneak,
  jump/burst distance, silent-to-AI footsteps and stage count/time stay intact.
  Changes remain base-relative, never compounded each stage or reconnect.

## Latest 6 December ten-stage difficulty (supersedes fixed-five/600s loop below)

- Default stagedDifficulty=true. Stage n (1–10) lasts (n+4) minutes with n+2
  actual native blind monsters: first 5m/3, last 14m/12. One living physical exit
  gives +1 signed WIN and advances one stage; a completed final death gives -1
  WIN and drops exactly one stage, floor 1. Partial life loss does not drop.
- Schema-3 survival progress commits signed WIN and stage in the SAME atomic
  result; schema 1/2 totals migrate unchanged to stage one. Stage progress
  survives normal close/reopen. Gift/like/follow/sound bindings are untouched.
- All nonterminal next rounds (including death) run immediately at the safe
  centre. Adjust native population only at boundaries, 3–12, with dynamic
  bounded patrol sectors. Preserve primary identity, native hearing/nav/physics,
  purple cached appearance and speed 1.725; new stages never compound speed.
- Generic selected female stage_next plays for entering stages 2–9; stage_final
  replaces it entering 10; stage_retry encourages after death; campaign_win
  follows the tenth living exit. Same selected 02 voice, brisk tempo; all four
  presentation-only and echo-gated. Existing welcome/good_luck/minute/custom
  escape clips remain. Do not read stage numbers aloud with mismatched clips.
- Tenth stage COMPLETION (not entry) displays YAYINCI HEPİNİZİ ELEDİ, freezes
  clock/creatures/player/action execution and waits for OYUNA BAŞTAN BAŞLA.
  That button atomically resets stage one, restores 3 lives/5m/3 creatures and
  starts its countdown; signed WIN history and all saved bindings remain.
- HUD: WIN directly below timer, 22px, then P hint, ZORLUK n/10 + creature count,
  ten bounded markers and larger lower TikMnG. Card max 400x220 reference.
- B WIN/Süre settings keep old custom duration saved. Standart 10 Etap is the
  default; disabling explicitly uses the prior custom time/five-creature loop.
  Disabled time inputs explain this; Apply never replaces unrelated drafts or
  saved actions. Tests use isolated outputs data, never the user's action file.

- Original `D:/SteamLibrary/steamapps/common/Last Call Market Demo` is read-only.
  Use a private owned preview in outputs/last-call-market-preview-0.1.0/game.
- Steam app 5603940, build 27148530; Unity 6000.6.5f1, Mono managed runtime.
- Preserve original physics, navigation, blind-monster hearing/search and game
  sounds. Gift sound playback must emit a real native NoiseSystem event from
  the player's game object at the actual position. Audio alone is not proof
  that AI hears a sound. A stale position or wrong source scene is invalid.
- Audible action pulses also call MarketMonsterDirector.HearActionSound: each
  pulse enters all five native heard lists once, without a distance cap, as an
  unattributed lure (PlayerIndex=-1). Native Investigate runs at native HuntSpeed
  (currently 10.35 = native 6 x 1.725), then native Search on arrival at the emitted point. Never
  attach a live player target or follow silent movement. Keep only five latest
  slots; undelivered pulses expire after one second. Skip QA pause, paused AI,
  catches and stun/contact states. Microphone capture/device/PTT stays native;
  its sensitivity and positive-sample lure extension are specified below.
  Player movement is silent to AI under the movement exception below.
  Gift jumpscare and story narration are presentation only: they never emit
  native noise or action hearing. Both temporarily gate microphone capture
  with a short echo tail. Ordinary audible gift sound actions still attract AI.
- Foundation is a private offline solo sound-survival mode: no shopping goals,
  no stock shift timeout/clock-out, unlimited stamina. Hide stock gameplay HUD without
  destroying or disabling gameplay/network simulation. Keep normal catches.
- User's silent-movement preference: PlayerMotor.NoiseFor returns zero for all
  gaits, including sprint and sneak. Preserve actual footstep audio through
  NoiseSystem.Emit with zero loudness and the native SoundId; MonsterAI.OnNoise
  ignores zero. Filtering Footstep SoundIds alone is insufficient because sneak
  can use SoundId.None. Custom jump landing also emits zero instead of six.
  Keep physics, unlimited stamina, microphone and ordinary gift/noise hearing.
  QA qa_move sets the real Fusion Sprint bit and audits actual step loudness,
  counts, gait and speed. tests/silent-movement-native.ps1 passed: walk/sprint
  speeds 3.5/5.5, stamina 1, actual walk/sprint/landing maximum loudness zero,
  all six stayed in Patrol during movement; an actual WAV still reached all six.
  Build/full release gate passed; evidence is silent-movement-native-result.json
  and outputs/last-call-market-code-check/silent-movement-gate.log. No real LIVE
  test or original Steam changes.
- User's latest 6 December entrance: after loading, show TikMnG — Korku Seansı
  over the full-bleed original horror artwork, large title, no enclosing purple
  card. Oyuna Başla admits the native offline lobby exactly once and starts the
  escape clock when gameplay enters. LIVE/actions and native settings open from
  the same entrance; closing them returns there. Native settings may hide their
  parent pause root: treat either visible root or settings panel as open.
  The optional female announcer is explicitly selected voice 02-tok-otoriter:
  welcome once at ready entrance, short good_luck immediately on Start. Preload
  both local clips before clicking; suppress microphone echo, never AI noise.
  In gameplay P toggles only the clock; five creatures still patrol while it is
  paused. Latest user correction: EVERY admitted/new round runs automatically,
  including after death and after a WIN. Only initial entrance waits for Start.
  Preserve manual P pause/resume, settings, gift rules and signed WIN.
  Four selected female clips now include one_minute and escape_win. Actual
  living exit says Tebrikler yayıncı...bu seferlik ucuz atlattın... while the new
  centre-started round already counts down. A timer reaching zero is not a WIN.
- TimerKeyLatch combines Input System/Win32 press and hold/release edges with
  a 200 ms refractory interval; one P press must never toggle on adjacent
  frames twice. Consume edge state even when input guards block toggling.
  QA creature pause is test-only instrumentation, never the production default;
  pausing the escape clock with P must not pause the creatures.
- User's 5 December survival loop: default to 600 seconds, continuously warm the
  top-centre timer to red; final 60 seconds are clearly red with small readable
  shake. The full WIN label shows the persistent total; small TikMnG branding
  sits in the lowered compact timer presentation, with no heavy orange frame.
  Zero only opens the physical exit. A living player must cross its opening
  from the interior to win once. Death before exit gives no WIN. Clean restart
  uses the saved escape duration and locks the exit; stored WINs and B rules persist.
- Successful escape immediately starts the next survival round on the same
  loaded map, without native victory/death camera, results screen or lobby.
  Start on connected clear floor at the whole store's geometric centre; native
  navigation and the real player capsule must permit the position. Full three
  lives and the saved escape duration reset; WIN and B settings persist. The
  same five native monster objects restart patrol at safe positions, without
  growing the count.
- User's 6 December WIN rule: each completed living exit adds one WIN; each
  final native death (all lives exhausted) subtracts one WIN. Zero may become
  -1; 1 becomes 0. Ordinary hits, health-removal gifts, jumpscares and the timer
  reaching zero do not change WIN. Persist signed schema-2 progress atomically
  with the round result before leaving the failure sequence. Repeated failed
  frames/reload may not deduct twice. Preserve old schema-1 totals on migration;
  never clamp the HUD or persisted total at zero. Stored goal remains positive.
- Five original blind MonsterAI patrol throughout an active round; do not let
  them sleep/return to a dormant lair during silence. Their native hearing,
  last-heard destination, search, contact and navigation remain authoritative.
  No sight-driven Rifleman, fake wake-up noise, or spawn on the player.
- User's 6 December difficulty adjustment is five creatures and 1.725 times native
  movement speed, including Hunt (previous 1.15 x 1.5). Use five sectors of the bounded 3x2 patrol grid and preserve safe
  starts; LIVE reconnects never duplicate the population or speed multiplier.
- Initial lives are three. Can artır adds the configured count and expands
  capacity/death chances; Can azalt immediately removes up to that count,
  including during recovery, but always leaves at least one life. At one life
  it does nothing, regardless of amount. Only native contact Hit can take the
  last life; gift/like/follow/test health removal must never invoke Kill.
  Both actions use explicit life units.
  Dead players cannot be revived by Can artır; a new round resets to three.
- Each recoverable catch must play the original native PlayerView caught
  camera/face/grab/throw/audio and actual MonsterVisual CatchCount animation.
  It then consumes one life, restores the player at the contact position and
  Latest correction relocates ALL FIVE native objects to connected far floor
  after each life loss, targeting ~100m from the player, with 8m mutual spacing;
  on a small/blocked map use the farthest genuinely connected safe point rather
  than leaving the map. Preserve network identities/population. The last life
  first plays the same full native grab/throw while still in ShiftActive, then
  invokes native death/failure; the death UI skips its already-played catch delay.
  Filter native CollectPlayers contacts while catching/invulnerable or >6m away:
  suppressing Kill alone is insufficient because MonsterAI otherwise still
  increments CatchCount and plays Tag/audio. A 3.5-second recovery window prevents
  simultaneous monsters from consuming all three at once. Gift jumpscare is
  presentation with native creature audio and never calls Kill. During a real
  catch, block movement and B/ESC input, not the caught camera; briefly pause
  the other monsters so contacts cannot overlap. Restore input afterwards.
- After final native death, preserve the 5.5-second caught sequence, then fade
  to black with ÖLDÜN and Seni öldüren kişiler. Show only this round's real
  gift contributors, recorded once at first successful effect; ordinary tests,
  likes/follows and replays do not populate that list. It is a contributor
  list, not evidence that a gift caused the final contact. Bound the model to
  4096 senders/65536 IDs, visible tiles/owned portrait copies to 64 per page.
  Profiles must be CIRCULAR, never square; installed circle masks and three
  fixture portraits passed native rendering. All pages share the ten-second countdown.
  Then request native RequestNewRun(false)/ResetRun/RespawnPlayers/Revive;
  reseed at the safe store centre with three lives, locked exit and saved time.
  After death and after WIN the new configured countdown starts automatically.
- Health is bottom centre with dynamic rounded green/amber/red segments and
  exact current/capacity text; at most ten drawn segments represent high counts. The
  real native noise/microphone meter sits directly above it. Microphone defaults
  to open mode in this mod, using native selected/default input; native ESC
  push-to-talk choice persists separately from the original game's preference.
- Screen health feedback is presentation only: sparse translucent blood smears
  at the edges grow with missing-life fraction, centre stays clear. Actual life
  increases briefly glow green for 0.65s and reduce blood as health recovers.
  New round, entrance, B/native menu and death hide/reset effects; do not invent
  a healing flash on initial spawn or round reset. No input/raycast/AI coupling.
  Two 320x180 masks are made once during loading, reused without per-frame
  texture generation. Retain rendered green-frame evidence in 1Hz diagnostics.
- Microphone sensitivity uses calculation-only gain 4 and quiet threshold
  -52 dB (or a quieter native threshold), raw detector threshold about 0.000628.
  Positive actual native speech samples can emit a lure every 0.15 seconds;
  silence, closed PTT, dead/caught players and unavailable capture cannot.
  Do not amplify recorded audio or change Windows levels/device/native PTT.
  Actual user speech attracting the current five creatures remains unverified.
- MarketWindow initializes with DataRoot. Default is resizable 1280x800 with
  minimize/maximize; native maximize stays framed (MaximizedWindow), while only
  explicit Alt+Enter uses FullScreenWindow. Never exclusive fullscreen. Preserve
  normal size across mode/minimize changes. Never reapply saved resolution each
  frame: it undoes maximize. A scoped own-window procedure passes native
  max/restore, resize hit tests and size constraints to Windows; other Unity
  input/WM_SIZE/DPI messages remain native. Restore the previous procedure on exit.
  Private preview PlayerSettings.resizableWindow is enabled by a verified
  one-byte patch; never edit the original Steam asset. Keep its regression check.
  Own-PID Unity window only; atomically persist window-v1.json after 500 ms
  debounce, corrupt/missing settings fall back safely. Retain existing canvas
  scaling, game/LIVE ownership and vSync; default targetFrameRate cap is 60.
  Diagnostics use a bounded 300-frame unscaled-time ring (average/p95/max/spikes).
  Cached LocalPlayer/Director must retain Unity/native authority validity;
  rediscover at most every 0.2 seconds only when the cache is invalid.
- Shopping carts are not spawned. A larger physical exit opens at zero; an
  on-screen/in-world direction marker appears only in the final 30 seconds and
  remains while escape is available. The desktop mod shortcut is separate from
  the Steam demo shortcut.
- Space performs a grounded jump through the native NetworkCharacterController.
  Keep native gravity/collisions; temporarily relax RiseRules only within the
  local intentional jump movement. B/ESC menus, death and stun block jumping.
  Landing retains the footstep sound but emits zero AI loudness.
- Latest movement: sprint +12% (native 5.5 -> 6.16), walk unchanged. Double
  Space within 320ms adds one short 2m look-direction capsule-swept burst per
  jump, including upward; no transform teleport, no movement AI noise. Menu,
  catch/death/stun/focus guards and round cleanup remain. Hold RMB zooms; wheel
  changes zoom while held, releasing returns native FOV. No saved FOV overwrite.
- Native creature pigment maps are recoloured purple via one cached shared
  cloned material and two once-read texture maps. Preserve eyes/teeth/neutrals,
  normal/AO/mesh/physics/AI. No per-frame material/texture rebuilding.
- Countdown heading is KAÇIŞA KALAN SÜRE, then ÇIKIŞ KAPISI AÇIK at zero.
  Timer, WIN and small left TikMnG use the compact 400x128 reference HUD.
  Opening the gate also fades in the luminous inner panel and outward light;
  a new round resets both gate and brightness without awarding another WIN.
- B opens in the same process, never another desktop window. Gifts,
  Like/Follow and Tests are separate, saved rules persist atomically, test
  actions never modify saved rules. Reuse proven Carrot normalization/live
  ownership/profile modules. No fabricated live success or users.
- Every gift row has Dene beside Ses ayarı/delete. It validates the current
  draft action/amount and sends a separate snapshot including soundId,
  durationSeconds and volumePercent, without requiring a gift or saving.
  Stop hover audition, apply the actual test action and close B; never mutate
  saved rules. Empty-sound local noise, jumpscare, reverse mouse and health
  actions keep their own quantities/units.
- Kaçış / WIN ayarı is an in-panel modal beside + Yeni Eylem. Root settings
  escapeSeconds=600 (1–86400) and winGoal=10 (1–100000) persist through
  the same settings file; minutes 0–1440 plus seconds 0–59 must total 1–86400.
  Uygula immediately saves these two fields and applies the new active
  remaining time/limit without an additional Eylemleri Kaydet click. Preserve
  unrelated gift rules/drafts. WIN goals do not stop
  continuous rounds. Modal ESC/navigation/hover cleanup matches other B modals.
- Gift jumpscare audio uses fixed 200 percent gain, independently of a row's
  default 180-percent sound setting. Show the sender portrait over the creature
  face when ready; otherwise retain the original creature face, never a prior
  sender's image. The bounded avatar cache holds 16 entries with textures at
  most 512 pixels per side; keep download/size limits and original fallback.
- User's selected sounds are now explicitly authorized; exact catalog IDs and
  verified sources live in assets/sounds/catalog.json. Do not add unselected
  sounds or invent gift mappings. Missing sounds must not be reported played.
- User's 5 December sound request authorizes a private numbered audition list,
  not automatic gift mappings. Preserve source/license and let the user choose.
- B has named sound actions with per-binding startSeconds/endSeconds,
  durationSeconds and volumePercent for gifts/likes/follows; tests keep
  independent values. Two trim handles choose an actual cropped PCM segment.
  End 0 means the file's end; duration 0 plays the selected segment once;
  explicit 0.1-120 seconds cuts/repeats only that segment. Old 0/0 trim values
  retain the full-clip behavior. Default volume is 180 percent, adjustable
  0-300. Oynat/Durdur explicitly auditions the selection without AI noise or
  saving; keep hover auditions too. Saved values survive reopening.
- Gain is applied in MarketSoundGain.OnAudioFilterRead; AudioSource.volume
  alone clamps at 1 and cannot implement 180 percent. Assets retain source
  gain. A soft peak ceiling avoids flat clipping. Never raise Windows/master
  volume to implement the user's per-effect gain setting. Muted effects emit
  no native AI noise. Audible effects emit at the player's current position.
- Sound actions audition on pointer hover. Every selected sound binding has a
  small inline draggable volume slider directly below its action; new rows use
  the same layout. The gain changes without restarting the active audition.
  Audition is separate UI audio: no NoiseSystem, receipts, gifts or settings
  writes. Leaving the action, switching tabs/pages/modals, closing B or losing
  the panel stops it; a cancelled file load cannot start late. One audition
  source at a time. Explicit action tests still exercise native AI hearing.
- Selected original auditions are 3 (creature crying), 4 (donkey), 5 (laughter).
  Preserve these identities/files. Further choices should be short, punchy,
  bass-forward funny-moment sounds, roughly 1-5 seconds, not long ambience.
  New short auditions are numbered 16-27 to avoid reusing earlier identities.
- Timed reverse mouse is a separate action. Invert only actual mouse look X/Y,
  never movement or menu cursor. Seconds are explicit in gift/like/follow and
  Tests. New units extend remaining time; duplicate events do not. Expiry and
  new rounds restore normal look without changing sensitivity/invert preferences.
  Reverse mouse must not wait behind a long audio effect or jumpscare queue.
- Custom settings/receipts live under separate TikMnG/LastCallMarket/v1 data.
  Test records do not enter real LIVE. Duplicate delivery never starts a sound
  twice; genuinely new gift units may each start an effect.
- Bridge atomic rename retries only EPERM/EACCES/EBUSY for the same flushed
  temporary file: at most eight attempts/180 ms wait. Never replay an action,
  delete the old valid journal, hide permanent errors or report recovery as
  proven real LIVE delivery without a new observation.
- User explicitly selected audition 1 (young breathy frightened fictional male)
  on 6 December. Fourteen local PCM16 lines use the same reference timbre and
  scene-specific acting. They are installed in normal private preview and QA
  data, with the selection persisted. No other narrator may be substituted.
  Story speech never attracts AI and uses its own channel/echo gate. Reactions
  are sparse (every third gift, now 39-second cooldown, about 15% more often);
  close_call follows actual recoverable catch, quiet alternates after 104 seconds
  idle. Early scene cues are 13/39 seconds. Male channel gain is now 1.25 and
  female gain 1.15 with the existing soft peak ceiling; Windows/master untouched.
  One-minute female warning fires once on downward 60-second crossing, not for
  initially short rounds or duration edits. New round clears cue policy.
- New loud male lines: first real recoverable catch per round shouts Ne oluyor
  lan burada! during the native caught camera, once with priority over ordinary
  speech. Subsequent catch callbacks/catches cannot repeat it. Native catch audio
  and animation remain. gift_help joins the existing every-third-gift/45-second
  sparse response rotation: İzleyenlere söyle, artık bir şey atmasınlar! Korkuyorum!
  The 30-second warning is now Nerede lan bu çıkış?!, end-threshold once per round.
  Shouting is acted by the same selected man; it never emits native hearing noise.
- The warning above health is centred YARATIKLAR SESE GELİR, 21px reference;
  native meter width 300 and height 11. V toggles microphone. The separate
  MİKROFON AÇIK/KAPALI · V label is centred BELOW the health bar; the warning and
  meter stay above. Actual saved/toggled state drives the caption.
- B header always shows WIN current/goal and a prominent AYARLAR button, on all
  three tabs. WIN ve Süre Ayarları also shows current total, goal and remaining;
  updates apply/persist immediately while preserving unrelated unsaved rules.
- Compact notifications use a rose frame, circular sender, clear action and gift
  image/name; 2-second instant lifetime, sound duration or authoritative reverse
  countdown. Maximum five; oldest evicted. First effect shows immediately.
- Latest jumpscare revision uses the native MonsterTag/monster_tag_01 close
  attack cry at 200% and a faster/closer face rush, natural pitch, no music or
  unrelated synthetic stinger. Native gain/portrait/no-AI/health isolation stays.
- Keep decompiled original code and copied Steam assets private under outputs.
  Do not publish them, bypass ownership checks, or claim standalone rights.
- A real offline opening, B interaction, stamina run and native hearing/search
  probe are required separately from pure tests before calling this ready.
- P combines Input System and native keyboard signals through TimerKeyLatch.
  Neighbor-frame signals from one press must not start and immediately stop
  the clock. Keep its edge/hold/release and 200ms deduplication regressions.
  QA pause is never persisted or enabled by a normal desktop launch. Do not
  leave a paused QA session as the user's playable preview.
- Historical validation below predates the latest immediate-apply, 1.725 speed,
  death screen, microphone and window changes; it does not override them.
- Earlier native UI QA saved 0m30s / 12 WIN without changing the active
  600-second limit; a real exit crossing reached WIN 15 and the next round
  used limit 30 with running=true. Injected P started once and paused once
  (keyPresses=2). This is game UI/native input evidence, not a physical-keyboard
  session or real LIVE delivery. Jumpscare portrait QA used a fixture; actual
  gift/profile delivery remains untested. Evidence paths are in TECHNICAL-NOTES.md.
- Hearing update: main reports 67 managed-native hearing checks and the rebuilt
  full gate passed. Manual scene QA: Mario 0.5 seconds produced two pulses /
  12 deliveries; all six investigated the exact point at agentSpeed 6.9.
  Formal action-hearing-native-result.json now has passed=true: all six moved
  toward the sound at HuntSpeed 6.9, including ID 1027 at least 100 m away,
  retained the sound point after silent player retreat and arrived/searched.
  Replay, mute and UI preview caused no attraction. QA teleported only the
  player, never the AI; this was not real LIVE. Final catch rerun on the new
  DLL passed: two 5.5-second native presentations, 2891 native frames, one life
  consumed after each animation, contact-position return and catcher relocation,
  health gifts/duplicate suppression and final native death. QA was closed;
  its microphone override was restored to false. Previous normal-session-final.json
  confirms two P presses each toggled once and all six moved with QA pause false.
  That normal-session evidence predates the silent-movement change; its separate
  native movement test and full gate now passed. Main closed QA, restored PTT
  false and reported the normal launch; do not carry QA pause into gameplay.
- Latest evidence at this documentation handoff: final-death-gate.log passed
  (30050 survival checks, 29 bridge tests, 14 storage tests). The initial real
  @mrdailesi observation yielded 4 gift/8 comment/6 like callbacks and 18 avatar
  observations before live-status.json rename EPERM. Main's subsequent report
  confirms stable real LIVE events and the storage EPERM fix. Real avatar
  retrieval remains broken: downloads=0, failures=7; Mencius added cache
  diagnostics, with rebuild/retest pending. Real gift portrait rendering is
  unproven; the 512px portrait / 1.6s / 200% scare check used a fixture.
  Circular mask patch is ready, not installed. Final native results will follow.
  No GitHub, Launcher or original Steam changes are part of this handoff.
