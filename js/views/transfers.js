/* Module 5 – transfer management
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 5 — TRANSFER MANAGEMENT
   ============================================================ */
function viewTransfers(){
  const list=DB.transfers.filter(inScopeTrf).filter(t=>!FILTER.s||t.status===FILTER.s);
  const open=list.filter(t=>!['Closed','Rejected'].includes(t.status));
  const mine=open.filter(t=>trfNext(t).mine);
  document.getElementById('pgActions').innerHTML=
    `<button class="btn" onclick="transferTypePicker()">New transfer</button>`;
  return `${mine.length?`<div class="section-h" style="margin-top:0">Waiting on you — ${mine.length}</div>
    <div class="act-strip">${mine.map(t=>{const n=trfNext(t);
      return `<div class="act late"><div class="who"><b>${t.id} · ${esc(TTYPE(t.type).label)}</b>
        <small>${esc(t.fromBranch)} → ${esc(t.toBranch)} · ${N(t.lines.reduce((a,l)=>a+ +l.qtySent,0))} unit(s)</small>
        <small>${esc((t.dispatch||{}).courier||'')} ${esc((t.dispatch||{}).docket||'')}</small></div>
      <div class="due">${tag(t.status)}<b style="margin-top:5px">${esc(n.label)}</b></div>
      <button class="btn sm" onclick="${n.act==='receipt'?`receiveForm('${t.id}')`:
        n.act==='dispatch'?`dispatchDraft('${t.id}')`:`openTrf('${t.id}')`}">${
        n.act==='receipt'?'Record receipt':n.act==='verify'?'Verify':n.act==='dispatch'?'Dispatch':'Open'}</button>
      <button class="btn ghost sm" onclick="openTrf('${t.id}')">Open</button></div>`;}).join('')}</div>`:''}
   <div class="kpis">
    ${kpi('Waiting on you',mine.length,'Receipt or verification','k-'+(mine.length?'red':'teal'),"goTo('track','trk','Transfer')")}
    ${kpi('In transit',N(sumQty(list.filter(t=>['Dispatched','In Transit'].includes(t.status)).flatMap(t=>t.lines.map(l=>({qty:l.qtySent}))))),'Units on the road','k-amber',"FILTER.s='In Transit';render()")}
    ${kpi('Accepted',list.filter(t=>['Accepted','Closed'].includes(t.status)).length,'Inventory updated','k-teal',"goTo('reports','rep','ibt')")}
   </div>
   <div class="toolbar" style="margin-top:16px">
    <select class="inp" onchange="FILTER.s=this.value;render()"><option value="">All statuses</option>${TRF_STAGES.concat(['Rejected']).map(s=>`<option ${FILTER.s===s?'selected':''}>${s}</option>`).join('')}</select>
    <button class="btn ghost sm" onclick="FILTER={};render()">Clear</button><span style="flex:1"></span>
    <button class="btn ghost sm" onclick="exportTrf()">Export CSV</button></div>
   ${list.length?`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Transfer</th><th>Type</th><th>From → To</th><th class="num">Sent</th><th class="num">Received</th>
     <th class="num">Transit variance</th><th>Next action</th><th>Status</th></tr></thead>
     <tbody>${list.map(t=>{const sent=t.lines.reduce((a,l)=>a+ +l.qtySent,0);
       const rec=t.lines.reduce((a,l)=>a+(l.qtyRecd==null?0:+l.qtyRecd),0);
       const anyRec=t.lines.some(l=>l.qtyRecd!=null);
       return `<tr class="clickrow" onclick="openTrf('${t.id}')"><td><b>${t.id}</b><small>${fmtD(t.createdAt)}</small></td>
        <td><small>${esc(TTYPE(t.type).label)}</small></td>
        <td>${esc(t.fromBranch)}<small>→ ${esc(t.toBranch)}</small></td>
        <td class="num">${N(sent)}</td><td class="num">${anyRec?N(rec):'—'}</td>
        <td class="num" style="font-weight:600;color:${!anyRec?'var(--muted)':sent===rec?'var(--teal)':rec<sent?'var(--red)':'var(--amber)'}">${anyRec?(sent===rec?'nil':rec<sent?'-'+N(sent-rec):'+'+N(rec-sent)):'—'}</td>
        <td><small>${esc((t.dispatch&&t.dispatch.courier)||'—')}<br>${esc((t.dispatch&&t.dispatch.docket)||'')}</small></td>
        <td>${tag(t.status)}</td></tr>`;}).join('')}</tbody></table></div></div>`
    :`<div class="panel">${emptyBox('No transfers','Raise one from branch collection inventory or a TRCE bucket.')}</div>`}`;
}
function transferTypePicker(){
  const allowed=TRANSFER_TYPES.filter(t=>{
    if(ME.role==='Admin') return true;
    if(ME.role==='Branch') return ['B2T','B2B','T2V'].includes(t.k);
    if(ME.role==='BranchTRCE') return ['T2S','T2B','T2T','T2H'].includes(t.k);
    if(ME.role==='HOTRCE') return ['H2T'].includes(t.k);
    return false;});
  if(!allowed.length) return toast('Not permitted','Your role cannot raise transfers.');
  dialog('New transfer',`<div class="fg"><label class="f">Transfer type</label>
    <select class="inp" id="t_type">${allowed.map(t=>`<option value="${t.k}">${esc(t.label)}</option>`).join('')}</select></div>
    <div class="hint">Every movement follows the same chain: transfer request → dispatch → in transit → receipt → verification → acceptance → inventory update.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn" onclick="newTransfer(val('t_type'))">Continue</button>`);
}
function newTransfer(kind){
  closeDlg();
  const T=Object.assign({},TTYPE(kind));
  if(kind==='T2V'&&ME.role==='Branch') T.from='BranchScrapStore';
  const br=ME.role==='Admin'?null:ME.branch;
  const src=DB.stock.filter(s=>s.locType===T.from&&s.qty>0&&(!br||s.branch===br)&&
    (T.k==='T2V'?s.bucket==='Scrap':true)&&(T.k==='T2S'?s.bucket==='Reusable':true)&&
    (T.k==='T2B'?s.bucket==='Scrap':true)&&(T.k==='B2T'?NEEDS_TRCE(s.bucket):true));
  if(!src.length) return toast('Nothing to transfer','No stock at '+LOC[T.from]+' for this transfer type.');
  WIZ={kind,lines:{},fromBranch:br||src[0].branch,toLoc:T.to};
  const own=br||src[0].branch;
  /* T2S and T2B move material inside one branch, so the destination is not a
     choice at all. T2T and B2B must land somewhere else. H2T and H2B go home to
     whichever branch the material originally came from. Everything else simply
     opens on the user's own branch rather than the first one in the list. */
  const sameBranch=(kind==='T2S'||kind==='T2B'||kind==='H2S');
  const others=BRANCHES.filter(b=>b!==own);
  const origins=[...new Set(src.map(s=>s.originBranch).filter(x=>x&&x!=='Head Office'))];
  const destOpts=
      kind==='B2T'        ? [own,'Head Office']
    : T.to==='HOTRCE'     ? ['Head Office']
    : T.to==='Disposed'   ? SCRAP_VENDORS
    : kind==='H2S'        ? ['Head Office']
    : sameBranch          ? [own]
    : (kind==='T2T'||kind==='B2B') ? (others.length?others:BRANCHES)
    : (kind==='H2T'||kind==='H2B') ? origins.concat(BRANCHES.filter(b=>origins.indexOf(b)<0))
    : [own].concat(others);
  const destSel=destOpts[0];
  const destHint=
      kind==='H2S' ? 'Fixed \u2014 the material stays at Head Office and joins HO service stock, ready to issue.'
    : sameBranch ? 'Fixed \u2014 this movement stays inside '+esc(own)+'.'
    : (kind==='T2T'||kind==='B2B') ? 'Your own branch is not listed \u2014 this transfer goes to another branch.'
    : (kind==='H2T'||kind==='H2B') ? (origins.length?'Opens on the branch the material came from.':'Pick the receiving branch.')
    : kind==='B2T' ? 'Opens on your own branch TRCE. Pick HO TRCE only when the branch bench cannot take it.'
    : T.to==='Disposed' ? 'Empanelled scrap vendor.' : 'Opens on your own branch.';
  WIZ.label=T.label; WIZ.kind=kind;
  dialog('New transfer — '+T.label,`
   <div class="formsec">Route<span>Reference identifiers travel with each material line</span></div>
   <div class="grid g2">
    <div class="fg"><label class="f">From</label><input class="inp" value="${esc((br||'All branches')+' · '+LOC[T.from])}" disabled></div>
    <div class="fg"><label class="f req">${T.to==='Disposed'?'Scrap vendor':kind==='B2T'?'Send to which TRCE':'Destination'}</label>
      <select class="inp" id="t_to" onchange="syncDespatch()"${sameBranch?' disabled':''}>${kind==='B2T'
        ? destOpts.map(x=>`<option value="${esc(x)}"${x===destSel?' selected':''}>${x==='Head Office'?'HO TRCE — Head Office':'Branch TRCE — '+esc(x)}</option>`).join('')
        : opts(destOpts,destSel)}</select>
      <div class="fieldhint">${destHint}</div></div>
   </div>
   ${kind==='B2T'?`<div class="hint" style="margin:0 0 12px">Only <b>Faulty</b> and <b>Unsegregated</b> material needs a TRCE.
     Reusable and scrap went straight into branch stock at collection and never appear here.</div>`:''}
   <div class="formsec">Material and quantity<span>Each row keeps its own case reference</span></div>
   <div class="fg">
    <div class="picker"><table><thead><tr><th>Material</th><th>Reference identifiers</th><th>Bucket</th><th class="num">Available</th><th class="num">Transfer qty</th></tr></thead>
     <tbody>${src.map(s=>`<tr><td><b>${esc(matDesc(s))}</b><small>${esc(s.branch)} · ${esc(s.cond)}</small></td>
       <td>${refMini(s,true)}</td>
       <td>${bkt(s.bucket)}</td><td class="num">${N(s.qty)}</td>
       <td class="num"><input class="inline-edit" type="number" min="0" max="${s.qty}" id="tq_${s.id}" placeholder="0"></td></tr>`).join('')}
     </tbody></table></div></div>
   <div class="formsec">Despatch details</div>
   <div class="grid g3">
    <div class="fg"><label class="f req">Dispatch date</label><input class="inp" id="t_dd" type="date" value="${today()}"></div>
    <div class="fg"><label class="f">Transfer note</label><input class="inp" id="t_note" placeholder="TN-0001"></div>
    <div class="fg"><label class="f">Mode of despatch</label><select class="inp" id="t_cour" onchange="syncDespatch(true)"></select></div>
    <div class="fg"><label class="f" id="dockLbl">Docket number</label><input class="inp" id="t_dock"></div>
    <div class="fg"><label class="f">Packages</label><input class="inp" id="t_pkg" type="number" min="1" value="1"></div>
    <div class="fg"><label class="f">Weight</label><input class="inp" id="t_wt" placeholder="120 kg"></div>
   </div>
   <div class="fg"><label class="f">Material photographs</label><input class="inp" type="file" id="t_ph" multiple accept="image/*"></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn ghost" onclick="saveTransfer('${kind}',true)">Save as draft</button>
    <button class="btn teal" onclick="saveTransfer('${kind}',false)">Dispatch</button>`);
  syncDespatch();
}
/* keep the despatch mode honest for the destination that is actually selected */
function syncDespatch(modeChangedByUser){
  const sel=document.getElementById('t_cour'), to=val('t_to'), dock=document.getElementById('t_dock'),
        lbl=document.getElementById('dockLbl');
  if(!sel||!dock) return;
  const modes=despatchModes(WIZ.fromBranch,to,WIZ.toLoc);
  if(!modeChangedByUser){
    const keep=sel.value;
    sel.innerHTML=modes.map(m=>`<option>${esc(m)}</option>`).join('');
    sel.value=modes.includes(keep)?keep:modes[0];
  }
  const internal=WIZ.fromBranch&&to&&WIZ.fromBranch===to&&WIZ.toLoc!=='Disposed';
  const need=needsDocket(sel.value);
  dock.disabled=!need;
  dock.placeholder=need?'BD88291144':'not applicable';
  if(!need) dock.value='';
  lbl.innerHTML=need?'Docket number':'Docket number <span style="color:var(--muted);font-weight:400">— not required</span>';
  let note=document.getElementById('despNote');
  if(!note){ note=document.createElement('div'); note.id='despNote';
    note.style.cssText='grid-column:1/-1;font-size:12.5px;color:var(--muted);margin-top:-4px';
    dock.closest('.grid').appendChild(note); }
  note.innerHTML=internal
    ? 'Movement inside <b>'+esc(to)+'</b> — no courier agency involved, so the mode defaults to <b>Branch Transfer</b> and no docket is needed. The transfer note still records a dispatch and a receipt.'
    : WIZ.toLoc==='Disposed' ? 'Scrap leaving the premises — record the vendor pickup or the courier used.'
    : 'Material moving between <b>'+esc(WIZ.fromBranch)+'</b> and <b>'+esc(to)+'</b> — a courier and docket keep the transit auditable.';
}
function saveTransfer(kind,draft){
  const T=Object.assign({},TTYPE(kind));
  if(kind==='T2V'&&ME.role==='Branch') T.from='BranchScrapStore';
  const br=ME.role==='Admin'?null:ME.branch;
  const src=DB.stock.filter(s=>s.locType===T.from&&s.qty>0&&(!br||s.branch===br));
  const lines=[];
  src.forEach(s=>{ const e=document.getElementById('tq_'+s.id); if(!e||!e.value) return;
    const q=Math.min(+e.value,s.qty); if(q<1) return;
    lines.push(refInherit({id:uid('TL'),stockId:s.id,desc:matDesc(s),cat:s.cat,cap:s.cap,ah:s.ah,make:s.make,vdc:s.vdc,
      cond:s.cond,bucket:s.bucket,code:s.code||'',serial:s.serial||'',customer:s.customer||'',site:s.site||'',
      qtySent:q,qtyRecd:null,qtyGood:null,qtyDamaged:null,provRef:s.srcRef||''},s));});
  if(!lines.length) return toast('Nothing selected','Enter a transfer quantity against at least one line.');
  const ph=document.getElementById('t_ph');
  const sel=document.getElementById('t_to');
  /* a fixed, disabled destination still has to be read */
  const dest=val('t_to')||(sel&&sel.options.length?sel.options[0].value:'')||(br||src[0].branch);
  const toLoc=kind==='B2T'?(dest==='Head Office'?'HOTRCE':'BranchTRCE'):T.to;
  if(dest===(br||src[0].branch)&&['T2T','B2B'].includes(kind))
    return toast('Pick another branch','A '+T.label.toLowerCase()+' has to go to a different branch.');
  const t={id:'TRF-'+YR()+'-'+nextNo('trf',5),type:kind,fromLoc:T.from,toLoc,
    fromBranch:br||src[0].branch,toBranch:dest,status:draft?'Draft':'Dispatched',createdBy:ME.id,createdAt:today(),
    lines,provRefs:[...new Set(lines.map(l=>l.provRef).filter(x=>x&&x!=='Additional'))],
    refs:refRoll(lines),
    dispatch:draft?null:{date:val('t_dd')||today(),note:val('t_note'),courier:val('t_cour'),docket:val('t_dock'),
      packages:numv('t_pkg')||1,weight:val('t_wt'),by:ME.id,photos:ph&&ph.files?[...ph.files].map(BB.photoName):[]},
    receipt:null,verify:null,log:[]};
  if(!draft){
    lines.forEach(l=>takeStock(l.stockId,l.qtySent));
    t.status='In Transit';
    t.log.push({t:stamp(),by:ME.id,txt:'Dispatched to '+t.toBranch+' — '+val('t_cour')+
      (val('t_dock')?' '+val('t_dock'):'')+'. Source inventory reduced, stock moved to in transit.'});
    notify(USERS.filter(u=>u.branch===t.toBranch).map(u=>u.email).join(', '),'[Transfer] '+t.id+' dispatched to you',
      lines.length+' line(s), '+N(lines.reduce((a,l)=>a+l.qtySent,0))+' units from '+t.fromBranch+'.');
  } else t.log.push({t:stamp(),by:ME.id,txt:'Transfer drafted.'});
  DB.transfers.unshift(t); save(); closeDlg(); openTrf(t.id);
  toast(draft?'Draft saved':'Dispatched',draft?t.id+' is a draft — dispatch when the vehicle leaves.':t.id+' is now in transit.');
}
function viewTransfer(id){
  const t=trfById(id); if(!t) return emptyBox('Transfer not found');
  const T=TTYPE(t.type);
  const nx=trfNext(t), isReceiver=isReceiverOf(t), isSender=isSenderOf(t);
  document.getElementById('pgActions').innerHTML=
    `<button class="btn ghost sm" onclick="back()">Back</button>`+
    (t.status==='Draft'&&isSender?`<button class="btn teal sm" onclick="dispatchDraft('${t.id}')">Dispatch now</button>`:'')+
    (['Dispatched','In Transit'].includes(t.status)&&isReceiver?`<button class="btn sm" onclick="receiveForm('${t.id}')">Record receipt${t.type==='B2T'?' for checking':''}</button>`:'')+


    `<button class="btn ghost sm" onclick="printTrf('${t.id}')">Transfer note PDF</button>`+
    '';
  const sent=t.lines.reduce((a,l)=>a+ +l.qtySent,0), rec=t.lines.reduce((a,l)=>a+(l.qtyRecd==null?0:+l.qtyRecd),0);
  const anyRec=t.lines.some(l=>l.qtyRecd!=null);
  return `
  ${nx.label?`<div class="banner" style="border-left-color:${nx.mine?'var(--c-stop)':'var(--line)'}">
     <b>Next: ${esc(nx.label)}</b>
     <p>${nx.mine?'<b>This one is yours.</b> ':''}Waiting with ${esc(nx.who)}.
     ${nx.act==='receipt'?'Count each line as you unpack it and split it into usable and damaged; anything missing is a transit shortfall. Saving it puts the material into stock and closes the note.':''}</p>
     ${nx.mine?`<div style="margin-top:10px">${
       nx.act==='dispatch'?`<button class="btn teal sm" onclick="dispatchDraft('${t.id}')">Dispatch now</button>`:
       nx.act==='receipt'?`<button class="btn sm" onclick="receiveForm('${t.id}')">Record receipt</button>`:

       ''}</div>`:''}
   </div>`:''}
  <div class="refbar"><b>Reference identifiers</b>${refRollChips(t.lines)}</div>
  <div class="panel"><div class="pad">${lifecycle(TRF_STAGES,TRF_STAGE[t.status]||0,t.status==='Rejected')}</div></div>
  <div class="panel" style="margin-top:14px"><header><div><h3>${esc(T.label)}</h3><p>${t.id} · raised by ${esc(userName(t.createdBy))} on ${fmtD(t.createdAt)}</p></div>${tag(t.status)}</header>
   <div class="pad"><div class="meta">
    <div><span>From</span><b>${esc(t.fromBranch)} · ${LOC[t.fromLoc]}</b></div>
    <div><span>To</span><b>${esc(t.toBranch)} · ${LOC[t.toLoc]}</b></div>
    <div><span>Dispatch date</span><b>${t.dispatch?fmtD(t.dispatch.date):'—'}</b></div>
    <div><span>Transfer note</span><b>${t.dispatch?esc(t.dispatch.note||'—'):'—'}</b></div>
    <div><span>Mode of despatch</span><b>${t.dispatch?esc(t.dispatch.courier||'—'):'—'}</b></div>
    <div><span>Docket</span><b>${t.dispatch?esc(t.dispatch.docket||'not applicable'):'—'}</b></div>
    <div><span>Packages</span><b>${t.dispatch?N(t.dispatch.packages):'—'}</b></div>
    <div><span>Weight</span><b>${t.dispatch?esc(t.dispatch.weight||'—'):'—'}</b></div>
    <div><span>Received on</span><b>${t.receipt?fmtD(t.receipt.date):'—'}</b></div>
    <div><span>Receiver</span><b>${t.receipt?esc(t.receipt.receiver):'—'}</b></div>
   </div></div></div>

  <div class="kpis" style="margin-top:14px">
    ${kpi('Quantity sent',N(sent),t.lines.length+' line(s)',null,'seeDetail(this)')}
    ${kpi('Received',t.lines.some(l=>l.qtyDeclared!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyDeclared||0),0)):'—',
      t.receipt?fmtD(t.receipt.date):'Awaiting receipt','k-teal','seeDetail(this)')}
    ${kpi('Not received',t.lines.some(l=>l.qtyDeclared!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyNotRecd||0),0)):'—',
      'Short against the note','k-red','seeDetail(this)')}
    ${kpi('Outcome',(t.receipt||{}).outcome||'Pending',t.receipt?fmtD(t.receipt.date):'Not received yet','k-sky','seeDetail(this)')}
  </div>

  <div class="section-h">Material</div>
  <div class="panel"><div class="tbl-scroll"><table>
   <thead><tr><th>Material</th><th>Reference</th><th>Category</th><th>Bucket</th><th class="num">Transferred</th><th class="num">Received</th>
   <th class="num">Not received</th><th class="num">Damaged</th><th class="num">Usable</th><th>Physical condition</th>
   <th>Damage remarks</th><th class="num">Variance</th></tr></thead>
   <tbody>${t.lines.map(l=>{const d=l.qtyRecd==null?null:(+l.qtyRecd)-(+l.qtySent);
     return `<tr><td><b>${esc(l.desc)}</b><small>${esc(l.cond)}</small>${l.serial?`<small class="mono">${esc(l.serial)}</small>`:''}</td>
      <td>${refAny(l)?refMini(l):`<small style="color:var(--muted)">${esc(l.provRef||'—')}</small>`}</td>
      <td>${esc(l.cat)}</td><td>${bkt(l.bucket||'Collection')}</td>
      <td class="num">${N(l.qtySent)}</td>
      <td class="num">${l.qtyDeclared==null?'—':N(l.qtyDeclared)}</td>
      <td class="num" style="color:${l.qtyNotRecd?'var(--red)':'var(--muted)'}">${l.qtyNotRecd?N(l.qtyNotRecd):(l.qtyDeclared==null?'—':'nil')}
        ${l.recvRemarks?`<small>${esc(l.recvRemarks)}</small>`:''}</td>
      <td class="num" style="color:${l.qtyDamaged?'var(--amber)':'var(--muted)'};font-weight:${l.qtyDamaged?600:400}">${l.qtyDamaged?N(l.qtyDamaged):(l.qtyGood==null?'—':'nil')}</td>
      <td class="num">${l.qtyGood==null?'—':N(l.qtyGood)}</td>
      <td>${l.physCond?tag(l.physCond==='Good'?'Accepted':l.physCond):'<small style="color:var(--muted)">—</small>'}</td>
      <td>${(l.damages||[]).length?(l.damages).map(x=>`<div class="rcpt"><b>${N(x.qty)}</b><small>${esc(x.desc)}${x.photo?' · '+photoLink(x.photo):''}</small></div>`).join(''):'<small style="color:var(--muted)">—</small>'}</td>
      <td class="num" style="font-weight:600;color:${d==null?'var(--muted)':d===0?'var(--teal)':d<0?'var(--red)':'var(--amber)'}">${d==null?'—':d===0?'nil':(d<0?'-':'+')+N(Math.abs(d))}</td></tr>`;}).join('')}
   </tbody><tfoot><tr><th colspan="4">Total</th><th class="num">${N(sent)}</th>
     <th class="num">${t.lines.some(l=>l.qtyDeclared!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyDeclared||0),0)):'—'}</th>
     <th class="num">${t.lines.some(l=>l.qtyDeclared!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyNotRecd||0),0)):'—'}</th>
     <th class="num">${anyRec?N(t.lines.reduce((a,l)=>a+(l.qtyDamaged||0),0)):'—'}</th>
     <th class="num">${anyRec?N(t.lines.reduce((a,l)=>a+(l.qtyGood||0),0)):'—'}</th>
     <th colspan="3"></th></tr></tfoot></table></div></div>



  <div class="section-h">Trail</div>
  <div class="panel"><div class="pad"><ul class="log">${t.log.slice().reverse().map(l=>`<li><time>${fmtD(l.t)}</time><span><b>${esc(userName(l.by))}</b> — ${esc(l.txt)}</span></li>`).join('')||'<li>No activity yet.</li>'}</ul></div></div>`;
}
function dispatchDraft(id){
  const t=trfById(id);
  t.lines.forEach(l=>takeStock(l.stockId,l.qtySent));
  t.dispatch=t.dispatch||{date:today(),note:'',courier:'Own vehicle',docket:'',packages:1,weight:'',by:ME.id};
  t.status='In Transit';
  t.log.push({t:stamp(),by:ME.id,txt:'Dispatched. Source inventory reduced, stock moved to in transit.'});
  save(); openTrf(t.id); toast('Dispatched',t.id+' is now in transit.');
}
function receiveForm(id){
  const t=trfById(id);
  WIZ.dmg=WIZ.dmg||{};
  t.lines.forEach(l=>{ WIZ.dmg[l.id]=(l.damages||[]).slice(); });
  dialog('Receive transfer note · '+t.id,
   `<div class="refbar"><b>Reference identifiers</b>${refRollChips(t.lines)}</div>
   <div class="hint" style="margin:0 0 14px">Count each line as you unpack it. Say how many arrived, how many of
    those are damaged, and what is wrong with them. The shortfall is worked out for you and needs a remark.
    Saving this puts the material into stock and closes the note — there is no second step.</div>
   <div class="picker"><table>
    <thead><tr><th>Material</th><th class="num">Sent</th><th class="num">Received</th>
      <th class="num">Not received</th><th class="num">Damaged</th><th class="num">Usable</th>
      <th>Condition</th><th>Receipt remarks</th></tr></thead>
    <tbody>${t.lines.map(l=>`<tr><td><b>${esc(l.desc)}</b><small>${esc(l.cat)} · ${esc(l.cond)}</small>
        <small>${refAny(l)?esc(l.uidNo||l.siteId||l.caseNo||''):esc(l.provRef||'')}</small></td>
      <td class="num">${N(l.qtySent)}</td>
      <td class="num"><input class="inline-edit" type="number" min="0" max="${l.qtySent}" id="rc_${l.id}"
        value="${l.qtyDeclared==null?l.qtySent:l.qtyDeclared}" oninput="recTotals('${t.id}')"></td>
      <td class="num" id="rn_${l.id}" style="font-weight:600">0</td>
      <td class="num"><input class="inline-edit" type="number" min="0" max="${l.qtySent}" id="vd_${l.id}"
        value="${l.qtyDamaged||0}" oninput="recTotals('${t.id}')"></td>
      <td class="num" id="vu_${l.id}" style="font-weight:600">0</td>
      <td><select class="inline-edit" style="width:140px;text-align:left" id="vc_${l.id}">${opts(PHYS_COND,l.physCond||'Good')}</select></td>
      <td><input class="inline-edit" style="width:170px;text-align:left" id="rr_${l.id}"
        value="${esc(l.recvRemarks||'')}" placeholder="only if short"></td></tr>`).join('')}
    </tbody>
    <tfoot><tr><th>Total</th><th class="num">${N(t.lines.reduce((a,l)=>a+ +l.qtySent,0))}</th>
      <th class="num" id="rt_r">0</th><th class="num" id="rt_n">0</th>
      <th class="num" id="vt_d">0</th><th class="num" id="vt_u">0</th><th colspan="2"></th></tr></tfoot></table></div>
   <div id="rc_msg" style="margin-top:8px;font-size:12.5px;color:var(--muted)"></div>
   <div class="section-h">Damage remarks</div>
   <div id="dmgBox"></div>
   <div class="grid g2" style="margin-top:12px">
    <div class="fg"><label class="f">Receiver name</label><input class="inp" id="r_name" value="${esc(ME.name)}"></div>
    <div class="fg"><label class="f">Received date</label><input class="inp" id="r_date" type="date" value="${today()}"></div>
   </div>
   <div class="fg"><label class="f">Overall remarks</label><input class="inp" id="r_rm" value="${esc((t.receipt||{}).remarks||'')}"></div>
   <div class="fg"><label class="f">Photographs</label><input class="inp" type="file" id="r_ph" multiple accept="image/*"></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn red" onclick="saveReceipt('${id}','Rejected')">Reject whole transfer</button>
    <button class="btn teal" onclick="saveReceipt('${id}')">Confirm receipt</button>`, true);
  recTotals(id);
}
function recTotals(id){
  const t=trfById(id); let R=0,Nn=0,D=0,U=0;
  t.lines.forEach(l=>{
    const r=Math.max(0,Math.min(+l.qtySent,Number((document.getElementById('rc_'+l.id)||{}).value)||0));
    const n=(+l.qtySent)-r;
    /* damage can only ever be claimed against what actually turned up */
    const de=document.getElementById('vd_'+l.id);
    if(de) de.max=r;
    const dm=Math.max(0,Math.min(r,Number((de||{}).value)||0));
    if(de&&Number(de.value||0)>r) de.value=String(dm);
    const us=r-dm;
    R+=r; Nn+=n; D+=dm; U+=us;
    const c=document.getElementById('rn_'+l.id);
    if(c){ c.textContent=n?N(n):'nil'; c.style.color=n?'var(--red)':'var(--teal)'; }
    const uc=document.getElementById('vu_'+l.id);
    if(uc){ uc.textContent=N(us); uc.style.color=dm?'var(--amber)':'var(--teal)'; }
    const sel=document.getElementById('vc_'+l.id);
    if(sel&&dm&&sel.value==='Good') sel.value=us?'Partially Damaged':'Damaged';
    const rm=document.getElementById('rr_'+l.id);
    if(rm){ rm.style.borderColor=n>0&&!rm.value.trim()?'var(--red)':'var(--line)'; rm.disabled=!n; }
  });
  const set=(k,v,c)=>{const e=document.getElementById(k); if(e){e.textContent=N(v); e.style.color=c;}};
  set('rt_r',R,'var(--teal)'); set('rt_n',Nn,Nn?'var(--red)':'var(--muted)');
  set('vt_d',D,D?'var(--amber)':'var(--muted)'); set('vt_u',U,'var(--teal)');
  const m=document.getElementById('rc_msg');
  if(m) m.innerHTML = [
    Nn? `<span style="color:var(--red)">${N(Nn)} unit(s) did not arrive — a remark is required on every short line.</span>`
      : `<span style="color:var(--teal)">Everything on the transfer note arrived.</span>`,
    D? `<span style="color:var(--amber)">${N(D)} damaged, ${N(U)} usable — every damaged line needs a description below.</span>`:''
  ].filter(Boolean).join(' ');
  drawDmg(id);
}
function saveReceipt(id,mode){
  const t=trfById(id), T=TTYPE(t.type);
  if(!t) return;
  if(['Closed','Accepted','Rejected'].includes(t.status)){
    closeDlg();
    return toast('Already settled',t.id+' was received on '+fmtD((t.receipt||{}).date||t.closedAt)+
      ' and its stock is already in inventory. Raise a stock audit if the count was wrong.');
  }

  /* a whole note refused: nothing arrived in a usable state, so everything
     goes back to the sender's floor and the note is closed as rejected */
  if(mode==='Rejected'){
    t.lines.forEach(l=>{ l.qtyRecd=0; l.qtyGood=0; l.qtyDamaged=0; l.qtyDeclared=0;
      l.qtyNotRecd=+l.qtySent; });
    t.receipt={date:val('r_date')||today(),receiver:val('r_name'),remarks:val('r_rm'),
      by:ME.id,at:stamp(),received:0,notReceived:t.lines.reduce((a,l)=>a+ +l.qtySent,0),
      outcome:'Rejected',photos:[]};
    t.status='Rejected'; t.closedAt=today(); t.closedBy=ME.id;
    t.lines.forEach(l=>addStock(refInherit({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:l.qtySent,cond:l.cond,
      bucket:l.bucket||'Collection',locType:t.fromLoc,branch:t.fromBranch,status:'Available',
      code:l.code||'',serial:l.serial||'',customer:l.customer||'',site:l.site||'',originBranch:l.originBranch||'',
      srcKind:'Transfer return',srcRef:l.provRef||t.id,createdAt:today()},l)));
    t.log.push({t:stamp(),by:ME.id,txt:'Rejected on receipt. Stock returned to '+t.fromBranch+'.'});
    WIZ.dmg=null; save(); closeDlg(); render();
    return toast('Rejected','Stock returned to the sender.');
  }

  /* a shortfall needs a reason, and damage needs describing, before anything moves */
  let bad='';
  t.lines.forEach(l=>{
    const r=Math.max(0,Math.min(+l.qtySent,numv('rc_'+l.id)));
    const n=(+l.qtySent)-r, rm=val('rr_'+l.id);
    if(n>0&&!rm) bad=bad||('shortfall on "'+l.desc+'"');
  });
  if(bad) return toast('Remark needed','Say why there is a '+bad+' \u2014 a shortfall without a reason cannot be settled.');
  t.lines.forEach(l=>{
    const r=Math.max(0,Math.min(+l.qtySent,numv('rc_'+l.id)));
    const dm=Math.max(0,Math.min(r,numv('vd_'+l.id)));
    const described=((WIZ.dmg||{})[l.id]||[]).reduce((a,x)=>a+ +x.qty,0);
    if(dm&&described<dm) bad=bad||(l.desc+' \u2014 '+N(dm-described)+' damaged unit(s) still undescribed');
  });
  if(bad) return toast('Damage remarks required',bad+'.');

  let R=0,Nn=0,D=0,U=0;
  t.lines.forEach(l=>{
    const r=Math.max(0,Math.min(+l.qtySent,numv('rc_'+l.id)));
    const n=(+l.qtySent)-r;
    const dm=Math.max(0,Math.min(r,numv('vd_'+l.id)));
    const us=r-dm;
    l.qtyDeclared=r; l.qtyRecd=r; l.qtyNotRecd=n; l.recvRemarks=val('rr_'+l.id);
    l.qtyDamaged=dm; l.qtyGood=us;
    l.physCond=val('vc_'+l.id)||'Good';
    l.damages=((WIZ.dmg||{})[l.id]||[]).slice();
    R+=r; Nn+=n; D+=dm; U+=us;
    if(t.toLoc==='Disposed') return;
    const bucket=T.bucket==='keep'?(l.bucket||'Unsegregated'):T.bucket;
    const carry={code:l.code||'',serial:l.serial||'',customer:l.customer||'',site:l.site||'',
      originBranch:l.originBranch||(t.fromBranch!=='Head Office'?t.fromBranch:'')};
    if(us) addStock(refInherit(Object.assign({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:us,cond:l.cond,bucket,
      locType:t.toLoc,branch:t.toBranch,status:'Available',srcKind:'Transfer',srcRef:l.provRef||t.id,createdAt:today()},carry),l));
    if(dm) addStock(refInherit(Object.assign({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:dm,cond:'Damaged',
      bucket:['BranchTRCE','HOTRCE'].includes(t.toLoc)?'Faulty':bucket,
      locType:t.toLoc,branch:t.toBranch,status:'Available',srcKind:'Transfer',srcRef:l.provRef||t.id,createdAt:today()},carry),l));
  });

  const ph=document.getElementById('r_ph');
  const outcome=Nn>0?'Short Received':D?'Damaged':'Accepted';
  t.receipt={date:val('r_date')||today(),receiver:val('r_name'),remarks:val('r_rm'),by:ME.id,at:stamp(),
    received:R,notReceived:Nn,usable:U,damaged:D,outcome,
    photos:ph&&ph.files?[...ph.files].map(BB.photoName):[]};
  t.status='Closed'; t.closedAt=today(); t.closedBy=ME.id; t.autoClosed=true;
  t.log.push({t:stamp(),by:ME.id,txt:'Received and confirmed \u2014 '+N(U)+' usable, '+N(D)+' damaged'+
    (Nn?', '+N(Nn)+' not received ('+t.lines.filter(l=>l.qtyNotRecd>0).map(l=>l.desc+': '+l.recvRemarks).join('; ')+')':'')+
    '. '+(t.toLoc==='Disposed'?'Scrap handed to vendor.':'Destination inventory updated.')});
  t.log.push({t:stamp(),by:ME.id,txt:'Transfer closed automatically \u2014 the material is counted and the destination '+
    'inventory is updated, so there is nothing further on this note.'});
  WIZ.dmg=null;
  save(); closeDlg(); render();
  toast('Received and closed',N(U)+' usable'+(D?' \u00b7 '+N(D)+' damaged':'')+(Nn?' \u00b7 '+N(Nn)+' not received':'')+
    '. '+t.id+' closed automatically.');
}

