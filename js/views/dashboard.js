/* Dashboard
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   DASHBOARD
   ============================================================ */
const CAN=p=>!!(PAGES[p]&&PAGES[p].roles.includes(ME.role));
const PROV_PAGE=()=>CAN('prov')?"goTo('prov')":CAN('collect')?"goTo('collect')":"goTo('track')";
const TRCE_PAGE=b=>CAN('trce')?`goTo('trce','trce','${b}')`:CAN('hotrce')?`goTo('hotrce','trce','${b}')`:'';
/* ------------------------------------------------------------------
   DASHBOARD — one per role.
   Each role sees its own stretch of the chain: what is waiting on it,
   what it holds, and how its part is performing. Every tile opens the
   screen behind the number.
   ------------------------------------------------------------------ */
const kRow=(...c)=>`<div class="kpis">${c.filter(Boolean).join('')}</div>`;
const kGap='<div style="height:14px"></div>';
const dashHead=(title,sub)=>`<div class="dashhead"><div><h2>${title}</h2><p>${sub}</p></div>
  <div class="dashwhen">${fmtD(today())}</div></div>`;
/* the one line every role opens with: what is sitting with me right now */
function myQueueStrip(){
  const q=needsMyAction();
  const by={}; q.forEach(x=>by[x.kind]=(by[x.kind]||0)+1);
  return `<button class="queuestrip ${q.length?'live':'clear'}" onclick="goTo('track')">
    <div class="qs-n">${q.length}</div>
    <div class="qs-t"><b>${q.length?'waiting on you':'nothing waiting on you'}</b>
      <small>${q.length?Object.entries(by).map(([k,v])=>v+' '+k.toLowerCase()+(v>1?'s':'')).join(' · ')
        :'Every open record is sitting with somebody else'}</small></div>
    <div class="qs-go">Open request tracking ›</div></button>`;
}
/* ---------------- shared data helpers ---------------- */
/* always the last six calendar months, zeros included — a trend with one
   month of data is still a trend, and an empty panel tells nobody anything */
const dMonths=(obj,n)=>{const k=n||6,out=[],D=new Date();
  for(let i=k-1;i>=0;i--){const dt=new Date(D.getFullYear(),D.getMonth()-i,1);
    const key=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0');
    out.push({k:key.slice(5)+'/'+key.slice(2,4),v:obj[key]||0});}
  return out;};
function dCollTrend(provs){const m={};provs.forEach(p=>p.items.forEach(i=>(i.collected||[]).forEach(c=>{
  if(c.draft)return;const k=(c.date||'').slice(0,7);if(k)m[k]=(m[k]||0)+ +c.qty;})));return dMonths(m);}
function dAgeing(rows){const b=[0,0,0,0];rows.forEach(s=>{const a=days(s.createdAt);b[a<=30?0:a<=60?1:a<=90?2:3]+=s.qty;});return b;}
const dAgePanel=b=>panel('Inventory ageing','Units by age since collection',
  '<div class="pad"><table><tbody>'+['0–30 days','31–60 days','61–90 days','Above 90 days']
   .map((l,i)=>`<tr><td>${l}</td><td class="num"><b>${N(b[i])}</b></td>
    <td style="width:45%"><div class="bar"><i style="width:${Math.max(...b)?b[i]/Math.max(...b)*100:0}%;background:${
      ['var(--teal)','var(--sky)','var(--amber)','var(--red)'][i]}"></i></div></td></tr>`).join('')+'</tbody></table></div>');
const dCatPanel=rows=>{const m={};rows.forEach(s=>m[s.cat]=(m[s.cat]||0)+s.qty);
  return panel('By material category','Units on hand','<div class="pad">'+donut(Object.entries(m).map(([k,v])=>({k,v})))+'</div>');};
const dBranchPanel=(rows,title)=>{const m={};rows.forEach(s=>m[s.branch]=(m[s.branch]||0)+s.qty);
  return panel(title||'By branch','Units on hand, every bucket','<div class="pad">'+
    barChart(Object.entries(m).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v))+'</div>');};

/* ------------------------------------------------------------------
   REGION AND BRANCH INVENTORY TRACKING

   One function answers "where is everything, and whose patch is it in?".
   Stock is rolled up region -> branch -> bucket, with the two things that
   are not sitting in a bucket at all -- material on the road, and material
   out at a customer site -- carried in the same row, because a regional
   manager who cannot see those two has not seen the inventory.
   ------------------------------------------------------------------ */
const INV_COLS=[
  {k:'collection',label:'Awaiting TRCE',cls:'k-amber',hint:'Collected, not yet handed over'},
  {k:'bench',     label:'On a bench',   cls:'k-sky',  hint:'Faulty or unsegregated at a TRCE — work in progress'},
  {k:'reusable',  label:'Reusable',     cls:'k-teal', hint:'Repaired or serviceable at a TRCE — ready to deploy'},
  {k:'service',   label:'Service stock',cls:'k-teal', hint:'Ready to issue to a site'},
  {k:'scrap',     label:'Scrap',        cls:'k-red',  hint:'Awaiting disposal'},
  {k:'transit',   label:'In transit',   cls:'k-amber',hint:'Dispatched, not yet received'},
  {k:'site',      label:'Out at site',  cls:'k-sky',  hint:'Issued, not yet returned'}
];

/* the empty shape, so every row has every column whether or not it has stock */
const invZero=()=>({collection:0,bench:0,reusable:0,service:0,scrap:0,transit:0,site:0,total:0,lines:0});

function invBucketOf(s){
  /* scrap is scrap wherever it stands — branch store, bench or collection */
  if(s.locType==='BranchScrapStore'||s.bucket==='Scrap') return 'scrap';
  if(s.locType==='BranchService') return 'service';
  if(s.locType==='BranchTRCE'||s.locType==='HOTRCE')
    /* finished work is ready to deploy; everything else is still work */
    return ['Reusable','Repaired','Service'].includes(s.bucket)?'reusable':'bench';
  return 'collection';
}

/* rows: stock lines. opt.only: a set of branches to keep. opt.srcRefs: a set of
   source references, so a project head sees only the material their team's
   provisions brought in. */
