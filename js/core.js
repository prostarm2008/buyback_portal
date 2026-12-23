/* Data model: seed, state, stock helpers, scope rules
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   SEED
   ============================================================ */
function matDesc(m){
  const bits=[];
  if(m.cap&&m.cap!=='—') bits.push(m.cap);
  if(m.ah) bits.push(m.ah);
  bits.push(m.cat==='IT Equipment'?'':m.cat);
  let s=bits.filter(Boolean).join(' ').trim();
  if(m.cat==='IT Equipment') s=m.cap||'IT item';
  if(m.cat==='Battery Cage') s=(m.cap||'')+' battery cage';
  return (s+(m.make&&m.make!=='Other'?' — '+m.make:'')).trim();
}
/* Inventory reads by material, not by case. Stock rows stay split per case so
   every unit remains traceable, but a bucket shows one line per material with
   the quantity added up, and the cases behind it open on the line itself. */
const matKey=s=>[s.cat||'',s.cap||'',s.ah||'',s.make||'',s.vdc||''].join('␟');
function stockGroups(rows){
  const m=new Map();
  (rows||[]).forEach(s=>{const k=matKey(s);
    if(!m.has(k)) m.set(k,{key:k,cat:s.cat,desc:matDesc(s),branches:new Set(),qty:0,rows:[]});
    const g=m.get(k); g.qty+=+s.qty; g.rows.push(s); g.branches.add(s.branch);});
  return [...m.values()].map(g=>{
    const ages=g.rows.map(r=>days(r.createdAt));
    return Object.assign(g,{n:g.rows.length,minAge:Math.min(...ages),maxAge:Math.max(...ages),
      branch:[...g.branches].length===1?[...g.branches][0]:[...g.branches].length+' branches'});
  }).sort((a,b)=>b.qty-a.qty||a.desc.localeCompare(b.desc));
}
let GRPN=0;
function toggleGrp(el,gid){
  const open=el.classList.toggle('open');
  el.setAttribute('aria-expanded',open?'true':'false');
  document.querySelectorAll('tr[data-g="'+gid+'"]').forEach(tr=>{tr.hidden=!open;});
}
/* opt: {branch, cond, bucket, belongs, act(row), empty:{t,s}} */
function stockTable(rows,opt){
  const o=opt||{}, groups=stockGroups(rows);
  const extra=(o.bucket?1:0)+(o.cond?1:0)+(o.belongs?1:0)+(o.branch?1:0);
  const cols=5+extra+(o.act?1:0);
  if(!groups.length) return `<div class="tbl-scroll"><table><thead><tr><th>Material</th><th>Category</th>
    ${o.branch?'<th>Branch</th>':''}<th class="num">Qty</th>${o.bucket?'<th>Bucket</th>':''}
    ${o.cond?'<th>Condition</th>':''}${o.belongs?'<th>Belongs to</th>':''}<th>Cases</th><th>Age</th>
    ${o.act?'<th></th>':''}</tr></thead><tbody><tr><td colspan="${cols}">${
      emptyBox((o.empty&&o.empty.t)||'Nothing here',(o.empty&&o.empty.s)||'This bucket is empty.')}</td></tr></tbody></table></div>`;
  return `<div class="tbl-scroll"><table class="stocktbl">
   <thead><tr><th>Material</th><th>Category</th>${o.branch?'<th>Branch</th>':''}<th class="num">Qty</th>
    ${o.bucket?'<th>Bucket</th>':''}${o.cond?'<th>Condition</th>':''}${o.belongs?'<th>Belongs to</th>':''}
    <th>Cases</th><th>Age</th>${o.act?'<th></th>':''}</tr></thead>
   <tbody>${groups.map(g=>{
     const gid='g'+(++GRPN), one=g.n===1, r0=g.rows[0];
     const conds=[...new Set(g.rows.map(r=>r.cond).filter(Boolean))];
     const bks=[...new Set(g.rows.map(r=>r.bucket).filter(Boolean))];
     const homes=[...new Set(g.rows.map(r=>homeOf(r)).filter(Boolean))];
     const age=g.minAge===g.maxAge?g.minAge+' d':g.minAge+'–'+g.maxAge+' d';
     return `<tr class="grouprow${one?' solo':''}"${one?'':` onclick="toggleGrp(this,'${gid}')" tabindex="0"
        onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleGrp(this,'${gid}')}"
        role="button" aria-expanded="false"`}>
       <td>${one?'':'<i class="caret"></i>'}<b>${esc(g.desc)}</b></td>
       <td>${esc(g.cat)}</td>${o.branch?`<td>${esc(g.branch)}</td>`:''}
       <td class="num"><b>${N(g.qty)}</b></td>
       ${o.bucket?`<td>${bks.map(b=>bkt(b)).join(' ')}</td>`:''}
       ${o.cond?`<td>${conds.map(c=>tag(c)).join(' ')}${(()=>{
          const f=[...new Set(g.rows.map(x=>x.failedFrom).filter(Boolean))];
          return f.length?`<small style="color:var(--red)">failed on ${f.map(x=>esc(x)).join(', ')}</small>`:'';})()}</td>`:''}
       ${o.belongs?`<td>${homes.length?homes.map(h=>esc(h)).join(', '):'<small style="color:var(--muted)">—</small>'}</td>`:''}
       <td>${one?`<small class="mono">${esc(r0.srcRef||'—')}</small>`
          :`<b>${g.n}</b> <small style="color:var(--muted)">tap to open</small>`}</td>
       <td class="mono">${age}</td>
       ${o.act?`<td class="nowrap" onclick="event.stopPropagation()">${one?o.act(r0):
          `<small style="color:var(--muted)">per case</small>`}</td>`:''}
     </tr>`+(one?'':g.rows.map(r=>`<tr class="subrow" data-g="${gid}" hidden>
       <td class="subcell">${refMini(r,true)}</td>
       <td><small>${esc(r.cat)}</small></td>${o.branch?`<td><small>${esc(r.branch)}</small></td>`:''}
       <td class="num">${N(r.qty)}</td>
       ${o.bucket?`<td>${bkt(r.bucket)}</td>`:''}
       ${o.cond?`<td>${tag(r.cond)}${r.failedFrom?`<small style="color:var(--red)">failed on ${esc(r.failedFrom)}</small>`:''}</td>`:''}
       ${o.belongs?`<td><small>${esc(homeOf(r)||'—')}</small></td>`:''}
       <td><small class="mono">${esc(r.srcRef||'—')}</small>${r.addl?'<small><span class="tag t-amber">Additional</span></small>'
         :r.customer?`<small>${esc(r.customer)}</small>`:''}</td>
       <td class="mono"><small>${days(r.createdAt)} d</small></td>
       ${o.act?`<td class="nowrap">${o.act(r)}</td>`:''}</tr>`).join(''));}).join('')}
   </tbody></table></div>`;
}
const stockSig=r=>[r.cat,r.cap,r.ah||'',r.make,r.vdc||'',r.locType,r.branch,r.bucket,r.cond,
  r.srcRef||'',r.uidNo||'',r.siteId||'',r.atmId||'',r.caseNo||'',r.ticket||'',r.originBranch||''].join('|');
