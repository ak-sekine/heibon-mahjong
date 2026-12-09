# Issue #60: online conflict recovery

## Scope

This change keeps the v1 Worker conflict checks and retry policy unchanged. It
improves the client message for the game-level `stale_revision` rejection,
which previously fell back to the generic “could not apply” message, and makes
the decision-window message explain that another player's action changed the
available choices.

The existing operation handling was reviewed by operation family:

| Operation family | Server rejection | Client recovery | Automatic resend |
| --- | --- | --- | --- |
| Ready / unready, seat finalization, rematch preparation | `revision_conflict` | clears the room pending state, requests the latest room state, leaves the user to retry only if the refreshed controls allow it | No |
| Discard, riichi, tsumo, next round | `stale_revision` | clears game pending state, requests the latest game state, renders current controls | No |
| Call / kan / Ron / pass | `stale_revision`, `stale_decision`, `already_responded` | clears game pending state; stale decisions request game state; the current decision or its completion is rendered | No |
| Expired or completed decision | `stale_decision`, `already_responded` | shows the updated decision message and does not suggest an unconditional retry | No |

The Worker remains authoritative for revision, window, expiry, priority, and
duplicate request checks. No protocol, Worker, pending retry, or priority
behavior was changed.

## Verification

- Deterministic Worker fixtures already cover simultaneous preparation and a
  stale `set-ready` request being rejected with `revision_conflict`; the same
  state can then be read and a current revision used for the next operation.
- Existing game fixtures cover stale game revisions, stale decision windows,
  duplicate request IDs, and already-answered decisions. The new contract test
  checks that each rejection has Japanese and English client mappings and that
  the pending-release/resync paths remain present.
- The `ACTION_SYNC_ONLY` browser fixture now injects one stale room revision
  during Ready and one expired decision response. It verifies the Ready button
  can be used again after the refreshed room state, the expired decision is
  shown as unavailable, pending controls are released, and the same decision
  request is not sent again. Chromium and WebKit execution is delegated to the
  existing required Browser UI CI matrix.
- Chromium/WebKit browser verification and iPhone Safari verification are not
  performed in this candidate; the existing required CI remains the acceptance
  gate.