function invRollup(opt){
  opt=opt||{};
  const keep=s=>{
    if(s.locType==='Disposed') return false;
    if(opt.only&&!opt.only.has(s.branch)) return false;
    if(opt.srcRefs&&!opt.srcRefs.has(s.srcRef)) return false;
    if(opt.stockKeep&&!opt.stockKeep(s)) return false;
    return true;
  };
  const byBranch={};
  const at=b=>{ if(!byBranch[b]) byBranch[b]=Object.assign(invZero(),{branch:b,region:REGION[b]||'—'});
    return byBranch[b]; };

  DB.stock.filter(keep).forEach(s=>{
    const r=at(s.branch), k=invBucketOf(s);
    r[k]+=s.qty; r.total+=s.qty; r.lines++;
  });

  /* on the road: counted against the branch it is going to, which is where a
     manager will be looking for it */
  DB.transfers.filter(t=>['Dispatched','In Transit'].includes(t.status)).forEach(t=>{
    const b=t.toBranch||t.fromBranch;
    if(opt.only&&!opt.only.has(b)) return;
    const q=t.lines.reduce((a,l)=>a+ +(l.qtySent||0),0);
    if(opt.srcRefs&&!t.lines.some(l=>opt.srcRefs.has(l.provRef))) return;
    const r=at(b); r.transit+=q; r.total+=q;
  });

  /* out at a customer site against an issue that has not fully come back */
  DB.issues.forEach(i=>{
    if(opt.only&&!opt.only.has(i.branch)) return;
    if(opt.srcRefs&&!opt.srcRefs.has(i.provRef)) return;
    const q=pendQty(i); if(!q) return;
    const r=at(i.branch); r.site+=q; r.total+=q;
  });

  /* every branch in the master appears, so an empty branch reads as empty
     rather than as missing */
  (opt.only?[...opt.only]:BRANCHES.concat(['Head Office'])).forEach(b=>{ if(!byBranch[b]) at(b); });

  const rows=Object.values(byBranch);
  const regions={};
  rows.forEach(r=>{
    const g=regions[r.region]=regions[r.region]||Object.assign(invZero(),{region:r.region,branches:[]});
    g.branches.push(r);
    INV_COLS.forEach(c=>g[c.k]+=r[c.k]); g.total+=r.total; g.lines+=r.lines;
  });
  const grand=invZero();
  rows.forEach(r=>{ INV_COLS.forEach(c=>grand[c.k]+=r[c.k]); grand.total+=r.total; grand.lines+=r.lines; });
  const order=['North','South','East','West'];
  return {rows,grand,
    regions:Object.values(regions).sort((a,b)=>{
      const ia=order.indexOf(a.region), ib=order.indexOf(b.region);
      return (ia<0?99:ia)-(ib<0?99:ib);})};
}

/* a cell that is zero should recede, and one that carries stock should be
   clickable through to the report that explains it */
const INV_REP={collection:'trce',bench:'trce',reusable:'reuse',service:'stock',
  scrap:'scrap',transit:'ibt',site:'ret'};
/* only offer a destination this role can actually open */
function invNav(k){
  const r=INV_REP[k];
  if(r&&CAN('reports')&&myReports().some(x=>x[0]===r)) return "goTo('reports','rep','"+r+"')";
  if(k==='transit'&&CAN('transfers')) return "goTo('transfers')";
  if(k==='site'&&CAN('returns')) return "goTo('returns')";
  return '';
}
/* a destination that exists for this role, or the first one that does */
const navOr=(...opts)=>{
  for(const o of opts){
    if(!o) continue;
    const m=/goTo\('([^']+)'/.exec(o);
    if(!m) return o;
    const pg=m[1];
    if(!PAGES[pg]||!PAGES[pg].roles.includes(ME.role)) continue;
    const r=/rep','([^']+)'/.exec(o);
    if(r&&!myReports().some(x=>x[0]===r[1])) continue;
    return o;
  }
  return '';
};
const invCell=(v,k)=>{
  if(!v) return `<td class="num invzero">–</td>`;
  const nav=invNav(k);
  return nav?`<td class="num invcell" onclick="${nav}" title="Open the report">${N(v)}</td>`
            :`<td class="num">${N(v)}</td>`;
};

function invMatrix(title,sub,data,opt){
  opt=opt||{};
  const {regions,grand}=data;
  const head=`<tr><th>Region / branch</th>${INV_COLS.map(c=>
      `<th class="num" title="${esc(c.hint)}">${c.label}</th>`).join('')}<th class="num">Total</th><th>Share</th></tr>`;
  const bar=v=>`<div class="bar" style="min-width:70px"><i style="width:${grand.total?(v/grand.total*100).toFixed(1):0}%"></i></div>`;
  const body=regions.map(g=>{
    const open=opt.collapse===false||g.total>0;
    return `<tr class="invregion ${open?'':'muted'}">
       <td><b>${esc(g.region)}</b><small>${g.branches.length} branch${g.branches.length>1?'es':''}</small></td>
       ${INV_COLS.map(c=>invCell(g[c.k],c.k)).join('')}
       <td class="num"><b>${N(g.total)}</b></td><td>${bar(g.total)}</td></tr>`
     + g.branches.slice().sort((a,b)=>b.total-a.total).map(r=>`<tr class="sub">
       <td style="padding-left:22px">${esc(r.branch)}${r.branch==='Head Office'?'<small>central</small>':''}</td>
       ${INV_COLS.map(c=>invCell(r[c.k],c.k)).join('')}
       <td class="num">${N(r.total)}</td><td>${bar(r.total)}</td></tr>`).join('');
  }).join('');
  const foot=`<tr><th>All regions</th>${INV_COLS.map(c=>
      `<th class="num">${N(grand[c.k])}</th>`).join('')}<th class="num">${N(grand.total)}</th><th></th></tr>`;
  return panel(title,sub,
    grand.total
      ? `<div class="tbl-scroll" id="invmx"><table class="invmatrix"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>`
      : `<div class="pad">${emptyBox('No inventory yet','Nothing has been collected into any branch.')}</div>`);
}

/* the regional roll-up, as a stacked bar per region */
function invRegionPanel(data,title){
  const {regions,grand}=data;
  const COLORS={collection:'var(--amber)',bench:'var(--sky)',reusable:'var(--teal)',
    service:'#2a9d6e',scrap:'var(--red)',transit:'#c77700',site:'#5b8def'};
  if(!grand.total) return panel(title||'By region','Units on hand',
    `<div class="pad">${emptyBox('Nothing to show','No inventory in any region yet.')}</div>`);
  const max=Math.max(...regions.map(r=>r.total),1);
  return panel(title||'By region','Every bucket, stacked',
   '<div class="pad"><table class="regtbl"><tbody>'+
   regions.map(g=>`<tr><td style="white-space:nowrap"><b>${esc(g.region)}</b></td>
     <td class="num" style="width:62px"><b>${N(g.total)}</b></td>
     <td><div class="stack" style="width:${(g.total/max*100).toFixed(1)}%">
       ${INV_COLS.filter(c=>g[c.k]).map(c=>`<i style="width:${(g[c.k]/g.total*100).toFixed(2)}%;background:${COLORS[c.k]}"
          title="${c.label}: ${N(g[c.k])}"></i>`).join('')}</div></td></tr>`).join('')+
   '</tbody></table>'+
   '<div class="leg">'+INV_COLS.filter(c=>grand[c.k]).map(c=>
     `<span><i style="background:${COLORS[c.k]}"></i>${c.label} · ${N(grand[c.k])}</span>`).join('')+'</div></div>');
}

/* where a region is carrying the most risk: ageing and stuck movement */
function invRiskPanel(data){
  const {rows}=data;
  const stuck=DB.transfers.filter(t=>['Dispatched','In Transit'].includes(t.status)&&days(t.dispatch&&t.dispatch.date)>7);
  const old=DB.stock.filter(s=>s.locType!=='Disposed'&&days(s.createdAt)>90);
  const oldBy={}; old.forEach(s=>oldBy[s.branch]=(oldBy[s.branch]||0)+s.qty);
  const over=DB.issues.filter(i=>retStatus(i)==='Overdue');
  const SEE="(document.getElementById('invmx')||{scrollIntoView(){}}).scrollIntoView({behavior:'smooth',block:'start'})";
  const nav=(k,fallback)=>invNav(k)||fallback||SEE;
  const items=[
    {k:'Stock older than 90 days',v:sumQty(old),
     s:Object.keys(oldBy).length?Object.entries(oldBy).sort((a,b)=>b[1]-a[1])[0][0]+' worst':'none',
     c:'var(--red)',nav:CAN('reports')&&myReports().some(x=>x[0]==='age')?"goTo('reports','rep','age')":SEE},
    {k:'Notes in transit over a week',v:stuck.length,
     s:stuck.length?N(sumQty(stuck.flatMap(t=>t.lines.map(l=>({qty:l.qtySent})))))+' units on the road':'none',
     c:'var(--amber)',nav:nav('transit')},
    {k:'Returns past their date',v:over.length,
     s:over.length?N(over.reduce((a,i)=>a+pendQty(i),0))+' units still at site':'none',
     c:'var(--amber)',nav:nav('site')},
    {k:'Branches holding nothing',v:rows.filter(r=>!r.total).length,
     s:'No inventory recorded',c:'var(--muted)',nav:nav('service')}
  ];
  const max=Math.max(...items.map(i=>i.v),1);
  return panel('Where the risk is','Across every region',
   '<div class="pad"><table class="regtbl"><tbody>'+items.map(i=>
     `<tr class="riskrow" onclick="${i.nav}"><td><b>${i.k}</b><small>${esc(i.s)}</small></td>
      <td class="num" style="width:64px"><b style="color:${i.c}">${N(i.v)}</b></td>
      <td><div class="bar"><i style="width:${(i.v/max*100).toFixed(1)}%;background:${i.c}"></i></div></td></tr>`).join('')+
   '</tbody></table></div>');
}


/* =====================================================================
   2.0.9 — ANALYTICS DASHBOARD
   One layout for every role, laid out like the AMC Opportunity dashboard: global filters, a navy summary
   strip, then categorised widget sections — Provision & collection · Inventory, handover & TRCE ·
   Re-issue & returns · Scrap & finance closure — each with its KPI cards, chart cards and detail table.
   Every figure is scoped to what the signed-in role may see, then narrowed by the filters.
   Charts: Chart.js 4.4.1 (js/vendor/chart.umd.js). Clicking a branch or region bar filters to it.
   ===================================================================== */
const DFIL_KEYS=['region','branch','customer','cat','make'];
let DFIL={fy:'',from:'',to:'',region:[],branch:[],customer:[],cat:[],make:[]};
let DFIL_E=JSON.parse(JSON.stringify(DFIL));          // what the filter panel shows before Apply
let DCHARTS=[];
const DPAL=['#257de0','#f47230','#00b894','#f2a600','#ee7fac','#008a17','#6a4ce2','#ec4647','#0ea5e0','#8392a8'];
const DB_COL={collection:'#e8890c',bench:'#0ea5e0',reusable:'#0e8a78',service:'#1b873f',scrap:'#c62828',transit:'#b26a00',site:'#5b8def'};
const fyOf=d=>{ if(!d) return ''; const y=+String(d).slice(0,4), m=+String(d).slice(5,7); const s=m>=4?y:y-1; return 'FY '+s+'-'+String(s+1).slice(2); };
const monthKey=d=>String(d||'').slice(0,7);
const monthLb=k=>{ const [y,m]=k.split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m-1]+' '+y.slice(2); };

