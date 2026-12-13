#!/usr/bin/env python3
"""
FastBooked lead checker.

Reads a CSV of local businesses (for example the "Leads CSV" from the Google
Maps scraper kit), visits each business's website once, and works out:

  * does the website load?
  * does it have a quote / contact form?  (FastBooked only suits those)
  * is the business a limited company?    (decides email vs letter)
  * route: what to do next, within UK marketing rules (PECR)

It writes a new CSV that doubles as your outreach tracker.

Usage (Windows):   py check_leads.py leads.csv
Usage (Mac/Linux): python3 check_leads.py leads.csv

Optional: set COMPANIES_HOUSE_API_KEY to look companies up on the official
Companies House register (free key from developer.company-information.service.gov.uk).
Without it, "Ltd"/"Limited" in the business name is used as a guide.

Standard library only: nothing to install.
"""

from __future__ import annotations

import base64
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

USER_AGENT = "Mozilla/5.0 (compatible; FastBookedLeadCheck/1.0)"
TIMEOUT = 12          # seconds per page
WORKERS = 6           # websites checked at once (keep it polite)
MAX_BYTES = 1_500_000 # never read more than this from one page

CONTACT_WORDS = ("contact", "quote", "estimate", "enquir", "inquir", "get-in-touch", "book", "callback", "call-back")
FORM_FIELD_HINTS = ("name", "email", "phone", "tel", "mobile", "message", "postcode", "enquiry", "inquiry", "details", "job")
SEARCH_HINTS = ("search", "s", "q", "query", "keyword")
LTD_RE = re.compile(r"\b(ltd|limited|l\.t\.d\.?)\b", re.I)
EXTRA_COLUMNS = [
    "site_loads", "has_form", "form_page", "is_ltd", "ltd_source", "route", "reason",
    "contacted_date", "follow_up_date", "replied", "trial", "paying", "notes",
]


# --------------------------------------------------------------------------- HTML

class PageScan(HTMLParser):
    """Collects forms (with their fields) and links from one HTML page."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.forms: list[dict] = []
        self.links: list[tuple[str, str]] = []
        self._form: dict | None = None
        self._link_href: str | None = None
        self._link_text: list[str] = []

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "form":
            self._form = {"role": a.get("role", ""), "action": a.get("action", ""), "cls": a.get("class", "") + " " + a.get("id", ""), "fields": [], "textarea": False}
        elif tag in ("input", "textarea", "select") and self._form is not None:
            kind = a.get("type", "text").lower() if tag == "input" else tag
            if kind in ("hidden", "submit", "button", "image", "reset"):
                return
            label = " ".join(a.get(k, "") for k in ("name", "id", "placeholder", "aria-label")).lower()
            self._form["fields"].append((kind, label))
            if tag == "textarea":
                self._form["textarea"] = True
        elif tag == "a":
            self._link_href = a.get("href", "")
            self._link_text = []

    def handle_endtag(self, tag):
        if tag == "form" and self._form is not None:
            self.forms.append(self._form)
            self._form = None
        elif tag == "a" and self._link_href is not None:
            self.links.append((self._link_href, " ".join(self._link_text).strip().lower()))
            self._link_href = None

    def handle_data(self, data):
        if self._link_href is not None:
            self._link_text.append(data)


def is_enquiry_form(form: dict) -> bool:
    """True for a contact/quote form; False for search boxes, newsletter sign-ups and logins."""
    fields = form["fields"]
    labels = " ".join(label for _, label in fields)
    if form["role"] == "search" or "search" in form["cls"].lower():
        return False
    if len(fields) <= 1:
        return False  # single search or newsletter box
    if all(label.strip() in SEARCH_HINTS for _, label in fields):
        return False
    if any(kind == "password" for kind, _ in fields):
        return False  # login form
    hits = sum(1 for hint in FORM_FIELD_HINTS if hint in labels)
    return form["textarea"] or hits >= 2 or len(fields) >= 3


EMBED_HINTS = ("wpcf7", "gform", "wpforms", "ninja-forms", "hsforms", "typeform", "jotform", "formspree", "elementor-form", "contact-form", "fluentform", "forminator", "ztq-quote-form")


def page_has_form(html: str) -> bool:
    scan = PageScan()
    try:
        scan.feed(html)
    except Exception:
        pass
    if any(is_enquiry_form(f) for f in scan.forms):
        return True
    low = html.lower()
    return any(h in low for h in EMBED_HINTS)  # form builders that load with JavaScript


def contact_links(html: str, base: str) -> list[str]:
    scan = PageScan()
    try:
        scan.feed(html)
    except Exception:
        pass
    host = urllib.parse.urlparse(base).netloc.lower().removeprefix("www.")
    found: list[str] = []
    for href, text in scan.links:
        if not href or href.startswith(("mailto:", "tel:", "javascript:", "#")):
            continue
        url = urllib.parse.urljoin(base, href).split("#")[0]
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("http", "https"):
            continue
        if parsed.netloc.lower().removeprefix("www.") != host:
            continue  # stay on the business's own site
        hay = (parsed.path + " " + text).lower()
        if any(w in hay for w in CONTACT_WORDS) and url not in found:
            found.append(url)
    return found[:2]


# --------------------------------------------------------------------------- fetch

def fetch(url: str) -> tuple[str | None, str]:
    """Returns (html, final_url) or (None, reason)."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,*/*;q=0.5", "Accept-Language": "en-GB,en;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            ctype = resp.headers.get("Content-Type", "")
            if "html" not in ctype and ctype:
                return None, f"not a web page ({ctype.split(';')[0]})"
            raw = resp.read(MAX_BYTES)
            charset = resp.headers.get_content_charset() or "utf-8"
            return raw.decode(charset, errors="replace"), resp.geturl()
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}"
    except Exception as e:  # timeouts, DNS failures, bad certificates…
        return None, type(e).__name__


