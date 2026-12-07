# Overnight Error Handling Report (Work Package G)

## Executed (automated, `overnight_integrity_and_recovery.test.ts`)
- Corrupt JSON -> raw payload preserved verbatim in recovery archive, default roster served.
- Unsupported schema (v999) -> backed up; original storage value left byte-identical.
- Repeated corruption -> earlier recovery backups retained (append-only).
- Malformed deck entries (null, number, missing id) isolated; valid decks survive.
- Card entries with empty ids / out-of-range quantities sanitized on save.
- Throwing storage backend: **defect found and fixed** — `readPayload()` let `getItem` exceptions propagate when a store was injected/failed after construction. Fix in `savedDeckService.ts`: catch, set memory-only + warning, return in-memory default; never writes over unreadable data.

## Not executed / audited only by reading
Failed match init, deployment/targeting failure, AI retry (covered by existing `ai_scheduler_retry`/`ai_action_dispatcher` suites, which pass), Error Boundary recovery, missing-art fallback rendering (CardView now resets error state on URL change; no DOM render test run).

## Results
Archive suite: 665/665 pass (one earlier run showed 1 transient failure, not reproducible in two reruns; likely concurrent edits by other workers). `npx tsc --noEmit`: 0 errors.
