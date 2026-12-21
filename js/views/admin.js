/* Masters & administration
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   ADMIN
   ============================================================ */
function viewAdmin(){
  document.getElementById('pgActions').innerHTML=ONLINE()?'':
    `<button class="btn ghost sm" onclick="if(confirm('Reset all demo data?'))resetAll()">Reset demo data</button>`;
  const t=TAB.adm||'users';
  const tabs=[['users','Users & roles'],['branch','Branch master'],['cat','Material categories'],
    ['act','Activity log'],['notif','Notifications'],['cloud','Connection & data']];
  let body='';
  if(t==='users') body=usersTab();
  else if(t==='branch') body=`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Code</th><th>Branch</th><th>State</th><th>Region</th><th class="num">Stock on hand</th><th>Status</th></tr></thead>
     <tbody>${BRANCH_MASTER.map(b=>`<tr><td class="mono"><b>${b.code}</b></td><td>${esc(b.name)}</td><td>${esc(b.state)}</td>
       <td>${b.region}</td><td class="num">${N(sumQty(DB.stock.filter(s=>s.branch===b.name&&s.locType!=='Disposed')))}</td>
       <td><span class="tag t-teal">${b.status}</span></td></tr>`).join('')}</tbody></table></div></div>`;
  else if(t==='cat') body=`<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Category</th><th>Fields captured</th><th class="num">Units in system</th></tr></thead>
     <tbody>${CATEGORIES.map(c=>`<tr><td><b>${c}</b></td>
       <td>${(CATFIELDS[c]||[]).map(f=>FLAB[f]).join(' · ')||'Quantity only'} · Quantity</td>
       <td class="num">${N(sumQty(DB.stock.filter(s=>s.cat===c&&s.locType!=='Disposed')))}</td></tr>`).join('')}
     </tbody></table></div></div>`;
  else if(t==='act') body=`<div class="panel"><div class="pad"><ul class="log">${DB.log.length?DB.log.slice(0,60).map(l=>`<li><time>${fmtD(l.t)}</time><span><b>${esc(userName(l.by))}</b> — ${esc(l.txt)}</span></li>`).join(''):'<li>No activity yet.</li>'}</ul></div></div>`;
  else if(t==='cloud') body=dataPanel();
  else body=`<div class="panel"><div class="pad"><ul class="log">${DB.notif.length?DB.notif.slice(0,40).map(n=>`<li><time>${fmtD(n.t)}</time><span><b>${esc(n.subject)}</b><br><small style="color:var(--muted)">to ${esc(n.to)||'—'}${n.status?' · '+({QUEUED:'e-mail queued',SENT:'e-mailed',LOCAL:'not e-mailed (local / no address)'}[n.status]||esc(n.status)):''}</small><br>${esc(n.body)}</span></li>`).join(''):'<li>No notifications yet.</li>'}</ul></div></div>`;
  return `<div class="tabs">${tabs.map(([k,l])=>`<button class="${t===k?'on':''}" onclick="TAB.adm='${k}';render()">${l}</button>`).join('')}</div>`+body;
}


/* =============================================== the real user list, imported
   Nothing is applied unless every row passes. A half-imported user list would
   lock somebody out, and the person importing it is usually the only one who
   could put it right. */
function userRowsToObjects(rows){
  const hi=HDR_AT(rows,['Employee ID','Full Name','Role','Branch']);
  if(hi<0) return null;
  const hdr=rows[hi].map(c=>String(c).trim());
  const ix=n=>hdr.indexOf(n);
  const out=[];
  for(let r=hi+1;r<rows.length;r++){
    const row=rows[r]; if(!row) continue;
    const get=n=>{const i=ix(n); return i<0?'':String(row[i]===undefined?'':row[i]).trim();};
    if(!get('Employee ID')&&!get('Full Name')&&!get('Email')) continue;
    out.push({row:r+1,id:get('Employee ID'),name:get('Full Name'),email:get('Email'),
      role:get('Role'),branch:get('Branch'),region:get('Region'),
      reportsTo:get('Reports To (Emp ID)'),active:get('Active')});
  }
  return out;
}

