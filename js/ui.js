/* Shell: navigation, render, KPI cards, dialogs, charts, request tracker, next action
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   NAV
   ============================================================ */
/* The rail follows the material: where things stand, then the chain from the
   provision being raised to the disposal being closed, then the read-only and
   administration screens. Dashboard sits at the top for every role. */
const PAGES={
  /* where things stand */
  dash   :{t:'Dashboard',                roles:['ProjectHead','Project','Branch','BranchTRCE','HOTRCE','Audit','Admin']},
  track  :{t:'Request tracking',         roles:['ProjectHead','Project','Branch','BranchTRCE','HOTRCE','Audit','Admin']},
  /* 1 — the provision */
  prov   :{t:'Buyback provisions',       roles:['ProjectHead','Project','Branch','Admin']},
  /* 2 — collection at the site */
  collect:{t:'Collection \u2014 action required',roles:['Branch','Admin']},
  addl   :{t:'Additional collection',    roles:['Branch','Admin']},
  binv   :{t:'Branch collection inventory',roles:['Branch','Admin']},
  opening:{t:'Opening stock',             roles:['Branch','Admin']},
  /* 3 — handover and movement */
  handover:{t:'Handover to TRCE',        roles:['Branch','Admin']},
  transfers:{t:'Transfer management',    roles:['Branch','BranchTRCE','HOTRCE','Audit','Admin']},
  /* 4 — the benches */
  trce   :{t:'Branch TRCE',              roles:['BranchTRCE','Admin']},
  hotrce :{t:'HO TRCE inventory',        roles:['HOTRCE','Admin']},
  repair :{t:'Repair management',        roles:['BranchTRCE','HOTRCE','Admin']},
  /* 5 — back out to site, and disposal */
  service:{t:'Service stock & re-issue', roles:['Branch','HOTRCE','Admin']},
  returns:{t:'Pending returns',          roles:['Branch','Audit','Admin']},
  scrap  :{t:'Scrap management',         roles:['Branch','HOTRCE','Audit','Admin']},
  /* 6 — verification and reporting */
  fin    :{t:'Finance check & closure',  roles:['Audit','Admin']},
  audit  :{t:'Audit management',         roles:['Audit','Admin']},
  reports:{t:'Reports',                  roles:['ProjectHead','Project','Branch','BranchTRCE','HOTRCE','Audit','Admin']},
  flow   :{t:'Flow test & handover',     roles:['ProjectHead','Project','Branch','BranchTRCE','HOTRCE','Audit','Admin']},
  admin  :{t:'Masters & administration', roles:['Admin']},
  blueprint:{t:'Solution blueprint',     roles:['ProjectHead','Audit','Admin']}
};
/* rail icons — the same line-icon set and stroke as the Spare & TRCE portal */
const RICON={
  home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  flag:'<path d="M5 21V4h11l-1.5 4L16 12H5"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  collect:'<path d="M12 3v11M7 9l5 5 5-5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  plus:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  box:'<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  layers:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  swap:'<path d="M7 4L3 8l4 4M3 8h14"/><path d="M17 12l4 4-4 4M21 16H7"/>',
  truck:'<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  wrench:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  factory:'<path d="M3 21V10l6 4V10l6 4V6h6v15z"/>',
  kan:'<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
  store:'<path d="M3 9l2-5h14l2 5M4 9v11h16V9M9 20v-6h6v6"/>',
  ret:'<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  shield:'<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  clip:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
  db:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  map:'<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  fin:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h3"/><path d="M11.5 16l2 2 3.5-4"/>'
};
const svg=(n,c='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${c}">${RICON[n]||''}</svg>`;
const PAGE_ICON={dash:'home',track:'flag',prov:'list',collect:'collect',addl:'plus',binv:'box',opening:'layers',
  handover:'swap',transfers:'truck',trce:'wrench',hotrce:'factory',repair:'kan',service:'store',returns:'ret',
  scrap:'trash',fin:'fin',audit:'shield',reports:'chart',flow:'clip',admin:'db',blueprint:'map'};
/* The rail groups the chain under headings. A heading belongs to the pages
   inside the stage, so a role that sees only part of the chain still gets the
   right label over the pages it does see. */
/* stages the person has opened by hand this session */
const NAVOPEN={};
function navToggle(g){ NAVOPEN[g]=!NAVOPEN[g]; render(); }
const NAV_GROUPS=[
  {label:null,                        pages:['dash','track']},
  {label:'Provision and collection',  pages:['prov','collect','addl','binv','opening']},
  {label:'Movement',                  pages:['handover','transfers']},
  {label:'TRCE and repair',           pages:['trce','hotrce','repair']},
  {label:'Re-issue and disposal',     pages:['service','returns','scrap']},
  {label:'Verification and reports',  pages:['fin','audit','reports','flow']},
  {label:'Administration',            pages:['admin','blueprint']}
];
const navGroupOf=k=>{const g=NAV_GROUPS.find(x=>x.pages.indexOf(k)>=0);return g?g.label:null;};

function counts(){
  const c={};
  c.collect=DB.provisions.filter(p=>scopeProv(p)&&COLLECT_OPEN.includes(p.status)).length;
  c.transfers=DB.transfers.filter(t=>inScopeTrf(t)&&!['Closed','Rejected'].includes(t.status)&&trfNext(t).mine).length;
  const inb=loc=>DB.transfers.filter(t=>inScopeTrf(t)&&t.toLoc===loc&&
    (loc==='HOTRCE'||t.toBranch===ME.branch)&&['Dispatched','In Transit','Received'].includes(t.status)).length;
  c.trce=stockAt('BranchTRCE',ME.role==='Admin'?null:ME.branch,'Unsegregated').length+inb('BranchTRCE');
  c.hotrce=inb('HOTRCE')+(['HOTRCE','Admin'].includes(ME.role)?pendingHov().length:0);
  c.repair=DB.repairs.filter(r=>repScope(r)&&!['Reusable','Closed'].includes(r.status)).length;
  c.service=inb('BranchService');
  c.scrap=DB.scraps.filter(s=>(ME.role!=='Branch'||s.branch===ME.branch)&&s.status!=='Closed').length;
  c.fin=['Audit','Admin'].includes(ME.role)?finQueue().filter(x=>!finQ(x.o)).length:0;
  c.flow=DB.provisions.filter(p=>p.status==='Draft'&&(ME.role==='Admin'||p.pmId===ME.id)).length;
  c.returns=DB.issues.filter(i=>(ME.role==='Admin'||ME.role==='Audit'||i.branch===ME.branch)&&
    ['Pending Return','Partially Returned','Overdue'].includes(retStatus(i))).length;
  c.handover=(()=>{const br=ME.role==='Admin'?null:ME.branch;
    return [...new Set(stockAt('BranchCollection',br).map(r=>r.srcRef))].length;})();
  c.track=needsMyAction().length;
  return c;
}
function drawNav(){
  const c=counts();
  const mine=Object.entries(PAGES).filter(([k,p])=>p.roles.includes(ME.role));
  /* which stage the person is standing in; that one is open, and so is any
     stage holding something that needs them */
  /* Spare & TRCE rail: every page visible, grouped under plain headings, an icon on each, a red count where work waits */
  document.getElementById('nav').innerHTML=mine.map(([k,p],ix)=>{
    const g=navGroupOf(k), prevG=ix?navGroupOf(mine[ix-1][0]):null;
    return (g&&g!==prevG?`<div class="grp">${esc(g)}</div>`:'')+
      `<a class="${k===PAGE?'on':''}" ${k===PAGE?'aria-current="page"':''} onclick="go('${k}')" tabindex="0" onkeydown="if(event.key==='Enter')go('${k}')">${svg(PAGE_ICON[k]||'list')}<span>${esc(p.t)}</span>${c[k]?`<span class="cnt">${c[k]>99?'99+':c[k]}</span>`:''}</a>`;
  }).join('');
  { const on=document.querySelector('#nav a.on'), nv=document.getElementById('nav');   // keep the current page in view inside the rail only
    if(on&&nv){ const t=on.offsetTop-nv.offsetTop; if(t<nv.scrollTop||t+on.offsetHeight>nv.scrollTop+nv.clientHeight) nv.scrollTop=Math.max(0,t-nv.clientHeight/2); } }
  /* 2.0.7 — the menu foot carries only who and which version; the person and sign-out sit in the top bar */
  document.getElementById('railMe').innerHTML=`${esc(ROLE_LABEL[ME.role])} · ${esc(ME.branch)}<br>v${esc(BB_CONFIG.version)} · ${ONLINE()?'SharePoint':'This browser'}`;
  const ini=String(ME.name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
  document.getElementById('userChip').innerHTML=`<span class="avatar">${esc(ini)}</span><span class="u-txt"><span class="u-name">${esc(ME.name)}</span>`+
    `<span class="u-role">${esc(ROLE_LABEL[ME.role])} – ${esc(ME.branch)}</span></span>`+
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>`;
  const bd=document.getElementById('bellDot'); if(bd){ bd.hidden=!c.track; bd.textContent=c.track>99?'99+':c.track; }
}
/* top bar: user menu, light / dark, search */
function userMenu(force){
  const m=document.getElementById('userMenu'); if(!m) return;
  const open=force!==undefined?force:m.hidden;
  if(!open){ m.hidden=true; return; }
  m.innerHTML=`<div class="um-h"><b>${esc(ME.name)}</b>${esc(ME.id)} · ${esc(ROLE_LABEL[ME.role])} · ${esc(ME.branch)}</div>`+
    (ONLINE()?`<button onclick="userMenu(false);changePassword()">Change password</button>`:
      `<div class="um-l">Switch demo user</div><select id="userSwitch" class="userswitch" onchange="userMenu(false);switchUser(this.value)">`+
      USERS.map(u=>`<option value="${u.id}" ${u.id===ME.id?'selected':''}>${esc(u.name.split(' ')[0])} · ${ROLE_LABEL[u.role]}${u.branch!=='Head Office'?' ('+u.branch.split('-')[1]+')':''}</option>`).join('')+`</select>`)+
    `<button onclick="userMenu(false);toggleTheme()">Light / dark theme</button>`+
    `<button onclick="userMenu(false);logout()">Sign out</button>`;
  m.hidden=false;
}
document.addEventListener('click',e=>{
  const m=document.getElementById('userMenu');
  if(m&&!m.hidden&&!e.target.closest('.user-wrap')) m.hidden=true;
  const r=document.getElementById('gResults');
  if(r&&!r.hidden&&!e.target.closest('.search')) r.hidden=true;
});
function applyTheme(t){
  if(t==='dark'||t==='light') document.documentElement.setAttribute('data-theme',t); else document.documentElement.removeAttribute('data-theme');
}
function toggleTheme(){
  const cur=document.documentElement.getAttribute('data-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  const t=cur==='dark'?'light':'dark';
  applyTheme(t); try{ localStorage.setItem('bb_theme',t); }catch(e){}
  if(PAGE==='dash'&&!OPEN) render();               // charts pick up the new colours
}
try{ applyTheme(localStorage.getItem('bb_theme')); }catch(e){}

/* search across the records this person may see — provisions, issues, transfers, additional, scrap, repairs */
function searchIndex(q){
  q=String(q||'').trim().toLowerCase(); if(q.length<2) return [];
  const has=(...v)=>v.some(x=>x!==undefined&&x!==null&&String(x).toLowerCase().includes(q));
  const refs=o=>[o.uidNo,o.siteId,o.atmId,o.caseNo,o.ticket];
  const out=[], can=k=>PAGES[k]&&PAGES[k].roles.includes(ME.role);
  const myBr=o=>['Admin','Audit','HOTRCE','ProjectHead','Project'].includes(ME.role)||!o.branch||o.branch===ME.branch;
  DB.provisions.filter(scopeProv).forEach(p=>{ if(has(p.id,p.customer,p.site,p.po,p.projectId,p.issueRef,...refs(p),...p.items.map(i=>i.serial)))
    out.push({k:'Buyback provision',t:p.id,s:p.customer+' · '+(p.site||'')+' · '+p.status,go:`go('${can('collect')&&!can('prov')?'collect':'prov'}');openProv('${p.id}')`}); });
  if(can('returns')||can('service')) DB.issues.filter(myBr).forEach(i=>{ if(has(i.id,i.retRef,i.provRef,i.customer,i.site,i.dcNo,...refs(i)))
    out.push({k:'Issue to site',t:i.id,s:(i.customer||'')+' · '+(i.site||'')+' · '+retStatus(i),go:`go('${can('returns')?'returns':'service'}');retHistory('${i.id}')`}); });
  const trBr=t=>['Admin','Audit','HOTRCE'].includes(ME.role)||t.fromBranch===ME.branch||t.toBranch===ME.branch;
  if(can('transfers')) DB.transfers.filter(trBr).forEach(t=>{ const d=t.dispatch||{}; if(has(t.id,d.docket,d.courier,t.fromBranch,t.toBranch,...(t.provRefs||[])))
    out.push({k:'Transfer',t:t.id,s:TTYPE(t.type).label+' · '+t.status+(d.docket?' · docket '+d.docket:''),go:`go('transfers');openTrf('${t.id}')`}); });
  if(can('addl')) DB.additional.filter(myBr).forEach(a=>{ if(has(a.id,a.customer,a.site,...refs(a)))
    out.push({k:'Additional material',t:a.id,s:(a.customer||'')+' · '+(a.site||'')+' · '+a.branch,go:`go('addl')`}); });
  if(can('scrap')) DB.scraps.filter(myBr).forEach(x=>{ if(has(x.id,x.vendor,x.certificate,x.invoice))
    out.push({k:'Scrap disposal',t:x.id,s:(x.vendor||'')+' · '+x.status,go:`go('scrap')`}); });
  if(can('repair')) (DB.repairs||[]).filter(myBr).forEach(r=>{ if(has(r.id,r.provRef,r.failure,r.engineer))
    out.push({k:'Repair',t:r.id,s:(r.provRef||'')+' · '+r.status,go:`go('repair')`}); });
  return out.slice(0,25);
}
function drawSearch(){
  const i=document.getElementById('gSearch'), r=document.getElementById('gResults'); if(!i||!r) return;
  const q=i.value, res=searchIndex(q);
  if(String(q).trim().length<2){ r.hidden=true; return; }
  r.innerHTML=res.length?res.map((x,k)=>`<a class="${k===0?'sel':''}" onclick="pickSearch(${k})"><span class="kind">${esc(x.k)}</span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></a>`).join('')
    :`<div class="none">Nothing found for “${esc(q)}”.</div>`;
  r.hidden=false; WIZ.gs=res;
}
function pickSearch(k){
  const x=(WIZ.gs||[])[k]; if(!x) return;
  document.getElementById('gResults').hidden=true; document.getElementById('gSearch').value='';
  document.getElementById('rail').classList.remove('open');
  new Function(x.go)();
}
(()=>{ const i=document.getElementById('gSearch'); if(!i) return;
  i.addEventListener('input',drawSearch);
  i.addEventListener('focus',drawSearch);
  i.addEventListener('keydown',e=>{
    const r=document.getElementById('gResults'), a=[...r.querySelectorAll('a')], s=a.findIndex(x=>x.classList.contains('sel'));
    if(e.key==='Escape'){ r.hidden=true; i.blur(); }
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(!a.length) return;
      const n=(s+(e.key==='ArrowDown'?1:-1)+a.length)%a.length; a.forEach(x=>x.classList.remove('sel')); a[n].classList.add('sel'); a[n].scrollIntoView({block:'nearest'}); }
    else if(e.key==='Enter'){ if(s>=0) pickSearch(s); }
  });
})();
function go(p){ PAGE=p; OPEN=null; FILTER={}; document.getElementById('rail').classList.remove('open'); render(); window.scrollTo(0,0); pullSoon(); }
/* opening another page reads other users' changes if the last read is older than a minute (SharePoint mode) */
function pullSoon(){ try{ if(ONLINE()&&BB.adapter.pullIfStale) BB.adapter.pullIfStale(); }catch(e){} }



/* ============================================================
   RENDER SHELL
   ============================================================ */
function render(){
  if(!ME||!DB) return;
  VIEW_DIRTY=false; hideNewData();
  drawNav();
  document.getElementById('pgScope').textContent=
    ME.role==='Admin'?'All branches · all regions':
    ME.role==='Project'?'Provisions you raised':
    ME.role==='ProjectHead'?'Provisions raised by your project team':
    ME.role==='Audit'?'Collection complete — verification window only':
    ME.role==='HOTRCE'?'HO TRCE — all branches served':'Branch security — '+ME.branch+' only';
  document.getElementById('pgActions').innerHTML='';
  syncBadge();
  const v=document.getElementById('view');
  if(OPEN&&OPEN.kind==='prov'){ document.getElementById('pgTitle').textContent=OPEN.id; v.innerHTML=viewProvision(OPEN.id); return; }
  if(OPEN&&OPEN.kind==='trf'){ document.getElementById('pgTitle').textContent=OPEN.id; v.innerHTML=viewTransfer(OPEN.id); return; }
  document.getElementById('pgTitle').textContent=PAGES[PAGE].t;
  v.innerHTML=({returns:viewReturns,handover:viewHandover,track:viewTrack,flow:viewFlow,dash:viewDash,prov:viewProvList,collect:viewCollect,addl:viewAddl,binv:viewBranchInv,opening:viewOpening,
    transfers:viewTransfers,trce:viewTRCE,repair:viewRepair,hotrce:viewHOTRCE,service:viewService,
    scrap:viewScrap,fin:viewFinance,audit:viewAudit,reports:viewReports,admin:viewAdmin,blueprint:viewBlueprint}[PAGE]||viewDash)();
  /* work a view asked to run once its HTML is in place (the dashboard draws its charts here) */
  const after=(window.__after||[]).splice(0); after.forEach(f=>{ try{ f(); }catch(e){ console.error(e); } });
}
const openProv=id=>{OPEN={kind:'prov',id};render();window.scrollTo(0,0);};
const openTrf=id=>{OPEN={kind:'trf',id};render();window.scrollTo(0,0);};
const back=()=>{OPEN=null;render();};

/* a KPI with a destination renders as a button that opens the screen behind
   the number; without one it stays a plain card */
const kpi=(label,val,sub,cls,nav)=>nav
 ? `<button class="kpi link ${cls||''}" onclick="${nav}" title="Open ${esc(label)}">
     <span>${label}</span><b>${val}</b>${sub?`<small>${sub}</small>`:''}
     <i class="kpigo" aria-hidden="true">\u203a</i></button>`
 : `<div class="kpi ${cls||''}"><span>${label}</span><b>${val}</b>${sub?`<small>${sub}</small>`:''}</div>`;
/* open a page, optionally landing on one of its tabs or filters */
/* Tiles that summarise what is already on the screen scroll to it rather than
   navigating away — every card in the app now answers a click. */
function seeDetail(el){
  const row=el&&el.closest?el.closest('.kpis'):null;
  let n=row?row.nextElementSibling:null, t=null;
  while(n&&!t){ t=n.matches&&n.matches('table')?n:(n.querySelector?n.querySelector('table'):null); n=n.nextElementSibling; }
  const target=t||row; if(target) target.scrollIntoView({behavior:'smooth',block:'start'});
}
function goTo(page,tabKey,tabVal,filterKey,filterVal){
  PAGE=page; OPEN=null; FILTER={};
  if(tabKey) TAB[tabKey]=tabVal;
  if(filterKey) FILTER[filterKey]=filterVal;
  document.getElementById('rail').classList.remove('open');
  render(); window.scrollTo(0,0); pullSoon();
}
const tag=s=>`<span class="tag ${TAGC[s]||'t-grey'}">${esc(s)}</span>`;
const bkt=b=>`<span class="cls ${BUCKET_CLS[b]||'cls-unseg'}">${esc(b)}</span>`;
const emptyBox=(t,s)=>`<div class="empty"><b>${t}</b>${s||''}</div>`;
const panel=(title,sub,inner,actions)=>`<div class="panel"><header><div><h3>${title}</h3>${sub?`<p>${sub}</p>`:''}</div>${actions||''}</header>${inner}</div>`;
function flow(stages,cur,rejected){
  return `<div class="flowbox">${stages.map((s,i)=>
    `<span class="${i<cur?'done':i===cur?(rejected?'':'on'):''}">${s}</span>`+(i<stages.length-1?'<i>→</i>':'')).join('')}</div>`;
}
function lifecycle(stages,cur,rej){
  return `<ul class="life">${stages.map((s,i)=>`<li class="${i<cur?'done':i===cur?(rej?'rej':'now'):''}"><i>${i<cur?'✓':i+1}</i><span>${s}</span></li>`).join('')}</ul>`;
}
function toast(t,b){ const d=document.createElement('div'); d.className='toast'; d.innerHTML=`<b>${esc(t)}</b>${esc(b||'')}`;
  document.body.appendChild(d); setTimeout(()=>d.remove(),4000); }
function dialog(title,body,footer,wide){ document.getElementById('dlgT').textContent=title;
  document.getElementById('dlgB').innerHTML=body; document.getElementById('dlgF').innerHTML=footer;
  const d=document.getElementById('dlg');
  d.classList.toggle('wide',!!wide);
  d.showModal(); }
const closeDlg=()=>document.getElementById('dlg').close();
const val=id=>{const e=document.getElementById(id);return e?String(e.value).trim():'';};
const numv=id=>Number(val(id)||0);
const opts=(arr,sel)=>arr.map(x=>`<option ${sel===x?'selected':''}>${esc(x)}</option>`).join('');

/* ============================================================
   CHARTS
   ============================================================ */
function barChart(d){
  if(!d.length) return emptyBox('Nothing to plot yet');
  const mx=Math.max(...d.map(x=>x.v),1);
  return `<table><tbody>${d.map(x=>`<tr><td style="white-space:nowrap">${esc(x.k)}</td>
   <td class="num" style="font-weight:600">${N(x.v)}</td>
   <td style="width:58%"><div class="bar"><i style="width:${x.v/mx*100}%;background:${x.c||'var(--blue)'}"></i></div></td></tr>`).join('')}</tbody></table>`;
}
function donut(d){
  d=d.filter(x=>x.v>0); if(!d.length) return emptyBox('No inventory recorded yet');
  const tot=d.reduce((s,x)=>s+x.v,0), C=['#1e5fa8','#00a896','#29a9e0','#d98b0b','#e8112d','#8e6fd8'];
  let a=-Math.PI/2,R=70,cx=90,cy=90,out='';
  d.forEach((x,i)=>{const ang=x.v/tot*Math.PI*2,e=a+ang;
    if(ang>=Math.PI*2-1e-9){ /* one category holds everything — a full ring */
      out+=`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${x.c||C[i%6]}"/>`; a=e; return; }
    const p=[cx+R*Math.cos(a),cy+R*Math.sin(a),cx+R*Math.cos(e),cy+R*Math.sin(e)];
    out+=`<path d="M${cx},${cy} L${p[0].toFixed(1)},${p[1].toFixed(1)} A${R},${R} 0 ${ang>Math.PI?1:0} 1 ${p[2].toFixed(1)},${p[3].toFixed(1)} Z" fill="${x.c||C[i%6]}" stroke="var(--panel)" stroke-width="1.5"/>`;a=e;});
  out+=`<circle cx="${cx}" cy="${cy}" r="43" fill="var(--panel)"/><text x="${cx}" y="${cy-1}" text-anchor="middle" font-size="17" font-weight="700" font-family="Archivo" fill="var(--ink)">${N(tot)}</text><text x="${cx}" y="${cy+14}" text-anchor="middle" font-size="9.5" fill="var(--muted)">units</text>`;
  return `<svg class="chart" viewBox="0 0 182 182" style="max-width:210px;margin:0 auto">${out}</svg>
   <div class="legend">${d.map((x,i)=>`<span><i style="background:${x.c||C[i%6]}"></i>${esc(x.k)} · ${N(x.v)}</span>`).join('')}</div>`;
}
function lineChart(d){
  if(d.length<2) return emptyBox('Needs at least two periods of data');
  const W=520,H=190,pl=42,pb=26,pt=12,max=Math.max(...d.map(x=>x.v),1)*1.2;
  const X=i=>pl+i*((W-pl-10)/(d.length-1)), Y=v=>H-pb-(v/max)*(H-pb-pt);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">
   ${[0,.5,1].map(f=>`<line x1="${pl}" x2="${W-6}" y1="${Y(max*f)}" y2="${Y(max*f)}" stroke="var(--line)"/><text x="${pl-6}" y="${Y(max*f)+4}" text-anchor="end" font-size="9.5" fill="var(--muted)">${Math.round(max*f)}</text>`).join('')}
   <polyline points="${d.map((p,i)=>X(i)+','+Y(p.v)).join(' ')}" fill="none" stroke="var(--blue)" stroke-width="2.2"/>
   ${d.map((p,i)=>`<circle cx="${X(i)}" cy="${Y(p.v)}" r="3.4" fill="var(--panel)" stroke="var(--blue)" stroke-width="2"/><text x="${X(i)}" y="${H-8}" text-anchor="middle" font-size="9.5" fill="var(--muted)">${esc(p.k)}</text>`).join('')}</svg>`;
}

/* ============================================================
   REQUEST TRACKER — route strip, next action, SLA
   Modelled on the SIMS spare-request tracker: every provision is a
   tracked request that moves through named stages, each stage owned
   by a named person, with the stage still to happen called out.
   ============================================================ */
const ICON={
 raised:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 12a4 4 0 100-8 4 4 0 000 8z"/><path d="M4 21v-1a6 6 0 016-6h4a6 6 0 016 6v1"/></svg>',
 branch:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5"/></svg>',
 truck :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 3h13v13H1zM14 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="17.5" cy="18.5" r="2"/></svg>',
 trce  :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14.7 6.3a4 4 0 01-5 5L4 17v3h3l5.7-5.7a4 4 0 015-5l-2.5 2.5 2 2 2.5-2.5a4 4 0 01-5 5"/></svg>',
 repair:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>',
 back  :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 10h11a5 5 0 010 10h-3"/><path d="M7 6l-4 4 4 4"/></svg>',
 ho    :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 21h18M3 21V9l5 3V9l5 3V9l5 3v9"/><path d="M8 21v-4h3v4"/></svg>',
 audit :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 3h6v3H9zM6 6h12v15H6z"/><path d="M9 12l2 2 4-4"/></svg>',
 done  :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M20 6L9 17l-5-5"/></svg>',
 back  :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 10h11a5 5 0 010 10h-3"/><path d="M7 6l-4 4 4 4"/></svg>'
};
const trfFor=p=>DB.transfers.filter(t=>(t.provRefs||[]).includes(p.id)||
  (t.lines||[]).some(l=>l.provRef===p.id));
const repFor=p=>DB.repairs.filter(r=>r.provRef===p.id);
/* a photo name with its SharePoint link once flow BB-03 has stored it */
const photoLink=n=>{ if(!n) return ''; const u=BB.photoUrl(n);
  return u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`:esc(n)+(BB.photoPending(n)?' <small class="muted">(uploading…)</small>':''); };