/* an additional collection is a site header with one or more material lines */
const addlLines=a=>Array.isArray(a.lines)?a.lines:[{id:a.id,cat:a.cat,cap:a.cap,ah:a.ah,make:a.make,vdc:a.vdc,qty:a.qty,cond:a.cond}];
const addlQty=a=>addlLines(a).reduce((x,l)=>x+ +l.qty,0);

function seed(){
  /* clean slate — masters and demo logins only, no transactions */
  return {v:1,provisions:[],additional:[],stock:[],transfers:[],repairs:[],issues:[],audits:[],
    scraps:[],handovers:[],notif:[],log:[],openings:[],
    seq:{prov:1,trf:1,rep:1,iss:1,scr:1,aud:1,hov:1,opn:1}};
}

/* ============================================================
   STATE
   DB is loaded after sign-in by js/api.js (BB.loadData): from this browser
   in local mode, from the SharePoint snapshot + change sets online.
   ============================================================ */
let DB=null, ME=null, PAGE='dash', OPEN=null, FILTER={}, TAB={}, WIZ={};
const ONLINE=()=>BB.online();
/* hooks used by the data engine */
BB.getDB=()=>DB;
BB.setDB=d=>{ DB=d; applySavedUsers(DB); };
BB.emptyDB=()=>{ const d=seed(); return d; };
BB.migrate=d=>migrate(d);
BB.user=()=>ME;

/* records saved by an earlier build carry stage names this one no longer uses */
/* Users: on SharePoint the list is users.json (returned by flow BB-04 after sign-in, never part of the
   data). Locally an imported user list lives in the saved database and is put back over the demo
   accounts before anything reads USERS. */
