/* Modules 10–12 – service stock, re-issue, inter-branch, returns
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULES 10, 11, 12 — SERVICE STOCK, RE-ISSUE, INTER BRANCH
   ============================================================ */
function viewService(){
  const br=stockScope();
  const rows=stockAt('BranchService',br);
  const t=TAB.svc||'stock';
  document.getElementById('pgActions').innerHTML=
    `<button class="btn" onclick="issueForm()">Issue to site</button>
     <button class="btn ghost sm" onclick="newTransfer('B2B')">Inter branch transfer</button>
     <button class="btn red sm" onclick="newTransfer('T2V')">Scrap pickup to vendor</button>`;
  const issues=DB.issues.filter(i=>!br||i.branch===br);
  const inbound=DB.transfers.filter(inScopeTrf).filter(x=>x.toLoc==='BranchService'&&(!br||x.toBranch===br)&&
    ['Dispatched','In Transit','Received'].includes(x.status));
  return `<div class="banner"><b>Branch service stock</b>
    <p>Stock reads <b>one line per material</b>, with the quantity added up across every site and case that contributed
    to it; open a line to see those cases and their reference identifiers.
    Reusable material transferred out of TRCE sits here as serviceable stock. Issuing it to a customer site reduces the stock and writes an outward entry in the ledger; an inter-branch transfer follows the same dispatch and verification chain as everything else.</p>
    <p style="margin-top:8px">Material the HO bench repaired and sent back to you arrives here too, on an
    <b>HO TRCE \u2192 branch team inventory</b> transfer. Receive it and verify it like any other, and it joins serviceable stock.</p></div>
   ${inbound.length?`<div class="section-h" style="margin-top:0">Inbound \u2014 ${inbound.length} transfer(s) for you</div>
    <div class="act-strip">${inbound.map(x=>{const n=trfNext(x);
      return `<div class="act late"><div class="who"><b>${x.id} \u00b7 from ${esc(x.fromBranch)}${x.repairRef?' \u00b7 repaired under '+esc(x.repairRef):''}</b>
        <small>${N(x.lines.reduce((a,l)=>a+ +l.qtySent,0))} unit(s) \u00b7 ${x.lines.length} line(s) \u00b7 ${esc((x.dispatch||{}).courier||'')} ${esc((x.dispatch||{}).docket||'')}</small>
        <small>${x.lines.slice(0,2).map(l=>esc(l.desc)+' \u00d7 '+N(l.qtySent)).join(' \u00b7 ')}${x.lines.length>2?' \u2026':''}</small>
        ${refLine(refRoll(x.lines))?`<small class="reftext"><b>${esc(refLine(refRoll(x.lines)))}</b></small>`:''}</div>
      <div class="due">${tag(x.status)}<b style="margin-top:5px">${esc(n.label)}</b></div>
      <button class="btn sm" onclick="receiveForm('${x.id}')">Record receipt</button>
      <button class="btn ghost sm" onclick="openTrf('${x.id}')">Open</button></div>`;}).join('')}</div>`:''}
   <div class="kpis">
    ${kpi('Service stock',N(sumQty(rows)),rows.length+' lines','k-teal',"TAB.svc='stock';render()")}
    ${kpi('Issued to site',N(issues.reduce((a,i)=>a+i.lines.reduce((x,l)=>x+ +l.qty,0),0)),issues.length+' issues','k-sky',"TAB.svc='ledger';render()")}
    ${kpi('Inter branch in transit',N(sumQty(DB.transfers.filter(x=>x.type==='B2B'&&['Dispatched','In Transit'].includes(x.status)).flatMap(x=>x.lines.map(l=>({qty:l.qtySent}))))),'Branch to branch','k-amber',"goTo('transfers')")}
    ${kpi('Back from HO repair',N(sumQty(inbound.flatMap(x=>x.lines.map(l=>({qty:l.qtySent}))))),
       inbound.length?'Awaiting receipt or verification':'Nothing in transit','k-'+(inbound.length?'red':'teal'),"goTo('transfers')")}
   </div><div style="height:16px"></div>
   <div class="tabs">
     <button class="${t==='stock'?'on':''}" onclick="TAB.svc='stock';render()">Serviceable stock</button>
     <button class="${t==='scrap'?'on':''}" onclick="TAB.svc='scrap';render()">Scrap stock<span class="nav-badge">${N(sumQty(stockAt('BranchScrapStore',br)))}</span></button>
     <button class="${t==='ledger'?'on':''}" onclick="TAB.svc='ledger';render()">Issue ledger</button>
   </div>
   ${t==='scrap'?`<div class="banner"><b>Scrap returned from TRCE</b>
     <p>Scrap segregated at TRCE comes back to the branch and sits here until a pickup is raised and the vendor collects it.
     Stock reads <b>one line per material</b> with the quantity added up across every site and case — open a line to see
     the cases behind it and raise a pickup against one of them.</p></div>
    <div class="panel"><header><div><h3>Branch scrap stock${br?' — '+br:''}</h3><p>Awaiting disposal</p></div>
      <button class="btn ghost sm" onclick="exportStock('BranchScrapStore')">Export CSV</button></header>
    ${stockTable(stockAt('BranchScrapStore',br),{branch:!br,
      act:r=>`<button class="btn red sm" onclick="scrapRequest('${r.id}')">Raise pickup</button>`,
      empty:{t:'No scrap at the branch',s:'Scrap reaches the branch through a transfer from TRCE.'}})}</div>`
    :t==='stock'?`<div class="panel">${stockTable(rows,{branch:!br,cond:true,
      empty:{t:'No service stock',s:'Transfer reusable material out of TRCE first.'}})}</div>`
    :`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Issue</th><th>DC number</th><th>Date</th><th>Customer</th><th>Reference identifiers</th><th>Engineer</th><th>Material</th><th class="num">Qty</th><th>Return tracking</th></tr></thead>
     <tbody>${issues.length?issues.map(i=>`<tr><td><b>${i.id}</b></td>
       <td class="mono">${i.dcNo?`<b>${esc(i.dcNo)}</b>`:'<span class="muted">\u2014</span>'}</td><td class="mono">${fmtD(i.date)}</td>
       <td>${esc(i.customer)}<small>${esc(i.site||'')}</small></td>
       <td>${refMini(i,true)}</td><td><small>${esc(i.engineer)}</small></td>
       <td><small>${i.lines.map(l=>esc(l.desc)+' × '+N(l.qty)).join('<br>')}</small></td>
       <td class="num">${N(i.lines.reduce((a,l)=>a+ +l.qty,0))}</td>
       <td>${i.retRef?`<b>${esc(i.retRef)}</b><small>${esc(retStatus(i))} · ${N(pendQty(i))} pending</small>`
         :'<small style="color:var(--muted)">not returnable</small>'}
         ${i.provRef?`<small><a onclick="openProv('${i.provRef}')" style="cursor:pointer">${i.provRef}</a></small>`:''}</td></tr>`).join('')
       :`<tr><td colspan="9">${emptyBox('No issues yet','Issue serviceable material to a customer site.')}</td></tr>`}</tbody></table></div></div>`}`;
}
function issueForm(){
  const br=ME.role==='Admin'?null:ME.branch;
  const rows=stockAt('BranchService',br);
  if(!rows.length) return toast('No service stock','Nothing available to issue at this branch.');
  dialog('Issue material to customer site',`
   <div class="hint" style="margin:0 0 18px">Serviceable material going out to a site. Key the reference identifiers
    once — they travel with the issue, the return provision and the return receipt, so the whole replacement can be
    traced on one case number.</div>

   <div class="formsec">Reference identifiers<span>Carried onto the return provision and every return receipt</span></div>
   ${refForm({},'i_')}

   <div class="formsec">Customer and site</div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Customer name</label><input class="inp" id="i_cu" list="custl3" placeholder="UCO Bank"><datalist id="custl3">${CUSTOMERS.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="fg"><label class="f">Site / project name</label><input class="inp" id="i_site" placeholder="UCO Jayanagar branch"></div>
   </div>
   <div class="grid g3">
    <div class="fg"><label class="f">Site location</label><input class="inp" id="i_loc" placeholder="City, area"></div>
    <div class="fg"><label class="f">Engineer name</label><input class="inp" id="i_eng"></div>
    <div class="fg"><label class="f">Issued to / responsible person</label><input class="inp" id="i_to"></div>
   </div>

   <div class="formsec">Delivery challan<span>Nothing leaves the branch without one</span></div>
   <div class="grid g3">
    <div class="fg"><label class="f req">DC number</label><input class="inp mono" id="i_dc" placeholder="DC/KN/2026/0418">
      <div class="fieldhint">The delivery challan the material physically travels on. Required — it is what
        the site signs against, and what the return is matched to.</div></div>
    <div class="fg"><label class="f req">Issue date</label><input class="inp" id="i_d" type="date" value="${today()}"></div>
    <div class="fg"><label class="f">Expected return date</label><input class="inp" id="i_exp" type="date">
      <div class="fieldhint">Drives the overdue flag on the return dashboard</div></div>
   </div>
   <div class="fg"><label class="f">Material code / serial number</label><input class="inp mono" id="i_sn" placeholder="where applicable"></div>

   <div class="formsec">Material issued<span>From branch service stock</span></div>
   <div class="picker"><table><thead><tr><th>Material</th><th>Reference on stock</th><th class="num">Available</th><th class="num">Issue qty</th></tr></thead>
     <tbody>${rows.map(s=>`<tr><td><b>${esc(matDesc(s))}</b><small>${esc(s.branch)}${s.customer?' · '+esc(s.customer):''}</small></td>
       <td>${refMini(s,true)}</td>
       <td class="num">${N(s.qty)}</td><td class="num"><input class="inline-edit" type="number" min="0" max="${s.qty}" id="iq_${s.id}" placeholder="0"></td></tr>`).join('')}
     </tbody></table></div>

   <div class="formsec">Return tracking</div>
   <div class="fg"><label class="f">Remarks</label><input class="inp" id="i_rm" placeholder="why the material is going out"></div>
   <label class="f" style="display:flex;gap:9px;align-items:center;margin-top:6px">
     <input type="checkbox" id="i_ret" checked style="width:auto"> Returnable — create a return provision and track it until the material comes back</label>
   <div class="fieldhint">A replacement at site means the old unit comes back. Ticking this raises a buyback provision
     against this branch for the same quantity, carrying these same identifiers, so the return is tracked rather than forgotten.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn teal" onclick="saveIssue()">Issue material</button>`);
}
function saveIssue(){
  const br=ME.role==='Admin'?null:ME.branch;
  const rows=stockAt('BranchService',br), lines=[];
  rows.forEach(s=>{ const e=document.getElementById('iq_'+s.id); if(!e||!e.value) return;
    const q=Math.min(+e.value,s.qty); if(q<1) return;
    lines.push({desc:matDesc(s),qty:q,stockId:s.id,cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc||'',code:s.code||'',serial:s.serial||'',
      src:{cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc,code:s.code||'',serial:s.serial||''}});});
  if(!lines.length) return toast('Nothing selected','Enter an issue quantity.');
  if(!val('i_cu')) return toast('Customer needed','Enter the customer name.');
  if(!val('i_dc')) return toast('DC number needed',
    'Serviceable material cannot leave the branch without a delivery challan number.');
  /* the same challan twice is almost always a second save of the same issue */
  const dup=DB.issues.find(x=>String(x.dcNo||'').toLowerCase()===val('i_dc').toLowerCase()
    && x.branch===(br||rows[0].branch));
  if(dup) return toast('That DC number is already used',
    dup.id+' at this branch already carries DC '+val('i_dc')+'.');
  lines.forEach(l=>takeStock(l.stockId,l.qty));
  if(!DB.seq.rtn) DB.seq.rtn=1;
  const IR=refRead('i_');
  const iss=Object.assign({id:'ISS-'+YR()+'-'+nextNo('iss',4),date:val('i_d')||today(),
    branch:br||rows[0].branch,customer:val('i_cu'),site:val('i_site'),location:val('i_loc'),
    engineer:val('i_eng'),serial:val('i_sn'),dcNo:val('i_dc'),expReturn:val('i_exp'),issuedTo:val('i_to'),
    lines:lines.map(l=>({desc:l.desc,qty:l.qty,cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,src:l.src})),
    returns:[],remarks:val('i_rm'),by:ME.id,at:stamp()},IR);
  if((document.getElementById('i_ret')||{}).checked)
    iss.retRef='RTN-'+YR()+'-'+nextNo('rtn',4);
  DB.issues.unshift(iss);
  const qty=lines.reduce((a,l)=>a+l.qty,0);
  logSys('Material issued '+iss.id+' on DC '+iss.dcNo+' to '+(iss.site||iss.customer)+' ('+(iss.atmId||iss.siteId||'site')+') — '+N(qty)+
    ' unit(s)'+(iss.retRef?'. Return provision '+iss.retRef+' raised, due '+(iss.expReturn?fmtD(iss.expReturn):'—'):'')+'.'+
    (refLine(iss)?' Reference — '+refLine(iss)+'.':''));
  /* a replacement at site leaves an old unit behind — raise the buyback for it */
  let rp=null;
  if((document.getElementById('i_ret')||{}).checked){
    /* 2.0.6 — material taken from the issue line itself (the stock row may be gone once fully issued) */
    const srcRows=lines.map(l=>Object.assign({},l.src||{},{cat:(l.src||{}).cat||l.cat,cap:(l.src||{}).cap||l.cap,ah:(l.src||{}).ah||l.ah,
      make:(l.src||{}).make||l.make,vdc:(l.src||{}).vdc||l.vdc,code:(l.src||{}).code||l.code,serial:(l.src||{}).serial||l.serial}));
    rp=refInherit({id:'BBP-'+YR()+'-'+nextNo('prov',4),
      customer:iss.customer,address:iss.location||'',site:iss.site||iss.siteId||iss.atmId||iss.customer,
      state:STATE_OF[iss.branch]||'',
      branch:iss.branch,region:REGION[iss.branch],po:'RETURN/'+iss.id,poDate:iss.date,
      projectId:iss.ticket||iss.caseNo||'',projectName:'Return against re-issue '+iss.id,
      pm:ME.name,pmId:ME.id,expDate:'',provDate:today(),status:'Action Required',
      issueRef:iss.id,returnable:true,
      items:lines.map((l,ix)=>{const sr=srcRows[ix]||{};
        return {id:uid('PI'),cat:sr.cat||'Other',cap:sr.cap||'',ah:sr.ah||'',make:sr.make||'',vdc:sr.vdc||'',
          code:sr.code||'',serial:sr.serial||iss.serial||'',uom:'Nos',remarks:'Replaced at site under '+iss.id,
          qty:l.qty,collected:[],issueLine:ix};}),
      log:[{t:stamp(),by:ME.id,txt:'Raised automatically against issue '+iss.id+' — '+N(qty)+
        ' unit(s) replaced at '+(iss.atmId||iss.siteId||'site')+' and due back.'},
        {t:stamp(),by:ME.id,txt:'Submitted — action required at '+iss.branch+'.'}]},iss);
    if(!rp.uidNo) rp.uidNo=iss.id;
    DB.provisions.unshift(rp); iss.provRef=rp.id;
    notify(USERS.filter(u=>u.role==='Branch'&&u.branch===iss.branch).map(u=>u.email).join(', '),
      '[Buyback] Return due — '+rp.id+' against issue '+iss.id,
      N(qty)+' unit(s) replaced at '+(iss.atmId||iss.siteId||'site')+' for '+iss.customer+'. Collect the removed material.'+
      (refLine(iss)?' Reference — '+refLine(iss)+'.':''));
  }
  save(); closeDlg();
  if(iss.retRef){ PAGE='returns'; OPEN=null; }
  else TAB.svc='ledger';
  render();
  toast('Issued',iss.id+' — service stock reduced.'+(iss.retRef?' Return provision '+iss.retRef+' tracking '+N(qty)+' unit(s).':'')+
    (rp?' Buyback '+rp.id+' raised for the replaced material.':''));
}