const photosFor=p=>p.items.reduce((a,i)=>a+(i.collected||[]).filter(c=>c.photo).length,0);

/* the stage model for one provision */
function routeOf(p){
  const T=trfFor(p), R=repFor(p);
  const handover=T.filter(t=>t.type==='B2T');
  /* a handover can go to either TRCE, and material can be pushed on to HO later */
  const toHO=T.filter(t=>t.toLoc==='HOTRCE');
  const atHO=DB.stock.some(x=>x.locType==='HOTRCE'&&x.srcRef===p.id&&x.qty>0);
  const wentToHO=handover.some(t=>t.toLoc==='HOTRCE');
  const wentToBranchTRCE=handover.some(t=>t.toLoc==='BranchTRCE');
  const atTRCE=DB.stock.some(x=>x.locType==='BranchTRCE'&&x.srcRef===p.id&&x.qty>0)||
    handover.some(t=>t.status==='Accepted'&&t.toLoc==='BranchTRCE');
  const collected=collQty(p)>0, collDone=['Fully Collected','Closed'].includes(p.status);
  const pendingTRCE=DB.stock.some(x=>x.locType==='BranchCollection'&&x.srcRef===p.id&&x.qty>0);
  const everNeededTRCE=pendingTRCE||handover.length>0;
  const inTransit=handover.some(t=>['Dispatched','In Transit','Received'].includes(t.status));
  const bUser=(USERS.find(u=>u.role==='Branch'&&u.branch===p.branch)||{});
  const tUser=(USERS.find(u=>u.role==='BranchTRCE'&&u.branch===p.branch)||{});
  const hUser=(USERS.find(u=>u.role==='HOTRCE')||{});
  const aUser=(USERS.find(u=>u.role==='Audit')||{});
  const node=(k,lb,sb,st,c,who,next)=>({k,lb,sb,st,c,who,next});
  const nodes=[];
  nodes.push(node('raised','Raised',fmtD(p.provDate),p.status==='Draft'?'cur':'done','var(--c-branch)',
    {name:p.pm,role:'project team'},'Add line items and submit to the branch'));
  nodes.push(node('branch','Branch',collDone?fmtD(p.items.flatMap(i=>i.collected.map(c=>c.date)).sort().pop()):
      (draftQty(p)?N(draftQty(p))+' in draft':collected?'part collected':p.status==='Draft'?'not started':'awaiting'),
    collDone?'done':(['Action Required','Partially Collected'].includes(p.status)?'cur':'skip'),
    'var(--c-branch)',{name:bUser.name,role:'branch team'},
    draftQty(p)?'Submit the collection — '+N(draftQty(p))+' unit(s) still in draft':'Record collection against the provision'));
  nodes.push(node('truck','Handover',
    handover.length?(handover.some(t=>t.status==='Accepted')?fmtD((handover.find(t=>t.status==='Accepted').receipt||{}).date):'in transit')
      :(pendingTRCE?'due':collDone?'Not needed':'Not needed yet'),
    handover.some(t=>t.status==='Accepted')?'done':inTransit?'cur':(pendingTRCE?'cur':'skip'),
    'var(--c-transit)',{name:bUser.name,role:'branch team'},
    'Hand over to a TRCE — choose Branch TRCE or HO TRCE under Handover to TRCE'));
  nodes.push(node('trce','Branch TRCE',atTRCE?'received':(everNeededTRCE&&!(wentToHO&&!wentToBranchTRCE))?'awaiting':'Not needed',
    atTRCE?(DB.stock.some(x=>x.locType==='BranchTRCE'&&x.srcRef===p.id&&x.bucket==='Unsegregated'&&x.qty>0)?'cur':'done'):'skip',
    'var(--c-eng)',{name:tUser.name,role:'branch TRCE'},'Receive and segregate the material'));
  nodes.push(node('repair','Repair',R.length?(R.every(r=>['Closed','Reusable'].includes(r.status))?'closed':'on bench'):'Not needed',
    R.length?(R.every(r=>['Closed','Reusable'].includes(r.status))?'done':'cur'):'skip',
    'var(--c-repair)',{name:tUser.name,role:'branch TRCE'},'Work the repair tickets to closure'));
  nodes.push(node('ho','HO TRCE',toHO.length?(atHO?'received':toHO.some(t=>t.status==='Accepted')?'received':'in transit'):'Not needed',
    toHO.length?(atHO||toHO.some(t=>t.status==='Accepted')?'done':'cur'):'skip',
    'var(--c-central)',{name:hUser.name,role:'HO TRCE'},'Advanced repair at HO and return to branch'));
  const backT=T.filter(t=>['T2S','T2B'].includes(t.type));
  const straight=DB.stock.some(x=>['BranchService','BranchScrapStore'].includes(x.locType)&&x.srcRef===p.id&&x.qty>0);
  nodes.push(node('back','Branch stock',
    backT.length?(backT.some(t=>t.status==='Accepted')?'returned':'in transit'):(straight?'direct from collection':'Not needed yet'),
    backT.some(t=>t.status==='Accepted')?'done':backT.length?'cur':(straight&&!everNeededTRCE?'done':'skip'),'var(--c-branch)',
    {name:bUser.name,role:'branch team'},'Receive reusable into service stock and scrap into scrap stock'));
  const fq=finQ(p);
  if(p.issueRef) nodes.push(node('audit','Return closed',p.status==='Closed'?'on collection — no finance check':'closes when collected',
    p.status==='Closed'?'done':'skip','var(--c-done)',{name:bUser.name,role:'branch team'},'Closes itself when the return is collected'));
  else nodes.push(node('audit','Finance',p.status==='Closed'?(p.fin&&p.fin.status==='Approved'?'approved':'verified'):fq?'query with branch':collDone?'awaiting check':'Not needed yet',
    p.status==='Closed'?'done':(collDone?'cur':'skip'),'var(--c-done)',
    fq?{name:bUser.name,role:'branch team'}:{name:aUser.name,role:'HO finance audit'},
    fq?'Answer the finance query':'Finance check — approve & close with remarks, or query'));
  nodes.push(node('close','Closure',p.status==='Closed'?fmtD(p.provDate):'',p.status==='Closed'?'done':'skip',
    'var(--c-done)',{name:aUser.name,role:'HO finance audit'},'Case closed'));
  /* exactly one current node: the first that is cur, everything after stays pending */
  let seen=false;
  nodes.forEach(n=>{ if(n.st==='cur'){ if(seen) n.st='skip'; else seen=true; } });
  if(!seen&&p.status!=='Closed'){ const i=nodes.findIndex(n=>n.st==='skip'); if(i>=0) nodes[i].st='cur'; }
  return nodes;
}
function routeHTML(p,mini){
  const nodes=routeOf(p);
  return `<div class="route${mini?' mini':''}">${nodes.map(n=>{
    const ic=n.st==='done'?ICON.done:(ICON[n.k]||ICON.done);
    return `<div class="node ${n.st==='cur'?'cur':n.st==='done'?'done':'skip'}" style="--nc:${n.c}">
      <div class="dot">${ic}</div>${mini?'':`<div class="lb">${esc(n.lb)}</div><div class="sb">${esc(n.sb||'')}</div>`}</div>`;}).join('')}</div>`;
}
function nextAction(p){
  const n=routeOf(p).find(x=>x.st==='cur');
  if(!n) return {text:'Nothing pending',who:'',role:''};
  return {text:n.next,who:n.who.name||'unassigned',role:n.who.role,stage:n.lb,k:n.k};
}
/* priority and SLA, derived from the expected collection date */
function slaOf(p){
  if(p.status==='Closed') return {prio:'P3',cls:'ok',txt:'Closed'};
  if(!p.expDate) return {prio:'P3',cls:'ok',txt:'No due date'};
  const d=days(p.expDate);
  const prio=d>0?'P1':d>-7?'P1':d>-21?'P2':'P3';
  if(d>0) return {prio,cls:'br',txt:'Breached '+d+' d'};
  if(d>-4) return {prio,cls:'risk',txt:'At risk ('+(-d)+' d left)'};
  return {prio,cls:'ok',txt:'Met ('+(-d)+' d left)'};
}

