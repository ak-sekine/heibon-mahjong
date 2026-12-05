# Issue #75: development Pages publication candidate

This candidate adds a fail-closed, explicit `development-pages` publication target. It is not a publication record and does not assert that the Cloudflare project, Environment, or credential exists.

The permanent GitHub setup is the `pages-development` Environment with selected branches/tags restricted to `issue/*`; no Required reviewers were configured at the time of the verified publication. `CLOUDFLARE_DEVELOPMENT_PAGES_API_TOKEN` is the Pages Write credential by name/purpose, stored in that Environment only; its value is never recorded. The owner registered it, and [Actions run 47279986595](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47279986595) successfully published the candidate to the fixed URL and completed the source-SHA/full-asset audit. The workflow accepts only an explicit `workflow_dispatch` on the repository's `refs/heads/issue/*` branch, with `publish=true`, the development-pages target, the exact SHA, and all required gates successful. GitHub Environment rules are operational configuration and are not claimed by this source file; no repository or Cloudflare settings were changed for this candidate.

The candidate artifact is built once by `build:dev:root`, carries the source SHA and configured development Worker URL, is retained for 90 days, and is checked by artifact ID, run SHA/attempt/name, expiry, REST digest normalization, ZIP bytes, fixed manifest/SW identity, and the exact `heibon-mahjong-dev.pages.dev` project response. A Git-connected Pages project or unknown production branch stops the job. The publish command passes the returned production branch explicitly.

The separate production Pages candidate uses only the same-run `pages-dist` artifact, verifies the `/heibon-mahjong/` manifest/SW and production Worker reference, and uses the standard GitHub Pages upload/deploy actions. It is manual-dispatch/main-only with `production_validation=full`; candidate pushes and the legacy `pages` target do not select it. It does not combine a development artifact, old `/dev/` subtree, guide, or redirect. Historical `/dev/` records are retained, but no migration or cleanup is implemented here.

The candidate caller now rejects the retired shared `pages`, `both`, `auto`, and Pages-resume requests explicitly; it does not translate them into Worker publication. The reusable recovery implementation and historical records remain in place for separately controlled recovery work, but the normal caller cannot invoke the old shared Pages publication.

## Evidence supplied by the owner

- Development URL online room creation, reload recovery to the same table, and discard: reported OK by the owner on 2026-12-04 JST; this is separately verified real-device evidence, not a claim about the just-published SHA.
- Home-screen launch followed by airplane mode and Wi-Fi off, then offline PWA CPU game: reported OK by the owner on 2026-12-04 JST; this is separately verified real-device evidence, not a claim about the just-published SHA.
- Device and iOS versions: not reported.
- Development Worker publication evidence: [run 47143148124](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47143148124), version `be9966fe-9574-4a4a-8a78-632843ee47d1` (GitHub-verified). Development Pages manual ZIP `085193b6`, iPhone Safari checks, and Chrome resume/打牌 evidence remain owner/Dot evidence respectively; they are not conflated with this candidate's CI.

These reports are owner-provided real-device evidence and remain distinct from GitHub Actions Chromium/WebKit checks. Actual Cloudflare Pages API/project state and a new Pages publication are not verified by this candidate work.
