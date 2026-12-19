/* Module 4 – branch collection inventory and handover to TRCE
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 4 — BRANCH COLLECTION INVENTORY
   ============================================================ */
function viewBranchInv(){
  const br=stockScope();
  const rows=stockAt('BranchCollection',br);
  document.getElementById('pgActions').innerHTML=rows.length
    ? `<button class="btn" onclick="hoStart()">Hand over to TRCE</button>` : '';
  return `<div class="banner"><b>Only material that needs a technical opinion waits here</b>
    <p>Stock reads <b>one line per material</b> with the quantity added up; open a line for the cases behind it.</p>
    <p>At collection, <b>Working</b> goes straight to branch service stock and <b>Scrap</b> straight to branch scrap stock.
    What is left — <b>Faulty</b> and <b>Unsegregated</b> — sits here until you hand it to a TRCE, and you choose
    Branch TRCE or HO TRCE at that point.</p></div>
   <div class="kpis">
    ${kpi('Awaiting TRCE handover',N(sumQty(rows)),rows.length+' stock lines','k-amber',"goTo('handover')")}
    ${kpi('Faulty',N(sumQty(rows.filter(r=>r.bucket==='Faulty'))),'Known repairable','k-amber',"goTo('handover')")}
    ${kpi('Unsegregated',N(sumQty(rows.filter(r=>r.bucket==='Unsegregated'))),'Branch could not classify','k-sky',"goTo('handover')")}
    ${kpi('Straight to branch stock',N(sumQty(stockAt('BranchService',br))+sumQty(stockAt('BranchScrapStore',br))),
      N(sumQty(stockAt('BranchService',br)))+' service · '+N(sumQty(stockAt('BranchScrapStore',br)))+' scrap','k-teal',
      "goTo('service','svc','stock')")}
   </div><div style="height:14px"></div>
   ${panel('Collection inventory'+(br?' — '+br:''),'Every line traceable to its provision or additional entry',
    stockTable(rows,{branch:!br,bucket:true,cond:true,
      empty:{t:'Nothing awaiting a TRCE',s:'Everything collected went straight into branch stock.'}}),
    `<button class="btn ghost sm" onclick="exportStock('BranchCollection')">Export CSV</button>`)}
   <div class="banner" style="margin-top:16px"><b>Handover is a transfer, never a direct move</b>
   <p>Material leaves branch collection inventory only through a transfer note: choose the TRCE, pick the lines,
   dispatch, then receipt at the other end. The guided flow lives under
   <b>Handover to TRCE</b> in the menu.</p></div>`;
}

/* ============================================================
   HANDOVER TO TRCE — the branch's guided three-step flow
   Step 1 choose the TRCE, step 2 pick the material, step 3 dispatch.
   ============================================================ */
