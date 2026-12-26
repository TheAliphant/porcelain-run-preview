# Porcelain Run: Handle With Care
An ad-free, standalone WebGL puzzle. Use the arrow keys or the on-screen controls. Brace before turning, and deliver the vase before it shatters. The free browser preview collects no analytics or personal data and needs no login.

Built with disclosed generative AI. This repository is a playable review preview, not an open-source or commercial-use license. No paid service, ads, or transactions are hosted here.

## Dated friend challenges

The ordinary game uses the current UTC date. A shared result links to
`#challenge=YYYY-MM-DD` using the board's own public date, so recipients can
play the same grid and par later or in a different time zone. Legacy
`#challenge` links cannot recover their original date; they open the current
daily board with an explicit notice. Invalid dates also fall back to the
current daily board. The date stays in the fragment, and only the existing
allowlisted public campaign labels pass to the optional print sample and
Paper Edition links.

## Browser regression tests

With Node.js 20+ and a local Chrome/Chromium executable, install Puppeteer
as a local development dependency (no browser download is required):

```sh
PUPPETEER_SKIP_DOWNLOAD=true npm install --no-save --no-package-lock puppeteer
CHROME_PATH=/path/to/chrome node --test tests/challenge.test.cjs
```

The suite serves the HTML on loopback only, runs headless Chrome, aborts
external page requests, freezes the browser clock at different UTC dates
and time zones, and simulates accepted/denied clipboard writes rather than
touching the system clipboard. It verifies the original grids against
fixed hashes and checks both purchase URLs, the starter page and its back
link without contacting the payment provider. To test a prior checkout,
set `GAME_ROOT=/path/to/prior/checkout` before running the same suite.
See [the recorded regression results](tests/results-2026-12-26.txt).
