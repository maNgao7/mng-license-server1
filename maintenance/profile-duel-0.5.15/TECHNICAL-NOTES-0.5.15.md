# Teke Tek Profil 0.5.15

Adds an in-app bar preview directly below the separate bar-copy row. The local read-only iframe uses the existing widget renderer and the same round's SSE snapshots, with no control key, no editor and no extra LIVE connection.

Only the local preview marker displays the zero-value bar before profiles are selected; no synthetic profiles or scores are written. The copied profile and bar URLs do not contain the marker and retain their empty-source behavior. Selected gifts, scores, lions, pause and end-of-round presentation use the existing renderer unchanged.

Regression coverage in split-widget.test.mjs verifies empty preview versus empty copied source, default Rose/TikTok images, no control key or phantom players, same gift scoring with one LIVE subscription, correct placement and compact-width containment. Existing 0.5.14 presentation/scoring contracts remain in force.