function drawDmg(id){
  const t=trfById(id), box=document.getElementById('dmgBox'); if(!box) return;
  const dmgLines=t.lines.filter(l=>Math.max(0,Number((document.getElementById('vd_'+l.id)||{}).value)||0)>0);
  if(!dmgLines.length){ box.innerHTML=`<div class="panel"><div class="empty" style="padding:16px">
    <b>Nothing damaged</b>Enter a damaged quantity above and the remark fields appear here.</div></div>`; return; }
  box.innerHTML=dmgLines.map(l=>{
    const dm=Math.max(0,Number(document.getElementById('vd_'+l.id).value)||0);
    const list=(WIZ.dmg[l.id]||[]);
    const used=list.reduce((a,x)=>a+ +x.qty,0);
    return `<div class="panel" style="margin-bottom:10px"><header><div><h3>${esc(l.desc)}</h3>
       <p>${N(dm)} damaged · ${N(used)} described${used<dm?' · '+N(dm-used)+' still to describe':''}</p></div></header>
      <div class="pad">
       ${list.length?`<div class="tbl-scroll" style="margin-bottom:10px"><table>
         <thead><tr><th class="num">Qty</th><th>What is damaged</th><th>Photo</th><th></th></tr></thead>
         <tbody>${list.map((x,ix)=>`<tr><td class="num">${N(x.qty)}</td><td>${esc(x.desc)}</td>
           <td><small>${x.photo?photoLink(x.photo):'—'}</small></td>
           <td><button class="lnk" onclick="delDmg('${id}','${l.id}',${ix})" title="Remove">×</button></td></tr>`).join('')}
         </tbody></table></div>`:''}
       <div class="grid g3">
        <div class="fg"><label class="f">Quantity</label><input class="inp" id="dq_${l.id}" type="number" min="1" max="${dm}" value="${Math.max(1,dm-used)}"></div>
        <div class="fg" style="grid-column:span 2"><label class="f">What is damaged</label>
          <input class="inp" id="dd_${l.id}" placeholder="2 batteries have swollen bodies, 1 has terminal damage"></div>
       </div>
       <div class="grid g2">
        <div class="fg"><label class="f">Photograph</label><input class="inp" type="file" id="dp_${l.id}" accept="image/*"></div>
        <div class="fg"><label class="f">&nbsp;</label><button class="btn wide" onclick="addDmg('${id}','${l.id}')">＋ Add damage description</button></div>
       </div></div></div>`;}).join('');
}
function addDmg(id,lid){
  const q=numv('dq_'+lid)||1, desc=val('dd_'+lid);
  if(!desc) return toast('Describe the damage','Say what is actually wrong with those units.');
  const f=document.getElementById('dp_'+lid);
  WIZ.dmg[lid]=(WIZ.dmg[lid]||[]).concat([{qty:q,desc,photo:f&&f.files&&f.files[0]?BB.photoName(f.files[0]):''}]);
  drawDmg(id);
}
function delDmg(id,lid,ix){ WIZ.dmg[lid].splice(ix,1); drawDmg(id); }

/* kept for records raised before closure was automatic */
function closeTrf(id){ const t=trfById(id); if(!t||t.status==='Closed') return;
  t.status='Closed'; t.closedAt=today(); t.closedBy=ME.id;
  t.log.push({t:stamp(),by:ME.id,txt:'Transfer closed.'}); save(); render(); toast('Closed',t.id+' archived.'); }

