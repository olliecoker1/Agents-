# Week 2 report: paper trading, Mon 28 to Thu 31 Dec 2026

## Result

| | |
| --- | --- |
| Start | $100.73 |
| **Final equity** | **$100.14 (-$0.59, -0.59%)** |
| Target / stretch | $102.00 / $103.00: **missed** |
| Two weeks together | $100.00 to $100.14 (+0.14%) over 11 trades |

The five trades add to -$0.53; the other $0.06 is sell-side fees and rounding.

## Every trade (Alpaca fill times, New York)

| # | date | ticker | shares | entry | exit | exit reason | P&L | R |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Mon 28 | [CMCSA](2026-12-28-CMCSA-1.md) | 1 | 27.56 (10:10) | 27.59 (13:37) | 13:37 exit | +$0.03 | +0.13 |
| 2 | Mon 28 | [CHWY](2026-12-28-CHWY-1.md) | 1 | 27.16 (10:10) | 26.76 (11:52) | stop-loss | -$0.40 | -1.03 |
| 3 | Tue 29 | [CMG](2026-12-29-CMG-1.md) | 1 | 37.14 (10:11) | 36.76 (13:25) | stop-loss | -$0.38 | -1.00 |
| 4 | Wed 30 | [BB](2026-12-30-BB-1.md) | 1 | 14.16 (10:11) | 14.58 (13:38) | 13:37 exit, stop raised at 11:37 | +$0.42 | +0.67 |
| 5 | Thu 31 | [CPRT](2026-12-31-CPRT-1.md) | 1 | 33.82 (10:17) | 33.62 (13:38) | 13:37 exit | -$0.20 | -0.54 |

| | |
| --- | --- |
| Win rate | 2 of 5 (40%); week 1: 3 of 6 (50%) |
| Average win | +$0.23, +0.40 R (week 1: +$0.68, +0.27 R) |
| Average loss | -$0.33, -0.86 R (week 1: -$0.41, -0.47 R) |
| Total | -1.77 R, -0.35 R a trade |
| Best / worst | BB +0.67 R (best of both weeks) / CHWY -1.03 R |
| Targets hit | 0 (0 in 11 trades over two weeks) |
| Stop-outs | 2 (week 1: 1) |
| Rule breaks | **1**: CMG (Tue) went out on a stale risk PASS at reward:risk 1.1. Fixed 2 minutes later; led to lesson 14 |

## Did the 13:37 exit beat holding to 15:51?

| trade | 13:37 | 15:51 | 13:37 better by |
| --- | --- | --- | --- |
| CMCSA | 27.59 | 27.50 | +$0.09 |
| BB | 14.58 | 14.44 | +$0.14 |
| CPRT | 33.62 | 33.91 | -$0.29 |

**2 better, 1 worse, net -$0.06.** No evidence either way. Week 1 suggested the opposite
(+$0.10 over six trades). Combined across both weeks: roughly zero. CMG also showed the
cost of the stop: stopped at 36.76, then back above its entry by 15:51.

## How each change worked

| change | evidence | verdict |
| --- | --- | --- |
| Exit 13:37 (plan) | Net -$0.06 vs holding (above) | **Neutral.** Keep only for less time exposed |
| Entries until 12:30 (plan) | Every entry filled by 10:17; never needed | Neutral |
| Lesson 12: buy at the price within 0.5% | CMCSA, CHWY, BB filled at once. CMG at +0.27% gave reward:risk 1.1 | Works, **but needs the 2R check** (now lesson 14) |
| Lesson 11 loosened to +0.03 | Let CHWY in as #2: -1.03 R | **Hurt.** Replaced by lesson 13 |
| Lesson 13: top pick only | Shadow #2s: S +$0.92, SNAP +$0.13, BB -$0.62 = +$0.43 missed; traded #2s 0 for 2 | **Inconclusive.** Too small to call |
| Lesson 14: risk check for this order; no untested re-plans | Clean Wed and Thu; on Thu, a limit at the plan's entry kept the tested trade | **Works.** Keep |
| Lesson 15: send the approved size | Only Thu; the 45% cap allowed 1 share | Untested |
| Lesson 5: lock half at +0.5 R | First trigger (BB). The stop wasn't hit; sold at 13:37 for +0.67 R | Kept the gain safe; outcome unchanged |
| Simulator as a filter | Negative-sim names skipped: Tue about -$5.2 (8 names), Wed -$0.57 (8 of 9 lost), Thu -$0.47 | **Strongest finding of both weeks** |
| Simulator as a ranker | #1 picks: +0.13, -1.00, +0.67, -0.54 R; CPRT had the highest sim and lost | **Weak.** It says what to avoid, not what will win |

## Week 1 vs week 2

| | week 1 (11-18 Dec) | week 2 (28-31 Dec) |
| --- | --- | --- |
| Days | 6 | 4 (holiday week, thin volume) |
| Trades | 6 | 5 |
| P&L | +$0.73 | -$0.59 |
| R a trade | about +0.06 R | -0.35 R |
| Rule breaks | 0 | 1 |

Week 2 did worse, mostly from two full stop-outs. Thin holiday trading (61 to 98
breakouts a day vs 100+ in week 1) may explain part of it; five trades can't prove that.

## What two weeks show, plainly

1. **No edge is proven.** Over 11 trades: +$0.14, about -0.12 R a trade, 0 targets hit.
   That is what noise looks like. A real test needs 30 to 50 trades.
2. **The money can't move at this size.** Whole shares and the 45% cap mean 1 share of a
   $15-40 stock: about $0.40 of risk a trade. Even a perfect week is about +$2 (+2%).
   The original goals (+10% a trade, $110) aren't reachable without much larger
   risk. With no proven edge, larger risk would only lose faster.
3. **The filter works; the picking doesn't.** Avoiding negative-sim stocks saved several dollars of
   shadow losses. Choosing among the positive ones was close to a coin flip.

## What to change next (for the owner to decide)

1. **Keep testing at the same small risk** until about 30 trades, scoring each in R. Only
   then decide whether the edge is real. Alternatively, stop here.
2. **Don't raise the risk yet.** If the edge turns out real, then raise risk to $1-2 a trade
   (cheaper stocks let the sizer buy more shares within the same $10 limit).
3. **Exit time:** keep 13:37 or go back to 15:51; the data so far can't tell them apart.
   Keep the 15:51 shadow check either way.
4. **Lesson 13:** go back to top one or two (with +0.05) in normal-volume weeks; the
   holiday sample is too thin to keep top-only.
5. **Save the keys in the Agents- environment settings.** They lived only in a temporary
   file for three weeks.

The autonomous period is over: no orders without a new instruction from the owner.
