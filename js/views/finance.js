/* Module 16 – finance check & closure (2.0.5, scope 2.0.6)
   Prostarm Buyback & TRCE portal.
   HO Finance Audit checks every finished transaction one by one and either
     · approves it — the record is CLOSED with the finance remarks, or
     · raises a query — the record goes back to its owner, who answers; it then returns to the queue.
   Finance sees: buyback provisions raised by the project team, additional material recorded by a branch, and scrap
   disposals. Re-issue of reusable material to a site — and its return — is stock movement, not sent to finance:
   a return provision closes itself when the return is collected.
   Additional material: the branch owns the record, so finance keeps its decision in a finance record (audits
   collection, id FIN-<entry>) and the branch's answer to a query is written on the entry itself. */

const FIN_KINDS={
  Provision:{lb:'Buyback provision',page:'collect'},
  Additional:{lb:'Additional material',page:'addl'},
  Scrap:{lb:'Scrap disposal',page:'scrap'},
  Return:{lb:'Site return',page:'returns'}
};
const finRec=(k,id)=>k==='Provision'?DB.provisions.find(x=>x.id===id):k==='Additional'?DB.additional.find(x=>x.id===id)
  :k==='Scrap'?DB.scraps.find(x=>x.id===id):DB.issues.find(x=>x.id===id);
const isAddlRec=o=>!!o&&o.addl===true&&!o.items&&Array.isArray(o.lines)&&!o.retRef;
const finRecId=o=>'FIN-'+o.id;
const invAudits=()=>DB.audits.filter(a=>!a.refKind);          // inventory audits only, not finance records
/* the finance decision of a record — on the record, or for additional material in its FIN-… record */
function finOf(o){
  if(!o) return null;
  if(!isAddlRec(o)) return o.fin||null;
  const F=DB.audits.find(x=>x.id===finRecId(o)); return F?F.fin:null;
}
function finQ(o){
  const f=finOf(o), q=f&&f.query&&f.query.open?f.query:null;
  if(!q) return null;
  if(isAddlRec(o)&&(o.finReplies||[]).some(r=>r.queryAt===q.at)) return null;      // answered by the branch
  return q;
}
/* the writable finance object (HO Finance Audit only); branch answers are folded in first */
function finStore(o){
  if(!isAddlRec(o)){ o.fin=o.fin||{status:'Pending',history:[]}; o.fin.history=o.fin.history||[]; return o.fin; }
  let F=DB.audits.find(x=>x.id===finRecId(o));
  if(!F){ F={id:finRecId(o),refKind:'Additional',ref:o.id,branch:o.branch,date:today(),by:ME.id,scope:'Finance closure',fin:{status:'Pending',history:[]}}; DB.audits.unshift(F); }
  (o.finReplies||[]).forEach(r=>{
    if(!F.fin.history.some(h=>h.act==='Answer'&&h.at===r.at)) F.fin.history.push({act:'Answer',by:r.by,at:r.at,txt:r.txt});
    if(F.fin.query&&F.fin.query.at===r.queryAt&&F.fin.query.open){ F.fin.query.open=false; F.fin.status='Pending'; }
  });
  return F.fin;
}
function finTrailOf(o){
  const h=((finOf(o)||{}).history||[]).slice();
  if(isAddlRec(o)) (o.finReplies||[]).forEach(r=>{ if(!h.some(x=>x.act==='Answer'&&x.at===r.at)) h.push({act:'Answer',by:r.by,at:r.at,txt:r.txt}); });
  return h.sort((a,b)=>String(a.at).localeCompare(String(b.at)));
}
const finCanAct=()=>['Audit','Admin'].includes(ME.role);
/* who answers a finance query on a record */
function finOwner(k,o,u){
  u=u||ME; if(!u) return false;
  if(u.role==='Admin') return true;
  if(k==='Scrap') return (u.role==='Branch'&&u.branch===o.branch)||(u.role==='HOTRCE'&&(o.branch==='Head Office'||!o.branch));
  return u.role==='Branch'&&u.branch===o.branch;
}
const finQty=(k,o)=>k==='Provision'?collQty(o):k==='Additional'?addlQty(o):k==='Scrap'?o.lines.reduce((a,l)=>a+ +l.qty,0):retQty(o);
/* every transaction finished on the ground and waiting for finance */
function finQueue(){
  const out=[];
  DB.provisions.filter(p=>p.status==='Fully Collected'&&!p.issueRef).forEach(p=>out.push({k:'Provision',id:p.id,o:p,branch:p.branch,
    who:p.customer+(p.site?' · '+p.site:''),since:lastCollDate(p),
    fig:`${N(provQty(p))} provisioned · ${N(collQty(p))} collected`+(variance(p)?` · <b style="color:var(--${variance(p)>0?'red':'amber'})">variance ${N(variance(p))}</b>`:''),
    note:nilLines(p)?nilLines(p)+' line(s) nil at site':''}));
  DB.additional.filter(a=>{const f=finOf(a); return !(f&&f.status==='Approved');}).forEach(a=>out.push({k:'Additional',id:a.id,o:a,branch:a.branch,
    who:(a.customer||'')+(a.site?' · '+a.site:''),since:a.date,
    fig:`${N(addlLines(a).length)} line(s) · ${N(addlQty(a))} unit(s)`,note:'Recorded by '+userName(a.by)+(a.bulk?' · bulk upload':'')}));
  DB.scraps.filter(s=>['Vendor Accepted','Finance Verified'].includes(s.status)).forEach(s=>out.push({k:'Scrap',id:s.id,o:s,branch:s.branch,
    who:(s.vendor||'vendor not entered')+(s.certificate?' · cert '+s.certificate:''),since:s.pickupDate||s.raisedAt,
    fig:`${N(finQty('Scrap',s))} unit(s) · ${s.value?INR(s.value):'<b style="color:var(--red)">no value</b>'} · ${esc(s.payment||'Unpaid')}`,
    note:!s.certificate?'No disposal certificate':''}));
  return out;
}
function lastCollDate(p){ return p.items.flatMap(i=>(i.collected||[]).filter(c=>!isDraftC(c)).map(c=>c.date)).sort().pop()||p.provDate; }
const finClosed=()=>[]
  .concat(DB.provisions.filter(p=>p.fin&&p.fin.status==='Approved').map(p=>({k:'Provision',id:p.id,o:p,branch:p.branch})))
  .concat(DB.additional.filter(a=>(finOf(a)||{}).status==='Approved').map(a=>({k:'Additional',id:a.id,o:a,branch:a.branch})))
  .concat(DB.scraps.filter(s=>s.fin&&s.fin.status==='Approved').map(s=>({k:'Scrap',id:s.id,o:s,branch:s.branch})))
  .concat(DB.issues.filter(i=>i.fin&&i.fin.status==='Approved').map(i=>({k:'Return',id:i.id,o:i,branch:i.branch})))
  .sort((a,b)=>String(finOf(b.o).at).localeCompare(String(finOf(a.o).at)));