/* ---------- scope + filters ---------- */
const HO_ROLES=['Admin','Audit','HOTRCE'];
function dScope(){
  const r=ME.role, br=b=>HO_ROLES.includes(r)||['Project','ProjectHead'].includes(r)||b===ME.branch;
  const provs=DB.provisions.filter(p=>!p.issueRef&&(['Project','ProjectHead'].includes(r)?scopeProv(p):br(p.branch)));
  const mine=['Project','ProjectHead'].includes(r)?new Set(provs.map(p=>p.id)):null;
  /* material keeps its provision's reference identifiers through every transfer, so a project sees it wherever it moves */
  const myUid=mine?new Set(provs.map(p=>p.uidNo).filter(Boolean)):null;
  const ours=s=>mine.has(s.srcRef)||mine.has(s.provRef)||(!!s.uidNo&&myUid.has(s.uidNo)&&s.srcKind!=='Additional');
  return {
    provs, mine,
    stock:DB.stock.filter(s=>s.locType!=='Disposed'&&(mine?ours(s):br(s.branch))),
    issues:['Project','ProjectHead'].includes(r)?[]:DB.issues.filter(i=>br(i.branch)),
    scraps:['Project','ProjectHead'].includes(r)?[]:DB.scraps.filter(x=>br(x.branch)),
    repairs:(DB.repairs||[]).filter(x=>mine?mine.has(x.provRef)||(!!x.uidNo&&myUid.has(x.uidNo)):br(x.branch)),
    transfers:DB.transfers.filter(t=>mine?(t.lines||[]).some(l=>mine.has(l.provRef))||(t.provRefs||[]).some(x=>mine.has(x)):br(t.fromBranch)||br(t.toBranch)),
    additional:['Project','ProjectHead'].includes(r)?[]:DB.additional.filter(a=>br(a.branch))
  };
}
const dIn=(d)=>{ const F=DFIL; d=String(d||'').slice(0,10);
  if(F.fy&&fyOf(d)!==F.fy) return false; if(F.from&&d&&d<F.from) return false; if(F.to&&d&&d>F.to) return false; return true; };
const dBr=b=>(!DFIL.region.length||DFIL.region.includes(REGION[b]||'Head Office'))&&(!DFIL.branch.length||DFIL.branch.includes(b));
const dMat=x=>(!DFIL.cat.length||DFIL.cat.includes(x.cat))&&(!DFIL.make.length||DFIL.make.includes(x.make));
const dCust=c=>!DFIL.customer.length||DFIL.customer.includes(c);
const dMatOn=()=>DFIL.cat.length||DFIL.make.length;
function dData(){
  const S=dScope();
  const provs=S.provs.filter(p=>dBr(p.branch)&&dCust(p.customer)&&dIn(p.provDate)&&(!dMatOn()||p.items.some(dMat)));
  const items=p=>p.items.filter(i=>!dMatOn()||dMat(i));
  const stock=S.stock.filter(s=>dBr(s.branch)&&dMat(s)&&(!DFIL.customer.length||dCust(s.customer))&&dIn(s.createdAt));
  const issues=S.issues.filter(i=>dBr(i.branch)&&dCust(i.customer)&&dIn(i.date)&&(!dMatOn()||i.lines.some(l=>dMat(l.src||l))));
  const scraps=S.scraps.filter(x=>dBr(x.branch)&&dIn(x.raisedAt||x.pickupDate));
  const repairs=S.repairs.filter(x=>dBr(x.branch)&&dIn(x.date||x.createdAt||x.openedAt));
  const transfers=S.transfers.filter(t=>dBr(t.toBranch||t.fromBranch)&&dIn((t.dispatch||{}).date||t.date||t.createdAt));
  const additional=S.additional.filter(a=>dBr(a.branch)&&dCust(a.customer)&&dIn(a.date));
  return {S,provs,items,stock,issues,scraps,repairs,transfers,additional};
}
/* the option lists, from the scoped data */
function dOptions(){
  const S=dScope(), uniq=a=>[...new Set(a.filter(Boolean))].sort();
  const brs=uniq(S.provs.map(p=>p.branch).concat(S.stock.map(s=>s.branch),S.issues.map(i=>i.branch)));
  return {
    fy:uniq(S.provs.map(p=>fyOf(p.provDate)).concat(S.stock.map(s=>fyOf(s.createdAt)))).reverse(),
    region:uniq(brs.map(b=>REGION[b]||'Head Office')), branch:brs,
    customer:uniq(S.provs.map(p=>p.customer).concat(S.issues.map(i=>i.customer),S.additional.map(a=>a.customer))),
    cat:uniq(S.provs.flatMap(p=>p.items.map(i=>i.cat)).concat(S.stock.map(s=>s.cat))),
    make:uniq(S.provs.flatMap(p=>p.items.map(i=>i.make)).concat(S.stock.map(s=>s.make)))
  };
}

