/* Module 3 – additional collection and bulk upload
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 3 — ADDITIONAL COLLECTION
   ============================================================ */
/* finance status of an entry (2.0.6) */
function addlFinTag(a){
  const f=finOf(a), q=finQ(a);
  if(f&&f.status==='Approved') return `<small style="color:var(--teal)">Finance closed · ${fmtD(f.at)}</small>`;
  if(q) return finOwner('Additional',a)?`<button class="btn amber sm" style="margin-top:4px" onclick="finReplyForm('Additional','${a.id}')">Answer finance query</button>`
    :'<small style="color:var(--red)">Finance query open</small>';
  return finCanAct()?`<button class="btn ghost sm" style="margin-top:4px" onclick="finCheck('Additional','${a.id}')">Finance check</button>`:'<small class="muted">With finance</small>';
}
function viewAddl(){
  document.getElementById('pgActions').innerHTML=
    `<button class="btn ghost sm" onclick="addlBulkForm()">Bulk upload</button>
     <button class="btn amber" onclick="newAddl()">➕ Additional material</button>`;
  const br=stockScope();
  const list=DB.additional.filter(a=>!br||a.branch===br);
  const allLines=list.flatMap(a=>addlLines(a));
  const q=c=>allLines.filter(l=>l.cond===c||(c==='Need Repair'&&l.cond==='Repairable')).reduce((x,l)=>x+ +l.qty,0);
  const chk=q(CHECK_COND);
  return `<div class="banner"><b>Additional collection — not covered by any provision</b>
    <p>One entry per site visit, carrying every material line collected at that site. Flagged <b>Additional Material = YES</b>
    and shown separately in every dashboard and report.</p></div>
   <div class="kpis">
    ${kpi('Site entries',list.length,br||'All branches',null,"goTo('addl')")}
    ${kpi('Material lines',allLines.length,N(allLines.reduce((x,l)=>x+ +l.qty,0))+' units','k-amber',"goTo('addl')")}
    ${kpi('Working',N(q('Working')),'Straight into branch service stock','k-teal',"goTo('service','svc','stock')")}
    ${kpi('For TRCE',N(q('Need Repair')+q('Scrap')+chk),`${N(q('Need Repair'))} repair · ${N(q('Scrap'))} scrap · ${N(chk)} to check`,'k-red',"goTo('handover')")}
   </div><div style="height:14px"></div>
   ${panel('Additional collection register','Site header with its material lines',
    `<div class="tbl-scroll"><table><thead><tr><th>Entry / date</th><th>Reference identifiers</th><th>Customer / site</th>
     ${!br?'<th>Branch</th>':''}<th>Material</th><th>Code</th><th>Category</th><th class="num">Qty</th><th>UOM</th><th>Condition</th><th>By</th></tr></thead>
     <tbody>${list.length?list.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(a=>{
       const L=addlLines(a);
       return L.map((l,ix)=>`<tr class="${ix?'sub':''}">
        ${ix?'<td></td><td></td><td></td>'+(!br?'<td></td>':''):
          `<td><b>${a.id}</b><small>${fmtD(a.date)}</small>${addlFinTag(a)}</td>
           <td>${refMini(a,true)}</td>
           <td><b>${esc(a.customer)}</b><small>${esc(a.site)}${a.remarks?' · '+esc(a.remarks):''}</small></td>
           ${!br?`<td>${esc(a.branch)}</td>`:''}`}
        <td><b>${esc(matDesc(l))}</b>${l.remarks?`<small>${esc(l.remarks)}</small>`:''}</td>
        <td class="mono">${esc(l.code)||'—'}</td><td>${esc(l.cat)}</td><td class="num">${N(l.qty)}</td>
        <td>${esc(l.uom||'Nos')}</td><td>${tag(l.cond)}</td>
        <td>${ix?'':`<small>${esc(userName(a.by))}<br>${fmtD(a.date)}</small>`}</td></tr>`).join('')
        +`<tr class="sub"><td colspan="${br?6:7}" style="text-align:right;color:var(--muted)"><small>Entry total</small></td>
          <td class="num"><b>${N(addlQty(a))}</b></td><td colspan="3"></td></tr>`;}).join('')
       :`<tr><td colspan="${br?10:11}">${emptyBox('Nothing recorded','Use the button above when material arrives that was never provisioned.')}</td></tr>`}</tbody></table></div>`,
    `<button class="btn ghost sm" onclick="exportAddl()">Export CSV</button>`)}`;
}
function newAddl(){
  WIZ.al=[];
  dialog('Additional material collection',`
   <div class="hint" style="margin:0 0 18px">Material that arrived at a site but was never provisioned. One entry per
    site visit — key the reference identifiers and site details once, then add every material line collected with
    <b>&#65291; Add line</b>. The entry is flagged <b>Additional material</b> everywhere it appears.</div>

   <div class="formsec">Reference identifiers<span>Carried onto every downstream transaction</span></div>
   ${refForm({},'x_')}

   <div class="formsec">Customer and site</div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Customer name</label><input class="inp" id="x_cu" list="custl2" placeholder="UCO Bank"><datalist id="custl2">${CUSTOMERS.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="fg"><label class="f">Site name</label><input class="inp" id="x_si" placeholder="Jayanagar branch"></div>
   </div>
   <div class="grid g3">
    <div class="fg"><label class="f">Site address</label><input class="inp" id="x_ad" placeholder="City, area"></div>
    <div class="fg"><label class="f req">Collection date</label><input class="inp" id="x_dt" type="date" value="${today()}"></div>
    <div class="fg"><label class="f">Collected by</label><input class="inp" id="x_eng" placeholder="engineer name"></div>
   </div>

   <div class="formsec">Material received at this site<span id="alCount">No lines added yet</span></div>
   <div id="alList"></div>

   <div class="composer">
    <div class="ctitle">Add a material line</div>
    <div class="grid g2">
     <div class="fg"><label class="f req">Material category</label><select class="inp" id="m_cat" onchange="catFields()">${opts(CATEGORIES)}</select></div>
     <div class="fg"><label class="f">Material code</label><input class="inp mono" id="al_code" placeholder="optional">
       <div class="fieldhint">Customer or Prostarm part code, if known</div></div>
    </div>
    <div id="catbox"></div>
    <div class="grid g3">
     <div class="fg"><label class="f req">Quantity</label><input class="inp" id="al_q" type="number" min="1" value="1"></div>
     <div class="fg"><label class="f">Unit of measurement</label><select class="inp" id="al_u">${opts(['Nos','Set','Kg','Mtr','Lot'])}</select></div>
     <div class="fg"><label class="f req">Physical condition</label><select class="inp" id="al_c">${COLLECT_CONDS.map(c=>`<option>${c.k}</option>`).join('')}</select>
       <div class="fieldhint">Decides where the material lands</div></div>
    </div>
    <div class="addrow" style="margin-bottom:14px">
     <div class="fg"><label class="f">Line remarks</label><input class="inp" id="al_rm" placeholder="what it is, where it came from"></div>
     <button class="btn" style="white-space:nowrap;margin-bottom:0" onclick="addAlLine()">&#65291; Add line</button>
    </div>
   </div>

   <div class="formsec">Entry record</div>
   <div class="grid g2">
    <div class="fg"><label class="f">Remarks for the site</label><input class="inp" id="x_r" placeholder="why this material was not provisioned"></div>
    <div class="fg"><label class="f">Photograph</label><input class="inp" type="file" id="x_f" accept="image/*"></div>
   </div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn amber" onclick="saveAddl()">Save entry</button>`);
  catFields(); drawAlLines();
}
function addAlLine(){
  const cat=val('m_cat'), q=numv('al_q')||1;
  if(q<1) return toast('Quantity needed','Enter a quantity of one or more.');
  const l={id:uid('AL'),cat,cap:val('m_cap'),ah:val('m_ah'),make:val('m_make')||'Other',vdc:val('m_vdc'),
    code:val('al_code'),uom:val('al_u')||'Nos',remarks:val('al_rm'),qty:q,cond:val('al_c'),
    by:ME.id,at:stamp()};
  WIZ.al.push(l);
  ['al_code','al_rm'].forEach(k=>{const e=document.getElementById(k); if(e) e.value='';});
  const e=document.getElementById('al_q'); if(e) e.value=1;
  drawAlLines();
  toast('Line added',matDesc(l)+' × '+N(q));
}
function delAlLine(id){ WIZ.al=WIZ.al.filter(l=>l.id!==id); drawAlLines(); }
function drawAlLines(){
  const box=document.getElementById('alList'); if(!box) return;
  const c=document.getElementById('alCount');
  const tot=WIZ.al.reduce((a,l)=>a+ +l.qty,0);
  if(c) c.textContent=WIZ.al.length?WIZ.al.length+' line'+(WIZ.al.length>1?'s':'')+' · '+N(tot)+' units':'No lines added yet';
  if(!WIZ.al.length){ box.innerHTML=`<div class="panel"><div class="empty" style="padding:20px">
    <b>No material lines yet</b>Add the first one below. An entry cannot be saved without at least one line.</div></div>`; return; }
  box.innerHTML=`<div class="panel"><div class="tbl-scroll"><table>
    <thead><tr><th class="num">#</th><th>Material</th><th>Code</th><th>Category</th><th class="num">Qty</th><th>UOM</th><th>Condition</th><th>Goes to</th><th></th></tr></thead>
    <tbody>${WIZ.al.map((l,ix)=>`<tr><td class="num">${ix+1}</td>
      <td><b>${esc(matDesc(l))}</b>${l.remarks?`<small>${esc(l.remarks)}</small>`:''}</td>
      <td class="mono">${esc(l.code)||'—'}</td><td>${esc(l.cat)}</td>
      <td class="num">${N(l.qty)}</td><td>${esc(l.uom||'Nos')}</td><td>${tag(l.cond)}</td>
      <td>${bkt(BUCKET_OF(l.cond))}<small>${NEEDS_TRCE(BUCKET_OF(l.cond))?'via TRCE':'branch stock'}</small></td>
      <td><button class="lnk" onclick="delAlLine('${l.id}')" title="Remove line">×</button></td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="4">Total received</th><th class="num">${N(tot)}</th><th colspan="4"></th></tr></tfoot>
   </table></div></div>`;
}
function saveAddl(){
  if(!val('x_cu')) return toast('Customer needed','Enter the customer name.');
  if(!WIZ.al.length) return toast('No line items','Add at least one material line with ＋ Add line item.');
  const f=document.getElementById('x_f'), br=ME.role==='Branch'?ME.branch:BRANCHES[0];
  const a=Object.assign({id:uid('AC'),date:val('x_dt')||today(),branch:br,customer:val('x_cu'),site:val('x_si'),
    address:val('x_ad'),engineer:val('x_eng'),remarks:val('x_r'),addl:true,
    photo:f&&f.files&&f.files[0]?BB.photoName(f.files[0]):'',by:ME.id,at:stamp(),lines:WIZ.al.slice()},refRead('x_'));
  DB.additional.unshift(a);
  a.lines.forEach(l=>{const B=BUCKET_OF(l.cond), L=LAND_AT(B);
    addStock(refInherit({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:l.qty,cond:l.cond,
     bucket:L.bucket,targetBucket:B,locType:L.locType,branch:br,status:'Available',code:l.code||'',
     srcKind:'Additional',srcRef:a.id,customer:a.customer,site:a.site,addl:true,createdAt:a.date},a));});
  logSys('Additional collection '+a.id+' at '+br+' — site '+(a.siteId||a.site)+', '+a.lines.length+
    ' line(s), '+N(addlQty(a))+' units.'+(refLine(a)?' Reference — '+refLine(a)+'.':''));
  WIZ.al=[]; save(); closeDlg(); render();
  toast('Entry saved',a.lines.length+' line(s) · '+N(addlQty(a))+' units added to branch collection inventory.');
}


/* ============================================================
   ADDITIONAL MATERIAL — BULK UPLOAD
   The same shape as the provision uploader: one row per material line,
   rows grouped into one site entry, every row validated against the
   signed-in user before anything is created.
   ============================================================ */
const ADDL_COLS=['UID Number','Site ID','ATM ID','Case / Call Number','Ticket Number',
 'Branch','Recorded By Emp ID','Recorded By','Customer Name','Site Name','Site Address',
 'Collection Date','Collected By (engineer)',
 'Category','Capacity','AH','Make','VDC','Material Code','Quantity','UOM','Physical Condition',
 'Line Remarks','Entry Remarks'];

/* Who a row belongs to, and who may upload it. A branch team member may upload
   only entries recorded in their own name, at their own branch. HO Admin may
   upload for any branch user. Nobody else has the uploader. */
function resolveBranchUser(empId,name,branch){
  const id=String(empId||'').trim(), nm=String(name||'').trim();
  let u=null;
  if(id){
    u=USERS.find(x=>x.id.toLowerCase()===id.toLowerCase());
    if(!u) return {err:'Recorded By Emp ID "'+id+'" is not in the user master'};
    if(nm&&u.name.trim().toLowerCase()!==nm.toLowerCase())
      return {err:'Recorded By "'+nm+'" does not match '+u.id+' — that ID belongs to '+u.name};
  }else if(nm){
    const m=USERS.filter(x=>x.name.trim().toLowerCase()===nm.toLowerCase());
    if(!m.length) return {err:'Recorded By "'+nm+'" is not in the user master — fill the Recorded By Emp ID column'};
    if(m.length>1) return {err:'Recorded By "'+nm+'" matches more than one employee — fill the Recorded By Emp ID column'};
    u=m[0];
  }else{
    return {err:'Recorded By Emp ID missing — every row must say who recorded it'};
  }
  if(u.role!=='Branch') return {err:u.id+' ('+u.name+') is '+ROLE_LABEL[u.role]+', not a branch team member'};
  if(branch&&u.branch!==branch)
    return {err:u.id+' ('+u.name+') belongs to '+u.branch+', not '+branch};
  return {u};
}
function canRecordFor(u){
  if(!ME) return false;
  if(ME.role==='Admin')  return true;
  if(ME.role==='Branch') return u.id===ME.id;
  return false;
}
function recordDenied(u){
  if(ME.role==='Branch')
    return 'You may upload only entries recorded in your own name ('+ME.id+' '+ME.name+'); this row names '+u.name+' ('+u.id+')';
  return 'This role may not upload additional material';
}

function addlRowsToObjects(rows){
  const hi=HDR_AT(rows,['UID Number','Customer Name','Branch','Category','Quantity','Physical Condition']);
  if(hi<0) return null;
  const hdr=rows[hi].map(c=>String(c).trim());
  const out=[];
  for(let i=hi+1;i<rows.length;i++){
    const r=rows[i]||[];
    const o={}; hdr.forEach((h,j)=>{ if(h) o[h]=r[j]; });
    const cust=String(o['Customer Name']??'').trim(), site=String(o['Site Name']??'').trim();
    if(!cust&&!site){ if(out.length) break; else continue; }
    out.push(o);
  }
  return out;
}

function groupAddl(objs){
  const groups={}, probs=[];
  const CONDS=COLLECT_CONDS.map(c=>c.k);
  objs.forEach((o,ix)=>{
    const g=k=>String(o[k]??'').trim();
    const line=ix+1, bad=[];
    const cust=g('Customer Name'), site=g('Site Name'), br=g('Branch'),
          cat=g('Category'), cond=g('Physical Condition'),
          qty=Number(String(o['Quantity']??'').trim()),
          dt=xlDate(o['Collection Date'])||today();
    if(!cust) bad.push('Customer Name missing');
    if(!br) bad.push('Branch missing'); else if(!BRANCHES.includes(br)) bad.push('Branch "'+br+'" is not in the branch master');
    if(!cat) bad.push('Category missing'); else if(!CATEGORIES.includes(cat)) bad.push('Category "'+cat+'" is not valid');
    if(!cond) bad.push('Physical Condition missing');
    else if(!CONDS.includes(cond)) bad.push('Physical Condition "'+cond+'" is not one of: '+CONDS.join(' / '));
    if(!qty||qty<1||isNaN(qty)) bad.push('Quantity must be a whole number of at least 1');
    const uR=resolveBranchUser(g('Recorded By Emp ID'),g('Recorded By'),BRANCHES.includes(br)?br:'');
    if(uR.err) bad.push(uR.err);
    else if(!canRecordFor(uR.u)) bad.push(recordDenied(uR.u));
    if(bad.length){ probs.push({row:line,uid:g('UID Number')||cust||'—',msg:bad.join('; ')}); return; }
    /* one site visit = one branch + one site + one date; everything on it is one entry */
    const key=[br,g('UID Number'),site||cust,dt].join('|');
    if(groups[key]&&groups[key].byId!==uR.u.id){
      probs.push({row:line,uid:g('UID Number')||cust,
        msg:'This site entry is already claimed in this file by '+groups[key].by+' ('+groups[key].byId+')'});
      return;
    }
    groups[key]=groups[key]||{uidNo:g('UID Number'),siteId:g('Site ID'),atmId:g('ATM ID'),
      caseNo:g('Case / Call Number'),ticket:g('Ticket Number'),branch:br,
      by:uR.u.name,byId:uR.u.id,customer:cust,site:site,address:g('Site Address'),
      date:dt,engineer:g('Collected By (engineer)'),remarks:g('Entry Remarks'),rows:[],lines:[]};
    groups[key].rows.push(line);
    groups[key].lines.push({id:uid('AL'),cat,cap:g('Capacity'),ah:g('AH'),make:g('Make')||'Other',
      vdc:g('VDC'),code:g('Material Code'),uom:g('UOM')||'Nos',remarks:g('Line Remarks'),
      qty,cond,by:uR.u.id,at:stamp()});
  });
  const all=Object.values(groups);
  /* an entry already recorded for the same branch, UID, site and date is a repeat */
  all.forEach(x=>{const ex=DB.additional.find(a=>a.branch===x.branch&&(a.uidNo||'')===(x.uidNo||'')
      &&(a.site||a.customer)===(x.site||x.customer)&&a.date===x.date);
    x.dup=ex?ex.id:'';});
  return {groups:all.filter(x=>!x.dup),dups:all.filter(x=>x.dup),probs};
}

function addlBulkForm(){
  WIZ.ab=null; WIZ.abDups=null;
  dialog('Bulk upload — additional material',`
   <div class="hint" style="margin:0 0 14px">One row per material line. Rows sharing the same <b>Branch</b>,
    <b>UID Number</b>, <b>Site Name</b> and <b>Collection Date</b> become one site entry with several material
    lines — exactly what the manual form produces. An entry already recorded against that same combination is
    reported and skipped. Nothing is created until you confirm the preview.</div>
   <div class="banner" style="margin:0 0 14px"><b>Whose entry each row becomes</b>
    <p>Every row must carry a <b>Recorded By Emp ID</b>, and the <b>Recorded By</b> column, if filled, must match
    that ID exactly. The employee must belong to the branch named on the row.</p>
    <p>${ME.role==='Branch'
      ? 'As a branch team member you may upload only rows naming <b>'+esc(ME.id)+' — '+esc(ME.name)+
        '</b> at <b>'+esc(ME.branch)+'</b>. Any other name or branch is rejected.'
      : 'As HO Admin you may upload on behalf of any branch team member.'}</p></div>
   <div class="grid g2">
    <div class="fg"><label class="f">Spreadsheet</label>
      <input class="inp" type="file" id="ab_f" accept=".xlsx,.xls,.csv" onchange="addlBulkRead(this)"></div>
    <div class="fg"><label class="f">&nbsp;</label>
      <button class="btn ghost wide" onclick="addlTemplate()">Download blank template</button></div>
   </div>
   <div id="ab_out"><div class="panel">${emptyBox('No file selected','Pick the filled template to see a preview.')}</div></div>
   <div class="hint" style="margin-top:12px">On import each line lands exactly as it would from the manual form:
    <b>Working</b> into branch service stock, <b>Scrap</b> into branch scrap stock, and
    <b>Need Repair</b> or <b>Need to Check with TRCE</b> into branch collection inventory to await handover.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn amber" id="ab_go" onclick="addlBulkImport()" disabled>Import</button>`);
}

