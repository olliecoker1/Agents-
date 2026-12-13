#!/usr/bin/env python3
"""
FastBooked letter maker.

Takes the CSV from check_leads.py and writes ONE printable file with a
personalised letter for every business whose route is "letter" or
"email or letter". Open the file in Chrome or Edge and press Ctrl+P:
each letter prints on its own page.

Usage (Windows):   py make_letters.py leads-checked.csv
Usage (Mac/Linux): python3 make_letters.py leads-checked.csv

Edit the SETTINGS below once (your name, email, website, date).
Standard library only: nothing to install.
"""

from __future__ import annotations

import csv
import datetime as dt
import html
import re
import sys

# ----------------------------------------------------------------- SETTINGS
SENDER_NAME = "Ollie"
SENDER_EMAIL = "ollie@fastbooked.co.uk"
WEBSITE = "fastbooked.co.uk"
LETTER_DATE = dt.date.today().strftime("%-d %B %Y") if sys.platform != "win32" else dt.date.today().strftime("%#d %B %Y")
ROUTES = ("letter", "email or letter")
# --------------------------------------------------------------------------

LETTER = """
<section class="letter">
  <div class="to">{name}<br>{address}</div>
  <p class="date">{date}</p>
  <p>Hello,</p>
  <p>When a customer fills in the form on your website while you're on a job, how quickly do they hear back?
  Most people go with whoever replies first.</p>
  <p>I've built <b>FastBooked</b>. It texts your customers back <b>within seconds</b>, asks a couple of
  questions about the job, and follows up politely if they go quiet, so fewer jobs go to whoever replied first.
  You see every enquiry on your phone.</p>
  <p>I'm 16, and I'm looking for a few local {trade} businesses to try it <b>free for a month</b>.
  There's no contract, and I do all the setup, which takes about 15 minutes.</p>
  <p>To see it working, visit <b>{website}</b>, or email me at <b>{email}</b>.</p>
  <p>Thanks,</p>
  <p class="sig">{sender}<br>FastBooked</p>
  <p class="small">If you'd rather not hear from me again, just email "STOP" to {email} and I won't contact you.</p>
</section>
"""

PAGE = """<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><title>FastBooked letters</title>
<style>
  @page {{ size: A4; margin: 22mm 20mm; }}
  body {{ font-family: Calibri, Arial, sans-serif; font-size: 12pt; line-height: 1.45; color: #14213D; }}
  .letter {{ page-break-after: always; max-width: 170mm; }}
  .letter:last-child {{ page-break-after: auto; }}
  .to {{ margin-bottom: 14mm; }}
  .date {{ margin-bottom: 8mm; }}
  .sig {{ margin-top: 2mm; }}
  .small {{ font-size: 9pt; color: #4A5568; margin-top: 12mm; }}
  @media screen {{ body {{ background: #EEF1F6; }} .letter {{ background: #fff; margin: 20px auto; padding: 22mm 20mm; box-shadow: 0 2px 10px rgba(0,0,0,.1); }} }}
</style></head><body>
{letters}
</body></html>
"""


def pick(row: dict, *names: str) -> str:
    lower = {k.lower().strip(): (v or "") for k, v in row.items() if k}
    for n in names:
        if lower.get(n, "").strip():
            return lower[n].strip()
    return ""


def trade_word(category: str) -> str:
    c = category.lower()
    for key, word in (("plumb", "plumbing"), ("heat", "heating"), ("boiler", "heating"), ("electric", "electrical"),
                      ("roof", "roofing"), ("build", "building"), ("landscap", "landscaping"), ("garden", "gardening"),
                      ("joiner", "joinery"), ("carpent", "joinery"), ("decorat", "decorating"), ("plaster", "plastering")):
        if key in c:
            return word
    return "trade"


def address_lines(address: str) -> str:
    parts = [p.strip() for p in re.split(r",\s*", address) if p.strip()]
    parts = [p for p in parts if p.lower() not in ("united kingdom", "uk", "england", "scotland", "wales")]
    return "<br>".join(html.escape(p) for p in parts)


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else re.sub(r"\.csv$", "", src, flags=re.I) + "-letters.html"
    with open(src, newline="", encoding="utf-8-sig") as f:
        rows = [r for r in csv.DictReader(f) if pick(r, "route") in ROUTES]

    letters, skipped = [], 0
    for r in rows:
        name, address = pick(r, "title", "name", "business_name", "company"), pick(r, "address", "full_address")
        if not name or not address:
            skipped += 1
            continue
        letters.append(LETTER.format(
            name=html.escape(name), address=address_lines(address), date=html.escape(LETTER_DATE),
            salutation=html.escape(name), trade=trade_word(pick(r, "category", "categories", "type")),
            website=html.escape(WEBSITE), email=html.escape(SENDER_EMAIL), sender=html.escape(SENDER_NAME),
        ))
    if not letters:
        print("No businesses with route 'letter' (and a name and address) in that file.")
        return 1
    with open(dst, "w", encoding="utf-8") as f:
        f.write(PAGE.format(letters="\n".join(letters)))
    print(f"Wrote {len(letters)} letters to {dst}" + (f" ({skipped} skipped: no name or address)" if skipped else ""))
    print("Open it in Chrome or Edge and press Ctrl+P to print them all.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