/* ============================================================
   MODULE 4 — REUSABLE ISSUE TO SITE AND RETURN TRACKING
   Issuing reusable material to a site creates a return provision.
   Returns are partial, pending quantity is derived, status is derived.
   ============================================================ */
const issQty=i=>i.lines.reduce((a,l)=>a+ +l.qty,0);
/* 2.0.3 — ONE record of what came back.
   An issue raised with "return provision" has its own buyback provision (PO RETURN/ISS-…). The material
   coming back is recorded on THAT provision through Collection — action required (Update collection →
   Submit collection), exactly like any buyback collection. The issue's returned / pending figures are read
   from the provision's submitted collections, so Pending returns and Collection can never disagree.
   An issue without a return provision keeps its own Record return form. */
const issProv=i=>i&&i.provRef?DB.provisions.find(p=>p.id===i.provRef):null;
/* 2.0.4 — which issue line each provision line answers for.
   · a provisioned line: the issue line it was raised from (stored as issueLine; by position for older provisions)
   · a line "found at site" in place of a provisioned line: that same issue line
   · a line found at site with no link: the first issue line of the same material still owed, else extra
   A line declared "Nil at site" closes that much of the issue line as not coming back. */
const COLLECT_OPEN=['Action Required','Partially Collected','Submitted'];
const sameMat=(a,b)=>a&&b&&String(a.cat||'')===String(b.cat||'')&&String(a.cap||'')===String(b.cap||'')
  &&(!a.make||!b.make||String(a.make)===String(b.make));
