/* Opening stock and bulk upload
   Prostarm Buyback & TRCE portal · split from the single-file build (Dec 2026). */
/* ============================================================
   MODULE — OPENING STOCK

   What a branch already holds on the day it starts using the portal.
   Three kinds: Reusable, Faulty and Scrap. Each lands exactly where the
   same condition would land if it had been collected today, so an opening
   unit and a collected unit behave identically from that moment on.

     Reusable  ->  branch service stock, ready to issue
     Faulty    ->  branch collection inventory, waiting to go to a TRCE
     Scrap     ->  branch scrap store, waiting for disposal

   A branch posts its opening stock once. That is deliberate: posting it
   twice would double the inventory, and it is the single most expensive
   mistake available in this application. To add a line that was missed,
   tick the box that says so; to correct anything after go-live, use a
   stock audit rather than a second opening.
   ============================================================ */

const OPEN_TYPES = [
  { k: 'Reusable', cond: 'Working', hint: 'Tested and fit to issue to a site' },
  { k: 'Faulty', cond: 'Need Repair', hint: 'Not working, waiting to go to a TRCE' },
  { k: 'Scrap', cond: 'Scrap', hint: 'Fit only for disposal' },
];
const OPEN_COND = k => (OPEN_TYPES.find(t => t.k === k) || OPEN_TYPES[0]).cond;
/* which branches have already posted, and under which batch */
const openingDone = () => {
  const o = {};
  (DB.openings || []).forEach(x => { o[x.branch] = o[x.branch] || []; o[x.branch].push(x.id); });
  return o;
};
const openQty = o => (o.lines || []).reduce((a, l) => a + (+l.qty || 0), 0);

/* ---------------- the page ---------------- */
function viewOpening() {
  const br = ['Branch', 'BranchTRCE'].includes(ME.role) ? ME.branch : null;
  document.getElementById('pgActions').innerHTML =
    `<button class="btn ghost sm" onclick="openingBulkForm()">Bulk upload</button>
     <button class="btn amber" onclick="openingForm()">➕ Opening stock</button>`;
  const list = (DB.openings || []).filter(o => !br || o.branch === br);
  const done = openingDone();
  const mine = br ? (done[br] || []) : [];
  const rows = DB.stock.filter(s => s.srcKind === 'Opening balance' && (!br || s.branch === br));
  const byType = k => rows.filter(s => s.openType === k).reduce((a, s) => a + s.qty, 0);

  return `
  <div class="banner" style="margin-bottom:16px">
    <b>What this branch already had</b>
    <p>Load the stock that is physically on the shelf today, before the portal starts
    tracking movements. Each kind lands where the same condition would land if it had been
    collected today, so nothing behaves differently afterwards.</p>
    <p>${br
      ? (mine.length
        ? `<span style="color:var(--amber)"><b>${esc(br)} has already posted its opening stock</b>
           (${mine.join(', ')}). Only post again if a line was genuinely missed — and tick the box that
           says so, or the stock will be counted twice.</span>`
        : `<b>${esc(br)} has not posted its opening stock yet.</b> Do it once, before anyone starts
           collecting or issuing.`)
      : `<b>${Object.keys(done).length}</b> branch(es) have posted so far.`}</p>
  </div>

  ${kRow(
    kpi('Reusable loaded', N(byType('Reusable')), 'Into branch service stock', 'k-teal',
      navOr("goTo('service','svc','stock')", "goTo('reports','rep','stock')")),
    kpi('Faulty loaded', N(byType('Faulty')), 'Waiting to go to a TRCE', 'k-amber',
      navOr("goTo('binv')", "goTo('reports','rep','trce')")),
    kpi('Scrap loaded', N(byType('Scrap')), 'Waiting for disposal', 'k-red',
      navOr("goTo('scrap')", "goTo('reports','rep','scrap')")),
    kpi('Postings', list.length, br ? esc(br) : Object.keys(done).length + ' branch(es)', 'k-sky',
      'seeDetail(this)')
  )}

  <div class="section-h">What has been posted</div>
  ${list.length ? `<div class="panel"><div class="tbl-scroll"><table>
    <thead><tr><th>Batch</th><th>Branch</th><th>Posted on</th><th>By</th><th>How</th>
      <th class="num">Lines</th><th class="num">Reusable</th><th class="num">Faulty</th>
      <th class="num">Scrap</th><th class="num">Total</th><th></th></tr></thead>
    <tbody>${list.map(o => {
      const q = k => (o.lines || []).filter(l => l.type === k).reduce((a, l) => a + +l.qty, 0);
      return `<tr><td><b>${esc(o.id)}</b>${o.addMore ? '<small style="color:var(--amber)">added to an earlier posting</small>' : ''}</td>
       <td>${esc(o.branch)}<small>${esc(REGION[o.branch] || '')}</small></td>
       <td class="mono">${fmtD(o.date)}</td>
       <td><small>${esc(userName(o.by) || o.by)}</small></td>
       <td><small>${o.fileName ? 'Upload · ' + esc(o.fileName) : 'Entered by hand'}</small></td>
       <td class="num">${N((o.lines || []).length)}</td>
       <td class="num">${N(q('Reusable'))}</td><td class="num">${N(q('Faulty'))}</td>
       <td class="num">${N(q('Scrap'))}</td><td class="num"><b>${N(openQty(o))}</b></td>
       <td><button class="btn ghost sm" onclick="openingDetail('${o.id}')">Lines</button></td></tr>`;
    }).join('')}</tbody>
    <tfoot><tr><th colspan="5">Total</th><th class="num">${N(list.reduce((a, o) => a + (o.lines || []).length, 0))}</th>
      <th class="num">${N(byType('Reusable'))}</th><th class="num">${N(byType('Faulty'))}</th>
      <th class="num">${N(byType('Scrap'))}</th><th class="num">${N(list.reduce((a, o) => a + openQty(o), 0))}</th><th></th></tr></tfoot>
    </table></div></div>`
    : `<div class="panel">${emptyBox('Nothing posted yet',
        'Use Bulk upload for a full shelf, or Opening stock to key a few lines by hand.')}</div>`}`;
}

