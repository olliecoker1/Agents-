# Lessons

Read before every trading day. Newest first.

## Wed 30 Dec 2026

15. **Send the size the risk check passed.** From [BB-1](2026-12-30-BB-1.md): the sizer
    approved 3 shares (max loss $1.89), but my order template sent 1, so a +0.67 R
    trade made +$0.42 instead of +$1.26. Rule change: take qty from trader/orders.json.
    The $10 max loss, 45% position cap and cash buffer still bound it. On a $100
    account, R per trade is what moves the total, and 1-share trades cap it at cents.

## Tue 29 Dec 2026

14. **The risk check must be about this order.** From the CMG entry: the sizer refused,
    and the risk check passed yesterday's leftover order. Rule change: delete
    trader/orders.json before sizing, and send an order only when trader/orders.json
    names the same ticker and the risk check prints PASS for it. If the price is
    above the plan's entry by enough that the 2R target must move, **skip it** unless
    the re-planned trade is re-simulated and still passes (updated after [CMG-1](2026-12-29-CMG-1.md):
    the untested re-plan lost -1.00 R).

## Mon 28 Dec 2026

13. **Only the number-one pick in a thin market.** From [CHWY-1](2026-12-28-CHWY-1.md):
    second picks are 0 for 2 since the ranking started (MDLN -0.30 R, CHWY -1.03 R);
    first picks are 2 for 2 (NTSK +0.25 R, CMCSA +0.13 R). Rule change for the rest
    of this holiday week: take only the top-ranked candidate. Small sample; revisit
    in the week 2 report.

## Fri 18 Dec 2026

12. **Don't over-filter trend days.** From the [Fri review](2026-12-18-review.md): every
    green breakout I filtered out closed higher (+$1.42 for one share each), and
    the pullback limit on KDP never filled. Rule change: buy at the market when the
    price is within 0.5% of the plan's entry; use the pullback limit only when it
    has run further. Lesson 6 (skip 10%+ gappers) now 3 faded / 2 continued: keep.

## Thu 17 Dec 2026

9. **Enter on the pullback, not the chase.** From [NTSK-1](2026-12-17-NTSK-1.md): a
   limit at the breakout price filled 68 cents better than the market and kept
   reward:risk at 2. Rule change: when the price is already above the plan's
   entry, use a limit bracket at the plan's entry; if it never fills, there is no trade.
10. **Flatten: wait for the cancels.** At 15:51 both market sells were refused
    (403) because the bracket legs were still being cancelled; a retry 20 seconds
    later worked. Rule change for the close run: after cancelling the legs, poll
    until no open orders remain for the symbol, then sell; retry once on a 403.
11. **The number-two pick needs a clearer edge.** From [MDLN-1](2026-12-17-MDLN-1.md)
    and the [Thu review](2026-12-17-review.md): picks 2-4 had sims under +0.06 R and
    went -0.18, -0.99 and -0.81. Rule change: a second trade needs simulated
    average R of at least +0.05 AND history of at least +0.05.

## Wed 16 Dec 2026

8. **Shadow-track the skips.** From the [Wed review](2026-12-16-review.md): skipping
   everything cost nothing (all eight candidates together: about -$0.24), and the
   re-break condition kept SMMT, the worst, from filling. Rule change: every close
   run checks the skipped candidates against their entries, so the filters are
   judged by results, not by hope. Lesson 6's "skip stocks up 10%+" had one
   counter-example (FLNC, +13% at the open, +17.5% at the close): keep it, watch it.

## Tue 15 Dec 2026

6. **No exceptions to the Time Machine.** From [RLAY-1](2026-12-15-RLAY-1.md): the
   sim's median close (22.94) matched the actual close (22.92) on a +16% news day.
   Rule change: take a trade only when the simulated average R is above 0 AND the
   history average R is above 0. Skip stocks already up more than 10% at the open.
7. **Week so far: the edge is thin.** Four trades, +$0.33 in total, every one of
   them ended near its entry and no target was hit. Opening-range breakouts on
   liquid names with 2R targets mostly go nowhere by the close. Rule change for
   Wed: rank candidates by simulated average R and take only the top one or two;
   a day with no positive candidate is a day with no trade.

## Mon 14 Dec 2026, close

5. **Protect gains at 11:37.** From [VKTX-1](2026-12-14-VKTX-1.md) and
   [SAIL-1](2026-12-11-SAIL-1.md): both peaked in late morning and faded into the
   close. Rule change for the 11:37 run: if an open trade is up at least 0.5 R,
   raise its stop-loss leg to lock half the open gain (PATCH the stop leg's
   stop_price). Closing outright at 11:37 scored better on these two trades
   (+$3.64 vs +$1.82) but caps the upside the 10% aim needs; with two trades the
   evidence is thin. Revisit on Wed with more trades.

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

