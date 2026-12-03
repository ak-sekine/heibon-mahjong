# Issue #75: development Pages publication candidate

This candidate adds a fail-closed, explicit `development-pages` publication target. It is not a publication record and does not assert that the Cloudflare project, Environment, or credential exists.

The candidate artifact is built once by `build:dev:root`, carries the source SHA and configured development Worker URL, is retained for 90 days, and is checked by artifact ID, run SHA/attempt/name, expiry, REST digest normalization, ZIP bytes, fixed manifest/SW identity, and the exact `heibon-mahjong-dev.pages.dev` project response. A Git-connected Pages project or unknown production branch stops the job. The publish command passes the returned production branch explicitly.

## Evidence supplied by the owner

- Development URL CPU game, reload recovery to the same table, and discard: reported OK by the owner on 2026-12-04 JST.
- Home-screen launch followed by airplane mode and Wi-Fi off, then offline CPU game: reported OK by the owner on 2026-12-04 JST.
- Device and iOS versions: not reported.
- Development Worker publication and version evidence: supplied separately by the owner; this candidate does not re-publish or query it.

These reports are owner-provided real-device evidence and remain distinct from GitHub Actions Chromium/WebKit checks. Actual Cloudflare Pages API/project state and a new Pages publication are not verified by this candidate work.
