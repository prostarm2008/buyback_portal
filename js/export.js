/* Export / print
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   EXPORT / PRINT
   ============================================================ */
const csvRow=a=>a.map(x=>`"${String(x??'').replace(/"/g,'""')}"`).join(',');
function dl(name,text){
  const b=new Blob([text],{type:'text/csv;charset=utf-8'}), u=URL.createObjectURL(b);
  const a=document.createElement('a'); a.href=u; a.download=name; a.click(); URL.revokeObjectURL(u);
  toast('Downloaded',name);
}
function exportProv(){
  const rows=[csvRow(['Provision'].concat(refCsvHead,['Customer','Address','Site','State','Branch','Region','PO','PO date',
    'Project ID','Project','PM','Expected','Provisioned','Collected','Variance','Lines found at site',
    'Lines nil at site','Units declared nil','Open shortfall lines','Status']))];
  DB.provisions.filter(scopeProv).forEach(p=>rows.push(csvRow([p.id].concat(refCsvRow(p),[p.customer,p.address,p.site,p.state,
    p.branch,p.region,p.po,p.poDate,p.projectId,p.projectName,p.pm,p.expDate,provQty(p),collQty(p),variance(p),
    p.items.filter(i=>i.found).length,nilLines(p),p.items.reduce((a,i)=>a+nilQty(i),0),openShort(p),p.status]))));
  dl('provisions_'+today()+'.csv',rows.join('\n'));
}
function exportAddl(){
  const br=stockScope();
  const rows=[csvRow(['Entry','Date','Branch'].concat(refCsvHead,['Customer','Site','Material','Material code','Category',
    'Qty','UOM','Condition','Routes to','Line remarks','Photo','Entry remarks','Recorded by']))];
  DB.additional.filter(a=>!br||a.branch===br).forEach(a=>addlLines(a).forEach(l=>rows.push(csvRow([a.id,a.date,a.branch]
    .concat(refCsvRow(a),[a.customer,a.site,matDesc(l),l.code||'',l.cat,l.qty,l.uom||'Nos',l.cond,BUCKET_OF(l.cond),
    l.remarks||'',a.photo,a.remarks,userName(a.by)])))));
  dl('additional_material_'+today()+'.csv',rows.join('\n'));
}
function exportStock(loc){
  const br=stockScope();
  const rows=[csvRow(['Branch','Location','Bucket'].concat(refCsvHead,['Material','Category','Qty','Condition','Source',
    'Customer','Site','Age (days)']))];
  DB.stock.filter(s=>s.locType===loc&&(!br||s.branch===br)).forEach(s=>rows.push(csvRow([s.branch,LOC[s.locType],s.bucket]
    .concat(refCsvRow(s),[matDesc(s),s.cat,s.qty,s.cond,s.srcRef||'',s.customer||'',s.site||'',days(s.createdAt)]))));
  dl(loc+'_inventory_'+today()+'.csv',rows.join('\n'));
}
function exportTrf(){
  const rows=[csvRow(['Transfer','Type','From','To'].concat(refCsvHead,['Provision ref','Material','Sent','Received',
    'Not received','Damaged','Usable','Variance','Despatch mode','Docket','Dispatch date','Received date','Status']))];
  DB.transfers.filter(inScopeTrf).forEach(t=>t.lines.forEach(l=>rows.push(csvRow([t.id,TTYPE(t.type).label,t.fromBranch,t.toBranch]
    .concat(refCsvRow(l),[l.provRef||'',l.desc,l.qtySent,l.qtyRecd==null?'':l.qtyRecd,l.qtyNotRecd==null?'':l.qtyNotRecd,
    l.qtyDamaged==null?'':l.qtyDamaged,l.qtyGood==null?'':l.qtyGood,l.qtyRecd==null?'':(l.qtyRecd-l.qtySent),
    (t.dispatch||{}).courier||'',(t.dispatch||{}).docket||'',(t.dispatch||{}).date||'',(t.receipt||{}).date||'',t.status])))));
  dl('transfers_'+today()+'.csv',rows.join('\n'));
}
function exportRepairs(){
  const rows=[csvRow(['Ticket','Branch','Location'].concat(refCsvHead,['Provision ref','Material','Qty','Repaired (passed)',
    'Failed testing','Condemned','Sent to HO','Still on bench','Failure','Engineer','Opened','Closed','TAT (days)','Test','Cost','Status']))];
  DB.repairs.filter(repScope).forEach(r=>rows.push(csvRow([r.id,r.branch,LOC[r.loc]].concat(refCsvRow(r),
    [r.provRef||'',matDesc(r),r.qty,r.repairedQty||0,r.failedQty||0,r.scrapQty||0,r.hoQty||0,
     Math.max(0,(+r.qty)-repDone(r)),r.failure,r.engineer,
     r.openedAt,r.closedAt||'',days(r.openedAt,r.closedAt),testOf(r),r.cost||0,r.status]))));
  dl('repair_history_'+today()+'.csv',rows.join('\n'));
}
function exportScrap(){
  const rows=[csvRow(['Request','Branch'].concat(refCsvHead,['Material','Qty','Vendor','Pickup date','Weight','Certificate','Invoice','Value','Payment','Status']))];
  DB.scraps.forEach(s=>rows.push(csvRow([s.id,s.branch].concat(refCsvRow(s),[s.lines.map(l=>l.desc+' × '+l.qty).join('; '),
    s.lines.reduce((a,l)=>a+ +l.qty,0),s.vendor,s.pickupDate,s.weight,s.certificate,s.invoice,s.value,s.payment,s.status]))));
  dl('scrap_register_'+today()+'.csv',rows.join('\n'));
}
function exportReport(){
  const t=TAB.rep||'pvc', {h,r}=reportRows(t);
  const name=(REPORTS.find(x=>x[0]===t)||['','report'])[1];
  dl(name.toLowerCase().replace(/[^a-z]+/g,'_')+'_'+today()+'.csv',[csvRow(h)].concat(r.map(csvRow)).join('\n'));
}
function printRef(o){const r=refOf(o||{});
  return `<table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:12px;background:#eef2f7">
   <tr>${REF_FIELDS.map(f=>`<td style="border:1px solid #bbb;padding:5px">
     <div style="font-size:9px;color:#555;text-transform:uppercase;letter-spacing:.06em">${REF_SHORT[f.k]}</div>
     <b>${esc(r[f.k]||'\u2014')}</b></td>`).join('')}</tr></table>`;}
