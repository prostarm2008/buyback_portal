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
    // >>> PASTE HERE the HTTP URL of each flow (Power Automate → flow → trigger "manual" → HTTP URL)
    snapshotUrl: 'https://default000090a2d8654861ba6937e8e47451.72.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/04/workflows/eba0b575686e491ab4e7611681e342b8/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=Gxbb2vDeJF3uq6-OOxCydtGAuCKXrIrMuLcd0vaOgRE',   // BB-01  Read snapshot + change sets
    commitUrl: 'https://default000090a2d8654861ba6937e8e47451.72.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/05/workflows/24ff328205fc4351b07c485ad736f54b/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=3PMv6iyy2308TPapULhOrMhH2QvVztMd5acwHwIA-3U',     // BB-02  Save a change set (also sends the Outlook e-mails) and publish the snapshot
    uploadUrl: 'https://default000090a2d8654861ba6937e8e47451.72.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/04/workflows/a6a41b2221cb486681862c65fe64e142/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=SK31nT0QMBHKOhP-zKWeSgVB73dtc9ibckjcEscly9g',     // BB-03  Upload a photo to the SharePoint library "BB Files/Photos"
    authUrl: 'https://default000090a2d8654861ba6937e8e47451.72.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/10/workflows/0870dcdc75fb4f268c216729627d2134/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=w4s7bthoVEJmr9aw1pwbXsdfp3QKEZrTeQyOmUWrRLw',       // BB-04  Sign-in, change password, password reset (SharePoint list BB_Credentials)
    sharedKey: 'bb-08934ff7ae78bb799f30260f1da742fd',   // sent as header x-bb-key; each flow rejects calls without it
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