function openingDetail(id) {
  const o = (DB.openings || []).find(x => x.id === id); if (!o) return;
  dialog('Opening stock — ' + id, `
   <div class="kpis" style="margin-bottom:14px">
    ${kpi('Branch', esc(o.branch), fmtD(o.date))}
    ${kpi('Lines', N((o.lines || []).length), o.fileName ? 'From ' + esc(o.fileName) : 'Entered by hand')}
    ${kpi('Units', N(openQty(o)), 'Loaded into inventory', 'k-teal')}
   </div>
   <div class="panel"><div class="tbl-scroll" style="max-height:300px"><table>
    <thead><tr><th>Material</th><th>Reference</th><th>Kind</th><th>Landed in</th><th class="num">Qty</th><th>Remarks</th></tr></thead>
    <tbody>${(o.lines || []).map(l => {
      const L = LAND_AT(l.type === 'Reusable' ? 'Reusable' : l.type === 'Scrap' ? 'Scrap' : 'Faulty');
      return `<tr><td><b>${esc(matDesc(l))}</b></td><td>${refMini(l, true)}</td>
       <td>${bkt(l.type)}</td><td><small>${esc(LOC[L.locType] || L.locType)}</small></td>
       <td class="num">${N(l.qty)}</td><td><small>${esc(l.remarks || '')}</small></td></tr>`;
    }).join('')}</tbody></table></div></div>
   ${o.remarks ? `<div class="hint" style="margin-top:10px">${esc(o.remarks)}</div>` : ''}`,
   `<button class="btn ghost" onclick="closeDlg()">Close</button>`);
}

/* ---------------- posting ---------------- */
function postOpening(o) {
  const batch = Object.assign({ id: 'OPN-' + YR() + '-' + nextNo('opn', 4) }, o);
  (DB.openings = DB.openings || []).unshift(batch);
  batch.lines.forEach(l => {
    const B = BUCKET_OF(OPEN_COND(l.type)), L = LAND_AT(B);
    addStock(refInherit({
      cat: l.cat, cap: l.cap, ah: l.ah, make: l.make, vdc: l.vdc, code: l.code || '',
      qty: +l.qty, cond: OPEN_COND(l.type), bucket: L.bucket, targetBucket: B,
      locType: L.locType, branch: batch.branch, status: 'Available',
      srcKind: 'Opening balance', srcRef: batch.id, openType: l.type,
      customer: l.customer || '', site: l.site || '', createdAt: batch.date,
    }, l));
  });
  logSys('Opening stock ' + batch.id + ' posted for ' + batch.branch + ' — ' +
    batch.lines.length + ' line(s), ' + N(openQty(batch)) + ' unit(s)' +
    (batch.fileName ? ' from ' + batch.fileName : '') +
    (batch.addMore ? ', added to an earlier posting' : '') + '.');
  save();
  return batch;
}