def normalise_url(raw: str) -> str:
    raw = (raw or "").strip()
    if not raw:
        return ""
    if not re.match(r"^https?://", raw, re.I):
        raw = "https://" + raw
    return raw


# --------------------------------------------------------------------------- Companies House

def companies_house_lookup(name: str, key: str) -> str | None:
    """Returns 'yes' / 'no' using the official register, or None if unsure."""
    q = urllib.parse.urlencode({"q": name, "items_per_page": 5})
    req = urllib.request.Request(
        f"https://api.company-information.service.gov.uk/search/companies?{q}",
        headers={"Authorization": "Basic " + base64.b64encode(f"{key}:".encode()).decode(), "User-Agent": USER_AGENT},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            items = json.load(resp).get("items", [])
    except Exception:
        return None
    want = re.sub(r"[^a-z0-9]", "", LTD_RE.sub("", name.lower()))
    for item in items:
        title = re.sub(r"[^a-z0-9]", "", LTD_RE.sub("", item.get("title", "").lower()))
        if want and title == want and item.get("company_status") == "active":
            return "yes"
    return "no" if items is not None else None


# --------------------------------------------------------------------------- one lead

def pick(row: dict, *names: str) -> str:
    lower = {k.lower().strip(): v for k, v in row.items() if k}
    for n in names:
        if lower.get(n):
            return lower[n].strip()
    return ""


def check(row: dict, ch_key: str | None) -> dict:
    name = pick(row, "title", "name", "business_name", "company")
    website = normalise_url(pick(row, "website", "web_site", "url", "site"))
    out = dict.fromkeys(EXTRA_COLUMNS, "")

    # Limited company?
    if LTD_RE.search(name):
        out["is_ltd"], out["ltd_source"] = "yes", "name"
    elif ch_key and name:
        result = companies_house_lookup(name, ch_key)
        out["is_ltd"], out["ltd_source"] = (result or "unknown"), ("companies_house" if result else "")
        time.sleep(0.5)  # Companies House allows 600 requests per 5 minutes
    else:
        out["is_ltd"] = "unknown"

    # Website and form
    if not website:
        out.update(site_loads="no", has_form="no", route="skip", reason="no website")
        return out
    html, final = fetch(website)
    if html is None:
        out.update(site_loads="no", has_form="no", route="skip", reason=f"website didn't load ({final})")
        return out
    out["site_loads"] = "yes"
    if page_has_form(html):
        out.update(has_form="yes", form_page=final)
    else:
        for link in contact_links(html, final):
            page, page_url = fetch(link)
            if page and page_has_form(page):
                out.update(has_form="yes", form_page=page_url)
                break
        else:
            out["has_form"] = "no"

    # Route, following UK marketing rules
    if out["has_form"] != "yes":
        out.update(route="skip", reason="no enquiry form found (check by hand if unsure)")
    elif out["is_ltd"] == "yes":
        out.update(route="email or letter", reason="limited company: email allowed with an opt-out, or send a letter")
    else:
        out.update(route="letter", reason="sole trader or unknown: letter only (no cold emails or texts)")
    return out


# --------------------------------------------------------------------------- main

def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else re.sub(r"\.csv$", "", src, flags=re.I) + "-checked.csv"
    ch_key = os.environ.get("COMPANIES_HOUSE_API_KEY") or None

    with open(src, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        columns = list(reader.fieldnames or [])
    if not rows:
        print("That CSV has no rows.")
        return 1

    print(f"Checking {len(rows)} businesses ({WORKERS} at a time)…")
    results: list[dict] = [None] * len(rows)  # type: ignore[list-item]

    def work(i: int) -> None:
        results[i] = check(rows[i], ch_key)
        done = sum(r is not None for r in results)
        if done % 5 == 0 or done == len(rows):
            print(f"  {done}/{len(rows)} checked")

    with ThreadPoolExecutor(max_workers=1 if ch_key else WORKERS) as pool:
        list(pool.map(work, range(len(rows))))

    out_cols = columns + [c for c in EXTRA_COLUMNS if c not in columns]
    order = {"email or letter": 0, "letter": 1, "skip": 2}
    merged = [{**row, **res} for row, res in zip(rows, results)]
    merged.sort(key=lambda r: order.get(r["route"], 3))
    with open(dst, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=out_cols, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(merged)

    counts = {k: sum(1 for r in merged if r["route"] == k) for k in order}
    print()
    print(f"Done. Saved: {dst}")
    print(f"  Limited companies with a form (email or letter): {counts['email or letter']}")
    print(f"  Sole traders/unknown with a form (letter):       {counts['letter']}")
    print(f"  Skip (no website, didn't load, or no form):       {counts['skip']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
