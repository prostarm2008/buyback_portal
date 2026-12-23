/* Solution blueprint — how the Buyback & TRCE portal is built, laid out like the Spare & TRCE blueprint.
   Tables marked "generated" are read from the same masters and rules the portal runs, so they cannot drift
   from the code: pages and roles (PAGES), conditions (COLLECT_CONDS → BUCKET_OF → LAND_AT), transfer types
   (TRANSFER_TYPES), locations (LOC), stages (TRF_STAGES, REP_STAGES) and the data collections (BB.COLLS). */

/* who may change which collection — the same table flow BB-02 checks on every save (docs: section 7) */
const BP_ACL={
  Project:['provisions'],
  ProjectHead:['provisions'],
  Branch:['provisions','additional','stock','transfers','handovers','openings','issues','scraps','repairs'],
  BranchTRCE:['provisions','stock','transfers','handovers','issues','scraps','repairs'],
  HOTRCE:['provisions','stock','transfers','handovers','issues','scraps','repairs','openings'],
  Audit:['audits','scraps','provisions','transfers','issues','stock','repairs'],
  Admin:['everything, including the branch master']
};

/* the steps a record goes through: record · from · action · who · mandatory inputs · screen */
const BP_TRANS=[
  ['Provision','—','Raise (form or bulk Excel upload)','Project team, Project head','Customer, PO number, site, branch, one material line or more','Buyback provisions'],
  ['Provision','Draft','Submit to the branch','Project team, Project head','At least one line; the branch is e-mailed','Buyback provisions'],
  ['Provision','Action Required','Record collection (held as draft)','Branch team','Quantity and physical condition per entry; photo optional','Collection — action required'],
  ['Provision','Action Required, Partially Collected','Line found at site / Nothing at site','Branch team','What was found and which line it replaces / reason for the nil','Collection — action required'],
  ['Provision','Draft entries','Submit collection → Partially or Fully Collected','Branch team','—  (stock is booked here; every line collected or declared nil closes the collection)','Collection — action required'],
  ['Provision (raised by project team)','Fully Collected','Finance check → Approve & close (Closed)','HO Finance Audit','Finance remarks (mandatory); one by one or several selected with the same remarks','Finance check & closure'],
  ['Additional material (recorded by branch)','Recorded','Finance check → Approve & close, or query','HO Finance Audit','Finance remarks; decision kept in finance record FIN-<entry>','Finance check & closure'],
  ['Provision','Fully Collected','Finance check → Raise query','HO Finance Audit','Query text; the branch is e-mailed','Finance check & closure'],
  ['Provision, additional material, scrap','Query with branch','Answer the finance query → back to finance','Branch team (HO TRCE for HO scrap)','Answer text; corrections made on the record first','Request tracking / the record'],
  ['Stock (collected)','Faulty, Unsegregated','Handover to TRCE (transfer B2T)','Branch team','Destination (Branch or HO TRCE), mode of despatch, docket for couriers','Handover to TRCE'],
  ['Transfer','Draft','Dispatch','Sender','Mode of despatch; docket number for a courier','Transfer management'],
  ['Transfer','Dispatched, In Transit','Record receipt → Accepted or Rejected','Receiver','Received quantity per line; damage details when damaged','Transfer management / TRCE'],
  ['Stock (at TRCE)','Unsegregated','Segregate','Branch TRCE, HO TRCE','Split into Reusable, Faulty, Scrap','Branch TRCE / HO TRCE inventory'],
  ['Repair ticket','—','Open and work','Branch TRCE, HO TRCE','Failure, engineer, outcomes: repaired, failed, condemned, to HO','Repair management'],
  ['Repair ticket','Awaiting Repair, Under Repair, Testing Done','Update stage / settle → Closed','Branch TRCE, HO TRCE','Repair remark for a failed unit; verdict before sending to HO','Repair management'],
  ['HO repaired handover','Pending','Confirm receipt / Return to bench','HO TRCE','Receiver, date','Repair management'],
  ['Issue to site','—','Issue serviceable material (return provision ticked)','Branch team, HO TRCE','Customer, DC number, issue quantity; return provision raised automatically','Service stock & re-issue'],
  ['Issue to site','Pending Return, Partially Returned','Record return → opens Update collection on its return provision','Branch team','As for any collection; Pending returns follows the provision','Pending returns'],
  ['Return provision (against an issue)','Action Required → collected','Closes itself when the return is collected — re-issue is stock movement, not sent to finance','Branch team','As for any collection','Collection — action required'],
  ['Issue to site','Fully Returned, Short Closed','Closed with its return provision; an older return without one → Close','Branch team','—','Pending returns'],
  ['Scrap disposal','—','Request vendor pickup','Branch team, HO TRCE','Scrap stock line and quantity','Scrap management'],
  ['Scrap disposal','Pickup Requested → Vendor Pickup → Vendor Accepted','Update','Branch team / HO TRCE','Vendor, pickup date, weight, certificate, invoice, value','Scrap management'],
  ['Scrap disposal','Vendor Accepted','Finance check → Approve & close, or query','HO Finance Audit','Value, invoice, payment; finance remarks','Finance check & closure'],
  ['Audit','—','Record an inventory audit (count only — closes nothing)','HO Finance Audit','Scope, branch, date, physical count, outcome','Audit management']
];