/* ---------------- by hand ---------------- */
function openingForm() {
  const br = ['Branch', 'BranchTRCE'].includes(ME.role) ? ME.branch : null;
  const done = openingDone();
  WIZ.op = [];
  dialog('Opening stock — what this branch already has', `
   <div class="hint" style="margin:0 0 14px">One line per material and kind. The same material can
    appear twice, once as Reusable and once as Faulty. Nothing is loaded until you press Post.</div>
   ${(br && (done[br] || []).length) ? `<div class="banner" style="border-left-color:var(--amber);margin:0 0 14px">
     <b>${esc(br)} has already posted its opening stock</b>
     <p>Posting again adds to the inventory rather than replacing it. Only do this for a line that
     was genuinely missed, and tick the box at the bottom.</p></div>` : ''}

   <div class="formsec">Branch and date</div>
   <div class="grid g3">
    <div class="fg"><label class="f req">Branch</label>
      ${br ? `<input class="inp" value="${esc(br)}" disabled><input type="hidden" id="op_br" value="${esc(br)}">`
           : `<select class="inp" id="op_br">${opts(BRANCHES.concat(['Head Office']), BRANCHES[0])}</select>`}</div>
    <div class="fg"><label class="f req">As on date</label><input class="inp" id="op_d" type="date" value="${today()}">
      <div class="fieldhint">The date the physical count was taken</div></div>
    <div class="fg"><label class="f">Remarks</label><input class="inp" id="op_rm" placeholder="e.g. counted by store team"></div>
   </div>

   <div class="formsec">Reference identifiers<span>Optional on opening stock — old stock often has none</span></div>
   ${refForm({}, 'op_')}

   <div class="formsec">Add a line</div>
   <div class="grid g4">
    <div class="fg"><label class="f req">Kind</label><select class="inp" id="ol_t">
      ${OPEN_TYPES.map(t => `<option value="${t.k}">${t.k} — ${t.hint}</option>`).join('')}</select></div>
    <div class="fg"><label class="f req">Category</label><select class="inp" id="ol_c">${opts(CATEGORIES, CATEGORIES[0])}</select></div>
    <div class="fg"><label class="f">Capacity</label><input class="inp" id="ol_cap" placeholder="12 V"></div>
    <div class="fg"><label class="f">AH</label><input class="inp" id="ol_ah" placeholder="100 AH"></div>
   </div>
   <div class="grid g4">
    <div class="fg"><label class="f">Make</label><input class="inp" id="ol_mk" list="mkl9"><datalist id="mkl9">${MAKES.map(m => `<option value="${esc(m)}">`).join('')}</datalist></div>
    <div class="fg"><label class="f">VDC</label><input class="inp" id="ol_v" placeholder="where it applies"></div>
    <div class="fg"><label class="f req">Quantity</label><input class="inp" id="ol_q" type="number" min="1" value="1"></div>
    <div class="fg"><label class="f">&nbsp;</label><button class="btn ghost wide" onclick="openingAddLine()">Add line</button></div>
   </div>

   <div id="op_lines"></div>
   <label class="f" style="display:flex;gap:9px;align-items:center;margin-top:14px">
     <input type="checkbox" id="op_more" style="width:auto"> This branch has already posted — add to it rather than replacing it</label>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn amber" id="op_go" onclick="openingSave()" disabled>Post opening stock</button>`);
  openingDraw();
}