function applySavedUsers(db){
  if(!db) return;
  /* branches first: the users reference them */
  if(Array.isArray(db.branches)&&db.branches.length) setBranches(db.branches);
  else setBranches(DEMO_BRANCHES);
  db.branches=BRANCH_MASTER.map(b=>Object.assign({},b));
  if(ONLINE()){ const d=BB.directory(); if(d&&d.length) setUsers(d); delete db.users; return; }
  if(Array.isArray(db.users)&&db.users.length) setUsers(db.users);
  else setUsers(DEMO_USERS);
  db.users=USERS.map(u=>Object.assign({},u));
}
function migrate(db){
  const base=seed();
  Object.keys(base).forEach(k=>{ if(db[k]===undefined) db[k]=base[k]; });
  if(!Array.isArray(db.files)) db.files=[];
  if(typeof syncIssueReturns==='function') syncIssueReturns(db);
  if(typeof fixReturnProvisions==='function') fixReturnProvisions(db);
  /* 2.0.2: one record per branch name; a repeated code gets the city letters (same result on every device) */
  if(Array.isArray(db.branches)){
    const byName={}; db.branches=db.branches.filter(b=>b&&b.name&&!byName[b.name]&&(byName[b.name]=1));
    const codes={};
    db.branches.forEach(b=>{ let c=String(b.code||'').toUpperCase();
      if(!c||codes[c]){ const p=b.name.toUpperCase().replace(/[^A-Z0-9-]/g,'').split('-'); const base=(p[0]||'').slice(0,2)+(p[1]||p[0]||'').slice(0,2)||'BR';
        c=base; for(let i=2;codes[c];i++) c=base+i; b.code=c; }
      codes[c]=1; });
  }
  (db.repairs||[]).forEach(r=>{ if(r.status==='Testing') r.status='Testing Done'; });
  if(!Array.isArray(db.openings)) db.openings=[];
  db.seq=db.seq||{}; if(!db.seq.opn) db.seq.opn=1;
  /* the activity log needs a key per line to travel as change sets */
  (db.log||[]).forEach((l,i)=>{ if(!l.id) l.id='LG-'+String(l.t||'').replace(/\D/g,'').slice(0,14)+'-'+i; });
  /* A note that was sitting between receipt and verification when this build
     was installed goes back to Received. Nothing is lost: the receiver opens
     the one form, the counts they already entered are still on the lines, and
     saving it settles the note. A note that had been verified is already
     closed and is left exactly as it is. */
  (db.transfers||[]).forEach(t=>{
    if(t.status==='Verification Pending') t.status='Received';
    if(t.verify&&!t.receipt) t.receipt={};
    if(t.verify&&t.receipt&&!t.receipt.outcome){
      t.receipt.outcome=t.verify.outcome;
      t.receipt.usable=t.verify.usable; t.receipt.damaged=t.verify.damaged;
    }
  });
  return db;
}
/* Saved at once: in this browser (local), or as one change set to SharePoint that is queued on this device
   until flow BB-02 has stored it (works offline, sent when the connection is back). */
function save(){
  try{ BB.save(); }
  catch(e){ console.error(e); toast('Not saved',e.message); }
}
/* Document numbers. Locally one series per document type, as before (BBP-2026-0001).
   On SharePoint every user numbers in their own series (BBP-2026-PM1267-0001), so two people
   raising a document at the same moment can never get the same number. */
function nextNo(key,width){
  DB.seq=DB.seq||{};
  if(!ONLINE()){ const n=DB.seq[key]||1; DB.seq[key]=n+1; return String(n).padStart(width,'0'); }
  const tag=String((ME&&ME.id)||'SYS').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const k=key+'@'+tag, n=DB.seq[k]||1; DB.seq[k]=n+1;
  return tag+'-'+String(n).padStart(width,'0');
}
function resetAll(){
  if(ONLINE()){ toast('Not available online','Demo data can be reset in local mode only.'); return; }
  DB=seed(); applySavedUsers(DB); BB.snap(DB); save(); render(); toast('Demo data reset','All records restored.');
}

/* ---------- stock helpers ---------- */
function addStock(o){
  const r=Object.assign({id:uid('ST'),status:'Available',createdAt:today(),addl:false},o);
  const ex=DB.stock.find(x=>stockSig(x)===stockSig(r)&&x.status===r.status);
  if(ex){ ex.qty+=Number(r.qty)||0; return ex; }
  DB.stock.push(r); return r;
}
function takeStock(id,qty){
  const s=DB.stock.find(x=>x.id===id); if(!s) return null;
  const take=Math.min(Number(qty)||0,s.qty);
  s.qty-=take;
  const copy=Object.assign({},s,{qty:take});
  if(s.qty<=0) DB.stock=DB.stock.filter(x=>x.id!==s.id);
  return copy;
}
const stockAt=(locType,branch,bucket)=>DB.stock.filter(s=>s.locType===locType&&s.qty>0&&
  (!branch||s.branch===branch)&&(!bucket||s.bucket===bucket));