function pendingHandover(){
  const br=ME.role==='Admin'?null:ME.branch;
  return stockAt('BranchCollection',br);
}
function viewHandover(){
  const rows=pendingHandover();
  const byProv={}; rows.forEach(r=>{(byProv[r.srcRef]=byProv[r.srcRef]||[]).push(r);});
  const open=DB.transfers.filter(inScopeTrf).filter(t=>t.type==='B2T'&&!['Closed','Rejected'].includes(t.status));
  const done=DB.transfers.filter(inScopeTrf).filter(t=>t.type==='B2T'&&['Accepted','Closed'].includes(t.status));
  document.getElementById('pgActions').innerHTML=rows.length
    ? `<button class="btn" onclick="hoStart()">Start handover</button>` : '';
  return `<div class="banner"><b>Material waiting to go to a TRCE</b>
    <p>Working and scrap went straight into branch stock at collection. What is left needs a technical opinion —
    hand it to <b>Branch TRCE</b> if your own bench can look at it, or straight to <b>HO TRCE</b> if it needs the
    central bench. Every handover is a transfer note with a dispatch and a receipt.</p></div>
   <div class="kpis">
    ${kpi('Awaiting handover',N(sumQty(rows)),Object.keys(byProv).length+' provision(s)','k-amber',"goTo('binv')")}
    ${kpi('Faulty',N(sumQty(rows.filter(r=>r.bucket==='Faulty'))),'Known repairable','k-amber',"goTo('binv')")}
    ${kpi('Unsegregated',N(sumQty(rows.filter(r=>r.bucket==='Unsegregated'))),'Branch could not classify','k-sky',"goTo('binv')")}
    ${kpi('Handovers in flight',open.length,done.length+' completed','k-teal',"goTo('transfers')")}
   </div>
   <div class="section-h">Pending by provision</div>
   ${Object.keys(byProv).length?`<div class="act-strip">${Object.entries(byProv).map(([ref,list])=>{
     const p=byId(ref);
     return `<div class="hoCard"><div class="who">
       <b>${esc(ref)}${p?' · '+esc(p.customer):''}</b>
       <small>${p?esc(p.site)+' · '+esc(p.branch):''} · ${list.length} line(s)</small>
       <small>${list.map(r=>esc(matDesc(r))+' × '+N(r.qty)).join(' · ')}</small></div>
       <div class="due"><b>${N(sumQty(list))} units</b><small>${[...new Set(list.map(r=>r.bucket))].join(' · ')}</small></div>
       <button class="btn sm" onclick="hoStart('${esc(ref)}')">Hand over</button></div>`;}).join('')}</div>`
     :`<div class="panel">${emptyBox('Nothing awaiting a TRCE','Collect material and submit it — faulty and unsegregated lines appear here.')}</div>`}
   <div class="section-h">Handover register</div>
   ${(open.concat(done)).length?`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Transfer</th><th>Sent to</th><th class="num">Sent</th><th class="num">Good</th><th class="num">Damaged</th>
     <th>Despatch</th><th>Status</th></tr></thead>
     <tbody>${open.concat(done).map(t=>`<tr class="clickrow" onclick="openTrf('${t.id}')">
       <td><b>${t.id}</b><small>${fmtD(t.createdAt)}</small></td>
       <td>${esc(t.toBranch)}<small>${LOC[t.toLoc]}</small></td>
       <td class="num">${N(t.lines.reduce((a,l)=>a+ +l.qtySent,0))}</td>
       <td class="num">${t.lines.some(l=>l.qtyGood!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyGood||0),0)):'—'}</td>
       <td class="num">${t.lines.some(l=>l.qtyDamaged!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyDamaged||0),0)):'—'}</td>
       <td><small>${esc((t.dispatch||{}).courier||'—')}<br>${esc((t.dispatch||{}).docket||'')}</small></td>
       <td>${tag(t.status)}</td></tr>`).join('')}</tbody></table></div></div>`
     :`<div class="panel">${emptyBox('No handovers yet','The first one will appear here with its status.')}</div>`}`;
}