function openingAddLine() {
  const q = Math.max(0, numv('ol_q'));
  if (!q) return toast('Quantity needed', 'Enter how many units are on the shelf.');
  WIZ.op.push({
    id: uid('OL'), type: val('ol_t'), cat: val('ol_c'), cap: val('ol_cap'), ah: val('ol_ah'),
    make: val('ol_mk') || 'Other', vdc: val('ol_v'), qty: q, remarks: '',
  });
  ['ol_cap', 'ol_ah', 'ol_mk', 'ol_v'].forEach(k => { const e = document.getElementById(k); if (e) e.value = ''; });
  const qe = document.getElementById('ol_q'); if (qe) qe.value = '1';
  openingDraw();
}
function openingDrop(id) { WIZ.op = WIZ.op.filter(l => l.id !== id); openingDraw(); }
function openingDraw() {
  const el = document.getElementById('op_lines'); if (!el) return;
  const go = document.getElementById('op_go');
  if (go) { go.disabled = !WIZ.op.length; go.textContent = WIZ.op.length ? 'Post ' + WIZ.op.length + ' line(s)' : 'Post opening stock'; }
  if (!WIZ.op.length) { el.innerHTML = `<div class="panel">${emptyBox('No lines yet', 'Add the first line above.')}</div>`; return; }
  const q = k => WIZ.op.filter(l => l.type === k).reduce((a, l) => a + +l.qty, 0);
  el.innerHTML = `
   <div class="kpis" style="margin:14px 0 10px">
    ${kpi('Reusable', N(q('Reusable')), 'To service stock', 'k-teal')}
    ${kpi('Faulty', N(q('Faulty')), 'To await a TRCE', 'k-amber')}
    ${kpi('Scrap', N(q('Scrap')), 'To the scrap store', 'k-red')}
    ${kpi('Lines', WIZ.op.length, N(WIZ.op.reduce((a, l) => a + +l.qty, 0)) + ' units in all')}
   </div>
   <div class="panel"><div class="tbl-scroll" style="max-height:200px"><table>
    <thead><tr><th>Material</th><th>Kind</th><th>Lands in</th><th class="num">Qty</th><th></th></tr></thead>
    <tbody>${WIZ.op.map(l => {
      const L = LAND_AT(BUCKET_OF(OPEN_COND(l.type)));
      return `<tr><td><b>${esc(matDesc(l))}</b></td><td>${bkt(l.type)}</td>
       <td><small>${esc(LOC[L.locType] || L.locType)}</small></td>
       <td class="num">${N(l.qty)}</td>
       <td><button class="btn ghost sm" onclick="openingDrop('${l.id}')">Remove</button></td></tr>`;
    }).join('')}</tbody></table></div></div>`;
}

function openingSave() {
  if (!WIZ.op || !WIZ.op.length) return toast('Nothing to post', 'Add at least one line.');
  const branch = val('op_br');
  if (!branch) return toast('Branch needed', 'Pick the branch this stock is at.');
  const done = openingDone(), already = (done[branch] || []).length;
  const addMore = (document.getElementById('op_more') || {}).checked;
  if (already && !addMore)
    return toast('That branch has already posted',
      branch + ' posted opening stock as ' + done[branch].join(', ') +
      '. Tick the box at the bottom if you really mean to add to it.');
  const R = refRead('op_');
  const batch = postOpening(Object.assign({
    branch, date: val('op_d') || today(), by: ME.id, at: stamp(),
    remarks: val('op_rm'), addMore: !!already, fileName: '',
    lines: WIZ.op.map(l => Object.assign({}, l, R)),
  }, R));
  WIZ.op = []; closeDlg(); PAGE = 'opening'; render();
  toast('Opening stock posted',
    batch.id + ' — ' + batch.lines.length + ' line(s), ' + N(openQty(batch)) + ' unit(s) at ' + branch + '.');
}

/* ================================================================
   OPENING STOCK — BULK UPLOAD
   ================================================================ */
const OPEN_COLS = ['Branch', 'Recorded By Emp ID', 'Recorded By', 'As On Date',
  'Stock Type', 'Category', 'Capacity', 'AH', 'Make', 'VDC', 'Material Code',
  'Quantity', 'UOM', 'UID Number', 'Site ID', 'ATM ID', 'Case / Call Number',
  'Ticket Number', 'Customer Name', 'Site Name', 'Line Remarks'];