function checkUsers(raw){
  const probs=[],good=[];
  const seenId={},seenMail={},newBranch={};
  const heads=new Set(raw.filter(u=>roleKey(u.role)==='ProjectHead').map(u=>u.id.toUpperCase()));
  raw.forEach(u=>{
    const bad=[];
    if(!u.id) bad.push('no Employee ID');
    else if(!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(u.id)) bad.push('Employee ID has characters other than letters, digits, dot, dash or underscore');
    else if(seenId[u.id.toUpperCase()]) bad.push('Employee ID '+u.id+' is already used on row '+seenId[u.id.toUpperCase()]);
    if(!u.name) bad.push('no Full Name');
    /* Optional by design. The online build signs people in against Microsoft 365,
       so an address here has no job to do and is a personal detail best left out. */
    if(u.email){
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u.email)) bad.push('Email does not look like an address');
      else if(seenMail[u.email.toLowerCase()]) bad.push('Email is already used on row '+seenMail[u.email.toLowerCase()]);
    }
    const role=roleKey(u.role);
    if(!u.role) bad.push('no Role');
    else if(!role) bad.push('Role "'+u.role+'" is not one of: '+Object.values(ROLE_LABEL).join(', '));
    if(!u.branch) bad.push('no Branch');
    else if(USER_BRANCHES.indexOf(u.branch)<0&&!newBranch[u.branch]){
      /* A branch nobody has heard of is a new branch if the sheet says which
         region it is in, and a typo if it does not. */
      if(u.region) newBranch[u.branch]={name:u.branch,region:u.region,
        code:freeBranchCode(u.branch,Object.values(newBranch).map(b=>b.code)),state:'',status:'Active'};
      else bad.push('Branch "'+u.branch+'" is not in the branch master, and the row gives no '
        +'Region, so it cannot be added as a new one. Either correct the branch or fill in Region.');
    }
    if(u.reportsTo){
      if(role!=='Project') bad.push('Reports To is only meaningful on a Project team row');
      else if(!heads.has(u.reportsTo.toUpperCase())) bad.push('Reports To "'+u.reportsTo+'" is not the Employee ID of a Project head on this sheet');
    }
    if(u.active&&!/^(yes|no|true|false|y|n|1|0|active|inactive)$/i.test(u.active))
      bad.push('Active must be Yes or No');
    if(bad.length){ probs.push({row:u.row,who:u.name||u.id||'(blank)',why:bad}); return; }
    seenId[u.id.toUpperCase()]=u.row; if(u.email) seenMail[u.email.toLowerCase()]=u.row;
    good.push({id:u.id,name:u.name,email:u.email,role:role,branch:u.branch,
      region:u.region||REGION[u.branch]||(newBranch[u.branch]||{}).region||'West',
      reportsTo:u.reportsTo||'',
      active:!/^(no|false|n|0|inactive)$/i.test(u.active||'yes')});
  });
  /* an import with nobody who can administer the portal locks everyone out */
  if(good.length&&!good.some(u=>u.role==='Admin'&&u.active!==false))
    probs.push({row:0,who:'The sheet as a whole',
      why:['no active Administrator row — importing this would lock you out of the portal']});
  return {good,probs,newBranch:Object.values(newBranch)};
}
const roleKey=v=>{
  const s=String(v||'').trim(); if(!s) return '';
  if(ROLE_LABEL[s]) return s;
  return ROLE_OF_LABEL[s.toLowerCase()]||'';
};

function userTemplate(){
  const row=o=>USER_COLS.map(c=>o[c]!==undefined?o[c]:'');
  dl('user_master_template_'+today()+'.csv',[USER_COLS,
    row({'Employee ID':'DEMO-PH1','Full Name':'Example project head','Email':'',
      'Role':'Project head','Branch':'Head Office','Region':'West','Active':'Yes'}),
    row({'Employee ID':'DEMO-PM3','Full Name':'Example project team member','Email':'',
      'Role':'Project team','Branch':'Head Office','Region':'West','Reports To (Emp ID)':'DEMO-PH1','Active':'Yes'}),
    row({'Employee ID':'DEMO-AD1','Full Name':'Your administrator','Email':'',
      'Role':'Administrator','Branch':'Head Office','Region':'West','Active':'Yes'}),
  ].map(csvRow).join('\n'));
}

