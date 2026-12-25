TikMnG 8.0.33 adds the separate profile-arena registration and full Windows
game package support. It reuses the proven shared LIVE Post VS adapter with
an isolated game id, save directory and overlay namespace. It opens the
game's source from resources/app and supports local preview/rehearsal plus
the three approved public widget views. Existing duel/tournament policies
and all 16 previous game records are preserved.

Seven adapter checks passed. The seven changed source files, including the
landscape cover, match the actual prepackaged app.asar. Artifact bytes and
SHA-256 values are recorded in package-proof.json. The final game descriptor
is embedded in lib/published-games.json. No other game or user save was changed.

Render deployment remains with the user. The game and Launcher releases are
published together; only the Launcher v8.0.33 release is marked latest.
