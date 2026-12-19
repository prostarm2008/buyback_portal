/* Vocabularies, formatting helpers and shared reference identifiers
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   PROSTARM — Buyback Inventory, TRCE Repair, Reusable Stock
   & Scrap Management Portal.
   Data lives in this browser (backend 'local') or in SharePoint through
   the Power Automate flows BB-01 … BB-05 (backend 'powerautomate') –
   see js/config.js and js/api.js.
   ============================================================ */
const LOGO='assets/img/logo-color.png';
const N=n=>Number(n||0).toLocaleString('en-IN');
const INR=n=>'\u20B9'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:0});
const INRc=n=>{n=Number(n||0);return n>=10000000?'\u20B9'+(n/10000000).toFixed(2)+' Cr':n>=100000?'\u20B9'+(n/100000).toFixed(2)+' L':INR(n);};
/* the local calendar day (India): toISOString() gave yesterday's date before 05:30 IST */
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const stamp=()=>new Date().toISOString();
const fmtD=d=>d?new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'—';
const days=(a,b)=>a?Math.round((new Date(b||today())-new Date(a))/86400000):0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* record keys: time + a per-tab random part + counter, so several people saving at once on SharePoint
   can never produce the same key (the single-file build repeated keys every 28 minutes across browsers) */
let _n=0; const _tab=Math.floor(Math.random()*46656).toString(36).toUpperCase().padStart(3,'0');
const uid=p=>p+'-'+Date.now().toString(36).toUpperCase()+_tab+(++_n);
const YR=()=>new Date().getFullYear();

/* ---------------- MASTERS ---------------- */
const BRANCH_MASTER=[
 ['KN','KN-Bangalore','Karnataka','South'],['MH','MH-Mumbai','Maharashtra','West'],
 ['UP','UP-Lucknow','Uttar Pradesh','North'],['WB','WB-Kolkata','West Bengal','East'],
 ['GJ','GJ-Ahmedabad','Gujarat','West'],['TL','TL-Hyderabad','Telangana','South'],
 ['RJ','RJ-Jaipur','Rajasthan','North'],['BH','BH-Patna','Bihar','East'],
 ['HO','Head Office','Maharashtra','West']
].map(b=>({code:b[0],name:b[1],state:b[2],region:b[3],status:'Active'}));
/* the branches this file ships with, kept aside so they can always be restored */
const DEMO_BRANCHES=BRANCH_MASTER.map(b=>Object.assign({},b));
/* Derived from the master and recomputed whenever it changes. They are mutated
   in place rather than reassigned, because the rest of the file holds them. */
const REGION={}, STATE_OF={}, BRANCHES=[], STATES=[];
function rebuildBranchDerived(){
  Object.keys(REGION).forEach(k=>delete REGION[k]);
  Object.keys(STATE_OF).forEach(k=>delete STATE_OF[k]);
  BRANCH_MASTER.forEach(b=>{ REGION[b.name]=b.region; STATE_OF[b.name]=b.state; });
  BRANCHES.splice(0,BRANCHES.length,
    ...BRANCH_MASTER.filter(b=>b.name!=='Head Office').map(b=>b.name));
  STATES.splice(0,STATES.length,
    ...[...new Set(BRANCH_MASTER.map(b=>b.state).filter(Boolean))].sort());
}
function setBranches(list){
  BRANCH_MASTER.splice(0,BRANCH_MASTER.length,...list.map(b=>Object.assign({},b)));
  rebuildBranchDerived();
}
rebuildBranchDerived();

const CATEGORIES=['UPS','Battery','Servo','IT Equipment','Battery Cage'];
const CATFIELDS={'UPS':['cap','make','vdc'],'Battery':['cap','ah','make'],'Servo':['cap','make','vdc'],
 'IT Equipment':['cap','make'],'Battery Cage':[]};
