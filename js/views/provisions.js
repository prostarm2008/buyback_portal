/* Module 1 – provisions and bulk upload
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 1 — PROVISIONS
   ============================================================ */
function provTable(list){
  if(!list.length) return `<div class="panel">${emptyBox('No provisions','Nothing matches the current scope.')}</div>`;
  return `<div class="panel"><div class="tbl-scroll"><table>
   <thead><tr><th>Provision</th><th>Reference identifiers</th><th>Customer / site</th><th>PO</th><th>Branch</th><th class="num">Provisioned</th><th class="num">Collected</th><th class="num">Variance</th><th>Status</th></tr></thead>
   <tbody>${list.map(p=>{const v=variance(p);return `<tr class="clickrow" onclick="openProv('${p.id}')">
     <td class="idcell"><b>${p.id}</b><small>${fmtD(p.provDate)}${overdue(p)?' · <span style="color:var(--red);font-weight:600">overdue</span>':''}</small>
       ${p.status==='Draft'?'<small style="color:var(--red);font-weight:600">not submitted — branch cannot see this</small>':''}</td>
     <td>${refMini(p,true)}</td>
     <td><b>${esc(p.customer)}</b><small>${esc(p.site)} · ${esc(p.state)}</small></td>
     <td class="nowrap"><small>${esc(p.po)}<br>${fmtD(p.poDate)}</small></td>
     <td class="nowrap">${esc(p.branch)}<small>${p.region}</small></td>
     <td class="num">${N(provQty(p))}<small>${p.items.length} lines</small></td>
     <td class="num">${N(collQty(p))}</td>
     <td class="num" style="color:${collQty(p)?varColor(varPct(p)):'var(--muted)'};font-weight:600">${collQty(p)?(v>0?'-':v<0?'+':'')+N(Math.abs(v)):'—'}</td>
     <td>${tag(p.status)}${p.status==='Draft'&&(ME.role==='Admin'||p.pmId===ME.id)?
       `<br><button class="btn teal sm" style="margin-top:6px" onclick="event.stopPropagation();submitProvision('${p.id}')">Submit now</button>`:''}</td></tr>`;}).join('')}</tbody></table></div></div>`;
}
function viewProvList(){
  /* a project head uploads for the team but raises nothing in their own name */
  if(['Project','ProjectHead','Admin'].includes(ME.role))
    document.getElementById('pgActions').innerHTML=
      `<button class="btn ghost sm" onclick="bulkForm()">Bulk upload</button>`+
      (['Project','Admin'].includes(ME.role)?`<button class="btn" onclick="newProvision()">New provision</button>`:'');
  const list=DB.provisions.filter(scopeProv).filter(p=>{
    if(FILTER.b&&p.branch!==FILTER.b) return false;
    if(FILTER.s&&p.status!==FILTER.s) return false;
    if(FILTER.q){const q=FILTER.q.toLowerCase();
      if(!(p.id+p.customer+p.po+p.site+p.projectId+' '+refLine(p)).toLowerCase().includes(q)) return false;}
    return true;});
  const all=DB.provisions.filter(scopeProv);
  return `<div class="toolbar">
   <input class="inp" id="fq" placeholder="Search by provision, UID, site ID, ATM ID, case no, ticket, customer or PO" value="${esc(FILTER.q||'')}" oninput="FILTER.q=this.value;render();setTimeout(()=>{const e=document.getElementById('fq');if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length)}},0)">
   <select class="inp" onchange="FILTER.b=this.value;render()"><option value="">All branches</option>${[...new Set(all.map(p=>p.branch))].map(b=>`<option ${FILTER.b===b?'selected':''}>${b}</option>`).join('')}</select>
   <select class="inp" onchange="FILTER.s=this.value;render()"><option value="">All statuses</option>${[...new Set(all.map(p=>p.status))].map(s=>`<option ${FILTER.s===s?'selected':''}>${s}</option>`).join('')}</select>
   <button class="btn ghost sm" onclick="FILTER={};render()">Clear</button><span style="flex:1"></span>
   <button class="btn ghost sm" onclick="exportProv()">Export CSV</button></div>`+provTable(list);
}
/* ============================================================
   BULK UPLOAD — many provisions from one spreadsheet
   One row per material line. Rows sharing UID + PO become one
   provision with several line items.
   ============================================================ */
const provKey=(uid,po)=>String(uid||'').trim().toUpperCase()+'|'+String(po||'').trim().toUpperCase();
const findProv=(uid,po)=>DB.provisions.find(p=>provKey(p.uidNo,p.po)===provKey(uid,po));
const BULK_COLS=['UID Number','Site ID','ATM ID','Case / Call Number','Ticket Number',
 'Customer Name','Address','Site Name','State','Branch','PO Number','PO Date',
 'Project ID','Project Name','Project Manager Emp ID','Project Manager','Expected Collection Date',
 'Category','Capacity','AH','Make','VDC','Material Code','Serial Number','Quantity','UOM','Line Remarks'];

/* ------------------------------------------------------------------
   Who a bulk row belongs to, and who may upload it.

   The Project Manager column is not decoration: it decides whose provision
   the row becomes, and the employee ID is what it is matched on. A project
   team member may upload only rows raised in their own name. A project head
   may upload for themselves and for anyone who reports to them. HO Admin may
   upload for any project user. Every other role has no uploader at all.
   ------------------------------------------------------------------ */
