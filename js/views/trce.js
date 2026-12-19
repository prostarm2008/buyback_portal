/* Modules 6–9 – TRCE segregation, buckets, repair and HO repair loop
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULES 6 & 7 — BRANCH TRCE SEGREGATION AND BUCKETS
   ============================================================ */
/* what a single stock row can do, by the bucket it sits in */
function bucketActions(loc,t,r){
  if(t==='Unsegregated') return `<button class="btn sm" onclick="segregateForm('${r.id}')">Segregate</button>`;
  if(t==='Faulty') return loc==='HOTRCE'
    ? `<button class="btn sm" onclick="repairForm('${r.id}')">Record repair</button>
       <button class="btn ghost sm" onclick="condemnForm('${r.id}')">Condemn to scrap</button>`
    : `<button class="btn sm" onclick="repairForm('${r.id}')">Record repair</button>
       <button class="btn ghost sm" onclick="toHOForm('${r.id}')">Not repairable → HO TRCE</button>
       <button class="btn ghost sm" onclick="condemnForm('${r.id}')">Condemn to scrap</button>`;
  if(t==='Repaired') return `<small style="color:var(--muted)">with ${esc(r.heldBy||'the bench')} — confirm the handover above${
    r.returnTo?'<br>headed back to '+esc(r.returnTo):''}</small>`;
  if(t==='Scrap') return loc==='HOTRCE'
    ? `<button class="btn red sm" onclick="scrapRequest('${r.id}')">Raise pickup</button>`
    : `<button class="btn ghost sm" onclick="newTransfer('T2B')">Send to branch scrap stock</button>`;
  return loc==='HOTRCE'
    ? `<button class="btn sm" onclick="newTransfer('H2S')">To HO service stock</button>
       <button class="btn ghost sm" onclick="newTransfer('H2B')">To ${esc(homeOf(r)||'branch')} team</button>
       <button class="btn ghost sm" onclick="newTransfer('H2T')">To branch TRCE</button>`
    : `<button class="btn ghost sm" onclick="newTransfer('T2S')">Transfer</button>`;
}
function trceView(loc,title){
  const br=loc==='HOTRCE'?'Head Office':stockScope();
  const rows=DB.stock.filter(s=>s.locType===loc&&s.qty>0&&(!br||s.branch===br));
  const B=k=>rows.filter(r=>r.bucket===k);
  const t=TAB.trce||'Unsegregated';
  document.getElementById('pgActions').innerHTML=
    (loc==='BranchTRCE'?`<button class="btn ghost sm" onclick="newTransfer('T2S')">Reusable → branch service stock</button>
     <button class="btn ghost sm" onclick="newTransfer('T2B')">Scrap → branch scrap stock</button>
     <button class="btn ghost sm" onclick="newTransfer('T2H')">Send to HO TRCE</button>`:
     `<button class="btn ghost sm" onclick="newTransfer('H2S')">Keep at HO → HO service stock</button>
      <button class="btn ghost sm" onclick="newTransfer('H2B')">Return to branch team inventory</button>
      <button class="btn ghost sm" onclick="newTransfer('H2T')">Return to branch TRCE</button>`)+
    `<button class="btn ghost sm" onclick="exportStock('${loc}')">Export CSV</button>`;
  const inbound=DB.transfers.filter(inScopeTrf).filter(x=>x.toLoc===loc&&(loc==='HOTRCE'||x.toBranch===br)&&
    ['Dispatched','In Transit','Received'].includes(x.status));
  const hov=loc==='HOTRCE'?pendingHov():[];
  const tabs=loc==='HOTRCE'?['Unsegregated','Scrap','Faulty','Repaired','Reusable']:['Unsegregated','Scrap','Faulty','Reusable'];
  const list=t==='Unsegregated'?B('Unsegregated'):B(t);
  return `<div class="banner"><b>${title}</b>
    <p>Every bucket reads <b>one line per material</b> with the quantity added up across the cases that contributed to
    it — open a line to see those cases and act on one of them.</p>
    <p>Material arriving from a transfer lands unsegregated. Evaluate each line and split it into scrap, faulty or reusable.
    A line the branch marked <b>Need to Check with TRCE</b> arrives with nothing pre-filled and is yours to classify.</p>
    ${loc==='HOTRCE'?`<p style="margin-top:8px"><b>The central bench works exactly like a branch bench.</b>
     <b>Record repair</b> says who worked on the units and how they came out, in one action — there is no separate
     assignment step. Work split across several engineers is recorded one engineer at a time, as each one's work is known,
     and the engineer list shows who is already carrying open tickets. A settled ticket parks the
     repaired units in <b>Repaired</b>, still with the engineer, and the ticket records where they are headed:
     <b>HO TRCE reusable inventory</b> or <b>back to the branch team that sent them</b>. HO TRCE confirms the handover and the
     units take that route — into HO reusable stock, or out on a transfer to the branch's own service stock.</p>`:''}
    <p style="margin-top:8px"><b>Reusable material has three destinations.</b> <b>Keep at HO</b> moves it into
     <b>HO service stock</b>, where HO TRCE can issue it to a site directly. The other two send it home — to the
     branch team's own inventory, or to a branch TRCE bench. Each one is a transfer note the receiving side confirms.</p>
    <p style="margin-top:8px"><b>A unit that fails testing comes back here.</b> Closing a ticket with units under
     <b>Failed testing</b> returns them to the faulty bucket — only units that <b>passed</b> go to reusable. From
     faulty they can go onto the bench again, or straight out with <b>Condemn to scrap</b>.</p>
    <p style="margin-top:8px"><b>Faulty material has exactly two routes.</b>
    <b>A — Record repair</b> writes the ticket and settles it in one step: say who worked on it and how it came
    out — repaired, failed testing, condemned, or not repairable at branch. Book fewer units than are on the bench
    and the rest carries forward on an open ticket you can finish later.
    <b>B — Not repairable → HO TRCE</b> sends it straight to the central bench with a transfer note, without a ticket here.
    A ticket settled as <i>not repairable at branch</i> raises that same transfer for you.</p>
    <div class="flowbox" style="margin-top:10px"><span>Received</span><i>→</i><span>Segregation</span><i>→</i><span>Scrap</span><i>·</i><span>Faulty → repair</span><i>·</i><span>Reusable → service stock</span></div></div>
   ${hov.length?`<div class="section-h" style="margin-top:0">Repaired by the bench — ${hov.length} handover(s) to confirm</div>
    <div class="act-strip">${hov.map(h=>`<div class="act late">
      <div class="who"><b>${h.id} · ${esc(h.desc)}</b>
        <small>Repaired by ${esc(h.engineer)} on ${fmtD(h.at)} · ticket ${esc(h.repairRef)}</small>
        <small><b>Headed for ${esc(h.destLabel||'HO TRCE reusable inventory')}</b></small></div>
      <div class="due">${tag('Repaired')}<b style="margin-top:5px">${N(h.qty)} unit(s)</b></div>
      <button class="btn teal sm" onclick="hovReceive('${h.id}')">Confirm receipt into HO stock</button></div>`).join('')}</div>`:''}
   ${inbound.length?`<div class="section-h">Inbound — ${inbound.length} transfer(s) for you</div>
    <div class="act-strip">${inbound.map(x=>{const n=trfNext(x);
      return `<div class="act late"><div class="who"><b>${x.id} · from ${esc(x.fromBranch)}</b>
        <small>${N(x.lines.reduce((a,l)=>a+ +l.qtySent,0))} unit(s) · ${x.lines.length} line(s) · ${esc((x.dispatch||{}).courier||'')} ${esc((x.dispatch||{}).docket||'')}</small>
        <small>${x.lines.slice(0,2).map(l=>esc(l.desc)+' × '+N(l.qtySent)).join(' · ')}${x.lines.length>2?' …':''}</small></div>
      <div class="due">${tag(x.status)}<b style="margin-top:5px">${esc(n.label)}</b></div>
      <button class="btn sm" onclick="receiveForm('${x.id}')">Record receipt</button>
      <button class="btn ghost sm" onclick="openTrf('${x.id}')">Open</button></div>`;}).join('')}</div>`:''}
   <div class="kpis">
    ${loc==='HOTRCE'
      ? kpi('Handovers to confirm',hov.length,N(hov.reduce((a,h)=>a+ +h.qty,0))+' repaired unit(s)','k-'+(hov.length?'red':'teal'),'seeDetail(this)')
      : kpi('Inbound',inbound.length,'Awaiting receipt or verification','k-'+(inbound.length?'red':'teal'),"goTo('transfers')")}
    ${kpi('Scrap inventory',N(sumQty(B('Scrap'))),'Awaiting disposal','k-red',"TAB.trce='Scrap';render()")}
    ${kpi('Faulty inventory',N(sumQty(B('Faulty'))),'Pending repair','k-amber',"TAB.trce='Faulty';render()")}
    ${kpi('Reusable inventory',N(sumQty(B('Reusable'))),'Ready for deployment','k-teal',"TAB.trce='Reusable';render()")}
   </div><div style="height:16px"></div>
   <div class="tabs">${tabs.map(x=>`<button class="${t===x?'on':''}" onclick="TAB.trce='${x}';render()">${x} (${N(sumQty(B(x)))})</button>`).join('')}</div>
   <div class="panel">${stockTable(list,{branch:!br,cond:true,belongs:loc==='HOTRCE',act:r=>bucketActions(loc,t,r),
      empty:{t:'Bucket is empty',s:'Nothing in '+t.toLowerCase()+' at this location.'}})}</div>`;
}
const viewTRCE=()=>trceView('BranchTRCE','Branch TRCE — material segregation and inventory');
const viewHOTRCE=()=>trceView('HOTRCE','HO TRCE — advanced repair and inventory');

function segregateForm(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const pre=s.targetBucket||BUCKET_OF(s.cond);
  const toCheck=(s.cond===CHECK_COND||pre==='Unsegregated');
  dialog('Segregate — '+matDesc(s),
   `${refBar(s,'Reference identifiers')}
   <div class="meta" style="margin-bottom:16px">
    <div><span>Quantity on hand</span><b>${N(s.qty)}</b></div>
    <div><span>Location</span><b>${esc(s.branch)} · ${LOC[s.locType]}</b></div>
    <div><span>Arrived</span><b>${fmtD(s.createdAt)}</b></div>
    <div><span>Condition at collection</span><b>${esc(s.cond)}</b></div>
   </div>
   <div class="hint" style="margin:0 0 14px;${toCheck?'border-left-color:var(--sky)':''}">${toCheck
     ? 'The branch flagged this as <b>Need to Check with TRCE</b> — nothing is pre-filled. Inspect the material and split it across the three buckets.'
     : 'Pre-filled from the condition the branch recorded at collection ('+esc(s.cond)+' → '+esc(pre)+'). Override it if physical inspection says otherwise.'}</div>
   <div class="formsec">Split across the three buckets<span>They must add up to ${N(s.qty)}</span></div>
   <div class="grid g3">
    <div class="fg"><label class="f">Scrap</label>
      <input class="inp" id="sg_s" type="number" min="0" max="${s.qty}" value="${pre==='Scrap'?s.qty:0}" oninput="segTotal(${s.qty},'sg_s')">
      <div class="fieldhint">Beyond economic repair — goes to the scrap register</div></div>
    <div class="fg"><label class="f">Faulty</label>
      <input class="inp" id="sg_f" type="number" min="0" max="${s.qty}" value="${pre==='Faulty'?s.qty:0}" oninput="segTotal(${s.qty},'sg_f')">
      <div class="fieldhint">Repairable — open a bench ticket or push it to HO TRCE</div></div>
    <div class="fg"><label class="f">Reusable</label>
      <input class="inp" id="sg_r" type="number" min="0" max="${s.qty}" value="${pre==='Reusable'?s.qty:0}" oninput="segTotal(${s.qty},'sg_r')">
      <div class="fieldhint">Serviceable as it stands — joins reusable stock</div></div>
   </div>
   <div id="sgSum" class="splitsum"></div>
   <div class="fg"><label class="f">Segregation remarks</label><input class="inp" id="sg_rm"></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn teal" id="sgGo" onclick="saveSegregate('${sid}')">Segregate</button>`);
  segTotal(s.qty);
}
/* the three buckets can never add up to more than what is on hand: the field
   just typed into is pulled back to whatever is still unallocated */
