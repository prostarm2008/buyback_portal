/* =====================================================================
   Buyback portal · sign-in, session, connection status, boot
   Sign-in works like SIMS: on SharePoint (backend 'powerautomate') every
   user first signs in with the common password and sets a personal one;
   the user list (users.json) and a session code come from flow BB-04.
   In local mode the demo accounts sign in with the demo password.
   ===================================================================== */
const CFG=BB_CONFIG;
let PWCTX=null, VIEW_DIRTY=false, IDLE_TIMER=null, LAST_ACT=Date.now();

/* ---------------- sign-in screen ---------------- */
function pwMode(on){
  document.getElementById('pwLogin').style.display=on?'none':'block';
  document.getElementById('pwSet').classList.toggle('on',!!on);
  if(on){
    document.getElementById('pwRules').innerHTML=BB.passwordRules().map(r=>`<li>${esc(r)}</li>`).join('');
    document.getElementById('pwErr').textContent='';
    document.getElementById('pwNew').value=''; document.getElementById('pwNew2').value='';
    setTimeout(()=>document.getElementById('pwNew').focus(),50);
  }
}
function loginScreen(msg){
  closeDlgSafe();
  document.getElementById('shell').style.display='none';
  document.getElementById('login').style.display='grid';
  pwMode(false);
  document.getElementById('liFoot').textContent='Prostarm Info Systems Limited · v'+CFG.version+(ONLINE()?'':' · local test mode');
  const note=document.getElementById('liNote'), cfg=document.getElementById('liCfg'), demo=document.getElementById('demoList');
  if(ONLINE()){
    note.innerHTML='Sign in with your employee ID. <b>First time?</b> Use the common password you were given — you will then choose your own.';
    demo.style.display='none'; document.getElementById('uids').innerHTML='';
    cfg.hidden=BB.configured();
    if(!BB.configured()) cfg.innerHTML='<b>Not connected yet.</b> The Power Automate flow addresses are missing in <code>js/config.js</code> '+
      '(snapshotUrl, commitUrl, authUrl). Import the Buyback Power Automate solution and paste the four HTTP URLs — see the setup guide.';
  }else{
    note.textContent='Local test mode — everything stays in this browser. Use a demo account below.';
    cfg.hidden=true; demo.style.display='';
    document.getElementById('uids').innerHTML=USERS.map(u=>`<option value="${esc(u.id)}">${esc(u.name)} · ${ROLE_LABEL[u.role]||u.role}</option>`).join('');
    demo.innerHTML='<b>Demo accounts</b> — password <code>'+esc(CFG.demoPassword)+'</code><br>'+
      USERS.filter(u=>u.active!==false).map(u=>`<code>${esc(u.id)}</code> ${esc(String(u.name).split(' ')[0])} · ${ROLE_LABEL[u.role]||u.role}${u.branch!=='Head Office'?' ('+esc(u.branch)+')':''}`).join('<br>');
  }
  document.getElementById('loginErr').textContent=msg||'';
  setTimeout(()=>{const f=document.getElementById(document.getElementById('uid').value?'pwd':'uid'); if(f) f.focus();},50);
}
function busyBtn(id,on,txt){ const b=document.getElementById(id); if(!b) return; if(on){ b.dataset.t=b.dataset.t||b.textContent; b.textContent=txt; } else if(b.dataset.t){ b.textContent=b.dataset.t; delete b.dataset.t; } b.disabled=!!on; }
function doLogin(){
  const id=document.getElementById('uid').value.trim(), pw=document.getElementById('pwd').value;
  const e=document.getElementById('loginErr'); e.textContent='';
  if(!id){ e.textContent='Enter your employee ID.'; return; }
  busyBtn('loginBtn',true,'Signing in…');
  BB.auth.login(id,pw,x=>USERS.find(u=>u.id.toUpperCase()===String(x).toUpperCase()))
    .then(r=>{
      if(r.mustChange){ PWCTX={user:r.user,old:pw}; busyBtn('loginBtn',false); pwMode(true); return; }
      return startSession(r.user,false);
    })
    .catch(err=>{ e.textContent=err.message; })
    .then(()=>busyBtn('loginBtn',false));
}
function savePersonalPassword(){
  const a=document.getElementById('pwNew').value, b=document.getElementById('pwNew2').value, e=document.getElementById('pwErr');
  e.textContent='';
  if(!PWCTX){ pwMode(false); return; }
  if(a!==b){ e.textContent='The two new passwords are not the same.'; return; }
  const p=BB.passwordProblem(PWCTX.user.id,a,PWCTX.old); if(p){ e.textContent=p; return; }
  busyBtn('pwBtn',true,'Saving…');
  BB.auth.change(PWCTX.user.id,PWCTX.old,a)
    .then(()=>{ const u=PWCTX.user; PWCTX=null; document.getElementById('pwd').value=''; toast('Password set','Your personal password is saved.'); return startSession(u,false); })
    .catch(err=>{ e.textContent=err.message; })
    .then(()=>busyBtn('pwBtn',false));
}