function issMap(i,p){
  const base=p.items.filter(x=>!x.found), map=new Map();
  base.forEach((it,k)=>{ const ix=it.issueLine!==undefined&&it.issueLine!==''?+it.issueLine:k;
    map.set(it.id,ix>=0&&ix<i.lines.length?ix:-1); });
  const got=i.lines.map(()=>0);
  base.forEach(it=>{const ix=map.get(it.id); if(ix>=0) got[ix]+=itemColl(it);});
  p.items.filter(x=>x.found).forEach(it=>{
    let ix=-1;
    if(it.replacesId&&map.has(it.replacesId)) ix=map.get(it.replacesId);
    if(ix<0){ ix=i.lines.findIndex((l,k)=>sameMat(it,l.src||l)&&got[k]<(+l.qty));
      if(ix<0) ix=i.lines.findIndex((l,k)=>String((l.src||l).cat||'')===String(it.cat||'')&&got[k]<(+l.qty));
      if(ix<0) ix=i.lines.findIndex(l=>String((l.src||l).cat||'')===String(it.cat||'')); }
    map.set(it.id,ix); if(ix>=0) got[ix]+=itemColl(it);
  });
  return map;
}
/* the whole account of one issue: issued, returned, declared nil and still pending, line by line */
function issAcct(i){
  const p=issProv(i), L=i.lines.map(l=>({issued:+l.qty||0,returned:0,nil:0,damaged:0}));
  if(!p){
    (i.returns||[]).forEach(r=>(r.lines||[]).forEach((x,ix)=>{ if(L[ix]&&x){ L[ix].returned+=+x.qty||0; L[ix].damaged+=+x.damaged||0; }}));
  } else {
    const m=issMap(i,p);
    p.items.forEach(it=>{ const ix=m.get(it.id); if(!(ix>=0)||!L[ix]) return;
      (it.collected||[]).filter(c=>!isDraftC(c)).forEach(c=>{ L[ix].returned+=+c.qty||0;
        if(RET_UNSERVICEABLE.includes(c.cond)) L[ix].damaged+=+c.qty||0; });
      if(isNil(it)&&!it.found) L[ix].nil+=+(it.nil.qty||0);
    });
  }
  const done=!!p&&!COLLECT_OPEN.includes(p.status);          // collection closed on the provision
  L.forEach(l=>{ l.pending=done?0:Math.max(0,l.issued-l.returned-l.nil); l.short=Math.max(0,l.issued-l.returned-l.pending); });
  const sum=k=>L.reduce((a,l)=>a+l[k],0);
  return {prov:p,done,lines:L,issued:sum('issued'),returned:sum('returned'),nil:sum('nil'),pending:sum('pending'),short:sum('short'),damaged:sum('damaged')};
}
function issReturns(i){
  const p=issProv(i);
  if(!p) return i.returns||[];
  const m=issMap(i,p), out=[];
  p.items.forEach(it=>{
    const ix=m.get(it.id); if(!(ix>=0)) return;
    (it.collected||[]).filter(c=>!isDraftC(c)).forEach(c=>{
      const lines=i.lines.map(()=>({qty:0}));
      lines[ix]={qty:+c.qty,cond:c.cond,bucket:BUCKET_OF(c.cond),damaged:RET_UNSERVICEABLE.includes(c.cond)?+c.qty:0};
      out.push({id:c.viaReturn||c.id,at:c.date,by:c.by,receiver:userName(c.by),remarks:(it.found?'Found at site · ':'')+(c.remarks||''),
        damageRemarks:RET_UNSERVICEABLE.includes(c.cond)?(c.remarks||''):'',lines,ts:c.submittedAt||c.date,provRef:p.id});
    });
  });
  return out.sort((a,b)=>String(a.ts||'').localeCompare(String(b.ts||'')));
}
/* returns recorded on Pending returns before 2.0.3 are copied onto the provision as collected – no stock is
   added again (it was booked when the return was recorded). Same result on every device, so nothing travels twice. */
