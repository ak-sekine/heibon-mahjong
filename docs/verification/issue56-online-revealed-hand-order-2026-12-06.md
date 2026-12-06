# Issue #56: online revealed-hand order

## Scope and evidence

Baseline: `38c22f7796d12cac08e9d627c0ed4de9d57d48de` (current `main` at investigation time).
Issue #56 reports that a hand revealed after ron can appear in a different order on the
table and in the result detail. The original PC image does not identify the browser,
online/offline mode, or build SHA, so this record does not claim to reproduce that exact
session.

The source-level rendering path was deterministic: `createPlayerGameView` preserved the
received/physical order in `revealedHand`, `game-controller.ts` rendered that array
directly for the public table, while `result-content.ts` sorted a display copy. Thus the
same public hand could have different visible orders without changing game state.

## Candidate change

`sortPublicHandForDisplay` is now the shared display-only comparator for the public table
and result detail. It orders suited tiles man, pin, sou; then honors; and uses red-tile
and stable tile-id tie-breakers. The helper copies before sorting, so the public view,
received state, scoring, melds, communication, and ordinary tile selection are not
mutated. Existing #53 offline table behavior remains covered by its existing tests.

The regression fixture includes mixed suits, adjacent duplicate tiles, a red five, and an
honor. It checks the expected order, no missing/duplicate IDs, and that the input remains
unchanged. Existing online tests continue to cover ron/tsumo, multiple ron, CPU public
hands, reconnect/recovery, and round transitions.

## Verification

- `node --test tests/online-game.test.ts`: 28 passed.
- `npm test`: 1691 passed, 0 failed.
- `npm run build`: passed; the PWA build completed.
- `git diff --check`: passed.
- `HEIBON_ONLINE_PUBLIC_HAND_ONLY=1 HEIBON_BROWSER=chromium python tests/browser-online-waiting-room.py`: passed. The actual online controller DOM compared the bottom public hand with the result dialog, including the winning-tile marker.
- Candidate browser CI: pending push (Chromium/WebKit jobs must still run).

No hidden mode, test room, or production backdoor was added. A normal user-level
confirmation can use the existing production entry point: join or create an ordinary
online room, complete a ron, compare the bottom public hand immediately after the win
with the result detail, then proceed to the next round and reconnect. This was not run
against the live production site in this candidate turn, and the original user's PC
browser/session remains unverified.

## Remaining checks

The old rendering path was confirmed by source inspection rather than a second browser
run: the old controller rendered the received order directly, so the new DOM fixture is
expected to fail before this change. A real old-build browser run was not performed.
The candidate CI must verify the existing Chromium/WebKit gates. A real PC recheck is
still needed to connect this deterministic source reproduction to the original report;
no claim is made here about iPhone or a particular live build. Main integration,
development/production publication, and Issue updates remain intentionally out of scope.

## 2026-12-06 owner confirmation and published-client evidence

- The current client fix is `afa0ed9f7679a117acf4fa31cf47351cacad3de1`.
- Candidate verification run: [47621702047](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47621702047).
- Main verification run: [47623106606](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47623106606).
- Production Pages run: [47625661093](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47625661093).
- The production publication audit matched the root and 18 delivered files byte for
  byte to the verified artifact.
- The earlier diagnostic screen was from development Pages SHA
  `89316890b6841f3eaf31202407273630eed54707`, before the current online hand-ordering
  fix. It is not evidence about the current published client.
- The owner confirmed on an iPhone using the production GitHub Pages site that, after an
  online chiitoitsu ron, the fourteen tiles at the bottom of the table were adjacent as
  seven pairs. This is the accepted real-device confirmation for the reported symptom.
- The current online client uses the shared online rendering path. The fixed current
  client online left-seat CPU-tsumo fixture and Chromium/WebKit automation are normal;
  the fixture is not the user's original device session.
- No CSS/PC-specific cause was found, and the original PC session was not reproduced.
  The owner therefore did not perform a separate PC check; this is not treated as a
  missing acceptance step because the symptom is not established as PC-specific.
- The iPhone confirmation and Chromium/WebKit automation are confirmed. A separate PC
  device check, the original PC session, and a cache-specific reproduction remain
  unconfirmed.

Issue #77 (wall exhaustion) and Issue #76 (concealed-kan orientation) are outside this
record. No screenshot is copied into the repository.
