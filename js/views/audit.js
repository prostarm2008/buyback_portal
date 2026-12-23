/* Module 14 – audit management
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 14 — AUDIT MANAGEMENT
   ============================================================ */
function viewAudit(){
  const t=TAB.aud==='queue'?'records':(TAB.aud||'records');
  document.getElementById('pgActions').innerHTML=`<button class="btn" onclick="auditForm()">New audit</button>`;
  const q=DB.provisions.filter(p=>p.status==='Fully Collected');
  const scopes=['Collection Inventory','TRCE Inventory','Service Inventory','In Transit Inventory','Scrap Inventory'];
  const snap=s=>{
    if(s==='Collection Inventory') return sumQty(stockAt('BranchCollection'));
    if(s==='TRCE Inventory') return sumQty(DB.stock.filter(x=>['BranchTRCE','HOTRCE'].includes(x.locType)));
    if(s==='Service Inventory') return sumQty(stockAt('BranchService'));
    if(s==='In Transit Inventory') return sumQty(DB.transfers.filter(x=>['Dispatched','In Transit'].includes(x.status)).flatMap(x=>x.lines.map(l=>({qty:l.qtySent}))));
    return sumQty(DB.stock.filter(x=>x.bucket==='Scrap'));
  };
  return `<div class="banner"><b>HO Finance Audit</b>
    <p>Verify any inventory pool against the system position, record variance and attachments, then approve, flag a variance or call for investigation.
    Closing individual transactions — provisions, return provisions, scrap disposals — is done one by one with remarks on
    <a onclick="go('fin')" style="cursor:pointer"><b>Finance check &amp; closure</b></a> (${N(q.length)} provision(s) waiting).</p></div>
   <div class="tabs">
     <button class="${t==='records'?'on':''}" onclick="TAB.aud='records';render()">Audit records (${invAudits().length})</button>
     <button class="${t==='pos'?'on':''}" onclick="TAB.aud='pos';render()">Inventory position</button>
   </div>
   ${t==='records'?`<div class="panel"><div class="tbl-scroll"><table>
      <thead><tr><th>Audit</th><th>Date</th><th>Scope</th><th>Branch</th><th>Auditor</th><th class="num">System</th><th class="num">Physical</th><th class="num">Variance</th><th>Outcome</th></tr></thead>
      <tbody>${invAudits().length?invAudits().map(a=>`<tr><td><b>${a.id}</b></td><td class="mono">${fmtD(a.date)}</td>
        <td>${esc(a.scope)}</td><td>${esc(a.branch||'All')}</td><td><small>${esc(userName(a.by))}</small></td>
        <td class="num">${N(a.system)}</td><td class="num">${N(a.physical)}</td>
        <td class="num" style="font-weight:600;color:${a.system===a.physical?'var(--teal)':'var(--red)'}">${N(a.physical-a.system)}</td>
        <td>${tag(a.outcome)}</td></tr>`).join('')
        :`<tr><td colspan="9">${emptyBox('No audits recorded','Run one from the New audit button.')}</td></tr>`}</tbody></table></div></div>`
    :`<div class="panel"><div class="tbl-scroll"><table><thead><tr><th>Inventory pool</th><th class="num">System quantity</th><th>Last audited</th></tr></thead>
      <tbody>${scopes.map(s=>{const last=invAudits().filter(a=>a.scope===s).sort((a,b)=>b.date.localeCompare(a.date))[0];
        return `<tr><td><b>${s}</b></td><td class="num">${N(snap(s))}</td>
         <td>${last?fmtD(last.date)+' · '+esc(last.outcome):'<span style="color:var(--muted)">never</span>'}</td></tr>`;}).join('')}
      </tbody></table></div></div>`}`;
}
function auditForm(){
  const scopes=['Collection Inventory','TRCE Inventory','Service Inventory','In Transit Inventory','Scrap Inventory'];
  dialog('New audit',`
   <div class="formsec">Audit scope</div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Audit scope</label><select class="inp" id="a_sc">${opts(scopes)}</select></div>
    <div class="fg"><label class="f">Branch</label><select class="inp" id="a_br"><option value="">All branches</option>${opts(BRANCHES)}</select></div>
    <div class="fg"><label class="f req">Audit date</label><input class="inp" id="a_d" type="date" value="${today()}"></div>
    <div class="fg"><label class="f req">Physical count</label><input class="inp" id="a_ph" type="number" min="0" value="0">
      <div class="fieldhint">Counted on the floor; the system figure is read off the scope above</div></div>
   </div>
   <div class="formsec">Reference identifiers<span>Optional — fill them when the audit is against one case</span></div>
   ${refForm({},'a_',false)}
   <div class="formsec">Evidence</div>
   <div class="fg"><label class="f">Remarks</label><textarea class="inp" id="a_rm" rows="3" placeholder="what was counted, what did not tally and why"></textarea></div>
   <div class="fg"><label class="f">Attachments</label><input class="inp" type="file" id="a_f" multiple></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn red" onclick="saveAudit('Investigation Required')">Investigation required</button>
    <button class="btn amber" onclick="saveAudit('Variance Found')">Variance found</button>
    <button class="btn teal" onclick="saveAudit('Approved')">Approve</button>`);
}
function saveAudit(outcome){
  const sc=val('a_sc'), br=val('a_br'), f=document.getElementById('a_f');
  const sys=(()=>{
    const f2=x=>!br||x.branch===br;
    if(sc==='Collection Inventory') return sumQty(stockAt('BranchCollection').filter(f2));
    if(sc==='TRCE Inventory') return sumQty(DB.stock.filter(x=>['BranchTRCE','HOTRCE'].includes(x.locType)&&f2(x)));
    if(sc==='Service Inventory') return sumQty(stockAt('BranchService').filter(f2));
    if(sc==='In Transit Inventory') return sumQty(DB.transfers.filter(x=>['Dispatched','In Transit'].includes(x.status)).flatMap(x=>x.lines.map(l=>({qty:l.qtySent}))));
    return sumQty(DB.stock.filter(x=>x.bucket==='Scrap'&&f2(x)));
  })();
  const a=Object.assign({id:'AUD-'+YR()+'-'+nextNo('aud',4),scope:sc,branch:br,date:val('a_d')||today(),
    by:ME.id,system:sys,physical:numv('a_ph'),remarks:val('a_rm'),outcome,at:stamp(),
    files:f&&f.files?[...f.files].map(x=>x.name):[]},refRead('a_'));
  DB.audits.unshift(a);
  logSys('Audit '+a.id+' on '+sc+(br?' at '+br:'')+' — system '+N(sys)+', physical '+N(a.physical)+'. '+outcome+'.'+
    (refLine(a)?' Reference — '+refLine(a)+'.':''));
  /* 2.0.5 — an inventory audit no longer closes provisions in bulk: each transaction is closed on
     Finance check & closure with the finance remarks */
  save(); closeDlg(); TAB.aud='records'; render();
  toast('Audit recorded',outcome+'. Variance '+N(a.physical-sys)+' units.');
}

