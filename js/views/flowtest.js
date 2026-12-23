/* Flow test & handover, demo chain
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   FLOW TEST & HANDOVER — the page that answers
   "I created a provision and the branch cannot see it"
   ============================================================ */
function viewFlow(){
  /* every count and row on this page is drawn from what this user may see */
  const VP=DB.provisions.filter(scopeProv);
  const drafts=VP.filter(p=>p.status==='Draft');
  const mine=drafts.filter(p=>ME.role==='Admin'||p.pmId===ME.id);
  const branchUser=b=>USERS.filter(u=>u.role==='Branch'&&u.branch===b).map(u=>u.id).join(' / ')||'—';
  const who=r=>USERS.filter(u=>u.role===r&&u.active!==false).map(u=>u.id).slice(0,4).join(' / ')||'none set up';
  const trceUser=b=>USERS.filter(u=>u.role==='BranchTRCE'&&u.branch===b).map(u=>u.id).join(' / ')||'—';
  /* the demo chain writes test records: local testing only, unless js/config.js allows it on SharePoint */
  document.getElementById('pgActions').innerHTML=ONLINE()
    ?(BB_CONFIG.allowDemoChainOnline&&ME.role==='Admin'?`<button class="btn" onclick="if(confirm('This writes a set of DEMO records to SharePoint for everyone. Continue?'))runScenario()">Build a complete demo chain</button>`:'')
    :`<button class="btn" onclick="runScenario()">Build a complete demo chain</button>
     <button class="btn ghost sm" onclick="if(confirm('Reset all demo data?'))resetAll()">Reset demo data</button>`;

  const steps=[
    ['1','Raise the provision','Project team — '+who('Project'),'Buyback provisions ▸ New provision. Pick the receiving branch carefully: that one branch is the only one that will see it.',
      VP.length+' provision(s) you can see'],
    ['2','Add line items and SUBMIT','Project team — '+who('Project'),'A draft is invisible to the branch. Open it and press Submit to branch.',
      drafts.length?drafts.length+' still in draft — not visible to any branch':'no drafts pending'],
    ['3','Collect against provision','Branch — the branch on the provision','Collection — action required ▸ Collect per line. Short and over collection are both allowed.',
      VP.filter(p=>['Action Required','Partially Collected'].includes(p.status)).length+' awaiting collection'],
    ['4','Additional collection','Branch','Additional collection ▸ for anything not on a provision.',
      DB.additional.length+' additional entries'],
    ['5','Hand over to TRCE','Branch','Branch collection inventory ▸ Hand over to TRCE. Dispatch creates the transfer.',
      DB.transfers.filter(t=>t.type==='B2T').length+' handover transfers'],
    ['6','Receive the transfer','Branch TRCE — '+who('BranchTRCE'),'Transfer management ▸ open the transfer ▸ Record receipt. Counting it in puts the material into stock and closes the note.',
      DB.transfers.filter(t=>['Dispatched','In Transit','Received'].includes(t.status)).length+' transfers open'],
    ['7','Segregate','Branch TRCE','Branch TRCE ▸ Unsegregated ▸ Segregate into scrap, faulty and reusable.',
      N(sumQty(DB.stock.filter(s=>s.bucket==='Unsegregated')))+' units unsegregated'],
    ['8','Repair','Branch TRCE / HO TRCE — '+who('HOTRCE'),'Faulty bucket ▸ Open repair ▸ advance Under repair → Testing → Repaired → Reusable.',
      DB.repairs.filter(r=>r.status!=='Reusable').length+' open repair tickets'],
    ['9','Reusable to service stock','Branch TRCE','Transfer type Branch TRCE → Branch stock, then verify at the branch.',
      N(sumQty(stockAt('BranchService')))+' units in service stock'],
    ['10','Issue to customer site','Branch','Service stock & re-issue ▸ Issue to site with ATM ID, site ID, call and ticket.',
      DB.issues.length+' issues recorded'],
    ['11','Scrap disposal','Branch TRCE raises, Audit closes — '+who('Audit'),'Scrap bucket ▸ Raise pickup, then Scrap management through to Finance verified.',
      DB.scraps.filter(s=>s.status!=='Closed').length+' open disposals'],
    ['12','Audit','HO Finance Audit — '+who('Audit'),'Audit management ▸ New audit against any inventory pool.',
      invAudits().length+' audits recorded']
  ];

  return `<div class="banner" style="border-left-color:var(--red)"><b>Why a new provision may not show at the branch</b>
    <p>Only two things stop it, and both are visible below.<br>
    <b>1. It is still a draft.</b> A provision is invisible to every branch until you press <b>Submit to branch</b>. Drafts are listed below with a Submit button.<br>
    <b>2. The branch does not match.</b> A provision goes to exactly one branch — the one chosen on the form. Signing in as a branch user of any other branch will not show it. The branch and its demo login are named on every provision.<br>
    <b>Note on this prototype:</b> data lives in this browser only. Two different machines, or one browser in private mode, will not share records. Use the <b>Switch demo user</b> control in the left rail to move between roles in the same browser.</p></div>

  ${mine.length?`<div class="section-h">Drafts that no branch can see yet</div>
   <div class="act-strip">${mine.map(p=>`<div class="act late">
     <div class="who"><b>${p.id} · ${esc(p.customer)}</b>
       <small>Receiving branch ${esc(p.branch)} · branch login ${branchUser(p.branch)}</small>
       <small>${p.items.length} line item(s) · ${N(provQty(p))} units</small></div>
     <div class="due">${tag('Draft')}<b style="margin-top:5px">${p.items.length?'ready to submit':'add line items first'}</b></div>
     <button class="btn ghost sm" onclick="openProv('${p.id}')">Open</button>
     <button class="btn teal sm" onclick="submitProvision('${p.id}')" ${p.items.length?'':'disabled'}>Submit to branch</button></div>`).join('')}</div>`:''}

  <div class="banner" style="margin-top:18px"><b>Who can see a provision</b>
    <p>A buyback provision is visible to four parties and to nobody else: the
    <b>project team member who raised it</b>, the <b>project head</b> that person reports to
    (${esc(who('ProjectHead'))}), the <b>branch team of the branch it was raised against</b>
    — and only once it has been submitted — and <b>HO Admin</b>.
    Branch TRCE and HO TRCE never see a provision at all; they work from transfer
    notes and repair tickets. HO Finance Audit sees a record only after collection
    is complete and it has entered the verification window.</p></div>

  <div class="section-h">Where your provisions currently sit</div>
  <div class="panel"><div class="tbl-scroll"><table>
   <thead><tr><th>Provision</th><th>Customer</th><th>Receiving branch</th><th>Branch login that sees it</th><th>TRCE login</th><th>Status</th><th>Visible to branch?</th></tr></thead>
   <tbody>${VP.length?VP.map(p=>`<tr class="clickrow" onclick="openProv('${p.id}')">
     <td><b>${p.id}</b></td><td>${esc(p.customer)}</td><td>${esc(p.branch)}</td>
     <td class="mono">${branchUser(p.branch)}</td><td class="mono">${trceUser(p.branch)}</td><td>${tag(p.status)}</td>
     <td>${p.status==='Draft'?'<span class="tag t-red">No — still a draft</span>':'<span class="tag t-teal">Yes</span>'}</td></tr>`).join('')
     :`<tr><td colspan="7">${emptyBox(
        CAN('prov')?'No provisions yet':'Provisions are not visible to this role',
        CAN('prov')?'Use Build a complete demo chain above.'
         :'A provision is visible only to the person who raised it, their project head, the branch it was raised against, and HO Admin.'
       )}</td></tr>`}</tbody></table></div></div>

  <div class="section-h">End-to-end test script</div>
  <div class="panel"><div class="tbl-scroll"><table>
   <thead><tr><th>#</th><th>Step</th><th>Sign in as</th><th>What to do</th><th>Right now</th></tr></thead>
   <tbody>${steps.map(s=>`<tr><td class="mono"><b>${s[0]}</b></td><td><b>${s[1]}</b></td><td class="mono"><small>${esc(s[2])}</small></td>
     <td><small>${s[3]}</small></td><td><small style="color:var(--muted)">${esc(s[4])}</small></td></tr>`).join('')}</tbody></table></div></div>`;
}