/* 2.0.6 — return provisions raised before the fix carry "Other": take the material from the issue line;
   stock booked from those lines gets the same material when it is unambiguous. Completed return provisions close
   (re-issue returns are not sent to finance). Same result on every device. */
function fixReturnProvisions(db){
  (db.provisions||[]).filter(p=>p.issueRef).forEach(p=>{
    const i=(db.issues||[]).find(x=>x.id===p.issueRef); if(!i) return;
    const fixed=[];
    p.items.filter(t=>!t.found).forEach((t,k)=>{
      if(t.cat&&t.cat!=='Other') return;
      const ix=t.issueLine!==undefined&&t.issueLine!==''?+t.issueLine:k, l=i.lines[ix]; if(!l) return;
      const s=l.src||l;
      Object.assign(t,{cat:s.cat||l.cat||'Other',cap:s.cap||l.cap||'',ah:s.ah||l.ah||'',make:s.make||l.make||'',vdc:s.vdc||l.vdc||''});
      if(!t.code&&(s.code||l.code)) t.code=s.code||l.code;
      if(t.cat!=='Other') fixed.push(t);
    });
    if(fixed.length){
      (db.stock||[]).filter(r=>r.srcRef===p.id&&r.cat==='Other'&&!r.cap&&!r.make).forEach(r=>{
        const from=fixed.filter(t=>(t.collected||[]).some(c=>!isDraftC(c)&&c.cond===r.cond&&!c.stockBooked));
        const mats=[...new Set(from.map(t=>[t.cat,t.cap,t.ah,t.make,t.vdc].join('|')))];
        if(mats.length===1){ const t=from[0]; Object.assign(r,{cat:t.cat,cap:t.cap,ah:t.ah,make:t.make,vdc:t.vdc}); if(t.code&&!r.code) r.code=t.code; }
      });
      p.log=p.log||[];
      const txt='Material of '+fixed.length+' line(s) restored from issue '+i.id+' (was recorded as "Other").';
      if(!p.log.some(x=>x.txt===txt)) p.log.push({t:p.provDate||'',by:'SYSTEM',txt});
    }
    if(p.status==='Fully Collected'&&!(p.fin&&p.fin.status==='Approved')){
      p.status='Closed'; p.closedAt=p.closedAt||lastCollDate(p);
      const txt='Return complete — closed. Returns of re-issued material are not sent to finance.';
      p.log=p.log||[]; if(!p.log.some(x=>x.txt===txt)) p.log.push({t:p.closedAt,by:'SYSTEM',txt});
    }
  });
}
function syncIssueReturns(db){
  let n=0;
  (db.issues||[]).forEach(i=>{
    const p=i.provRef?(db.provisions||[]).find(x=>x.id===i.provRef):null;
    if(!p||!(i.returns||[]).length) return;
    const n0=n;
    i.returns.forEach(r=>(r.lines||[]).forEach((x,ix)=>{
      if(!x||!(+x.qty)) return;
      const it=p.items.find(t=>t.issueLine!==undefined?+t.issueLine===ix:false)||p.items.filter(t=>!t.found)[ix];
      if(!it) return;
      it.collected=it.collected||[];
      const cid='CL-'+r.id+'-'+ix;
      if(it.collected.some(c=>c.id===cid)) return;
      /* never more than the line still owes — a unit already collected on the provision is not counted twice */
      const room=Math.max(0,(+it.qty)-(it.collected||[]).filter(c=>!isDraftC(c)).reduce((a,c)=>a+(+c.qty||0),0));
      const q=Math.min(+x.qty,room); if(!q) return;
      it.collected.push({id:cid,qty:q,date:r.at,cond:x.cond||RET_DEFAULT_COND,remarks:r.damageRemarks||r.remarks||('Site return '+r.id),
        photo:'',by:r.by,draft:false,submittedAt:r.ts||r.at,submittedBy:r.by,viaReturn:r.id,stockBooked:true});
      n++;
    }));
    if(n>n0&&['Action Required','Partially Collected','Submitted'].includes(p.status)){
      const got=it=>(it.collected||[]).filter(c=>!isDraftC(c)).reduce((a,c)=>a+(+c.qty||0),0);
      if(p.items.some(it=>got(it)>0)) p.status=p.items.every(it=>it.found||got(it)>=(+it.qty))?'Fully Collected':'Partially Collected';
    }
    p.log=p.log||[];
    i.returns.forEach(r=>{ const txt='Site return '+r.id+' (recorded on Pending returns) counted as collection on this provision — stock was booked then.';
      if(!p.log.some(l=>l.txt===txt)) p.log.push({t:r.ts||r.at,by:r.by,txt}); });
  });
  return n;
}
const retQty=i=>issAcct(i).returned;
const retDmg=i=>issAcct(i).damaged;
const pendQty=i=>issAcct(i).pending;
function retStatus(i){
  if(i.closed) return 'Closed';
  const rp=issProv(i); if(rp&&rp.status==='Closed') return 'Closed';   // audit closed the return provision — nothing left to close by hand
  const a=issAcct(i);
  if(!a.pending) return a.short?'Short Closed':'Fully Returned';
  if(i.expReturn&&days(i.expReturn)>0) return 'Overdue';
  return a.returned||a.nil?'Partially Returned':'Pending Return';
}
const lineIssued=(i,ix)=>+i.lines[ix].qty;
const lineReturned=(i,ix)=>(issAcct(i).lines[ix]||{}).returned||0;
const linePending=(i,ix)=>(issAcct(i).lines[ix]||{}).pending||0;
const lineShort=(i,ix)=>(issAcct(i).lines[ix]||{}).short||0;