function resolvePM(empId,name){
  const id=String(empId||'').trim(), nm=String(name||'').trim();
  let u=null;
  if(id){
    u=USERS.find(x=>x.id.toLowerCase()===id.toLowerCase());
    if(!u) return {err:'Project Manager Emp ID "'+id+'" is not in the user master'};
    if(nm&&u.name.trim().toLowerCase()!==nm.toLowerCase())
      return {err:'Project Manager "'+nm+'" does not match '+u.id+' — that ID belongs to '+u.name};
  }else if(nm){
    const m=USERS.filter(x=>x.name.trim().toLowerCase()===nm.toLowerCase());
    if(!m.length) return {err:'Project Manager "'+nm+'" is not in the user master — fill the Project Manager Emp ID column'};
    if(m.length>1) return {err:'Project Manager "'+nm+'" matches more than one employee — fill the Project Manager Emp ID column'};
    u=m[0];
  }else{
    return {err:'Project Manager Emp ID missing — every row must say whose provision it is'};
  }
  if(!['Project','ProjectHead'].includes(u.role))
    return {err:u.id+' ('+u.name+') is '+ROLE_LABEL[u.role]+', not a project team member'};
  return {u};
}
function canUploadFor(u){
  if(!ME) return false;
  if(ME.role==='Admin') return true;
  if(ME.role==='ProjectHead') return u.id===ME.id||teamOf(ME.id).indexOf(u.id)>=0;
  if(ME.role==='Project')     return u.id===ME.id;
  return false;
}
function uploadDenied(u){
  if(ME.role==='Project')
    return 'You may upload only provisions raised in your own name ('+ME.id+' '+ME.name+'); this row names '+u.name+' ('+u.id+')';
  if(ME.role==='ProjectHead')
    return u.name+' ('+u.id+') does not report to you — a project head may upload for their own team only';
  return 'This role may not upload provisions';
}
function xlDate(v){
  if(v===undefined||v===null||v==='') return '';
  if(v instanceof Date&&!isNaN(v)) return new Date(v.getTime()-v.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const t=String(v).trim();
  let m=t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
  if(m) return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
  m=t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
  if(m) return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  if(/^\d{5}$/.test(t)){ const d=new Date(Date.UTC(1899,11,30)+(+t)*86400000); return d.toISOString().slice(0,10); }
  return '';
}
function parseCSVRows(text){
  const rows=[]; let f='',row=[],q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){f+='"';i++;} else q=false; } else f+=c; }
    else if(c==='"') q=true;
    else if(c===','){ row.push(f); f=''; }
    else if(c==='\n'){ row.push(f); rows.push(row); row=[]; f=''; }
    else if(c!=='\r') f+=c;
  }
  if(f||row.length){ row.push(f); rows.push(row); }
  return rows;
}
const HDR_AT=(rows,must)=>rows.findIndex(r=>{
  const set=r.map(c=>String(c).trim());
  /* a real header row carries the whole key set, so a notes tab that merely
     mentions a column name is never mistaken for data */
  return must.every(m=>set.indexOf(m)>=0);
});
function rowsToObjects(rows){
  const hi=HDR_AT(rows,['UID Number','Customer Name','Branch','Category','Quantity']);
  if(hi<0) return null;
  const hdr=rows[hi].map(c=>String(c).trim());
  const out=[];
  for(let i=hi+1;i<rows.length;i++){
    const r=rows[i]||[];
    const o={}; hdr.forEach((h,j)=>{ if(h) o[h]=r[j]; });
    const uidNo=String(o['UID Number']??'').trim(), cust=String(o['Customer Name']??'').trim();
    /* data runs in one unbroken block; stop at the first blank row so notes
       and legends printed below the grid are never read as records */
    if(!uidNo&&!cust){ if(out.length) break; else continue; }
    out.push(o);
  }
  return out;
}
function groupBulk(objs){
  const groups={}, probs=[];
  objs.forEach((o,ix)=>{
    const g=(k)=>String(o[k]??'').trim();
    const line=ix+1, bad=[];
    const uidNo=g('UID Number'), cust=g('Customer Name'), po=g('PO Number'), br=g('Branch'),
          cat=g('Category'), qty=Number(String(o['Quantity']??'').trim());
    if(!uidNo) bad.push('UID Number missing');
    if(!cust) bad.push('Customer Name missing');
    if(!po) bad.push('PO Number missing');
    if(!br) bad.push('Branch missing'); else if(!BRANCHES.includes(br)) bad.push('Branch "'+br+'" is not in the branch master');
    if(!cat) bad.push('Category missing'); else if(!CATEGORIES.includes(cat)) bad.push('Category "'+cat+'" is not valid');
    if(!qty||qty<1||isNaN(qty)) bad.push('Quantity must be a whole number of at least 1');
    /* whose provision is this, and may the signed-in user upload it? */
    const pmR=resolvePM(g('Project Manager Emp ID'),g('Project Manager'));
    if(pmR.err) bad.push(pmR.err);
    else if(!canUploadFor(pmR.u)) bad.push(uploadDenied(pmR.u));
    if(bad.length){ probs.push({row:line,uid:uidNo||'—',msg:bad.join('; ')}); return; }
    const key=uidNo+'|'+po;
    /* one provision cannot be split between two project managers */
    if(groups[key]&&groups[key].pmId!==pmR.u.id){
      probs.push({row:line,uid:uidNo,
        msg:'UID '+uidNo+' + PO '+po+' is already claimed in this file by '+groups[key].pm+
            ' ('+groups[key].pmId+') — one provision belongs to one project manager'});
      return;
    }
    groups[key]=groups[key]||{uidNo,siteId:g('Site ID'),atmId:g('ATM ID'),caseNo:g('Case / Call Number'),
      ticket:g('Ticket Number'),customer:cust,address:g('Address'),site:g('Site Name'),
      state:g('State')||STATE_OF[br]||'',branch:br,po,poDate:xlDate(o['PO Date']),projectId:g('Project ID'),
      projectName:g('Project Name')||'Buyback recovery',pm:pmR.u.name,pmId:pmR.u.id,
      expDate:xlDate(o['Expected Collection Date']),rows:[],items:[]};
    groups[key].rows.push(line);
    groups[key].items.push({id:uid('PI'),cat,cap:g('Capacity'),ah:g('AH'),make:g('Make')||'Other',
      vdc:g('VDC'),code:g('Material Code'),serial:g('Serial Number'),uom:g('UOM')||'Nos',
      remarks:g('Line Remarks'),qty,collected:[]});
  });
  const all=Object.values(groups);
  all.forEach(g=>{ const ex=findProv(g.uidNo,g.po); g.dup=ex?ex.id:''; });
  return {groups:all.filter(g=>!g.dup),dups:all.filter(g=>g.dup),probs};
}
function bulkForm(){
  WIZ.bulk=null;
  dialog('Bulk upload — buyback provisions',`
   <div class="hint" style="margin:0 0 14px">One row per material line. Rows sharing the same <b>UID Number</b> and
    <b>PO Number</b> are grouped into one provision with several line items. That pair is also the duplicate check —
    a group already in the system is reported and skipped, so re-uploading the same file creates nothing.
    Nothing is created until you confirm the preview.</div>
   <div class="banner" style="margin:0 0 14px"><b>Whose provision each row becomes</b>
    <p>Every row must carry a <b>Project Manager Emp ID</b>. The provision is created in that person's name, and
    the <b>Project Manager</b> column, if filled, must match that ID exactly or the row is rejected.</p>
    <p>${ME.role==='Project'
      ? 'As a project team member you may upload only rows naming <b>'+esc(ME.id)+' — '+esc(ME.name)+'</b>. Any other name is rejected.'
      : ME.role==='ProjectHead'
      ? 'As project head you may upload for yourself (<b>'+esc(ME.id)+'</b>) and for your team — <b>'+
        teamOf(ME.id).join(', ')+'</b>. Anyone else is rejected.'
      : 'As HO Admin you may upload on behalf of any project team member or project head.'}</p></div>
   <div class="grid g2">
    <div class="fg"><label class="f">Spreadsheet</label>
      <input class="inp" type="file" id="bk_f" accept=".xlsx,.xls,.csv" onchange="bulkRead(this)"></div>
    <div class="fg"><label class="f">&nbsp;</label>
      <button class="btn ghost wide" onclick="bulkTemplate()">Download blank template</button></div>
   </div>
   <div id="bk_out"><div class="panel">${emptyBox('No file selected','Pick the filled template to see a preview.')}</div></div>
   <label class="f" style="display:flex;gap:8px;align-items:center;margin-top:12px">
     <input type="checkbox" id="bk_submit" checked style="width:auto"> Submit each provision to its branch on import</label>
   <div style="font-size:12px;color:var(--muted);margin-top:4px">Leave it unticked and they land as drafts, invisible to the branch until you submit them.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn teal" id="bk_go" onclick="bulkImport()" disabled>Import</button>`);
}
/* the Excel template (templates/ in the published site): dropdowns, instructions, no sample rows to import by mistake */
function xlsxTemplate(file,fallback){
  if(location.protocol==='file:'){ fallback(); return; }
  const a=document.createElement('a'); a.href='templates/'+file; a.download=file;
  document.body.appendChild(a); a.click(); setTimeout(()=>a.remove(),500);
}
function bulkTemplate(){ xlsxTemplate('Buyback_Provision_Bulk_Upload_Template.xlsx',bulkTemplateCsv); }
function bulkTemplateCsv(){
  /* the sample rows carry a manager this user is actually allowed to upload for */
  const me=['Project','ProjectHead'].includes(ME.role)?ME:(USERS.find(u=>u.role==='Project')||ME);
  const rows=[BULK_COLS,
   ['PRO2220901','KN6065','S1BKN0142','0006363','TKT-55120',
    'DEPARTMENT OF POSTS','Postal Training Centre, Mysuru - 570010','PTC Mysuru','Karnataka','KN-Bangalore',
    'LOI 23(2-4)/EEE/PED/BGL/2025-26/1902','07-01-2026','PRJ-2026-205','PTC Mysuru UPS & battery replacement',
    me.id,me.name,'30-09-2026','Battery','12 V','200 AH','Exide','','BAT-12V-200','','60','Nos','Basement battery room'],
   ['PRO2220901','KN6065','S1BKN0142','0006363','TKT-55120',
    'DEPARTMENT OF POSTS','Postal Training Centre, Mysuru - 570010','PTC Mysuru','Karnataka','KN-Bangalore',
    'LOI 23(2-4)/EEE/PED/BGL/2025-26/1902','07-01-2026','PRJ-2026-205','PTC Mysuru UPS & battery replacement',
    me.id,me.name,'30-09-2026','UPS','5 KVA','','Prostarm','120','UPS-5K-120','SN-88213','4','Nos','Ground floor UPS room']];
  dl('buyback_provision_bulk_template_'+today()+'.csv',rows.map(csvRow).join('\n'));
}
async function bulkRead(el){
  const f=el.files&&el.files[0]; if(!f) return;
  const out=document.getElementById('bk_out'), go=document.getElementById('bk_go');
  try{
    let objs=null, emptyHdr=false;
    if(/\.csv$/i.test(f.name)) objs=rowsToObjects(parseCSVRows(await f.text()));
    else{
      if(typeof XLSX==='undefined') throw new Error('Excel reader unavailable — save the sheet as CSV and try again');
      const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true});
      for(const n of wb.SheetNames){
        const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',blankrows:true,raw:false,dateNF:'yyyy-mm-dd'});
        const o=rowsToObjects(rows); if(o&&o.length){ objs=o; break; } if(o) emptyHdr=true;
      }
    }
    if(!objs&&emptyHdr) throw new Error('The template has no material rows yet — fill one row per material line from row 5 down, then choose the file again.');
    if(!objs) throw new Error('No sheet in this file has a provision header row — it must carry '+
      'UID Number, Customer Name, Branch, Category and Quantity. Use the blank template.');
    const {groups,dups,probs}=groupBulk(objs);
    WIZ.bulk=groups; WIZ.dups=dups;
    out.innerHTML=`
     <div class="kpis" style="margin-bottom:12px">
      ${kpi('Provisions found',groups.length,objs.length+' rows read','k-teal','seeDetail(this)')}
      ${kpi('Line items',N(groups.reduce((a,g)=>a+g.items.length,0)),'Across all provisions','k-sky','seeDetail(this)')}
      ${kpi('Total quantity',N(groups.reduce((a,g)=>a+g.items.reduce((x,i)=>x+ +i.qty,0),0)),'Units provisioned',null,'seeDetail(this)')}
      ${kpi('Rows rejected',probs.length,probs.length?'Listed below':'None','k-'+(probs.length?'red':'teal'),
        probs.length?"document.getElementById('bulkProbs')&&document.getElementById('bulkProbs').scrollIntoView({behavior:'smooth'})":null)}
     </div>
     ${dups.length?`<div class="banner" style="border-left-color:var(--red);margin-bottom:12px">
       <b>${dups.length} provision(s) already exist and will not be imported</b>
       <p>A provision is identified by its <b>UID Number + PO Number</b>. These groups match a provision already in the
       system, so importing them would create a second copy of the same buyback.</p></div>
      <div class="panel" style="margin-bottom:12px"><div class="tbl-scroll" style="max-height:150px"><table>
       <thead><tr><th>UID / PO</th><th>Customer</th><th>Branch</th><th class="num">Lines</th><th>Already exists as</th><th>Rows</th></tr></thead>
       <tbody>${dups.map(g=>`<tr><td><b>${esc(g.uidNo)}</b><small>${esc(g.po)}</small></td><td>${esc(g.customer)}</td>
         <td>${esc(g.branch)}</td><td class="num">${g.items.length}</td>
         <td><b style="color:var(--red)">${esc(g.dup)}</b></td><td><small>${g.rows.join(', ')}</small></td></tr>`).join('')}
       </tbody></table></div></div>`:''}
     ${groups.length?`<div class="section-h" style="margin-top:0">New provisions to import — ${groups.length}</div>
      <div class="panel"><div class="tbl-scroll" style="max-height:230px"><table>
       <thead><tr><th>UID / PO</th><th>Customer / site</th><th>Project manager</th><th>Branch</th><th class="num">Lines</th><th class="num">Qty</th><th>Expected</th><th>Rows</th></tr></thead>
       <tbody>${groups.map(g=>`<tr><td><b>${esc(g.uidNo)}</b><small>${esc(g.po)}</small></td>
         <td>${esc(g.customer)}<small>${esc(g.site)}</small></td>
         <td>${esc(g.pm)}<small class="mono">${esc(g.pmId)}${g.pmId!==ME.id?' · on their behalf':''}</small></td>
         <td>${esc(g.branch)}</td>
         <td class="num">${g.items.length}</td><td class="num">${N(g.items.reduce((a,i)=>a+ +i.qty,0))}</td>
         <td class="mono">${g.expDate?fmtD(g.expDate):'—'}</td>
         <td><small>${g.rows.join(', ')}</small></td></tr>`).join('')}</tbody></table></div></div>`:''}
     ${!groups.length&&!probs.length&&dups.length?`<div class="panel">${emptyBox('Nothing new in this file','Every provision in it is already in the system.')}</div>`:''}
     ${probs.length?`<div class="section-h">Rejected rows</div>
      <div class="panel"><div class="tbl-scroll" style="max-height:160px"><table>
       <thead><tr><th class="num">Row</th><th>UID</th><th>Problem</th></tr></thead>
       <tbody>${probs.map(x=>`<tr><td class="num">${x.row}</td><td>${esc(x.uid)}</td>
         <td style="color:var(--red)">${esc(x.msg)}</td></tr>`).join('')}</tbody></table></div></div>`:''}`;
    if(go){ go.disabled=!groups.length;
      go.textContent=groups.length?('Import '+groups.length+' provision'+(groups.length>1?'s':'')):'Nothing to import'; }
  }catch(e){
    WIZ.bulk=null; WIZ.dups=null; if(go) go.disabled=true;
    out.innerHTML=`<div class="panel"><div class="empty"><b>Could not read the file</b>${esc(e.message)}</div></div>`;
  }
}
function bulkImport(){
  const groups=WIZ.bulk||[]; if(!groups.length) return;
  const sub=(document.getElementById('bk_submit')||{}).checked;
  const made=[];
  groups.forEach(g=>{
    const p=refInherit({id:'BBP-'+YR()+'-'+nextNo('prov',4),uidNo:g.uidNo,customer:g.customer,
      address:g.address,site:g.site,state:g.state,branch:g.branch,region:REGION[g.branch],po:g.po,poDate:g.poDate,
      projectId:g.projectId,projectName:g.projectName,pm:g.pm,pmId:g.pmId,createdBy:ME.id,createdAt:stamp(),
      expDate:g.expDate,provDate:today(),status:sub?'Action Required':'Draft',items:g.items,
      log:[{t:stamp(),by:ME.id,txt:'Created by bulk upload from spreadsheet rows '+g.rows.join(', ')+
        '. Project manager '+g.pm+' ('+g.pmId+')'+
        (g.pmId!==ME.id?', uploaded by '+ME.name+' ('+ME.id+')':'')+
        '.'+(refLine(g)?' Reference — '+refLine(g)+'.':'')}]},g);
    if(sub){
      p.log.push({t:stamp(),by:ME.id,txt:'Submitted — action required at '+p.branch+'.'});
      notify(USERS.filter(u=>u.role==='Branch'&&u.branch===p.branch).map(u=>u.email).join(', '),
        '[Buyback] Action required — '+p.id+' at '+p.branch,
        p.customer+', '+p.site+'. PO '+p.po+'. '+N(provQty(p))+' units to collect.');
    }
    DB.provisions.unshift(p); made.push(p.id);
  });
  const skipped=(WIZ.dups||[]).length;
  logSys('Bulk upload — '+made.length+' provision(s) created'+(sub?' and submitted':' as drafts')+
    (skipped?'. '+skipped+' duplicate(s) skipped.':'.'));
  WIZ.bulk=null; WIZ.dups=null; save(); closeDlg(); PAGE='prov'; render();
  toast(made.length+' provision(s) imported',
    (sub?'Submitted to their branches.':'Saved as drafts — submit them when ready.')+
    (skipped?' '+skipped+' duplicate(s) skipped.':''));
}