const sumQty=rows=>rows.reduce((a,r)=>a+(Number(r.qty)||0),0);
const provQty=p=>p.items.reduce((a,i)=>a+(+i.qty||0),0);
/* a collection entry is a draft until the branch presses Submit collection */
const isDraftC=c=>c.draft===true;
const itemColl=i=>(i.collected||[]).filter(c=>!isDraftC(c)).reduce((a,c)=>a+(+c.qty||0),0);
const itemDraft=i=>(i.collected||[]).filter(isDraftC).reduce((a,c)=>a+(+c.qty||0),0);
const draftQty=p=>p.items.reduce((a,i)=>a+itemDraft(i),0);
/* a provisioned line the branch confirms was not at the site: the shortfall is
   closed and explained rather than left hanging as an open balance */
const isNil=i=>!!(i&&i.nil);
const nilQty=i=>isNil(i)?Math.max(0,(+i.qty)-itemColl(i)-itemDraft(i)):0;
const nilLines=p=>p.items.filter(isNil).length;
const openShort=p=>p.items.filter(i=>!i.found&&!isNil(i)&&((+i.qty)-itemColl(i)-itemDraft(i))>0).length;
const draftCount=p=>p.items.reduce((a,i)=>a+(i.collected||[]).filter(isDraftC).length,0);
const collQty=p=>p.items.reduce((a,i)=>a+itemColl(i),0);
const variance=p=>provQty(p)-collQty(p);
const varPct=p=>provQty(p)?(variance(p)/provQty(p)*100):0;
const varColor=v=>v<0?'var(--amber)':v<=5?'var(--teal)':v<=15?'var(--amber)':'var(--red)';
const overdue=p=>['Action Required','Partially Collected'].includes(p.status)&&p.expDate&&days(p.expDate)>0;
const byId=id=>DB.provisions.find(p=>p.id===id);
const trfById=id=>DB.transfers.find(t=>t.id===id);
const HOVS=()=>DB.handovers||(DB.handovers=[]);
const pendingHov=()=>HOVS().filter(h=>h.status==='Pending');
const userName=id=>{const u=USERS.find(x=>x.id===id); return u?u.name:(id||'—');};
function logP(p,txt){ p.log.push({t:stamp(),by:ME.id,txt}); }
function logSys(txt){ DB.log.unshift({id:uid('LG'),t:stamp(),by:ME?ME.id:'',txt}); DB.log=DB.log.slice(0,300); }
/* Notifications: kept in the portal and, on SharePoint, e-mailed by flow BB-02 (Outlook) –
   'to' is the comma-separated list of addresses from the user list. */
function notify(to,subject,body){
  const emails=String(to||'').split(/[,;]\s*/).map(x=>x.trim()).filter(x=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)&&!/\.invalid$/i.test(x));
  const ref=(String(subject||'').match(/\b(BBP|TRF|RPR|SCR|ISS|AUD|HOV|OPN|RTN|RTR)-[A-Z0-9-]+/)||[''])[0];
  DB.notif.unshift({id:uid('NT'),t:stamp(),to,subject,body,ref,toEmails:[...new Set(emails)],
    by:ME?ME.id:'',status:ONLINE()&&emails.length?'QUEUED':'LOCAL'});
  DB.notif=DB.notif.slice(0,150);
}


/* ---------- scope rules ---------- */
const myBranch=()=>ME.branch;
/* A provision is visible to exactly four parties, and to nobody else:
     1. the project team member who raised it,
     2. the project head that person reports to,
     3. the branch team it was raised against,
     4. HO Admin.
   HO Finance Audit is not one of them — it has no access to the register and
   never sees a live or draft provision. It sees a record only once collection
   is complete and the record has entered the verification window, which is the
   statutory basis of the audit itself. Branch TRCE and HO TRCE work on stock
   and repair tickets; they see no provisions at all. */
function scopeProv(p){
  if(!ME) return false;
  if(ME.role==='Admin')       return true;
  if(ME.role==='Project')     return p.pmId===ME.id;
  if(ME.role==='ProjectHead') return teamOf(ME.id).indexOf(p.pmId)>=0||p.pmId===ME.id;
  if(ME.role==='Branch')      return p.branch===ME.branch&&p.status!=='Draft';
  if(ME.role==='Audit')       return ['Fully Collected','Closed'].includes(p.status);
  return false;
}
function inScopeTrf(t){
  if(['Admin','Audit'].includes(ME.role)) return true;
  if(ME.role==='HOTRCE') return t.fromBranch==='Head Office'||t.toBranch==='Head Office';
  return t.fromBranch===ME.branch||t.toBranch===ME.branch;
}
function repScope(r){
  if(['Admin','Audit'].includes(ME.role)) return true;
  if(ME.role==='HOTRCE') return r.loc==='HOTRCE';
  return r.loc==='BranchTRCE'&&r.branch===ME.branch;
}
const stockScope=()=>ME.role==='Admin'?null:ME.branch;