const retTag=st=>`<span class="tag ${({'Fully Returned':'t-teal','Closed':'t-teal','Short Closed':'t-grey','Overdue':'t-red','Partially Returned':'t-amber','Pending Return':'t-amber'})[st]||'t-grey'}">${esc(st)}</span>`;
function viewReturns(){
  const br=['Admin','Audit'].includes(ME.role)?null:ME.branch;
  let list=DB.issues.filter(i=>!br||i.branch===br);
  if(FILTER.b) list=list.filter(i=>i.branch===FILTER.b);
  if(FILTER.site) list=list.filter(i=>(i.site||i.siteId||'').toLowerCase().includes(FILTER.site.toLowerCase()));
  if(FILTER.rs) list=list.filter(i=>retStatus(i)===FILTER.rs);
  if(FILTER.c) list=list.filter(i=>i.lines.some(l=>l.cat===FILTER.c));
  const sum=f=>list.reduce((a,i)=>a+f(i),0);
  const byStatus=k=>list.filter(i=>retStatus(i)===k).length;
  return `<div class="banner"><b>Reusable material issued to site</b>
    <p>Every issue of serviceable material creates a return provision against the site. Returns may be partial;
    the pending quantity and the status are derived, never typed. An issue past its expected return date shows as overdue.</p></div>
   <div class="kpis">
    ${kpi('Issued to site',N(sum(issQty)),list.length+' issue(s)',null,
      navOr("goTo('service','svc','ledger')","goTo('reports','rep','issue')","goTo('reports','rep','ret')"))}
    ${kpi('Returned',N(sum(retQty)),sum(issQty)?((sum(retQty)/sum(issQty))*100).toFixed(0)+'% of issued':'—','k-teal',"goTo('reports','rep','ret')")}
    ${kpi('Pending return',N(sum(pendQty)),byStatus('Partially Returned')+' partial · '+byStatus('Pending Return')+' untouched','k-amber',"goTo('reports','rep','ret')")}
    ${kpi('Overdue',byStatus('Overdue'),'Past the expected return date','k-red',"goTo('reports','rep','ret')")}
   </div>
   <div class="kpis" style="margin-top:12px">
    ${kpi('Fully returned',byStatus('Fully Returned')+byStatus('Short Closed'),byStatus('Short Closed')?byStatus('Short Closed')+' closed short (nil at site)':'Awaiting closure','k-teal',"goTo('reports','rep','ret')")}
    ${kpi('Closed',byStatus('Closed'),'Verified and closed','k-teal',"goTo('reports','rep','ret')")}
    ${kpi('Unserviceable on return',N(sum(retDmg)),'Came back Need Repair or Scrap','k-red',"goTo('reports','rep','ret')")}
    ${kpi('Sites',[...new Set(list.map(i=>i.site||i.siteId))].filter(Boolean).length,'Distinct sites','k-sky',"goTo('reports','rep','ret')")}
   </div>
   <div class="toolbar" style="margin-top:16px">
    <input class="inp" id="fsite" placeholder="Site or project" value="${esc(FILTER.site||'')}"
      oninput="FILTER.site=this.value;render();setTimeout(()=>{const e=document.getElementById('fsite');if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length)}},0)">
    ${br?'':`<select class="inp" onchange="FILTER.b=this.value;render()"><option value="">All branches</option>${BRANCHES.map(b=>`<option ${FILTER.b===b?'selected':''}>${b}</option>`).join('')}</select>`}
    <select class="inp" onchange="FILTER.c=this.value;render()"><option value="">All material types</option>${CATEGORIES.map(c=>`<option ${FILTER.c===c?'selected':''}>${c}</option>`).join('')}</select>
    <select class="inp" onchange="FILTER.rs=this.value;render()"><option value="">All statuses</option>${['Pending Return','Partially Returned','Overdue','Fully Returned','Short Closed','Closed'].map(x=>`<option ${FILTER.rs===x?'selected':''}>${x}</option>`).join('')}</select>
    <button class="btn ghost sm" onclick="FILTER={};render()">Clear</button><span style="flex:1"></span>
    <button class="btn ghost sm" onclick="exportReturns()">Export CSV</button></div>
   ${list.length?`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Issue / return provision</th><th>Site / project</th><th>Material</th><th class="num">Issued</th>
     <th class="num">Returned</th><th class="num">Pending</th><th>Expected return</th><th>Responsible</th><th>Status</th><th></th></tr></thead>
     <tbody>${list.map(i=>{const st=retStatus(i), over=st==='Overdue';
       return `<tr><td><b>${i.id}</b><small>${i.dcNo?'DC '+esc(i.dcNo)+' · ':''}${esc(i.retRef||'—')} · ${fmtD(i.date)}</small></td>
        <td><b>${esc(i.site||i.siteId||'—')}</b><small>${esc(i.location||i.customer)}</small></td>
        <td><small>${i.lines.map((l,ix)=>esc(l.desc)+' — '+N(lineReturned(i,ix))+'/'+N(l.qty)).join('<br>')}</small></td>
        <td class="num">${N(issQty(i))}</td><td class="num">${N(retQty(i))}</td>
        <td class="num" style="font-weight:600;color:${pendQty(i)?(over?'var(--red)':'var(--amber)'):'var(--teal)'}">${N(pendQty(i))}</td>
        <td class="mono">${i.expReturn?fmtD(i.expReturn):'—'}${over?`<small style="color:var(--red)">${days(i.expReturn)} d late</small>`:''}</td>
        <td><small>${esc(i.issuedTo||i.engineer||'—')}</small></td>
        <td>${retTag(st)}${i.provRef?`<small>${esc(i.provRef)} · ${esc((issProv(i)||{}).status||'—')}</small>`:''}</td>
        <td>${pendQty(i)&&['Branch','Admin'].includes(ME.role)?`<button class="btn sm" onclick="recordReturn('${i.id}')">Record return</button>`:''}
            ${!pendQty(i)&&!i.closed&&!issProv(i)&&['Branch','Audit','Admin'].includes(ME.role)?`<button class="btn ghost sm" onclick="closeReturn('${i.id}')">Close</button>`:''}
            <button class="btn ghost sm" onclick="retHistory('${i.id}')">History</button></td></tr>`;}).join('')}
     </tbody></table></div></div>`
     :`<div class="panel">${emptyBox('Nothing issued yet','Issue reusable material to a site from Service stock & re-issue.')}</div>`}`;
}
/* the material is recorded where every collection is recorded: the return provision's Update collection page */
function recordReturn(id){
  const i=DB.issues.find(x=>x.id===id); if(!i) return;
  const p=issProv(i);
  if(!p) return returnForm(id);                       // issued without a return provision – its own form, as before
  if(!['Action Required','Partially Collected','Submitted'].includes(p.status))
    return toast('Already collected',p.id+' is '+p.status+'. Open it from Buyback provisions to see what came back.');
  go('collect'); openProv(p.id);
  toast('Record the return here','Update collection on each line, then press Submit collection — Pending returns follows automatically.');
}
function returnForm(id){
  const i=DB.issues.find(x=>x.id===id); if(!i) return;
  dialog('Record return — against '+i.id,
   `<div class="refbar"><b>Reference identifiers</b>${refChips(i)}</div>
   <div class="meta" style="margin-bottom:14px">
    <div><span>Issue reference</span><b>${esc(i.id)}</b></div>
    <div><span>Return provision</span><b>${esc(i.retRef||'—')}</b></div>
    <div><span>Site / project</span><b>${esc(i.site||i.siteId||'—')}</b></div>
    <div><span>Responsible</span><b>${esc(i.issuedTo||i.engineer||'—')}</b></div>
    <div><span>Expected return</span><b>${i.expReturn?fmtD(i.expReturn):'—'}</b></div>
    <div><span>Pending</span><b style="color:var(--amber)">${N(pendQty(i))}</b></div>
   </div>
   <div class="formsec">Material coming back<span>Classify it the way you classify a buyback collection</span></div>
   <div class="hint" style="margin:0 0 12px">Material off a site is classified on arrival exactly as collected material
    is: <b>Working</b> goes straight back into branch service stock, <b>Scrap</b> straight into branch scrap store, and
    <b>Need Repair</b> or <b>Need to Check with TRCE</b> waits in branch collection inventory until you hand it to a
    TRCE. The <b>Lands in</b> column shows where each line is going before you commit.</div>
   <div class="hint" style="margin:0 0 12px"><b>Every line starts as Need to Check with TRCE.</b> Nothing off a site is
    assumed serviceable until somebody has looked at it. If you already know the condition, change it on the line.</div>
   <div class="picker"><table>
    <thead><tr><th style="min-width:210px">Material</th><th class="num">Issued</th><th class="num">Already returned</th><th class="num">Returning now</th>
      <th style="min-width:232px">Condition</th><th>Lands in</th></tr></thead>
    <tbody>${i.lines.map((l,ix)=>{const done=lineReturned(i,ix), bal=(+l.qty)-done;
      return `<tr><td style="word-break:normal;overflow-wrap:anywhere"><b>${esc(l.desc||matDesc(l))}</b></td><td class="num">${N(l.qty)}</td><td class="num">${N(done)}</td>
       <td class="num"><input class="inline-edit" type="number" min="0" max="${bal}" id="rq_${ix}" value="" placeholder="0" oninput="retTotals('${id}')"></td>
       <td><select class="inline-edit" style="width:222px;text-align:left" id="rcn_${ix}" onchange="retTotals('${id}')">
         ${COLLECT_CONDS.map(c=>`<option value="${c.k}" ${c.k===RET_DEFAULT_COND?'selected':''}>${c.k}</option>`).join('')}</select></td>
       <td id="rl_${ix}"></td></tr>`;}).join('')}
    </tbody><tfoot><tr><th colspan="3">Total this return</th><th class="num" id="rt_q">0</th>
      <th class="num" id="rt_d" style="text-align:left"></th><th></th></tr></tfoot></table></div>
   <div id="ret_msg" style="margin-top:8px;font-size:12.5px;color:var(--muted)"></div>
   <div class="fg" style="margin-top:10px"><label class="f">Damage remarks — required when anything comes back Need Repair or Scrap</label>
     <input class="inp" id="ret_dr" placeholder="2 batteries swollen, 1 terminal broken"></div>
   <div class="formsec">Return record</div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Actual return date</label><input class="inp" id="ret_dt" type="date" value="${today()}"></div>
    <div class="fg"><label class="f">Received by</label><input class="inp" id="ret_by" value="${esc(ME.name)}"></div>
   </div>
   <div class="fg"><label class="f">Remarks</label><input class="inp" id="ret_rm"></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn teal" onclick="saveReturn('${id}')">Record return</button>`, true);
  retTotals(id);
}
/* A unit that comes back needing repair or fit only for scrap is a unit that
   did not survive the site. That is what "damaged on return" has always meant,
   so it is derived from the condition rather than typed a second time. */