const FLAB={cap:'Capacity',make:'Make',vdc:'VDC',ah:'AH'};
const CAPS={'UPS':['1 KVA','2 KVA','3 KVA','5 KVA','6 KVA','10 KVA','20 KVA','30 KVA','80 KVA','120 KVA'],
 'Battery':['12 V','2 V'],'Servo':['5 KVA','10 KVA','15 KVA','30 KVA','50 KVA'],
 'IT Equipment':['Thin Client','Desktop PC','Rack Server','Switch 24 Port','Router','Monitor 19 inch'],
 'Battery Cage':['2 Tier','3 Tier','4 Tier','Wall Mount']};
const AHS=['7 AH','18 AH','26 AH','42 AH','65 AH','75 AH','84 AH','100 AH','120 AH','150 AH','160 AH','200 AH'];
const VDCS=['—','12','24','48','96','120','180','240','384'];
const MAKES=['Prostarm','Exide','Quanta','Amaron','Leoch','BPE','Numeric','Emerson','APC','HP','Dell','Other'];
const CUSTOMERS=['DEPARTMENT OF POSTS','BANK OF BARODA','STATE BANK OF INDIA','PUNJAB NATIONAL BANK',
 'INDIAN OIL CORPORATION LTD','AIRPORTS AUTHORITY OF INDIA','BHARAT SANCHAR NIGAM LTD','UCO BANK'];
const CONDITIONS=['Working','Repairable','Damaged','Scrap'];
/* physical condition recorded on receipt, against the received quantity only */
const PHYS_COND=['Good','Damaged','Partially Damaged','Under Inspection'];

/* ============================================================
   SHARED REFERENCE IDENTIFIERS
   Every record in the portal carries the same five identifiers.
   They are keyed once on the provision (or the additional-material
   entry) and inherited by collection, handover, transfer, receipt,
   verification, repair, issue, return, scrap and audit records, so
   one case can be traced end to end on any of them.
   ============================================================ */
const REF_FIELDS=[
 {k:'uidNo', label:'UID number',          ph:'PRO2220901', hint:'Unique ID printed on the buyback PO'},
 {k:'siteId',label:'Site ID',             ph:'UP6065',     hint:'Customer site master code'},
 {k:'atmId', label:'ATM ID',              ph:'S1BKN0142',  hint:'Terminal ID, where applicable'},
 {k:'caseNo',label:'Case / call number',  ph:'0006363',    hint:'Service call reference'},
 {k:'ticket',label:'Ticket number',       ph:'TKT-55120',  hint:'Helpdesk ticket reference'}];
const REF_SHORT={uidNo:'UID',siteId:'Site ID',atmId:'ATM ID',caseNo:'Case no',ticket:'Ticket'};
/* tolerant read — older records used atm / call / site_id */
const refOf=o=>({uidNo :(o&&(o.uidNo ||o.uid   ))||'',
                 siteId:(o&&(o.siteId||o.site_id))||'',
                 atmId :(o&&(o.atmId ||o.atm   ))||'',
                 caseNo:(o&&(o.caseNo||o.call  ))||'',
                 ticket:(o&& o.ticket)||''});
const refAny=o=>{const r=refOf(o);return REF_FIELDS.some(f=>r[f.k]&&r[f.k]!=='\u2014');};
/* copy the five identifiers onto a downstream record */
function refInherit(target,source){const r=refOf(source);REF_FIELDS.forEach(f=>{if(r[f.k])target[f.k]=r[f.k];});
  /* the branch the material was collected at, kept through every hop so HO TRCE
     can send a repaired unit back to the team it came from */
  const ob=source&&(source.originBranch||source.fromBranch||source.branch);
  if(ob&&ob!=='Head Office'&&!target.originBranch) target.originBranch=ob;
  return target;}
