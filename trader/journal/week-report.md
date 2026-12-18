# Weekly report: paper trading, Fri 11 to Fri 18 Dec 2026

## Result

| | |
| --- | --- |
| Start | $100.00 (Alpaca paper, 1x, no margin) |
| Finish | **$100.73** (+0.73%) |
| Target | $110.00 (+10%): **missed by $9.27** |
| Trades | 6 (3 wins, 3 losses), 0 rule breaks |
| Days | 6 trading days: 4 with trades, 2 with none |

The six trades add up to +$0.81; the remaining $0.08 gap to the account's
+$0.73 is small per-sale amounts on Alpaca's side (not itemized here).

## Every trade

Times are New York, from Alpaca's fill records.

| # | date | ticker | shares | entry | exit | exit reason | P&L | R |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Fri 11 | [SAIL](2026-12-11-SAIL-1.md) | 3 | 23.89 (10:10) | 24.34 (15:51) | flat by close | +$1.35 | +0.52 |
| 2 | Mon 14 | [BSP](2026-12-14-BSP-1.md) | 1 | 40.70 (10:21) | 39.72 (11:23) | stop-loss | -$0.98 | -1.08 |
| 3 | Mon 14 | [VKTX](2026-12-14-VKTX-1.md) | 1 | 39.79 (10:19) | 39.85 (15:51) | flat by close | +$0.06 | +0.03 |
| 4 | Tue 15 | [RLAY](2026-12-15-RLAY-1.md) | 1 | 22.98 (10:16) | 22.92 (15:51) | flat by close | -$0.06 | -0.04 |
| 5 | Thu 17 | [MDLN](2026-12-17-MDLN-1.md) | 1 | 41.95 (10:11) | 41.77 (15:51) | flat by close | -$0.18 | -0.30 |
| 6 | Thu 17 | [NTSK](2026-12-17-NTSK-1.md) | 1 | 35.32 (11:18) | 35.94 (15:51) | flat by close | +$0.62 | +0.25 |

Correction: the BSP review said the stop hit 2 minutes after the entry. Alpaca's
records show the stop filled at 11:23, about an hour later.

| | |
| --- | --- |
| Win rate | 50% (3 of 6) |
| Average win | +$0.68, +0.27 R |
| Average loss | -$0.41, -0.47 R |
| Best trade | SAIL +$1.35 (+0.52 R) |
| Worst trade | BSP -$0.98 (-1.08 R), the only stop-out |
| Targets hit | 0 of 6. 5 of 6 trades were closed by the flat-by-close rule |
| Rule breaks | 0. One deliberate, written-down exception (RLAY), judged wrong in its review |

## The lessons and whether they helped

| # | lesson (day) | what changed | evidence |
| --- | --- | --- | --- |
| 1 | Realistic targets (Fri) | Closer target when the sim says "neither" | Tested on VKTX Mon: hit rate up, average R flat. Replaced by 4 |
| 2 | Midday: watch, don't rescan (Fri) | No whole-market rescans at midday | Two Friday rescans found nothing worth taking; none missed since. Saves about 4 min a run |
| 3 | Green stocks only (Mon) | Skip breakouts in stocks down on the day | **Helped.** BSP (red) lost -1.08 R. On Wed, SMMT turned red, its order was cancelled, and it fell about $0.73 |
| 4 | Closer target only if average R rises (Mon) | Refines 1 | Not used again |
| 5 | Lock half at +0.5 R (Mon) | Raise the stop at 11:37 | **Never triggered.** NTSK peaked at +0.39 R. Untested |
| 6 | Trust the sim; skip 10%+ gappers (Tue) | No exceptions; skip big gaps | **Helped.** RLAY's sim called its close to 2 cents. Gappers: 3 faded, 2 kept going |
| 7 | Top one or two only (Tue) | Rank candidates by sim | **Helped.** Thu: the top two made +$0.44; picks 3 and 4 fell about $0.81 and $0.99 |
| 8 | Shadow-track the skips (Wed) | Close runs check skipped stocks | Produced the evidence for 3, 6, 7, 9, 11 and 12 |
| 9 | Pullback limit, no chase (Thu) | Limit at the plan's entry | **Mixed, 1 for 2.** NTSK filled 68 cents better; KDP never filled on a +1.5% day |
| 10 | Flatten: wait for cancels (Thu) | Poll before selling | **Fixed.** Thu's sells failed once; Fri's close ran cleanly |
| 11 | Second trade needs +0.05 (Thu) | Stricter number two | **Cost money Friday.** Kept MNST out (+$0.41 at the close) |
| 12 | Don't over-filter trend days (Fri) | Market buy within 0.5% of entry | For next week |

**Before and after the stricter rules:**
- Fri to Tue (lessons 1 to 5): 4 trades, +$0.37, average +$0.09 a trade, one deliberate exception.
- Wed to Fri (lessons 6 and later): 2 trades, +$0.44, average +$0.22 a trade, and two days with no trade.

The average per trade went up, but on 2 trades that's not proof. The clearest
effect is fewer, smaller losses: after Monday, no trade came near its stop.

## Honest assessment

- **The setup's edge is thin.** The best candidates each morning showed +0.05 to
  +0.10 R in the simulation. That's a small positive expected result, which a
  handful of trades can't separate from luck.
- **The account size caps the result.** At 1x leverage with a 45% position cap,
  most trades were 1 share, so a perfect 2R winner makes $1 to $5. Even hitting
  every target, the week couldn't have reached +10%.
- **No target was hit.** 2R targets from the opening range almost never fill by
  the close; the close decides the trade (the sim said "neither" 70 to 98% of the time).
- **Afternoon fades:** SAIL, VKTX and NTSK all peaked between 11:30 and 13:40,
  then gave back 30 to 90% of their gain by the close.

## What to change next week

1. **Exit earlier:** test closing at 13:37 instead of 15:51. All three winners
   peaked by then. Add a 12:30 check.
2. **Lesson 12:** buy at the market when the price is within 0.5% of the plan's entry.
3. **Keep:** green only, skip 10%+ gappers, positive sim and history, top one or
   two, shadow checks.
4. **Loosen lesson 11** to a second trade needing both numbers above +0.03; it cost money Friday.
5. **Be realistic about the goal:** with $100, 1x and 1-share trades, +1 to 2% a
   week is a good result for this setup. +10% would need either much more
   capital per trade, a different strategy with larger moves, or leverage this
   account doesn't have.
6. **Housekeeping:**
   - The keys live only in this session's temporary file; save them in the
     environment settings before running another week.
   - ticket.py's log has no trades, because it requires a recorded "yes"; the
     journal and Alpaca's records are the trade record.

Autonomous trading ended at Friday's close as agreed (trader/AUTONOMY.md). No open
positions or orders remain.