function segTotal(qty,touched){
  const F=['sg_s','sg_f','sg_r'];
  const get=k=>Math.max(0,Math.floor(Number((document.getElementById(k)||{}).value)||0));
  if(touched){
    const others=F.filter(k=>k!==touched).reduce((a,k)=>a+get(k),0);
    const room=Math.max(0,qty-others);
    if(get(touched)>room){const e=document.getElementById(touched); if(e) e.value=room;}
  }
  F.forEach(k=>{const e=document.getElementById(k); if(e&&get(k)<0) e.value=0;});
  const tot=F.reduce((a,k)=>a+get(k),0), left=qty-tot;
  const box=document.getElementById('sgSum'), go=document.getElementById('sgGo');
  if(go) go.disabled=(tot!==qty);
  if(!box) return;
  box.className='splitsum '+(tot===qty?'ok':'short');
  box.innerHTML=tot===qty
    ? `<b>${N(tot)} of ${N(qty)} allocated.</b> Scrap ${N(get('sg_s'))} \u00b7 faulty ${N(get('sg_f'))} \u00b7 reusable ${N(get('sg_r'))}.`
    : `<b>${N(tot)} of ${N(qty)} allocated \u2014 ${N(left)} still to place.</b>
       The three buckets have to account for every unit on hand before you can segregate.`;
}
function saveSegregate(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const a=numv('sg_s'),b=numv('sg_f'),c=numv('sg_r');
  if(a+b+c!==s.qty) return toast('Does not add up','Scrap + faulty + reusable must equal '+N(s.qty)+'.');
  const base=refInherit({cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc,locType:s.locType,branch:s.branch,
    code:s.code||'',serial:s.serial||'',customer:s.customer||'',site:s.site||'',
    status:'Available',srcKind:s.srcKind,srcRef:s.srcRef,createdAt:today()},s);
  if(a) addStock(Object.assign({},base,{qty:a,bucket:'Scrap',cond:'Scrap'}));
  if(b) addStock(Object.assign({},base,{qty:b,bucket:'Faulty',cond:'Repairable'}));
  if(c) addStock(Object.assign({},base,{qty:c,bucket:'Reusable',cond:'Working'}));
  takeStock(sid,s.qty);
  logSys('Segregated '+matDesc(s)+' at '+LOC[s.locType]+', '+s.branch+' — scrap '+a+', faulty '+b+', reusable '+c+'.'+
    (val('sg_rm')?' '+val('sg_rm'):'')+(refLine(s)?' Reference — '+refLine(s)+'.':''));
  save(); closeDlg(); render(); toast('Segregated','Scrap '+a+' · Faulty '+b+' · Reusable '+c);
}

