# Buyback portal 2.0 – setup guide

Prostarm Buyback, TRCE Repair, Reusable Stock & Scrap Management Portal, rebuilt on the SIMS engine.
Same screens and workflow as before; new file layout, data engine, sign-in and Power Automate backend.

---

## 1. How it fits together

| Part | Where | What it does |
|---|---|---|
| Portal | GitHub Pages (this repository) | Plain files: `index.html`, `css/`, `js/`, `assets/`. `js/config.js` is the only file you edit. |
| BB-01 Snapshot | Power Automate | Returns the last published snapshot plus the change sets saved after it. |
| BB-02 Commit | Power Automate | Saves one change set per save in the portal; checks the role may change those records; e-mails queued notifications (Outlook); publishes the snapshot. |
| BB-03 Photo upload | Power Automate | Stores collection / dispatch / damage photos in `BB Files/Photos/<yyyy-MM>/`. |
| BB-04 Auth | Power Automate | Sign-in with the common password, personal password change, administrator reset. Returns `users.json` and a 12-hour session code. |
| BB-05 Mirror (optional) | Power Automate | Copies every record into the list `BB_Mirror` for Power BI / Excel. Leave off unless you need it. |
| SharePoint site `buyback` | Lists `BB_ChangeSets`, `BB_Control`, `BB_Credentials` (+ `BB_Mirror`), library `BB Files` | Where everything is stored. |

Every call carries the header `x-bb-key` (shared key) and, after sign-in, `x-bb-user` + `x-bb-token` (session code).
Only SHA-256 password hashes ever leave the browser.

---

## 2. SharePoint site

Use the existing site `https://prostarminfosys.sharepoint.com/sites/buyback` (or any site – then change the
**BB Site URL** environment variable). The new lists have new names, so they do not clash with the lists of the
earlier portal (`BB_Records`, `BB_Stock`, `BB_Masters`, `BB_Log`, `BB_Sequences`, `BB_SyncLog`).

Create these lists (Site contents → New → List → Blank list). Keep the default **Title** column.
"Multiple lines of text" columns must be **Plain text**.

| List | Columns (name – type) | Index (List settings → Indexed columns) |
|---|---|---|
| `BB_ChangeSets` | `Seq` – Number · `Data` – Multiple lines of text (plain) · `UserID` – Single line of text | **Seq** and **Title** |
| `BB_Control` | `BaseSeq` – Number · `NextSeq` – Number · `Data` – Multiple lines of text (plain) | – |
| `BB_Credentials` | `Data` – Multiple lines of text (plain) | Title |
| `BB_Mirror` *(only for BB-05)* | `RecordType` – Single line of text · `Branch` – Single line of text · `RecordDate` – Date and time · `Status` – Single line of text · `Data` – Multiple lines of text (plain) | Title |

Create a document library **`BB Files`** with two folders: **`Data`** and **`Photos`**.

Permissions:
- `BB_Credentials` and `BB Files/Data`: **stop inheriting**, keep only the account that owns the flows (and site owners).
  `Data` holds `users.json` and the snapshot `state.json`; the flows hand them out only after a correct password.
- `BB Files/Photos`: readable by all portal users (photo links open with their Microsoft 365 sign-in).
- `BB_ChangeSets`, `BB_Control`: flow account and site owners only.

A PnP PowerShell script that creates all of this is in `docs/create-sharepoint.ps1` (optional).

Upload to `BB Files/Data`:
- **`users.json`** – the user list (section 5). Start from `templates/users.sample.json`.
- *(optional)* **`BB_Masters.json`** – your branch master, used once at the first setup. Start from
  `templates/BB_Masters.sample.json`. Without it the branch master shipped with the portal is used.

---

## 3. Power Automate

1. Power Automate → **Solutions → Import solution** → `BuybackPowerAutomate_2_0_0_0.zip`.
2. Connections: pick (or create) a **SharePoint** connection and an **Office 365 Outlook** connection. The account
   of these connections sends the e-mails and must have access to the site.
3. Environment variables (shown during import; change later under Solution → Environment variables):

| Variable | Default | Set to |
|---|---|---|
| BB Site URL | `https://prostarminfosys.sharepoint.com/sites/buyback` | your site |
| BB ChangeSets List | `BB_ChangeSets` | list title (or its GUID) |
| BB Control List | `BB_Control` | list title (or GUID) |
| BB Credentials List | `BB_Credentials` | list title (or GUID) |
| BB Mirror List | `BB_Mirror` | only for BB-05 |
| BB Files Library Path | `/BB Files` | as in the library URL (`/BB Files` or `/BBFiles`) |
| BB Shared Key | *(random, preset)* | must equal `sharedKey` in `js/config.js` – leave both as delivered |
| BB Common Password Hash | hash of **`Buyback@2026`** | **change it**: open `tools/common-password-hash.html`, type your common password, paste the hash |
| BB Admin IDs | `PM1558,PM1567,PM1267` | employee IDs allowed to reset passwords |
| BB Portal URL | `https://YOUR-GITHUB-NAME.github.io/buyback_portal/` | the published portal address (link in every e-mail) |

4. Turn on **BB-01, BB-02, BB-03, BB-04**. Leave **BB-05** off unless you want the reporting mirror.
5. Recommended: **BB-02 Commit → Edit → trigger "manual" → ⋯ Settings** – if **Concurrency control** is offered,
   turn it on with degree of parallelism **1**, so saves are numbered strictly one after another. (The portal also
   copes without it: it re-reads the last few change sets and skips any it already has.)