function openingRowsToObjects(rows) {
  const hi = HDR_AT(rows, ['Branch', 'Stock Type', 'Category', 'Quantity']);
  if (hi < 0) return null;
  const hdr = rows[hi].map(c => String(c).trim());
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [], o = {};
    hdr.forEach((h, j) => { if (h) o[h] = r[j]; });
    const br = String(o['Branch'] ?? '').trim(), cat = String(o['Category'] ?? '').trim();
    if (!br && !cat) { if (out.length) break; else continue; }
    out.push(o);
  }
  return out;
}

function groupOpening(objs) {
  const groups = {}, probs = [];
  const TYPES = OPEN_TYPES.map(t => t.k);
  objs.forEach((o, ix) => {
    const g = k => String(o[k] ?? '').trim();
    const line = ix + 1, bad = [];
    const br = g('Branch'), typ = g('Stock Type'), cat = g('Category'),
      qty = Number(String(o['Quantity'] ?? '').trim()),
      dt = xlDate(o['As On Date']) || today();
    if (!br) bad.push('Branch missing');
    else if (!BRANCHES.includes(br) && br !== 'Head Office') bad.push('Branch "' + br + '" is not in the branch master');
    if (!typ) bad.push('Stock Type missing');
    else if (!TYPES.includes(typ)) bad.push('Stock Type "' + typ + '" is not one of: ' + TYPES.join(' / '));
    if (!cat) bad.push('Category missing');
    else if (!CATEGORIES.includes(cat)) bad.push('Category "' + cat + '" is not valid');
    if (!qty || qty < 1 || isNaN(qty)) bad.push('Quantity must be a whole number of at least 1');
    const uR = resolveBranchUser(g('Recorded By Emp ID'), g('Recorded By'),
      (BRANCHES.includes(br) || br === 'Head Office') ? br : '');
    if (uR.err) bad.push(uR.err);
    else if (!canRecordFor(uR.u)) bad.push(recordDenied(uR.u));
    if (bad.length) { probs.push({ row: line, uid: br || cat || '—', msg: bad.join('; ') }); return; }
    const key = br + '|' + dt;
    if (groups[key] && groups[key].by !== uR.u.id) {
      probs.push({ row: line, uid: br, msg: 'This branch and date is already claimed in this file by ' + groups[key].byName + ' (' + groups[key].by + ')' });
      return;
    }
    groups[key] = groups[key] || {
      branch: br, date: dt, by: uR.u.id, byName: uR.u.name, rows: [], lines: [],
    };
    groups[key].rows.push(line);
    groups[key].lines.push(refInherit({
      id: uid('OL'), type: typ, cat, cap: g('Capacity'), ah: g('AH'),
      make: g('Make') || 'Other', vdc: g('VDC'), code: g('Material Code'),
      qty, uom: g('UOM') || 'Nos', customer: g('Customer Name'), site: g('Site Name'),
      remarks: g('Line Remarks'),
    }, { uidNo: g('UID Number'), siteId: g('Site ID'), atmId: g('ATM ID'),
         caseNo: g('Case / Call Number'), ticket: g('Ticket Number') }));
  });
  const all = Object.values(groups);
  const done = openingDone();
  all.forEach(x => { x.already = (done[x.branch] || []).slice(); });
  return { groups: all, probs };
}

function openingBulkForm() {
  WIZ.ob = null;
  const br = ['Branch', 'BranchTRCE'].includes(ME.role) ? ME.branch : null;
  dialog('Bulk upload — opening stock', `
   <div class="hint" style="margin:0 0 14px">One row per material and kind. Rows for the same
    <b>Branch</b> and <b>As On Date</b> become one posting. Nothing is loaded until you confirm
    the preview, and if a single row is wrong nothing at all is posted.</div>
   <div class="banner" style="margin:0 0 14px"><b>A branch posts its opening stock once</b>
    <p>Posting twice doubles the inventory, which is the most expensive mistake available here.
    If a branch has already posted, the preview says so and the Import button stays locked until
    you tick the box below.</p>
    <p>${br
      ? 'As a branch team member you may upload only rows naming <b>' + esc(ME.id) + ' — ' + esc(ME.name) +
        '</b> at <b>' + esc(br) + '</b>.'
      : 'As HO Admin you may upload on behalf of any branch.'}</p></div>
   <div class="grid g2">
    <div class="fg"><label class="f">Spreadsheet</label>
      <input class="inp" type="file" id="ob_f" accept=".xlsx,.xls,.csv" onchange="openingBulkRead(this)"></div>
    <div class="fg"><label class="f">&nbsp;</label>
      <button class="btn ghost wide" onclick="openingTemplate()">Download blank template</button></div>
   </div>
   <div id="ob_out"><div class="panel">${emptyBox('No file selected', 'Pick the filled template to see a preview.')}</div></div>
   <label class="f" style="display:flex;gap:9px;align-items:center;margin-top:12px">
     <input type="checkbox" id="ob_more" style="width:auto" onchange="openingBulkGate()">
     Add to opening stock that has already been posted for these branches</label>
   <div class="hint" style="margin-top:12px">Each line lands exactly where the same condition would
    land if it had been collected today: <b>Reusable</b> into branch service stock, <b>Scrap</b> into
    the branch scrap store, and <b>Faulty</b> into branch collection inventory to await a TRCE.</div>`,
   `<button class="btn ghost" onclick="closeDlg()">Cancel</button>
    <button class="btn amber" id="ob_go" onclick="openingBulkImport()" disabled>Import</button>`);
}