async function userImportRead(el){
  const f=el.files&&el.files[0]; if(!f) return;
  const out=document.getElementById('uo_out'), go=document.getElementById('uo_go');
  try{
    let objs=null;
    if(/\.csv$/i.test(f.name)) objs=userRowsToObjects(parseCSVRows(await f.text()));
    else{
      if(typeof XLSX==='undefined') throw new Error('Excel reader unavailable — save the sheet as CSV and try again');
      const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true});
      for(const n of wb.SheetNames){
        const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',blankrows:true,raw:false});
        const o=userRowsToObjects(rows); if(o&&o.length){ objs=o; break; }
      }
    }
    if(!objs) throw new Error('No sheet in this file has a user header row — it must carry '
      +'Employee ID, Full Name, Email, Role and Branch. Use the template.');
    const {good,probs,newBranch}=checkUsers(objs);
    WIZ.uo=good; WIZ.uoFile=f.name; WIZ.uoNewBranches=newBranch||[];
    const byRole={}; good.forEach(u=>byRole[u.role]=(byRole[u.role]||0)+1);
    out.innerHTML=`
     <div class="kpis" style="margin-bottom:12px">
      ${kpi('Users read',good.length,objs.length+' rows in the file','k-teal','seeDetail(this)')}
      ${kpi('Branches covered',new Set(good.map(u=>u.branch)).size,'of '+USER_BRANCHES.length,'k-teal','seeDetail(this)')}
      ${kpi('Administrators',byRole.Admin||0,(byRole.Admin?'':'required — ')+'full control','k-'+(byRole.Admin?'teal':'red'),'seeDetail(this)')}
      ${kpi('Rows rejected',probs.length,probs.length?'Listed below':'None','k-'+(probs.length?'red':'teal'),null)}
     </div>
     ${(newBranch||[]).length?`<div class="banner"><b>${N(newBranch.length)} branch(es) on this sheet are not in the branch master</b>
       <p>They will be added, using the Region given on the row: ${newBranch.map(b=>esc(b.name)+' ('+esc(b.region)+')').join(', ')}.
       Their state is left blank — set it on the Branch master tab if your reports need it.</p></div>`:''}
     ${probs.length?`<div class="banner red" id="uoProbs"><b>${N(probs.length)} row(s) cannot be imported</b>
       <p>Nothing is applied until every row passes. Fix the sheet and import it again.</p>
       <ul class="log">${probs.map(p=>`<li><b>Row ${p.row||'—'} · ${esc(p.who)}</b><span>${p.why.map(esc).join(' · ')}</span></li>`).join('')}</ul></div>`:''}
     ${good.length?`<div class="panel"><div class="tbl-scroll"><table>
       <thead><tr><th>Employee ID</th><th>Name</th><th>Email</th><th>Role</th><th>Reports to</th><th>Branch</th><th>Region</th><th>Status</th></tr></thead>
       <tbody>${good.map(u=>`<tr><td class="mono"><b>${esc(u.id)}</b></td><td>${esc(u.name)}</td>
         <td><small>${esc(u.email)}</small></td><td>${ROLE_LABEL[u.role]}</td>
         <td>${u.reportsTo?'<span class="mono">'+esc(u.reportsTo)+'</span>':'<span class="muted">—</span>'}</td>
         <td>${esc(u.branch)}</td><td>${esc(u.region)}</td>
         <td><span class="tag t-${u.active?'teal':'grey'}">${u.active?'Active':'Inactive'}</span></td></tr>`).join('')}</tbody>
       </table></div></div>`:''}`;
    if(go){ go.disabled=!good.length||!!probs.length;
      go.textContent=probs.length?'Fix the rejected rows first'
        :good.length?'Replace the user list with these '+N(good.length):'Nothing to import'; }
  }catch(e){
    out.innerHTML=`<div class="banner red"><b>That file could not be read</b><p>${esc(e.message)}</p></div>`;
    if(go){ go.disabled=true; go.textContent='Nothing to import'; }
  }
}

