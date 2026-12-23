/* Module 2 – collection against provision
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 2 — COLLECTION AGAINST PROVISION
   ============================================================ */
function collectForm(pid,iid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid), got=itemColl(i), bal=(+i.qty)-got;
  const prior=(i.collected||[]).reduce((m,c)=>{m[c.cond]=(m[c.cond]||0)+ +c.qty;return m;},{});
  dialog('Collection — '+matDesc(i),
   `<div class="refbar"><b>${esc(p.id)}</b>${refChips(p)}</div>
   ${i.found?`<div class="hint" style="margin:0 0 14px;border-left-color:var(--amber)"><b>Found at site — nil
     provisioned.</b> ${i.replaces?'Recorded in place of '+esc(i.replaces)+'. ':''}${i.remarks?esc(i.remarks)+' ':''}
     Everything recorded here is reported as an over collection against this provision.</div>`:''}
   <div class="meta" style="margin-bottom:16px">
    <div><span>Provisioned</span><b>${i.found?'nil':N(i.qty)}</b></div>
    <div><span>Collected so far</span><b>${N(got)}</b></div>
    <div><span>${i.found?'Nature':'Balance'}</span><b style="color:${i.found?'var(--amber)':bal>0?'var(--amber)':'var(--teal)'}">${
      i.found?'Found at site':N(Math.max(0,bal))}</b></div>
   </div>
   <div class="fg"><label class="f">Quantity collected, condition wise</label>
    <div class="picker"><table>
     <thead><tr><th>Condition</th><th>Goes to</th><th class="num">Already recorded</th><th class="num">This update</th></tr></thead>
     <tbody>${COLLECT_CONDS.map((c,ix)=>`<tr>
       <td><b>${c.k}</b><small>${c.hint}</small></td>
       <td>${bkt(c.bucket)}<small>${NEEDS_TRCE(c.bucket)?'via TRCE handover':'branch stock, direct'}</small></td>
       <td class="num">${prior[c.k]?N(prior[c.k]):'—'}</td>
       <td class="num"><input class="inline-edit" type="number" min="0" id="cq_${ix}"
         value="${ix===0?Math.max(0,bal):0}" oninput="collTotal(${i.qty},${got})"></td></tr>`).join('')}
     </tbody>
     <tfoot><tr><th colspan="3">Total this update</th><th class="num" id="cTot">0</th></tr></tfoot></table></div>
    <div id="cMsg" style="margin-top:8px;font-size:12.5px;color:var(--muted)"></div></div>
   <div class="grid g2">
    <div class="fg"><label class="f">Collection date</label><input class="inp" id="c_d" type="date" value="${today()}"></div>
    <div class="fg"><label class="f">Photograph</label><input class="inp" type="file" id="c_f" accept="image/*"></div>
   </div>
   <div class="fg"><label class="f">Remarks</label><input class="inp" id="c_r"></div>
   <div class="hint">Split the collected quantity across the conditions. <b>Working</b> goes straight into branch service
    stock and <b>Scrap</b> straight into branch scrap stock — no TRCE involved. <b>Need Repair</b> and
    <b>Need to Check with TRCE</b> stay in branch collection until you hand them over to a TRCE, and you choose
    which one at that point. Collecting more than the provisioned quantity is allowed and reported as an over collection.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>${
     !i.found&&!isNil(i)&&bal>0?`<button class="btn ghost" onclick="nilForm('${pid}','${iid}')">Nothing at site</button>`:''}
    <button class="btn teal" onclick="saveColl('${pid}','${iid}')">Record collection</button>`);
  collTotal(i.qty,got);
}
function collTotal(prov,got){
  let t=0; COLLECT_CONDS.forEach((c,ix)=>{ const e=document.getElementById('cq_'+ix); if(e) t+=Math.max(0,+e.value||0); });
  const el=document.getElementById('cTot'); if(el) el.textContent=N(t);
  const m=document.getElementById('cMsg'); if(!m) return;
  const after=got+t, bal=prov-after;
  m.innerHTML=!t?'Enter at least one quantity.'
    :bal>0?`<span style="color:var(--amber)">${N(after)} of ${N(prov)} collected — short by ${N(bal)} after this update.</span>`
    :bal<0?`<span style="color:var(--amber)">${N(after)} of ${N(prov)} collected — over collection of ${N(-bal)}.</span>`
    :`<span style="color:var(--teal)">Exact collection — ${N(after)} of ${N(prov)}.</span>`;
}
function saveColl(pid,iid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid);
  const f=document.getElementById('c_f'), photo=f&&f.files&&f.files[0]?BB.photoName(f.files[0]):'';
  const date=val('c_d')||today(), rm=val('c_r');
  const split=[];
  COLLECT_CONDS.forEach((c,ix)=>{ const q=Math.max(0,numv('cq_'+ix)); if(q) split.push({cond:c.k,qty:q,bucket:c.bucket}); });
  if(!split.length) return toast('Nothing entered','Enter a quantity against at least one condition.');
  /* held as a draft — nothing reaches inventory until the branch submits */
  split.forEach(s=>i.collected.push(refInherit({id:uid('CL'),qty:s.qty,date,cond:s.cond,remarks:rm,photo,by:ME.id,draft:true},p)));
  const tot=split.reduce((a,s)=>a+s.qty,0);
  save(); closeDlg(); render();
  toast('Saved as draft',N(tot)+' unit(s) held in draft. Press Submit collection when every line is done.');
}
/* the branch confirms a provisioned line was simply not there */
function nilForm(pid,iid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid);
  const got=itemColl(i)+itemDraft(i), bal=Math.max(0,(+i.qty)-got);
  if(isNil(i)) return clearNilForm(pid,iid);
  dialog('Nothing at site — '+matDesc(i),
   `<div class="refbar"><b>${esc(p.id)}</b>${refChips(p)}</div>
   <div class="hint" style="margin:0 0 16px;border-left-color:var(--red)">
    Records <b>nil collected</b> against this provisioned line. The shortfall stops being an open balance and is
    reported as a <b>declared</b> short, with your reason against it, so audit can see the line was checked rather
    than simply left.</div>
   <div class="meta" style="margin-bottom:16px">
    <div><span>Provisioned</span><b>${N(i.qty)}</b></div>
    <div><span>Collected or in draft</span><b>${N(got)}</b></div>
    <div><span>Declaring nil on</span><b style="color:var(--red)">${N(bal)}</b></div>
   </div>
   <div class="fg"><label class="f req">Why nothing was collected</label>
    <textarea class="inp" id="nl_r" rows="3" placeholder="e.g. material already removed by the customer, or a different make was standing in its place"></textarea>
    <div class="fieldhint">Mandatory — it goes on the line, into the audit trail and into the variance report.</div></div>
   <div class="fg"><label class="f">Date checked</label><input class="inp" id="nl_d" type="date" value="${today()}"></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn red" onclick="saveNil('${pid}','${iid}')">Record nil collected</button>`);
}
function saveNil(pid,iid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid);
  const why=val('nl_r').trim();
  if(!why) return toast('Reason needed','Say why nothing was collected against this line.');
  declareNil(p,i,why,val('nl_d')||today());
  save(); closeDlg(); openProv(p.id);
  toast('Nil recorded',matDesc(i)+' — '+N(nilQty(i))+' unit(s) closed as not at site.');
}
function declareNil(p,i,why,date){
  const bal=Math.max(0,(+i.qty)-itemColl(i)-itemDraft(i));
  i.nil={qty:bal,reason:why,by:ME.id,at:stamp(),date:date||today()};
  if(p.status==='Action Required'||p.status==='Submitted') p.status='Partially Collected';
  logP(p,'Nil collected declared against '+matDesc(i)+' — '+N(bal)+' of '+N(i.qty)+
    ' unit(s) were not at the site. '+why);
  return i.nil;
}
function clearNilForm(pid,iid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid);
  dialog('Reopen the line — '+matDesc(i),
   `<div class="hint" style="margin:0 0 14px">This line is closed as <b>nil collected</b>:
     “${esc(i.nil.reason)}” — recorded by ${esc(userName(i.nil.by))} on ${fmtD(i.nil.date)}.
     Reopening puts the balance of ${N(i.nil.qty)} unit(s) back as an open shortfall so collection can be recorded against it.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Keep it closed</button>
    <button class="btn" onclick="clearNil('${pid}','${iid}')">Reopen the line</button>`);
}
function clearNil(pid,iid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid);
  logP(p,'Nil declaration withdrawn on '+matDesc(i)+' — '+N(i.nil.qty)+' unit(s) back as an open shortfall.');
  delete i.nil; save(); closeDlg(); openProv(p.id);
  toast('Line reopened',matDesc(i)+' is an open shortfall again.');
}
function delColl(pid,iid,cid){
  const p=byId(pid), i=p.items.find(x=>x.id===iid), c=i.collected.find(x=>x.id===cid);
  if(!c||!isDraftC(c)) return toast('Already submitted','A submitted entry cannot be removed — it is in branch stock.');
  i.collected=i.collected.filter(x=>x.id!==cid);
  save(); render(); toast('Draft entry removed',N(c.qty)+' '+esc(c.cond)+' discarded before submission.');
}

