/* Module 16 – reports
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 16 — REPORTS
   ============================================================ */
/* The third entry, where present, limits the report to the roles that may see
   the records behind it. A report built on the provision register is shown only
   to the roles that may see provisions at all. */
const PROV_R=['ProjectHead','Project','Branch','Audit','Admin'];
const HEAD_R=['ProjectHead','Project','Branch','BranchTRCE','HOTRCE','Audit','Admin'];
const REPORTS=[
 ['ret','Pending returns',['Branch','Audit','Admin']],
 ['recon','Receipt reconciliation',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['bcoll','Branch collection',PROV_R],
 ['hov','Bench handovers',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['pvc','Provision vs collection',PROV_R],['var','Collection variance',PROV_R],
 ['addl','Additional material',PROV_R],
 ['trce','TRCE inventory',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['scrap','Scrap inventory',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['rep','Repair history',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['reuse','Reusable inventory',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['stock','Branch stock',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['issue','Material re-issue',['Branch','Audit','Admin']],
 ['ibt','Inter branch transfer',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['age','Inventory ageing',['Branch','BranchTRCE','HOTRCE','Audit','Admin']],
 ['aud','Audit variance',['ProjectHead','Branch','Audit','Admin']],
 ['disp','Scrap disposal register',['Branch','HOTRCE','Audit','Admin']]
];
const myReports=()=>REPORTS.filter(r=>!r[2]||r[2].indexOf(ME.role)>=0);
function viewReports(){
  const R=myReports();
  /* a report the role may not see is never left selected */
  if(!R.some(r=>r[0]===TAB.rep)) TAB.rep=R.length?R[0][0]:'';
  const t=TAB.rep;
  document.getElementById('pgActions').innerHTML=
    `<button class="btn ghost sm" onclick="exportReport()">Export Excel (CSV)</button>
     <button class="btn ghost sm" onclick="printReport()">Export PDF</button>`;
  return `<div class="tabs">${R.map(([k,l])=>`<button class="${t===k?'on':''}" onclick="TAB.rep='${k}';render()">${l}</button>`).join('')}</div>
   <div class="panel"><div class="tbl-scroll" id="repTable">${reportTable(t)}</div></div>`;
}
function reportRows(t){
  const br=stockScope();
  const P=DB.provisions.filter(scopeProv);
  if(t==='ret') return {h:['Issue','DC number','Return provision','Branch'].concat(refCsvHead,['Site / project','Material','Issued','Returned','Pending','Issue date','Expected return','Responsible','Status','Damaged on return']),
    r:DB.issues.filter(i=>['Admin','Audit'].includes(ME.role)||i.branch===ME.branch).flatMap(i=>i.lines.map((l,ix)=>
      [i.id,i.dcNo||'',i.retRef||'',i.branch].concat(refCsvRow(i),[i.site||i.siteId||'',l.desc,l.qty,lineReturned(i,ix),(+l.qty)-lineReturned(i,ix),
       i.date,i.expReturn||'',i.issuedTo||i.engineer||'',retStatus(i),
       (i.returns||[]).reduce((a,r)=>a+((r.lines[ix]||{}).damaged||0),0)])))};
  if(t==='recon') return {h:['Transfer','From','To'].concat(refCsvHead,['Material','Type','Transferred','Received','Not received',
      'Receipt remarks','Damaged','Usable','Condition','Damage remarks','Received by','Received on','Outcome','Status']),
    r:DB.transfers.filter(inScopeTrf).filter(x=>x.receipt).flatMap(x=>x.lines.map(l=>[x.id,x.fromBranch,x.toBranch].concat(refCsvRow(l),[
      l.desc,l.cat,l.qtySent,l.qtyDeclared||0,l.qtyNotRecd||0,l.recvRemarks||'',l.qtyDamaged||0,l.qtyGood||0,l.physCond||'',
      (l.damages||[]).map(y=>y.qty+' — '+y.desc).join('; '),
      (x.receipt||{}).receiver||'',(x.receipt||{}).date||'',(x.receipt||{}).outcome||'',x.status])))};
  if(t==='bcoll') return {h:['Provision','Customer','Branch'].concat(refCsvHead,['Source','Material','Category','Qty','Condition','Date','Recorded by']),
    r:DB.provisions.filter(scopeProv).flatMap(p=>p.items.flatMap(i=>(i.collected||[]).map(c=>
       [p.id,p.customer,p.branch].concat(refCsvRow(p),[i.found?'Found at site':'Provisioned',
        matDesc(i),i.cat,c.qty,c.cond,c.date,userName(c.by)]))))
      .concat(DB.provisions.filter(scopeProv).flatMap(p=>p.items.filter(isNil).map(i=>
       [p.id,p.customer,p.branch].concat(refCsvRow(p),['Nil at site',matDesc(i),i.cat,0,
        'Not collected — '+i.nil.reason,i.nil.date,userName(i.nil.by)]))))
      .concat(DB.additional.filter(a=>!stockScope()||a.branch===stockScope()).flatMap(a=>addlLines(a).map(l=>
       [a.id,a.customer,a.branch].concat(refCsvRow(a),['Additional',matDesc(l),l.cat,l.qty,l.cond,a.date,userName(a.by)]))))};
  if(t==='hov') return {h:['Handover','Ticket'].concat(refCsvHead,['Material','Qty','Engineer','Handed over','Received on','Received by','Status']),
    r:HOVS().map(h=>[h.id,h.repairRef].concat(refCsvRow(h),[h.desc,h.qty,h.engineer,h.at,h.receivedAt||'',h.receiver||'',h.status]))};
  if(t==='pvc') return {h:['Provision'].concat(refCsvHead,['Customer','Branch','PO','Provisioned','Collected','Variance','Lines found at site','Lines nil at site','Units declared nil','Open shortfall lines','Status']),
    r:P.map(p=>[p.id].concat(refCsvRow(p),[p.customer,p.branch,p.po||'',provQty(p),collQty(p),variance(p),
      p.items.filter(i=>i.found).length,nilLines(p),p.items.reduce((a,i)=>a+nilQty(i),0),openShort(p),p.status]))};
  if(t==='var') return {h:['Provision','Branch'].concat(refCsvHead,['Material','Provisioned','Collected','Variance','Outcome','Reason not collected']),
    r:P.flatMap(p=>p.items.map(i=>{const d=(+i.qty)-itemColl(i);
      return [p.id,p.branch].concat(refCsvRow(p),[matDesc(i)+(i.found?' (found at site)':''),i.qty,itemColl(i),d,
        i.found?'Found at site — not provisioned'
        :isNil(i)?'Short — declared nil at site'
        :d===0?'Exact':d>0?'Short':'Over',
        isNil(i)?i.nil.reason:'']);}))};
  if(t==='addl') return {h:['Entry','Date','Branch'].concat(refCsvHead,['Customer','Site','Material','Category','Qty','Condition']),
    r:DB.additional.filter(a=>!br||a.branch===br).flatMap(a=>addlLines(a).map(l=>[a.id,a.date,a.branch]
      .concat(refCsvRow(a),[a.customer,a.site,matDesc(l),l.cat,l.qty,l.cond])))};
  if(t==='trce') return {h:['Branch','Location','Bucket'].concat(refCsvHead,['Source','Material','Category','Qty','Condition','Age (days)']),
    r:DB.stock.filter(s=>['BranchTRCE','HOTRCE'].includes(s.locType)&&(!br||s.branch===br))
      .map(s=>[s.branch,LOC[s.locType],s.bucket].concat(refCsvRow(s),[s.srcRef||'',matDesc(s),s.cat,s.qty,s.cond,days(s.createdAt)]))};
  if(t==='scrap') return {h:['Branch'].concat(refCsvHead,['Source','Material','Category','Qty','Age (days)']),
    r:DB.stock.filter(s=>s.bucket==='Scrap'&&(!br||s.branch===br)).map(s=>[s.branch].concat(refCsvRow(s),[s.srcRef||'',matDesc(s),s.cat,s.qty,days(s.createdAt)]))};
  if(t==='rep') return {h:['Ticket','Branch','Location'].concat(refCsvHead,['Material','Qty','Repaired (passed)','Failed testing','Condemned','Sent to HO','On bench',
      'Failure','Engineer','Opened','Status','Test','TAT (days)','Cost']),
    r:DB.repairs.filter(repScope).map(r=>[r.id,r.branch,LOC[r.loc]].concat(refCsvRow(r),[matDesc(r),r.qty,r.repairedQty||0,r.failedQty||0,r.scrapQty||0,r.hoQty||0,
      Math.max(0,(+r.qty)-repDone(r)),r.failure,r.engineer,r.openedAt,
      r.status,testOf(r),days(r.openedAt,r.closedAt),r.cost||0]))};
  if(t==='reuse') return {h:['Branch','Location'].concat(refCsvHead,['Source','Material','Category','Qty','Age (days)']),
    r:DB.stock.filter(s=>s.bucket==='Reusable'&&(!br||s.branch===br)).map(s=>[s.branch,LOC[s.locType]].concat(refCsvRow(s),[s.srcRef||'',matDesc(s),s.cat,s.qty,days(s.createdAt)]))};
  if(t==='stock') return {h:['Branch'].concat(refCsvHead,['Source','Material','Category','Qty','Condition','Age (days)']),
    r:stockAt('BranchService',br).map(s=>[s.branch].concat(refCsvRow(s),[s.srcRef||'',matDesc(s),s.cat,s.qty,s.cond,days(s.createdAt)]))};
  if(t==='issue') return {h:['Issue','Date','Branch','Customer'].concat(refCsvHead,['Engineer','Material','Qty','Return provision']),
    r:DB.issues.filter(i=>!br||i.branch===br).flatMap(i=>i.lines.map(l=>[i.id,i.date,i.branch,i.customer]
      .concat(refCsvRow(i),[i.engineer,l.desc,l.qty,i.provRef||''])))};
  if(t==='ibt') return {h:['Transfer','Type','From','To'].concat(refCsvHead,['Sent','Received','Variance','Despatch mode','Docket','Status']),
    r:DB.transfers.filter(inScopeTrf).map(x=>{const s=x.lines.reduce((a,l)=>a+ +l.qtySent,0),
      rr=x.lines.reduce((a,l)=>a+(l.qtyRecd==null?0:+l.qtyRecd),0), RR=refRoll(x.lines);
      return [x.id,TTYPE(x.type).label,x.fromBranch,x.toBranch].concat(refCsvRow(RR),[s,x.lines.some(l=>l.qtyRecd!=null)?rr:'',
        x.lines.some(l=>l.qtyRecd!=null)?rr-s:'',(x.dispatch||{}).courier||'',(x.dispatch||{}).docket||'',x.status]);})};
  if(t==='age'){const b=[[0,30],[31,60],[61,90],[91,99999]];
    return {h:['Branch','Location','Bucket','0–30','31–60','61–90','90+'],
      r:(()=>{const m={};DB.stock.filter(s=>s.locType!=='Disposed'&&(!br||s.branch===br)).forEach(s=>{
        const k=s.branch+'|'+s.locType+'|'+s.bucket; m[k]=m[k]||[0,0,0,0];
        const a=days(s.createdAt); const i=b.findIndex(x=>a>=x[0]&&a<=x[1]); m[k][i<0?3:i]+=s.qty;});
      return Object.entries(m).map(([k,v])=>{const p=k.split('|');return [p[0],LOC[p[1]],p[2],v[0],v[1],v[2],v[3]];});})()};}
  if(t==='aud') return {h:['Audit','Date','Scope','Branch'].concat(refCsvHead,['Auditor','System','Physical','Variance','Outcome']),
    r:DB.audits.map(a=>[a.id,a.date,a.scope,a.branch||'All'].concat(refCsvRow(a),[userName(a.by),a.system,a.physical,a.physical-a.system,a.outcome]))};
  return {h:['Request','Branch'].concat(refCsvHead,['Material','Qty','Vendor','Pickup date','Weight','Certificate','Invoice','Value','Payment','Status']),
    r:DB.scraps.map(s=>[s.id,s.branch].concat(refCsvRow(s),[s.lines.map(l=>l.desc+' × '+l.qty).join('; '),
      s.lines.reduce((a,l)=>a+ +l.qty,0),s.vendor,s.pickupDate,s.weight,s.certificate,s.invoice,s.value,s.payment,s.status]))};
}
function reportTable(t){
  const {h,r}=reportRows(t);
  if(!r.length) return emptyBox('Nothing to report','No rows in scope for this report.');
  const isNum=i=>r.every(row=>row[i]===''||row[i]===null||typeof row[i]==='number');
  return `<table><thead><tr>${h.map((x,i)=>`<th class="${isNum(i)?'num':''}">${esc(x)}</th>`).join('')}</tr></thead>
   <tbody>${r.map(row=>`<tr>${row.map((c,i)=>`<td class="${isNum(i)?'num':''}">${esc(c===null||c===undefined?'':c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