function addlTemplate(){ xlsxTemplate('Additional_Material_Bulk_Upload_Template.xlsx',addlTemplateCsv); }
function addlTemplateCsv(){
  const me=ME.role==='Branch'?ME:(USERS.find(u=>u.role==='Branch')||ME);
  const rows=[ADDL_COLS,
   ['PRO2231144','KN6065','S1BKN0142','0006363','TKT-55120',
    me.branch,me.id,me.name,'UCO BANK','Jayanagar branch','4th Block, Jayanagar, Bengaluru',
    today(),'S. Prakash',
    'Battery','12 V','100 AH','Exide','','BAT-12V-100','4','Nos','Working','Removed during UPS swap',
    'Found at site during a service call, never provisioned'],
   ['PRO2231144','KN6065','S1BKN0142','0006363','TKT-55120',
    me.branch,me.id,me.name,'UCO BANK','Jayanagar branch','4th Block, Jayanagar, Bengaluru',
    today(),'S. Prakash',
    'UPS','3 KVA','','Prostarm','72','UPS-3K-72','1','Nos','Need Repair','Display dead',
    'Found at site during a service call, never provisioned']];
  dl('additional_material_bulk_template_'+today()+'.csv',rows.map(csvRow).join('\n'));
}

async function addlBulkRead(el){
  const f=el.files&&el.files[0]; if(!f) return;
  const out=document.getElementById('ab_out'), go=document.getElementById('ab_go');
  try{
    let objs=null, emptyHdr=false;
    if(/\.csv$/i.test(f.name)) objs=addlRowsToObjects(parseCSVRows(await f.text()));
    else{
      if(typeof XLSX==='undefined') throw new Error('Excel reader unavailable — save the sheet as CSV and try again');
      const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true});
      for(const n of wb.SheetNames){
        const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',blankrows:true,raw:false,dateNF:'yyyy-mm-dd'});
        const o=addlRowsToObjects(rows); if(o&&o.length){ objs=o; break; } if(o) emptyHdr=true;
      }
    }
    if(!objs&&emptyHdr) throw new Error('The template has no material rows yet — fill one row per material line from row 5 down, then choose the file again.');
    if(!objs) throw new Error('No sheet in this file has an additional-material header row — it must carry '+
      'UID Number, Customer Name, Branch, Category, Quantity and Physical Condition. Use the blank template.');
    const {groups,dups,probs}=groupAddl(objs);
    WIZ.ab=groups; WIZ.abDups=dups;
    const tq=groups.reduce((a,x)=>a+x.lines.reduce((y,l)=>y+ +l.qty,0),0);
    out.innerHTML=`
     <div class="kpis" style="margin-bottom:12px">
      ${kpi('Site entries found',groups.length,objs.length+' rows read','k-teal','seeDetail(this)')}
      ${kpi('Material lines',N(groups.reduce((a,x)=>a+x.lines.length,0)),'Across all entries','k-amber','seeDetail(this)')}
      ${kpi('Total quantity',N(tq),'Units collected',null,'seeDetail(this)')}
      ${kpi('Rows rejected',probs.length,probs.length?'Listed below':'None','k-'+(probs.length?'red':'teal'),
        probs.length?"document.getElementById('abProbs')&&document.getElementById('abProbs').scrollIntoView({behavior:'smooth'})":null)}
     </div>
     ${dups.length?`<div class="banner" style="border-left-color:var(--red);margin-bottom:12px">
       <b>${dups.length} site entr${dups.length>1?'ies':'y'} already recorded and will not be imported</b>
       <p>An entry is identified by its <b>branch, UID number, site and collection date</b>. These match something
       already in the register, so importing them would record the same material twice.</p></div>
      <div class="panel" style="margin-bottom:12px"><div class="tbl-scroll" style="max-height:150px"><table>
       <thead><tr><th>UID / site</th><th>Customer</th><th>Branch</th><th>Date</th><th class="num">Lines</th><th>Already exists as</th></tr></thead>
       <tbody>${dups.map(x=>`<tr><td><b>${esc(x.uidNo)||'—'}</b><small>${esc(x.site)}</small></td>
         <td>${esc(x.customer)}</td><td>${esc(x.branch)}</td><td class="mono">${fmtD(x.date)}</td>
         <td class="num">${x.lines.length}</td><td><b style="color:var(--red)">${esc(x.dup)}</b></td></tr>`).join('')}
       </tbody></table></div></div>`:''}
     ${groups.length?`<div class="section-h" style="margin-top:0">New site entries to import — ${groups.length}</div>
      <div class="panel"><div class="tbl-scroll" style="max-height:230px"><table>
       <thead><tr><th>UID / site</th><th>Customer</th><th>Recorded by</th><th>Branch</th><th>Date</th>
        <th class="num">Lines</th><th class="num">Qty</th><th>Rows</th></tr></thead>
       <tbody>${groups.map(x=>`<tr><td><b>${esc(x.uidNo)||'—'}</b><small>${esc(x.site)}</small></td>
         <td>${esc(x.customer)}</td>
         <td>${esc(x.by)}<small class="mono">${esc(x.byId)}${x.byId!==ME.id?' · on their behalf':''}</small></td>
         <td>${esc(x.branch)}</td><td class="mono">${fmtD(x.date)}</td>
         <td class="num">${x.lines.length}</td><td class="num">${N(x.lines.reduce((a,l)=>a+ +l.qty,0))}</td>
         <td><small>${x.rows.join(', ')}</small></td></tr>`).join('')}</tbody></table></div></div>`:''}
     ${!groups.length&&!probs.length&&dups.length?`<div class="panel">${emptyBox('Nothing new in this file','Every entry in it is already recorded.')}</div>`:''}
     ${probs.length?`<div class="section-h" id="abProbs">Rejected rows</div>
      <div class="panel"><div class="tbl-scroll" style="max-height:160px"><table>
       <thead><tr><th class="num">Row</th><th>UID / customer</th><th>Problem</th></tr></thead>
       <tbody>${probs.map(x=>`<tr><td class="num">${x.row}</td><td>${esc(x.uid)}</td>
         <td style="color:var(--red)">${esc(x.msg)}</td></tr>`).join('')}</tbody></table></div></div>`:''}`;
    if(go){ go.disabled=!groups.length;
      go.textContent=groups.length?('Import '+groups.length+' entr'+(groups.length>1?'ies':'y')):'Nothing to import'; }
  }catch(e){
    WIZ.ab=null; WIZ.abDups=null; if(go) go.disabled=true;
    out.innerHTML=`<div class="panel"><div class="empty"><b>Could not read the file</b>${esc(e.message)}</div></div>`;
  }
}