6. Open each of BB-01 … BB-04 → trigger **manual** → copy the **HTTP URL**.

---

## 4. Portal configuration – `js/config.js`

```js
backend: 'powerautomate',          // was 'local'
powerAutomate: {
  snapshotUrl: '<HTTP URL of BB-01>',
  commitUrl:   '<HTTP URL of BB-02>',
  uploadUrl:   '<HTTP URL of BB-03>',
  authUrl:     '<HTTP URL of BB-04>',
  sharedKey:   '…',                // leave as delivered (same as the environment variable)
```

Raise `version` (e.g. `2.0.1`) whenever you publish a change: open portals then offer **Reload now**.

---

## 5. Users – `users.json`

One row per person:

```json
{ "userId": "PM1267", "name": "Prasenjit Das", "role": "Admin", "branch": "Head Office",
  "region": "West", "email": "name@prostarm.com", "reportsTo": "", "active": true }
```

| role | Who | Sees / does |
|---|---|---|
| `ProjectHead` | Project head | provisions of the team members who report to them |
| `Project` | Project team (`reportsTo` = project head ID) | raises provisions |
| `Branch` | Branch team (`branch` = e.g. `MH-Mumbai`) | collection, additional collection, opening stock, handover, service stock, returns, scrap |
| `BranchTRCE` | Branch TRCE (`branch` = their branch) | receipts, segregation, repair |
| `HOTRCE` | HO TRCE (`Head Office`) | HO TRCE inventory, repair, service stock, scrap |
| `Audit` | HO Finance Audit | audits, scrap finance verification, returns |
| `Admin` | Administrator | everything, masters, users, data |

The e-mail address is used for the Outlook notifications.

Making the file:
- **The first time** (nobody can sign in on SharePoint yet): open the portal in local mode (as delivered), sign in as
  `DEMO-AD1` / `Prostarm@123` → **Masters & administration → Users & roles** → *Download blank template*, fill it with
  your people, *Choose a filled file* → *Replace the user list* → sign in again as your own admin ID (password
  `Prostarm@123`) → **Download users.json**. Or edit `templates/users.sample.json` by hand.
- **Later**, on SharePoint: the same page checks the filled template and downloads a ready `users.json`.

Upload it to `BB Files/Data` (**Replace**). Changes apply at each person's next sign-in.

**First sign-in of every person:** employee ID + the common password → the portal asks for a personal password
(8+ characters, letters and a number). **Reset password** (Users & roles) sends a person back to the common
password; **Reset all passwords…** does it for everyone except you.

---

## 6. Publish on GitHub

Replace the contents of the repository with the contents of `Buyback-GitHub-Upload-v2.0.0.zip`
(keep the folder structure: `index.html`, `css/`, `js/`, `assets/`, `tools/`, `templates/`, `docs/`, `.github/`).
The old single 1.7 MB `index.html` is replaced by the new small one.

Settings → Pages: either **GitHub Actions** (the included workflow checks every script, then publishes) or
**Deploy from a branch → main → / (root)**.

---

## 7. First start on SharePoint

1. The administrator (an ID in `BB Admin IDs`, role `Admin` in `users.json`) signs in first and sets a password.
   The portal finds SharePoint empty and initialises it (branch master from `BB_Masters.json` or the built-in one).
2. Everyone else can now sign in.

### Bringing over existing data

- **From the earlier single-file portal or from local testing:** open the new portal in local mode
  (`backend: 'local'`) on the **same address** as before – it reads the data the old portal kept in that browser.
  Sign in as `DEMO-AD1` (or your imported admin) → **Masters & administration → Connection & data →
  Download a backup**. Then switch to `'powerautomate'`, sign in as administrator → **Restore a backup** → type RESTORE.
- A raw JSON export of the old portal database is accepted as well.

After the data is safely on the new lists, turn off and delete the old flow **BB_Api** (solution
`ProstarmBuybackTRCE`). Its environment variable `psi_ApiSecret` contains that flow's signed URL, so anyone who has
the old solution file could call it while it is on. The old lists can be deleted once you no longer need them.

---

## 8. Testing without SharePoint

`backend: 'local'` (as delivered): everything stays in the browser. Demo accounts `DEMO-PH1 … DEMO-AD1`, password
`Prostarm@123`; **Switch demo user** in the left rail; **Flow test & handover → Build a complete demo chain** creates
one record in every module. On SharePoint the demo chain is off (`allowDemoChainOnline: false`).

---

## 9. Troubleshooting

| Message | Cause / fix |
|---|---|
| "Not connected yet – the Power Automate flow addresses are missing" | `backend` is `'powerautomate'` but the URLs in `js/config.js` are empty. |
| "Not authorised (x-bb-key)" | `sharedKey` in `js/config.js` ≠ environment variable **BB Shared Key**. |
| "users.json not found in SharePoint BB Files/Data" | upload `users.json`; check **BB Files Library Path**. |
| "Employee ID or password is not correct" on the first sign-in | wrong common password, or **BB Common Password Hash** not made with `tools/common-password-hash.html`. |
| "Not saved – your role (…) may not change …" | BB-02 refused a change outside the person's role. Check the role in `users.json`. |
| Top bar: "Offline – n change(s) queued" | no connection, or the flows are slowed down (daily action limit). Changes wait on the device and are sent automatically; **Retry now** in the panel. |
| "Your session has expired" | 12-hour session ended, or the password was reset. Sign in again – queued changes are kept. |
| Sign-in slow | an administrator / HO TRCE / Audit sign-in publishes a fresh snapshot every 12 h; or press **Publish snapshot now** (Connection & data). |
