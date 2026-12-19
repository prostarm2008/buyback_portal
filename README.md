# Prostarm – Buyback, TRCE Repair, Reusable Stock & Scrap Management Portal · v2.0.0

Static web portal (GitHub Pages) with a Power Automate + SharePoint backend – the same engine as SIMS.

```
index.html               page shell (sign-in, rail, dialogs)
css/app.css              styles (Prostarm brand tokens shared with SIMS)
js/config.js             ← the only file you edit: backend, flow URLs, shared key
js/sha256.js             password hashing (only hashes leave the browser)
js/users.js              no staff data in the published site
js/api.js                data engine: local / Power Automate adapters, change sets, sign-in, photos
js/masters.js            vocabularies, branch master, reference identifiers, demo accounts
js/core.js               data model, document numbers, save, stock helpers, scope rules
js/ui.js                 navigation, render, cards, dialogs, charts, request tracking
js/views/*.js            one file per module (provisions, collection, transfers, TRCE, scrap, audit, …)
js/export.js             CSV export and printing
js/app.js                sign-in, session, connection status, boot
js/vendor/xlsx.full.min.js   SheetJS 0.18.5 (Apache-2.0) – Excel import offline
assets/img/              Prostarm logos
templates/               users.json and BB_Masters.json samples
tools/common-password-hash.html   makes the value of "BB Common Password Hash"
docs/SETUP.md            SharePoint, Power Automate, GitHub and first-start steps
```

- **Local test mode** (`backend: 'local'`, as delivered): data stays in the browser; demo accounts, password `Prostarm@123`.
- **SharePoint mode** (`backend: 'powerautomate'`): import `BuybackPowerAutomate_2_0_0_0.zip`, paste the four flow URLs
  into `js/config.js`, upload `users.json`. Full steps: [docs/SETUP.md](docs/SETUP.md).