function openingBulkGate() {
  const go = document.getElementById('ob_go'), g = WIZ.ob || [];
  if (!go) return;
  const more = (document.getElementById('ob_more') || {}).checked;
  const blocked = g.filter(x => x.already.length).length;
  go.disabled = !g.length || (!!blocked && !more);
  go.textContent = !g.length ? 'Nothing to import'
    : (blocked && !more) ? 'Tick the box to add to an existing posting'
    : 'Post ' + g.length + ' branch posting(s)';
}

function openingTemplate() {
  const me = ['Branch', 'BranchTRCE'].includes(ME.role) ? ME : (USERS.find(u => u.role === 'Branch') || ME);
  const row = o => OPEN_COLS.map(c => o[c] !== undefined ? o[c] : '');
  const base = {
    'Branch': me.branch, 'Recorded By Emp ID': me.id, 'Recorded By': me.name,
    'As On Date': today(), 'UOM': 'Nos',
  };
  dl('opening_stock_bulk_template_' + today() + '.csv', [OPEN_COLS,
    row(Object.assign({}, base, { 'Stock Type': 'Reusable', 'Category': 'Battery', 'Capacity': '12 V',
      'AH': '100 AH', 'Make': 'Exide', 'Material Code': 'BAT-12V-100', 'Quantity': 24,
      'Line Remarks': 'Tested, on rack A' })),
    row(Object.assign({}, base, { 'Stock Type': 'Faulty', 'Category': 'Battery', 'Capacity': '12 V',
      'AH': '150 AH', 'Make': 'Amaron', 'Material Code': 'BAT-12V-150', 'Quantity': 9,
      'Line Remarks': 'Awaiting TRCE' })),
    row(Object.assign({}, base, { 'Stock Type': 'Scrap', 'Category': 'UPS', 'Capacity': '3 KVA',
      'Make': 'Prostarm', 'VDC': '72', 'Material Code': 'UPS-3K-72', 'Quantity': 4,
      'Line Remarks': 'Beyond economic repair' })),
  ].map(csvRow).join('\n'));
}