const RET_UNSERVICEABLE=['Need Repair','Scrap'];
/* nothing off a site is assumed good until somebody has looked at it */
const RET_DEFAULT_COND='Need to Check with TRCE';
function retTotals(id){
  const i=DB.issues.find(x=>x.id===id); let Q=0,D=0; const land={};
  i.lines.forEach((l,ix)=>{
    const q=Math.max(0,Number((document.getElementById('rq_'+ix)||{}).value)||0);
    const c=(document.getElementById('rcn_'+ix)||{}).value||RET_DEFAULT_COND;
    const B=BUCKET_OF(c), L=LAND_AT(B);
    Q+=q; if(RET_UNSERVICEABLE.includes(c)) D+=q;
    const cell=document.getElementById('rl_'+ix);
    if(cell) cell.innerHTML=q
      ? bkt(B)+`<small>${NEEDS_TRCE(B)?'via TRCE':LOC[L.locType]||L.locType}</small>`
      : '<small style="color:var(--muted)">nothing returning</small>';
    if(q) land[B]=(land[B]||0)+q;
  });
  const qe=document.getElementById('rt_q'); if(qe){qe.textContent=N(Q); qe.style.color='var(--teal)';}
  const de=document.getElementById('rt_d');
  if(de) de.innerHTML=Object.keys(land).length
    ? Object.entries(land).map(([b,v])=>bkt(b)+' '+N(v)).join(' ') : '';
  const m=document.getElementById('ret_msg'); if(!m) return;
  const after=pendQty(i)-Q;
  m.innerHTML = (!Q?'Enter a quantity against at least one line.'
    : after>0?`<span style="color:var(--amber)">${N(after)} unit(s) still pending after this return.</span>`
    : `<span style="color:var(--teal)">This completes the return — nothing left pending.</span>`)
    + (D?` <span style="color:var(--red)">${N(D)} unit(s) coming back unserviceable — damage remarks required.</span>`:'');
}
function saveReturn(id){
  const i=DB.issues.find(x=>x.id===id); if(!i) return;
  const lines=i.lines.map((l,ix)=>{
    const q=Math.max(0,numv('rq_'+ix)), c=val('rcn_'+ix)||RET_DEFAULT_COND;
    /* damaged is derived: anything that comes back needing repair or as scrap */
    return {qty:q,cond:c,bucket:BUCKET_OF(c),damaged:RET_UNSERVICEABLE.includes(c)?q:0};
  });
  const Q=lines.reduce((a,x)=>a+x.qty,0), D=lines.reduce((a,x)=>a+x.damaged,0);
  if(!Q) return toast('Nothing entered','Enter a returning quantity against at least one line.');
  if(lines.some((x,ix)=>x.qty>(+i.lines[ix].qty)-lineReturned(i,ix)))
    return toast('More than pending','A line cannot return more than it still owes.');
  if(D&&!val('ret_dr'))
    return toast('Damage remarks required','Say what is wrong with the units coming back as Need Repair or Scrap.');
  if(!DB.seq.ret) DB.seq.ret=1;
  const r={id:'RTR-'+YR()+'-'+nextNo('ret',4),at:val('ret_dt')||today(),by:ME.id,
    receiver:val('ret_by'),remarks:val('ret_rm'),damageRemarks:val('ret_dr'),lines,ts:stamp()};
  i.returns=(i.returns||[]).concat([r]);
  /* The condition decides where it lands — the same rule the buyback
     collection flow uses, so a returned unit and a collected unit of the same
     condition end up in the same bucket. The five reference identifiers of the
     original issue ride along, so the material stays traceable to its site. */
  i.lines.forEach((l,ix)=>{
    const x=lines[ix]; if(!x.qty) return;
    const src=l.src||{}, B=x.bucket, L=LAND_AT(B);
    addStock(refInherit({cat:src.cat||l.cat||'Other',cap:src.cap||l.cap||'',ah:src.ah||l.ah||'',
      make:src.make||l.make||'',vdc:src.vdc||l.vdc||'',qty:x.qty,cond:x.cond,
      bucket:L.bucket,targetBucket:B,locType:L.locType,branch:i.branch,status:'Available',
      code:src.code||l.code||'',customer:i.customer||'',site:i.site||i.siteId||'',
      srcKind:'Site return',srcRef:r.id,createdAt:r.at},i));
  });
  const where=Object.entries(lines.filter(x=>x.qty).reduce((a,x)=>{a[x.bucket]=(a[x.bucket]||0)+x.qty;return a;},{}))
    .map(([b,v])=>N(v)+' '+b).join(', ');
  logSys('Return '+r.id+' against issue '+i.id+' — '+N(Q)+' unit(s) back ('+where+')'+
    (D?', '+N(D)+' unserviceable':'')+'. Pending now '+N(pendQty(i))+'.');
  save(); closeDlg(); render();
  toast('Return recorded',N(Q)+' back — '+where+(D?' · '+N(D)+' unserviceable':'')+
    ' · '+N(pendQty(i))+' still pending.');
}
function closeReturn(id){                     // older returns without a return provision – closed by the branch
  const i=DB.issues.find(x=>x.id===id); if(!i) return;
  if(pendQty(i)) return toast('Still pending',N(pendQty(i))+' unit(s) have not come back.');
  i.closed=true; i.closedAt=today(); i.closedBy=ME.id;
  logSys('Return provision '+(i.retRef||i.id)+' closed — fully returned and verified.');
  save(); render(); toast('Closed',(i.retRef||i.id)+' reconciled and closed.');
}
function retHistory(id){
  const i=DB.issues.find(x=>x.id===id); if(!i) return;
  dialog('Issue to return history — '+i.id,
   `<div class="refbar"><b>Reference identifiers</b>${refChips(i)}</div>
   <div class="meta" style="margin-bottom:14px">
    <div><span>Issue reference</span><b>${esc(i.id)}</b></div>
    <div><span>Return provision</span><b>${esc(i.retRef||'—')}</b></div>
    <div><span>Site / project</span><b>${esc(i.site||i.siteId||'—')}</b></div>
    <div><span>Location</span><b>${esc(i.location||'—')}</b></div>
    <div><span>Issued on</span><b>${fmtD(i.date)}</b></div>
    <div><span>Expected return</span><b>${i.expReturn?fmtD(i.expReturn):'—'}</b></div>
    <div><span>Responsible</span><b>${esc(i.issuedTo||i.engineer||'—')}</b></div>
    <div><span>Status</span><b>${esc(retStatus(i))}</b></div>
   </div>
   <div class="section-h" style="margin-top:0">Material</div>
   <div class="tbl-scroll"><table><thead><tr><th>Material</th><th class="num">Issued</th><th class="num">Returned</th><th class="num">Not coming back</th><th class="num">Pending</th></tr></thead>
    <tbody>${i.lines.map((l,ix)=>`<tr><td>${esc(l.desc)}</td><td class="num">${N(l.qty)}</td>
      <td class="num">${N(lineReturned(i,ix))}</td><td class="num">${lineShort(i,ix)?N(lineShort(i,ix)):'—'}</td>
      <td class="num" style="font-weight:600">${N(linePending(i,ix))}</td></tr>`).join('')}</tbody></table></div>
   <div class="section-h">Returns</div>
   ${issProv(i)?`<div class="hint" style="margin:0 0 10px">Returns are recorded on the return provision
     <a onclick="closeDlg();openProv('${i.provRef}')" style="cursor:pointer"><b>${esc(i.provRef)}</b></a> through Collection — action required.</div>`:''}
   ${issReturns(i).length?`<div class="tbl-scroll"><table>
     <thead><tr><th>Return ref</th><th>Date</th><th class="num">Qty</th><th class="num">Unserviceable</th><th>Condition</th><th>Landed in</th><th>Damage remarks</th><th>Received by</th></tr></thead>
     <tbody>${issReturns(i).map(r=>`<tr><td><b>${r.id}</b></td><td class="mono">${fmtD(r.at)}</td>
       <td class="num">${N(r.lines.reduce((a,x)=>a+ +x.qty,0))}</td>
       <td class="num">${N(r.lines.reduce((a,x)=>a+ +(x.damaged||0),0))}</td>
       <td><small>${[...new Set(r.lines.filter(x=>x.qty).map(x=>x.cond))].join(', ')}</small></td>
       <td>${[...new Set(r.lines.filter(x=>x.qty).map(x=>x.bucket||BUCKET_OF(x.cond)))].map(b=>bkt(b)).join(' ')}</td>
       <td><small>${esc(r.damageRemarks||'—')}</small></td><td><small>${esc(r.receiver||userName(r.by))}</small></td></tr>`).join('')}
     </tbody></table></div>`:`<div class="panel">${emptyBox('No returns yet','Nothing has come back from site against this issue.')}</div>`}`,
   `<button class="btn" onclick="closeDlg()">Close</button>`);
}
function exportReturns(){
  const br=['Admin','Audit'].includes(ME.role)?null:ME.branch;
  const rows=[csvRow(['Issue ref','DC number','Return provision','Buyback provision','Branch'].concat(refCsvHead,
    ['Customer','Site / project','Location','Material','Issued qty','Returned qty','Pending qty','Issue date',
     'Expected return','Responsible','Status','Unserviceable on return','Return condition','Landed in']))];
  DB.issues.filter(i=>!br||i.branch===br).forEach(i=>i.lines.forEach((l,ix)=>rows.push(csvRow(
    [i.id,i.dcNo||'',i.retRef||'',i.provRef||'',i.branch].concat(refCsvRow(i),
    [i.customer||'',i.site||'',i.location||'',l.desc,l.qty,lineReturned(i,ix),linePending(i,ix),
     i.date,i.expReturn||'',i.issuedTo||i.engineer||'',retStatus(i),
     issReturns(i).reduce((a,r)=>a+((r.lines[ix]||{}).damaged||0),0),
     [...new Set(issReturns(i).map(r=>(r.lines[ix]||{})).filter(x=>x.qty).map(x=>x.cond))].join(' / ')||'',
     [...new Set(issReturns(i).map(r=>(r.lines[ix]||{})).filter(x=>x.qty)
        .map(x=>x.bucket||BUCKET_OF(x.cond)))].join(' / ')||''])))));
  dl('pending_returns_'+today()+'.csv',rows.join('\n'));
}

