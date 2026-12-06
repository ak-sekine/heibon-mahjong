# Issue #72: Third-party license UI and independent Pages release

## Final verified release

- Source and deployed release SHA: `89316890b6841f3eaf31202407273630eed54707`
- Candidate verification: [Actions run 47603368529](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47603368529)
- Development Pages publication and artifact comparison: [Actions run 47609518958](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47609518958)
- Main push verification: [Actions run 47613011968](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47613011968)
- Production Pages publication: [Actions run 47616546242](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47616546242)
- Production artifact: ID `15973793831`; ZIP SHA-256 `193fa6d6a8ffcf775970bdf64963f90875efa86c20ba21d2c99968dfdffd6a6f`

The production run passed the required Chromium/WebKit groups, isolation, local-online, and audit gates. It published only production Pages; Worker and development Pages publication jobs were not used in that run. The published URL was checked against the same artifact: 18 retrieved files and the root matched. The release metadata contained the production SHA and production Worker URL. The PWA manifest used `/heibon-mahjong/` for its scope.

## License notice and UI evidence

- `THIRD-PARTY-NOTICES.txt` is served in both the production and independent development Pages releases.
- Notice SHA-256: `a77a1c089806b39ad339535bdf3677f636c91d96693e8ad7b11fe733f650ea64`
- The game menu opens the notice in an in-game dialog, in Japanese and English, without changing the game state. The text is displayed as text content and remains available in the updated PWA/offline CPU path covered by the browser gates.
- `#license-close` keeps a minimum CSS size of 72px by 44px, uses the shared inherited font styling, and was checked against the existing dialog close-button typography. The owner confirmed the development dialog, notice text, and final close-button text size on iPhone.
- The owner separately confirmed development-PWA update and offline CPU operation on iPhone. This is distinct from the automated Chromium/WebKit checks.

## Scope and remaining unverified items

The existing itch.io package behavior remains unchanged; the Pages-only license menu/dialog is not added to that package, while its existing notice handling is retained. The Vite update path must continue to preserve the notice bytes and the release audit must continue to compare the notice and deployed files; this record does not change that procedure.

The existing PWA icons and any other third-party asset rights were not reclassified or resolved by Issue #72 and remain a separate rights-confirmation item. iPhone offline notice display and a second production interaction were not confirmed; they are not represented as automated or successful real-device checks here.