function newProvision(){
  WIZ.pv=[];
  dialog('New buyback provision',`
   <div class="hint" style="margin:0 0 18px">One provision per site. Key the reference identifiers and site details
    once, then add every material line to be bought back with <b>&#65291; Add line</b>. The provision is saved as a
    draft until you submit it to the branch.</div>

   <div class="formsec">Reference identifiers<span>Carried onto every downstream transaction</span></div>
   ${refForm({},'n_')}

   <div class="formsec">Customer and site</div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Customer name</label><input class="inp" id="n_cu" list="custl" placeholder="UCO Bank"><datalist id="custl">${CUSTOMERS.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="fg"><label class="f">Site name</label><input class="inp" id="n_si" placeholder="Jayanagar branch"></div>
   </div>
   <div class="fg"><label class="f">Site address</label><textarea class="inp" id="n_ad" rows="2" placeholder="Street, area, city, pin"></textarea></div>
   <div class="grid g3">
    <div class="fg"><label class="f req">Branch</label><select class="inp" id="n_br" onchange="syncState()">${opts(BRANCHES)}</select>
      <div class="fieldhint">Branch that will collect the material</div></div>
    <div class="fg"><label class="f">State</label><select class="inp" id="n_st">${opts(STATES)}</select></div>
    <div class="fg"><label class="f">Expected collection date</label><input class="inp" id="n_ed" type="date">
      <div class="fieldhint">Drives the overdue flag on the branch dashboard</div></div>
   </div>

   <div class="formsec">Purchase order and project</div>
   <div class="grid g3">
    <div class="fg"><label class="f req">PO number</label><input class="inp mono" id="n_po" placeholder="PO/2026/00418"></div>
    <div class="fg"><label class="f">PO date</label><input class="inp" id="n_pod" type="date"></div>
    <div class="fg"><label class="f">Project ID</label><input class="inp mono" id="n_pid" placeholder="PRJ-2026-018"></div>
   </div>
   <div class="grid g3">
    <div class="fg"><label class="f">Project name</label><input class="inp" id="n_pn" placeholder="Buyback recovery"></div>
    <div class="fg"><label class="f">Project manager</label><input class="inp" id="n_pm" value="${esc(ME.name)}"></div>
    <div class="fg"><label class="f">Provision date</label><input class="inp" id="n_pd" type="date" value="${today()}"></div>
   </div>

   <div class="formsec">Material to be bought back<span id="pvCount">No lines added yet</span></div>
   <div id="pvList"></div>
   ${provComposer('addPvLine()','Add a material line')}

   <div class="fg" style="margin-top:14px"><label class="f">Remarks for the branch</label>
     <input class="inp" id="n_rm" placeholder="site access, contact person, anything the collecting team should know"></div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn ghost" onclick="createProvision(false)">Save as draft</button>
    <button class="btn" onclick="createProvision(true)">Create &amp; submit to branch</button>`);
  syncState(); catFields(); drawPvLines();
}
/* the one line-item composer used by the provision form and by Add line on a draft */
function provComposer(action,title){
  return `<div class="composer">
    <div class="ctitle">${title||'Add a material line'}</div>
    <div class="grid g2">
     <div class="fg"><label class="f req">Material category</label><select class="inp" id="m_cat" onchange="catFields()">${opts(CATEGORIES)}</select></div>
     <div class="fg"><label class="f">Material code</label><input class="inp mono" id="m_code" placeholder="optional">
       <div class="fieldhint">Customer or Prostarm part code, if known</div></div>
    </div>
    <div id="catbox"></div>
    <div class="grid g3">
     <div class="fg"><label class="f req">Quantity</label><input class="inp" id="m_q" type="number" min="1" value="1"></div>
     <div class="fg"><label class="f">Unit of measurement</label><select class="inp" id="m_u">${opts(['Nos','Set','Kg','Mtr','Lot'])}</select></div>
     <div class="fg"><label class="f">Serial number</label><input class="inp mono" id="m_sn" placeholder="where applicable"></div>
    </div>
    <div class="addrow" style="margin-bottom:14px">
     <div class="fg"><label class="f">Line remarks</label><input class="inp" id="m_rm" placeholder="condition expected, location inside the site"></div>
     <button class="btn" style="white-space:nowrap;margin-bottom:0" onclick="${action}">&#65291; Add line</button>
    </div>
   </div>`;
}
function readProvLine(){
  const cat=val('m_cat'), q=numv('m_q')||1;
  return {id:uid('PI'),cat,cap:val('m_cap'),ah:val('m_ah'),make:val('m_make')||'Other',vdc:val('m_vdc'),
    code:val('m_code'),uom:val('m_u')||'Nos',serial:val('m_sn'),remarks:val('m_rm'),qty:q,collected:[]};
}
function clearProvLine(){ ['m_code','m_sn','m_rm'].forEach(k=>{const e=document.getElementById(k); if(e) e.value='';});
  const q=document.getElementById('m_q'); if(q) q.value=1; }
