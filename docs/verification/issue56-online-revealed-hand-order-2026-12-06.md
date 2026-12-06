# Issue #56: online revealed-hand order verification (2026-12-06)

## Scope

This record covers the online revealed-hand ordering report only. Issue #77
(wall exhaustion) and Issue #76 (concealed-kan orientation) are out of scope.
No screenshot is copied into the repository.

## Facts and evidence

- The reported PC session was not reproduced in the available verification
  environments.
- The current client fix is `afa0ed9f7679a117acf4fa31cf47351cacad3de1`.
- Candidate verification run: [47621702047](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47621702047).
- Main verification run: [47623106606](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47623106606).
- Production Pages run: [47625661093](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47625661093).
- The production publication audit matched the root and 18 delivered files byte
  for byte to the verified artifact.
- The earlier diagnostic screen was from the development Pages SHA
  `89316890b6841f3eaf31202407273630eed54707`, before the current online hand
  ordering fix. It is not evidence about the current published client.
- The current online client uses the shared online rendering path. The
  Chromium/WebKit regression and the fixed current-client online left-seat CPU
  tsumo fixture both pass; that fixture is not the user's original device
  session.
- The owner subsequently confirmed on an iPhone using the production GitHub
  Pages site that, after an online chiitoitsu ron, the fourteen tiles at the
  bottom of the table were adjacent as seven pairs. This is the accepted real
  device check for the reported symptom.
- The owner did not perform a separate PC check. That is intentional: there is
  no evidence that the symptom is PC-specific, and the shared rendering path is
  covered by the browser checks above.

## Interpretation and limits

The evidence establishes that the current client and the reported iPhone path
display the online winning hand in the expected adjacent-pair order. It does
not establish that the original PC symptom had a particular browser cache or
device cause. No CSS/PC-specific cause was found. The old diagnostic SHA and
the current fixed fixture must therefore be kept distinct from the original
report rather than treated as one reproduction.

The iPhone check and Chromium/WebKit automation are confirmed; a separate PC
device check, the original PC session, and a cache-specific reproduction remain
unconfirmed.