const homeOf=o=>(o&&(o.originBranch||(o.branch!=='Head Office'?o.branch:'')))||'';
/* the identical capture grid, wherever identifiers are keyed */
function refForm(o,pfx,note){
  const r=refOf(o||{}),p=pfx||'rf_';
  const one=f=>`<div class="fg"><label class="f">${f.label}</label>
    <input class="inp mono" id="${p}${f.k}" value="${esc(r[f.k]||'')}" placeholder="${f.ph}">
    <div class="fieldhint">${f.hint}</div></div>`;
  return `<div class="grid g3">${REF_FIELDS.slice(0,3).map(one).join('')}</div>
    <div class="grid g2">${REF_FIELDS.slice(3).map(one).join('')}</div>`+
    (note===false?'':`<div class="fieldhint" style="margin:-6px 0 4px">These five identifiers are carried onto every
      transaction raised from this record \u2014 collection, handover, transfer, receipt, verification, repair, issue,
      return, scrap and audit.</div>`);
}
const refRead=pfx=>{const o={},p=pfx||'rf_';REF_FIELDS.forEach(f=>o[f.k]=val(p+f.k).trim());return o;};
/* compact display used on every detail header */
function refChips(o,opts){
  const r=refOf(o||{}),s=opts||{};
  const keys=s.keys||REF_FIELDS.map(f=>f.k);
  const list=REF_FIELDS.filter(f=>keys.indexOf(f.k)>=0).filter(f=>s.all!==false||r[f.k]);
  if(!list.length) return '';
  return `<div class="refrow">${list.map(f=>r[f.k]&&r[f.k]!=='\u2014'
    ? `<span class="refchip on"><i>${REF_SHORT[f.k]}</i>${esc(r[f.k])}</span>`
    : `<span class="refchip off"><i>${REF_SHORT[f.k]}</i>\u2014</span>`).join('')}</div>`;
}
/* one-line form for tables and log lines */
const refLine=o=>{const r=refOf(o||{});
  return REF_FIELDS.map(f=>r[f.k]&&r[f.k]!=='\u2014'?REF_SHORT[f.k]+' '+r[f.k]:null).filter(Boolean).join(' \u00b7 ');};
const refCell=o=>{const t=refLine(o);return t?`<small class="mono">${esc(t)}</small>`:'';};
const refBar=(o,label)=>refAny(o)?`<div class="refbar"><b>${label||'Reference'}</b>${refChips(o)}</div>`:'';
/* a transfer or repair batch may span several cases: show what is common,
   and say how many distinct values the rest holds */
function refRoll(list){const o={};REF_FIELDS.forEach(f=>{
  const vs=[...new Set((list||[]).map(l=>(l||{})[f.k]).filter(x=>x&&x!=='\u2014'))];
  o[f.k]=vs.length===1?vs[0]:'';o['_n_'+f.k]=vs.length;});return o;}
function refRollChips(list){const r=refRoll(list);
  return `<div class="refrow">${REF_FIELDS.map(f=>{const n=r['_n_'+f.k];
    return r[f.k]?`<span class="refchip on"><i>${REF_SHORT[f.k]}</i>${esc(r[f.k])}</span>`
     :n>1?`<span class="refchip"><i>${REF_SHORT[f.k]}</i>${n} values</span>`
     :`<span class="refchip off"><i>${REF_SHORT[f.k]}</i>\u2014</span>`;}).join('')}</div>`;}
/* chips are for detail headers; inside a table a dense label/value stack keeps
   the other columns readable */
function refMini(o,flow){const r=refOf(o||{});
  const rows=REF_FIELDS.filter(f=>r[f.k]&&r[f.k]!=='\u2014');
  if(!rows.length) return '<small style="color:var(--muted)">\u2014</small>';
  return `<div class="refmini${flow?' flow':''}">${rows.map(f=>
    `<span><i>${REF_SHORT[f.k]}</i><b>${esc(r[f.k])}</b></span>`).join('')}</div>`;}
const refCsvHead=['UID number','Site ID','ATM ID','Case / call no','Ticket no'];
const refCsvRow=o=>{const r=refOf(o||{});return [r.uidNo,r.siteId,r.atmId,r.caseNo,r.ticket];};