/* ---------- filter panel (multi-select like the AMC dashboard) ---------- */
const DFIL_LB={region:'Region',branch:'Branch',customer:'Customer',cat:'Material category',make:'Make'};
function msLabel(k){ const v=DFIL_E[k]; return !v.length?'All':v.length===1?v[0]:v.length+' selected'; }
function msHTML(k,opts){
  return `<div class="fctl"><span>${DFIL_LB[k]}</span><div class="ms" id="ms_${k}">
    <button type="button" class="ms-btn ${DFIL_E[k].length?'on':''}" onclick="msOpen('${k}',event)">${esc(msLabel(k))}</button>
    <div class="ms-pop"><input type="text" placeholder="Search ${DFIL_LB[k].toLowerCase()}" oninput="msFind('${k}',this.value)">
     <div class="ms-list">${opts.map(o=>`<label data-v="${esc(String(o).toLowerCase())}"><input type="checkbox" value="${esc(o)}" ${DFIL_E[k].includes(o)?'checked':''}
       onchange="msPick('${k}',this.value,this.checked)">${esc(o)}</label>`).join('')||'<div class="more">Nothing to choose yet</div>'}</div>
     <div class="ms-foot"><button type="button" class="btn ghost sm" onclick="msClear('${k}')">Clear</button><button type="button" class="btn sm" onclick="msOpen(null)">Done</button></div>
    </div></div></div>`;
}
function msOpen(k,e){ if(e) e.stopPropagation(); document.querySelectorAll('.ms.open').forEach(x=>{ if(!k||x.id!=='ms_'+k) x.classList.remove('open'); });
  if(k){ const m=document.getElementById('ms_'+k); m.classList.toggle('open'); const i=m.querySelector('.ms-pop input'); if(i&&m.classList.contains('open')) i.focus(); } }
function msFind(k,q){ q=String(q).toLowerCase(); document.querySelectorAll('#ms_'+k+' .ms-list label').forEach(l=>l.style.display=l.dataset.v.includes(q)?'':'none'); }
function msSync(k){ const m=document.getElementById('ms_'+k); if(!m) return; const b=m.querySelector('.ms-btn'); b.textContent=msLabel(k); b.classList.toggle('on',!!DFIL_E[k].length); }
function msPick(k,v,on){ DFIL_E[k]=DFIL_E[k].filter(x=>x!==v); if(on) DFIL_E[k].push(v); msSync(k); }
function msClear(k){ DFIL_E[k]=[]; document.querySelectorAll('#ms_'+k+' input[type=checkbox]').forEach(c=>c.checked=false); msSync(k); }
document.addEventListener('click',e=>{ if(!e.target.closest('.ms')) document.querySelectorAll('.ms.open').forEach(x=>x.classList.remove('open')); });
function dApply(){ DFIL_E.fy=val('df_fy'); DFIL_E.from=val('df_from'); DFIL_E.to=val('df_to'); DFIL=JSON.parse(JSON.stringify(DFIL_E)); render(); }
function dReset(){ DFIL={fy:'',from:'',to:'',region:[],branch:[],customer:[],cat:[],make:[]}; DFIL_E=JSON.parse(JSON.stringify(DFIL)); render(); }
function dDrop(k,v){ DFIL[k]=DFIL[k].filter(x=>x!==v); DFIL_E=JSON.parse(JSON.stringify(DFIL)); render(); }
function dDropD(k){ DFIL[k]=''; DFIL_E=JSON.parse(JSON.stringify(DFIL)); render(); }
function dDrill(k,v){ if(!v) return; DFIL[k]=[v]; DFIL_E=JSON.parse(JSON.stringify(DFIL)); render(); toast('Filtered',DFIL_LB[k]+': '+v+' — Reset filters to see everything again.'); }
function dToggleFil(){ TAB.dfil=TAB.dfil==='closed'?'open':'closed'; const f=document.getElementById('dfil'); if(f) f.classList.toggle('collapsed',TAB.dfil==='closed'); }
function dFilters(){
  const o=dOptions(), chips=[];
  if(DFIL.fy) chips.push(`<span class="chip"><b>Year</b> ${esc(DFIL.fy)} <span class="x" onclick="dDropD('fy')">×</span></span>`);
  if(DFIL.from||DFIL.to) chips.push(`<span class="chip"><b>Dates</b> ${DFIL.from?fmtD(DFIL.from):'…'} – ${DFIL.to?fmtD(DFIL.to):'…'} <span class="x" onclick="dDropD('from');dDropD('to')">×</span></span>`);
  DFIL_KEYS.forEach(k=>DFIL[k].forEach(v=>chips.push(`<span class="chip"><b>${DFIL_LB[k]}</b> ${esc(v)} <span class="x" onclick="dDrop('${k}','${esc(v).replace(/'/g,'&#39;')}')">×</span></span>`)));
  return `<div class="dfil ${TAB.dfil==='closed'?'collapsed':''}" id="dfil">
    <div class="fhead"><span class="lbl" onclick="dToggleFil()" role="button" tabindex="0">▾ Global filters</span>
      <div class="chips">${chips.join('')||'<span class="note">No filters applied — showing everything in your scope</span>'}</div></div>
    <div class="fgrid">
      <div class="fctl"><span>Financial year</span><select class="inp" id="df_fy"><option value="">All</option>${o.fy.map(y=>`<option ${DFIL_E.fy===y?'selected':''}>${y}</option>`).join('')}</select></div>
      <div class="fctl"><span>Date range</span><div class="dr"><input class="inp" type="date" id="df_from" value="${esc(DFIL_E.from)}" aria-label="From"><input class="inp" type="date" id="df_to" value="${esc(DFIL_E.to)}" aria-label="To"></div></div>
      ${['region','branch','customer','cat','make'].map(k=>msHTML(k,o[k])).join('')}
    </div>
    <div class="factions"><span class="note">Filters apply to every widget, chart, table and export on this page.</span>
      <button class="btn ghost" onclick="dReset()">Reset filters</button><button class="btn" onclick="dApply()">Apply filters</button></div>
  </div>`;
}

