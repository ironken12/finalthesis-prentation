# NutriSense & N.E.X.U.S. — Thesis Defence

Interactive 3D defence presentation for the thesis *NutriSense & N.E.X.U.S.: An AI-Driven Integrated Health and Logistics Ecosystem for Early Stunting Prevention in Indonesia* (Kenneth Kurniawan, BINUS International).

`index.html` is one self-contained file: the 3D scenes, data, fonts and the guided-tour demo are all inside it, so it also works offline.

## View it
- **Vercel:** import this repo at vercel.com/new. Framework preset: **Other**, no build command, output directory: root. Every push redeploys.
- **GitHub Pages:** Settings → Pages → Deploy from a branch → root. The deck will be at `https://<your-username>.github.io/<repo-name>/`.
- **Offline:** download `index.html` and open it in Chrome or Edge.

## Keys
| Key | Action |
|---|---|
| → / ← or Space | Next / previous scene |
| F | Full screen |
| L | Light mode: lower resolution and about 30 frames a second, for slower laptops. Remembered on this computer; or open the deck with `?lite` |
| D | Open the live demo (guided tour) |
| N | Speaker notes |
| S | Storyboard |
| E / Esc | Edit text / finish editing |
| H | Hide the text panel |

## Checking the deck

`tests/check-deck.js` opens the deck in a browser and checks every slide at projector (1920×1080), laptop (1366×768) and tablet (1000×461) size:

- no script errors
- no text running into the header or the bottom bar, off the right edge, or over other text
- the arrow keys skip slides 2, 11, 12, 25 and 31 and reach Thank you
- the timer shows the 29:24 plan, and Q opens the question index
- the slide 13 demo goes High → Medium (taller mother) → High (2T)

```bash
node tests/check-deck.js
```

It needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`). It takes about ten minutes, and saves screenshots of any failing slide to `tests/out/`. The `tests` folder is not published to Vercel.