/* ============================================================
   MODULES 8 & 9 — REPAIR MANAGEMENT AND HO REPAIR LOOP
   ============================================================ */
function hovReceive(id){
  const h=HOVS().find(x=>x.id===id); if(!h) return;
  dialog('Confirm handover — '+h.id,`
   <div class="meta" style="margin-bottom:14px">
    <div><span>Material</span><b>${esc(h.desc)}</b></div>
    <div><span>Quantity</span><b>${N(h.qty)}</b></div>
    <div><span>Repaired by</span><b>${esc(h.engineer)}</b></div>
    <div><span>Ticket</span><b>${esc(h.repairRef)}</b></div>
    <div><span>Handed over</span><b>${fmtD(h.at)}</b></div>
   </div>
   <div class="grid g2">
    <div class="fg"><label class="f">Received by</label><input class="inp" id="hv_by" value="${esc(ME.name)}"></div>
    <div class="fg"><label class="f">Received on</label><input class="inp" id="hv_dt" type="date" value="${today()}"></div>
   </div>
   <div class="fg"><label class="f">Remarks</label><input class="inp" id="hv_rm"></div>
   <div class="fg"><label class="f">Where these units go</label>
    <select class="inp" id="hv_dest">
      <option value="HO"${h.returnTo?'':' selected'}>HO TRCE reusable inventory</option>
      ${BRANCHES.map(b=>`<option value="${esc(b)}"${h.returnTo===b?' selected':''}>Back to ${esc(b)} — branch team inventory</option>`).join('')}
    </select>
    <div class="fieldhint">Set on the repair ticket as <b>${esc(h.destLabel||'HO TRCE reusable inventory')}</b>; change it here if the call has moved on.</div></div>
   <div class="hint">Confirming moves these units out of the engineer's hands. Kept at HO they join <b>HO reusable stock</b>.
    Sent to a branch they go out on an <b>HO TRCE → branch team inventory</b> transfer, which that branch receives and
    is received like any other, landing in their service stock ready to issue.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn red" onclick="hovReject('${id}')">Send back to the bench</button>
    <button class="btn teal" onclick="hovConfirm('${id}')">Confirm handover</button>`);
}
function hovConfirm(id){
  const h=HOVS().find(x=>x.id===id); if(!h) return;
  const pick=val('hv_dest')||(h.returnTo||'HO');
  const toBranch=pick==='HO'?'':pick;
  const st=DB.stock.find(x=>x.id===h.stockId);
  if(st) takeStock(st.id,h.qty);
  h.status='Received'; h.receivedBy=ME.id; h.receiver=val('hv_by'); h.receivedAt=val('hv_dt')||today(); h.rmk=val('hv_rm');
  h.returnTo=toBranch; h.destLabel=toBranch?toBranch+' — branch team inventory':'HO TRCE reusable inventory';
  const r=DB.repairs.find(x=>x.id===h.repairRef);
  let t=null;
  if(toBranch){
    /* straight out to the branch team that sent it in — they receive and confirm
       it like any other transfer, and it lands in their service stock */
    t=sendRepairedToBranch(h,toBranch);
    h.transferRef=t.id;
    if(r) r.log.push({t:stamp(),by:ME.id,txt:'Handover '+h.id+' confirmed — '+N(h.qty)+
      ' unit(s) despatched to '+toBranch+' on '+t.id+'.'});
    logSys('HO TRCE confirmed handover '+h.id+' — '+N(h.qty)+' × '+h.desc+' from '+h.engineer+
      ' sent back to '+toBranch+' on '+t.id+'.');
  } else {
    addStock(refInherit({cat:h.cat,cap:h.cap,ah:h.ah,make:h.make,vdc:h.vdc,qty:h.qty,cond:'Working',bucket:'Reusable',
      locType:'HOTRCE',branch:'Head Office',status:'Available',srcKind:'Repair',srcRef:h.repairRef,
      originBranch:homeOf(h),createdAt:today()},h));
    if(r) r.log.push({t:stamp(),by:ME.id,txt:'Handover '+h.id+' confirmed — '+N(h.qty)+' unit(s) into HO reusable stock.'});
    logSys('HO TRCE confirmed handover '+h.id+' — '+N(h.qty)+' × '+h.desc+' from '+h.engineer+' into HO reusable stock.');
  }
  save(); closeDlg();
  if(t) openTrf(t.id); else render();
  toast('Handover confirmed',toBranch
    ? N(h.qty)+' unit(s) on their way to '+toBranch+' on '+t.id+' — the branch receives and confirms them.'
    : N(h.qty)+' unit(s) now in HO reusable stock — return them to a branch when ready.');
}
/* HO TRCE → the branch team's own service stock, raised from a confirmed handover */
function sendRepairedToBranch(h,branch){
  const line=refInherit({id:uid('TL'),stockId:h.stockId||'',desc:h.desc,cat:h.cat,cap:h.cap,ah:h.ah,make:h.make,
    vdc:h.vdc,cond:'Working',bucket:'Reusable',qtySent:h.qty,qtyRecd:null,qtyGood:null,qtyDamaged:null,
    customer:h.customer||'',site:h.site||'',serial:h.serial||'',originBranch:branch,
    provRef:h.provRef||h.repairRef||''},h);
  const t={id:'TRF-'+YR()+'-'+nextNo('trf',5),type:'H2B',fromLoc:'HOTRCE',toLoc:'BranchService',
    fromBranch:'Head Office',toBranch:branch,status:'In Transit',createdBy:ME.id,createdAt:today(),
    lines:[line],provRefs:[line.provRef].filter(Boolean),refs:refRoll([line]),
    dispatch:{date:today(),note:h.id,courier:'Own vehicle',docket:'',packages:1,weight:'',
      remarks:'Repaired at HO TRCE under ticket '+h.repairRef+'.',
      by:ME.id,photos:[]},
    receipt:null,verify:null,repairRef:h.repairRef,handoverRef:h.id,
    log:[{t:stamp(),by:ME.id,txt:'Repaired at HO TRCE and returned to '+branch+
      ' — handover '+h.id+', ticket '+h.repairRef+'.'}]};
  DB.transfers.unshift(t);
  notify(USERS.filter(u=>u.branch===branch).map(u=>u.email).join(', '),
    '[TRCE] '+t.id+' — '+N(h.qty)+' repaired unit(s) coming back to you',
    N(h.qty)+' × '+h.desc+' repaired at HO TRCE under '+h.repairRef+'. Receive and confirm to take them into service stock.'+
    (refLine(h)?' Reference — '+refLine(h)+'.':''));
  return t;
}
function hovReject(id){
  const h=HOVS().find(x=>x.id===id); if(!h) return;
  h.status='Returned to bench'; h.receivedBy=ME.id; h.receivedAt=today(); h.rmk=val('hv_rm');
  const r=DB.repairs.find(x=>x.id===h.repairRef);
  if(r){ r.status='Under Repair'; r.repairedQty=Math.max(0,(r.repairedQty||0)-h.qty); r.closedAt='';
    r.log.push({t:stamp(),by:ME.id,txt:'Handover '+h.id+' rejected by HO TRCE — '+N(h.qty)+' unit(s) back on the bench. '+(val('hv_rm')||'')}); }
  const st=DB.stock.find(x=>x.id===h.stockId);
  if(st){ takeStock(st.id,h.qty);
    addStock({cat:h.cat,cap:h.cap,ah:h.ah,make:h.make,vdc:h.vdc,qty:h.qty,cond:'Repairable',bucket:'Faulty',
      locType:'HOTRCE',branch:'Head Office',status:'Available',srcKind:'Repair',srcRef:h.repairRef,createdAt:today()}); }
  save(); closeDlg(); render();
  toast('Sent back to the bench',N(h.qty)+' unit(s) returned to faulty for rework.');
}