function bpArchSVG(){
  const B=(x,y,w,h,t,s,cls)=>`<rect class="bp-bx ${cls||''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>
    <text class="bp-t1" x="${x+12}" y="${y+22}">${t}</text>${s?`<text class="bp-t2" x="${x+12}" y="${y+40}">${s}</text>`:''}`;
  const chip=(x,y,t,s)=>`<rect class="bp-chip" x="${x}" y="${y}" width="250" height="40" rx="6"/>
    <text class="bp-t3" x="${x+10}" y="${y+17}">${t}</text><text class="bp-t2" x="${x+10}" y="${y+32}">${s}</text>`;
  const A=(x1,y1,x2,y2,d)=>`<line class="bp-ar ${d?'dash':''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#bpah)"/>`;
  return `<svg class="bp-svg" viewBox="0 0 1000 470" role="img" aria-label="System architecture of the Buyback portal">
   <defs><marker id="bpah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="bp-ahp"/></marker></defs>
   ${B(10,30,190,62,'Browser · desktop','Chrome / Edge, any branch')}
   ${B(10,112,190,62,'Browser · mobile','Phone camera for photos')}
   ${B(10,250,190,80,'GitHub Pages','Static portal: HTML, CSS, JS','')}
   <text class="bp-t2" x="22" y="318">repo buyback_portal · Actions</text>
   ${B(10,360,190,62,'GitHub secrets','URLs + key, filled at publish','ext')}
   <rect class="bp-bx hl" x="270" y="20" width="290" height="300" rx="10"/>
   <text class="bp-t1" x="286" y="46">Power Automate · HTTP flows</text>
   <text class="bp-t2" x="286" y="64">Header x-bb-key + session code on every call</text>
   ${chip(290,80,'BB-01 Snapshot','state.json + change sets since last read')}
   ${chip(290,128,'BB-02 Commit','role check · save change set · e-mails')}
   ${chip(290,176,'BB-03 Photo upload','BB Files/Photos/yyyy-MM')}
   ${chip(290,224,'BB-04 Auth','passwords · session codes · users.json')}
   ${chip(290,272,'BB-05 Mirror (optional)','one row per record for reporting')}
   <rect class="bp-bx" x="630" y="20" width="360" height="300" rx="10"/>
   <text class="bp-t1" x="646" y="46">SharePoint · /sites/buyback</text>
   ${chip(650,68,'BB_ChangeSets','one row per save (Seq indexed)')}
   ${chip(650,116,'BB_Control','base and next sequence numbers')}
   ${chip(650,164,'BB Files library','Data/state.json, users.json · Photos/')}
   ${chip(650,212,'BB_Credentials','password hash, 3 newest session codes')}
   ${chip(650,260,'BB_Mirror (optional)','for Power BI and Excel')}
   ${B(630,360,170,62,'Outlook','notification e-mails','ext')}
   ${B(820,360,170,62,'Power BI / Excel','reads BB_Mirror','ext')}
   ${A(200,61,270,120)}${A(200,143,270,150)}${A(200,290,270,250)}${A(105,360,105,330,1)}
   ${A(540,100,650,88)}${A(540,148,650,136)}${A(540,196,650,184)}${A(540,244,650,232)}${A(540,292,650,280)}
   ${A(450,320,700,360,1)}${A(905,320,905,360,1)}
   <text class="bp-t2" x="270" y="350">Every save is a change set: only what changed travels.</text>
   <text class="bp-t2" x="270" y="368">BB-02 refuses a collection the role may not change (409),</text>
   <text class="bp-t2" x="270" y="386">so nothing is written that the sender is not allowed to write.</text>
   <text class="bp-t2" x="270" y="404">Stock quantities travel as deltas — two people taking from</text>
   <text class="bp-t2" x="270" y="422">the same stock line at once are both counted.</text>
  </svg>`;
}
function bpLifeSVG(){
  const st=[['Provision','Project team'],['Collection','Branch team'],['Handover','Branch → TRCE'],['Segregation','Branch / HO TRCE'],
    ['Repair','TRCE bench'],['Service stock','Branch'],['Re-issue to site','Branch'],['Return','Branch'],['Finance closure','HO Finance Audit']];
  const w=104, gap=6;
  return `<svg class="bp-svg" viewBox="0 0 1000 172" role="img" aria-label="Material lifecycle">
   <defs><marker id="bpah2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="bp-ahp"/></marker></defs>
   ${st.map((s,i)=>{const x=8+i*(w+gap);return `<rect class="bp-bx ${i===0||i===7?'hl':''}" x="${x}" y="20" width="${w}" height="56" rx="8"/>
     <text class="bp-t3" x="${x+w/2}" y="44" text-anchor="middle">${s[0]}</text><text class="bp-t2" x="${x+w/2}" y="62" text-anchor="middle">${s[1]}</text>
     ${i<st.length-1?`<line class="bp-ar" x1="${x+w}" y1="48" x2="${x+w+gap}" y2="48" marker-end="url(#bpah2)"/>`:''}`;}).join('')}
   <path class="bp-ar dash" d="M${8+3*(w+gap)+w/2} 76 V106 H${8+8*(w+gap)+w/2} V80" marker-end="url(#bpah2)"/>
   <text class="bp-t2" x="${8+4*(w+gap)+10}" y="100">Scrap: vendor pickup → finance verification → closed</text>
   <path class="bp-ar dash" d="M${8+7*(w+gap)+w/2} 76 V140 H${8+1*(w+gap)+w/2} V80" marker-end="url(#bpah2)"/>
   <text class="bp-t2" x="${8+2*(w+gap)}" y="160">A return from site is collected on its own return provision — same Collection screen, same rules; Pending returns follows it.</text>
  </svg>`;
}
function bpErSVG(){
  const P={provisions:[400,20],additional:[60,20],stock:[400,150],transfers:[700,150],handovers:[700,60],repairs:[700,250],
    issues:[100,150],scraps:[400,280],audits:[100,280],openings:[60,90],log:[100,360],notif:[400,360],files:[700,360]};
  const L=[['provisions','stock'],['additional','stock'],['openings','stock'],['stock','transfers'],['stock','repairs'],['repairs','handovers'],
    ['issues','provisions'],['issues','stock'],['stock','scraps'],['repairs','scraps'],['audits','provisions'],['handovers','transfers']];
  const W=n=>['provisions','stock'].includes(n)?190:150, H=()=>36, c=n=>[P[n][0]+W(n)/2,P[n][1]+H(n)/2];
  return `<svg class="bp-svg" viewBox="0 0 900 410" role="img" aria-label="How the records refer to each other">
   ${L.map(([a,b])=>{const [x1,y1]=c(a),[x2,y2]=c(b);return `<line class="bp-erl" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;}).join('')}
   ${Object.entries(P).map(([n,[x,y]])=>`<rect class="bp-bx ${['provisions','stock'].includes(n)?'hl':''}" x="${x}" y="${y}" width="${W(n)}" height="${H(n)}" rx="7"/>
     <text class="bp-t3" x="${x+W(n)/2}" y="${y+H(n)/2+4}" text-anchor="middle">${n} · ${N((DB[n]||[]).length)}</text>`).join('')}
  </svg>`;
}
const BP_FIELDS={
  provisions:'id BBP-yyyy-USER-nnnn · status · customer · site · branch · region · po · poDate · projectId · pm · expDate · uidNo · siteId · atmId · caseNo · ticket · issueRef · fin{ status · remarks · by · at · query · history } · items[ cat · cap · ah · make · vdc · qty · collected[ qty · date · cond · photo · draft ] · nil · found · issueLine ] · log[]',
  additional:'id AC-… · branch · customer · site · lines collected without a provision · photos · finReplies[] (answers to finance queries)',
  stock:'id · cat · cap · ah · make · vdc · qty · cond · bucket · targetBucket · locType · branch · status · srcKind · srcRef · serial · reference identifiers',
  transfers:'id TRF-yyyy-USER-nnnnn · type · fromLoc · fromBranch · toLoc · toBranch · status · provRefs · dispatch{ date · courier · docket · packages · photos } · lines[ qtySent … ] · receipt · log[]',
  repairs:'id RPR-yyyy-USER-nnnn · loc · branch · provRef · qty · status · failure · engineer · repairedQty · failedQty · scrapQty · hoQty · log[]',
  issues:'id ISS-yyyy-USER-nnnn · branch · customer · site · dcNo · expReturn · lines[ desc · qty · src ] · retRef RTN-… · provRef BBP-… · closed',
  audits:'id AUD-yyyy-USER-nnnn · scope · branch · date · system · physical · outcome · remarks · files · reference identifiers; finance records FIN-<additional entry> · refKind · ref · fin{ status · remarks · query · history }',
  scraps:'id SCR-yyyy-USER-nnnn · branch · qty · status · vendor · pickupDate · weight · certificate · invoice · value · payment',
  handovers:'id HOV-yyyy-USER-nnnn · repairRef · qty · status · receiver · receivedAt',
  openings:'id AL-… · branch · location · lines of opening stock',
  notif:'id · to · subject · body · status QUEUED / SENT',
  log:'id · t · by · txt (last 300 kept)',
  files:'id · name · url (photos in BB Files/Photos)',
  branches:'name (key) · code · state · region',
  users:'id · name · email · role · branch · region · active (users.json, never in the data)'
};
const BP_API=[
  ['POST','BB-01 Snapshot','{"action":"snapshot","full":true,"sinceSeq":0}','base state.json, baseSeq, change sets after it (5,000 per call, more:true asks again)'],
  ['POST','BB-02 Commit','{"action":"commit","changeSet":{id,user,clientTs,act,colls,changes}}','200 {seq} · duplicate ID → 200 duplicate:true · role refused → 409 rejected · 500 → the portal retries'],
  ['POST','BB-02 Commit','{"action":"compact","baseSeq":n,"state":{…}}','publishes the snapshot state.json (administrator)'],
  ['POST','BB-03 Photo upload','{"fileName":"…jpg","contentBase64":"…"}','200 {url} of the photo in BB Files/Photos/yyyy-MM'],
  ['POST','BB-04 Auth','login · change · reset · resetAll · masters','session code (12 h, 3 newest kept), users.json after a correct password'],
  ['—','BB-05 Mirror','SharePoint trigger on BB_ChangeSets','copies each record into BB_Mirror for Power BI / Excel (optional)']
];

function viewBlueprint(){
  const roles=Object.keys(ROLE_LABEL);
  const pageRows=Object.entries(PAGES);
  const conds=COLLECT_CONDS.map(c=>{const B=BUCKET_OF(c.k), L=LAND_AT(B); return [c.k,B,LOC[L.locType]||L.locType,NEEDS_TRCE(B)?'Yes — handover to a TRCE':'No — straight into branch stock',c.hint];});
  const th=a=>`<thead><tr>${a.map(x=>`<th>${x}</th>`).join('')}</tr></thead>`;
  const td=v=>`<td><small style="color:var(--ink)">${esc(v)}</small></td>`;
  const sec=(n,t,p,body)=>`<div class="panel bp-sec"><header><div><h3>${n}. ${t}</h3>${p?`<p>${p}</p>`:''}</div></header><div class="pad">${body}</div></div>`;
  return `<div class="banner"><b>Solution blueprint — Buyback &amp; TRCE</b>
    <p>How this portal is built and how it runs: the architecture on Microsoft 365, the material lifecycle, every workflow step with
    its owner and mandatory inputs, roles, the data design, the flow contracts, the repository and the go-live steps.
    Tables marked <b>generated</b> are read from the rules the portal runs, so they always match this version (v${esc(BB_CONFIG.version)}).</p></div>
   <div class="bp">
   ${sec(1,'System architecture','No server of our own: a static portal on GitHub Pages, four Power Automate HTTP flows, SharePoint as the system of record.',
     bpArchSVG()+`<div class="grid g3" style="margin-top:12px">
       <div class="hint" style="margin:0"><b>Portal</b><br>Plain files (index.html, css/, js/) — no build step. Runs the full workflow engine in the browser and keeps a copy of the data for offline work; saves queue and retry.</div>
       <div class="hint" style="margin:0"><b>Flows</b><br>The only door to the data. Shared key + session code on every call; BB-02 checks the role against the collections a change set touches before writing.</div>
       <div class="hint" style="margin:0"><b>SharePoint</b><br>Append-only change sets plus a published snapshot. Every device rebuilds the same state from them, so nothing is overwritten by a slower device.</div></div>`)}
   ${sec(2,'Material lifecycle','From the provision raised by the project team to the material back in stock, re-issued, scrapped or closed by audit.',
     bpLifeSVG()+`<div class="section-h">Condition decides where collected material lands · generated</div>
     <div class="tbl-scroll"><table>${th(['Condition at collection','Bucket','Lands in','TRCE needed','Meaning'])}<tbody>${conds.map(r=>`<tr>${r.map(td).join('')}</tr>`).join('')}</tbody></table></div>
     <div class="section-h">Movement types · generated</div>
     <div class="tbl-scroll"><table>${th(['Code','Movement','From','To','Bucket on arrival'])}<tbody>${TRANSFER_TYPES.map(t=>`<tr>${[t.k,t.label,LOC[t.from]||t.from,LOC[t.to]||t.to,t.bucket==='keep'?'unchanged':t.bucket].map(td).join('')}</tr>`).join('')}</tbody></table></div>
     <div class="grid g2" style="margin-top:12px">
       <div class="hint" style="margin:0"><b>Transfer stages</b><br>${TRF_STAGES.map(esc).join(' → ')} (or Rejected)</div>
       <div class="hint" style="margin:0"><b>Repair stages</b><br>${REP_STAGES.map(esc).join(' → ')}</div></div>`)}
   ${sec(3,'Workflow transitions','Each step, the status it starts from, who owns it and what must be entered. The portal refuses the step without the mandatory inputs.',
     `<div class="tbl-scroll"><table>${th(['Record','From status','Action','Owner','Mandatory inputs','Screen'])}<tbody>${BP_TRANS.map(r=>`<tr>${r.map(td).join('')}</tr>`).join('')}</tbody></table></div>`)}
   ${sec(4,'Roles and access','Which screens each role sees (generated from the portal) and which collections the server lets each role change.',
     `<div class="tbl-scroll"><table>${th(['Screen'].concat(roles.map(r=>esc(ROLE_LABEL[r]))))}<tbody>${pageRows.map(([k,p])=>`<tr><td><small style="color:var(--ink)">${esc(p.t)}</small></td>${roles.map(r=>`<td style="text-align:center">${p.roles.includes(r)?'<b style="color:var(--teal)">✓</b>':'<span style="color:var(--line)">·</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
     <div class="section-h">Server role check in BB-02 — collections each role may change (everyone: notif, log, files, number series)</div>
     <div class="tbl-scroll"><table>${th(['Role','May change'])}<tbody>${Object.entries(BP_ACL).map(([r,c])=>`<tr>${td(ROLE_LABEL[r]||r)}${td(c.join(', '))}</tr>`).join('')}</tbody></table></div>
     <div class="hint">Scope on top of the role: a branch team, branch TRCE or branch store sees only its own branch; project team only the provisions it raised; project head its team's; HO Finance Audit sees collection-complete records for verification.</div>`)}
   ${sec(5,'Data design','One JSON record per document, grouped in collections. Lines show which record points at which; the count is what this portal holds now.',
     bpErSVG()+`<div class="section-h">Collections · generated</div>
     <div class="tbl-scroll"><table>${th(['Collection','Key','Records now','Main fields'])}<tbody>${Object.entries(BB.COLLS).map(([c,k])=>`<tr><td style="white-space:nowrap"><b>${esc(c)}</b></td>${td(k)}<td class="num">${Array.isArray(DB[c])?N(DB[c].length):'—'}</td>${td(BP_FIELDS[c]||'')}</tr>`).join('')}</tbody></table></div>
     <div class="section-h">Document numbers</div>
     <div class="hint" style="margin-top:0">Per person, so two people offline never take the same number: <b>BBP</b> provision · <b>ISS</b> issue · <b>RTN</b> return provision tag · <b>RTR</b> return receipt (older) · <b>TRF</b> transfer · <b>RPR</b> repair · <b>HOV</b> HO handover · <b>SCR</b> scrap · <b>AUD</b> audit — e.g. BBP-2026-PM086-0003.</div>
     <div class="section-h">SharePoint storage</div>
     <div class="tbl-scroll"><table>${th(['List / library','Columns','One row is','Written by'])}<tbody>${[
       ['BB_ChangeSets','Title (change set ID) · Seq (indexed) · Data · UserID','one save from the portal','BB-02'],
       ['BB_Control','Title = BB · BaseSeq · NextSeq · Data','the single control row','BB-02'],
       ['BB_Credentials','Title (employee ID) · Data (hash, session codes)','one person\u2019s password record','BB-04'],
       ['BB_Mirror (optional)','Title · RecordType · Branch · RecordDate · Status · Data','one portal record','BB-05'],
       ['BB Files / Data','users.json · state.json · cs-<id>.json (change sets over 60,000 characters)','files','administrator, BB-02'],
       ['BB Files / Photos','yyyy-MM/<file>.jpg (resized to 1400 px)','one photo','BB-03']].map(r=>`<tr>${r.map(td).join('')}</tr>`).join('')}</tbody></table></div>`)}
   ${sec(6,'Flow contracts','All calls POST JSON with header x-bb-key; BB-01/02/03 also x-bb-user and x-bb-token. Errors reply with a plain message the portal shows.',
     `<div class="tbl-scroll"><table>${th(['Method','Flow','Request','Reply'])}<tbody>${BP_API.map(a=>`<tr><td><b>${a[0]}</b></td><td><b>${esc(a[1])}</b></td><td class="mono"><small style="color:var(--ink)">${esc(a[2])}</small></td>${td(a[3])}</tr>`).join('')}</tbody></table></div>`)}
   <div class="grid g2 bp-two">
   ${sec(7,'Repository and component structure','',`<pre class="bp-pre">${esc(`buyback_portal/
├─ index.html            shell, sign-in, script order
├─ css/app.css           tokens, rail, tables, print
├─ js/
│  ├─ config.js          version, flow URLs (placeholders)
│  ├─ api.js             change sets, queue, flow calls
│  ├─ core.js            data model, stock booking, migrations
│  ├─ masters.js         roles, conditions, movements
│  ├─ ui.js              rail, render, next action
│  ├─ app.js             sign-in, sync, boot
│  ├─ export.js          CSV / Excel exports
│  ├─ vendor/            SheetJS (Excel read/write)
│  └─ views/             one file per screen
│     dashboard provisions collection additional opening
│     inventory transfers trce service scrap audit
│     reports admin flowtest blueprint
├─ templates/            bulk upload Excel templates
├─ assets/img/           logo and icons
├─ tools/                common-password-hash.html
├─ docs/create-sharepoint.ps1
└─ .github/workflows/pages.yml   check → fill secrets → publish`)}</pre>`)}
   ${sec(8,'Deployment and go-live','',`<pre class="bp-pre">${esc(`one-time:
  1 SharePoint site /sites/buyback
    run docs/create-sharepoint.ps1 (lists + BB Files)
  2 Import the Power Automate solution
    set connection references (SharePoint, Outlook)
    set environment variables (site, key, admin IDs, portal URL)
    turn on BB-01 … BB-04 (BB-05 only for reporting)
  3 Upload users.json to BB Files/Data
  4 GitHub repository secrets:
    BB_SNAPSHOT_URL  BB_COMMIT_URL  BB_UPLOAD_URL
    BB_AUTH_URL      BB_SHARED_KEY
  5 Settings > Pages > Source = GitHub Actions

every release:
  replace the changed files, push to main
  pages.yml checks every script parses, fills the
  secrets into js/config.js, publishes
  users press Ctrl+F5 once; footer shows the version`)}</pre>`)}
   </div>
   ${sec(9,'Audit trail, notifications and security','',`<div class="grid g3">
     <div><b>Audit trail</b><p class="bp-p">Every save is an append-only change set carrying who, when, which portal step (act) and the full records changed. Each record keeps its own log (raised, collected, submitted, handed over, received, closed). The connection panel lists the saves; BB_ChangeSets is the permanent history and can be exported.</p></div>
     <div><b>Notifications</b><p class="bp-p">Workflow steps queue e-mails inside the change set (to the branch on a new provision, TRCE on a handover, audit on a complete collection, the branch on a finance query and finance on its answer, the receiver of a transfer). BB-02 sends them through Outlook after saving — at most 25 per save — and marks them SENT.</p></div>
     <div><b>Security</b><p class="bp-p">Flow addresses and the shared key live only in GitHub secrets and are filled in at publish. Passwords never leave the browser — only SHA-256 hashes; 5 wrong tries lock for 15 minutes; session codes expire after 12 h. BB-02 refuses any change outside the role (409). Data folder closed to everyone but the flow account.</p></div></div>`)}
   <div class="grid g2 bp-two">
   ${sec(10,'Roadmap','',[
       ['Now','Live on SharePoint','Provision → collection → TRCE → repair → re-issue → return → scrap → finance check & closure with remarks, one record per step, Pending returns driven by the return provision.'],
       ['Next','Reporting','Turn on BB-05 Mirror; Power BI pack on collections, variance, TRCE turnaround, scrap value and returns ageing.'],
       ['Next','Integrity page','Rules checked across records (stock never negative, collection vs stock, returns vs provisions) with the exceptions listed for HO.'],
       ['Later','Mobile capture','Installable app shell, barcode / QR scan of serial numbers at collection and receipt.'],
       ['Later','ERP hand-off','Export closed provisions and scrap sales to accounts in the ERP format.']]
     .map(p=>`<div class="bp-phase"><b>${p[0]}: ${p[1]}</b><p class="bp-p">${p[2]}</p></div>`).join(''))}
   ${sec(11,'Future AI features','',`<div class="tbl-scroll"><table>${th(['Feature','Uses','Gives'])}<tbody>${[
       ['Collection forecast','Provisions by branch, due dates, past collection lead time','Expected units per branch per week'],
       ['Repair outcome prediction','Material, failure text, age, past outcomes','Likely scrap routed straight to disposal'],
       ['Variance anomaly flags','Short / over collections, nil declarations by site','Sites and branches worth an audit visit'],
       ['Re-issue suggestions','Service stock, open issues, pending returns','Which branch should send reusable stock where'],
       ['Photo check','Collection photos','Condition and make read from the photo, mismatches flagged']].map(r=>`<tr><td><b>${esc(r[0])}</b></td>${td(r[1])}${td(r[2])}</tr>`).join('')}</tbody></table></div>`)}
   </div></div>`;
}
