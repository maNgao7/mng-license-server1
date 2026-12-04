# License storage recovery — 4 December 2026

## Evidence and diagnosis

Read-only Render application logs in Azad's workspace showed the new process loading the GitHub license backup at 17:59:40, the previous process updating it at 17:59:41, and the new process reporting an unverified license backup at 18:00:11. The original warning did not include the upstream HTTP status. No live license, payment, environment variable, plan or deployment was changed during diagnosis.

The same sequence was reproduced against the real server with an isolated mock GitHub Contents API: another writer advances the revision after startup, the next PUT receives HTTP 409, and the original code permanently leaves `githubBackupReady` false. New license creation then returns 503. There is no license-count limit in the administrator creation route. The upstream conflict in production is an inference from these logs and the reproduced code path, not a directly logged HTTP status.

## Change

- The serialized license transaction prepares its base before staging. A disabled writer re-reads and decrypts the latest backup, validates its schema, and restores readiness only after that succeeds.
- Only an explicit rejected revision (HTTP 409) can reapply the operation, up to three total attempts, each against the freshly verified base. Existing licenses, revocations and commerce records are retained. A stale snapshot is never simply force-written with a new revision.
- A missing, corrupt or inaccessible backup remains an error. An uncertain write is not replayed. Existing confirmation of an identical successfully committed encrypted body after a lost acknowledgement remains intact.
- The warning now includes the safe upstream status, without credentials or backup contents. Disk-mode behavior, license durations, capacity rules and payment settings are unchanged.

## Verification

Both new real-server reproductions failed with the old source and passed after the change. The tests preserve 23 existing records while creating a 24th record exactly once across restart; reject an unreadable changed backup without overwriting it; recover from a later valid backup without restart; and create an unlimited-duration license. Unit tests cover bounded conflicts, retained state, no replay of an uncertain write, subsequent queue recovery, and a failed refresh that never runs the requested mutation.

The focused transaction/payment regression suite passed 16/16 with mock providers only. Full release-gate results are kept with this note. No real purchase or live license creation was performed. This is a server-source fix; no installer/game archive changes are needed. Render rollout remains with the user. Reverting the source commit is the code rollback; no license data migration is performed.
