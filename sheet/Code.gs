/**
 * DIG Ledger -> Google Sheet.
 *
 * Paste this into the sheet's Extensions > Apps Script, set a group code (see SETUP.md),
 * and deploy it as a web app. Each phone's "Send to Lisa" then adds that day's work here.
 *
 * It only ever receives exam categories, signed times, points and pay: no patient names,
 * no accession numbers. It adds its own tabs and never touches the sheet's other tabs:
 *   Days    one row per radiologist per day (totals and pay)
 *   Months  totals per radiologist per month (a formula over Days)
 *   <name>  one tab per radiologist, one row per exam
 * It also reads a "Helpers" tab, if there is one: paste the SignUpGenius helper-shift export
 * there (or type a date and a name on each row) and the app shows who the day's helper is.
 * Only the date and the name go to the app, never the email addresses.
 * VRAD work (off-shift: ER/INPT, Free Rad, Office PF, Office US/CT/MR, Mammo, Back Up) goes to
 * its own tabs, apart from shift work:
 *   VRAD Days    one row per radiologist per day per option (exams, points, pay)
 *   VRAD Months  totals per radiologist per month per option
 *   VRAD <name>  one tab per radiologist, one row per VRAD exam
 * Sending the same day again replaces that day's rows, so a re-send never double counts.
 */

const DAYS_HEAD = ['Date', 'Month', 'Radiologist', 'Shift', 'Target', 'Exams', 'Points', 'Over target',
  'Paid pts over target', 'Off-day pts', 'SOS pts at $10', 'SOS times', 'Over cap (not paid)', 'Bonus $', 'Late reads', 'Hardware', 'Sent', 'Helper pts at $7', 'Office X-rays at $7', 'Office US pts at $5'];