/* ---------- small builders ---------- */
const dK=(label,v,sub,cls,nav)=>kpi(label,v,sub,cls,navOr(nav||''));
const dSec=(n,title,desc)=>`<div class="dsec"><span class="dsec-n">${n}</span><div><h2>${title}</h2><p>${desc}</p></div></div>`;
const dCard=(id,title,cap,cls)=>`<div class="dcard ${cls||''}"><h3>${title}</h3><div class="cap">${cap}</div><div class="chart-box"><canvas id="${id}"></canvas><div class="dempty" id="${id}_e" hidden>Nothing to show for these filters</div></div></div>`;
const pct=(a,b)=>b?Math.round(a/b*100):0;
function dTable(id,title,cap,head,rows,foot){
  return `<div class="dcard"><div class="hdr"><div><h3>${title}</h3><div class="cap">${cap}</div></div>
     <div class="tools"><button class="btn ghost sm" onclick="dExport('${id}','xlsx')">Excel</button><button class="btn ghost sm" onclick="dExport('${id}','csv')">CSV</button><button class="btn ghost sm" onclick="dExport('${id}','pdf')">PDF</button></div></div>
    <div class="info">${N(rows.length)} record${rows.length===1?'':'s'}</div>
    <div class="tbl-scroll dtbl"><table id="${id}"><thead><tr>${head.map(h=>`<th class="${h.r?'num':''}">${h.t}</th>`).join('')}</tr></thead>
     <tbody>${rows.length?rows.join(''):`<tr><td colspan="${head.length}" class="muted" style="text-align:center;padding:18px">Nothing for these filters</td></tr>`}</tbody>${foot?`<tfoot>${foot}</tfoot>`:''}</table></div></div>`;
}
function dExport(id,fmt){
  const t=document.getElementById(id); if(!t) return;
  const name='buyback_'+id+'_'+today();
  if(fmt==='xlsx'&&window.XLSX){ const wb=XLSX.utils.table_to_book(t,{sheet:'Data',raw:true}); XLSX.writeFile(wb,name+'.xlsx'); return; }
  if(fmt==='pdf'){
    const w=window.open('','_blank'); if(!w) return toast('Pop-up blocked','Allow pop-ups for this site to print the table as PDF.');
    const h=t.closest('.dcard').querySelector('h3').textContent;
    w.document.write(`<!doctype html><title>${esc(h)}</title><style>body{font:12px "Segoe UI",Arial,sans-serif;color:#14213a;margin:24px}h1{font-size:16px;margin:0 0 4px}p{color:#55657e;margin:0 0 12px}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #dde4ec;padding:5px 7px;text-align:left}th{background:#f4f7fb}td.num,th.num{text-align:right}</style>
      <h1>${esc(h)}</h1><p>Prostarm Buyback &amp; TRCE · ${esc(ME.name)} · ${fmtD(today())}${dFilterText()}</p>${t.outerHTML}`);
    w.document.close(); w.focus(); setTimeout(()=>w.print(),300); return;
  }
  const rows=[...t.querySelectorAll('tr')].map(r=>csvRow([...r.children].map(c=>c.innerText.replace(/\s+/g,' ').trim())));
  dl(name+'.csv',rows.join('\n'));
}
const dFilterText=()=>{ const p=[]; if(DFIL.fy) p.push(DFIL.fy); if(DFIL.from||DFIL.to) p.push((DFIL.from||'…')+' to '+(DFIL.to||'…'));
  DFIL_KEYS.forEach(k=>{ if(DFIL[k].length) p.push(DFIL_LB[k]+': '+DFIL[k].join(', ')); }); return p.length?' · '+esc(p.join(' · ')):''; };