function discardDrafts(pid){
  const p=byId(pid), n=draftCount(p);
  if(!n) return;
  p.items.forEach(i=>{ i.collected=(i.collected||[]).filter(c=>!isDraftC(c)); });
  save(); render(); toast('Drafts discarded',n+' entr'+(n>1?'ies':'y')+' removed. Nothing had reached stock.');
}

/* ---- the one moment collection becomes real ---- */
function submitCollection(pid){
  const p=byId(pid);
  const n=draftCount(p), q=draftQty(p);
  if(!n) return toast('Nothing to submit','No draft entries on this provision.');
  let toStock=0, toTrce=0; const mix={};
  p.items.forEach(i=>(i.collected||[]).filter(isDraftC).forEach(c=>{
    const B=BUCKET_OF(c.cond), L=LAND_AT(B);
    addStock(refInherit({cat:i.cat,cap:i.cap,ah:i.ah,make:i.make,vdc:i.vdc,qty:c.qty,cond:c.cond,bucket:L.bucket,
      targetBucket:B,locType:L.locType,branch:p.branch,status:'Available',code:i.code||'',serial:i.serial||'',
      srcKind:i.found?'Found at site':'Provision',srcRef:p.id,found:!!i.found,addl:!!i.found,
      customer:p.customer,site:p.site,createdAt:c.date},p));
    if(NEEDS_TRCE(B)) toTrce+=c.qty; else toStock+=c.qty;
    mix[c.cond]=(mix[c.cond]||0)+ +c.qty;
    c.draft=false; c.submittedAt=stamp(); c.submittedBy=ME.id;
  }));
  /* 2.0.4 — every provisioned line accounted for (collected in full, or declared nil at site with a reason)
     closes the collection in the same step; no separate Close press is needed */
  const wasDone=p.status==='Fully Collected';
  const retIss=p.issueRef?DB.issues.find(x=>x.id===p.issueRef):null;
  p.status=p.items.every(x=>itemColl(x)>=(+x.qty))||!openShort(p)||(retIss&&!pendQty(retIss))?'Fully Collected':'Partially Collected';
  if(p.status==='Fully Collected'&&!wasDone&&variance(p)>0)
    logP(p,'Collection complete — '+N(collQty(p))+' of '+N(provQty(p))+' units; '+nilLines(p)+' line(s) declared nil at site.');
  /* 2.0.6 — a return provision (material back from an issue to site) needs no finance check: it closes here */
  if(p.issueRef&&p.status==='Fully Collected'){ p.status='Closed'; p.closedAt=today(); p.closedBy=ME.id;
    logP(p,'Return complete — closed on collection. Returns of re-issued material are not sent to finance.'); }
  if(p.status==='Fully Collected'&&!wasDone)
    notify(USERS.filter(u=>u.role==='Audit').map(u=>u.email).join(', '),'[Buyback] '+p.id+' collection complete',
      p.customer+' at '+p.branch+'. Variance '+N(variance(p))+' units.');
  if(p.issueRef){ const iss=DB.issues.find(x=>x.id===p.issueRef);
    if(iss) logSys('Return against issue '+iss.id+' recorded through collection on '+p.id+' — '+N(q)+' unit(s). Pending now '+N(pendQty(iss))+'.'); }
  logP(p,'Collection submitted — '+n+' entr'+(n>1?'ies':'y')+', '+N(q)+' unit(s): '+
    Object.entries(mix).map(([k,v])=>k+' '+N(v)).join(', ')+'. '+
    (toStock?N(toStock)+' to branch stock. ':'')+(toTrce?N(toTrce)+' awaiting TRCE handover.':'')+
    (()=>{const f=p.items.filter(x=>x.found&&(x.collected||[]).some(c=>!c.draft)).length;
      return f?' '+f+(f>1?' lines were':' line was')+' found at site and added by the branch.':'';})());
  if(toTrce) notify(USERS.filter(u=>u.role==='BranchTRCE'&&u.branch===p.branch).map(u=>u.email).join(', '),
    '[Buyback] '+p.id+' — material awaiting TRCE handover',
    N(toTrce)+' unit(s) from '+p.customer+' are ready to be handed over at '+p.branch+'.');
  save(); render();
  toast('Collection submitted',
    (toStock?N(toStock)+' into branch stock':'')+(toStock&&toTrce?' · ':'')+(toTrce?N(toTrce)+' awaiting TRCE handover':''));
}
function closeCollection(id){
  const p=byId(id);
  if(draftQty(p)) return toast('Submit the drafts first',N(draftQty(p))+' unit(s) are still in draft — press Submit collection.');
  if(!collQty(p)) return toast('Nothing collected','Record at least one collection entry first.');
  if(openShort(p)) return toast('Account for the shortfall first',
    openShort(p)+' provisioned line(s) are still short with no reason. Collect the balance, or close each one with '+
    '“Nil at site” and a reason.');
  p.status='Fully Collected';
  logP(p,'Collection closed by branch — '+N(collQty(p))+' of '+N(provQty(p))+' units.'+(variance(p)>0?' Short closed.':'')+
    (nilLines(p)?' '+nilLines(p)+' line(s) declared nil at site.':'')+
    (p.items.filter(i=>i.found).length?' '+p.items.filter(i=>i.found).length+' line(s) found at site.':''));
  notify(USERS.filter(u=>u.role==='Audit').map(u=>u.email).join(', '),'[Buyback] '+p.id+' collection complete',
    p.customer+' at '+p.branch+'. Variance '+N(variance(p))+' units.');
  save(); render(); toast('Collection closed','Sent to HO Finance Audit for verification.');
}
function viewCollect(){
  const q=DB.provisions.filter(scopeProv).filter(p=>['Action Required','Partially Collected','Submitted'].includes(p.status))
    .sort((a,b)=>(a.expDate||'9999').localeCompare(b.expDate||'9999'));
  document.getElementById('pgActions').innerHTML=`<button class="btn amber sm" onclick="newAddl()">➕ Additional material</button>`;
  const strip=q.length?`<div class="act-strip">${q.map(p=>{const late=overdue(p),d=p.expDate?days(p.expDate):null;
    return `<div class="act ${late?'late':''}">
      <div class="who"><b>${p.id} · ${esc(p.customer)}</b>
        <small>${esc(p.site)} · PO ${esc(p.po)} · ${N(provQty(p))} unit(s) in ${p.items.length} line(s)${
          collQty(p)?' · '+N(collQty(p))+' submitted':''}${draftQty(p)?' · '+N(draftQty(p))+' in draft':(collQty(p)?'':' · nothing collected yet')}</small>
        ${refMini(p,true)}</div>
      <div class="due">${tag(p.status)}<b style="margin-top:5px">${p.expDate?(late?d+' day'+(d>1?'s':'')+' overdue':'Due '+fmtD(p.expDate)):'No due date'}</b></div>
      <button class="btn sm" onclick="openProv('${p.id}')">Update collection</button></div>`;}).join('')}</div>`
    :`<div class="panel">${emptyBox('Nothing pending','No provision is waiting on your branch.')}</div>`;
  return `<div class="banner"><b>Collection against provision</b>
    <p>Record what was actually collected per line. Short and over collections are both allowed — the variance is reported, not blocked.
    <b>Working</b> and <b>Scrap</b> go straight into branch service and scrap stock. <b>Need Repair</b> and
    <b>Need to Check with TRCE</b> wait in branch collection until you hand them to a TRCE of your choosing.</p>
    <div class="flowbox" style="margin-top:10px"><span>Pending</span><i>→</i><span>Partially collected</span><i>→</i><span>Fully collected</span>
      <i>→</i><span>Working &amp; Scrap: branch stock, direct</span><i>·</i><span>Faulty &amp; Unsegregated: handover to a TRCE</span></div></div>`
   +strip
   +(pendingHandover().length?`<div class="banner" style="border-left-color:var(--amber);margin-top:16px">
      <b>${N(sumQty(pendingHandover()))} unit(s) waiting to go to a TRCE</b>
      <p>Faulty and unsegregated material collected at this branch has not been handed over yet.</p>
      <div style="margin-top:10px"><button class="btn sm" onclick="go('handover')">Open handover</button></div></div>`:'')
   +(()=>{const open=new Set(q.map(p=>p.id));
      const rest=DB.provisions.filter(scopeProv).filter(p=>!open.has(p.id));
      /* anything in the panel above is not repeated here */
      return rest.length?`<div class="section-h">Everything else at this branch \u2014 ${rest.length}</div>`+provTable(rest)
       :(q.length?`<div class="section-h">Everything else at this branch</div>
         <div class="panel">${emptyBox('Nothing else here',
           'Every provision at this branch is in the list above, waiting on you.')}</div>`
        :`<div class="section-h">All provisions at this branch</div>`+provTable(DB.provisions.filter(scopeProv)));})();
}