const EXAM_HEAD = ['Date', 'Time signed', 'Category', 'Points', 'Late', 'SOS', 'How added', 'Sent', 'Helper', 'Office'];

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const code = PropertiesService.getScriptProperties().getProperty('GROUP_CODE');
    if (!code) return reply({ ok: false, error: 'nocode' });
    if (String(data.code || '').trim().toUpperCase() !== code.trim().toUpperCase()) return reply({ ok: false, error: 'code' });
    if (data.action === 'helpers') return reply({ ok: true, helpers: helpers(SpreadsheetApp.getActiveSpreadsheet()) });
    const who = String(data.who || '').replace(/[^A-Za-z .'-]/g, '').trim().slice(0, 40);
    // VRAD work sends its day as vday, so a sheet still on an older script (no VRAD tabs)
    // turns it away instead of saving it over the shift day.
    const day = String((data.vrad ? data.vday : data.day) || '');
    if (!who || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return reply({ ok: false, error: 'bad' });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { (data.vrad ? saveVrad : save)(SpreadsheetApp.getActiveSpreadsheet(), who, day, data); } finally { lock.releaseLock(); }
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() { return reply({ ok: true, app: 'DIG Ledger sheet' }); }

// The Helpers tab: { 'YYYY-MM-DD': 'First Last' }, '' for a shift nobody signed up for.
// Takes SignUpGenius's export as pasted (start time, end time, qty, item, first, last, email, ...)
// or simply a date and a name on each row.
function helpers(ss) {
  const sh = ss.getSheetByName('Helpers'); const out = {};
  if (!sh || sh.getLastRow() < 1) return out;
  const vals = sh.getRange(1, 1, sh.getLastRow(), Math.min(sh.getLastColumn(), 6)).getDisplayValues();
  const dateOf = (v) => {
    let m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
    m = String(v).match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[0] : null;
  };
  vals.forEach(r => {
    const d = dateOf(r[0]); if (!d) return;
    let name = [r[4], r[5]].join(' ').trim();
    if (!name && r[1] && !dateOf(r[1])) name = String(r[1]).trim();
    name = name.replace(/[^A-Za-z .'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (out[d] && !name) return;
    out[d] = out[d] && name && out[d] !== name ? out[d] + ' & ' + name : name || out[d] || '';
  });
  return out;
}

function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function tab(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); }
  // Keep the header current when columns are added in a new version.
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  return sh;
}

// Delete rows whose first column is `day` (and, if given, whose column `col` is `val`).
function dropDay(sh, day, col, val) {
  const n = sh.getLastRow(); if (n < 2) return;
  const vals = sh.getRange(2, 1, n - 1, Math.max(col || 1, 1)).getDisplayValues();
  for (let i = vals.length - 1; i >= 0; i--) if (vals[i][0] === day && (!col || vals[i][col - 1] === val)) sh.deleteRow(i + 2);
}

function save(ss, who, day, d) {
  const s = d.summary || {}, now = new Date();
  const days = tab(ss, 'Days', DAYS_HEAD);
  days.getRange('A:B').setNumberFormat('@');
  dropDay(days, day, 3, who);
  days.appendRow([day, day.slice(0, 7), who, s.shift || '', s.target == null ? 'off' : s.target, s.exams || 0, s.points || 0,
    s.target == null ? '' : s.over || 0, s.paidPts || 0, s.offPts || 0, s.sosPts || 0, s.sosTimes || '', s.past || 0, s.dollars || 0, s.late || 0, s.hardware || 0, now, s.helperPts || 0, s.officeXrays || 0, s.officeUsPts || 0]);
  const last = days.getLastRow();
  if (last > 2) days.getRange(2, 1, last - 1, DAYS_HEAD.length).sort([{ column: 1, ascending: false }, { column: 3, ascending: true }]);

  const ex = tab(ss, who, EXAM_HEAD);
  ex.getRange('A:A').setNumberFormat('@');
  dropDay(ex, day);
  const rows = (d.rows || []).map(r => [day, r.time || '', r.category || '', Number(r.points) || 0, r.late ? 'yes' : '', r.sos ? 'yes' : '', r.source || '', now, r.helper ? 'yes' : '', r.office === 'xray' ? 'X-ray $7' : r.office === 'us' ? 'US $5/pt' : '']);
  if (rows.length) ex.getRange(ex.getLastRow() + 1, 1, rows.length, EXAM_HEAD.length).setValues(rows);

  const m = ss.getSheetByName('Months') || ss.insertSheet('Months');
  m.getRange('A1').setFormula('=QUERY(Days!A:T,"select B, C, count(A), sum(F), sum(G), sum(I), sum(J), sum(K), sum(R), sum(S), sum(T), sum(M), sum(N), sum(O) where B is not null group by B, C order by B desc, C label count(A) \'Days\', sum(F) \'Exams\', sum(G) \'Points\', sum(I) \'Paid pts over target\', sum(J) \'Off-day pts\', sum(K) \'SOS pts\', sum(R) \'Helper pts\', sum(S) \'Office X-rays\', sum(T) \'Office US pts\', sum(M) \'Over cap\', sum(N) \'Bonus $\', sum(O) \'Late reads\'",1)');
  m.setFrozenRows(1);

}

const VRAD_DAYS_HEAD = ['Date', 'Month', 'Radiologist', 'Option', 'Times', 'Exams', 'Points', 'Rate $', 'Paid per', 'Pay $', 'Sent'];
const VRAD_EXAM_HEAD = ['Date', 'Time signed', 'Option', 'Category', 'Points', 'Late', 'Pay $', 'How added', 'Sent'];

function saveVrad(ss, who, day, d) {
  const now = new Date();
  const days = tab(ss, 'VRAD Days', VRAD_DAYS_HEAD);
  days.getRange('A:B').setNumberFormat('@');
  dropDay(days, day, 3, who);
  const opts = (d.options || []).map(o => [day, day.slice(0, 7), who, String(o.option || ''), String(o.times || ''), Number(o.exams) || 0,
    Number(o.points) || 0, Number(o.rate) || 0, String(o.per || ''), Number(o.dollars) || 0, now]);
  if (opts.length) days.getRange(days.getLastRow() + 1, 1, opts.length, VRAD_DAYS_HEAD.length).setValues(opts);
  const last = days.getLastRow();
  if (last > 2) days.getRange(2, 1, last - 1, VRAD_DAYS_HEAD.length).sort([{ column: 1, ascending: false }, { column: 3, ascending: true }, { column: 4, ascending: true }]);

  const ex = tab(ss, 'VRAD ' + who, VRAD_EXAM_HEAD);
  ex.getRange('A:A').setNumberFormat('@');
  dropDay(ex, day);
  const rows = (d.rows || []).map(r => [day, r.time || '', r.option || '', r.category || '', Number(r.points) || 0, r.late ? 'yes' : '', Number(r.dollars) || 0, r.source || '', now]);
  if (rows.length) ex.getRange(ex.getLastRow() + 1, 1, rows.length, VRAD_EXAM_HEAD.length).setValues(rows);

  const m = ss.getSheetByName('VRAD Months') || ss.insertSheet('VRAD Months');
  m.getRange('A1').setFormula('=QUERY(\'VRAD Days\'!A:J,"select B, C, D, count(A), sum(F), sum(G), sum(J) where B is not null group by B, C, D order by B desc, C, D label count(A) \'Days\', sum(F) \'Exams\', sum(G) \'Points\', sum(J) \'Pay $\'",1)');
  m.setFrozenRows(1);
}