/* ---------- the outcome table, shared by the direct form and by an update
   to a ticket that was left open ---------- */
function repOutcomeTable(r,open,atHO,home){
  return `
   <div class="section-h">How it came out</div>
   <div class="picker"><table>
    <thead><tr><th>Outcome</th><th>Goes to</th><th class="num">Quantity</th></tr></thead>
    <tbody>
     <tr><td><b>Repaired — passed testing</b><small>Tested good and serviceable</small></td>
       <td>${atHO?`<select class="inline-edit" id="ro_dest" style="width:auto;min-width:210px">
           <option value="HO">HO TRCE reusable inventory</option>
           ${home?`<option value="${esc(home)}">Back to ${esc(home)} — branch team inventory</option>`:''}
           ${BRANCHES.filter(b=>b!==home).map(b=>`<option value="${esc(b)}">Back to ${esc(b)} — branch team inventory</option>`).join('')}
         </select><small>Confirmed on handover, then routed</small>`
        :`${bkt('Reusable')}<small>${esc(r.branch)} · ${LOC[r.loc]}</small>`}</td>
       <td class="num"><input class="inline-edit" type="number" min="0" max="${open}" id="ro_rep" value="0" oninput="repTotal(${open})"></td></tr>
     <tr><td><b>Failed testing</b><small>Repair attempted, unit did not pass</small></td>
       <td>${bkt('Faulty')}<small>${LOC[r.loc]} — back in faulty stock</small></td>
       <td class="num"><input class="inline-edit" type="number" min="0" max="${open}" id="ro_fail" value="0" oninput="repTotal(${open})"></td></tr>
     <tr><td><b>Beyond repair</b><small>Condemned on the bench</small></td><td>${bkt('Scrap')}<small>disposal</small></td>
       <td class="num"><input class="inline-edit" type="number" min="0" max="${open}" id="ro_scr" value="0" oninput="repTotal(${open})"></td></tr>
     ${atHO?'':`<tr><td><b>Not repairable at branch</b><small>Beyond this bench, not beyond repair</small></td>
       <td><span class="cls cls-faulty">HO TRCE</span><small>transfer raised</small></td>
       <td class="num"><input class="inline-edit" type="number" min="0" max="${open}" id="ro_ho" value="0" oninput="repTotal(${open})"></td></tr>`}
     <tr><td><b>Still on the bench</b><small>Carried forward on this ticket</small></td><td><span class="cls cls-faulty">Stays open</span></td>
       <td class="num" id="ro_bal">0</td></tr>
    </tbody></table></div>
   <div id="ro_msg" style="margin-top:8px;font-size:12.5px;color:var(--muted)"></div>
   <div class="fieldhint" style="margin-top:6px">A unit that <b>failed testing</b> is not repaired: it returns to
    <b>faulty stock</b> at this location, where it can go back on the bench or be condemned to scrap. Only a unit
    that <b>passed</b> joins reusable stock.</div>

   <div id="hoBox" style="display:none;margin-top:12px">
    <div class="grid g3">
     <div class="fg"><label class="f">Courier</label><select class="inp" id="rh_c">${opts(COURIERS)}</select></div>
     <div class="fg"><label class="f">Docket number</label><input class="inp" id="rh_d"></div>
     <div class="fg"><label class="f">Branch verdict</label><input class="inp" id="rh_v" placeholder="Why the branch cannot finish it"></div>
    </div></div>`;
}

/* ---------- faulty stock straight to a settled ticket ---------- */
function repairForm(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const atHO=s.locType==='HOTRCE';
  const names=atHO?CENTRAL_ENGINEERS
    :USERS.filter(u=>u.role==='BranchTRCE'&&u.branch===s.branch).map(u=>u.name).concat(['Other bench technician']);
  /* who is already carrying work — the one thing the old assignment table
     showed that this form did not. The value stays the bare name. */
  const engOpts=names.map(n=>{const open=DB.repairs.filter(r=>r.engineer===n&&r.status!=='Closed').length;
    return `<option value="${esc(n)}">${esc(n)}${open?' — '+N(open)+' open':''}</option>`;}).join('');
  const home=s.originBranch||(s.branch!=='Head Office'?s.branch:'');
  const shim={branch:s.branch,loc:s.locType,cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc};
  dialog('Record repair — '+matDesc(s),
   `${refBar(s,'Reference identifiers')}
   <div class="meta" style="margin-bottom:14px">
    <div><span>Material</span><b>${esc(matDesc(s))}</b></div>
    <div><span>In the faulty bucket</span><b>${N(s.qty)}</b></div>
    <div><span>Bench</span><b>${esc(s.branch)} · ${LOC[s.locType]}</b></div>
   </div>
   <div class="hint" style="margin:0 0 14px">Say what the bench did and how it came out. The ticket is written and
    closed in one go — there is nothing to come back to. If you are only part way through, book the units you have
    finished and the rest stays on the bench as an open ticket.</div>
   <div class="grid g4">
    <div class="fg"><label class="f req">Units worked on</label>
      <input class="inp" id="rp_q" type="number" min="1" max="${s.qty}" value="${s.qty}" oninput="repDirectQty(${s.qty})"></div>
    <div class="fg"><label class="f req">Engineer</label><select class="inp" id="rp_e">${engOpts}</select></div>
    <div class="fg"><label class="f">Reported fault</label><input class="inp" id="rp_f" placeholder="Inverter card fault, cells sulphated…"></div>
    <div class="fg"><label class="f">Repair cost (₹)</label><input class="inp" id="rr_c" type="number" min="0" value="0"></div>
   </div>
   ${repOutcomeTable(shim,s.qty,atHO,home)}
   <div class="fg" style="margin-top:12px"><label class="f">Repair remarks</label><input class="inp" id="rr_r" placeholder="What was done, and anything the next person needs to know"></div>
   <label class="f" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="rr_scrapReq" checked style="width:auto">
     Raise a scrap pickup request for the condemned quantity</label>
   <div class="fieldhint">${atHO?'HO TRCE arranges the pickup on the scrap register.'
     :'The scrap register sits with the branch team — they arrange the pickup and finance closes it.'}</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn teal" onclick="saveRepair('${sid}')">Record repair</button>`, true);
  repTotal(s.qty);
}
/* the quantity drives the outcome ceiling, so it is re-applied as it changes */
function repDirectQty(maxQ){
  const e=document.getElementById('rp_q'); if(!e) return;
  let q=Math.max(1,Math.min(maxQ,Number(e.value)||1));
  if(Number(e.value)>maxQ) e.value=String(q);
  ['ro_rep','ro_fail','ro_scr','ro_ho'].forEach(k=>{
    const i=document.getElementById(k); if(!i) return;
    i.max=q; if(Number(i.value||0)>q) i.value=String(q);
  });
  repTotal(q);
}