function printShell(title,inner){
  document.getElementById('printArea').innerHTML=`
   <div style="font-family:Arial,sans-serif;color:#111">
    <div style="border-bottom:3px solid #0b3f7a;padding-bottom:10px;margin-bottom:16px">
      <img src="${LOGO}" style="width:220px"><h1 style="margin:10px 0 2px">${title}</h1>
      <div style="color:#555">Generated ${fmtD(today())} by ${esc(ME.name)} · ${ROLE_LABEL[ME.role]}</div></div>
    ${inner}</div>`;
  const st=document.createElement('style'); st.id='pst';
  st.textContent='#printArea th,#printArea td{border:1px solid #bbb;padding:4px;text-align:left;font-size:11px}#printArea th{background:#eef2f7}#printArea table{width:100%;border-collapse:collapse}';
  document.head.appendChild(st);
  window.print();
  setTimeout(()=>{const e=document.getElementById('pst'); if(e) e.remove();},600);
}
function printReport(){
  const t=TAB.rep||'pvc', name=(REPORTS.find(x=>x[0]===t)||['','Report'])[1];
  printShell(name,reportTable(t));
}
function printTrf(id){
  const t=trfById(id), T=TTYPE(t.type);
  printShell('Transfer note — '+t.id,
   printRef(refRoll(t.lines))+`
   <table style="width:100%;border-collapse:collapse;margin-bottom:14px">
    <tr><td style="border:none"><b>Type</b></td><td style="border:none">${esc(T.label)}</td>
        <td style="border:none"><b>Status</b></td><td style="border:none">${esc(t.status)}</td></tr>
    <tr><td style="border:none"><b>From</b></td><td style="border:none">${esc(t.fromBranch)} · ${LOC[t.fromLoc]}</td>
        <td style="border:none"><b>To</b></td><td style="border:none">${esc(t.toBranch)} · ${LOC[t.toLoc]}</td></tr>
    <tr><td style="border:none"><b>Dispatch</b></td><td style="border:none">${t.dispatch?fmtD(t.dispatch.date):'—'}</td>
        <td style="border:none"><b>Despatch mode / docket</b></td><td style="border:none">${t.dispatch?esc(t.dispatch.courier+' / '+(t.dispatch.docket||'—')):'—'}</td></tr>
    <tr><td style="border:none"><b>Packages</b></td><td style="border:none">${t.dispatch?N(t.dispatch.packages):'—'}</td>
        <td style="border:none"><b>Weight</b></td><td style="border:none">${t.dispatch?esc(t.dispatch.weight||'—'):'—'}</td></tr></table>
   <table><thead><tr><th>Material</th><th>Reference</th><th>Category</th><th>Condition</th><th>Sent</th><th>Received</th></tr></thead>
    <tbody>${t.lines.map(l=>`<tr><td>${esc(l.desc)}${l.serial?'<br><small>'+esc(l.serial)+'</small>':''}</td>
      <td style="font-size:10px">${esc(refLine(l)||l.provRef||'—')}</td>
      <td>${esc(l.cat)}</td><td>${esc(l.cond)}</td>
      <td>${N(l.qtySent)}</td><td>${l.qtyRecd==null?'':N(l.qtyRecd)}</td></tr>`).join('')}
     <tr><td colspan="4"><b>Total</b></td><td><b>${N(t.lines.reduce((a,l)=>a+ +l.qtySent,0))}</b></td>
       <td><b>${t.lines.some(l=>l.qtyRecd!=null)?N(t.lines.reduce((a,l)=>a+(l.qtyRecd||0),0)):''}</b></td></tr></tbody></table>
   <div style="margin-top:46px;display:flex;justify-content:space-between;color:#555;font-size:12px">
     <div style="border-top:1px solid #999;padding-top:5px;width:30%">Dispatched by</div>
     <div style="border-top:1px solid #999;padding-top:5px;width:30%">Courier</div>
     <div style="border-top:1px solid #999;padding-top:5px;width:30%">Received &amp; verified by</div></div>`);
}

