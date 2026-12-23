/* Module 15 – scrap management
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE 15 — SCRAP MANAGEMENT
   ============================================================ */
function scrapRequest(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  dialog('Raise scrap pickup — '+matDesc(s),
   `${refBar(s,'Reference identifiers')}
   <div class="fg"><label class="f">Quantity for disposal</label><input class="inp" id="sp_q" type="number" min="1" max="${s.qty}" value="${s.qty}"></div>
   <div class="fg"><label class="f">Remarks</label><input class="inp" id="sp_r"></div>
   <div class="hint">A pickup request moves the line into the scrap register. The vendor, weight, disposal certificate and value are captured as the disposal progresses, and finance verifies before closure.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn red" onclick="saveScrapReq('${sid}')">Raise request</button>`);
}
function saveScrapReq(sid){
  const s=DB.stock.find(x=>x.id===sid); if(!s) return;
  const q=Math.min(numv('sp_q')||1,s.qty);
  takeStock(sid,q);
  const sc=refInherit({id:'SCR-'+YR()+'-'+nextNo('scr',4),branch:s.branch,status:'Pickup Requested',
    lines:[refInherit({desc:matDesc(s),qty:q,cat:s.cat,srcRef:s.srcRef||''},s)],
    vendor:'',pickupDate:'',weight:'',certificate:'',invoice:'',customer:s.customer||'',site:s.site||'',
    value:0,payment:'Unpaid',raisedBy:ME.id,raisedAt:today(),remarks:val('sp_r'),
    log:[{t:stamp(),by:ME.id,txt:'Pickup requested for '+N(q)+' unit(s).'+
      (refLine(s)?' Reference — '+refLine(s)+'.':'')}]},s);
  DB.scraps.unshift(sc); save(); closeDlg(); PAGE='scrap'; render();
  toast('Pickup requested',sc.id+' raised.');
}
function viewScrap(){
  const br=ME.role==='Branch'?ME.branch:null;
  const list=DB.scraps.filter(s=>!br||s.branch===br);
  const open=list.filter(s=>s.status!=='Closed');
  return `<div class="banner"><b>Scrap disposal</b>
    <p>TRCE sends segregated scrap back to the branch. The branch raises the pickup, the vendor collects and accepts it,
    finance verifies the certificate and value, and only then is the case closed.</p>
    <div class="flowbox" style="margin-top:10px">${SCRAP_STAGES.map((s,i)=>`<span>${s}</span>${i<SCRAP_STAGES.length-1?'<i>→</i>':''}`).join('')}</div></div>
   <div class="kpis">
    ${kpi('Open disposals',open.length,'Not yet closed','k-amber',"goTo('scrap')")}
    ${kpi('Units for disposal',N(open.reduce((a,s)=>a+s.lines.reduce((x,l)=>x+ +l.qty,0),0)),'Across all requests','k-red',"goTo('reports','rep','disp')")}
    ${kpi('Realised value',INRc(list.reduce((a,s)=>a+ +(s.value||0),0)),'Entered against disposals','k-teal',"goTo('reports','rep','disp')")}
    ${kpi('Payment pending',list.filter(s=>s.payment==='Unpaid'&&s.value).length,'Vendor invoices','k-sky',"goTo('reports','rep','disp')")}
   </div><div style="height:14px"></div>
   ${panel('Scrap register','Pickup request through to finance verification',
    `<div class="tbl-scroll"><table><thead><tr><th>Request</th><th>Branch</th><th>Material</th><th class="num">Qty</th>
     <th>Vendor</th><th>Pickup</th><th>Weight</th><th class="num">Value</th><th>Payment</th><th>Status</th><th></th></tr></thead>
     <tbody>${list.length?list.map(s=>`<tr><td><b>${s.id}</b><small>${fmtD(s.raisedAt)}</small></td>
       <td>${esc(s.branch)}</td><td><small>${s.lines.map(l=>esc(l.desc)+' × '+N(l.qty)).join('<br>')}</small></td>
       <td class="num">${N(s.lines.reduce((a,l)=>a+ +l.qty,0))}</td><td><small>${esc(s.vendor||'—')}</small></td>
       <td class="mono"><small>${s.pickupDate?fmtD(s.pickupDate):'—'}</small></td><td><small>${esc(s.weight||'—')}</small></td>
       <td class="num">${s.value?INR(s.value):'—'}</td><td>${tag(s.payment)}</td><td>${tag(s.status)}</td>
       <td class="nowrap">${s.status==='Closed'?(s.fin&&s.fin.status==='Approved'?`<button class="btn ghost sm" onclick="finCheck('Scrap','${s.id}')">Finance remarks</button>`:'<small style="color:var(--muted)">closed</small>')
         :['Vendor Accepted','Finance Verified'].includes(s.status)?(finCanAct()?`<button class="btn sm" onclick="finCheck('Scrap','${s.id}')">Finance check</button>`
           :finQ(s)&&finOwner('Scrap',s)?`<button class="btn amber sm" onclick="finReplyForm('Scrap','${s.id}')">Answer query</button>`
           :`<button class="btn ghost sm" onclick="scrapForm('${s.id}')">Update</button>`)
         :`<button class="btn ghost sm" onclick="scrapForm('${s.id}')">Update</button>`}</td></tr>`).join('')
       :`<tr><td colspan="11">${emptyBox('Scrap register is empty','Raise a pickup from the scrap bucket in TRCE.')}</td></tr>`}</tbody></table></div>`,
    `<button class="btn ghost sm" onclick="exportScrap()">Export CSV</button>`)}`;
}
function scrapForm(id){
  const s=DB.scraps.find(x=>x.id===id); if(!s) return;
  const next={'Scrap Available':'Pickup Requested','Pickup Requested':'Vendor Pickup','Vendor Pickup':'Vendor Accepted',
    'Vendor Accepted':'Finance Verified','Finance Verified':'Closed'}[s.status]||s.status;
  const financeOnly=['Finance Verified','Closed'];
  dialog('Scrap disposal — '+s.id,`
   <div class="grid g2">
    <div class="fg"><label class="f">Vendor name</label><input class="inp" id="sd_v" list="vend" value="${esc(s.vendor||'')}"><datalist id="vend">${SCRAP_VENDORS.map(v=>`<option value="${esc(v)}">`).join('')}</datalist></div>
    <div class="fg"><label class="f">Pickup date</label><input class="inp" id="sd_d" type="date" value="${esc(s.pickupDate||'')}"></div>
    <div class="fg"><label class="f">Weight</label><input class="inp" id="sd_w" value="${esc(s.weight||'')}" placeholder="540 kg"></div>
    <div class="fg"><label class="f">Disposal certificate</label><input class="inp" id="sd_c" value="${esc(s.certificate||'')}"></div>
    <div class="fg"><label class="f">Invoice number</label><input class="inp" id="sd_i" value="${esc(s.invoice||'')}"></div>
    <div class="fg"><label class="f">Scrap value (₹)</label><input class="inp" id="sd_val" type="number" min="0" value="${s.value||0}"></div>
    <div class="fg"><label class="f">Payment status</label><select class="inp" id="sd_p">${opts(['Unpaid','Paid'],s.payment)}</select></div>
    <div class="fg"><label class="f">Move to</label><select class="inp" id="sd_s">${opts(SCRAP_STAGES.filter(x=>!['Finance Verified','Closed'].includes(x)),['Finance Verified','Closed'].includes(next)?s.status:next)}</select></div>
   </div>
   <div class="fg"><label class="f">Remarks</label><input class="inp" id="sd_r" value="${esc(s.remarks||'')}"></div>
   <div class="hint">Once the vendor has accepted, HO Finance Audit verifies the certificate and value and closes the disposal with remarks on <b>Finance check &amp; closure</b>.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn" onclick="saveScrapDisp('${id}')">Save</button>`);
}
function saveScrapDisp(id){
  const s=DB.scraps.find(x=>x.id===id); if(!s) return;
  const to=val('sd_s');
  if(['Finance Verified','Closed'].includes(to))
    return toast('Use the finance check','HO Finance Audit closes a disposal with remarks on Finance check & closure.');
  const was=s.status;
  Object.assign(s,{vendor:val('sd_v'),pickupDate:val('sd_d'),weight:val('sd_w'),certificate:val('sd_c'),
    invoice:val('sd_i'),value:numv('sd_val'),payment:val('sd_p'),remarks:val('sd_r'),status:to});
  s.log.push({t:stamp(),by:ME.id,txt:'Status '+was+' → '+to+(s.vendor?'. Vendor '+s.vendor:'')+'.'});
  if(to==='Closed') logSys('Scrap disposal '+s.id+' closed — '+INR(s.value)+' realised from '+s.vendor+'.');
  save(); closeDlg(); render(); toast('Scrap updated','Now '+to+'.');
}