function saveRepair(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const q=Math.max(1,Math.min(numv('rp_q')||1,s.qty));
  const rep=Math.max(0,numv('ro_rep')), scr=Math.max(0,numv('ro_scr')),
        hoq=Math.max(0,numv('ro_ho')), fail=Math.max(0,numv('ro_fail'));
  if(rep+scr+hoq+fail>q) return toast('Too many units','Only '+N(q)+' unit(s) are on the bench.');
  if(!rep&&!scr&&!hoq&&!fail)
    return toast('Nothing recorded','Book the units across the outcomes — repaired, failed, condemned or sent to HO.');
  if(fail&&!val('rr_r').trim()) return toast('Say what failed',
    'A unit that failed testing needs a repair remark — it goes back into faulty stock for another attempt or for scrapping.');
  if(hoq&&!val('rh_v')) return toast('Verdict needed','Say why the branch cannot finish it before sending to HO.');

  const r=refInherit({id:'RPR-'+YR()+'-'+nextNo('rep',4),loc:s.locType,branch:s.branch,
    provRef:s.srcRef||'',customer:s.customer||'',site:s.site||'',serial:s.serial||'',originBranch:s.originBranch||'',
    cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc,qty:q,status:'Under Repair',
    failure:val('rp_f'),engineer:val('rp_e'),openedAt:today(),startedAt:today(),
    remarks:val('rr_r'),test:'',cost:0,by:ME.id,repairedQty:0,failedQty:0,scrapQty:0,hoQty:0,
    log:[{t:stamp(),by:ME.id,txt:'Ticket opened and worked in one step — '+N(q)+' unit(s) with '+val('rp_e')+'.'}]},s);
  takeStock(sid,q);
  DB.repairs.unshift(r);
  /* the settling is the same code path a ticket left open goes through */
  saveAdvance(r.id);
}

/* ---------- B: straight to HO without a ticket ---------- */
/* a unit that failed on the bench sits in faulty stock; this writes it off
   without opening another ticket for it */
