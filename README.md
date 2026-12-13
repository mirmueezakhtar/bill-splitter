# Bill Splitter

**Open it: https://mirmueezakhtar.github.io/bill-splitter/**

[![tests](https://github.com/mirmueezakhtar/bill-splitter/actions/workflows/tests.yml/badge.svg)](https://github.com/mirmueezakhtar/bill-splitter/actions/workflows/tests.yml)

You're at a restaurant with friends. One person had the steak, two shared a raita, everyone ate the karahi and naan, and the bill has 16% tax and a 5% service charge on top. This page works out exactly what each person owes, rounds it to easy notes, and gives you a message to paste in the WhatsApp group.

It is made for one bill on a phone. For a trip or a flat where expenses pile up over weeks, use [expense-splitter](https://github.com/mirmueezakhtar/expense-splitter) instead.

<img src="docs/screenshot.png" alt="Result with per-person amounts and a WhatsApp message" width="360">

## What it does

- Add people and items (with quantity). Tap names under an item to say who shared it; no names means everyone shared it
- Tax %, service charge %, discount (% or Rs), tip (% or Rs) split equally or by what each person ate
- Option to charge tax on the service charge too (some restaurants do)
- Round each share to Rs 1, 5, 10, 50 or 100. The person who paid the bill absorbs the leftover, so the bill is always covered exactly
- "Who paid?" adds a *Send to Ali: Sara Rs 1,760, Hamza Rs 3,450* list
- Share on WhatsApp, copy the text, or copy a link that opens the same bill on another phone
- Saved on your phone, works offline, can be installed to the home screen
- Nothing is uploaded. There is no server.

## Example

Dinner for three: karahi Rs 2,400 and 6 naan at Rs 60 (shared), a margarita Rs 450 (Sara), a steak Rs 1,850 (Hamza). 16% tax, 5% service, Rs 300 tip split equally, rounded to Rs 10, Ali paid:

```
*Dinner at Monal*
Total Rs 6,422.60, incl. 16% tax, 5% service, tip Rs 300

Ali: *Rs 1,212.60* (paid the bill)
Sara: *Rs 1,760*
Hamza: *Rs 3,450*

Send to Ali:
- Sara Rs 1,760
- Hamza Rs 3,450
```

That's the exact text the app produced for this bill. The asterisks show as bold in WhatsApp.

## How the maths works

All amounts are kept in paisa (whole numbers), so nothing gets lost to floating point.

1. Each item's price x quantity is split equally between the people who shared it.
2. A discount is shared in proportion to what each person ate.
3. Service charge is a % of the bill after discount, shared the same way.
4. Tax is a % of the bill after discount (plus service, if that box is ticked), shared the same way.
5. The tip is split equally or by food share.

Every split uses the *largest remainder* method: everyone gets the rounded-down share, then the leftover paisa go one each to the people with the biggest fractions. So Rs 100 between three people becomes 33.34 + 33.33 + 33.33, never 99.99 or 100.01.

Rounding to notes happens last. Without a payer, the page tells you how much rounding over or under-collects. With a payer, the payer's share is "total minus what everyone else sends", so the money always matches the bill.

## Run it yourself

```bash
git clone https://github.com/mirmueezakhtar/bill-splitter
cd bill-splitter
python -m http.server 8000
```

No build step and no dependencies. The maths is in `split.js` (no DOM code), the page in `index.html`, `app.js` and `style.css`.

## Tests

```bash
npm test   # Node 22, nothing to install
```

13 tests: shares always add up, items split only between the right people, a full tax/service/tip example checked by hand, tax on service, discounts (including one bigger than the bill), proportional tips, rounding with and without a payer, quantities and bad rows, an empty bill, the WhatsApp text and share links with Urdu text.

## Compared to other apps

- **Splitwise** is great for running balances between friends over time, but everyone needs an account, and splitting one receipt item by item with tax and service takes a lot of tapping.
- **The calculator method** (total / people) is quick but unfair when one person had a steak and another had tea.

## Limitations

- One bill at a time. Old bills aren't kept, except through the share link.
- No receipt scanning; you type the items.
- Currency is shown as Rs. The maths works for any currency with two decimals.
- Share links contain the whole bill (names and items), so only send them to the group.

## Things I want to add

- Read items from a photo of the receipt
- Urdu interface
- "Person X only had drinks" quick buttons
- Splitting one item unequally (like 2 slices vs 1)

## License

MIT