/* ============================================================
   NEXT ACTION — one resolver per record type, each answering
   "what happens next, who owns it, and is that me".
   Everything that needs a human is surfaced from these.
   ============================================================ */
const locWho=(loc,branch)=>loc==='HOTRCE'?'HO TRCE':loc==='BranchTRCE'?('Branch TRCE, '+branch)
  :loc==='Disposed'?'Scrap vendor'
  :branch==='Head Office'?'HO service stock':('Branch team, '+branch);
function recvRoleOf(t){ return t.toLoc==='HOTRCE'||t.toBranch==='Head Office'?'HOTRCE'
  :t.toLoc==='BranchTRCE'?'BranchTRCE':'Branch'; }
function isReceiverOf(t,u){
  u=u||ME; if(!u) return false;
  if(u.role==='Admin') return true;
  const r=recvRoleOf(t);
  return u.role===r&&(r==='HOTRCE'||u.branch===t.toBranch);
}
function isSenderOf(t,u){
  u=u||ME; if(!u) return false;
  if(u.role==='Admin') return true;
  const r=t.fromLoc==='HOTRCE'?'HOTRCE':t.fromLoc==='BranchTRCE'?'BranchTRCE':'Branch';
  return u.role===r&&(r==='HOTRCE'||u.branch===t.fromBranch);
}
function trfNext(t,u){
  u=u||ME;
  const to=locWho(t.toLoc,t.toBranch), from=locWho(t.fromLoc,t.fromBranch);
  const recv=isReceiverOf(t,u), send=isSenderOf(t,u);
  if(t.status==='Draft')            return {label:'Dispatch the transfer',who:from,mine:send,act:'dispatch'};
  if(['Dispatched','In Transit'].includes(t.status))
                                    return {label:'Record receipt',who:to+' · in transit',mine:recv,act:'receipt'};
  if(t.status==='Received')         return {label:'Record receipt',who:to,mine:recv,act:'receipt'};
  if(t.status==='Accepted')         return {label:'',who:'Nobody — accepted into '+to,mine:false,act:''};
  return {label:'',who:'Nobody — transfer is '+String(t.status).toLowerCase(),mine:false,act:''};
}
function provNextFull(p,u){
  u=u||ME;
  const n=nextAction(p);
  const roleMap={'project team':'Project','branch team':'Branch','branch TRCE':'BranchTRCE',
    'HO TRCE':'HOTRCE','HO finance audit':'Audit'};
  const want=roleMap[n.role]||'';
  const mine=u.role==='Admin'||(u.role===want&&(['Project','Audit','HOTRCE'].includes(want)||u.branch===p.branch));
  return Object.assign({},n,{mine,label:n.text});
}
function repNext(r,u){
  u=u||ME;
  if(['Closed','Reusable'].includes(r.status)) return {label:'',who:'Nobody — ticket closed',mine:false};
  const who=r.loc==='HOTRCE'?('HO TRCE · '+r.engineer):('Branch TRCE, '+r.branch+' · '+r.engineer);
  const mine=u.role==='Admin'||(r.loc==='HOTRCE'?u.role==='HOTRCE':(u.role==='BranchTRCE'&&u.branch===r.branch));
  return {label:r.status==='Awaiting Repair'?'Start the repair'
    :r.status==='Testing Done'?'Record the outcome and close the ticket':'Record the outcome and close the ticket',who,mine};
}
function scrapNext(sc,u){
  u=u||ME;
  if(sc.status==='Closed') return {label:'',who:'Nobody — disposal closed',mine:false};
  const financeStage=['Vendor Accepted','Finance Verified'].includes(sc.status);
  const who=financeStage?'HO finance audit':('Branch team, '+sc.branch);
  /* branch TRCE hands scrap to the branch store on a transfer and has no
     disposal screen, so a pickup is never theirs to arrange */
  const mine=u.role==='Admin'||(financeStage?u.role==='Audit':(u.role==='Branch'&&u.branch===sc.branch)||u.role==='HOTRCE');
  return {label:financeStage?'Verify the disposal and close':'Arrange vendor pickup',who,mine};
}
/* every open record whose next step belongs to the signed-in user */
function needsMyAction(){
  const out=[];
  /* a provision finance has closed can still have material moving (handover, TRCE) – it stays listed until that is done */
  DB.provisions.filter(scopeProv).filter(p=>p.status!=='Closed'||routeOf(p).some(x=>x.st==='cur')).forEach(p=>{
    const n=provNextFull(p); if(n.k==='audit') return;               // the finance step is listed below, once
    if(n.mine&&n.label)
      out.push({kind:'Provision',id:p.id,title:p.id+', '+p.customer,
        sub:(p.items.length?matDesc(p.items[0])+(p.items.length>1?' +'+(p.items.length-1)+' more':''):'no line items'),
        next:(p.issueRef&&COLLECT_OPEN.includes(p.status)?'Record the return from site — against '+p.issueRef:n.label),
        who:n.who,chip:p.status,open:"openProv('"+p.id+"')",route:routeHTML(p,true),
        obj:p,branch:p.branch,sla:slaOf(p),qty:provQty(p),
        ref:refLine(p),extra:draftQty(p)?N(draftQty(p))+' in draft':''});
  });
  DB.transfers.filter(inScopeTrf).filter(t=>!['Closed','Rejected'].includes(t.status)).forEach(t=>{
    const n=trfNext(t); if(n.mine&&n.label)
      out.push({kind:'Transfer',id:t.id,title:t.id+', '+TTYPE(t.type).label,
        sub:t.fromBranch+' → '+t.toBranch+' · '+N(t.lines.reduce((a,l)=>a+ +l.qtySent,0))+' unit(s), '+t.lines.length+' line(s)',
        next:n.label,who:n.who,chip:t.status,open:"openTrf('"+t.id+"')",route:trfRoute(t),
        obj:refRoll(t.lines),branch:t.toBranch,qty:t.lines.reduce((a,l)=>a+ +l.qtySent,0),
        ref:refLine(refRoll(t.lines)),extra:''});
  });
  DB.repairs.filter(repScope).forEach(r=>{
    const n=repNext(r); if(n.mine&&n.label)
      out.push({kind:'Repair',id:r.id,title:r.id+', '+matDesc(r),
        sub:LOC[r.loc]+' · '+r.branch+' · '+N(r.qty)+' unit(s)',next:n.label,who:n.who,chip:r.status,
        open:"go('repair')",route:'',obj:r,branch:r.branch,qty:+r.qty,ref:refLine(r),extra:''});
  });
  pendingHov().forEach(h=>{
    if(ME.role==='HOTRCE'||ME.role==='Admin')
      out.push({kind:'Handover',id:h.id,title:h.id+', repaired by '+h.engineer,
        sub:h.desc+' · '+N(h.qty)+' unit(s) · ticket '+h.repairRef,
        next:'Confirm receipt into HO reusable stock',who:'HO TRCE',chip:'Repaired',
        open:"go('hotrce')",route:'',obj:h,branch:homeOf(h)||'Head Office',qty:+h.qty,ref:refLine(h),extra:''});
  });
  DB.issues.filter(i=>['Admin'].includes(ME.role)||i.branch===ME.branch).forEach(i=>{
    if(!i.retRef||!pendQty(i)) return;
    const rp=issProv(i); if(rp&&COLLECT_OPEN.includes(rp.status)&&scopeProv(rp)) return;   // listed once, as its return provision
    const st=retStatus(i);
    if(ME.role!=='Branch'&&ME.role!=='Admin') return;
    out.push({kind:'Return',id:i.retRef,title:i.retRef+', '+(i.site||i.siteId||i.customer),
      sub:N(pendQty(i))+' of '+N(issQty(i))+' unit(s) still at site · '+(i.issuedTo||i.engineer||'—'),
      next:st==='Overdue'?'Chase the overdue return':'Record the return when it comes back',
      who:'Branch team, '+i.branch,chip:st==='Overdue'?'Audit Rejected':'Partially Collected',
      open:"recordReturn('"+i.id+"')",route:'',obj:i,branch:i.branch,qty:pendQty(i),
      sla:st==='Overdue'?{prio:'P1',cls:'br',txt:'Overdue '+days(i.expReturn)+' d'}:null,
      ref:refLine(i),extra:st==='Overdue'?days(i.expReturn)+' d late':''});
  });
  DB.scraps.forEach(sc=>{
    if(['Vendor Accepted','Finance Verified'].includes(sc.status)) return;   // finance step listed below
    const n=scrapNext(sc); if(n.mine&&n.label)
      out.push({kind:'Scrap',id:sc.id,title:sc.id+', scrap disposal',
        sub:sc.branch+' · '+N(sc.lines.reduce((a,l)=>a+ +l.qty,0))+' unit(s)',next:n.label,who:n.who,chip:sc.status,
        open:"go('scrap')",route:'',obj:sc,branch:sc.branch,
        qty:sc.lines.reduce((a,l)=>a+ +l.qty,0),ref:refLine(sc),extra:''});
  });
  /* finance: every finished transaction for HO Finance Audit; a query for the record's owner */
  if(['Audit','Admin'].includes(ME.role)) finQueue().filter(x=>!finQ(x.o)).forEach(x=>out.push({kind:'Finance',id:x.id,
    title:x.id+', '+FIN_KINDS[x.k].lb.toLowerCase(),sub:x.branch+' · '+x.who,next:'Finance check — approve & close, or query',
    who:'HO finance audit',chip:x.o.status||'Fully Returned',open:"finCheck('"+x.k+"','"+x.id+"')",route:x.k==='Provision'?routeHTML(x.o,true):'',
    obj:x.o,branch:x.branch,qty:finQty(x.k,x.o),ref:refLine(x.o),extra:''}));
  finMyQueries().forEach(x=>out.push({kind:'Finance query',id:x.id,title:x.id+', '+FIN_KINDS[x.k].lb.toLowerCase(),
    sub:'“'+finQ(x.o).txt+'” — '+userName(finQ(x.o).by),next:'Answer the finance query',who:'Branch team, '+x.branch,
    chip:'Audit Rejected',open:"finReplyForm('"+x.k+"','"+x.id+"')",route:'',obj:x.o,branch:x.branch,qty:finQty(x.k,x.o),
    sla:{prio:'P1',cls:'br',txt:'Finance query'},ref:refLine(x.o),extra:''}));
  return out;
}
function trfRoute(t){
  const cur=TRF_STAGE[t.status]||0;
  return `<div class="route mini">${TRF_STAGES.map((x,i)=>`<div class="node ${i<cur?'done':i===cur?'cur':'skip'}"
    style="--nc:var(--c-transit)"><div class="dot"></div></div>`).join('')}</div>`;
}