/* queries waiting for the signed-in user's answer */
function finMyQueries(){
  return finQueue().filter(x=>finQ(x.o)&&finOwner(x.k,x.o));
}

function viewFinance(){
  const t=TAB.fin||'queue', q=finQueue(), wait=q.filter(x=>!finQ(x.o)), qry=q.filter(x=>finQ(x.o)), done=finClosed();
  const fb=FILTER.fb||'', fk=FILTER.fk||'';
  const flt=l=>l.filter(x=>(!fb||x.branch===fb)&&(!fk||x.k===fk));
  const month=today().slice(0,7);
  const list=flt(t==='queue'?wait:t==='query'?qry:done);
  WIZ.finSel=(WIZ.finSel||[]).filter(id=>wait.some(x=>x.k+'|'+x.id===id));
  return `<div class="banner"><b>Finance check &amp; closure — HO Finance Audit</b>
    <p>Every transaction finished on the ground comes here. Open it, check the figures, the variance and the evidence, then either
    <b>Approve &amp; close</b> with your remarks or <b>Raise a query</b> back to the branch. A query returns here once the branch answers.
    Only this step closes a buyback provision, a return provision, a scrap disposal or a site return.</p></div>
   <div class="kpis">
    ${kpi('Awaiting finance check',wait.length,'Ready to approve or query','k-'+(wait.length?'amber':'teal'),"TAB.fin='queue';render()")}
    ${kpi('Queries with branch',qry.length,'Waiting for the answer','k-'+(qry.length?'red':'teal'),"TAB.fin='query';render()")}
    ${kpi('Closed this month',done.filter(x=>String(finOf(x.o).at).slice(0,7)===month).length,done.length+' closed by finance in all','k-teal',"TAB.fin='done';render()")}
    ${kpi('Variance in queue',N(wait.filter(x=>x.k==='Provision').reduce((a,x)=>a+Math.abs(variance(x.o)),0)),'Units short or over on provisions waiting','k-sky',"TAB.fin='queue';render()")}
   </div><div style="height:14px"></div>
   <div class="tabs">
     <button class="${t==='queue'?'on':''}" onclick="TAB.fin='queue';render()">Awaiting check (${wait.length})</button>
     <button class="${t==='query'?'on':''}" onclick="TAB.fin='query';render()">Queries with branch (${qry.length})</button>
     <button class="${t==='done'?'on':''}" onclick="TAB.fin='done';render()">Closed by finance (${done.length})</button>
   </div>
   <div class="toolbar">
     <select class="inp" onchange="FILTER.fk=this.value;render()"><option value="">All transaction types</option>${Object.entries(FIN_KINDS).map(([k,v])=>`<option value="${k}" ${fk===k?'selected':''}>${v.lb}</option>`).join('')}</select>
     <select class="inp" onchange="FILTER.fb=this.value;render()"><option value="">All branches</option>${opts(USER_BRANCHES,fb)}</select>
     ${t==='queue'&&finCanAct()?`<button class="btn teal sm" ${WIZ.finSel.length?'':'disabled'} onclick="finBulkForm()">Approve &amp; close selected (${WIZ.finSel.length})</button>`:''}
     <span style="flex:1"></span><button class="btn ghost sm" onclick="exportFinance()">Export CSV</button>
   </div>
   ${t==='done'?finDoneTable(list):finQueueTable(list,t)}`;
}
function finQueueTable(list,t){
  const sel=t==='queue'&&finCanAct();
  if(!list.length) return `<div class="panel">${emptyBox(t==='queue'?'Nothing waiting for finance':'No open queries',
    t==='queue'?'Finished transactions appear here as soon as the branch completes them.':'Queries you raise wait here for the branch answer.')}</div>`;
  return `<div class="panel"><div class="tbl-scroll"><table>
   <thead><tr>${sel?`<th style="width:28px"><input type="checkbox" aria-label="Select all" onchange="finSelAll(this.checked)" ${list.every(x=>WIZ.finSel.includes(x.k+'|'+x.id))?'checked':''}></th>`:''}
    <th>Transaction</th><th>Branch</th><th>Customer / site / vendor</th><th>Figures</th><th>Ready since</th><th>${t==='query'?'Query':'Note'}</th><th></th></tr></thead>
   <tbody>${list.map(x=>{const qy=finQ(x.o);return `<tr>
     ${sel?`<td><input type="checkbox" aria-label="Select ${esc(x.id)}" ${WIZ.finSel.includes(x.k+'|'+x.id)?'checked':''} onchange="finSel('${x.k}|${x.id}',this.checked)"></td>`:''}
     <td><b>${esc(x.id)}</b><small>${FIN_KINDS[x.k].lb}</small></td><td>${esc(x.branch||'—')}</td>
     <td><small>${esc(x.who)}</small>${refMini(x.o)}</td><td><small>${x.fig}</small></td>
     <td class="mono"><small>${x.since?fmtD(x.since):'—'}</small></td>
     <td><small>${qy?`<b>${esc(qy.txt)}</b><br>${esc(userName(qy.by))} · ${fmtD(qy.at)}`:esc(x.note||'')}</small></td>
     <td class="nowrap">${finCanAct()?`<button class="btn sm" onclick="finCheck('${x.k}','${x.id}')">Check</button>`
       :qy&&finOwner(x.k,x.o)?`<button class="btn amber sm" onclick="finReplyForm('${x.k}','${x.id}')">Answer query</button>`
       :'<small class="muted">with finance</small>'}</td></tr>`;}).join('')}</tbody></table></div></div>`;
}
function finDoneTable(list){
  if(!list.length) return `<div class="panel">${emptyBox('Nothing closed by finance yet','Approved transactions are listed here with the remarks.')}</div>`;
  return `<div class="panel"><div class="tbl-scroll"><table>
   <thead><tr><th>Transaction</th><th>Branch</th><th class="num">Units</th><th>Closed</th><th>By</th><th>Finance remarks</th><th>Queries</th><th></th></tr></thead>
   <tbody>${list.map(x=>`<tr><td><b>${esc(x.id)}</b><small>${FIN_KINDS[x.k].lb}</small></td><td>${esc(x.branch||'—')}</td>
     <td class="num">${N(finQty(x.k,x.o))}</td><td class="mono"><small>${fmtD(finOf(x.o).at)}</small></td><td><small>${esc(userName(finOf(x.o).by))}</small></td>
     <td><small>${esc(finOf(x.o).remarks)}</small></td><td class="num">${N(finTrailOf(x.o).filter(h=>h.act==='Query').length)}</td>
     <td><button class="btn ghost sm" onclick="finCheck('${x.k}','${x.id}')">View</button></td></tr>`).join('')}</tbody></table></div></div>`;
}
function finSel(key,on){ WIZ.finSel=(WIZ.finSel||[]).filter(x=>x!==key); if(on) WIZ.finSel.push(key); render(); }
function finSelAll(on){
  const fb=FILTER.fb||'', fk=FILTER.fk||'';
  WIZ.finSel=on?finQueue().filter(x=>!finQ(x.o)&&(!fb||x.branch===fb)&&(!fk||x.k===fk)).map(x=>x.k+'|'+x.id):[];
  render();
}