function addPvLine(){
  const l=readProvLine();
  if(l.qty<1) return toast('Quantity needed','Enter a quantity of one or more.');
  WIZ.pv.push(l); clearProvLine(); drawPvLines();
  toast('Line added',matDesc(l)+' × '+N(l.qty));
}
function delPvLine(id){ WIZ.pv=WIZ.pv.filter(l=>l.id!==id); drawPvLines(); }
function drawPvLines(){
  const box=document.getElementById('pvList'); if(!box) return;
  const c=document.getElementById('pvCount');
  const tot=WIZ.pv.reduce((a,l)=>a+ +l.qty,0);
  if(c) c.textContent=WIZ.pv.length?WIZ.pv.length+' line'+(WIZ.pv.length>1?'s':'')+' · '+N(tot)+' units':'No lines added yet';
  if(!WIZ.pv.length){ box.innerHTML=`<div class="panel"><div class="empty" style="padding:20px">
    <b>No material lines yet</b>Add the first one below. A provision cannot be submitted without at least one line.</div></div>`; return; }
  box.innerHTML=`<div class="panel"><div class="tbl-scroll"><table>
    <thead><tr><th class="num">#</th><th>Material</th><th>Code / serial</th><th>Category</th>
      <th class="num">Qty</th><th>UOM</th><th></th></tr></thead>
    <tbody>${WIZ.pv.map((l,ix)=>`<tr><td class="num">${ix+1}</td>
      <td><b>${esc(matDesc(l))}</b>${l.remarks?`<small>${esc(l.remarks)}</small>`:''}</td>
      <td class="mono">${esc(l.code)||'—'}${l.serial?`<small>${esc(l.serial)}</small>`:''}</td>
      <td>${esc(l.cat)}</td><td class="num">${N(l.qty)}</td><td>${esc(l.uom||'Nos')}</td>
      <td><button class="lnk" onclick="delPvLine('${l.id}')" title="Remove line">×</button></td></tr>`).join('')}</tbody>
    <tfoot><tr><th colspan="4">Total to be bought back</th><th class="num">${N(tot)}</th><th colspan="2"></th></tr></tfoot>
   </table></div></div>`;
}
function syncState(){ const b=val('n_br'), e=document.getElementById('n_st'); if(e&&STATE_OF[b]) e.value=STATE_OF[b]; }
function createProvision(submitNow){
  if(!val('n_cu')) return toast('Customer needed','Enter the customer name.');
  if(!val('n_po')) return toast('PO number needed','Enter the purchase order number.');
  if(!WIZ.pv.length) return toast('No material lines','Add at least one material line with ＋ Add line.');
  const R=refRead('n_');
  const dup=findProv(R.uidNo,val('n_po'));
  if(dup) return toast('Already raised',dup.id+' already covers UID '+(R.uidNo||'—')+' on PO '+val('n_po')+'.');
  const br=val('n_br');
  const p=Object.assign({id:'BBP-'+YR()+'-'+nextNo('prov',4),
    customer:val('n_cu'),address:val('n_ad'),site:val('n_si'),state:val('n_st'),branch:br,region:REGION[br],
    po:val('n_po'),poDate:val('n_pod'),projectId:val('n_pid'),projectName:val('n_pn')||'Buyback recovery',
    pm:val('n_pm'),pmId:ME.id,expDate:val('n_ed'),provDate:val('n_pd')||today(),remarks:val('n_rm'),
    status:'Draft',items:WIZ.pv.slice(),createdBy:ME.id,createdAt:stamp(),
    log:[{t:stamp(),by:ME.id,txt:'Provision created against PO '+val('n_po')+' with '+WIZ.pv.length+
      ' line(s), '+N(WIZ.pv.reduce((a,l)=>a+ +l.qty,0))+' unit(s).'+(refLine(R)?' Reference — '+refLine(R)+'.':'')}]},R);
  if(!p.uidNo) p.uidNo='—';
  DB.provisions.unshift(p); WIZ.pv=[]; save(); closeDlg();
  if(submitNow) submitProvision(p.id,true);
  openProv(p.id);
  if(!submitNow) toast('Draft created',p.id+' — submit it when the lines are final.');
}
/* What is actually at the site does not always match the provision. The branch
   adds the line it found, records the quantity and condition against it, and the
   provision carries it from then on — provisioned nil, collected what was there,
   so the variance tells the true story. */