/* ---------- tracking board ---------- */
function viewTrack(){
  const q=needsMyAction();
  const mine=new Set(q.map(x=>x.id));
  /* nothing that is already in your queue is listed again below */
  const live=DB.provisions.filter(scopeProv).filter(p=>p.status!=='Closed'&&!mine.has(p.id))
    .map(p=>{const n=provNextFull(p);return {kind:'Provision',id:p.id,title:p.id+', '+p.customer,
      sub:(p.items.length?matDesc(p.items[0])+(p.items.length>1?' +'+(p.items.length-1)+' more':''):'no line items'),
      next:n.label||'—',who:n.who||'—',chip:p.status,open:"openProv('"+p.id+"')",route:routeHTML(p,true),
      obj:p,branch:p.branch,sla:slaOf(p),qty:provQty(p),ref:refLine(p),extra:''};});
  const openT=DB.transfers.filter(inScopeTrf).filter(t=>!['Closed','Rejected'].includes(t.status)&&!mine.has(t.id))
    .map(t=>{const n=trfNext(t);return {kind:'Transfer',id:t.id,title:t.id+', '+TTYPE(t.type).label,
      sub:t.fromBranch+' → '+t.toBranch+' · '+N(t.lines.reduce((a,l)=>a+ +l.qtySent,0))+' unit(s)',
      next:n.label||'—',who:n.who||'—',chip:t.status,open:"openTrf('"+t.id+"')",route:trfRoute(t),
      obj:refRoll(t.lines),branch:t.toBranch,qty:t.lines.reduce((a,l)=>a+ +l.qtySent,0),
      ref:refLine(refRoll(t.lines)),extra:''};});
  const others=live.concat(openT);

  const f=TAB.trk||'all';
  const kinds=[...new Set(q.map(x=>x.kind))];
  const shown=f==='all'?q:q.filter(x=>x.kind===f);
  const srch=(FILTER.trk||'').toLowerCase();
  const match=x=>!srch||((x.title+' '+x.sub+' '+x.ref+' '+x.branch).toLowerCase().includes(srch));
  const listed=shown.filter(match);

  /* group the queue by the step itself, so ten identical jobs read as one block */
  const groups=[];
  listed.forEach(x=>{const g=groups.find(y=>y.next===x.next&&y.kind===x.kind);
    (g||groups[groups.push({kind:x.kind,next:x.next,rows:[]})-1]).rows.push(x);});
  groups.sort((a,b)=>b.rows.length-a.rows.length);

  const prioOf=x=>x.sla&&x.sla.prio==='P1'?0:x.sla&&x.sla.prio==='P2'?1:2;
  groups.forEach(g=>g.rows.sort((a,b)=>prioOf(a)-prioOf(b)||(a.id<b.id?1:-1)));

  const row=(x,act)=>`<tr class="clickrow" onclick="${x.open}">
     <td class="idcell"><b>${esc(x.id)}</b><small>${esc(x.title.replace(x.id+', ',''))}</small></td>
     <td>${(m=>`${esc(m[1])}${m[2]?`<small>${esc(m[2])}</small>`:''}`)(
        /^(.*?)\s(\+\d+ more|\u00b7 .*)$/.exec(x.sub)||[0,x.sub,''])}${
        x.extra?`<small style="color:var(--amber);font-weight:600">${esc(x.extra)}</small>`:''}</td>
     <td>${x.obj?refMini(x.obj,true):'<small style="color:var(--muted)">—</small>'}</td>
     <td class="num">${x.qty==null?'':N(x.qty)}</td>
     <td class="nowrap">${x.sla?`<span class="prio ${x.sla.prio.toLowerCase()}">${x.sla.prio}</span>
        <span class="sla-chip ${x.sla.cls}" style="margin-left:5px">${esc(x.sla.txt)}</span>`
       :`<span class="sla-chip ok">${esc(x.chip)}</span>`}<small>${esc(x.branch||'')}</small></td>
     ${act==='who'?'':`<td class="trkroute">${x.route||'<small style="color:var(--muted)">—</small>'}</td>`}
     <td class="${act==='who'?'whocell':'nowrap'}">${act==='who'
       ?`<small>with</small><b>${esc(x.who)}</b>`
       :`<button class="btn sm" onclick="event.stopPropagation();${x.open}">Open</button>`}</td>
   </tr>`;

  const head=last=>`<thead><tr><th>Record</th><th>Material / route</th><th>Reference identifiers</th>
     <th class="num">Qty</th><th>Priority / status</th>${last?'':'<th>Progress</th>'}
     <th>${last||''}</th></tr></thead>`;

  const queueTable=groups.length?`<div class="panel"><div class="tbl-scroll"><table class="worklist">${head()}
     <tbody>${groups.map(g=>`<tr class="grp"><td colspan="7"><div>
        <b>${esc(g.next)}</b><span>${esc(g.kind)} · ${g.rows.length} record${g.rows.length>1?'s':''}</span></div></td></tr>
      ${g.rows.map(x=>row(x,'act')).join('')}`).join('')}</tbody></table></div></div>`
    :`<div class="panel">${emptyBox(srch||f!=='all'?'Nothing matches that filter':'Nothing waiting on you',
       srch||f!=='all'?'Clear the search or pick another step.':'Every open record is sitting with somebody else right now.')}</div>`;

  return `<div class="banner"><b>Request tracking</b>
    <p>Every open record and the one step that has to happen next on it. The top list is yours to act on, grouped by that
    step; below it is everything in flight with somebody else, so nothing is listed twice.</p></div>
   ${!DB.provisions.length&&!DB.transfers.length?`<div class="banner" style="border-left-color:var(--teal)"><b>Clean slate</b>
     <p>No provisions, no stock, no transfers. ${ONLINE()?'A project team member raises the first provision under <b>Buyback provisions ▸ New provision</b>.':
     'Sign in as <b>DEMO-PM1</b> (project team) and raise the first provision, or use <b>Flow test &amp; handover ▸ Build a complete demo chain</b> to generate one end-to-end set of records.'}</p></div>`:''}

   <div class="worktop">
     <div class="wkchips">
       <button class="wkchip ${f==='all'?'on':''}" onclick="TAB.trk='all';render()">Everything<span>${q.length}</span></button>
       ${kinds.map(k=>`<button class="wkchip ${f===k?'on':''}" onclick="TAB.trk='${k}';render()">${esc(k)}<span>${q.filter(x=>x.kind===k).length}</span></button>`).join('')}
     </div>
     <input class="inp wksearch" id="trkq" value="${esc(FILTER.trk||'')}" placeholder="Search record, customer, UID, site ID, ATM ID, case or ticket"
       oninput="FILTER.trk=this.value;clearTimeout(window.__tq);window.__tq=setTimeout(()=>{render();const e=document.getElementById('trkq');if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length);}},260)">
   </div>

   <div class="section-h">Needs your action — ${listed.length}${listed.length!==q.length?` of ${q.length}`:''}</div>
   ${queueTable}

   ${others.length?`<div class="section-h">In flight with somebody else — ${others.length}</div>
     <div class="panel"><div class="tbl-scroll"><table class="worklist dim">${head('Waiting on')}
      <tbody>${others.map(x=>row(x,'who')).join('')}</tbody></table></div></div>`:''}`;
}