/* ---------- the check ---------- */
function finFacts(k,o){
  const row=(a,b)=>`<div><span>${a}</span><b>${b}</b></div>`;
  if(k==='Provision'){
    const lines=o.items.map(i=>`<tr><td>${esc(matDesc(i))}${i.found?' <small>(found at site)</small>':''}</td><td class="num">${N(+i.qty||0)}</td>
      <td class="num">${N(itemColl(i))}</td><td>${isNil(i)?'<small>Nil '+N(nilQty(i))+' — '+esc((i.nil||{}).reason||'')+'</small>':''}</td>
      <td><small>${[...new Set((i.collected||[]).filter(c=>!isDraftC(c)).map(c=>c.cond))].map(esc).join(', ')||'—'}</small></td>
      <td class="num">${N((i.collected||[]).filter(c=>c.photo).length)}</td></tr>`).join('');
    return `<div class="meta" style="margin-bottom:12px">${row('Customer',esc(o.customer))}${row('Site',esc(o.site||'—'))}${row('Branch',esc(o.branch))}
      ${row('PO',esc(o.po||'—'))}${row('Provisioned',N(provQty(o)))}${row('Collected',N(collQty(o)))}${row('Variance',N(variance(o)))}
      ${row('Project',esc(o.pm||'—'))}${o.issueRef?row('Return against',esc(o.issueRef)):''}</div>
      <div class="tbl-scroll"><table><thead><tr><th>Line</th><th class="num">Provisioned</th><th class="num">Collected</th><th>Nil at site</th><th>Condition</th><th class="num">Photos</th></tr></thead>
      <tbody>${lines}</tbody></table></div>`;
  }
  if(k==='Additional') return `<div class="meta" style="margin-bottom:12px">${row('Customer',esc(o.customer||'—'))}${row('Site',esc(o.site||'—'))}
      ${row('Branch',esc(o.branch))}${row('Date',fmtD(o.date))}${row('Recorded by',esc(userName(o.by)))}${row('Engineer',esc(o.engineer||'—'))}
      ${row('Units',N(addlQty(o)))}${row('Photo',o.photo?'yes':'—')}${o.bulk?row('Source','bulk upload'):''}</div>
      ${o.remarks?`<p class="hint" style="margin-top:0">${esc(o.remarks)}</p>`:''}
      <div class="tbl-scroll"><table><thead><tr><th>Material</th><th>Code</th><th class="num">Qty</th><th>Condition</th><th>Remarks</th></tr></thead>
      <tbody>${addlLines(o).map(l=>`<tr><td>${esc(matDesc(l))}</td><td class="mono">${esc(l.code||'—')}</td><td class="num">${N(l.qty)}</td><td>${tag(l.cond)}</td><td><small>${esc(l.remarks||'')}</small></td></tr>`).join('')}</tbody></table></div>`;
  if(k==='Scrap') return `<div class="meta" style="margin-bottom:12px">${row('Branch',esc(o.branch))}${row('Status',esc(o.status))}
      ${row('Vendor',esc(o.vendor||'—'))}${row('Pickup',o.pickupDate?fmtD(o.pickupDate):'—')}${row('Weight',esc(o.weight||'—'))}
      ${row('Certificate',esc(o.certificate||'—'))}${row('Invoice',esc(o.invoice||'—'))}${row('Units',N(finQty('Scrap',o)))}</div>
      <div class="grid g3">
       <div class="fg"><label class="f">Scrap value (₹)</label><input class="inp" id="fn_val" type="number" min="0" value="${+o.value||0}" ${finCanAct()&&o.status!=='Closed'?'':'disabled'}></div>
       <div class="fg"><label class="f">Invoice number</label><input class="inp" id="fn_inv" value="${esc(o.invoice||'')}" ${finCanAct()&&o.status!=='Closed'?'':'disabled'}></div>
       <div class="fg"><label class="f">Payment</label><select class="inp" id="fn_pay" ${finCanAct()&&o.status!=='Closed'?'':'disabled'}>${opts(['Unpaid','Paid'],o.payment||'Unpaid')}</select></div></div>
      <small>${o.lines.map(l=>esc(l.desc)+' × '+N(l.qty)).join(' · ')}</small>`;
  return `<div class="meta" style="margin-bottom:12px">${row('Issue',esc(o.id))}${row('Return',esc(o.retRef||'—'))}${row('Branch',esc(o.branch))}
      ${row('Site',esc(o.site||'—'))}${row('Issued',N(issQty(o)))}${row('Returned',N(retQty(o)))}${row('Unserviceable',N(retDmg(o)))}${row('DC',esc(o.dcNo||'—'))}</div>`;
}
function finHistory(o){
  const h=finTrailOf(o);
  if(!h.length) return '';
  return `<div class="section-h">Finance trail</div><ul class="log">${h.map(x=>`<li><b>${esc(x.act)} · ${esc(userName(x.by))} · ${fmtD(x.at)}</b><span>${esc(x.txt)}</span></li>`).join('')}</ul>`;
}
function finCheck(k,id){
  const o=finRec(k,id); if(!o) return;
  const fo=finOf(o)||{}, closed=fo.status==='Approved', qy=finQ(o), act=finCanAct()&&!closed;
  const warn=[];
  if(k==='Provision'){
    if(variance(o)) warn.push(`Collected ${variance(o)>0?'short':'over'} by ${N(Math.abs(variance(o)))} unit(s).`);
    if(o.items.some(i=>(i.collected||[]).some(isDraftC))) warn.push('Draft collection entries still open on this provision.');
    const moving=routeOf(o).find(n=>n.st==='cur'&&!['audit','close'].includes(n.k));
    if(moving) warn.push('Material still moving: '+moving.lb+' — '+moving.next+'. Closing is the financial sign-off; the material keeps flowing on its own screens.');
  }
  if(k==='Scrap'&&!o.certificate) warn.push('No disposal certificate entered.');
  if(k==='Scrap'&&!(+o.value)) warn.push('No scrap value entered.');
  dialog((closed?'Closed by finance — ':'Finance check — ')+id,`
    ${refBar(o,'Reference identifiers')}
    ${finFacts(k,o)}
    ${warn.length?`<div class="banner amber" style="margin-top:12px"><b>Check before approving</b><ul style="margin:6px 0 0 18px;padding:0">${warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>`:''}
    ${qy?`<div class="banner red" style="margin-top:12px"><b>Query open with ${esc(o.branch||'the branch')}</b><p>${esc(qy.txt)}</p></div>`:''}
    ${finHistory(o)}
    ${closed?`<div class="banner" style="margin-top:12px"><b>Approved &amp; closed by ${esc(userName(fo.by))} on ${fmtD(fo.at)}</b><p>${esc(fo.remarks)}</p></div>`
      :act?`<div class="fg" style="margin-top:12px"><label class="f req">Finance remarks</label>
        <textarea class="inp" id="fn_rm" rows="3" placeholder="What was checked — documents, values, variance accepted or why it is queried"></textarea>
        <div class="fieldhint">Mandatory. Saved on the record and shown to everyone who opens it.</div></div>`:''}`,
    `${k==='Provision'?`<button class="btn ghost" onclick="closeDlg();go('collect');openProv('${id}')">Open provision</button>`:''}
     <span style="flex:1"></span><button class="btn ghost" onclick="closeDlg()">${act?'Cancel':'Close'}</button>
     ${act&&!qy?`<button class="btn amber" onclick="finQuery('${k}','${id}')">Raise query to branch</button>`:''}
     ${act?`<button class="btn teal" onclick="finApprove('${k}','${id}')">Approve &amp; close</button>`:''}`,true);
}
function finRemarks(){
  const r=(val('fn_rm')||'').trim();
  if(r.length<5){ toast('Finance remarks needed','Write what was checked (at least a few words).'); const e=document.getElementById('fn_rm'); if(e) e.focus(); return null; }
  return r;
}
function finTrail(o,act,txt){ const f=finStore(o); f.history.push({act,by:ME.id,at:stamp(),txt}); return f; }
function finClose(k,o,remarks){
  const f=finStore(o);
  if(f.query) f.query.open=false;
  finTrail(o,'Approved',remarks);
  Object.assign(f,{status:'Approved',remarks,by:ME.id,at:stamp()});
  if(k==='Additional'){ /* the entry stays as recorded; the decision lives in its finance record */ }
  else if(k==='Provision'){
    o.status='Closed'; o.closedAt=today(); o.closedBy=ME.id;
    logP(o,'Finance approved & closed — '+remarks);
  } else if(k==='Scrap'){
    o.status='Closed'; o.closedAt=today(); o.closedBy=ME.id;
    o.log=o.log||[]; o.log.push({t:stamp(),by:ME.id,txt:'Finance verified & closed — '+remarks});
  } else {
    o.closed=true; o.closedAt=today(); o.closedBy=ME.id;
  }
  logSys(FIN_KINDS[k].lb+' '+o.id+' closed by finance — '+remarks);
}
function finApprove(k,id){
  const o=finRec(k,id); if(!o) return;
  const r=finRemarks(); if(!r) return;
  if(k==='Scrap'){ o.value=numv('fn_val'); o.invoice=val('fn_inv'); o.payment=val('fn_pay'); }
  finClose(k,o,r);
  WIZ.finSel=(WIZ.finSel||[]).filter(x=>x!==k+'|'+id);
  save(); closeDlg(); render(); toast('Approved & closed',id+' is closed with your remarks.');
}
function finQuery(k,id){
  const o=finRec(k,id); if(!o) return;
  const r=finRemarks(); if(!r) return;
  const f=finTrail(o,'Query',r);
  f.status='Query'; f.query={open:true,txt:r,by:ME.id,at:stamp()};
  if(k==='Provision') logP(o,'Finance query — '+r);
  else if(k==='Scrap'){ o.log=o.log||[]; o.log.push({t:stamp(),by:ME.id,txt:'Finance query — '+r}); }
  const to=USERS.filter(u=>u.active!==false&&finOwner(k,o,u)&&u.role!=='Admin').map(u=>u.email).filter(Boolean).join(', ');
  notify(to,'[Buyback] Finance query on '+id,'HO Finance Audit has a query on '+FIN_KINDS[k].lb.toLowerCase()+' '+id+':\n\n'+r+'\n\nPls answer it from Request tracking in the portal.');
  logSys('Finance query on '+o.id+' — '+r);
  WIZ.finSel=(WIZ.finSel||[]).filter(x=>x!==k+'|'+id);
  save(); closeDlg(); TAB.fin='query'; render(); toast('Query raised',id+' is with '+(o.branch||'the branch')+' for an answer.');
}
function finReplyForm(k,id){
  const o=finRec(k,id), qy=finQ(o); if(!o||!qy) return;
  dialog('Answer finance query — '+id,`
    <div class="banner red"><b>Query from ${esc(userName(qy.by))} · ${fmtD(qy.at)}</b><p>${esc(qy.txt)}</p></div>
    ${finFacts(k,o)}
    ${finHistory(o)}
    <div class="fg" style="margin-top:12px"><label class="f req">Your answer</label>
      <textarea class="inp" id="fn_ans" rows="3" placeholder="Explain, or say what you corrected"></textarea></div>
    <div class="hint">If figures need correcting, correct them on the record first, then answer here. The transaction goes back to finance for approval.</div>`,
    `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn" onclick="finReply('${k}','${id}')">Send answer to finance</button>`,true);
}
function finReply(k,id){
  const o=finRec(k,id), qy=finQ(o); if(!o||!qy) return;
  const a=(val('fn_ans')||'').trim();
  if(a.length<3) return toast('Answer needed','Write your answer to the query.');
  if(k==='Additional'){            // the branch may not write finance records — the answer goes on its own entry
    o.finReplies=o.finReplies||[]; o.finReplies.push({queryAt:qy.at,txt:a,by:ME.id,at:stamp()});
  } else {
    qy.open=false; qy.answer=a; qy.answeredBy=ME.id; qy.answeredAt=stamp();
    o.fin.history.push({act:'Answer',by:ME.id,at:stamp(),txt:a}); o.fin.status='Pending';
  }
  if(k==='Provision') logP(o,'Finance query answered — '+a);
  else if(k==='Scrap'){ o.log=o.log||[]; o.log.push({t:stamp(),by:ME.id,txt:'Finance query answered — '+a}); }
  notify(USERS.filter(u=>u.role==='Audit'&&u.active!==false).map(u=>u.email).filter(Boolean).join(', '),
    '[Buyback] Finance query answered — '+id,ME.name+' answered: '+a);
  save(); closeDlg(); render(); toast('Answer sent',id+' is back with finance.');
}
function finBulkForm(){
  const sel=(WIZ.finSel||[]).map(s=>s.split('|')).map(([k,id])=>({k,id,o:finRec(k,id)})).filter(x=>x.o&&!finQ(x.o));
  if(!sel.length) return;
  const vary=sel.filter(x=>x.k==='Provision'&&variance(x.o));
  dialog('Approve & close '+sel.length+' transaction(s)',`
    <p style="margin:0 0 10px">${sel.map(x=>'<b>'+esc(x.id)+'</b>').join(', ')}</p>
    ${vary.length?`<div class="banner amber"><b>${vary.length} with a variance</b><p>${vary.map(x=>esc(x.id)+' ('+N(variance(x.o))+')').join(', ')} — the same remarks are saved on each.</p></div>`:''}
    <div class="fg"><label class="f req">Finance remarks</label><textarea class="inp" id="fn_rm" rows="3" placeholder="Saved on every selected transaction"></textarea></div>`,
    `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn teal" onclick="finBulk()">Approve &amp; close all</button>`);
}
function finBulk(){
  const r=finRemarks(); if(!r) return;
  const sel=(WIZ.finSel||[]).map(s=>s.split('|')).map(([k,id])=>({k,o:finRec(k,id)})).filter(x=>x.o&&!finQ(x.o));
  sel.forEach(x=>finClose(x.k,x.o,r));
  WIZ.finSel=[]; save(); closeDlg(); render(); toast('Approved & closed',sel.length+' transaction(s) closed with your remarks.');
}
function exportFinance(){
  const rows=[csvRow(['Transaction','Type','Branch','Units','Finance status','Remarks','Closed / raised by','Date','Queries raised','Last query','Last answer'])];
  finQueue().concat(finClosed()).forEach(x=>{const f=finOf(x.o)||{}, h=finTrailOf(x.o), lq=h.filter(e=>e.act==='Query').pop(), la=h.filter(e=>e.act==='Answer').pop();
    rows.push(csvRow([x.id,FIN_KINDS[x.k].lb,x.branch,finQty(x.k,x.o),f.status==='Approved'?'Closed':finQ(x.o)?'Query with branch':'Awaiting check',
      f.remarks||'',f.by?userName(f.by):'',f.at||'',h.filter(e=>e.act==='Query').length,lq?lq.txt:'',la?la.txt:'']));});
  dl('finance_closure_'+today()+'.csv',rows.join('\n'));
}