/* ---------- the page ---------- */
function viewDash(){
  const D=dData(), r=ME.role, proj=['Project','ProjectHead'].includes(r);
  /* A. provision & collection */
  let unitsP=0, unitsC=0, pend=0, short=0, over=0, nil=0, open=0;
  const cond={}, byBr={}, byCust={}, byStat={}, mP={}, mC={};
  D.provs.forEach(p=>{
    const its=D.items(p); let pp=0, cc=0, pn=0;
    its.forEach(i=>{
      const q=i.found?0:(+i.qty||0), c=itemColl(i), n=isNil(i)?nilQty(i):0;
      pp+=q; cc+=c; if(n) nil++;
      if(COLLECT_OPEN.includes(p.status)||p.status==='Draft') pn+=Math.max(0,q-c-n);
      (i.collected||[]).filter(x=>!isDraftC(x)).forEach(x=>{ cond[x.cond]=(cond[x.cond]||0)+(+x.qty||0); const k=monthKey(x.date); if(k) mC[k]=(mC[k]||0)+(+x.qty||0); });
    });
    unitsP+=pp; unitsC+=cc; pend+=pn;
    if(!COLLECT_OPEN.includes(p.status)&&p.status!=='Draft'){ short+=Math.max(0,pp-cc); over+=Math.max(0,cc-pp); }
    if(COLLECT_OPEN.includes(p.status)) open++;
    const b=byBr[p.branch]=byBr[p.branch]||{n:0,p:0,c:0,pend:0}; b.n++; b.p+=pp; b.c+=cc; b.pend+=pn;
    const u=byCust[p.customer]=byCust[p.customer]||{n:0,p:0,c:0,pend:0,v:0}; u.n++; u.p+=pp; u.c+=cc; u.pend+=pn; if(!COLLECT_OPEN.includes(p.status)&&p.status!=='Draft') u.v+=cc-pp;
    byStat[p.status]=(byStat[p.status]||0)+1;
    const k=monthKey(p.provDate); if(k) mP[k]=(mP[k]||0)+pp;
  });
  /* B. inventory */
  const inv=invZero(); D.stock.forEach(s=>{ inv[invBucketOf(s)]+=s.qty; inv.total+=s.qty; inv.lines++; });
  const transit=D.transfers.filter(t=>['Dispatched','In Transit'].includes(t.status));
  const transitQ=transit.reduce((a,t)=>a+t.lines.reduce((x,l)=>x+ +(l.qtySent||0),0),0);
  const age={}; D.stock.forEach(s=>{ const a=days(s.createdAt), g=a<=30?0:a<=60?1:a<=90?2:3, b=invBucketOf(s); age[b]=age[b]||[0,0,0,0]; age[b][g]+=s.qty; });
  const byCat={}; D.stock.forEach(s=>byCat[s.cat||'Other']=(byCat[s.cat||'Other']||0)+s.qty);
  const rep={Open:0,Repaired:0,Failed:0,Scrap:0,'To HO':0};
  D.repairs.forEach(x=>{ rep.Repaired+=+x.repairedQty||0; rep.Failed+=+x.failedQty||0; rep.Scrap+=+x.scrapQty||0; rep['To HO']+=+x.hoQty||0;
    if(x.status!=='Closed') rep.Open+=Math.max(0,(+x.qty||0)-(+x.repairedQty||0)-(+x.failedQty||0)-(+x.scrapQty||0)-(+x.hoQty||0)); });
  /* C. re-issue & returns */
  let iss=0, out=0, ret=0, dmg=0, overdue=0; const rBr={}, mI={}, mR={};
  D.issues.forEach(i=>{ const a=issAcct(i); iss+=a.issued; out+=a.pending; ret+=a.returned; dmg+=a.damaged; if(retStatus(i)==='Overdue') overdue++;
    const b=rBr[i.branch]=rBr[i.branch]||{ret:0,pend:0,short:0}; b.ret+=a.returned; b.pend+=a.pending; b.short+=a.short;
    const k=monthKey(i.date); if(k) mI[k]=(mI[k]||0)+a.issued;
    issReturns(i).forEach(x=>{ const kk=monthKey(x.at); if(kk) mR[kk]=(mR[kk]||0)+x.lines.reduce((s,l)=>s+(+l.qty||0),0); }); });
  /* D. scrap & finance */
  const scOpen=D.scraps.filter(x=>x.status!=='Closed'), scClosed=D.scraps.filter(x=>x.status==='Closed');
  const scVal=scClosed.reduce((a,x)=>a+(+x.value||0),0);
  const fq=finQueue().filter(x=>dBr(x.branch)&&(!proj||(x.k==='Provision'&&D.S.mine.has(x.id))));
  const fc=finClosed().filter(x=>dBr(x.branch)&&(!proj||(x.k==='Provision'&&D.S.mine.has(x.id))));
  const fWait=fq.filter(x=>!finQ(x.o)), fQry=fq.filter(x=>finQ(x.o));
  const mon=today().slice(0,7);
  WIZ.dash={cond,byBr,byCust,byStat,mP,mC,inv,age,byCat,rep,rBr,mI,mR,scraps:D.scraps,fq,fc,proj,
    region:invRollup({only:new Set(Object.keys(byBr).concat(D.stock.map(s=>s.branch),Object.keys(rBr)).filter(dBr)),stockKeep:s=>D.stock.includes(s),srcRefs:proj?new Set(D.stock.map(s=>s.srcRef)):undefined})};

  const strip=`<div class="dstrip">
    <div>Provisions<b>${N(D.provs.length)}</b></div><div>Units provisioned<b>${N(unitsP)}</b></div><div>Collected<b>${N(unitsC)}</b> · ${pct(unitsC,unitsP)}%</div>
    <div>Live inventory<b>${N(inv.total)}</b></div>${proj?'':`<div>Out at site<b>${N(out)}</b></div>`}
    <div>With finance<b>${N(fq.length)}</b></div><div>As-of<b>${fmtD(today())}</b></div></div>`;
  const secA=dSec('1','Provision &amp; collection','Buyback provisions raised by the project team and what the branches collected against them. Returns of re-issued material are counted under section 3.')+
    `<div class="kpis k6">
      ${dK('Provisions raised',N(D.provs.length),N(unitsP)+' units provisioned','',"goTo('prov')")}
      ${dK('Units collected',N(unitsC),pct(unitsC,unitsP)+'% of provisioned','k-teal',"goTo('prov')")}
      ${dK('Pending collection',N(pend),N(open)+' provision(s) open','k-'+(pend?'amber':'teal'),"goTo('collect')")}
      ${dK('Short on closure',N(short),'units not collected on completed provisions','k-'+(short?'red':'teal'),"goTo('prov')")}
      ${dK('Over collected',N(over),'units above provision','k-sky',"goTo('prov')")}
      ${dK('Nil at site',N(nil),'line(s) declared nothing at site','k-sky',"goTo('prov')")}
    </div>
    <div class="dgrid g2">
      ${dCard('dc_month','Provisioned vs collected by month','Units provisioned (provision date) and collected (submitted collection date).')}
      ${dCard('dc_branch','Collection progress by branch','Collected and still pending, units. Click a bar to filter to that branch.')}
      ${dCard('dc_cond','Condition at collection','Submitted collections by physical condition — decides where the material lands.')}
      ${dCard('dc_stat','Provision status','Number of provisions at each status.')}
    </div>
    ${dTable('dt_cust','Top customers by provisioned units','Provisions, provisioned and collected units, pending and closing variance.',
      [{t:'#'},{t:'Customer'},{t:'Provisions',r:1},{t:'Provisioned',r:1},{t:'Collected',r:1},{t:'Collected %',r:1},{t:'Pending',r:1},{t:'Variance on closure',r:1}],
      Object.entries(byCust).sort((a,b)=>b[1].p-a[1].p).slice(0,10).map(([c,v],ix)=>`<tr><td>${ix+1}</td><td><a class="lnk" onclick="dDrill('customer','${esc(c).replace(/'/g,'&#39;')}')">${esc(c)}</a></td>
        <td class="num">${N(v.n)}</td><td class="num">${N(v.p)}</td><td class="num">${N(v.c)}</td><td class="num">${pct(v.c,v.p)}%</td><td class="num">${N(v.pend)}</td>
        <td class="num" style="color:${v.v<0?'var(--red)':v.v>0?'var(--amber)':'inherit'}">${v.v?N(v.v):'—'}</td></tr>`))}`;
  const secB=dSec('2','Inventory, handover &amp; TRCE','Where every collected unit sits now — waiting for handover, on the road, on a TRCE bench, ready to deploy, or scrap.')+
    `<div class="kpis k6">
      ${dK('Live inventory',N(inv.total),N(inv.lines)+' stock line(s)','',"goTo('reports','rep','stock')")}
      ${dK('Awaiting TRCE handover',N(inv.collection),'collected, not handed over','k-'+(inv.collection?'amber':'teal'),"goTo('handover')")}
      ${dK('In transit',N(transitQ),N(transit.length)+' transfer note(s) open','k-amber',"goTo('transfers')")}
      ${dK('On a TRCE bench',N(inv.bench),rep.Open?N(rep.Open)+' unit(s) under repair':'faulty or unsegregated','k-sky',"goTo('trce')","goTo('hotrce')")}
      ${dK('Ready to deploy',N(inv.reusable+inv.service),N(inv.service)+' in branch service stock','k-teal',"goTo('service')")}
      ${dK('Scrap stock',N(inv.scrap),'awaiting disposal','k-red',"goTo('scrap')")}
    </div>
    <div class="dgrid g2">
      ${dCard('dc_region','Inventory by region and bucket','Units on hand, in transit and out at site. Click a region to filter to it.')}
      ${dCard('dc_age','Inventory ageing','Units by days since they entered stock.')}
      ${dCard('dc_cat','Material on hand by category','Units on hand, every bucket.')}
      ${dCard('dc_rep','Repair outcomes','Units settled on the TRCE benches, and still open.')}
    </div>
    ${invMatrix('Inventory by region and branch','Every bucket, plus material on the road and out at a customer site. Click a number to open the report behind it.',WIZ.dash.region)}`;
  const secC=proj?'':dSec('3','Re-issue &amp; returns','Serviceable material issued to sites and what has come back. A return is collected on its own return provision; it closes itself and is not sent to finance.')+
    `<div class="kpis k5">
      ${dK('Issued to site',N(iss),N(D.issues.length)+' issue(s)','',"goTo('service')")}
      ${dK('Out at site',N(out),'units still due back','k-'+(out?'amber':'teal'),"goTo('returns')")}
      ${dK('Overdue returns',N(overdue),'issue(s) past expected date','k-'+(overdue?'red':'teal'),"goTo('returns')")}
      ${dK('Returned',N(ret),pct(ret,iss)+'% of issued','k-teal',"goTo('returns')")}
      ${dK('Unserviceable on return',N(dmg),'came back Need Repair or Scrap','k-red',"goTo('returns')")}
    </div>
    <div class="dgrid g2">
      ${dCard('dc_ret','Returns by branch','Returned, still at site, and closed short. Click a bar to filter to that branch.')}
      ${dCard('dc_im','Issued vs returned by month','Units issued to sites and units collected back.')}
    </div>`;
  const secD=dSec(proj?'3':'4','Scrap &amp; finance closure','Scrap disposals and the HO Finance Audit check: project provisions, additional material and scrap are closed only with finance remarks.')+
    `<div class="kpis k6">
      ${proj?'':dK('Disposals open',N(scOpen.length),N(scOpen.reduce((a,x)=>a+x.lines.reduce((s,l)=>s+ +l.qty,0),0))+' unit(s)','k-amber',"goTo('scrap')")}
      ${proj?'':dK('Scrap value realised',INRc(scVal),N(scClosed.length)+' disposal(s) closed','k-teal',"goTo('scrap')")}
      ${dK('Awaiting finance check',N(fWait.length),'approve & close, or query','k-'+(fWait.length?'amber':'teal'),"goTo('fin')")}
      ${dK('Queries with branch',N(fQry.length),'waiting for the answer','k-'+(fQry.length?'red':'teal'),"goTo('fin','fin','query')","goTo('track')")}
      ${dK('Closed by finance',N(fc.length),N(fc.filter(x=>String((finOf(x.o)||{}).at).slice(0,7)===mon).length)+' this month','k-teal',"goTo('fin','fin','done')")}
      ${proj?'':dK('Additional entries',N(D.additional.length),N(D.additional.reduce((a,x)=>a+addlQty(x),0))+' unit(s) recorded','k-sky',"goTo('addl')")}
    </div>
    <div class="dgrid g2">
      ${dCard('dc_fin','Finance closure by transaction type','Awaiting check, query with branch, and closed.')}
      ${proj?dCard('dc_finm','Closed by finance by month','Transactions approved & closed.'):dCard('dc_scrap','Scrap disposal pipeline','Disposals at each stage.')}
    </div>`;
  const sc=Object.entries(byBr).map(([b])=>b).concat(Object.keys(rBr),D.stock.map(s=>s.branch)).filter((b,i,a)=>b&&a.indexOf(b)===i&&dBr(b));
  const brInv=b=>{const o=invZero(); D.stock.filter(s=>s.branch===b).forEach(s=>{o[invBucketOf(s)]+=s.qty;o.total+=s.qty;}); return o;};
  const rows=sc.map(b=>{ const p=byBr[b]||{n:0,p:0,c:0,pend:0}, iv=brInv(b), rr=rBr[b]||{pend:0}, fw=fq.filter(x=>x.branch===b).length;
    return {b,reg:REGION[b]||'Head Office',p,iv,rr,fw}; }).sort((x,y)=>(x.reg+x.b).localeCompare(y.reg+y.b));
  const secE=dSec(proj?'4':'5','Branch scorecard','Every branch in your scope, side by side.')+
    dTable('dt_branch','Branch scorecard','Provision, collection, inventory, returns and finance position by branch.',
      [{t:'Region'},{t:'Branch'},{t:'Provisions',r:1},{t:'Provisioned',r:1},{t:'Collected',r:1},{t:'Collected %',r:1},{t:'Pending collection',r:1},{t:'Awaiting TRCE',r:1},{t:'Inventory',r:1},{t:'Out at site',r:1},{t:'With finance',r:1}],
      rows.map(x=>`<tr><td>${esc(x.reg)}</td><td><a class="lnk" onclick="dDrill('branch','${esc(x.b)}')">${esc(x.b)}</a></td><td class="num">${N(x.p.n)}</td><td class="num">${N(x.p.p)}</td>
        <td class="num">${N(x.p.c)}</td><td class="num">${pct(x.p.c,x.p.p)}%</td><td class="num">${N(x.p.pend)}</td><td class="num">${N(x.iv.collection)}</td><td class="num">${N(x.iv.total)}</td>
        <td class="num">${N(x.rr.pend)}</td><td class="num">${N(x.fw)}</td></tr>`),
      rows.length?`<tr><th></th><th>All branches</th><th class="num">${N(D.provs.length)}</th><th class="num">${N(unitsP)}</th><th class="num">${N(unitsC)}</th><th class="num">${pct(unitsC,unitsP)}%</th>
        <th class="num">${N(pend)}</th><th class="num">${N(inv.collection)}</th><th class="num">${N(inv.total)}</th><th class="num">${N(out)}</th><th class="num">${N(fq.length)}</th></tr>`:'');
  window.__after=(window.__after||[]).concat([drawDashCharts]);
  return dFilters()+strip+`<div class="dpage">${myQueueStrip()}${secA}${secB}${secC}${secD}${secE}</div>`;
}

