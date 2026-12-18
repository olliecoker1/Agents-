# Autonomous paper trading: 11 to 18 Dec 2026 (ENDED Fri 18 Dec close)

This period is over. No orders without a new instruction from the owner.

The account owner chose to have Claude run the PAPER account alone this week,
with no per-order yes, from scheduled runs, until Fri 18 Dec 2026 close.
This replaces trader-broker's "two yeses" gate for this period only.
Paper only: never touch a live account or live keys.

Still in force:
- every order passes trader-risk first (trader/config.json)
- every entry is a bracket order with a stop-loss and a take-profit
- at most 5 trades a day; no options, crypto, margin or shorting
- flat by 15:55 New York
- every closed trade gets a journal entry and review in trader/journal/
- read trader/journal/lessons.md before each trading day and apply it

Target: $110 equity by Fri 18 Dec close (started $100). Keep trading after it.
No account-level stop.