function foundLineForm(pid){
  const p=byId(pid);
  dialog('Line found at site — '+p.id,
   `<div class="refbar"><b>${esc(p.id)}</b>${refChips(p)}</div>
   <div class="hint" style="margin:0 0 16px;border-left-color:var(--amber)">
    Use this when the material at the site is <b>not on the provision</b> — a different make or rating than the one
    raised, or something extra standing alongside it. The line joins this provision marked <b>Found at site</b>, with
    <b>nil provisioned</b> against it, so the shortfall on the original line and the excess on this one both stay visible.
    Material from a different site, or with no provision at all, belongs in <b>Additional collection</b> instead.</div>

   <div class="formsec">What was found<span>Site: ${esc(p.site||p.customer)}</span></div>
   <div class="grid g2">
    <div class="fg"><label class="f req">Material category</label><select class="inp" id="m_cat" onchange="catFields()">${opts(CATEGORIES)}</select></div>
    <div class="fg"><label class="f">Material code</label><input class="inp mono" id="m_code" placeholder="optional">
      <div class="fieldhint">Customer or Prostarm part code, if known</div></div>
   </div>
   <div id="catbox"></div>
   <div class="grid g3">
    <div class="fg"><label class="f">Serial number</label><input class="inp mono" id="m_sn" placeholder="where applicable"></div>
    <div class="fg"><label class="f">Replaces which line</label><select class="inp" id="fd_rep">
      <option value="">Nothing — this is extra material</option>
      ${p.items.filter(i=>!i.found).map(i=>`<option value="${i.id}">${esc(matDesc(i))}</option>`).join('')}
     </select><div class="fieldhint">Point at the provisioned line this turned up in place of, if any</div></div>
    <div class="fg"><label class="f">Unit of measurement</label><select class="inp" id="m_u">${opts(['Nos','Set','Kg','Mtr','Lot'])}</select></div>
   </div>
   <div class="fg"><label class="f">Why it differs from the provision</label>
    <input class="inp" id="fd_rm" placeholder="e.g. site had 100 AH Amaron in place of the 120 AH Exide raised">
    <div class="fieldhint">Carried onto the line and into the audit trail</div></div>
   <label class="f" style="display:flex;gap:9px;align-items:flex-start;margin-top:4px">
     <input type="checkbox" id="fd_nil" checked style="width:auto;margin-top:2px">
     <span>Record <b>nil collected</b> against the line it replaces, at the same time</span></label>
   <div class="fieldhint" style="margin-top:3px">The provisioned line was not at the site, so its balance is closed as a
    declared short carrying this same reason — instead of being left as an open shortfall. Nothing happens if no
    line is selected above.</div>

   <div class="formsec">Collect it now<span>Leave the quantity at nil to add the line and collect later</span></div>
   <div class="grid g3">
    <div class="fg"><label class="f">Quantity found</label><input class="inp" id="fd_q" type="number" min="0" value="" placeholder="0"></div>
    <div class="fg"><label class="f req">Physical condition</label><select class="inp" id="fd_c">${COLLECT_CONDS.map(c=>`<option>${c.k}</option>`).join('')}</select>
      <div class="fieldhint">Decides where the material lands</div></div>
    <div class="fg"><label class="f">Collection date</label><input class="inp" id="fd_d" type="date" value="${today()}"></div>
   </div>
   <div class="fg"><label class="f">Photograph</label><input class="inp" type="file" id="fd_f" accept="image/*"></div>
   <div class="hint">Anything collected here is held as a <b>draft</b> with the rest of the collection until you press
    <b>Submit collection</b>, and only then does it reach stock.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn amber" onclick="saveFoundLine('${pid}')">Add line found at site</button>`);
  catFields();
}
function saveFoundLine(pid){
  const p=byId(pid);
  const q=numv('fd_q'), cond=val('fd_c'), repl=val('fd_rep');
  if(!(q>0)) return toast('Quantity needed','Enter the quantity actually found at site.');
  const rl=repl?p.items.find(x=>x.id===repl):null;
  const l={id:uid('PI'),cat:val('m_cat'),cap:val('m_cap'),ah:val('m_ah'),make:val('m_make')||'Other',vdc:val('m_vdc'),
    code:val('m_code'),serial:val('m_sn'),uom:val('m_u')||'Nos',remarks:val('fd_rm'),
    qty:0,found:true,foundBy:ME.id,foundAt:stamp(),replacesId:repl||'',replaces:rl?matDesc(rl):'',collected:[]};
  p.items.push(l);
  const doNil=(document.getElementById('fd_nil')||{}).checked;
  logP(p,'Line found at site and added by the branch: '+matDesc(l)+
    (rl?' — in place of '+matDesc(rl):' — extra material, not provisioned')+
    (l.remarks?'. '+l.remarks:'')+' Nil provisioned against it.');
  if(q>0){
    const f=document.getElementById('fd_f');
    l.collected.push(refInherit({id:uid('CL'),qty:q,date:val('fd_d')||today(),cond,
      remarks:'Found at site'+(l.remarks?' — '+l.remarks:''),
      photo:f&&f.files&&f.files[0]?BB.photoName(f.files[0]):'',by:ME.id,draft:true},p));
    logP(p,'Collection recorded against the found line — '+N(q)+' unit(s) as '+cond+', held in draft.');
  }
  let nilMsg='';
  if(rl&&doNil&&!isNil(rl)){
    const n=declareNil(p,rl,l.remarks||('Not at the site — '+matDesc(l)+' found in its place.'),val('fd_d')||today());
    nilMsg=' '+N(n.qty)+' unit(s) of '+matDesc(rl)+' closed as nil collected.';
  }
  if(p.status==='Action Required'||p.status==='Submitted') p.status='Partially Collected';
  save(); closeDlg(); openProv(p.id);
  toast('Line added',matDesc(l)+(q>0?' · '+N(q)+' unit(s) in draft':' · collect it when ready')+
    '. Marked Found at site on '+p.id+'.'+nilMsg);
}
function addProvItem(id){
  dialog('Add material line — '+id,
   `<div class="hint" style="margin:0 0 16px">The reference identifiers and site details already on ${id} apply to this line.</div>`+
   provComposer(`saveProvItem('${id}')`,'Material line'),
   `<button class="btn ghost" onclick="closeDlg()">Close</button>`);
  catFields();
}
function catFields(){
  const cat=val('m_cat')||'UPS', box=document.getElementById('catbox'); if(!box) return;
  const f=CATFIELDS[cat]||[];
  const fld=k=>{
    if(k==='cap') return `<div class="fg"><label class="f">Capacity</label><select class="inp" id="m_cap">${opts(CAPS[cat]||['—'])}</select></div>`;
    if(k==='ah')  return `<div class="fg"><label class="f">AH rating</label><select class="inp" id="m_ah">${opts(AHS)}</select></div>`;
    if(k==='make')return `<div class="fg"><label class="f">Make</label><select class="inp" id="m_make">${opts(MAKES)}</select></div>`;
    if(k==='vdc') return `<div class="fg"><label class="f">VDC</label><select class="inp" id="m_vdc">${opts(VDCS)}</select></div>`;
    return '';
  };
  box.innerHTML=cat==='Battery Cage'
    ? `<div class="grid g2">${fld('cap')}<div class="fg"><label class="f">Make</label><select class="inp" id="m_make">${opts(MAKES)}</select></div></div>`
    : `<div class="grid g3">${f.map(fld).join('')}</div>`;
}
function saveProvItem(id){
  const p=byId(id), l=readProvLine();
  if(l.qty<1) return toast('Quantity needed','Enter a quantity of one or more.');
  p.items.push(l);
  logP(p,'Line item added: '+matDesc(l)+' × '+N(l.qty)+'.');
  clearProvLine(); save(); render();
  toast('Line added',matDesc(l)+' × '+N(l.qty)+' · '+p.items.length+' line(s) on '+id+'.');
}
function delProvItem(id,iid){
  const p=byId(id), i=p.items.find(x=>x.id===iid); if(!i) return;
  if((i.collected||[]).length) return toast('Cannot remove','Collection has already been recorded against this line.');
  if(i.found&&!['Branch','Admin'].includes(ME.role)) return toast('Not yours to remove','The branch added this line at the site.');
  p.items=p.items.filter(x=>x.id!==iid);
  logP(p,'Line item removed: '+matDesc(i)+' × '+N(i.qty)+'.');
  save(); render(); toast('Line removed',matDesc(i)+' taken off '+id+'.');
}
function submitProvision(id,quiet){
  const p=byId(id);
  if(!p.items.length) return toast('No line items','Add at least one material line before submitting.');
  if(p.status!=='Draft') return toast('Already submitted',id+' is at '+p.status+'.');
  p.status='Action Required'; p.submittedAt=stamp(); p.submittedBy=ME.id;
  logP(p,'Provision submitted. Collection is now with '+p.branch+'.');
  notify(USERS.filter(u=>u.role==='Branch'&&u.branch===p.branch).map(u=>u.email).join(', '),
    '[Buyback] Action required — '+p.id+' at '+p.branch,
    p.customer+', '+p.site+'. PO '+p.po+'. '+N(provQty(p))+' units to collect by '+fmtD(p.expDate)+'.'+
    (refLine(p)?' Reference — '+refLine(p)+'.':''));
  save(); render();
  const bu=USERS.filter(u=>u.role==='Branch'&&u.branch===p.branch).map(u=>u.id).join(' / ');
  toast('Submitted to '+p.branch,(quiet?p.id+' created and submitted. ':'')+'Sign in as '+(bu||'a branch user')+
    ' to see it under Collection — action required.');
}
function viewProvision(id){
  const p=byId(id); if(!p) return emptyBox('Provision not found');
  const canEdit=(ME.role==='Project'&&p.pmId===ME.id||ME.role==='Admin')&&p.status==='Draft';
  const canCollect=(ME.role==='Branch'&&p.branch===ME.branch||ME.role==='Admin')&&
    ['Action Required','Partially Collected','Submitted'].includes(p.status);
  document.getElementById('pgActions').innerHTML=
    `<button class="btn ghost sm" onclick="back()">Back</button>`+
    (canEdit?`<button class="btn ghost sm" onclick="addProvItem('${p.id}')">Add line item</button><button class="btn teal sm" onclick="submitProvision('${p.id}')">Submit to branch</button>`:'')+
    (canCollect?`<button class="btn amber sm" onclick="foundLineForm('${p.id}')">＋ Line found at site</button>
      <button class="btn teal sm" onclick="closeCollection('${p.id}')">Mark collection complete</button>`:'')+
    (['Branch','Admin'].includes(ME.role)&&DB.stock.some(x=>x.locType==='BranchCollection'&&x.srcRef===p.id&&x.qty>0)
      ?`<button class="btn sm" onclick="hoStart('${p.id}')">Hand over to TRCE</button>`:'');

  const n=nextAction(p), sl=slaOf(p), T=trfFor(p), R=repFor(p);
  const v=variance(p), tab=TAB.prov||'ov';
  const bu=USERS.filter(u=>u.role==='Branch'&&u.branch===p.branch).map(u=>u.id).join(' / ');

  /* ---- tab bodies ---- */
  const dN=draftCount(p), dQ=draftQty(p);
  const overview=`
   ${p.issueRef?(()=>{const iss=DB.issues.find(x=>x.id===p.issueRef);
     return `<div class="banner" style="border-left-color:var(--c-eng)"><b>Return against issue ${esc(p.issueRef)}${iss?' — '+esc(retStatus(iss)):''}</b>
     <p>Raised automatically when serviceable material was issued to ${esc(p.site)}. These units were replaced at site
     and are due back. Record what came back on each line below and press <b>Submit collection</b> — Pending returns
     and Request tracking update from this same record${iss?` (issued ${N(issQty(iss))}, returned ${N(retQty(iss))}, pending <b>${N(pendQty(iss))}</b>)`:''}.
     A unit that came back different from the one issued: use <b>Line found at site</b> and pick the line it replaces.</p>
     ${iss?`<div style="margin-top:10px"><button class="btn ghost sm" onclick="go('returns')">Open Pending returns</button></div>`:''}</div>`;})():''}
   ${finQ(p)?`<div class="banner red"><b>Finance query — ${esc(userName(finQ(p).by))} · ${fmtD(finQ(p).at)}</b><p>${esc(finQ(p).txt)}</p>
     ${finOwner('Provision',p)?`<div style="margin-top:10px"><button class="btn amber sm" onclick="finReplyForm('Provision','${p.id}')">Answer the query</button></div>`:''}</div>`
    :p.fin&&p.fin.status==='Approved'?`<div class="banner" style="border-left-color:var(--teal)"><b>Finance approved &amp; closed — ${esc(userName(p.fin.by))} · ${fmtD(p.fin.at)}</b><p>${esc(p.fin.remarks)}</p></div>`
    :p.status==='Fully Collected'&&finCanAct()?`<div class="banner"><b>Collection complete — waiting for finance check</b><p>Check the figures below, then approve &amp; close or raise a query.</p>
     <div style="margin-top:10px"><button class="btn teal sm" onclick="finCheck('Provision','${p.id}')">Finance check</button></div></div>`:''}
   ${dQ?`<div class="banner" style="border-left-color:var(--amber)"><b>${dN} collection entr${dN>1?'ies':'y'} in draft — ${N(dQ)} unit(s)</b>
     <p>Nothing has reached branch stock yet. Keep adding lines, then press <b>Submit collection</b> at the bottom right.
     Until you do, the entries can still be discarded and nothing is visible to TRCE or audit.</p></div>`:''}
   ${p.status==='Draft'?`<div class="banner" style="border-left-color:var(--red)"><b>Still a draft — the branch cannot see this yet</b>
     <p>Add line items, then press <b>Submit to branch</b>. It will land with ${esc(p.branch)} — demo login ${bu||'(none seeded)'}.</p></div>`:''}
   <div class="kpis" style="margin-bottom:14px">
    ${kpi('Provisioned',N(provQty(p)),p.items.length+' line items',null,"document.querySelector('.itemtbl').scrollIntoView({behavior:'smooth'})")}
    ${kpi('Collected',N(collQty(p)),collQty(p)?'latest '+fmtD(p.items.flatMap(i=>i.collected.map(c=>c.date)).sort().pop()):'Nothing collected yet','k-teal','seeDetail(this)')}
    ${kpi(v>=0?'Short':'Excess',N(Math.abs(v)),Math.abs(varPct(p)).toFixed(1)+'% against provision','k-'+(v===0?'teal':v>0?'red':'amber'),'seeDetail(this)')}
    ${kpi('Outcome',v===0?'Exact':v>0?'Short':'Over',collQty(p)?'Branch updated':'Pending','k-sky',
      "goTo('reports','rep','var')")}
   </div>
   <div class="refbar"><b>Reference identifiers</b>${refChips(p)}</div>
   <div class="panel"><div class="pad"><div class="meta">
    <div><span>Customer</span><b>${esc(p.customer)}</b></div>
    <div><span>PO number</span><b>${esc(p.po)}</b></div>
    <div><span>PO date</span><b>${fmtD(p.poDate)}</b></div>
    <div><span>Project ID</span><b>${esc(p.projectId)}</b></div>
    <div><span>Project manager</span><b>${esc(p.pm)}</b></div>
    <div><span>Site name</span><b>${esc(p.site)}</b></div>
    <div><span>State</span><b>${esc(p.state)}</b></div>
    <div><span>Branch / region</span><b>${esc(p.branch)} · ${p.region}</b></div>
    <div><span>Expected collection</span><b>${fmtD(p.expDate)}</b></div>
    <div><span>Provision date</span><b>${fmtD(p.provDate)}</b></div>
    <div><span>Raised by</span><b>${esc(userName(p.createdBy||p.pmId))}</b></div>
    <div><span>Status</span><b>${tag(p.status)}</b></div>
   </div>${p.remarks?`<div class="meta" style="margin-top:14px"><div><span>Remarks for the branch</span><b style="font-weight:400">${esc(p.remarks)}</b></div></div>`:''}
   ${p.address?`<div class="meta" style="margin-top:14px"><div><span>Site address</span><b style="font-weight:400">${esc(p.address)}</b></div></div>`:''}</div></div>

   <div class="section-h">Material line items${canCollect?' — record collection per line':''}</div>
   ${canCollect?`<div class="hint" style="margin:-4px 0 10px">Material at the site not matching this provision — a
     different make or rating, or something extra — goes on with <b>＋ Line found at site</b>. It joins the
     provision with nil provisioned against it, so the shortfall and the excess are both reported. A provisioned line
     that simply was not there is closed with <b>Nil at site</b> and a reason, rather than left as an open balance.
     ${openShort(p)?`<b>${openShort(p)} line(s)</b> still show an open shortfall.`:'Every short line has been accounted for.'}</div>`:''}
   ${nilLines(p)?`<div class="hint" style="margin:-4px 0 10px;border-left-color:var(--red)"><b>${nilLines(p)} line(s)
     declared nil at site — ${N(p.items.reduce((a,i)=>a+nilQty(i),0))} unit(s).</b> Closed as a declared short with a
     reason on each, visible to audit.</div>`:''}
   <div class="panel"><div class="tbl-scroll"><table class="itemtbl">
    <thead><tr><th>Category</th><th>Material</th><th>Code / serial</th><th>Make</th><th class="num">Provisioned</th><th class="num">Submitted</th>
    <th class="num">In draft</th><th class="num">Variance</th><th>Condition split</th><th>Collection entries</th>${canCollect||canEdit?'<th></th>':''}</tr></thead>
    <tbody>${p.items.map(i=>{
      const got=itemColl(i), d=(+i.qty)-got;
      const ent=(i.collected||[]).length?i.collected.map(c=>`<div class="rcpt">${tag(c.cond)}<b>${N(c.qty)}</b> nos
         ${isDraftC(c)?'<span class="tag t-amber">Draft</span>':''}
         <small>${fmtD(c.date)}${c.photo?' · '+photoLink(c.photo):''}</small>
         ${canCollect&&isDraftC(c)?`<button class="lnk" onclick="delColl('${p.id}','${i.id}','${c.id}')" title="Discard draft">×</button>`:''}</div>`).join('')
         :'<small style="color:var(--muted)">Not collected</small>';
      const dq=itemDraft(i);
      return `<tr class="${dq?'draftrow':''}"><td>${esc(i.cat)}</td>
       <td><b>${esc(matDesc(i))}</b>${i.found?`<small><span class="tag t-amber">Found at site</span>${
          i.replaces?' in place of '+esc(i.replaces):' · not provisioned'}</small>`:''}${
          isNil(i)?`<small><span class="tag t-red">Nil at site</span>${N(i.nil.qty)} unit(s) not there</small>
            <small>${esc(i.nil.reason)}</small>`:''}${
          i.remarks?`<small>${esc(i.remarks)}</small>`:(!i.found&&!isNil(i)&&i.vdc&&i.vdc!=='—'?`<small>${esc(i.vdc)} VDC</small>`:'')}</td>
       <td class="mono">${esc(i.code)||'—'}${i.serial?`<small>${esc(i.serial)}</small>`:''}</td>
       <td>${esc(i.make)}</td>
       <td class="num">${i.found?'<span style="color:var(--muted)">nil</span>':N(i.qty)}</td><td class="num">${N(got)}</td>
       <td class="num" style="color:${dq?'var(--amber)':'var(--muted)'};font-weight:${dq?600:400}">${dq?N(dq):'—'}</td>
       <td class="num" style="font-weight:600;color:${i.found?'var(--amber)':d===0?'var(--teal)':d>0?'var(--red)':'var(--amber)'}">${
         i.found?(got?'+'+N(got):'—'):d===0?'exact':d>0?'-'+N(d):'+'+N(-d)}${
         isNil(i)?'<small style="color:var(--muted);font-weight:500">declared</small>':''}</td>
       <td>${(()=>{const m={};(i.collected||[]).forEach(c=>m[c.cond]=(m[c.cond]||0)+ +c.qty);
         const ks=Object.keys(m); return ks.length?ks.map(k=>`<div class="rcpt">${tag(k)}<b>${N(m[k])}</b></div>`).join(''):'<small style="color:var(--muted)">—</small>';})()}</td>
       <td>${ent}</td>
       ${canCollect?`<td class="nowrap"><button class="btn ghost sm" onclick="collectForm('${p.id}','${i.id}')">Collect</button>${
          i.found?'':isNil(i)
            ? `<button class="btn ghost sm" style="margin-left:5px" onclick="nilForm('${p.id}','${i.id}')">Reopen</button>`
            : (((+i.qty)-itemColl(i)-itemDraft(i))>0
               ? `<button class="btn ghost sm" style="margin-left:5px" onclick="nilForm('${p.id}','${i.id}')">Nil at site</button>`:'')}</td>`
         :canEdit?`<td><button class="lnk" onclick="delProvItem('${p.id}','${i.id}')" title="Remove line">×</button></td>`:''}</tr>`;}).join('')}
    </tbody>
    <tfoot><tr><th colspan="4">Total</th><th class="num">${N(provQty(p))}</th><th class="num">${N(collQty(p))}</th>
      <th class="num" style="color:${draftQty(p)?'var(--amber)':'var(--muted)'}">${draftQty(p)?N(draftQty(p)):'—'}</th>
      <th class="num" style="color:${varColor(varPct(p))}">${v===0?'exact':v>0?'-'+N(v):'+'+N(-v)}</th>
      <th>${(()=>{const m={};p.items.forEach(i=>(i.collected||[]).forEach(c=>m[c.cond]=(m[c.cond]||0)+ +c.qty));
        return Object.keys(m).map(k=>`<div class="rcpt">${tag(k)}<b>${N(m[k])}</b></div>`).join('')||'—';})()}</th>
      <th colspan="${canCollect||canEdit?3:2}"></th></tr></tfoot>
   </table></div></div>`;

  const timeline=(()=>{
    const ev=routeOf(p).filter(x=>x.st!=='skip').map(x=>({lb:x.lb,sb:x.sb,st:x.st,who:x.who.name,role:x.who.role,next:x.next}));
    return `<div class="panel"><div class="pad"><ul class="timeline">${ev.map((e,i)=>`
      <li class="${e.st==='cur'?'now':''}"><time>${esc(e.sb||'—')}</time>
        <span><strong>${esc(e.lb)}</strong>${e.st==='cur'?' — in progress':''}
          <span class="tl-gap">${esc(e.who||'')}${e.role?' · '+esc(e.role):''}</span>
          ${e.st==='cur'?`<br><small style="color:var(--muted)">${esc(e.next)}</small>`:''}</span></li>`).join('')}
     </ul></div></div>
     <div class="section-h">Event log</div>
     <div class="panel"><div class="pad"><ul class="log">${p.log.slice().reverse().map(l=>
       `<li><time>${fmtD(l.t)}</time><span><b>${esc(userName(l.by))}</b> — ${esc(l.txt)}</span></li>`).join('')}</ul></div></div>`;})();

  const shipments=T.length?`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Transfer</th><th>Type</th><th>From → To</th><th class="num">Sent</th><th class="num">Received</th>
     <th>Despatch mode / docket</th><th>Status</th></tr></thead>
     <tbody>${T.map(t=>{const sent=t.lines.reduce((a,l)=>a+ +l.qtySent,0),
       rec=t.lines.reduce((a,l)=>a+(l.qtyRecd==null?0:+l.qtyRecd),0), any=t.lines.some(l=>l.qtyRecd!=null);
       return `<tr class="clickrow" onclick="openTrf('${t.id}')"><td><b>${t.id}</b><small>${fmtD(t.createdAt)}</small></td>
        <td><small>${esc(TTYPE(t.type).label)}</small></td><td>${esc(t.fromBranch)}<small>→ ${esc(t.toBranch)}</small></td>
        <td class="num">${N(sent)}</td><td class="num">${any?N(rec):'—'}</td>
        <td>${(()=>{const n=trfNext(t); return n.label
          ? `<small${n.mine?' style="color:var(--c-stop);font-weight:600"':''}>${esc(n.label)}</small><small>${esc(n.who)}</small>`
          : '<small style="color:var(--muted)">—</small>';})()}</td>
        <td>${tag(t.status)}</td></tr>`;}).join('')}</tbody></table></div></div>`
    :`<div class="panel">${emptyBox('No shipments yet','Material moves to TRCE through a transfer note.')}</div>`;

  const repairs=R.length?`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Ticket</th><th>Material</th><th>Location</th><th class="num">Qty</th><th>Outcome split</th>
     <th>Engineer</th><th class="num">TAT</th><th>Status</th></tr></thead>
     <tbody>${R.map(r=>`<tr><td><b>${r.id}</b><small>${fmtD(r.openedAt)}</small></td><td>${esc(matDesc(r))}</td>
       <td>${esc(r.branch)}<small>${LOC[r.loc]}</small></td><td class="num">${N(r.qty)}</td>
       <td>${(()=>{const o=[],bal=(+r.qty)-((r.repairedQty||0)+(r.scrapQty||0));
         if(r.repairedQty) o.push(`<div class="rcpt">${bkt('Reusable')}<b>${N(r.repairedQty)}</b></div>`);
         if(r.scrapQty) o.push(`<div class="rcpt">${bkt('Scrap')}<b>${N(r.scrapQty)}</b></div>`);
         if(bal>0) o.push(`<div class="rcpt"><span class="cls cls-faulty">On bench</span><b>${N(bal)}</b></div>`);
         return o.join('')||'—';})()}</td>
       <td><small>${esc(r.engineer)}</small></td><td class="num">${days(r.openedAt,r.closedAt)} d</td>
       <td>${tag(r.status)}</td></tr>`).join('')}</tbody></table></div></div>`
    :`<div class="panel">${emptyBox('No repair tickets','Nothing from this provision has gone to the bench.')}</div>`;

  const files=(()=>{const rows=[];
    p.items.forEach(i=>(i.collected||[]).forEach(c=>{ if(c.photo)
      rows.push([fmtD(c.date),matDesc(i),c.photo,'Collection photo',userName(c.by)]);}));
    T.forEach(t=>((t.dispatch||{}).photos||[]).forEach(f=>rows.push([fmtD(t.dispatch.date),t.id,f,'Dispatch photo',userName(t.dispatch.by)])));
    return rows.length?`<div class="panel"><div class="tbl-scroll"><table>
      <thead><tr><th>Date</th><th>Against</th><th>File</th><th>Kind</th><th>By</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td class="mono">${r[0]}</td><td>${esc(r[1])}</td><td><b>${photoLink(r[2])}</b></td>
        <td>${esc(r[3])}</td><td><small>${esc(r[4])}</small></td></tr>`).join('')}</tbody></table></div></div>`
      :`<div class="panel">${emptyBox('No attachments','Photographs captured at collection and dispatch appear here.')}</div>`;})();

  const audit=`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>When</th><th>Who</th><th>Role</th><th>What changed</th></tr></thead>
     <tbody>${p.log.slice().reverse().map(l=>{const u=USERS.find(x=>x.id===l.by)||{};
       return `<tr><td class="mono">${fmtD(l.t)}</td><td>${esc(userName(l.by))}</td>
        <td><small>${esc(ROLE_LABEL[u.role]||'—')}</small></td><td>${esc(l.txt)}</td></tr>`;}).join('')}
     </tbody></table></div></div>`;

  const TABS=[['ov','Overview',''],['tl','Progress timeline',routeOf(p).filter(x=>x.st!=='skip').length],
    ['sh','Shipments',T.length],['rp','Repair',R.length],['at','Attachments',photosFor(p)],
    ['au','Audit trail',p.log.length]];

  return `
  <div class="req-head">
    ${tag(p.status)}<span class="prio ${sl.prio.toLowerCase()}">${sl.prio}</span>
    <span class="sla-chip ${sl.cls}">${esc(sl.txt)}</span>
    <span class="call">PO ${esc(p.po)}, ${esc(p.customer)} · ${esc(p.site)}, ${esc(p.branch)}</span>
  </div>
  <div class="route-wrap">
    ${routeHTML(p)}
    <div class="waiting">Next: <b>${esc(n.text)}</b>${n.who?` · waiting with ${esc(n.who)} (${esc(n.role)})`:''}</div>
  </div>
  <div class="tabs" style="margin-top:16px">${TABS.map(([k,l,c])=>
    `<button class="${tab===k?'on':''}" onclick="TAB.prov='${k}';render()">${l}${c?`<span class="nav-badge">${c}</span>`:''}</button>`).join('')}</div>
  ${tab==='ov'?overview:tab==='tl'?timeline:tab==='sh'?shipments:tab==='rp'?repairs:tab==='at'?files:audit}
  ${canCollect&&dQ?`<div class="submitbar">
     <div class="msg"><b>${dN} entr${dN>1?'ies':'y'} in draft · ${N(dQ)} unit(s)</b>
       <small>Not yet in branch stock — review the lines above, then submit</small></div>
     <button class="btn ghost sm" onclick="discardDrafts('${p.id}')">Discard all</button>
     <button class="btn teal" onclick="submitCollection('${p.id}')">Submit collection</button></div>`:''}`;
}