/* ---------- the wizard ---------- */
function hoStart(ref){
  const rows=pendingHandover().filter(r=>!ref||r.srcRef===ref);
  if(!rows.length) return toast('Nothing to hand over','No faulty or unsegregated material is waiting at your branch.');
  WIZ.ho={step:1,dest:null,ref:ref||'',qty:{}};
  rows.forEach(r=>WIZ.ho.qty[r.id]=r.qty);
  hoRender();
}
function hoRender(){
  const H=WIZ.ho, br=ME.role==='Admin'?null:ME.branch;
  const rows=pendingHandover().filter(r=>!H.ref||r.srcRef===H.ref);
  const steps=['Choose the TRCE','Select material','Dispatch details'];
  const head=`<ul class="wz">${steps.map((t,i)=>`<li class="${H.step>i+1?'done':H.step===i+1?'on':''}">
    <i>${H.step>i+1?'✓':i+1}</i><span>${t}</span></li>`).join('')}</ul>`;
  const chosen=rows.filter(r=>(H.qty[r.id]||0)>0);
  const total=chosen.reduce((a,r)=>a+Math.min(H.qty[r.id],r.qty),0);
  let body='', foot='';

  if(H.step===1){
    const trce=USERS.find(u=>u.role==='BranchTRCE'&&u.branch===(br||rows[0].branch));
    const ho=USERS.find(u=>u.role==='HOTRCE');
    body=head+`<div class="pick">
      <button class="${H.dest==='BranchTRCE'?'sel':''}" onclick="WIZ.ho.dest='BranchTRCE';hoRender()">
        <b>Branch TRCE — ${esc(br||rows[0].branch)}</b>
        <small>Your own bench. Fastest route, no courier, and anything it cannot fix can still be pushed to HO afterwards.</small>
        <small style="margin-top:6px">Bench: <b>${esc(trce?trce.name:'not staffed')}</b></small></button>
      <button class="${H.dest==='HOTRCE'?'sel':''}" onclick="WIZ.ho.dest='HOTRCE';hoRender()">
        <b>HO TRCE — Head Office</b>
        <small>Central bench. Use it when the material needs specialist repair the branch cannot do.</small>
        <small style="margin-top:6px">Bench: <b>${esc(ho?ho.name:'not staffed')}</b></small></button>
     </div>
     <div class="hint" style="margin-top:14px">${H.ref?'Handing over <b>'+esc(H.ref)+'</b> only. ':'Handing over everything awaiting a TRCE at this branch. '}
      You can change the selection on the next step.</div>`;
    foot=`<button class="btn ghost" onclick="closeDlg()">Cancel</button>
      <button class="btn" onclick="WIZ.ho.step=2;hoRender()" ${H.dest?'':'disabled'}>Next — select material</button>`;
  }
  else if(H.step===2){
    body=head+`<div class="picker"><table>
      <thead><tr><th>Material</th><th>Bucket</th><th>Source / reference</th><th class="num">Available</th><th class="num">Hand over</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td><b>${esc(matDesc(r))}</b><small>${esc(r.cond)}</small></td>
        <td>${bkt(r.bucket)}</td><td><small>${esc(r.srcRef||'—')}</small>${refMini(r)}</td>
        <td class="num">${N(r.qty)}</td>
        <td class="num"><input class="inline-edit" type="number" min="0" max="${r.qty}" id="ho_${r.id}"
          value="${H.qty[r.id]??r.qty}" oninput="WIZ.ho.qty['${r.id}']=Math.max(0,Math.min(${r.qty},+this.value||0));hoTotal()"></td></tr>`).join('')}
      </tbody><tfoot><tr><th colspan="4">Total selected</th><th class="num" id="ho_tot">${N(total)}</th></tr></tfoot></table></div>
     <div style="display:flex;gap:8px;margin-top:10px">
       <button class="btn ghost sm" onclick="hoAll(1)">Select all</button>
       <button class="btn ghost sm" onclick="hoAll(0)">Clear all</button></div>`;
    foot=`<button class="btn ghost" onclick="WIZ.ho.step=1;hoRender()">Back</button>
      <button class="btn" onclick="hoNext3()">Next — dispatch details</button>`;
  }
  else {
    const toBranch=H.dest==='HOTRCE'?'Head Office':(br||rows[0].branch);
    const internal=toBranch===(br||rows[0].branch);
    const modes=internal?INTERNAL_MODES:COURIERS;
    body=head+`<div class="panel" style="margin-bottom:14px"><div class="pad">
      <div class="meta">
       <div><span>From</span><b>${esc(br||rows[0].branch)} · Branch collection</b></div>
       <div><span>To</span><b>${esc(toBranch)} · ${H.dest==='HOTRCE'?'HO TRCE':'Branch TRCE'}</b></div>
       <div><span>Lines</span><b>${chosen.length}</b></div>
       <div><span>Quantity</span><b>${N(total)}</b></div>
      </div></div></div>
     <div class="formsec">Despatch details</div>
     <div class="grid g3">
      <div class="fg"><label class="f req">Dispatch date</label><input class="inp" id="h_dd" type="date" value="${today()}"></div>
      <div class="fg"><label class="f">Transfer note</label><input class="inp" id="h_note" placeholder="TN-0001"></div>
      <div class="fg"><label class="f">Mode of despatch</label><select class="inp" id="h_cour" onchange="hoDock()">${opts(modes)}</select></div>
      <div class="fg"><label class="f" id="h_dockLbl">Docket number</label><input class="inp" id="h_dock"></div>
      <div class="fg"><label class="f">Packages</label><input class="inp" id="h_pkg" type="number" min="1" value="1"></div>
      <div class="fg"><label class="f">Weight</label><input class="inp" id="h_wt" placeholder="120 kg"></div>
     </div>
     <div class="fg"><label class="f">Material photographs</label><input class="inp" type="file" id="h_ph" multiple accept="image/*"></div>
     <div class="fg"><label class="f">Remarks</label><input class="inp" id="h_rm"></div>
     <div class="hint">${internal
       ? 'Movement inside <b>'+esc(toBranch)+'</b> — no courier agency, so the mode defaults to Branch Transfer and no docket is needed.'
       : 'Material leaving <b>'+esc(br||rows[0].branch)+'</b> for <b>'+esc(toBranch)+'</b> — record the courier and docket.'}
      Dispatching reduces branch collection inventory immediately and moves the stock into transit.</div>`;
    foot=`<button class="btn ghost" onclick="WIZ.ho.step=2;hoRender()">Back</button>
      <button class="btn teal" onclick="hoDispatch()">Dispatch handover</button>`;
  }
  dialog('Handover to TRCE',body,foot);
  if(H.step===3) hoDock();
}
function hoTotal(){
  const H=WIZ.ho, rows=pendingHandover().filter(r=>!H.ref||r.srcRef===H.ref);
  const t=rows.reduce((a,r)=>a+Math.min(H.qty[r.id]||0,r.qty),0);
  const e=document.getElementById('ho_tot'); if(e) e.textContent=N(t);
}
function hoAll(on){
  const H=WIZ.ho, rows=pendingHandover().filter(r=>!H.ref||r.srcRef===H.ref);
  rows.forEach(r=>{ H.qty[r.id]=on?r.qty:0; const e=document.getElementById('ho_'+r.id); if(e) e.value=H.qty[r.id]; });
  hoTotal();
}
function hoNext3(){
  const H=WIZ.ho, rows=pendingHandover().filter(r=>!H.ref||r.srcRef===H.ref);
  const total=rows.reduce((a,r)=>a+Math.min(H.qty[r.id]||0,r.qty),0);
  if(!total) return toast('Nothing selected','Enter a quantity against at least one line.');
  H.step=3; hoRender();
}
function hoDock(){
  const sel=document.getElementById('h_cour'), dock=document.getElementById('h_dock'), lbl=document.getElementById('h_dockLbl');
  if(!sel||!dock) return;
  const need=needsDocket(sel.value);
  dock.disabled=!need; dock.placeholder=need?'BD88291144':'not applicable'; if(!need) dock.value='';
  if(lbl) lbl.innerHTML=need?'Docket number':'Docket number <span style="color:var(--muted);font-weight:400">— not required</span>';
}
function hoDispatch(){
  const H=WIZ.ho, br=ME.role==='Admin'?null:ME.branch;
  const rows=pendingHandover().filter(r=>!H.ref||r.srcRef===H.ref);
  const fromBranch=br||rows[0].branch;
  const toBranch=H.dest==='HOTRCE'?'Head Office':fromBranch;
  const lines=[];
  rows.forEach(r=>{ const q=Math.min(H.qty[r.id]||0,r.qty); if(q<1) return;
    lines.push(refInherit({id:uid('TL'),stockId:r.id,desc:matDesc(r),cat:r.cat,cap:r.cap,ah:r.ah,make:r.make,vdc:r.vdc,
      cond:r.cond,bucket:r.bucket,code:r.code||'',serial:r.serial||'',customer:r.customer||'',site:r.site||'',
      qtySent:q,qtyRecd:null,qtyGood:null,qtyDamaged:null,provRef:r.srcRef||''},r));});
  if(!lines.length) return toast('Nothing selected','Pick at least one line.');
  const ph=document.getElementById('h_ph');
  const t={id:'TRF-'+YR()+'-'+nextNo('trf',5),type:'B2T',fromLoc:'BranchCollection',
    toLoc:H.dest,fromBranch,toBranch,status:'In Transit',createdBy:ME.id,createdAt:today(),lines,
    provRefs:[...new Set(lines.map(l=>l.provRef).filter(Boolean))],
    refs:refRoll(lines),
    dispatch:{date:val('h_dd')||today(),note:val('h_note'),courier:val('h_cour'),docket:val('h_dock'),
      packages:numv('h_pkg')||1,weight:val('h_wt'),remarks:val('h_rm'),by:ME.id,
      photos:ph&&ph.files?[...ph.files].map(BB.photoName):[]},
    receipt:null,verify:null,
    log:[{t:stamp(),by:ME.id,txt:'Handover dispatched to '+(H.dest==='HOTRCE'?'HO TRCE':'Branch TRCE')+
      ' — '+val('h_cour')+(val('h_dock')?' '+val('h_dock'):'')+'. Branch collection reduced, stock in transit.'}]};
  lines.forEach(l=>takeStock(l.stockId,l.qtySent));
  DB.transfers.unshift(t);
  const to=H.dest==='HOTRCE'?USERS.filter(u=>u.role==='HOTRCE'):USERS.filter(u=>u.role==='BranchTRCE'&&u.branch===toBranch);
  notify(to.map(u=>u.email).join(', '),'[Handover] '+t.id+' on its way to you',
    N(lines.reduce((a,l)=>a+l.qtySent,0))+' unit(s) from '+fromBranch+'. Record receipt to take them into stock.');
  (t.provRefs||[]).forEach(ref=>{const p=byId(ref); if(p) logP(p,'Handover '+t.id+' dispatched to '+
    (H.dest==='HOTRCE'?'HO TRCE':'Branch TRCE')+' — '+N(lines.filter(l=>l.provRef===ref).reduce((a,l)=>a+l.qtySent,0))+' unit(s).');});
  WIZ.ho=null; save(); closeDlg(); openTrf(t.id);
  toast('Handover dispatched',t.id+' → '+(H.dest==='HOTRCE'?'HO TRCE':'Branch TRCE')+', '+N(lines.reduce((a,l)=>a+l.qtySent,0))+' unit(s).');
}

