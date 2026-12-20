# Catatan Keuangan — Personal Finance & Envelope Budgeting Tracker 💰📊

![HTML5](https://img.shields.io/badge/HTML5-PWA%20%26%20Modular-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-Dark%20%26%20Light%20Mode-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Realtime%20DB-FFCA28?style=flat-square&logo=firebase&logoColor=black)

A lightweight, offline-first **personal finance, envelope budgeting, and multi-asset tracker** built as a zero-build static web app & **Progressive Web App (PWA)** using vanilla HTML5, CSS3, modular ES6+ JavaScript, custom zero-dependency SVG charts, and Firebase.

🌐 **Live Demo:** [masvoorii.github.io/catatan-keuangan](https://masvoorii.github.io/catatan-keuangan/)

---

## ✨ Key Features

- **Multi-Wallet & Cash Management** — Track bank accounts, e-wallets, and physical cash with color indicators, net worth overview, and balance reconciliation.
- **Weekly Envelope Budgeting & Rollover** — Split your budget into 1–8 weekly envelopes; unused balances flow into a Rollover pool that can be transferred back to any wallet anytime.
- **Anti-Minus Guard & Split Payments** — Optional overdraft protection blocks transactions exceeding available balance, with built-in **2-Source Split Payment** support in a single entry.
- **True Internal Transfers** — Move funds between wallets (with optional admin fees) without inflating pure income and expense totals.
- **Foreign Currency & Gold Portfolio** — Track FX holdings (`USD`, `SGD`, `EUR`, `JPY`, `AUD`, `MYR`) and Gold (`XAU` in grams) with cost basis, unrealized P&L, live market rates, and per-asset custom rate overrides.
- **Analytics & Interactive SVG Charts** — Zero-dependency responsive charts: clickable category donut chart, 14-day daily spending bar chart, top 5 expenses, and period-over-period comparison.
- **Payday Cycle, Presets & Archiving** — Configure custom monthly cycle start dates (day 1–28), monthly budget targets, reusable quick-entry presets, and clean monthly period archiving.
- **Export & Backup** — Multi-sheet Excel (`.xlsx`) export (with automatic offline UTF-8 CSV fallback) plus full JSON backup and validated restore.
- **Mobile-First PWA** — Installable (*Add to Home Screen*) with Service Worker caching, bottom navigation + quick-add FAB, automatic Dark/Light mode, and undo toast on delete.

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla HTML5, CSS3 (CSS Custom Properties for Dark/Light themes), ES6+ Modules (zero build step)
- **Charts:** Custom responsive SVG charts (`js/charts.js`)
- **Backend & Sync:** Firebase Authentication + Firebase Realtime Database (with `localStorage` caching)
- **Market Rates:** Public CORS-friendly exchange rate APIs (`open.er-api.com` for FX and `@fawazahmed0/currency-api` via jsDelivr for gold), cached locally with 30-minute TTL and manual override support
- **PWA:** Web App Manifest (`manifest.webmanifest`) + Service Worker (`sw.js`)

---

## 📁 Project Structure

```text
catatan-keuangan/
├── index.html               # App shell, tabs, and modals
├── manifest.webmanifest     # PWA metadata & icons
├── sw.js                    # Service Worker for offline caching
├── css/
│   └── styles.css           # Responsive styles + Light/Dark theme tokens
├── icons/
│   └── icon.svg             # App icon (SVG)
└── js/
    ├── app.js               # Entry point & event orchestration
    ├── config.js            # Firebase config, categories, supported assets
    ├── firebase.js          # Firebase Auth & Realtime Database layer
    ├── state.js             # State management & local persistence
    ├── rates.js             # Live FX/Gold rate fetching & cache
    ├── charts.js            # Zero-dependency SVG charts
    ├── utils.js             # Formatting, parsing & export helpers
    └── ui/
        ├── dashboard.js     # Home tab, KPIs, wallets, envelopes
        ├── transactions.js  # Transaction history, filters & grouping
        ├── assets.js        # FX & Gold portfolio UI
        ├── analytics.js     # Cashflow summary & charts tab
        ├── modals.js        # Modal workflows (wallets, periods, settings)
        └── toast.js         # Notifications & undo toast
```

---

## 🚀 Running Locally / Self-Hosting

Since this is a zero-build ES module app, any static file server works:

1. **Clone the repository**
   ```bash
   git clone https://github.com/masvoorii/catatan-keuangan.git
   cd catatan-keuangan
   ```
2. **Configure Firebase**
   Replace `FIREBASE_CONFIG` (and `DB_ROOT` if desired) in `js/config.js` with your own Firebase project credentials, and enable **Email/Password** authentication + **Realtime Database** in the Firebase Console.
3. **Set Firebase Realtime Database Rules**
   Restrict each user's data so only the authenticated owner can read and write:
   ```json
   {
     "rules": {
       "<your_db_root>": {
         "$uid": {
           ".read": "auth != null && auth.uid === $uid",
           ".write": "auth != null && auth.uid === $uid"
         }
       }
     }
   }
   ```
4. **Serve locally**
   ```bash
   npx serve .
   # or
   python -m http.server 8080
   ```
   Or deploy directly to **GitHub Pages** from the `main` branch.