function addlBulkImport(){
  const groups=WIZ.ab||[]; if(!groups.length) return;
  let lines=0, units=0;
  groups.forEach(x=>{
    const a=refInherit({id:uid('AC'),date:x.date,branch:x.branch,customer:x.customer,site:x.site,
      address:x.address,engineer:x.engineer,remarks:x.remarks,addl:true,photo:'',
      by:x.byId,at:stamp(),lines:x.lines.slice(),
      bulk:true,uploadedBy:ME.id},x);
    DB.additional.unshift(a);
    a.lines.forEach(l=>{const B=BUCKET_OF(l.cond), L=LAND_AT(B);
      addStock(refInherit({cat:l.cat,cap:l.cap,ah:l.ah,make:l.make,vdc:l.vdc,qty:l.qty,cond:l.cond,
       bucket:L.bucket,targetBucket:B,locType:L.locType,branch:x.branch,status:'Available',code:l.code||'',
       srcKind:'Additional',srcRef:a.id,customer:a.customer,site:a.site,addl:true,createdAt:a.date},a));});
    lines+=a.lines.length; units+=a.lines.reduce((s,l)=>s+ +l.qty,0);
    logSys('Additional collection '+a.id+' at '+x.branch+' — bulk upload, spreadsheet rows '+x.rows.join(', ')+
      '. Recorded by '+x.by+' ('+x.byId+')'+(x.byId!==ME.id?', uploaded by '+ME.name+' ('+ME.id+')':'')+
      '. '+a.lines.length+' line(s), '+N(units)+' units.');
  });
  const skipped=(WIZ.abDups||[]).length;
  WIZ.ab=null; WIZ.abDups=null; save(); closeDlg(); PAGE='addl'; render();
  toast(groups.length+' site entr'+(groups.length>1?'ies':'y')+' imported',
    lines+' line(s) · '+N(units)+' units added to branch inventory.'+
    (skipped?' '+skipped+' duplicate(s) skipped.':''));
}