/* ---------- charts ---------- */
function dCss(v,f){ const x=getComputedStyle(document.documentElement).getPropertyValue(v).trim(); return x||f; }
const dValues={id:'dvals',afterDatasetsDraw(ch,args,opt){
  if(!opt||!opt.on) return; const {ctx}=ch, horiz=ch.options.indexAxis==='y', stacked=!!(ch.options.scales&&ch.options.scales.x&&ch.options.scales.x.stacked);
  ctx.save(); ctx.font='600 11px "Segoe UI",Arial,sans-serif'; ctx.fillStyle=dCss('--ink','#14213a');
  const n=ch.data.labels.length;
  for(let i=0;i<n;i++){
    if(stacked){ let tot=0, last=null; ch.data.datasets.forEach((d,di)=>{ const m=ch.getDatasetMeta(di); if(m.hidden) return; tot+=+d.data[i]||0; if(+d.data[i]) last=m.data[i]; });
      if(!last||!tot) continue; const t=N(tot);
      if(horiz){ ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.fillText(t,last.x+5,last.y); } else { ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText(t,last.x,last.y-4); } }
    else ch.data.datasets.forEach((d,di)=>{ const m=ch.getDatasetMeta(di); if(m.hidden||!(+d.data[i])) return; const el=m.data[i], t=N(d.data[i]);
      if(horiz){ ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.fillText(t,el.x+5,el.y); } else { ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText(t,el.x,el.y-4); } });
  }
  ctx.restore(); }};
