# Launcher 8.0.14

Korku Seansı preparation now authenticates unchanged installed support-file identities against the signed private-copy receipt, avoiding repeated byte hashing on each warm start. Changed identities, missing keys, forged receipts and changed package indices force actual verification; unknown fresh Steam builds remain rejected. Original ZIP bytes are always hashed.

Only lib/market-package.cjs and the two game package catalogs change in production runtime compared with 8.0.13. Existing dependency lock, other game loaders, LIVE ownership, widgets including Lazer gift bar, profile selectors and renderer stay byte-identical. Saved settings and action bindings are preserved.

Final Launcher gate: 677/677 passed, no skips. Packaged ASAR source bytes and setup/portable integrity are recorded alongside this note. Exact game installation/native opening evidence lives with carrot-planet-0.1.8 and korku-seansi-0.1.3. Native warm Korku launch is about ten seconds on this test machine, not an instantaneous-start guarantee. No actual TikTok LIVE test is claimed in this release.

Roll back the catalog/Launcher version together if needed; preserve AppData and already authenticated game copies. Render deployment remains user-owned.