/* ---------------- session ---------------- */
function showShell(){
  document.getElementById('login').style.display='none';
  document.getElementById('shell').style.display='grid';
}
/* local demo: immediate (also used by "Switch demo user") */
function signIn(u,quiet){
  ME=USERS.find(x=>x.id===u.id)||u; OPEN=null; FILTER={}; TAB={}; PAGE='dash';
  BB.session.save(ME);
  showShell(); render();
  if(!quiet) toast('Signed in as '+ME.name,(ROLE_LABEL[ME.role]||ME.role)+' · '+ME.branch);
}
function startSession(u,resumed){
  if(!ONLINE()){ signIn(u,!!resumed); armIdle(); return Promise.resolve(); }
  ME=u; OPEN=null; FILTER={}; TAB={}; PAGE='dash';
  busyBtn('loginBtn',true,'Loading data from SharePoint…');
  return BB.loadData().then(state=>{
    ME=USERS.find(x=>x.id===u.id)||u;
    BB.session.save(ME);
    showShell(); render(); syncBadge(); armIdle();
    if(state==='initialised') dialog('Portal set up on SharePoint',`<p style="margin:0">The portal was empty on SharePoint and has now been initialised with the branch master. Everyone can sign in.</p>
      <div class="hint">If you have data from the earlier portal or from local testing, open <b>Masters &amp; administration → Connection &amp; data</b> and use <b>Restore a backup</b>.</div>`,
      `<button class="btn" onclick="closeDlg()">Close</button>`);
    else if(!resumed) toast('Signed in as '+ME.name,(ROLE_LABEL[ME.role]||ME.role)+' · '+ME.branch);
    // publish a fresh snapshot now and then, so sign-in stays fast (fewer change sets to read)
    if((CFG.compactRoles||[]).includes(ME.role)&&BB.adapter.needsCompaction&&BB.adapter.needsCompaction())
      BB.adapter.sync().then(()=>BB.adapter.compact()).catch(e=>console.warn('Snapshot not published:',e.message));
  }).catch(e=>{
    ME=null; DB=null;
    if(e.status===401){ BB.auth.forget(); BB.session.clear(); }
    loginScreen('Could not load the data: '+e.message);
  }).then(()=>busyBtn('loginBtn',false));
}
function switchUser(id){ if(ONLINE()) return; const u=USERS.find(x=>x.id===id); if(u) signIn(u); }
function logout(reason){
  ME=null; OPEN=null; PWCTX=null;
  clearTimeout(IDLE_TIMER);
  BB.session.clear();
  if(ONLINE()){ BB.auth.forget(); BB.clearDirectory(); setUsers([]); DB=null; }
  document.getElementById('pwd').value='';
  hideNewData();
  loginScreen(typeof reason==='string'?reason:'');
}
function restore(){
  const s=BB.session.read();
  if(!s) return false;
  if(ONLINE()){
    const d=BB.directory();
    if(!BB.tokenValid()||!d) return false;
    setUsers(d);
    const u=USERS.find(x=>x.id===s.id); if(!u) return false;
    loginScreen(''); startSession(u,true); return true;
  }
  if(Date.now()-s.at>8*3600000) return false;
  const u=USERS.find(x=>x.id===s.id); if(!u) return false;
  signIn(u,true); return true;
}
/* sign out after a while without activity (SharePoint mode) */
function armIdle(){
  clearTimeout(IDLE_TIMER);
  if(!ONLINE()||!ME) return;
  const ms=(CFG.sessionTimeoutMin||30)*60000;
  IDLE_TIMER=setTimeout(()=>{ if(ME&&Date.now()-LAST_ACT>=ms) logout('Signed out after '+(CFG.sessionTimeoutMin||30)+' minutes without activity. Unsaved changes are kept and sent after you sign in.'); else armIdle(); },Math.max(30000,ms-(Date.now()-LAST_ACT)));
}
['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,()=>{LAST_ACT=Date.now();},true));

/* change password (rail → Change password) */
function changePassword(){
  dialog('Change password',`
    <div class="fg"><label class="f" for="cp_old">Current password</label><input class="inp" id="cp_old" type="password" autocomplete="current-password"></div>
    <div class="fg"><label class="f" for="cp_new">New password</label><input class="inp" id="cp_new" type="password" autocomplete="new-password"></div>
    <div class="fg"><label class="f" for="cp_new2">Repeat new password</label><input class="inp" id="cp_new2" type="password" autocomplete="new-password"></div>
    <ul class="fieldhint" style="margin:0 0 0 18px;padding:0">${BB.passwordRules().map(r=>`<li>${esc(r)}</li>`).join('')}</ul>
    <div class="err" id="cp_err"></div>`,
    `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn" id="cp_go" onclick="doChangePassword()">Save new password</button>`);
}
function doChangePassword(){
  const o=document.getElementById('cp_old').value, a=document.getElementById('cp_new').value, b=document.getElementById('cp_new2').value, e=document.getElementById('cp_err');
  if(a!==b){ e.textContent='The two new passwords are not the same.'; return; }
  busyBtn('cp_go',true,'Saving…');
  BB.auth.change(ME.id,o,a).then(()=>{ closeDlg(); toast('Password changed','Use the new password from now on.'); })
    .catch(x=>{ e.textContent=x.message; }).then(()=>busyBtn('cp_go',false));
}

/* ---------------- connection status (top bar) ---------------- */
function syncBadge(){
  const el=document.getElementById('syncDot'); if(!el) return;
  if(!ONLINE()||!ME){ el.innerHTML=''; return; }
  const s=BB.adapter.status();
  const col=s.error?'var(--red)':s.pending?'var(--amber)':'var(--teal)';
  el.innerHTML=`<button class="syncdot${s.error?' off':''}" onclick="connPanel()" title="${esc(s.error||'Connection to SharePoint – click for details')}"><i style="background:${col}"></i>${esc(s.label)}</button>`;
}
const fmtT=ms=>ms?new Date(ms).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
function connHtml(){
  if(!ONLINE()) return `<div class="conn"><div class="okbox">Local test mode — the data is kept in this browser only (backend <code>'local'</code> in js/config.js).</div></div>`;
  const s=BB.adapter.status(), q=BB.adapter.queueInfo?BB.adapter.queueInfo():[];
  return `<div class="conn">
    ${s.error?`<div class="errbox">${esc(s.error)}</div>`:`<div class="okbox">Connected — every change is saved to SharePoint.</div>`}
    <dl>
      <dt>Changes waiting to be sent</dt><dd>${N(s.pending||0)}${q.length?' — '+q.slice(0,6).map(x=>esc(x.act)+' ('+x.n+')').join(', '):''}</dd>
      ${s.error?`<dt>Problem</dt><dd>${s.kind==='network'?'No internet connection':s.kind==='busy'?'Power Automate busy, slowed down or timed out':'The portal server answered with an error'}</dd>
      <dt>Last problem</dt><dd>${fmtT(s.errorAt)}</dd>`:''}
      <dt>Last successful contact</dt><dd>${fmtT(s.lastOk)}</dd>
      <dt>Showing</dt><dd>${s.fresh===false?'The copy saved on this device — the portal switches to SharePoint data as soon as it answers':'SharePoint data'}</dd>
      <dt>Snapshot published</dt><dd>${s.baseTs?fmtD(s.baseTs)+' '+new Date(s.baseTs).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'—'} · ${N(s.sinceBase||0)} change set(s) since</dd>
    </dl>
    <p class="fieldhint">Your work is never lost: changes wait on this device and are sent automatically. If this stays offline for long,
      the Power Automate flows may be slowed down (daily action limit) — the administrator can check the run history of flows BB-01 and BB-02.</p>
  </div>`;
}
function connPanel(){
  dialog(ONLINE()?'Connection to SharePoint':'Data storage',connHtml(),
    (ONLINE()?`<button class="btn ghost" onclick="closeDlg();BB.adapter.retryNow();toast('Trying again…','')">Retry now</button>`:'')+
    `<button class="btn" onclick="closeDlg()">Close</button>`);
}
BB.on('sync',()=>{ syncBadge(); if(document.getElementById('dlg').open&&document.querySelector('#dlgB .conn')) document.getElementById('dlgB').innerHTML=connHtml(); });

/* ---------------- other users' changes arrive ---------------- */
function showNewData(){
  let b=document.getElementById('newData');
  if(!b){ b=document.createElement('button'); b.id='newData'; b.className='newdata'; b.textContent='New data from other users — refresh';
    b.onclick=()=>{ hideNewData(); render(); }; document.body.appendChild(b); }
}
function hideNewData(){ const b=document.getElementById('newData'); if(b) b.remove(); }
document.addEventListener('input',e=>{ const v=document.getElementById('view'); if(v&&v.contains(e.target)) VIEW_DIRTY=true; },true);
BB.on('change',ev=>{
  if(!ME||!DB) return;
  if(!ev||ev.action!=='remote') return;
  if(Array.isArray(DB.branches)&&DB.branches.length) setBranches(DB.branches);   // a branch added by the administrator
  if(typeof syncIssueReturns==='function') syncIssueReturns(DB);                  // a return recorded by a portal not yet updated
  const a=document.activeElement, v=document.getElementById('view');
  const busy=document.getElementById('dlg').open||VIEW_DIRTY||(a&&/INPUT|SELECT|TEXTAREA/.test(a.tagName)&&v.contains(a));
  if(busy){ showNewData(); return; }
  render();
});
BB.on('session-expired',()=>{ if(ME) logout('Your session has expired — sign in again. Unsaved changes are kept and sent after you sign in.'); });
BB.on('commit-rejected',x=>{
  if(!ME) return;
  dialog('Not saved on the server',`<p style="margin:0 0 10px">${esc(x.message)}</p>
    <p class="fieldhint" style="margin:0">The portal server (flow BB-02) checked this change${x.act?' ('+esc(x.act)+')':''} and did not save it. This screen now shows the latest data from SharePoint.</p>`,
    `<button class="btn" onclick="closeDlg()">Close</button>`);
  render();
});
BB.on('stock-conflict',c=>{
  if(!ME||!['Admin','HOTRCE'].includes(ME.role)) return;
  toast('Stock conflict',(c.rec?matDesc(c.rec)+' at '+c.rec.branch:'A stock line')+' went to '+c.qty+' after simultaneous updates by '+c.user+'. Check the stock and post a correction.');
});
BB.on('storage-error',()=>toast('Browser storage full','Download a backup under Masters & administration → Connection & data.'));
BB.on('toast',x=>toast(x[0],x[1]));

/* ---------------- a new version published on GitHub: offer a reload ---------------- */
function checkVersion(){
  if(!ME||document.visibilityState==='hidden'||location.protocol==='file:'||document.getElementById('verBanner')) return;
  fetch('js/config.js?t='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.text():'').then(t=>{
    const m=/version:\s*'([^']+)'/.exec(t||'');
    if(!m||m[1]===CFG.version||document.getElementById('verBanner')) return;
    const d=document.createElement('div'); d.id='verBanner'; d.className='verbanner';
    d.innerHTML=`A new portal version (v${esc(m[1])}) is available. <button class="btn sm" onclick="location.reload()">Reload now</button><small>Unsent changes are kept.</small>`;
    document.body.appendChild(d);
  }).catch(()=>{});
}
setInterval(checkVersion,15*60000);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') setTimeout(checkVersion,2000); });

function closeDlgSafe(){ try{ const d=document.getElementById('dlg'); if(d.open) d.close(); }catch(e){} }

/* ============================================================
   BOOT
   ============================================================ */
document.getElementById('loginBtn').onclick=doLogin;
document.getElementById('pwd').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
document.getElementById('uid').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('pwd').focus();});
document.getElementById('pwBtn').onclick=savePersonalPassword;
document.getElementById('pwNew2').addEventListener('keydown',e=>{if(e.key==='Enter')savePersonalPassword();});
document.getElementById('pwCancel').onclick=()=>{ PWCTX=null; BB.auth.forget(); if(ONLINE()) BB.clearDirectory(); pwMode(false); };
document.getElementById('burger').onclick=()=>document.getElementById('rail').classList.toggle('open');
(function boot(){
  if(ONLINE()){ setUsers([]); if(!restore()) loginScreen(); return; }
  BB.loadData().then(()=>{ if(!restore()) loginScreen(); })
    .catch(e=>{ DB=seed(); applySavedUsers(DB); BB.snap(DB); loginScreen('Saved data could not be read: '+e.message); });
})();
