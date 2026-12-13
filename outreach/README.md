# FastBooked outreach tools

Two small scripts that turn a Google Maps scraper list into ready-to-post letters.
Python only, nothing to install. On Windows, type `py` where it says `python3`.

## 1. Find businesses
Run the Google Maps scraper kit for **one trade in one town** (e.g. "Plumber" in your town),
with **Emails** and **Social profiles** unticked. Download the **Leads CSV**.

## 2. Check them
```
py check_leads.py plumbers-leads.csv
```
For each business, it visits the website once and adds these columns:

| Column | Meaning |
|---|---|
| `site_loads` | the website works |
| `has_form` | it has a quote or contact form (FastBooked only suits these) |
| `is_ltd` | limited company: `yes`, `no` or `unknown` |
| `route` | `email or letter` (Ltd), `letter` (sole trader / unknown), or `skip` |
| `reason` | why |
| `contacted_date` … `notes` | empty columns for tracking your outreach |

It saves `plumbers-leads-checked.csv`, sorted with the best leads first. Open it in Excel.
This file is your tracker.

Optional: get a free Companies House API key at
developer.company-information.service.gov.uk to check limited companies on the official register:
```
set COMPANIES_HOUSE_API_KEY=your-key
py check_leads.py plumbers-leads.csv
```

## 3. Make the letters
```
py make_letters.py plumbers-leads-checked.csv
```
It writes `plumbers-leads-checked-letters.html`: one personalised letter per business.
Open it in Chrome or Edge, press **Ctrl+P**, and print them all. Edit `SETTINGS` at the top of
`make_letters.py` to change your name, email or website.

## The rules (UK law, PECR)
- **Letters:** fine to anyone.
- **Emails:** only to **limited companies**, and always with an easy way to opt out.
- **No unsolicited emails or texts to sole traders.**
- **No phone calls.**
- Anyone who says STOP gets marked in the tracker and is never contacted again.
- Small batches: 10–20 letters a week is plenty.
