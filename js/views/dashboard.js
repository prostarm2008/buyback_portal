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
function viewDash(){
  const r=ME.role;
  return dashHead(ROLE_LABEL[r]+' dashboard',
      r==='Admin'?'Everything moving across the business, in one view':
      r==='Audit'?'What still needs verifying — and what the verification found':
      r==='HOTRCE'?'The central bench: what came in, how it tested, where it went':
      r==='BranchTRCE'?'Segregation, repair and bench inventory at '+esc(ME.branch):
      r==='Branch'?'Collection, stock and what is still due back at '+esc(ME.branch):
      r==='ProjectHead'?'Every provision your project team has raised, and how far each one has got':
      'The provisions you raised, and how far each one has got')
    +myQueueStrip()+kGap
    +(r==='Project'||r==='ProjectHead'?dashProject():r==='Branch'?dashBranch():r==='BranchTRCE'?dashTRCE('BranchTRCE'):
      r==='HOTRCE'?dashTRCE('HOTRCE'):r==='Audit'?dashAudit():dashAdmin());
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

/* ---------------- 1. PROJECT ---------------- */
function dashProject(){
  const P=DB.provisions.filter(scopeProv);
  const head=ME.role==='ProjectHead';
  /* a head sees the team's book; a member sees only their own */
  const mine=ME.role==='Project'?P.filter(p=>p.pmId===ME.id):P;
  const byPM={}; if(head) mine.forEach(p=>{const n=userName(p.pmId)||p.pmId;byPM[n]=(byPM[n]||0)+provQty(p);});
  const draft=mine.filter(p=>p.status==='Draft');
  const live=mine.filter(p=>!['Draft','Closed'].includes(p.status));
  const closed=mine.filter(p=>p.status==='Closed');
  const pQ=mine.reduce((a,p)=>a+provQty(p),0), cQ=mine.reduce((a,p)=>a+collQty(p),0);
  const late=mine.filter(overdue);
  const nil=mine.reduce((a,p)=>a+nilLines(p),0), fnd=mine.reduce((a,p)=>a+p.items.filter(i=>i.found).length,0);
  const openSh=mine.filter(p=>openShort(p)).length;
  const byCust={}; mine.forEach(p=>byCust[p.customer]=(byCust[p.customer]||0)+provQty(p));
  const byBr={};   mine.forEach(p=>byBr[p.branch]=(byBr[p.branch]||0)+provQty(p));
  /* a head tracks where the material their team provisioned actually sits,
     so the roll-up is narrowed to stock whose source is one of their own
     provisions rather than to the whole business */
  const refs=new Set(mine.map(p=>p.id));
  const inv=head?invRollup({srcRefs:refs}):null;
  return kRow(
    kpi(head?'Team provisions':'Provisions raised',mine.length,N(pQ)+' units across '+mine.reduce((a,p)=>a+p.items.length,0)+' lines',null,"goTo('prov')"),
    kpi('Not yet submitted',draft.length,draft.length?'The branch cannot see these':'All submitted','k-'+(draft.length?'red':'teal'),head?"goTo('prov')":"goTo('flow')"),
    kpi('Being collected',live.length,N(cQ)+' of '+N(pQ)+' units in','k-sky',"goTo('prov')"),
    kpi('Closed',closed.length,'Audited and signed off','k-teal',"goTo('prov')"))
  +kGap+kRow(
    kpi('Collected against provision',pQ?((cQ/pQ)*100).toFixed(0)+'%':'—',N(pQ-cQ)+' units outstanding','k-sky',"goTo('prov')"),
    kpi('Overdue collection',late.length,late.length?'Past the expected date':'Nothing late','k-'+(late.length?'red':'teal'),"goTo('prov')"),
    kpi('Unexplained shortfall',openSh,openSh?'Provisions short with no reason':'Every short line accounted for','k-'+(openSh?'amber':'teal'),"goTo('prov')"),
    kpi('Branch corrections',N(nil+fnd),N(fnd)+' found at site · '+N(nil)+' nil at site','k-amber',"goTo('reports','rep','var')"))
  +(head?kGap+(()=>{
    const SEE="(document.getElementById('invmx')||{scrollIntoView(){}}).scrollIntoView({behavior:'smooth',block:'start'})";
    const go=k=>invNav(k)||SEE;
    return kRow(
      kpi('Material on hand',N(inv.grand.total),
        inv.regions.filter(r=>r.total).length+' region(s) · '+inv.rows.filter(r=>r.total).length+' branch(es)','k-sky',go('service')),
      kpi('Awaiting TRCE',N(inv.grand.collection),'Collected, not handed over','k-amber',go('collection')),
      kpi('On a bench',N(inv.grand.bench),'Branch TRCE or HO TRCE','k-sky',go('bench')),
      kpi('In transit / at site',N(inv.grand.transit)+' / '+N(inv.grand.site),
        'On the road · issued and not returned','k-amber',go('transit')));
  })():'')
  +`<div class="rowsplit" style="margin-top:18px">
     ${panel('Collection trend','Units collected by month','<div class="pad">'+lineChart(dCollTrend(mine))+'</div>')}
     ${panel('By customer','Units provisioned','<div class="pad">'+barChart(Object.entries(byCust).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v).slice(0,8))+'</div>')}
   </div>
   ${head?`<div style="margin-top:18px">
     ${invMatrix('Where your team\u2019s material is now',
       'Region and branch, for the provisions your team raised',inv)}
    </div>
    <div class="rowsplit" style="margin-top:14px">
     ${invRegionPanel(inv,'Your team by region')}
     ${invRiskPanel(inv)}
    </div>`:''}
   <div class="rowsplit" style="margin-top:14px">
     ${head
       ? panel('By project manager','Units provisioned, by the person who raised it',
           '<div class="pad">'+(Object.keys(byPM).length
             ? barChart(Object.entries(byPM).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v))
             : emptyBox('No provisions yet','Nobody reporting to you has raised a provision.'))+'</div>')
       : panel('By collecting branch','Units provisioned','<div class="pad">'+barChart(Object.entries(byBr).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v))+'</div>')}
     ${panel(head?'Needing your attention':'Provisions needing you','Draft, or short with nothing recorded',
       '<div class="pad">'+(draft.length||openSh
        ? barChart([{k:'Not submitted',v:draft.length,c:'var(--red)'},{k:'Unexplained shortfall',v:openSh,c:'var(--amber)'},
                    {k:'Overdue',v:late.length,c:'var(--amber)'}].filter(x=>x.v))
        : emptyBox('Nothing outstanding',head?'Every provision your team raised is submitted and accounted for.'
                                               :'Every provision you raised is submitted and accounted for.'))+'</div>')}
   </div>`;
}

/* ---------------- 2. BRANCH ---------------- */
function dashBranch(){
  const br=stockScope();
  const P=DB.provisions.filter(scopeProv);
  const todo=P.filter(p=>['Action Required','Partially Collected','Submitted'].includes(p.status));
  const drafts=P.reduce((a,p)=>a+draftQty(p),0);
  const coll=stockAt('BranchCollection',br), svc=stockAt('BranchService',br), scr=stockAt('BranchScrapStore',br);
  const inb=DB.transfers.filter(inScopeTrf).filter(t=>['Dispatched','In Transit','Received'].includes(t.status)
    &&t.toBranch===ME.branch);
  const out=DB.transfers.filter(inScopeTrf).filter(t=>['Dispatched','In Transit'].includes(t.status)&&t.fromBranch===ME.branch);
  const iss=DB.issues.filter(i=>!br||i.branch===br);
  const pend=iss.reduce((a,i)=>a+pendQty(i),0);
  const over=iss.filter(i=>retStatus(i)==='Overdue').length;
  const addl=DB.additional.filter(a=>!br||a.branch===br);
  const openSc=DB.scraps.filter(s=>(!br||s.branch===br)&&s.status!=='Closed');
  const all=coll.concat(svc,scr);
  return kRow(
    kpi('Collection pending',todo.length,N(todo.reduce((a,p)=>a+Math.max(0,provQty(p)-collQty(p)),0))+' units to collect','k-'+(todo.length?'red':'teal'),"goTo('collect')"),
    kpi('Held in draft',N(drafts),drafts?'Not yet submitted to stock':'Nothing in draft','k-'+(drafts?'amber':'teal'),"goTo('collect')"),
    kpi('Awaiting TRCE handover',N(sumQty(coll)),coll.length+' lines in branch collection','k-'+(coll.length?'amber':'teal'),"goTo('handover')"),
    kpi('Additional collection',addl.length,N(addl.reduce((a,x)=>a+addlQty(x),0))+' units off-provision','k-sky',"goTo('addl')"))
  +kGap+kRow(
    kpi('Service stock',N(sumQty(svc)),'Ready to issue to a site','k-teal',"goTo('service','svc','stock')"),
    kpi('Scrap stock',N(sumQty(scr)),openSc.length+' disposal(s) open','k-red',"goTo('service','svc','scrap')"),
    kpi('Inbound transfers',inb.length,inb.length?'Receive and confirm':'Nothing arriving','k-'+(inb.length?'red':'teal'),"goTo('transfers')"),
    kpi('Out in transit',out.length,'Sent, not yet accepted','k-sky',"goTo('transfers')"))
  +kGap+kRow(
    kpi('Issued to site',N(iss.reduce((a,i)=>a+issQty(i),0)),iss.length+' issue(s)','k-sky',
      navOr("goTo('service','svc','ledger')","goTo('reports','rep','issue')","goTo('reports','rep','ret')")),
    kpi('Pending return',N(pend),pend?'Still out at site':'Everything back','k-'+(pend?'amber':'teal'),"goTo('returns')"),
    kpi('Overdue returns',over,over?'Past the expected return date':'None overdue','k-'+(over?'red':'teal'),"goTo('returns')"),
    kpi('Branch inventory',N(sumQty(all)),'Collection, service and scrap','k-teal',"goTo('binv')"))
  +`<div class="rowsplit" style="margin-top:18px">
     ${panel('Where your stock sits','Units by bucket at this branch','<div class="pad">'+barChart([
        {k:'Awaiting TRCE',v:sumQty(coll),c:'var(--amber)'},
        {k:'Service stock',v:sumQty(svc),c:'var(--teal)'},
        {k:'Scrap store',v:sumQty(scr),c:'var(--red)'},
        {k:'Out at site',v:pend,c:'var(--sky)'}])+'</div>')}
     ${dCatPanel(all)}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${panel('Collection trend','Units collected by month','<div class="pad">'+lineChart(dCollTrend(P))+'</div>')}
     ${dAgePanel(dAgeing(all))}
   </div>`;
}

/* ---------------- 3. BRANCH TRCE and HO TRCE ---------------- */
function dashTRCE(loc){
  const atHO=loc==='HOTRCE';
  const br=atHO?'Head Office':stockScope();
  const rows=DB.stock.filter(s=>s.locType===loc&&s.qty>0&&(!br||s.branch===br));
  const B=k=>sumQty(rows.filter(s=>s.bucket===k));
  const pg=atHO?'hotrce':'trce';
  const inb=DB.transfers.filter(inScopeTrf).filter(t=>t.toLoc===loc&&
    ['Dispatched','In Transit','Received'].includes(t.status));
  const R=DB.repairs.filter(repScope);
  const open=R.filter(x=>!['Reusable','Closed'].includes(x.status));
  const closed=R.filter(x=>x.status==='Closed');
  const pass=R.reduce((a,x)=>a+(x.repairedQty||0),0), failed=R.reduce((a,x)=>a+(x.failedQty||0),0),
        cond=R.reduce((a,x)=>a+(x.scrapQty||0),0), toHO=R.reduce((a,x)=>a+(x.hoQty||0),0);
  const tat=closed.length?(closed.reduce((a,x)=>a+days(x.openedAt,x.closedAt),0)/closed.length).toFixed(1):'—';
  const hov=atHO?pendingHov():[];
  const byEng={}; open.forEach(x=>{if(x.engineer) byEng[x.engineer]=(byEng[x.engineer]||0)+ +x.qty;});
  const svc=atHO?stockAt('BranchService','Head Office'):[];
  return kRow(
    atHO?kpi('Handovers to confirm',hov.length,N(hov.reduce((a,h)=>a+ +h.qty,0))+' repaired unit(s)','k-'+(hov.length?'red':'teal'),"goTo('hotrce')")
        :kpi('Inbound transfers',inb.length,inb.length?'Receive and confirm':'Nothing arriving','k-'+(inb.length?'red':'teal'),"goTo('transfers')"),
    kpi('Unsegregated',N(B('Unsegregated')),'Awaiting your classification','k-'+(B('Unsegregated')?'amber':'teal'),`goTo('${pg}','trce','Unsegregated')`),
    kpi('Faulty inventory',N(B('Faulty')),'Pending repair or condemning','k-amber',`goTo('${pg}','trce','Faulty')`),
    kpi('Reusable inventory',N(B('Reusable')),'Ready to move on','k-teal',`goTo('${pg}','trce','Reusable')`))
  +kGap+kRow(
    kpi('Open repair tickets',open.length,N(open.reduce((a,x)=>a+Math.max(0,(+x.qty)-repDone(x)),0))+' units on the bench','k-'+(open.length?'sky':'teal'),"goTo('repair')"),
    kpi('Passed testing',N(pass),'Repaired and serviceable','k-teal',"goTo('repair')"),
    kpi('Failed testing',N(failed),failed?'Back in faulty stock':'None failed','k-'+(failed?'red':'teal'),`goTo('${pg}','trce','Faulty')`),
    kpi('Average TAT',tat+(tat==='—'?'':' d'),closed.length+' ticket(s) closed','k-sky',"goTo('reports','rep','rep')"))
  +kGap+kRow(
    kpi('Scrap inventory',N(B('Scrap')),'Awaiting disposal','k-red',`goTo('${pg}','trce','Scrap')`),
    atHO?kpi('HO service stock',N(sumQty(svc)),'Issuable from Head Office','k-teal',"goTo('service','svc','stock')")
        :kpi('Sent to HO TRCE',N(toHO),'Beyond this bench','k-sky',"goTo('transfers')"),
    kpi('Condemned on the bench',N(cond),'Written off during repair','k-red',atHO?"goTo('scrap')":`goTo('${pg}','trce','Scrap')`),
    kpi('Total on this bench',N(sumQty(rows)),rows.length+' stock lines','k-teal',`goTo('${pg}')`))
  +`<div class="rowsplit" style="margin-top:18px">
     ${panel('Bucket position','Units held at this bench','<div class="pad">'+barChart([
        {k:'Unsegregated',v:B('Unsegregated'),c:'var(--sky)'},
        {k:'Faulty',v:B('Faulty'),c:'var(--amber)'},
        {k:'Reusable',v:B('Reusable'),c:'var(--teal)'},
        {k:'Scrap',v:B('Scrap'),c:'var(--red)'}].concat(atHO?[{k:'Repaired, with engineer',v:B('Repaired'),c:'var(--navy)'}]:[]))+'</div>')}
     ${panel('Repair outcome','Every unit settled on a ticket','<div class="pad">'+
       (pass+failed+cond+toHO?donut([{k:'Passed',v:pass},{k:'Failed testing',v:failed},
         {k:'Condemned',v:cond},{k:'Sent to HO',v:toHO}]):emptyBox('No ticket settled yet'))+'</div>')}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${panel('Open work by engineer','Units on the bench, by whoever holds them','<div class="pad">'+
       barChart(Object.entries(byEng).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v))+'</div>')}
     ${dAgePanel(dAgeing(rows))}
   </div>`;
}

/* ---------------- 4. AUDIT ---------------- */
function dashAudit(){
  const P=DB.provisions;
  const pend=P.filter(p=>p.status==='Fully Collected');
  const closed=P.filter(p=>p.status==='Closed');
  const vary=P.filter(p=>variance(p)!==0&&['Fully Collected','Closed'].includes(p.status));
  const nil=P.reduce((a,p)=>a+nilLines(p),0), nilQ=P.reduce((a,p)=>a+p.items.reduce((x,i)=>x+nilQty(i),0),0);
  const fnd=P.reduce((a,p)=>a+p.items.filter(i=>i.found).length,0);
  const openSh=P.filter(p=>openShort(p)).length;
  const sc=DB.scraps, scFin=sc.filter(s=>['Vendor Accepted','Vendor Pickup'].includes(s.status));
  const A=invAudits(), bad=A.filter(a=>a.outcome!=='Approved');
  const iss=DB.issues, over=iss.filter(i=>retStatus(i)==='Overdue').length;
  const dmg=DB.transfers.filter(t=>t.receipt).reduce((a,t)=>a+t.lines.reduce((x,l)=>x+(l.qtyDamaged||0),0),0);
  const miss=DB.transfers.filter(t=>t.receipt).reduce((a,t)=>a+t.lines.reduce((x,l)=>x+(l.qtyNotRecd||0),0),0);
  return kRow(
    kpi('Awaiting finance check',finQueue().filter(x=>!finQ(x.o)).length,'Approve & close, or query','k-'+(finQueue().some(x=>!finQ(x.o))?'red':'teal'),"goTo('fin')"),
    kpi('Variance to review',vary.length,'Provisions not collected exactly','k-amber',"goTo('reports','rep','var')"),
    kpi('Observations open',bad.length,A.length+' audit(s) recorded','k-'+(bad.length?'red':'teal'),"goTo('audit')"),
    kpi('Queries with branch',finQueue().filter(x=>finQ(x.o)).length,closed.length+' provision(s) closed','k-'+(finQueue().some(x=>finQ(x.o))?'amber':'teal'),"goTo('fin','fin','query')"))
  +kGap+kRow(
    kpi('Declared nil at site',N(nilQ),nil+' line(s), with a reason on each','k-amber',"goTo('reports','rep','var')"),
    kpi('Found at site',fnd,'Lines the branch added','k-amber',"goTo('reports','rep','bcoll')"),
    kpi('Unexplained shortfall',openSh,openSh?'Short with no reason given':'Everything accounted for','k-'+(openSh?'red':'teal'),"goTo('reports','rep','var')"),
    kpi('Damaged / missing in transit',N(dmg)+' / '+N(miss),'Across every received note','k-red',"goTo('reports','rep','recon')"))
  +kGap+kRow(
    kpi('Disposals open',sc.filter(s=>s.status!=='Closed').length,'Not yet closed','k-amber',"goTo('scrap')"),
    kpi('Disposals awaiting finance',sc.filter(s=>['Vendor Accepted','Finance Verified'].includes(s.status)).length,'Certificate and value to verify','k-'+(sc.some(s=>['Vendor Accepted','Finance Verified'].includes(s.status))?'red':'teal'),"goTo('fin')"),
    kpi('Realised value',INRc(sc.reduce((a,s)=>a+ +(s.value||0),0)),'Entered against disposals','k-teal',"goTo('scrap')"),
    kpi('Overdue returns',over,'Material still at site','k-'+(over?'red':'teal'),"goTo('returns')"))
  +`<div class="rowsplit" style="margin-top:18px">
     ${panel('Collection outcome','Provisions by how they finished','<div class="pad">'+donut([
        {k:'Exact',v:P.filter(p=>collQty(p)&&variance(p)===0).length},
        {k:'Short',v:P.filter(p=>variance(p)>0).length},
        {k:'Over',v:P.filter(p=>variance(p)<0).length},
        {k:'Not started',v:P.filter(p=>!collQty(p)).length}])+'</div>')}
     ${panel('Disposal pipeline','Requests by stage','<div class="pad">'+barChart(
        SCRAP_STAGES.map(s=>({k:s,v:sc.filter(x=>x.status===s).length})).filter(x=>x.v))+'</div>')}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${dBranchPanel(DB.stock.filter(s=>s.locType!=='Disposed'),'Inventory by branch')}
     ${panel('Audit outcomes','Every audit recorded','<div class="pad">'+barChart([
        {k:'Approved',v:A.filter(a=>a.outcome==='Approved').length,c:'var(--teal)'},
        {k:'Variance noted',v:A.filter(a=>a.outcome!=='Approved').length,c:'var(--red)'}].filter(x=>x.v))+'</div>')}
   </div>`;
}

/* ---------------- 5. ADMIN ---------------- */
function dashAdmin(){
  const P=DB.provisions, live=DB.stock.filter(s=>s.locType!=='Disposed');
  const pQ=P.reduce((a,p)=>a+provQty(p),0), cQ=P.reduce((a,p)=>a+collQty(p),0);
  const T=DB.transfers, R=DB.repairs;
  const transit=sumQty(T.filter(t=>['Dispatched','In Transit'].includes(t.status)).flatMap(t=>t.lines.map(l=>({qty:l.qtySent}))));
  const stuck=T.filter(t=>['Dispatched','In Transit','Received'].includes(t.status));
  const bkt=k=>sumQty(live.filter(s=>s.bucket===k));
  const byLoc={}; live.forEach(s=>byLoc[LOC[s.locType]]=(byLoc[LOC[s.locType]]||0)+s.qty);
  const repTrend={}; R.forEach(x=>{const m=(x.openedAt||'').slice(0,7); if(m) repTrend[m]=(repTrend[m]||0)+ +x.qty;});
  const open=R.filter(x=>!['Reusable','Closed'].includes(x.status));
  const iss=DB.issues, pend=iss.reduce((a,i)=>a+pendQty(i),0);
  const sc=DB.scraps.filter(s=>s.status!=='Closed');
  const inv=invRollup();
  const activeReg=inv.regions.filter(r=>r.total).length;
  return kRow(
    kpi('Provisions',P.length,N(pQ)+' units raised',null,"goTo('prov')"),
    kpi('Collected',N(cQ),pQ?((cQ/pQ)*100).toFixed(0)+'% against provision':'—','k-teal',"goTo('reports','rep','pvc')"),
    kpi('Live inventory',N(sumQty(live)),live.length+' lines in stock · transit and site extra','k-sky',"goTo('reports','rep','stock')"),
    kpi('In transit',N(transit),stuck.length+' note(s) open','k-'+(stuck.length?'amber':'teal'),"goTo('transfers')"))
  +kGap+kRow(
    kpi('Awaiting TRCE',N(sumQty(DB.stock.filter(s=>s.locType==='BranchCollection'))),'Collected, not handed over','k-amber',"goTo('reports','rep','trce')"),
    kpi('Faulty',N(bkt('Faulty')),open.length+' repair ticket(s) open','k-amber',"goTo('repair')"),
    kpi('Reusable',N(bkt('Reusable')),'Ready for deployment','k-teal',"goTo('reports','rep','reuse')"),
    kpi('Scrap',N(bkt('Scrap')),sc.length+' disposal(s) open','k-red',"goTo('scrap')"))
  +kGap+kRow(
    kpi('Issued to site',N(iss.reduce((a,i)=>a+issQty(i),0)),iss.length+' issue(s)','k-sky',
      navOr("goTo('service','svc','ledger')","goTo('reports','rep','issue')","goTo('reports','rep','ret')")),
    kpi('Pending return',N(pend),iss.filter(i=>retStatus(i)==='Overdue').length+' overdue','k-'+(pend?'amber':'teal'),"goTo('returns')"),
    kpi('Pending audits',P.filter(p=>p.status==='Fully Collected').length,'Collection complete','k-amber',"goTo('audit')"),
    kpi('Regions carrying stock',activeReg+' of '+inv.regions.length,
      inv.rows.filter(r=>r.total).length+' of '+inv.rows.length+' branches hold material','k-sky',
      invNav('service')||"(document.getElementById('invmx')||{scrollIntoView(){}}).scrollIntoView({behavior:'smooth',block:'start'})"))
  +`<div style="margin-top:18px">
     ${invMatrix('Inventory by region and branch',
        'Every bucket, plus what is on the road and what is out at a customer site',inv)}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${invRegionPanel(inv)}
     ${invRiskPanel(inv)}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${dCatPanel(live)}
     ${panel('Where the material is','Units by location','<div class="pad">'+
       barChart(Object.entries(byLoc).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v))+'</div>')}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${panel('Collection trend','Units collected by month','<div class="pad">'+lineChart(dCollTrend(P))+'</div>')}
     ${panel('Repair trend','Units taken onto a bench by month','<div class="pad">'+lineChart(dMonths(repTrend))+'</div>')}
   </div>
   <div class="rowsplit" style="margin-top:14px">
     ${dBranchPanel(live)}
     ${dAgePanel(dAgeing(live))}
   </div>`;
}

