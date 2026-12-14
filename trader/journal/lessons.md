# Lessons

Read before every trading day. Newest first.

## Mon 14 Dec 2026

3. **Breakouts only in green stocks.** From [BSP-1](2026-12-14-BSP-1.md): BSP broke
   its range while red on the day, re-broke and was stopped in 2 minutes (-1.08 R);
   VKTX, green on the day, worked. Rule change for entries: skip an opening-range
   breakout unless the price is above the previous close (`alerts.py quote` shows it).
4. **Closer targets only if they raise average R.** From the [Mon morning note](2026-12-14-morning.md):
   on VKTX the closer target raised the hit rate but not average R, and its history
   favoured 2R. Refines lesson 1.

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