/* build one complete chain through every module, for testing */
function runScenario(){
  const br='MH-Mumbai';
  const pmUser=USERS.find(u=>u.role==='Project'), bUser=USERS.find(u=>u.role==='Branch'&&u.branch===br),
        tUser=USERS.find(u=>u.role==='BranchTRCE'&&u.branch===br), aUser=USERS.find(u=>u.role==='Audit');
  const made=[];
  /* the one reference carried right through the chain */
  const REF={uidNo:'PRO-DEMO-'+Date.now().toString(36).toUpperCase(),siteId:'MH6065',atmId:'BOBMH0001',
             caseNo:'0006363',ticket:'TKT-DEMO-1'};
  /* 1-2 provision, submitted */
  const p=refInherit({id:'BBP-'+YR()+'-'+nextNo('prov',4),
    customer:'BANK OF BARODA',address:'Demo site, Thane West - 400601',site:'BOB Demo Site',state:STATE_OF[br],
    branch:br,region:REGION[br],po:'PO/DEMO/'+Date.now().toString(36).toUpperCase(),poDate:today(),projectId:'PRJ-DEMO',
    projectName:'End-to-end demo chain',pm:pmUser.name,pmId:pmUser.id,createdBy:pmUser.id,createdAt:stamp(),
    expDate:today(),provDate:today(),
    status:'Action Required',items:[
      {id:uid('PI'),cat:'Battery',cap:'12 V',ah:'65 AH',make:'Exide',vdc:'',code:'BAT-12V-65',uom:'Nos',qty:30,collected:[]},
      {id:uid('PI'),cat:'UPS',cap:'3 KVA',make:'Prostarm',vdc:'96',code:'UPS-3K-96',uom:'Nos',qty:4,collected:[]}],
    log:[{t:stamp(),by:pmUser.id,txt:'Provision created (demo chain). Reference — '+refLine(REF)+'.'},
         {t:stamp(),by:pmUser.id,txt:'Submitted — action required at '+br+'.'}]},REF);
  DB.provisions.unshift(p); made.push('Provision '+p.id);
  /* 3 collection: one short, one over */
  const coll=(i,q,cond)=>{ i.collected.push(refInherit({id:uid('CL'),qty:q,date:today(),cond,remarks:'',photo:'IMG_DEMO.jpg',by:bUser.id},p));
    const B=BUCKET_OF(cond), L=LAND_AT(B);
    return addStock(refInherit({cat:i.cat,cap:i.cap,ah:i.ah,make:i.make,vdc:i.vdc,qty:q,cond,bucket:L.bucket,
      locType:L.locType,targetBucket:B,branch:br,status:'Available',srcKind:'Provision',srcRef:p.id,
      code:i.code||'',customer:p.customer,site:p.site,createdAt:today()},p)); };
  const s1=coll(p.items[0],26,'Need Repair'), s2=coll(p.items[1],5,'Need Repair');
  p.status='Partially Collected';
  p.log.push({t:stamp(),by:bUser.id,txt:'Collected 26 of 30 batteries (short) and 5 of 4 UPS (over).'});
  /* 4 additional */
  const ad=refInherit({id:uid('AC'),date:today(),branch:br,customer:p.customer,site:p.site,addl:true,
    remarks:'Demo chain — collected off provision',photo:'IMG_DEMO2.jpg',by:bUser.id,at:stamp(),
    lines:[{id:uid('AL'),cat:'UPS',cap:'3 KVA',make:'Prostarm',ah:'',vdc:'96',qty:1,cond:'Need Repair'},
           {id:uid('AL'),cat:'Battery',cap:'12 V',ah:'120 AH',make:'Exide',vdc:'',qty:8,cond:'Working'},
           {id:uid('AL'),cat:'Servo',cap:'5 KVA',make:'Prostarm',ah:'',vdc:'—',qty:1,cond:'Scrap'},
           {id:uid('AL'),cat:'Battery Cage',cap:'4 Tier',make:'Prostarm',ah:'',vdc:'',qty:1,cond:'Working'},
           {id:uid('AL'),cat:'IT Equipment',cap:'Rack Server',make:'Dell',ah:'',vdc:'',qty:1,cond:CHECK_COND}]},REF);
  DB.additional.unshift(ad);
  ad.lines.forEach(l=>{const B=BUCKET_OF(l.cond),L=LAND_AT(B);
    addStock(refInherit({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:l.qty,cond:l.cond,
    bucket:L.bucket,targetBucket:B,locType:L.locType,branch:br,status:'Available',
    srcKind:'Additional',srcRef:ad.id,customer:ad.customer,site:ad.site,addl:true,createdAt:today()},ad));});
  made.push('Additional entry at site '+REF.siteId+' — 5 line items, 12 units (one flagged for TRCE check)');
  /* 5-6 transfer to TRCE, received and verified */
  const lines=[s1,s2].map(s=>refInherit({id:uid('TL'),stockId:s.id,desc:matDesc(s),cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,
    vdc:s.vdc,cond:s.cond,bucket:'Collection',qtySent:s.qty,qtyRecd:s.qty,qtyDeclared:s.qty,qtyNotRecd:0,
    qtyGood:s.qty,qtyDamaged:0,physCond:'Good',provRef:p.id,customer:p.customer,site:p.site},p));
  lines.forEach(l=>takeStock(l.stockId,l.qtySent));
  const t={id:'TRF-'+YR()+'-'+nextNo('trf',5),type:'B2T',fromLoc:'BranchCollection',
    toLoc:'BranchTRCE',fromBranch:br,toBranch:br,status:'Accepted',createdBy:bUser.id,createdAt:today(),lines,
    provRefs:[p.id],refs:refRoll(lines),
    dispatch:{date:today(),note:'TN-DEMO',courier:'Branch Transfer',docket:'',packages:4,weight:'310 kg',by:bUser.id},
    receipt:{date:today(),receiver:tUser.name,remarks:'Demo chain',by:tUser.id},
    verify:{by:tUser.id,date:today(),outcome:'Accepted',remarks:'Received in full'},
    log:[{t:stamp(),by:bUser.id,txt:'Dispatched to Branch TRCE.'},
         {t:stamp(),by:tUser.id,txt:'Received, verified and accepted in full.'}]};
  DB.transfers.unshift(t); made.push('Transfer '+t.id+' accepted at TRCE');
  const arrived=lines.map(l=>addStock(refInherit({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:l.qtyRecd,cond:l.cond,
    bucket:'Unsegregated',locType:'BranchTRCE',branch:br,status:'Available',srcKind:'Transfer',srcRef:t.id,
    customer:p.customer,site:p.site,createdAt:today()},p)));
  /* 7 segregate the battery line: 6 scrap, 12 faulty, 8 reusable */
  const bat=arrived[0];
  takeStock(bat.id,26);
  const base=refInherit({cat:bat.cat,cap:bat.cap,ah:bat.ah,make:bat.make,vdc:bat.vdc,locType:'BranchTRCE',branch:br,
    customer:p.customer,site:p.site,status:'Available',srcKind:'Transfer',srcRef:t.id,createdAt:today()},p);
  addStock(Object.assign({},base,{qty:6,bucket:'Scrap',cond:'Scrap'}));
  const faulty=addStock(Object.assign({},base,{qty:12,bucket:'Faulty',cond:'Repairable'}));
  addStock(Object.assign({},base,{qty:8,bucket:'Reusable',cond:'Working'}));
  made.push('Segregated 26 batteries — 6 scrap, 12 faulty, 8 reusable');
  /* 8 repair ticket closed back to reusable */
  takeStock(faulty.id,12);
  const r=refInherit({id:'RPR-'+YR()+'-'+nextNo('rep',4),loc:'BranchTRCE',branch:br,
    provRef:p.id,customer:p.customer,site:p.site,cat:bat.cat,cap:bat.cap,
    ah:bat.ah,make:bat.make,vdc:bat.vdc,qty:12,status:'Closed',failure:'Cells sulphated, low backup',
    engineer:tUser.name,openedAt:today(),closedAt:today(),remarks:'Demo chain',
    test:'Partial',cost:3600,by:tUser.id,repairedQty:9,scrapQty:3,
    log:[{t:stamp(),by:tUser.id,txt:'Closed — 9 repaired to reusable, 3 condemned to scrap.'}]},p);
  DB.repairs.unshift(r);
  addStock(Object.assign({},base,{qty:9,bucket:'Reusable',cond:'Working',srcKind:'Repair',srcRef:r.id}));
  const scFromRep=refInherit({id:'SCR-'+YR()+'-'+nextNo('scr',4),branch:br,status:'Pickup Requested',
    lines:[refInherit({desc:matDesc(r),qty:3,cat:r.cat},p)],vendor:'',pickupDate:'',weight:'',certificate:'',invoice:'',value:0,
    payment:'Unpaid',raisedBy:tUser.id,raisedAt:today(),remarks:'Condemned during repair '+r.id,
    log:[{t:stamp(),by:tUser.id,txt:'Raised automatically from repair '+r.id+'.'}]},p);
  DB.scraps.unshift(scFromRep);
  made.push('Repair '+r.id+' closed — 9 repaired, 3 condemned (pickup '+scFromRep.id+')');
  /* 9 reusable to service stock via transfer */
  const reuse=DB.stock.find(x=>x.branch===br&&x.locType==='BranchTRCE'&&x.bucket==='Reusable'&&x.qty>0);
  const moveQty=Math.min(10,reuse.qty); takeStock(reuse.id,moveQty);
  const t2={id:'TRF-'+YR()+'-'+nextNo('trf',5),type:'T2S',fromLoc:'BranchTRCE',
    toLoc:'BranchService',fromBranch:br,toBranch:br,status:'Accepted',createdBy:tUser.id,createdAt:today(),
    lines:[refInherit({id:uid('TL'),stockId:reuse.id,desc:matDesc(reuse),cat:reuse.cat,cap:reuse.cap,ah:reuse.ah,make:reuse.make,
      vdc:reuse.vdc,cond:'Working',bucket:'Reusable',qtySent:moveQty,qtyRecd:moveQty,qtyDeclared:moveQty,
      qtyNotRecd:0,qtyGood:moveQty,qtyDamaged:0,physCond:'Good',provRef:p.id,customer:p.customer,site:p.site},p)],
    provRefs:[p.id],refs:refRoll([p]),
    dispatch:{date:today(),note:'TN-DEMO-2',courier:'Branch Transfer',docket:'',packages:1,weight:'—',by:tUser.id},
    receipt:{date:today(),receiver:bUser.name,remarks:'',by:bUser.id},
    verify:{by:bUser.id,date:today(),outcome:'Accepted',remarks:''},
    log:[{t:stamp(),by:tUser.id,txt:'Reusable stock transferred to branch service stock.'}]};
  DB.transfers.unshift(t2);
  addStock(refInherit({cat:reuse.cat,cap:reuse.cap,ah:reuse.ah,make:reuse.make,vdc:reuse.vdc,qty:moveQty,cond:'Working',
    bucket:'Service',locType:'BranchService',branch:br,status:'Available',srcKind:'Transfer',srcRef:t2.id,
    customer:p.customer,site:p.site,createdAt:today()},p));
  made.push('Transfer '+t2.id+' — '+moveQty+' units into service stock');
  /* 10 issue to site */
  const svc=DB.stock.find(x=>x.branch===br&&x.locType==='BranchService'&&x.qty>0);
  const issQty=Math.min(4,svc.qty); takeStock(svc.id,issQty);
  const iss=refInherit({id:'ISS-'+YR()+'-'+nextNo('iss',4),date:today(),branch:br,
    customer:'BANK OF BARODA',site:p.site,location:'Thane West',engineer:'Demo engineer',
    issuedTo:'Demo engineer',expReturn:today(),returns:[],
    lines:[{desc:matDesc(svc),qty:issQty,cat:svc.cat,cap:svc.cap,ah:svc.ah,make:svc.make}],
    remarks:'Demo chain',by:bUser.id,at:stamp()},p);
  DB.issues.unshift(iss); made.push('Issue '+iss.id+' to ATM '+REF.atmId);
  /* 11 scrap disposal through finance */
  const scr=DB.stock.find(x=>x.branch===br&&x.bucket==='Scrap'&&x.qty>0);
  /* read the quantity before takeStock empties the row */
  const scrQty=scr.qty, scrDesc=matDesc(scr), scrCat=scr.cat;
  takeStock(scr.id,scrQty);
  const sc=refInherit({id:'SCR-'+YR()+'-'+nextNo('scr',4),branch:br,status:'Finance Verified',
    lines:[refInherit({desc:scrDesc,qty:scrQty,cat:scrCat},p)],vendor:'Attero',pickupDate:today(),weight:'180 kg',
    certificate:'DC-DEMO-1',invoice:'INV-DEMO-1',value:16500,payment:'Paid',raisedBy:tUser.id,raisedAt:today(),
    remarks:'Demo chain',log:[{t:stamp(),by:tUser.id,txt:'Pickup requested.'},
      {t:stamp(),by:aUser.id,txt:'Vendor accepted and finance verified.'}]},p);
  DB.scraps.unshift(sc); made.push('Scrap '+sc.id+' finance verified, '+INR(16500));
  /* 12 audit */
  const au=refInherit({id:'AUD-'+YR()+'-'+nextNo('aud',4),scope:'TRCE Inventory',branch:br,date:today(),
    by:aUser.id,system:sumQty(DB.stock.filter(x=>x.locType==='BranchTRCE'&&x.branch===br)),
    physical:sumQty(DB.stock.filter(x=>x.locType==='BranchTRCE'&&x.branch===br)),remarks:'Demo chain — matched',
    outcome:'Approved',at:stamp(),files:[]},p);
  DB.audits.unshift(au); made.push('Audit '+au.id+' approved');
  logSys('Demo chain built end to end at '+br+'.');
  save(); render();
  dialog('Demo chain created',`
   <p style="margin:0 0 12px;color:var(--muted)">A complete set of records now exists at <b>${br}</b>, touching every module,
    and every one of them carries the same five identifiers. Use the <b>Switch demo user</b> control in the left rail to walk it.</p>
   <div class="refbar"><b>Reference identifiers</b>${refChips(REF)}</div>
   <ul class="log">${made.map(m=>`<li><span>${esc(m)}</span></li>`).join('')}</ul>
   <div class="hint" style="margin-top:14px">Sign in as <b>${bUser.id}</b> (branch) to see the provision under Collection — action required,
    <b>${tUser.id}</b> (branch TRCE) for the segregated buckets and the repair, and <b>${aUser.id}</b> (audit) for the scrap and audit records.</div>`,
   `<button class="btn" onclick="closeDlg()">Close</button>`);
}

