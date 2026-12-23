# Money Tracker

A simple app for tracking income, expenses and savings. It works on a phone and a PC, and saves everything to a private Google Sheet.

**No money data is stored in this repo.** It only holds the app's code.

| File | What it does |
|---|---|
| `index.html` | What is on the screen |
| `style.css` | How it looks |
| `js/app.js` | What each button does |
| `js/money.js` | The maths: totals, weeks, months and the fun jar |
| `js/charts.js` | Draws the charts |
| `js/store.js` | Saves on the device first, then sends to the sheet |
| `js/icons.js` | The little pictures |
| `manifest.webmanifest` | The app's name and icon, so a phone can install it |
| `sw.js` | Keeps the app working without internet |
| `google-sheet/Code.gs` | Goes inside the Google Sheet and writes the entries |

Uses the [Figtree](https://github.com/erikdkennedy/figtree) font (SIL Open Font License) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
