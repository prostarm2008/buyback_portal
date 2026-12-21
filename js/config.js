/* =====================================================================
   Prostarm Buyback, TRCE Repair, Reusable Stock & Scrap Management Portal
   Runtime configuration. This is the ONLY file you edit to switch
   between local testing and the live Power Automate backend.
   ===================================================================== */
window.BB_CONFIG = {
  appName: 'Buyback, TRCE Repair, Reusable Stock & Scrap Management Portal',
  shortName: 'Buyback',
  version: '2.0.0',

  /* Data backend
     'local'         – everything stays in this browser. Use for offline testing / demos (demo accounts below).
     'powerautomate' – reads & writes go to the Power Automate HTTP flows below (SharePoint site "buyback").
                       Set this once flows BB-01 … BB-04 are imported and their URLs are pasted below. */
  backend: 'powerautomate',

  /* Where the user list comes from (backend 'powerautomate')
     'sharepoint' – users.json in SharePoint "BB Files/Data", returned by flow BB-04 only after a correct
                    password, so the published site holds no staff data. Use this for GitHub Pages.
     'file'       – users.json next to index.html (a private site only). */
  usersFrom: 'sharepoint',

  powerAutomate: {
    // Do NOT paste the real flow URLs/key here. These placeholders are swapped for the
    // real values at publish time by .github/workflows/pages.yml, from GitHub's own
    // encrypted Actions secrets — so the real addresses never sit in the committed
    // source or the git history, only in the final published page.
    snapshotUrl: '__BB_SNAPSHOT_URL__',   // BB-01  Read snapshot + change sets
    commitUrl: '__BB_COMMIT_URL__',       // BB-02  Save a change set (also sends the Outlook e-mails) and publish the snapshot
    uploadUrl: '__BB_UPLOAD_URL__',       // BB-03  Upload a photo to the SharePoint library "BB Files/Photos"
    authUrl: '__BB_AUTH_URL__',           // BB-04  Sign-in, change password, password reset (SharePoint list BB_Credentials)
    sharedKey: '__BB_SHARED_KEY__',       // sent as header x-bb-key; each flow rejects calls without it
    timeoutMs: 30000,
    // Every flow call costs Power Automate actions (daily limit of the flow owner). The portal reads others'
    // changes only from the visible tab while it is in use – raise these if the flows are slowed down.
    pollSeconds: 120,        // read changes every 2 min while the tab is visible and in use
    navPullSeconds: 60,      // opening another page reads changes only if the last read is older than this
    idleStopMinutes: 10,     // no clicks / keys for this long → no reads until the user is back
    maxBackoffSeconds: 600   // after errors wait longer each time, up to 10 min
  },

  /* Passwords
     Every user first signs in with the common password and must set a personal password at once.
     Personal passwords are never stored in users.json or in the portal data:
       backend 'powerautomate' – flow BB-04 keeps a salted SHA-256 hash in the SharePoint list BB_Credentials
       backend 'local'         – a separate store in this browser only (testing)
     The common password itself is checked by flow BB-04 (environment variable "BB Common Password Hash"),
     never by this file. */
  passwordPolicy: { minLength: 8, maxFailed: 5, lockMinutes: 15 },
  sessionTimeoutMin: 30,          // sign out after this many minutes without activity (backend 'powerautomate')

  /* Local testing only (backend 'local'): one shared demo password for the demo accounts, shown on the sign-in page.
     localForceChange true = the first sign-in of each demo account must set a personal password, as on SharePoint. */
  demoPassword: 'Prostarm@123',
  localForceChange: false,

  /* "Build a complete demo chain" on Flow test & handover writes test records. Off on SharePoint unless set here. */
  allowDemoChainOnline: false,

  /* Roles that publish the snapshot (compaction) when they sign in and it is due. */
  compactRoles: ['Admin', 'HOTRCE', 'Audit'],

  maxPhotoPx: 1400,               // photos are resized in the browser before upload
  currency: 'INR',

  /* Excel read/write (SheetJS 0.18.5, Apache-2.0) ships in js/vendor and works offline. */
  cdn: { sheetjs: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.mini.min.js' }
};
