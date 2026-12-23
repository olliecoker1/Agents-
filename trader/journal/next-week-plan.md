# Plan: paper trading Mon 28 to Thu 31 Dec 2026

Status: PLAN ONLY. Nothing runs until the owner approves it.

## The week

- 4 trading days: Mon 28, Tue 29, Wed 30, Thu 31 Dec. Fri 1 Jan is closed (New Year's Day).
- A holiday week: volume is usually thin, so expect fewer clean breakouts and more no-trade days.
- Start: $100.73. **Target: $102.00 (+1.25%)**, realistic for this setup on 1-share trades.
  Stretch goal: $103.

## What changes from last week (from week-report.md)

| change | why (evidence) |
| --- | --- |
| **Exit at 13:37, not 15:51** (`flat_by` 13:40) | SAIL, VKTX and NTSK peaked by 13:40 and faded. Selling at 13:37: those three +$2.78 instead of +$2.03, but RLAY and MDLN were worse then, so all six give +$0.91 vs +$0.81. A small edge, so this is a test, judged by the 15:51 shadow check |
| **Entries 9:45 to 12:30 only** (`no_entries_after` 12:30) | Leaves time for a trade to work before the 13:37 exit |
| **Buy at the market when within 0.5% of the plan's entry**; pullback limit only beyond that (lesson 12) | The limit got NTSK cheaper but missed KDP entirely on a +1.5% day |
| **Second trade needs sim and history of at least +0.03** (was +0.05) | +0.05 kept MNST out on Friday (+$0.41) |
| 15:51 run becomes a safety check plus a shadow check: what holding to the close would have done | Judges the new exit time by results |

## What stays

- Green on the day only; skip stocks already up 10% at the open.
- Simulated and historical average R both above 0, no exceptions.
- Top one or two by simulated average R; 45% position cap; stop-loss and target on every trade.
- At most 5 trades a day, no options, crypto, margin or shorting. Paper only.
- Journal entry and review for every trade; lessons file read before each day.

## Schedule (New York time), Mon 28 to Thu 31 Dec

| time | run |
| --- | --- |
| 10:05 | read lessons, scan, rank, enter up to two trades |
| 11:37 | manage open trades; lock half the gain at +0.5 R (lesson 5); entries until 12:30 |
| 13:37 | **close everything**, write reviews and lessons, update the scoreboard |
| 15:51 | safety check that the account is flat; shadow check of the 13:37 exit and of skipped stocks |
| Thu 31 Dec, 16:37 | weekly report, then autonomous trading ends |

## Before it can run

1. **The owner's go-ahead** for another week of trading without per-order approval.
2. **The keys:** still only in this session's temporary file (they survived last week).
   Saving them in the Agents- environment settings is the safer option.