/* what a branch can record at collection time — these map one to one onto the
   TRCE buckets, so the segregation step inherits the split instead of guessing */
const COLLECT_CONDS=[
 {k:'Working',     bucket:'Reusable', hint:'Serviceable as received'},
 {k:'Need Repair', bucket:'Faulty',   hint:'Repairable at TRCE'},
 {k:'Scrap',       bucket:'Scrap',    hint:'Beyond economic repair'},
 {k:'Need to Check with TRCE', bucket:'Unsegregated',
  hint:'Branch cannot judge it — TRCE to assess on receipt'}];
const CHECK_COND='Need to Check with TRCE';
const BUCKET_OF=c=>({'Working':'Reusable','Need Repair':'Faulty','Repairable':'Faulty',
 'Damaged':'Faulty','Scrap':'Scrap','Need to Check with TRCE':'Unsegregated'})[c]||'Unsegregated';
/* Reusable and scrap need no technical opinion, so they go straight into the
   branch's own stock. Faulty and unsegregated must be seen by a TRCE, so they
   wait in branch collection until the branch raises a handover transfer. */
const LAND_AT=b=>b==='Reusable'?{locType:'BranchService',bucket:'Service'}
  :b==='Scrap'?{locType:'BranchScrapStore',bucket:'Scrap'}
  :{locType:'BranchCollection',bucket:b};
const NEEDS_TRCE=b=>['Faulty','Unsegregated'].includes(b);
const COURIERS=['Bluedart','Delhivery','Royale Express','VRL','Gati','Own vehicle'];
/* a movement inside one branch never touches a courier agency, so the mode of
   despatch list changes with the destination and a docket is not demanded */
const INTERNAL_MODES=['Branch Transfer','Hand delivery','Own vehicle'];
const VENDOR_MODES=['Vendor pickup','Own vehicle'].concat(COURIERS.filter(c=>c!=='Own vehicle'));
function despatchModes(from,to,toLoc){
  if(toLoc==='Disposed') return VENDOR_MODES;
  if(from&&to&&from===to) return INTERNAL_MODES;
  return COURIERS;
}
const needsDocket=m=>!['Branch Transfer','Hand delivery','Own vehicle','Vendor pickup'].includes(m);
/* central bench at HO — a faulty lot can be split across several of them */

const CENTRAL_ENGINEERS=['HO Bench 1','HO Bench 2','HO Bench 3','HO Bench 4','HO Bench 5'];
const SCRAP_VENDORS=['Sharma Traders','Ecoreco Recycling','Attero','Greentek Reman','Local vendor'];

/* ---------------- USERS (demo) ---------------- */
/* Placeholders, not people. Real names, employee IDs and addresses are never
   written into this file: the branch imports its own user sheet, and in the
   online build the list comes from the BB_Masters SharePoint list. The domain
   below is reserved by RFC 2606 and cannot resolve or receive mail. */
