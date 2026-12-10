/**
 * DIG Ledger VRAD -> its own Google Sheet.
 *
 * VRAD is work outside a shift (ER/INPT, Free Rad, Office PF, Office US/CT/MR, Mammo, Back Up).
 * Each phone's "Send VRAD work" adds that day's VRAD work here, apart from shift work, which
 * goes to the other sheet. Set up like the other sheet (see SETUP.md): paste this into a
 * separate spreadsheet's Extensions > Apps Script, set GROUP_CODE, deploy as a web app.
 *
 * It only ever receives options, exam categories, signed times, points and pay: no patient
 * names, no accession numbers. It adds its own tabs:
 *   VRAD Days    one row per radiologist per day per option (exams, points, pay)
 *   VRAD Months  totals per radiologist per month per option (a formula over VRAD Days)
 *   <name>       one tab per radiologist, one row per exam
 * Sending the same day again replaces that day's rows, so a re-send never double counts.
 */

const DAYS_HEAD = ['Date', 'Month', 'Radiologist', 'Option', 'Times', 'Exams', 'Points', 'Rate $', 'Paid per', 'Pay $', 'Sent'];
const EXAM_HEAD = ['Date', 'Time signed', 'Option', 'Category', 'Points', 'Late', 'Pay $', 'How added', 'Sent'];

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const code = PropertiesService.getScriptProperties().getProperty('GROUP_CODE');
    if (!code) return reply({ ok: false, error: 'nocode' });
    if (String(data.code || '').trim().toUpperCase() !== code.trim().toUpperCase()) return reply({ ok: false, error: 'code' });
    if (!data.vrad) return reply({ ok: false, error: 'This is the VRAD sheet: shift work goes to the other sheet.' });
    const who = String(data.who || '').replace(/[^A-Za-z .'-]/g, '').trim().slice(0, 40);
    const day = String(data.day || '');
    if (!who || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return reply({ ok: false, error: 'bad' });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { save(SpreadsheetApp.getActiveSpreadsheet(), who, day, data); } finally { lock.releaseLock(); }
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() { return reply({ ok: true, app: 'DIG Ledger VRAD sheet' }); }

function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function tab(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); }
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
  const now = new Date();
  const days = tab(ss, 'VRAD Days', DAYS_HEAD);
  days.getRange('A:B').setNumberFormat('@');
  dropDay(days, day, 3, who);
  const opts = (d.options || []).map(o => [day, day.slice(0, 7), who, String(o.option || ''), String(o.times || ''), Number(o.exams) || 0,
    Number(o.points) || 0, Number(o.rate) || 0, String(o.per || ''), Number(o.dollars) || 0, now]);
  if (opts.length) days.getRange(days.getLastRow() + 1, 1, opts.length, DAYS_HEAD.length).setValues(opts);
  const last = days.getLastRow();
  if (last > 2) days.getRange(2, 1, last - 1, DAYS_HEAD.length).sort([{ column: 1, ascending: false }, { column: 3, ascending: true }, { column: 4, ascending: true }]);

  const ex = tab(ss, who, EXAM_HEAD);
  ex.getRange('A:A').setNumberFormat('@');
  dropDay(ex, day);
  const rows = (d.rows || []).map(r => [day, r.time || '', r.option || '', r.category || '', Number(r.points) || 0, r.late ? 'yes' : '', Number(r.dollars) || 0, r.source || '', now]);
  if (rows.length) ex.getRange(ex.getLastRow() + 1, 1, rows.length, EXAM_HEAD.length).setValues(rows);

  const m = ss.getSheetByName('VRAD Months') || ss.insertSheet('VRAD Months');
  m.getRange('A1').setFormula('=QUERY(\'VRAD Days\'!A:J,"select B, C, D, count(A), sum(F), sum(G), sum(J) where B is not null group by B, C, D order by B desc, C, D label count(A) \'Days\', sum(F) \'Exams\', sum(G) \'Points\', sum(J) \'Pay $\'",1)');
  m.setFrozenRows(1);
}