function userImportApply(){
  const good=WIZ.uo||[]; if(!good.length) return;
  /* branches the sheet introduced are added to the master, not substituted for
     it: an existing branch keeps the state and code it already has */
  const add=(WIZ.uoNewBranches||[]).filter(b=>!BRANCH_MASTER.some(x=>x.name===b.name));
  if(add.length){
    DB.branches=BRANCH_MASTER.concat(add).map(b=>Object.assign({},b));
    setBranches(DB.branches);
    logSys(N(add.length)+' branch(es) added from the user sheet: '+add.map(b=>b.name).join(', ')+'.');
  }
  if(ONLINE()){
    /* On SharePoint the user list is the file users.json in "BB Files/Data" – flow BB-04 reads it at every
       sign-in. The portal writes the file; the administrator uploads it (replacing the old one). */
    downloadUsersJson(good);
    if(add.length) save();
    WIZ.uo=null;
    dialog('users.json downloaded',`<p style="margin:0 0 10px"><b>${N(good.length)}</b> account(s) are in the downloaded <b>users.json</b>${add.length?' and '+N(add.length)+' new branch(es) were added to the branch master':''}.</p>
      <ol style="margin:0 0 0 18px;padding:0"><li>Open the SharePoint site → <b>BB Files</b> → <b>Data</b>.</li>
      <li>Upload <b>users.json</b> and choose <b>Replace</b>.</li>
      <li>The new list applies at each person's next sign-in. New people sign in with the common password and set their own.</li></ol>`,
      `<button class="btn" onclick="closeDlg()">Done</button>`);
    render(); return;
  }
  DB.users=good.map(u=>Object.assign({},u));
  setUsers(DB.users);
  logSys('User list replaced — '+N(good.length)+' account(s) imported from '+(WIZ.uoFile||'a file')+'.');
  save();
  WIZ.uo=null;
  toast('User list replaced',N(good.length)+' account(s) imported'
    +(add.length?', '+N(add.length)+' new branch(es) added':'')+'. Sign in again as one of them.');
  logout();
}

function userRestoreDemo(){
  if(!confirm('Put the demo accounts back? Any imported user list is discarded.')) return;
  delete DB.users; delete DB.branches;
  setBranches(DEMO_BRANCHES); setUsers(DEMO_USERS);
  logSys('Demo accounts and the shipped branch master restored.');
  save(); toast('Demo accounts restored','Sign in again.'); logout();
}



/* ============================================================
   USERS & ROLES (2.0) — users.json, password status and resets
   ============================================================ */