const USERS=[
 {id:'DEMO-PH1', name:'Demo Project Head',role:'ProjectHead',branch:'Head Office'},
 {id:'DEMO-PM1', name:'Demo Project Team 1',role:'Project',branch:'Head Office',reportsTo:'DEMO-PH1'},
 {id:'DEMO-PM2', name:'Demo Project Team 2',role:'Project',branch:'Head Office',reportsTo:'DEMO-PH1'},
 {id:'DEMO-PM3', name:'Demo Project Team 3',role:'Project',branch:'Head Office',reportsTo:'DEMO-PH1'},
 {id:'DEMO-PM4', name:'Demo Project Team 4',role:'Project',branch:'Head Office',reportsTo:'DEMO-PH1'},
 {id:'DEMO-BR1', name:'Demo Branch Team 1',role:'Branch',branch:'KN-Bangalore'},
 {id:'DEMO-BR2', name:'Demo Branch Team 2',role:'Branch',branch:'UP-Lucknow'},
 {id:'DEMO-BR3', name:'Demo Branch Team 3',role:'Branch',branch:'MH-Mumbai'},
 {id:'DEMO-TR1', name:'Demo Branch TRCE 1',role:'BranchTRCE',branch:'KN-Bangalore'},
 {id:'DEMO-TR2', name:'Demo Branch TRCE 2',role:'BranchTRCE',branch:'UP-Lucknow'},
 {id:'DEMO-TR3', name:'Demo Branch TRCE 3',role:'BranchTRCE',branch:'MH-Mumbai'},
 {id:'DEMO-HT1', name:'Demo HO TRCE',role:'HOTRCE',branch:'Head Office'},
 {id:'DEMO-AU1', name:'Demo Finance Audit',role:'Audit',branch:'Head Office'},
 {id:'DEMO-AD1', name:'Demo Administrator',role:'Admin',branch:'Head Office'}
].map(u=>Object.assign(u,{email:u.id.toLowerCase()+'@example.invalid',
  region:REGION[u.branch]||'West',active:true}));
/* The demo sign-in checks one shared password, held here and never on a user
   record, so there is nothing password-shaped to synchronise or leak. The
   online build authenticates against Microsoft 365 and ignores this. */
const DEMO_PWD='Prostarm@123';
const ROLE_LABEL={ProjectHead:'Project head',Project:'Project team',Branch:'Branch team',BranchTRCE:'Branch TRCE',
 HOTRCE:'HO TRCE',Audit:'HO Finance Audit',Admin:'Administrator'};
/* the demo accounts, kept aside so they can always be restored */
const DEMO_USERS=USERS.map(u=>Object.assign({},u));
const ROLE_OF_LABEL=Object.fromEntries(Object.entries(ROLE_LABEL).map(([k,v])=>[v.toLowerCase(),k]));
/* USERS is replaced in place: everything else in the file holds this array */
function setUsers(list){ USERS.splice(0,USERS.length,...list.map(u=>Object.assign({},u))); }
const USER_COLS=['Employee ID','Full Name','Email','Role','Branch','Region',
 'Reports To (Emp ID)','Active'];
const USER_BRANCHES=BRANCHES.concat(['Head Office']);
/* Every project team member reports to a project head; the head sees the whole
   team's provisions and nothing else. */
const teamOf=headId=>USERS.filter(u=>u.reportsTo===headId).map(u=>u.id);
const headOf=pmId=>{const u=USERS.find(x=>x.id===pmId);return u?u.reportsTo:null;};

/* ---------------- STATUS MODELS ---------------- */
const PROV_STAGES=['Draft','Submitted','Action Required','Partially Collected','Fully Collected','Closed'];
const PROV_STAGE={'Draft':0,'Submitted':1,'Action Required':2,'Partially Collected':3,'Fully Collected':4,'Closed':5};
const TRF_STAGES=['Draft','Pending Dispatch','Dispatched','In Transit','Received','Closed'];
/* receiving a note settles it: the count, the damage split and the stock all
   happen in one step, and the note closes in the same breath */
const TRF_STAGE={'Draft':0,'Pending Dispatch':1,'Dispatched':2,'In Transit':3,'Received':4,
 'Accepted':5,'Rejected':5,'Short Received':5,'Damaged':5,'Closed':5};
/* a unit that failed testing is settled off the ticket too: it has gone back
   into faulty stock, and a fresh ticket covers the next attempt */
const repDone=r=>(r.repairedQty||0)+(r.scrapQty||0)+(r.hoQty||0)+(r.failedQty||0);
/* the verdict follows the quantities rather than being typed beside them */
const testOf=r=>{const p=r.repairedQty||0,f=(r.failedQty||0)+(r.scrapQty||0);
  return p&&f?'Partial':p?'Pass':f?'Fail':(r.test||'');};
