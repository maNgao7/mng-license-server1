# Korku Seansı readiness fix — 8.0.11

The installed Launcher 8.0.10 and mod 0.1.2 reproduced `Market bridge: TikTok yayınına bağlanılamadı...` before the new owner could start. The preserved game directory contained a failed owner heartbeat roughly 42 minutes old. `waitForReady` threw its error before checking the record's timestamp or owner PID.

The readiness loop now validates the current start time, maximum age, bounded clock skew, schema and current owner PID before accepting either a fatal error or success. Fresh durable errors still fail visibly. No mod, native pin, saved action, score, voice, gift mapping, subscription, connection setting or participant state changed.

The five new tests cover an old failed launch, a different owner, a future timestamp, a current genuine error and an obsolete success. Four failed before the fix; all five passed after it. The complete Launcher gate passed: 635 passed, one optional package test skipped. Packaged source bytes match the staged source.

On the user's existing installation, the old transient heartbeat was moved to a local diagnostic backup while no native Market process was running. The ordinary installed Launcher Oyna button then opened the real Korku Seansı menu with Bağlı değil. The saved gift/action panel was inspected and closed without saving. The twelve-rule settings SHA-256 remained unchanged. The game was left open at its title menu. This is an actual installed UI opening check, not a real TikTok broadcast/gift test.

Lesson: installation-upgrade tests must preserve prior control/diagnostic files, including failed sessions. A clean package plus a nonempty saved account is insufficient to exercise this path. Never infer launch failure from an unauthenticated historical diagnostic record.