window.ROLE_LABEL_OF=r=>ROLE_LABEL[r]||r;
BB.roleKey=v=>roleKey(v);
function downloadUsersJson(list){
  const blob=new Blob([JSON.stringify(BB.publicUsers(list||USERS),null,1)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='users.json';
  document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
}
function usersTab(){
  const on=ONLINE();
  const pw=u=>{ if(on) return u.id===ME.id?'<small class="muted">you</small>':`<button class="btn ghost sm" onclick="pwResetAsk('${esc(u.id)}')">Reset password</button>`;
    const st=BB.auth.status(u.id); return st?`<span class="tag t-${st.tone}">${esc(st.label)}</span>`:''; };
  return `<div class="panel"><div class="tbl-scroll"><table>
     <thead><tr><th>Employee ID</th><th>Name</th><th>Email</th><th>Role</th><th>Reports to</th><th>Branch</th><th>Region</th><th>Status</th><th>Password</th></tr></thead>
     <tbody>${USERS.map(u=>`<tr><td class="mono"><b>${esc(u.id)}</b></td><td>${esc(u.name)}</td><td><small>${esc(u.email)}</small></td>
       <td>${ROLE_LABEL[u.role]||esc(u.role)}</td><td>${u.reportsTo?esc(userName(u.reportsTo))+' <small class="mono">('+esc(u.reportsTo)+')</small>':'<span class="muted">—</span>'}</td>
       <td>${esc(u.branch)}</td><td>${esc(u.region||REGION[u.branch]||'')}</td>
       <td><span class="tag t-${u.active!==false?'teal':'grey'}">${u.active!==false?'Active':'Inactive'}</span></td>
       <td class="nowrap">${pw(u)}</td></tr>`).join('')}
     </tbody></table></div></div>
     <div class="panel" style="margin-top:14px"><div class="pad">
      <div class="section-h" style="margin-top:0">Your own people</div>
      <p class="hint" style="margin:0 0 12px">${on
        ?`On SharePoint the user list is the file <b>users.json</b> in <b>BB Files → Data</b>. Flow BB-04 reads it at every sign-in and
          returns it only after a correct password, so the published site holds no staff data. Fill the user master template, check it here
          and the portal writes a new <b>users.json</b> for you to upload (Replace). Role, branch and e-mail come from this file; the e-mail
          address is used for the Outlook notifications.`
        :`The accounts above are ${DB.users&&DB.users.length?'imported':'the demo accounts shipped with the portal'} (local test mode). Fill the user master template with your real
          people and import it here — it replaces the list entirely. Nothing is applied unless every row passes. <b>Download users.json</b> gives
          the same list in the form SharePoint uses.`}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
       <button class="btn ghost sm" onclick="userTemplate()">Download blank template (CSV)</button>
       <label class="btn sm" style="cursor:pointer;margin:0">Choose a filled file
        <input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="userImportRead(this)"></label>
       <button class="btn teal sm" id="uo_go" disabled onclick="userImportApply()">Nothing to import</button>
       <button class="btn ghost sm" onclick="downloadUsersJson()">Download users.json (current list)</button>
       ${!on&&DB.users&&DB.users.length?`<button class="btn ghost sm" onclick="userRestoreDemo()">Restore demo accounts</button>`:''}
       ${on?`<button class="btn ghost sm" onclick="pwResetAllAsk()">Reset all passwords…</button>`:''}
      </div>
      <div class="fieldhint">Accepts the .xlsx template or a CSV with the same headings.</div>
      <div id="uo_out" style="margin-top:12px"></div>
     </div></div>
     ${on?`<div class="banner" style="margin-top:14px"><b>Passwords</b>
     <p>Every person first signs in with the common password and must choose a personal password at once. Personal passwords are kept only as
      salted hashes in the private SharePoint list BB_Credentials. <b>Reset password</b> sends a person back to the common password; only the
      administrator IDs listed in flow BB-04 (environment variable "BB Admin IDs") can reset, and only with their own password.</p></div>`:''}`;
}
function pwResetAsk(id){
  const u=USERS.find(x=>x.id===id); if(!u) return;
  dialog('Reset password — '+u.name,`<p style="margin:0 0 12px">${esc(u.name)} (<span class="mono">${esc(u.id)}</span>) goes back to the common password and must choose a new
    personal password at the next sign-in. Their current sign-ins end.</p>
    <div class="fg"><label class="f" for="rs_pw">Your own password (administrator)</label><input class="inp" id="rs_pw" type="password" autocomplete="current-password"></div>
    <div class="err" id="rs_err"></div>`,
    `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn red" id="rs_go" onclick="pwResetDo('${esc(id)}')">Reset password</button>`);
}
function pwResetDo(id){
  const e=document.getElementById('rs_err'); busyBtn('rs_go',true,'Resetting…');
  BB.auth.reset(id,ME.id,document.getElementById('rs_pw').value)
    .then(()=>{ closeDlg(); logSys('Password reset to the common password for '+id+'.'); save(); toast('Password reset',id+' signs in with the common password next time.'); render(); })
    .catch(x=>{ e.textContent=x.message; }).then(()=>busyBtn('rs_go',false));
}
function pwResetAllAsk(){
  dialog('Reset all passwords',`<p style="margin:0 0 12px">Every user except you goes back to the common password and must choose a new personal password. All their sign-ins end.</p>
    <div class="fg"><label class="f" for="ra_t">Type RESET to confirm</label><input class="inp" id="ra_t" autocomplete="off"></div>
    <div class="fg"><label class="f" for="ra_pw">Your own password (administrator)</label><input class="inp" id="ra_pw" type="password" autocomplete="current-password"></div>
    <div class="err" id="ra_err"></div>`,
    `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn red" id="ra_go" onclick="pwResetAllDo()">Reset all passwords</button>`);
}
function pwResetAllDo(){
  const e=document.getElementById('ra_err');
  if(val('ra_t')!=='RESET'){ e.textContent='Type RESET in capitals to confirm.'; return; }
  busyBtn('ra_go',true,'Resetting…');
  BB.auth.resetAll(ME.id,document.getElementById('ra_pw').value)
    .then(r=>{ closeDlg(); logSys('All passwords reset to the common password ('+N(r.count||0)+' user(s)).'); save(); toast('All passwords reset',N(r.count||0)+' user(s) sign in with the common password next time.'); render(); })
    .catch(x=>{ e.textContent=x.message; }).then(()=>busyBtn('ra_go',false));
}

/* ============================================================
   CONNECTION & DATA (2.0) — status, snapshot, backup and restore
   ============================================================ */
function dataPanel(){
  const on=ONLINE(), s=on?BB.adapter.status():null;
  const cnt=['provisions','additional','stock','transfers','repairs','issues','scraps','audits','openings','handovers'].map(k=>[k,(DB[k]||[]).length]);
  return `<div class="panel"><div class="pad">
     <div class="section-h" style="margin-top:0">Where the data lives</div>
     ${connHtml()}
     <dl class="conn" style="display:grid;grid-template-columns:200px minmax(0,1fr);gap:6px 14px;margin:6px 0 0">
       <dt>Backend</dt><dd>${on?'Power Automate · SharePoint (backend <code>\'powerautomate\'</code>)':'This browser (backend <code>\'local\'</code>)'}</dd>
       ${on?`<dt>Flows</dt><dd>${['snapshotUrl','commitUrl','uploadUrl','authUrl'].map(k=>`<span class="tag t-${BB_CONFIG.powerAutomate[k]?'teal':'red'}">${k.replace('Url','')} ${BB_CONFIG.powerAutomate[k]?'set':'missing'}</span>`).join(' ')}</dd>`:''}
       <dt>Records</dt><dd>${cnt.map(([k,n])=>esc(k)+' '+N(n)).join(' · ')}</dd>
       <dt>Portal version</dt><dd>v${esc(BB_CONFIG.version)}</dd>
     </dl>
     <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
       ${on?`<button class="btn ghost sm" onclick="BB.adapter.retryNow();toast('Trying again…','')">Retry now</button>
       <button class="btn sm" onclick="publishSnapshot()">Publish snapshot now</button>`:''}
       <button class="btn ghost sm" onclick="downloadBackup()">Download a backup (JSON)</button>
       <label class="btn ghost sm" style="cursor:pointer;margin:0">Restore a backup…
        <input type="file" accept=".json,application/json" style="display:none" onchange="restoreBackupRead(this)"></label>
     </div>
     <div class="fieldhint">${on?`<b>Publish snapshot</b> writes the whole database as one file to SharePoint (BB Files/Data/state.json); sign-in then reads that
       file and only the few change sets after it. It runs by itself when an administrator, HO TRCE or Audit user signs in and the last one is older than 12 hours.`
       :`<b>Moving to SharePoint:</b> download a backup here, switch js/config.js to <code>'powerautomate'</code>, sign in as the administrator and restore the backup.`}</div>
   </div></div>`;
}
function downloadBackup(){
  const d=Object.assign({},DB); if(ONLINE()) delete d.users;
  const blob=new Blob([JSON.stringify({kind:'prostarm-buyback-backup',version:BB_CONFIG.version,at:stamp(),by:ME.id,db:d})],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='buyback-backup-'+today()+'.json';
  document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
}
function publishSnapshot(){
  BB.adapter.sync().then(()=>BB.adapter.compact()).then(()=>{ toast('Snapshot published','Sign-in now reads the latest snapshot.'); render(); })
    .catch(e=>toast('Not published',e.message));
}
function restoreBackupRead(el){
  const f=el.files&&el.files[0]; if(!f) return;
  f.text().then(t=>{
    let o=JSON.parse(t.replace(/^\uFEFF/,''));
    const db=o&&o.kind==='prostarm-buyback-backup'?o.db:o;      // a raw database (old single-file build) is accepted too
    if(!db||!Array.isArray(db.provisions)||!Array.isArray(db.stock)) throw new Error('This file is not a Buyback portal backup.');
    WIZ.restore=db;
    const n=k=>N((db[k]||[]).length);
    dialog('Restore a backup',`<p style="margin:0 0 10px"><b>${esc(f.name)}</b>${o.at?' · taken '+fmtD(o.at)+(o.by?' by '+esc(o.by):''):''}</p>
      <p style="margin:0 0 10px">Provisions ${n('provisions')} · stock lines ${n('stock')} · transfers ${n('transfers')} · repairs ${n('repairs')} · issues ${n('issues')} · scrap ${n('scraps')} · audits ${n('audits')}</p>
      <div class="banner red"><b>This replaces everything</b><p>${ONLINE()?'All data on SharePoint is replaced by this backup for every user.':'All data in this browser is replaced by this backup.'} Download a backup of the current data first if you may need it.${ONLINE()?' Do this when nobody else is working; everyone else signs in again afterwards.':''}</p></div>
      <div class="fg" style="margin-top:12px"><label class="f" for="rb_t">Type RESTORE to confirm</label><input class="inp" id="rb_t" autocomplete="off"></div>
      <div class="err" id="rb_err"></div>`,
      `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn red" id="rb_go" onclick="restoreBackupDo()">Replace the data</button>`);
  }).catch(e=>toast('Backup not read',e.message)).then(()=>{ el.value=''; });
}
function restoreBackupDo(){
  const e=document.getElementById('rb_err');
  if(val('rb_t')!=='RESTORE'){ e.textContent='Type RESTORE in capitals to confirm.'; return; }
  if(ME.role!=='Admin'){ e.textContent='Only the administrator can restore a backup.'; return; }
  busyBtn('rb_go',true,'Restoring…');
  const db=migrate(JSON.parse(JSON.stringify(WIZ.restore)));
  if(ONLINE()) delete db.users;
  (BB.adapter.sync?BB.adapter.sync():Promise.resolve()).then(()=>BB.publishAll(db)).then(()=>{
    WIZ.restore=null; applySavedUsers(DB); logSys('Backup restored by '+ME.name+'.'); save();
    closeDlg(); toast('Backup restored',ONLINE()?'SharePoint now holds the restored data.':'This browser now holds the restored data.'); render();
  }).catch(x=>{ e.textContent=x.message; busyBtn('rb_go',false); });
}

/* 2.0.2: a branch code nobody else has – state prefix + the first letters of the city (KN-Mysuru → KNMY),
   then a number if even that is taken. The code is only shown on the Branch master tab. */
function freeBranchCode(name,extra){
  const taken=new Set(BRANCH_MASTER.map(b=>String(b.code||'').toUpperCase()).concat((extra||[]).map(c=>String(c).toUpperCase())));
  const parts=String(name||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').split('-');
  let c=((parts[0]||'').slice(0,2)+(parts[1]||parts[0]||'').slice(0,2))||'BR';
  if(!taken.has(c)) return c;
  for(let i=2;i<100;i++) if(!taken.has(c+i)) return c+i;
  return c+Date.now().toString(36).slice(-3).toUpperCase();
}