const REP_STAGES=['Awaiting Repair','Under Repair','Testing Done','Repaired','Closed'];
const REP_STAGE={'Awaiting Repair':0,'Under Repair':1,'Testing Done':2,'Repaired':3,'Closed':4};
const SCRAP_STAGES=['Scrap Available','Pickup Requested','Vendor Pickup','Vendor Accepted','Finance Verified','Closed'];
const TAGC={'Draft':'t-grey','Submitted':'t-blue','Action Required':'t-amber','Partially Collected':'t-amber',
 'Fully Collected':'t-blue','Closed':'t-teal','Pending Dispatch':'t-amber','Dispatched':'t-blue','In Transit':'t-amber',
 'Received':'t-blue','Accepted':'t-teal','Rejected':'t-red','Short Received':'t-red',
 'Over Received':'t-amber','Faulty':'t-amber','Awaiting Repair':'t-amber','Under Repair':'t-blue','Testing Done':'t-blue','Repaired':'t-teal',
 'Not repairable at branch':'t-red',
 'Reusable':'t-teal','Scrap Available':'t-red','Pickup Requested':'t-amber','Vendor Pickup':'t-blue',
 'Vendor Accepted':'t-blue','Finance Verified':'t-teal','Approved':'t-teal','Variance Found':'t-amber',
 'Investigation Required':'t-red','Pending':'t-amber','Available':'t-teal','Pending Handover':'t-amber',
 'Working':'t-teal','Need Repair':'t-amber','Repairable':'t-amber','Damaged':'t-red','Scrap':'t-red',
 'Need to Check with TRCE':'t-blue','Unsegregated':'t-blue',
 'Handed Over To TRCE':'t-blue','Issued':'t-teal','Paid':'t-teal','Unpaid':'t-amber'};
const BUCKET_CLS={Unsegregated:'cls-unseg',Scrap:'cls-scrap',Faulty:'cls-faulty',Reusable:'cls-reuse',Repaired:'cls-reuse',
 Service:'cls-service',Collection:'cls-unseg'};
/* locations a stock row can sit in */
const LOC={BranchCollection:'Branch collection',BranchTRCE:'Branch TRCE',HOTRCE:'HO TRCE',
 BranchService:'Branch service stock',BranchScrapStore:'Branch scrap stock',Transit:'In transit',Disposed:'Disposed'};
const TRANSFER_TYPES=[
 {k:'B2T', label:'Branch → TRCE for checking', from:'BranchCollection', to:'BranchTRCE', bucket:'keep'},
 {k:'T2S', label:'Branch TRCE → Branch service stock', from:'BranchTRCE', to:'BranchService', bucket:'Service'},
 {k:'T2B', label:'Branch TRCE → Branch scrap stock',   from:'BranchTRCE', to:'BranchScrapStore', bucket:'Scrap'},
 {k:'T2T', label:'Branch TRCE → Another TRCE', from:'BranchTRCE',      to:'BranchTRCE',    bucket:'keep'},
 {k:'T2H', label:'Branch TRCE → HO TRCE',      from:'BranchTRCE',      to:'HOTRCE',        bucket:'keep'},
 {k:'H2T', label:'HO TRCE → Branch TRCE',      from:'HOTRCE',          to:'BranchTRCE',    bucket:'keep'},
 {k:'H2B', label:'HO TRCE → Branch team inventory', from:'HOTRCE',      to:'BranchService', bucket:'Service'},
 {k:'H2S', label:'HO TRCE → HO service stock',    from:'HOTRCE',          to:'BranchService', bucket:'Service'},
 {k:'B2B', label:'Branch → Branch',            from:'BranchService',   to:'BranchService', bucket:'Service'},
 {k:'T2V', label:'TRCE → Scrap vendor',        from:'BranchTRCE',      to:'Disposed',      bucket:'Scrap'}
];
const TTYPE=k=>TRANSFER_TYPES.find(t=>t.k===k)||TRANSFER_TYPES[0];