async function openingBulkRead(el) {
  const f = el.files && el.files[0]; if (!f) return;
  const out = document.getElementById('ob_out'), go = document.getElementById('ob_go');
  try {
    let objs = null;
    if (/\.csv$/i.test(f.name)) objs = openingRowsToObjects(parseCSVRows(await f.text()));
    else {
      if (typeof XLSX === 'undefined') throw new Error('Excel reader unavailable — save the sheet as CSV and try again');
      const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array', cellDates: true });
      for (const n of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', blankrows: true, raw: false, dateNF: 'yyyy-mm-dd' });
        const o = openingRowsToObjects(rows); if (o && o.length) { objs = o; break; }
      }
    }
    if (!objs) throw new Error('No sheet in this file has an opening-stock header row — it must carry '
      + 'Branch, Stock Type, Category and Quantity. Use the blank template.');
    const { groups, probs } = groupOpening(objs);
    WIZ.ob = groups; WIZ.obFile = f.name;
    const q = k => groups.reduce((a, g) => a + g.lines.filter(l => l.type === k).reduce((x, l) => x + +l.qty, 0), 0);
    const blocked = groups.filter(g => g.already.length);
    out.innerHTML = `
     <div class="kpis" style="margin-bottom:12px">
      ${kpi('Branch postings', groups.length, objs.length + ' rows read', 'k-teal', 'seeDetail(this)')}
      ${kpi('Reusable', N(q('Reusable')), 'To service stock', 'k-teal', 'seeDetail(this)')}
      ${kpi('Faulty / Scrap', N(q('Faulty')) + ' / ' + N(q('Scrap')), 'To TRCE · to disposal', 'k-amber', 'seeDetail(this)')}
      ${kpi('Rows rejected', probs.length, probs.length ? 'Listed below' : 'None', 'k-' + (probs.length ? 'red' : 'teal'),
        probs.length ? "document.getElementById('obProbs')&&document.getElementById('obProbs').scrollIntoView({behavior:'smooth'})" : null)}
     </div>
     ${blocked.length ? `<div class="banner" style="border-left-color:var(--red);margin-bottom:12px">
       <b>${blocked.length} branch(es) have already posted opening stock</b>
       <p>${blocked.map(b => esc(b.branch) + ' (' + b.already.join(', ') + ')').join('; ')}.
       Importing adds to what is already there rather than replacing it, so the stock would be
       counted twice unless a line really was missed. Tick the box below to go ahead.</p></div>` : ''}
     ${groups.length ? `<div class="section-h" style="margin-top:0">To be posted</div>
      <div class="panel"><div class="tbl-scroll" style="max-height:230px"><table>
       <thead><tr><th>Branch</th><th>As on</th><th>Recorded by</th><th class="num">Lines</th>
        <th class="num">Reusable</th><th class="num">Faulty</th><th class="num">Scrap</th>
        <th class="num">Total</th><th>Rows</th></tr></thead>
       <tbody>${groups.map(g => {
        const qq = k => g.lines.filter(l => l.type === k).reduce((a, l) => a + +l.qty, 0);
        return `<tr><td><b>${esc(g.branch)}</b>${g.already.length ? '<small style="color:var(--red)">already posted</small>' : ''}</td>
         <td class="mono">${fmtD(g.date)}</td>
         <td>${esc(g.byName)}<small class="mono">${esc(g.by)}</small></td>
         <td class="num">${g.lines.length}</td><td class="num">${N(qq('Reusable'))}</td>
         <td class="num">${N(qq('Faulty'))}</td><td class="num">${N(qq('Scrap'))}</td>
         <td class="num"><b>${N(g.lines.reduce((a, l) => a + +l.qty, 0))}</b></td>
         <td><small>${g.rows.join(', ')}</small></td></tr>`;
       }).join('')}</tbody></table></div></div>` : ''}
     ${probs.length ? `<div class="section-h" id="obProbs">Rejected rows</div>
      <div class="panel"><div class="tbl-scroll" style="max-height:160px"><table>
       <thead><tr><th class="num">Row</th><th>Branch</th><th>Problem</th></tr></thead>
       <tbody>${probs.map(x => `<tr><td class="num">${x.row}</td><td>${esc(x.uid)}</td>
         <td style="color:var(--red)">${esc(x.msg)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
    openingBulkGate();
  } catch (e) {
    WIZ.ob = null; if (go) go.disabled = true;
    out.innerHTML = `<div class="panel"><div class="empty"><b>Could not read the file</b>${esc(e.message)}</div></div>`;
  }
}

function openingBulkImport() {
  const groups = WIZ.ob || []; if (!groups.length) return;
  const more = (document.getElementById('ob_more') || {}).checked;
  if (groups.some(g => g.already.length) && !more)
    return toast('Already posted', 'Tick the box to add to an existing posting.');
  let lines = 0, units = 0;
  groups.forEach(g => {
    const b = postOpening({
      branch: g.branch, date: g.date, by: g.by, at: stamp(), remarks: '',
      addMore: !!g.already.length, fileName: WIZ.obFile || '', lines: g.lines,
      rows: g.rows, uploadedBy: ME.id,
    });
    lines += b.lines.length; units += openQty(b);
  });
  WIZ.ob = null; closeDlg(); PAGE = 'opening'; render();
  toast(groups.length + ' branch posting(s) imported',
    lines + ' line(s) · ' + N(units) + ' units loaded into inventory.');
}

