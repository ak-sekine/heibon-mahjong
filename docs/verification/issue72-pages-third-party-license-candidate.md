# Issue #72 Pages third-party notice candidate

This is a candidate-branch verification record for Issue #72. It does not
claim a production or development Pages publication.

## Source and distribution boundary

The browser-delivered third-party code identified for this change is Vite's
`7.3.7` modulepreload helper, which is present in the Vite-generated browser
bundle. The build-time Vite package is also used by the existing itch
packager, but is not itself copied as a runtime dependency. The existing #46
check pins the installed package to the lockfile, MIT metadata, and the
original `node_modules/vite/LICENSE.md` SHA256
`a77a1c089806b39ad339535bdf3677f636c91d96693e8ad7b11fe733f650ea64`.

This candidate reuses that exact check. Production and independent
development Pages builds write the original bytes as
`THIRD-PARTY-NOTICES.txt` at the legal root of each origin and include that
path in the same PWA precache and content-versioned cache digest. The itch ZIP
continues to use its existing relative root notice and PWA exclusion rules.

## Verification

- Focused tests: `node --test tests/pwa.test.mjs tests/itch-package.test.mjs tests/environment-workflows.test.mjs tests/validate-production-pages-source.test.mjs` (35 passed).
- Production build: `npm run build` succeeded. The generated notice matched the installed Vite license byte-for-byte and SHA256; the production SW precache contained `/heibon-mahjong/THIRD-PARTY-NOTICES.txt`.
- The PWA tests cover production, development root-base output, exact notice bytes, precache inclusion, and production missing/tampered notice rejection. Existing manifest IDs/scopes, cache prefixes, Worker isolation, and itch ZIP tests remain covered.
- At inspection time, the production Pages notice URL returned HTTP 404, so the currently published main artifact predates this candidate. The development Pages notice URL could not be checked because the environment proxy returned HTTP 403 before reaching that origin. No publication or settings change was attempted.
- Chromium/WebKit, iPhone Safari, and the newly generated candidate on either live Pages origin remain unverified here; the existing Actions browser matrix is required for the candidate.

Unknown third-party rights outside the identified Vite helper were not inferred
or changed.
