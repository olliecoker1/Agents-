# Lessons

Read before every trading day. Newest first.

## Fri 11 Dec 2026

1. **Bank realistic targets.** From [SAIL-1](2026-12-11-SAIL-1.md): 2R was hit in
   2.1% of replays and the trade gave back half its gain. Rule change for the exit
   step: when the Time Machine shows "neither" above 75%, set the target to the
   higher of 1R and the replays' 90th-percentile price at the close
   (`exit.py plan --target price:PRICE`), then rerun the Time Machine.
2. **Midday runs: watch, don't rescan.** From [midday-1](2026-12-11-midday-1.md) and
   [midday-2](2026-12-11-midday-2.md): the full opening-range rescan at 11:37 and
   13:37 found only stale or weak signals (1 candidate, skipped). Rule change:
   midday runs manage open trades first; for new entries, use
   `entry.py check TICKER --setup level` on the morning's best skipped names
   instead of a whole-market rescan.