function dChart(id,type,labels,sets,opt){
  const el=document.getElementById(id); if(!el||!window.Chart) return;
  const any=sets.some(s=>s.data.some(v=>+v));
  const e=document.getElementById(id+'_e'); if(e) e.hidden=any;
  if(!any){ el.style.display='none'; return; }
  opt=opt||{};
  const ink=dCss('--ink2','#55657e'), grid=dCss('--line','#e3e8ef');
  const horiz=!!opt.horiz;
  const ch=new Chart(el,{type,data:{labels,datasets:sets.map((s,i)=>Object.assign({borderWidth:0,borderRadius:3,maxBarThickness:42,backgroundColor:s.color||DPAL[i%DPAL.length]},s))},
    options:{responsive:true,maintainAspectRatio:false,indexAxis:horiz?'y':'x',animation:{duration:300},
      layout:{padding:{right:horiz?44:8,top:horiz?0:18}},
      plugins:{legend:{display:sets.length>1,position:'bottom',labels:{color:ink,boxWidth:10,boxHeight:10,font:{size:11}}},
        tooltip:{callbacks:{label:c=>' '+(c.dataset.label?c.dataset.label+': ':'')+N(c.raw)}},dvals:{on:opt.values!==false}},
      scales:{x:{stacked:!!opt.stacked,grid:{display:!horiz,color:grid},ticks:{color:ink,font:{size:11},autoSkip:true,maxRotation:0,precision:0}},
              y:{stacked:!!opt.stacked,grid:{display:horiz?false:true,color:grid},ticks:{color:ink,font:{size:11},precision:0,callback:function(v){ return horiz?String(this.getLabelForValue(v)).slice(0,30):N(v);}},beginAtZero:true}},
      onClick:opt.drill?(ev,els)=>{ if(els.length) dDrill(opt.drill,labels[els[0].index]); }:undefined,
      onHover:opt.drill?(ev,els)=>{ ev.native.target.style.cursor=els.length?'pointer':'default'; }:undefined},
    plugins:[dValues]});
  DCHARTS.push(ch);
}
function dMonthsFrom(...objs){
  const ks=new Set(); objs.forEach(o=>Object.keys(o).forEach(k=>ks.add(k)));
  let keys=[...ks].sort();
  const D=new Date(), last12=[]; for(let i=11;i>=0;i--){ const d=new Date(D.getFullYear(),D.getMonth()-i,1); last12.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')); }
  if(!(DFIL.fy||DFIL.from||DFIL.to)) keys=last12; else if(keys.length){ const out=[]; let [y,m]=keys[0].split('-').map(Number); const end=keys[keys.length-1];
    while(true){ const k=y+'-'+String(m).padStart(2,'0'); out.push(k); if(k>=end||out.length>36) break; m++; if(m>12){m=1;y++;} } keys=out; }
  return keys;
}
function drawDashCharts(){
  DCHARTS.forEach(c=>{ try{ c.destroy(); }catch(e){} }); DCHARTS=[];
  const W=WIZ.dash; if(!W||!document.getElementById('dc_month')) return;
  const mk=dMonthsFrom(W.mP,W.mC);
  dChart('dc_month','bar',mk.map(monthLb),[{label:'Provisioned',data:mk.map(k=>W.mP[k]||0),color:'#0b5cad'},{label:'Collected',data:mk.map(k=>W.mC[k]||0),color:'#00b894'}]);
  const br=Object.entries(W.byBr).sort((a,b)=>b[1].p-a[1].p).slice(0,12);
  dChart('dc_branch','bar',br.map(x=>x[0]),[{label:'Collected',data:br.map(x=>x[1].c),color:'#00b894'},{label:'Pending',data:br.map(x=>x[1].pend),color:'#e8890c'}],{horiz:true,stacked:true,drill:'branch'});
  const cd=COLLECT_CONDS.map(c=>c.k);
  dChart('dc_cond','bar',cd,[{label:'Units',data:cd.map(k=>W.cond[k]||0),backgroundColor:cd.map(k=>({'Working':'#1b873f','Scrap':'#c62828'})[k]||(NEEDS_TRCE(BUCKET_OF(k))?'#e8890c':'#0b5cad'))}],{horiz:true});
  const st=['Draft','Action Required','Partially Collected','Fully Collected','Closed'];
  dChart('dc_stat','bar',st,[{label:'Provisions',data:st.map(k=>W.byStat[k]||0),backgroundColor:['#8392a8','#e8890c','#f2a600','#0b5cad','#1b873f']}]);
  const rg=W.region.regions.filter(g=>g.total);
  dChart('dc_region','bar',rg.map(g=>g.region),INV_COLS.map(c=>({label:c.label,data:rg.map(g=>g[c.k]),color:DB_COL[c.k]})),{horiz:true,stacked:true,drill:'region'});
  const ag=['0–30 days','31–60 days','61–90 days','Above 90 days'], grp={'Awaiting TRCE':['collection'],'On a bench':['bench'],'Ready to deploy':['reusable','service'],'Scrap':['scrap']};
  dChart('dc_age','bar',ag,Object.entries(grp).map(([lb,ks],i)=>({label:lb,data:ag.map((x,g)=>ks.reduce((a,k)=>a+((W.age[k]||[])[g]||0),0)),color:[DB_COL.collection,DB_COL.bench,DB_COL.reusable,DB_COL.scrap][i]})),{stacked:true});
  const ct=Object.entries(W.byCat).sort((a,b)=>b[1]-a[1]);
  dChart('dc_cat','bar',ct.map(x=>x[0]),[{label:'Units',data:ct.map(x=>x[1]),backgroundColor:ct.map((x,i)=>DPAL[i%DPAL.length])}],{horiz:true});
  const rk=Object.keys(W.rep);
  dChart('dc_rep','bar',rk,[{label:'Units',data:rk.map(k=>W.rep[k]),backgroundColor:['#0ea5e0','#1b873f','#e8890c','#c62828','#6a4ce2']}]);
  if(document.getElementById('dc_ret')){
    const rb=Object.entries(W.rBr).sort((a,b)=>(b[1].ret+b[1].pend)-(a[1].ret+a[1].pend)).slice(0,12);
    dChart('dc_ret','bar',rb.map(x=>x[0]),[{label:'Returned',data:rb.map(x=>x[1].ret),color:'#1b873f'},{label:'Still at site',data:rb.map(x=>x[1].pend),color:'#e8890c'},{label:'Closed short',data:rb.map(x=>x[1].short),color:'#8392a8'}],{horiz:true,stacked:true,drill:'branch'});
    const im=dMonthsFrom(W.mI,W.mR);
    dChart('dc_im','bar',im.map(monthLb),[{label:'Issued',data:im.map(k=>W.mI[k]||0),color:'#0b5cad'},{label:'Returned',data:im.map(k=>W.mR[k]||0),color:'#00b894'}]);
  }
  const ty=Object.keys(FIN_KINDS).filter(k=>k!=='Return'&&(!W.proj||k==='Provision'));
  dChart('dc_fin','bar',ty.map(k=>FIN_KINDS[k].lb),[
    {label:'Awaiting check',data:ty.map(k=>W.fq.filter(x=>x.k===k&&!finQ(x.o)).length),color:'#e8890c'},
    {label:'Query with branch',data:ty.map(k=>W.fq.filter(x=>x.k===k&&finQ(x.o)).length),color:'#c62828'},
    {label:'Closed by finance',data:ty.map(k=>W.fc.filter(x=>x.k===k).length),color:'#1b873f'}],{horiz:true,stacked:true});
  if(document.getElementById('dc_scrap')){ const ss=SCRAP_STAGES;
    dChart('dc_scrap','bar',ss,[{label:'Disposals',data:ss.map(s=>W.scraps.filter(x=>x.status===s).length),backgroundColor:ss.map((s,i)=>s==='Closed'?'#1b873f':DPAL[i%DPAL.length])}]); }
  if(document.getElementById('dc_finm')){ const m={}; W.fc.forEach(x=>{ const k=monthKey((finOf(x.o)||{}).at); if(k) m[k]=(m[k]||0)+1; }); const ks=dMonthsFrom(m);
    dChart('dc_finm','bar',ks.map(monthLb),[{label:'Closed',data:ks.map(k=>m[k]||0),color:'#1b873f'}]); }
}