function condemnForm(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const atHO=s.locType==='HOTRCE';
  dialog('Condemn to scrap — '+matDesc(s),
   `${refBar(s,'Reference identifiers')}
   <div class="meta" style="margin-bottom:14px">
    <div><span>Material</span><b>${esc(matDesc(s))}</b></div>
    <div><span>In the faulty bucket</span><b>${N(s.qty)}</b></div>
    <div><span>Location</span><b>${esc(s.branch)} · ${LOC[s.locType]}</b></div>
    ${s.failedFrom?`<div><span>Failed on</span><b>${esc(s.failedFrom)}</b></div>`:''}
   </div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Quantity</label><input class="inp" id="cd_q" type="number" min="1" max="${s.qty}" value="${s.qty}"></div>
    <div class="fg"><label class="f">Date</label><input class="inp" id="cd_d" type="date" value="${today()}"></div>
   </div>
   <div class="fg"><label class="f req">Why it is beyond repair</label>
    <input class="inp" id="cd_r" placeholder="e.g. failed testing twice, cell stack not holding charge">
    <div class="fieldhint">Goes on the scrap record and into the audit trail</div></div>
   ${atHO?`<label class="f" style="display:flex;gap:9px;align-items:center;margin-top:4px">
     <input type="checkbox" id="cd_req" checked style="width:auto"> Raise a scrap pickup request straight away</label>
    <div class="fieldhint">HO TRCE arranges the pickup on the scrap register.</div>`
    :`<div class="hint">It moves into the <b>Scrap</b> bucket here. Send it on with
      <b>Scrap → branch scrap stock</b>, and the branch team arranges the pickup.</div>`}`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn red" onclick="saveCondemn('${sid}')">Condemn to scrap</button>`);
}
function saveCondemn(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const q=Math.min(numv('cd_q')||0,s.qty), why=val('cd_r').trim();
  if(q<1) return toast('Quantity needed','Enter how many units are beyond repair.');
  if(!why) return toast('Reason needed','Say why the material is beyond repair.');
  takeStock(s.id,q);
  const st=addStock(refInherit({cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc,qty:q,cond:'Scrap',bucket:'Scrap',
    locType:s.locType,branch:s.branch,status:'Available',code:s.code||'',serial:s.serial||'',
    customer:s.customer||'',site:s.site||'',originBranch:s.originBranch||'',
    srcKind:'Condemned',srcRef:s.srcRef||'',condemnedFrom:s.failedFrom||'',createdAt:val('cd_d')||today()},s));
  let extra='';
  if(s.locType==='HOTRCE'&&(document.getElementById('cd_req')||{}).checked){
    const sc=refInherit({id:'SCR-'+YR()+'-'+nextNo('scr',4),branch:s.branch,status:'Pickup Requested',
      lines:[refInherit({desc:matDesc(s),qty:q,cat:s.cat,srcRef:s.srcRef||''},s)],
      vendor:'',pickupDate:'',weight:'',certificate:'',invoice:'',customer:s.customer||'',site:s.site||'',
      value:0,payment:'Unpaid',raisedBy:ME.id,raisedAt:today(),remarks:why,
      log:[{t:stamp(),by:ME.id,txt:'Raised on condemning '+N(q)+' unit(s) at HO TRCE. '+why}]},s);
    DB.scraps.unshift(sc); st.scrapRef=sc.id; extra=' Pickup '+sc.id+' raised.';
  }
  logSys('Condemned '+N(q)+' × '+matDesc(s)+' at '+LOC[s.locType]+', '+s.branch+' — '+why+
    (s.failedFrom?' Failed on '+s.failedFrom+'.':'')+(refLine(s)?' Reference — '+refLine(s)+'.':''));
  save(); closeDlg(); render();
  toast('Condemned',N(q)+' unit(s) moved to scrap.'+extra);
}
function toHOForm(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  dialog('Not repairable at branch — send to HO TRCE',`
   <div class="meta" style="margin-bottom:14px">
    <div><span>Material</span><b>${esc(matDesc(s))}</b></div>
    <div><span>In the faulty bucket</span><b>${N(s.qty)}</b></div>
    <div><span>From</span><b>${esc(s.branch)} · Branch TRCE</b></div>
   </div>
   <div class="grid g3">
    <div class="fg"><label class="f">Quantity</label><input class="inp" id="ho_q" type="number" min="1" max="${s.qty}" value="${s.qty}"></div>
    <div class="fg"><label class="f">Courier</label><select class="inp" id="ho_c">${opts(COURIERS)}</select></div>
    <div class="fg"><label class="f">Docket number</label><input class="inp" id="ho_d"></div>
   </div>
   <div class="fg"><label class="f">Branch verdict — why the branch cannot repair it</label><input class="inp" id="ho_v" placeholder="Card not available, specialist calibration needed…"></div>
   <div class="hint">This raises a Branch TRCE → HO TRCE transfer note. HO records receipt, then runs the
    same repair flow you would — <b>Record repair</b> on the central bench. When it settles, HO chooses
    whether the repaired units stay in <b>HO TRCE reusable inventory</b> or come straight back to <b>${esc(s.branch)}</b> as
    branch team inventory — arriving on a transfer you receive and verify like any other.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn red" onclick="saveToHO('${sid}')">Send to HO TRCE</button>`);
}
function saveToHO(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const q=Math.min(numv('ho_q')||1,s.qty);
  if(!val('ho_v')) return toast('Verdict needed','Say why the branch cannot repair it — HO works from that note.');
  const t=sendFaultyToHO(s,q,{courier:val('ho_c'),docket:val('ho_d'),verdict:val('ho_v'),ref:''});
  save(); closeDlg(); openTrf(t.id);
  toast('Sent to HO TRCE',t.id+' · '+N(q)+' unit(s) in transit.');
}
/* one place that builds the branch → HO transfer, used by the button and by a ticket outcome */
function sendFaultyToHO(src,qty,o){
  const t={id:'TRF-'+YR()+'-'+nextNo('trf',5),type:'T2H',fromLoc:'BranchTRCE',toLoc:'HOTRCE',
    fromBranch:src.branch,toBranch:'Head Office',status:'In Transit',createdBy:ME.id,createdAt:today(),
    lines:[refInherit({id:uid('TL'),stockId:src.id||'',desc:matDesc(src),cat:src.cat,cap:src.cap,ah:src.ah,make:src.make,
      vdc:src.vdc,cond:src.cond||'Repairable',bucket:'Faulty',qtySent:qty,qtyRecd:null,qtyGood:null,qtyDamaged:null,
      customer:src.customer||'',site:src.site||'',serial:src.serial||'',
      provRef:src.srcRef||src.provRef||''},src)],
    provRefs:[src.srcRef||src.provRef||''].filter(Boolean),refs:refRoll([src]),
    dispatch:{date:today(),note:o.ref||'',courier:o.courier||'Own vehicle',docket:o.docket||'',packages:1,weight:'',
      remarks:o.verdict||'',by:ME.id,photos:[]},
    receipt:null,verify:null,branchVerdict:o.verdict||'',
    log:[{t:stamp(),by:ME.id,txt:'Not repairable at branch — sent to HO TRCE via '+(o.courier||'Own vehicle')+
      ' '+(o.docket||'')+'. Verdict: '+(o.verdict||'—')}]};
  if(src.id) takeStock(src.id,qty);
  DB.transfers.unshift(t);
  notify(USERS.filter(u=>u.role==='HOTRCE').map(u=>u.email).join(', '),
    '[TRCE] Not repairable at '+src.branch+' — '+t.id+' coming to HO',
    N(qty)+' × '+matDesc(src)+'. Branch verdict: '+(o.verdict||'—'));
  return t;
}

function viewRepair(){
  const list=DB.repairs.filter(repScope).filter(r=>(!FILTER.s||r.status===FILTER.s)&&(!FILTER.e||r.engineer===FILTER.e));
  const q=k=>list.filter(r=>r.status===k).reduce((a,r)=>a+ +r.qty,0);
  return `<div class="banner"><b>Repair lifecycle</b>
    <p>Awaiting repair → under repair → testing → closed. A ticket closes on three outcomes, in any mix:
    <b>repaired</b> back into reusable stock, <b>beyond repair</b> into the scrap register, and
    <b>not repairable at branch</b>, which raises the Branch TRCE → HO TRCE transfer automatically and links it to this ticket.</p>
    <div class="flowbox" style="margin-top:10px">${REP_STAGES.map((s,i)=>`<span>${s}</span>${i<REP_STAGES.length-1?'<i>→</i>':''}`).join('')}</div></div>
   <div class="kpis">
    ${kpi('Open tickets',list.filter(r=>!['Reusable','Closed'].includes(r.status)).length,'Not yet settled',null,"FILTER.s='';render()")}
    ${kpi('Awaiting repair',N(q('Awaiting Repair')),'On the bench, not started','k-amber',"FILTER.s='Awaiting Repair';render()")}
    ${kpi('Under repair / tested',N(q('Under Repair')+q('Testing Done')),'Work in progress','k-sky',"FILTER.s='Under Repair';render()")}
    ${kpi('Settled',N(list.reduce((a,r)=>a+(r.repairedQty||0),0))+' / '+N(list.reduce((a,r)=>a+(r.scrapQty||0),0))+' / '+N(list.reduce((a,r)=>a+(r.hoQty||0),0)),'Repaired / condemned / to HO','k-teal',"goTo('reports','rep','rep')")}
   </div>
   <div class="toolbar" style="margin-top:16px">
    <select class="inp" onchange="FILTER.s=this.value;render()"><option value="">All statuses</option>${REP_STAGES.concat(['Closed']).map(s=>`<option ${FILTER.s===s?'selected':''}>${s}</option>`).join('')}</select>
    <select class="inp" onchange="FILTER.e=this.value;render()"><option value="">All engineers</option>${[...new Set(DB.repairs.filter(repScope).map(r=>r.engineer))].map(e=>`<option ${FILTER.e===e?'selected':''}>${esc(e)}</option>`).join('')}</select>
    <button class="btn ghost sm" onclick="FILTER={};render()">Clear</button><span style="flex:1"></span>
    <button class="btn ghost sm" onclick="exportRepairs()">Export CSV</button></div>
   ${(['HOTRCE','Admin'].includes(ME.role)&&HOVS().length)?`<div class="section-h">Bench handovers to HO stock</div>
    <div class="panel" style="margin-bottom:16px"><div class="tbl-scroll"><table>
     <thead><tr><th>Handover</th><th>Reference identifiers</th><th>Material</th><th class="num">Qty</th><th>Engineer</th>
     <th>Destination</th><th>Handed over</th><th>Received</th><th>Status</th><th></th></tr></thead>
     <tbody>${HOVS().map(h=>`<tr><td><b>${h.id}</b><small>${esc(h.repairRef)}</small></td>
       <td>${refMini(h,true)}</td>
       <td>${esc(h.desc)}</td><td class="num">${N(h.qty)}</td><td><small>${esc(h.engineer)}</small></td>
       <td><small>${esc(h.destLabel||'HO TRCE reusable inventory')}</small>${h.transferRef?`<small class="mono">${esc(h.transferRef)}</small>`:''}</td>
       <td class="mono">${fmtD(h.at)}</td>
       <td class="mono">${h.receivedAt?fmtD(h.receivedAt):'—'}</td>
       <td>${tag(h.status==='Pending'?'Repaired':h.status==='Received'?'Closed':'Audit Rejected')} ${esc(h.status)}</td>
       <td>${h.status==='Pending'?`<button class="btn teal sm" onclick="hovReceive('${h.id}')">Confirm</button>`:''}</td></tr>`).join('')}
     </tbody></table></div></div>`:''}
   ${list.length?`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Ticket</th><th>Reference identifiers</th><th>Material</th><th>Location</th><th class="num">Qty</th><th>Outcome split</th>
     <th>Failure</th><th>Engineer</th><th class="num">TAT</th><th class="num">Cost</th><th>Status</th><th></th></tr></thead>
     <tbody>${list.map(r=>`<tr><td class="idcell"><b>${r.id}</b><small>${fmtD(r.openedAt)}</small>${r.provRef?`<small class="mono">${esc(r.provRef)}</small>`:''}</td>
       <td>${refMini(r,true)}</td>
       <td><b>${esc(matDesc(r))}</b>${r.customer?`<small>${esc(r.customer)}</small>`:''}</td><td>${esc(r.branch)}<small>${LOC[r.loc]}</small></td>
       <td class="num">${N(r.qty)}</td>
       <td>${(()=>{const o=[];const b=(+r.qty)-repDone(r);
         if(r.repairedQty) o.push(`<div class="rcpt">${bkt('Reusable')}<b>${N(r.repairedQty)}</b></div>`);
         if(r.scrapQty) o.push(`<div class="rcpt">${bkt('Scrap')}<b>${N(r.scrapQty)}</b></div>`);
         if(r.hoQty) o.push(`<div class="rcpt"><span class="cls cls-faulty">HO TRCE</span><b>${N(r.hoQty)}</b>${r.hoTransfer?`<small>${esc(r.hoTransfer)}</small>`:''}</div>`);
         if(b>0) o.push(`<div class="rcpt"><span class="cls cls-faulty">On bench</span><b>${N(b)}</b></div>`);
         return o.join('')||'—';})()}</td>
       <td><small>${esc(r.failure||'—')}</small></td>
       <td><small><b>${esc(r.engineer)}</b>${r.loc==='HOTRCE'?'<br><span style="color:var(--muted)">central bench</span>':''}</small></td>
       <td class="num">${days(r.openedAt,r.closedAt)} d</td><td class="num">${r.cost?INR(r.cost):'—'}</td>
       <td>${tag(r.status)}</td>
       <td>${['Reusable','Closed'].includes(r.status)?'<small style="color:var(--muted)">closed</small>'
         :`<button class="btn ${r.status==='Awaiting Repair'?'':'ghost '}sm" onclick="advanceRepair('${r.id}')">${r.status==='Awaiting Repair'?'Start repair':'Update'}</button>`}</td></tr>`).join('')}
     </tbody></table></div></div>`:`<div class="panel">${emptyBox('No repair tickets','Open one from the faulty bucket in TRCE.')}</div>`}`;
}
function advanceRepair(id){
  const r=DB.repairs.find(x=>x.id===id); if(!r) return;
  const done=repDone(r), open=(+r.qty)-done;
  const atHO=r.loc==='HOTRCE';
  const home=homeOf(r);
  dialog('Repair — '+r.id,`
   <div class="meta" style="margin-bottom:14px">
    <div><span>Material</span><b>${esc(matDesc(r))}</b></div>
    <div><span>On the ticket</span><b>${N(r.qty)}</b></div>
    <div><span>Still open</span><b style="color:${open?'var(--amber)':'var(--teal)'}">${N(open)}</b></div>
    <div><span>Engineer</span><b>${esc(r.engineer)}</b></div>
    <div><span>Stage</span><b>${esc(r.status)}</b></div>
    <div><span>TAT so far</span><b>${days(r.openedAt,r.closedAt)} days</b></div>
   </div>
   ${done?`<div class="hint" style="margin:0 0 14px">Already settled — ${[
      r.repairedQty?'<b>'+N(r.repairedQty)+'</b> passed and repaired':'',
      r.failedQty?'<b>'+N(r.failedQty)+'</b> failed testing, back in faulty stock':'',
      r.scrapQty?'<b>'+N(r.scrapQty)+'</b> condemned':'',
      r.hoQty?'<b>'+N(r.hoQty)+'</b> sent to HO':''].filter(Boolean).join(', ')}.</div>`:''}

   <div class="section-h" style="margin-top:0">Stage</div>
   <div class="grid g2">
    <div class="fg"><label class="f">Move the bench stage to</label><select class="inp" id="rr_s">${opts(['Awaiting Repair','Under Repair','Testing Done'],r.status==='Awaiting Repair'?'Under Repair':r.status)}</select>
      <div class="fieldhint">Where the ticket sits on the bench. The outcome below is what closes it.</div></div>
    <div class="fg"><label class="f">Repair cost so far (₹)</label><input class="inp" id="rr_c" type="number" min="0" value="${r.cost||0}"></div>
   </div>

   ${repOutcomeTable(r,open,atHO,home)}
   <div class="fg" style="margin-top:12px"><label class="f">Repair remarks</label><input class="inp" id="rr_r" value="${esc(r.remarks||'')}"></div>
   <label class="f" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="rr_scrapReq" checked style="width:auto">
     Raise a scrap pickup request for the condemned quantity</label>
   <div class="fieldhint">${atHO?'HO TRCE arranges the pickup on the scrap register.'
     :'The scrap register sits with the branch team \u2014 they arrange the pickup and finance closes it.'}</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn teal" onclick="saveAdvance('${id}')">Save</button>`);
  repTotal(open);
}
function repTotal(open){
  const g=k=>Math.max(0,Number((document.getElementById(k)||{}).value)||0);
  const a=g('ro_rep'), b=g('ro_scr'), c=g('ro_ho'), f=g('ro_fail');
  const bal=open-a-b-c-f;
  const e=document.getElementById('ro_bal'); if(e) e.textContent=N(Math.max(0,bal));
  const box=document.getElementById('hoBox'); if(box) box.style.display=c?'':'none';
  const m=document.getElementById('ro_msg'); if(!m) return;
  const parts=[];
  if(a) parts.push(N(a)+' passed, to reusable');
  if(f) parts.push(N(f)+' failed, back to faulty');
  if(b) parts.push(N(b)+' condemned');
  if(c) parts.push(N(c)+' to HO TRCE');
  m.innerHTML = bal<0?`<span style="color:var(--red)">That is ${N(-bal)} more than the ${N(open)} still open.</span>`
    : (!a&&!b&&!c&&!f)?'Book the '+N(open)+' open unit(s) across the outcomes above. Leaving them at nil saves the stage and the cost only.'
    : bal===0?`<span style="color:var(--teal)">Ticket closes — ${parts.join(', ')}.</span>`
    : `<span style="color:var(--amber)">${parts.join(', ')} · ${N(bal)} stay on the bench.</span>`;
}
function saveAdvance(id){
  const r=DB.repairs.find(x=>x.id===id); if(!r) return;
  const done=repDone(r), open=(+r.qty)-done;
  const rep=Math.max(0,numv('ro_rep')), scr=Math.max(0,numv('ro_scr')),
        hoq=Math.max(0,numv('ro_ho')), fail=Math.max(0,numv('ro_fail'));
  if(rep+scr+hoq+fail>open) return toast('Too many units','Only '+N(open)+' unit(s) are still open on this ticket.');
  if(fail&&!val('rr_r').trim()) return toast('Say what failed',
    'A unit that failed testing needs a repair remark — it goes back into faulty stock for another attempt or for scrapping.');
  if(hoq&&!val('rh_v')) return toast('Verdict needed','Say why the branch cannot finish it before sending to HO.');
  r.cost=numv('rr_c'); r.remarks=val('rr_r');
  const base=refInherit({cat:r.cat,cap:r.cap,ah:r.ah,make:r.make,vdc:r.vdc,locType:r.loc,branch:r.branch,
    customer:r.customer||'',site:r.site||'',serial:r.serial||'',
    status:'Available',srcKind:'Repair',srcRef:r.provRef||r.id,createdAt:today()},r);
  const msg=[];
  if(rep){ r.repairedQty=(r.repairedQty||0)+rep;
    if(r.loc==='HOTRCE'){
      /* at the central bench a repaired unit is still with the engineer until HO TRCE
         confirms the handover — only then does it join HO reusable stock */
      const dest=val('ro_dest')||'HO';
      const retTo=dest==='HO'?'':dest;
      const st=addStock(Object.assign({},base,{qty:rep,bucket:'Repaired',cond:'Working',heldBy:r.engineer,returnTo:retTo}));
      if(!DB.seq.hov) DB.seq.hov=1;
      const h=refInherit({id:'HOV-'+YR()+'-'+nextNo('hov',4),
        loc:'HOTRCE',branch:r.branch,stockId:st.id,repairRef:r.id,desc:matDesc(r),cat:r.cat,cap:r.cap,ah:r.ah,
        make:r.make,vdc:r.vdc,qty:rep,engineer:r.engineer,status:'Pending',by:ME.id,at:today(),
        remarks:val('rr_r'),returnTo:retTo,
        destLabel:retTo?retTo+' — branch team inventory':'HO TRCE reusable inventory'},r);
      HOVS().unshift(h);
      notify(USERS.filter(u=>u.role==='HOTRCE').map(u=>u.email).join(', '),
        '[TRCE] '+N(rep)+' repaired unit(s) handed over by '+r.engineer,
        h.id+' · '+matDesc(r)+'. Confirm receipt to send them to '+h.destLabel+'.');
      msg.push(N(rep)+' repaired, handed over on '+h.id+' for '+h.destLabel);
    } else {
      addStock(Object.assign({},base,{qty:rep,bucket:'Reusable',cond:'Working'}));
      msg.push(N(rep)+' repaired to reusable');
    } }
  if(scr){ r.scrapQty=(r.scrapQty||0)+scr;
    if((document.getElementById('rr_scrapReq')||{}).checked){
      const sc=refInherit({id:'SCR-'+YR()+'-'+nextNo('scr',4),branch:r.branch,status:'Pickup Requested',
        lines:[refInherit({desc:matDesc(r),qty:scr,cat:r.cat},r)],vendor:'',pickupDate:'',weight:'',certificate:'',invoice:'',
        value:0,payment:'Unpaid',raisedBy:ME.id,raisedAt:today(),remarks:'Condemned during repair '+r.id,
        log:[{t:stamp(),by:ME.id,txt:'Raised automatically from repair '+r.id+'.'}]},r);
      DB.scraps.unshift(sc); msg.push(N(scr)+' condemned, pickup '+sc.id);
    } else { addStock(Object.assign({},base,{qty:scr,bucket:'Scrap',cond:'Scrap'})); msg.push(N(scr)+' condemned to scrap'); } }
  if(fail){ r.failedQty=(r.failedQty||0)+fail;
    /* it was worked on and did not pass, so it goes back into faulty stock at
       this bench — ready for another ticket or for condemning to scrap */
    addStock(Object.assign({},base,{qty:fail,bucket:'Faulty',cond:'Repairable',
      failedFrom:r.id,failedAt:today()}));
    msg.push(N(fail)+' failed testing, back to faulty stock'); }
  let hoT=null;
  if(hoq){ r.hoQty=(r.hoQty||0)+hoq;
    hoT=sendFaultyToHO({branch:r.branch,cat:r.cat,cap:r.cap,ah:r.ah,make:r.make,vdc:r.vdc,
      cond:'Repairable',provRef:r.provRef,customer:r.customer,site:r.site,serial:r.serial,
      uidNo:r.uidNo,siteId:r.siteId,atmId:r.atmId,caseNo:r.caseNo,ticket:r.ticket},
      hoq,{courier:val('rh_c'),docket:val('rh_d'),verdict:val('rh_v'),ref:r.id});
    r.hoTransfer=hoT.id; msg.push(N(hoq)+' not repairable at branch, sent to HO on '+hoT.id); }
  r.test=testOf(r);
  const left=open-rep-scr-hoq-fail;
  if(left<=0){ r.status='Closed'; r.closedAt=today();
    r.log.push({t:stamp(),by:ME.id,txt:'Ticket closed — '+(msg.join(', ')||'no units settled')+
      '. TAT '+days(r.openedAt,r.closedAt)+' days.'});
    logSys('Repair '+r.id+' closed at '+r.branch+' — '+r.test+'. Repaired '+N(r.repairedQty||0)+
      ', failed testing '+N(r.failedQty||0)+', condemned '+N(r.scrapQty||0)+', to HO '+N(r.hoQty||0)+'.');
  } else {
    const was=r.status; r.status=val('rr_s')||'Under Repair';
    if(r.status!=='Awaiting Repair'&&!r.startedAt) r.startedAt=today();
    r.log.push({t:stamp(),by:ME.id,txt:(was!==r.status?'Stage '+was+' → '+r.status+'. ':'')+
      (msg.join(', ')||'No units settled')+
      '. '+N(left)+' still on the bench.'});
  }
  save(); closeDlg();
  if(hoT) openTrf(hoT.id); else render();
  toast(left<=0?'Ticket closed':'Repair updated',msg.join(' · ')||('Stage '+r.status));
}

