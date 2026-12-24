// Copyright (c) 2026 Manish Jani, Doctors Imaging Group, Gainesville, FL. All rights reserved. Not licensed for use, copying or changes without written permission.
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
 *   Exams   everyone's exams, one row per exam, with a Radiologist column
 * It also keeps a "Helpers" tab: with the SignUpGenius sign-up's link in B1, it reads who signed up
 * for each helper evening (the helper shift's base pay goes only to them) and the app shows who the
 * day's helper is.
 * Only the date and the name go to the app, never the email addresses.
 * VRAD work (off-shift: ER/INPT, Free Rad, Office PF, Office US/CT/MR, Mammo, Back Up) goes to
 * its own tabs, apart from shift work:
 *   VRAD Days    one row per radiologist per day per option (exams, points, pay)
 *   VRAD Months  totals per radiologist per month per option
 *   VRAD Exams   everyone's VRAD exams, one row per exam, with a Radiologist column
 * Pay tabs, one set per pay period (the 21st to the 20th), named for the month it ends in:
 *   Points <Month Year>        points over target per radiologist per day, and their pay
 *   VRAD <Month Year>          VRAD pay per radiologist per day: DIG (office US/CT/MR), DIG XR
 *                              (office X-rays), IP/ER, Backup, MG, Free
 *   Helper Shift <Month Year>  helper points per weekend day, point pay, shifts and base pay
 *   Pay Summary <Month Year>   that period's rates, and one row per radiologist with all pay owed
 *                              (shift, VRAD, helper, on-site, drive and shift diff)
 *   Pay Rates                  rates for new pay periods (each period keeps its own copy)
 *   Schedule                   the group schedule (from the app's schedule.csv), one row per
 *                              radiologist per day with its on-site, drive and shift diff pay
 * They're formulas over Days and VRAD Days, made when a day is first sent, so they stay current
 * when a day is sent again. Notes typed into them are kept. DIG Ledger → Build pay tabs makes
 * them for days sent before this version; DIG Ledger → Lock this month turns a paid month into
 * fixed numbers and hides all but its Pay Summary.
 * Sending the same day again replaces that day's rows, so a re-send never double counts.
 */

const DAYS_HEAD = ['Date', 'Month', 'Radiologist', 'Shift', 'Target', 'Exams', 'Points', 'Over target',
  'Paid pts over target', 'Off-day pts', 'SOS pts at $10', 'SOS times', 'Over cap (not paid)', 'Bonus $', 'Late reads', 'Hardware', 'Sent', 'Helper pts at $7', 'Office X-rays at $7', 'Office US pts at $5', 'On-site $', 'Drive $', 'Shift diff $'];
const EXAM_HEAD = ['Date', 'Time signed', 'Category', 'Points', 'Late', 'SOS', 'How added', 'Sent', 'Helper', 'Office'];
// Everyone's exams share one tab, with a Radiologist column to filter by.
const ALL_EXAM_HEAD = ['Date', 'Radiologist'].concat(EXAM_HEAD.slice(1), ['Done', 'Priority']);

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const code = PropertiesService.getScriptProperties().getProperty('GROUP_CODE');
    if (!code) return reply({ ok: false, error: 'nocode' });
    if (String(data.code || '').trim().toUpperCase() !== code.trim().toUpperCase()) return reply({ ok: false, error: 'code' });
    if (data.action === 'helpers') { const ss = SpreadsheetApp.getActiveSpreadsheet(); return reply({ ok: true, helpers: helpers(ss), swaps: swaps(ss) }); }
    if (data.action === 'swap' || data.action === 'unswap') {
      const lock = LockService.getScriptLock(); lock.waitLock(20000);
      try { return reply(data.action === 'swap' ? addSwap(SpreadsheetApp.getActiveSpreadsheet(), data) : undoSwap(SpreadsheetApp.getActiveSpreadsheet(), data)); }
      finally { lock.releaseLock(); }
    }
    const who = String(data.who || '').replace(/[^A-Za-z .'-]/g, '').trim().slice(0, 40);
    // VRAD work sends its day as vday, so a sheet still on an older script (no VRAD tabs)
    // turns it away instead of saving it over the shift day.
    const day = String((data.vrad ? data.vday : data.day) || '');
    if (!who || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return reply({ ok: false, error: 'bad' });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      (data.vrad ? saveVrad : save)(ss, who, day, data);
      payTabs(ss, day, [who]);
      try { paceReview(ss, { who: who, day: day }); } catch (e) {}
      try { if (!data.vrad) readingOrder(ss, day); } catch (e) {}
    } finally { lock.releaseLock(); }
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

// The helper sign-up on SignUpGenius: paste its link (https://www.signupgenius.com/go/...) into
// cell B1 of the Helpers tab. The script reads who signed up for each evening into that tab
// (date and last name only; never emails), at most every few hours on a send and every time
// DIG Ledger → Build pay tabs runs. Dates the sign-up no longer shows are kept as they were.
// The helper shift's base pay goes only to the person signed up for that date.
const HELPERS_HEAD = ['Date', 'Helper (from SignUpGenius)'];
function loadHelpers(ss, force) {
  let sh = ss.getSheetByName('Helpers');
  if (!sh) { sh = ss.insertSheet('Helpers'); sh.getRange(1, 1).setValue('SignUpGenius link'); }
  const url = String(sh.getRange(1, 2).getDisplayValues()[0][0] || '').trim();
  const m = /signupgenius\.com\/go\/([A-Za-z0-9_-]+)/.exec(url); if (!m) return;
  const props = PropertiesService.getScriptProperties(), at = Number(props.getProperty('HELPERS_AT') || 0);
  if (!force && Date.now() - at < 6 * 3600 * 1000) return;
  let data;
  try {
    const res = UrlFetchApp.fetch('https://www.signupgenius.com/SUGboxAPI.cfm?go=s.getSignupInfo', { method: 'post', contentType: 'application/json',
      payload: JSON.stringify({ forSignUpView: true, urlid: m[1] }), muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return;
    data = (JSON.parse(res.getContentText()) || {}).DATA;
  } catch (e) { return; }
  if (!data || !data.slots) return;
  const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const isoOf = (t) => { const x = /^([A-Za-z]+),? (\d{1,2}) (\d{4})/.exec(String(t || '')); return x && MON[x[1].toLowerCase()] ? x[3] + '-' + String(MON[x[1].toLowerCase()]).padStart(2, '0') + '-' + x[2].padStart(2, '0') : null; };
  const slotDay = {}, fresh = {};
  Object.keys(data.slots).forEach(k => { const sl = data.slots[k], d = isoOf(sl.starttime); if (!d) return;
    fresh[d] = fresh[d] || []; (sl.items || []).forEach(it => { slotDay[it.slotitemid] = d; }); });
  const parts = data.participants || {};
  Object.keys(parts).forEach(k => [].concat(parts[k]).forEach(x => {
    const d = x && slotDay[x.slotitemid]; if (!d) return;
    let n = String(x.lastname || x.nonmembername || '').replace(/[^A-Za-z .'-]/g, '').trim(); if (!n) return;
    n = n.charAt(0).toUpperCase() + n.slice(1);
    if (fresh[d].indexOf(n) < 0) fresh[d].push(n); }));
  // Keep earlier dates already on the tab; the sign-up's own dates replace theirs (a swap, a late sign-up).
  const keep = {};
  if (sh.getLastRow() > 2) sh.getRange(3, 1, sh.getLastRow() - 2, 2).getDisplayValues().forEach(r => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(r[0]) && !(r[0] in fresh) && r[1]) (keep[r[0]] = keep[r[0]] || []).push(r[1]); });
  const rows = [];
  Object.keys(keep).concat(Object.keys(fresh)).sort().forEach(d => (fresh[d] || keep[d]).forEach(n => rows.push([d, n])));
  sh.getRange(1, 1).setValue('SignUpGenius link').setFontWeight('bold');
  sh.getRange(2, 1, 1, 2).setValues([HELPERS_HEAD]).setFontWeight('bold');
  if (sh.getLastRow() > 2) sh.getRange(3, 1, sh.getLastRow() - 2, Math.max(sh.getLastColumn(), 2)).clearContent();
  sh.getRange('A:A').setNumberFormat('@');
  if (rows.length) sh.getRange(3, 1, rows.length, 2).setValues(rows);
  sh.setFrozenRows(2);
  props.setProperty('HELPERS_AT', String(Date.now()));
}
// Signed-up helpers in a pay period, up to today.
function helperNames(ss, p) {
  const sh = ss.getSheetByName('Helpers'); if (!sh || sh.getLastRow() < 3) return [];
  const from = iso(p.days[0]), to = iso(p.days[p.days.length - 1]), now = iso(new Date()), out = [];
  sh.getRange(3, 1, sh.getLastRow() - 2, 2).getDisplayValues().forEach(r => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(r[0]) && r[0] >= from && r[0] <= to && r[0] <= now && r[1] && out.indexOf(r[1]) < 0) out.push(r[1]); });
  return out.sort();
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
  // A day's rows were sent together, so they sit together: delete each run in one go.
  for (let i = vals.length - 1; i >= 0; i--) {
    if (!(vals[i][0] === day && (!col || vals[i][col - 1] === val))) continue;
    let j = i; while (j > 0 && vals[j - 1][0] === day && (!col || vals[j - 1][col - 1] === val)) j--;
    sh.deleteRows(j + 2, i - j + 1); i = j;
  }
}

// Older scripts kept each radiologist's exams on a tab of their own ("Ware", "VRAD Ware"). Move
// those rows into the shared Exams and VRAD Exams tabs, with the name, and remove the old tabs.
const KNOWN_TABS = ['Schedule', 'Days', 'VRAD Days', 'Months', 'VRAD Months', 'Pay Rates', 'Helpers', 'Exams', 'VRAD Exams', 'Swaps', 'Pace review', 'Reading order'];
function combineExamTabs(ss) {
  ss.getSheets().forEach(sh => {
    const name = sh.getName();
    if (KNOWN_TABS.indexOf(name) >= 0 || KINDS.some(k => name.indexOf(k) === 0 && /^[A-Z][a-z]+ \d{4}$/.test(name.slice(k.length)))) return;
    const w = sh.getLastColumn(), n = sh.getLastRow(); if (w < 4 || n < 1) return;
    const head = sh.getRange(1, 1, 1, w).getDisplayValues()[0];
    const vrad = /^VRAD /.test(name) && head[1] === 'Time signed' && head[2] === 'Option' && head[3] === 'Category';
    const plain = !vrad && head[1] === 'Time signed' && head[2] === 'Category' && head[3] === 'Points';
    if (!vrad && !plain) return;
    const who = vrad ? name.slice(5) : name, H = vrad ? ALL_VRAD_EXAM_HEAD : ALL_EXAM_HEAD, old = vrad ? VRAD_EXAM_HEAD : EXAM_HEAD;
    const to = tab(ss, vrad ? 'VRAD Exams' : 'Exams', H); to.getRange('A:A').setNumberFormat('@');
    if (n > 1) {
      const rows = sh.getRange(2, 1, n - 1, w).getValues().filter(r => r[0] !== '').map(r => {
        const by = {}; head.forEach((h, i) => { by[h] = r[i]; });
        return [String(r[0]), who].concat(old.slice(1).map(h => by[h] == null ? '' : by[h])); });
      if (rows.length) to.getRange(to.getLastRow() + 1, 1, rows.length, H.length).setValues(rows);
    }
    ss.deleteSheet(sh);
  });
}

function save(ss, who, day, d) {
  const s = d.summary || {}, now = new Date();
  const days = tab(ss, 'Days', DAYS_HEAD);
  days.getRange('A:B').setNumberFormat('@');
  dropDay(days, day, 3, who);
  days.appendRow([day, day.slice(0, 7), who, s.shift || '', s.target == null ? 'off' : s.target, s.exams || 0, s.points || 0,
    s.target == null ? '' : s.over || 0, s.paidPts || 0, s.offPts || 0, s.sosPts || 0, s.sosTimes || '', s.past || 0, s.dollars || 0, s.late || 0, s.hardware || 0, now, s.helperPts || 0, s.officeXrays || 0, s.officeUsPts || 0, s.onsite || 0, s.drive || 0, s.shiftDiff || 0]);
  const last = days.getLastRow();
  if (last > 2) days.getRange(2, 1, last - 1, DAYS_HEAD.length).sort([{ column: 1, ascending: false }, { column: 3, ascending: true }]);

  combineExamTabs(ss);
  const ex = tab(ss, 'Exams', ALL_EXAM_HEAD);
  ex.getRange('A:A').setNumberFormat('@');
  dropDay(ex, day, 2, who);
  const rows = (d.rows || []).map(r => [day, who, r.time || '', r.category || '', Number(r.points) || 0, r.late ? 'yes' : '', r.sos ? 'yes' : '', r.source || '', now, r.helper ? 'yes' : '', r.office === 'xray' ? 'X-ray $7' : r.office === 'us' ? 'US $5/pt' : '', r.done || '', r.priority || '']);
  if (rows.length) ex.getRange(ex.getLastRow() + 1, 1, rows.length, ALL_EXAM_HEAD.length).setValues(rows);

  const m = ss.getSheetByName('Months') || ss.insertSheet('Months');
  m.getRange('A1').setFormula('=QUERY(Days!A:W,"select B, C, count(A), sum(F), sum(G), sum(I), sum(J), sum(K), sum(R), sum(S), sum(T), sum(M), sum(N), sum(O), sum(U), sum(V), sum(W) where B is not null group by B, C order by B desc, C label count(A) \'Days\', sum(F) \'Exams\', sum(G) \'Points\', sum(I) \'Paid pts over target\', sum(J) \'Off-day pts\', sum(K) \'SOS pts\', sum(R) \'Helper pts\', sum(S) \'Office X-rays\', sum(T) \'Office US pts\', sum(M) \'Over cap\', sum(N) \'Bonus $\', sum(O) \'Late reads\', sum(U) \'On-site $\', sum(V) \'Drive $\', sum(W) \'Shift diff $\'",1)');
  m.setFrozenRows(1);

}

const VRAD_DAYS_HEAD = ['Date', 'Month', 'Radiologist', 'Option', 'Times', 'Exams', 'Points', 'Rate $', 'Paid per', 'Pay $', 'Sent'];
const VRAD_EXAM_HEAD = ['Date', 'Time signed', 'Option', 'Category', 'Points', 'Late', 'Pay $', 'How added', 'Sent'];
const ALL_VRAD_EXAM_HEAD = ['Date', 'Radiologist'].concat(VRAD_EXAM_HEAD.slice(1));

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

  combineExamTabs(ss);
  const ex = tab(ss, 'VRAD Exams', ALL_VRAD_EXAM_HEAD);
  ex.getRange('A:A').setNumberFormat('@');
  dropDay(ex, day, 2, who);
  const rows = (d.rows || []).map(r => [day, who, r.time || '', r.option || '', r.category || '', Number(r.points) || 0, r.late ? 'yes' : '', Number(r.dollars) || 0, r.source || '', now]);
  if (rows.length) ex.getRange(ex.getLastRow() + 1, 1, rows.length, ALL_VRAD_EXAM_HEAD.length).setValues(rows);

  const m = ss.getSheetByName('VRAD Months') || ss.insertSheet('VRAD Months');
  m.getRange('A1').setFormula('=QUERY(\'VRAD Days\'!A:J,"select B, C, D, count(A), sum(F), sum(G), sum(J) where B is not null group by B, C, D order by B desc, C, D label count(A) \'Days\', sum(F) \'Exams\', sum(G) \'Points\', sum(J) \'Pay $\'",1)');
  m.setFrozenRows(1);
}

// ---------- pay tabs ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The pay period a day falls in: the 21st of one month to the 20th of the next, named for the second.
function period(day) {
  const [y, m, d] = day.split('-').map(Number);
  const end = new Date(y, m - 1 + (d > 20 ? 1 : 0), 20), start = new Date(end.getFullYear(), end.getMonth() - 1, 21);
  const days = []; for (let t = new Date(start); t <= end; t.setDate(t.getDate() + 1)) days.push(new Date(t));
  return { name: MONTHS[end.getMonth()] + ' ' + end.getFullYear(), days,
    label: 'pay period ' + (start.getMonth() + 1) + '/' + start.getDate() + '/' + start.getFullYear() + ' – ' + (end.getMonth() + 1) + '/20/' + end.getFullYear() };
}
const dateF = (t) => '=DATE(' + t.getFullYear() + ',' + (t.getMonth() + 1) + ',' + t.getDate() + ')';
const iso = (t) => t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
const col = (n) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const HIDE_ZERO = '0;-0;;@', MONEY = '$#,##0;-$#,##0;;@';

// One tab of rates every pay tab reads.
const RATES = [['Shift points over target, $ per point', 7], ['Helper shift, $ per point', 7], ['Helper shift, base pay per shift', 700]];
function ratesTab(ss) {
  let sh = ss.getSheetByName('Pay Rates');
  if (!sh) {
    sh = ss.insertSheet('Pay Rates');
    sh.getRange(1, 1, 1, 2).setValues([['Rate', 'Amount']]).setFontWeight('bold');
    sh.getRange(2, 1, RATES.length, 2).setValues(RATES);
    sh.getRange(2, 2, RATES.length, 1).setNumberFormat('$#,##0');
    sh.getRange(RATES.length + 3, 1).setValue('Rates for new pay periods. Each period keeps its own copy at the top of its Pay Summary tab: change it there to change that period. VRAD pay comes from the app, at each option\'s rate.');
    sh.setColumnWidth(1, 300);
  }
  return sh;
}
// Each month reads the rates kept on its own Pay Summary tab (copied from Pay Rates when the
// month is made), so changing Pay Rates later never changes a month already worked.
const rateRef = (p, k) => "'Pay Summary " + p.name + "'!$B$" + (3 + k);

// The radiologists named in row `row` from column 2 up to (not including) the column headed `stop`.
function namesIn(sh, row, stop, step) {
  const w = sh.getLastColumn(); if (w < 2) return { names: [], stopCol: 2 };
  const v = sh.getRange(row, 1, 1, w).getDisplayValues()[0];
  let stopCol = v.indexOf(stop) + 1; if (!stopCol) stopCol = w + 1;
  const names = []; for (let c = 2; c < stopCol; c += step) if (v[c - 1]) names.push(v[c - 1]);
  return { names, stopCol };
}
// Rows of a tab whose first column is a date: [{ r, day }], and the row labelled `label`.
function dateRows(sh) {
  const n = sh.getLastRow(); if (n < 3) return [];
  return sh.getRange(1, 1, n, 1).getFormulas().map((x, i) => ({ r: i + 1, m: /^=DATE\((\d+),(\d+),(\d+)\)$/i.exec(x[0]) }))
    .filter(x => x.m).map(x => ({ r: x.r, day: x.m[1] + '-' + x.m[2].padStart(2, '0') + '-' + x.m[3].padStart(2, '0') }));
}
const rowOf = (sh, label) => sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().findIndex(x => x[0] === label) + 1;

function payTabs(ss, day, who) {
  tab(ss, 'Days', DAYS_HEAD); tab(ss, 'VRAD Days', VRAD_DAYS_HEAD); ratesTab(ss);
  const p = period(day);
  // A locked (paid) month is fixed numbers: the day is still saved in Days, but its pay tabs stay as paid.
  const sum = ss.getSheetByName('Pay Summary ' + p.name);
  if (sum && /LOCKED/.test(sum.getRange(1, 1).getDisplayValues()[0][0])) return;
  const fresh = !sum;
  summaryTab(ss, p);
  loadSchedule(ss, false); loadHelpers(ss, false);
  const signed = helperNames(ss, p);
  helperTab(ss, p, who.concat(signed), day); vradTab(ss, p, who); pointsTab(ss, p, who);
  summaryNames(ss, p, who.concat(scheduledNames(ss, p), signed));
  if (fresh) tidyTabs(ss);
}

// Pay Summary <Month>: this period's rates, then one row per radiologist with everything owed.
const SUM_HEAD = ['Radiologist', 'Shift points', 'Shift pay', 'DIG', 'DIG XR', 'IP/ER', 'Backup', 'MG', 'Free', 'VRAD pay', 'Helper points', 'Helper shifts', 'Helper pay', 'On-site', 'Drive', 'Shift diff', 'Total owed'];
const SUM_ROW = 8; // first radiologist row
function summaryTab(ss, p) {
  const title = 'Pay Summary ' + p.name; let sh = ss.getSheetByName(title);
  if (sh) return sh;
  sh = ss.insertSheet(title, 0);
  sh.getRange(1, 1).setValue('Pay summary · ' + p.label).setFontWeight('bold');
  sh.getRange(2, 1).setValue('Rates for this pay period (copied from Pay Rates when it began; change them here for this period only)').setFontStyle('italic');
  const src = ratesTab(ss).getRange(2, 1, RATES.length, 2).getValues();
  sh.getRange(3, 1, RATES.length, 2).setValues(src);
  sh.getRange(3, 2, RATES.length, 1).setNumberFormat('$#,##0');
  sh.getRange(SUM_ROW - 1, 1, 1, SUM_HEAD.length).setValues([SUM_HEAD]).setFontWeight('bold');
  sh.getRange(SUM_ROW, 1).setValue('Total');
  sh.setFrozenRows(SUM_ROW - 1); sh.setColumnWidth(1, 300);
  return sh;
}
function summaryNames(ss, p, who) {
  const sh = ss.getSheetByName('Pay Summary ' + p.name);
  const n = sh.getLastRow(), have = sh.getRange(SUM_ROW, 1, Math.max(n - SUM_ROW + 1, 1), 1).getDisplayValues().map(x => x[0]);
  let totRow = SUM_ROW + have.indexOf('Total');
  // A row for someone not paid on-site, drive or shift diff who has never sent anything (added from
  // the schedule by an older version) is taken off.
  const sent = (t) => { const x = ss.getSheetByName(t); return x && x.getLastRow() > 1 ? x.getRange(2, 3, x.getLastRow() - 1, 1).getDisplayValues().map(r => r[0]) : []; };
  const anySent = sent('Days').concat(sent('VRAD Days'));
  for (let i = totRow - SUM_ROW - 1; i >= 0; i--) {
    const w = have[i];
    if (w && NO_EXTRAS.indexOf(w.toLowerCase()) >= 0 && anySent.indexOf(w) < 0 && who.indexOf(w) < 0) { sh.deleteRow(SUM_ROW + i); have.splice(i, 1); totRow--; }
  }
  const names = have.slice(0, totRow - SUM_ROW).filter(Boolean);
  const add = who.filter((w, i) => names.indexOf(w) < 0 && who.indexOf(w) === i);
  if (add.length) {
    sh.insertRowsBefore(totRow, add.length);
    sh.getRange(totRow, 1, add.length, 1).setValues(add.map(w => [w]));
    totRow += add.length;
  }
  // Every row's formulas are written each time, so a tab made by an older script gets the
  // newer columns (On-site, Drive, Shift diff) too.
  const all = names.concat(add), W = SUM_HEAD.length;
  sh.getRange(SUM_ROW - 1, 1, 1, W).setValues([SUM_HEAD]).setFontWeight('bold');
  // The names stay in view while scrolling right, and the header stays in view while scrolling down.
  sh.setFrozenRows(SUM_ROW - 1); sh.setFrozenColumns(1);
  const P = "'Points " + p.name + "'!", V = "'VRAD " + p.name + "'!", H = "'Helper Shift " + p.name + "'!";
  const at = (T, label, nameRow, r, k) => '=IFERROR(INDEX(' + T + '$A:$ZZ,MATCH("' + label + '",' + T + '$A:$A,0),MATCH($A' + r + ',' + T + '$' + nameRow + ':$' + nameRow + ',0)' + (k ? '+' + k : '') + '),0)';
  // On-site, drive and shift diff dollars: summed from the Days tab over the pay period.
  const from = iso(p.days[0]), to = iso(p.days[p.days.length - 1]);
  // From the Schedule tab: everyone scheduled, sent or not, for days of the period up to today.
  const days = (c, r) => '=SUM(IFERROR(FILTER(Schedule!$' + c + '$2:$' + c + ',Schedule!$B$2:$B=$A' + r + ',Schedule!$A$2:$A>="' + from + '",Schedule!$A$2:$A<="' + to + '",Schedule!$A$2:$A<=TEXT(TODAY(),"yyyy-mm-dd")),0))';
  if (all.length) sh.getRange(SUM_ROW, 2, all.length, W - 1).setFormulas(all.map((_, i) => { const r = SUM_ROW + i; return [
    at(P, 'Total Points', 2, r), at(P, 'Total Pay', 2, r),
    at(V, 'Total Pay', 1, r), at(V, 'Total Pay', 1, r, 1), at(V, 'Total Pay', 1, r, 2), at(V, 'Total Pay', 1, r, 3), at(V, 'Total Pay', 1, r, 4), at(V, 'Total Pay', 1, r, 5),
    '=SUM(D' + r + ':I' + r + ')', at(H, 'Total Points', 2, r), at(H, 'Shifts Worked', 2, r), at(H, 'Total Pay', 2, r),
    days('D', r), days('E', r), days('F', r), '=C' + r + '+J' + r + '+M' + r + '+N' + r + '+O' + r + '+P' + r]; }));
  const first = SUM_ROW, last = totRow - 1;
  sh.getRange(totRow, 1).setValue('Total');
  sh.getRange(totRow, 2, 1, W - 1).setFormulas([SUM_HEAD.slice(1).map((_, k) => all.length ? '=SUM(' + col(k + 2) + first + ':' + col(k + 2) + last + ')' : '')]);
  sh.getRange(first, 2, totRow - first + 1, W - 1).setNumberFormat(MONEY);
  [2, 11, 12].forEach(c => sh.getRange(first, c, totRow - first + 1, 1).setNumberFormat('0'));
  // Names stay plain (inserted rows can pick up the Total row's bold); totals and Total owed are bold.
  sh.getRange(first, 1, totRow - first, W).setFontWeight('normal');
  sh.getRange(totRow, 1, 1, W).setFontWeight('bold');
  sh.getRange(first, W, totRow - first + 1, 1).setFontWeight('bold');
}

// Newest pay period first (Summary, Points, VRAD, Helper Shift), one tab color per period; then
// Pay Rates and the data tabs. A locked (paid) month's tabs other than its Pay Summary are hidden.
const KINDS = ['Pay Summary ', 'Points ', 'VRAD ', 'Helper Shift '];
const TAB_COLORS = ['#0f6e6e', '#6b4fbb', '#b5651d', '#2e7d32', '#c0392b', '#1f5fa8'];
function tidyTabs(ss) {
  const all = ss.getSheets().map(s => s.getName()), months = {};
  all.forEach(n => KINDS.forEach(k => { const m = n.indexOf(k) === 0 && /^([A-Z][a-z]+) (\d{4})$/.exec(n.slice(k.length));
    if (m && MONTHS.indexOf(m[1]) >= 0) months[n.slice(k.length)] = Number(m[2]) * 12 + MONTHS.indexOf(m[1]); }));
  const order = [];
  Object.keys(months).sort((a, b) => months[b] - months[a]).forEach(m => KINDS.forEach(k => { if (all.indexOf(k + m) >= 0) order.push(k + m); }));
  ['Pay Rates', 'Days', 'Exams', 'VRAD Days', 'VRAD Exams', 'Months', 'VRAD Months', 'Schedule', 'Swaps', 'Helpers', 'Pace review', 'Reading order'].forEach(n => { if (all.indexOf(n) >= 0) order.push(n); });
  all.forEach(n => { if (order.indexOf(n) < 0) order.push(n); });
  order.forEach((n, i) => { const sh = ss.getSheetByName(n); ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); });
  Object.keys(months).forEach(m => { const c = TAB_COLORS[months[m] % TAB_COLORS.length]; KINDS.forEach(k => { const sh = ss.getSheetByName(k + m); if (sh) sh.setTabColor(c); }); });
  ss.setActiveSheet(ss.getSheetByName(order[0]));
}

// Lock a paid month: its four pay tabs become fixed numbers, so later sends or rate changes
// can't move them. Run it from any of that month's tabs.
function lockMonth() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), ui = SpreadsheetApp.getUi(), name = ss.getActiveSheet().getName();
  const k = KINDS.find(k => name.indexOf(k) === 0), m = k && name.slice(k.length);
  if (!m || !ss.getSheetByName('Pay Summary ' + m)) return ui.alert('Open one of the month\'s pay tabs (Pay Summary, Points, VRAD or Helper Shift) first.');
  const sum = ss.getSheetByName('Pay Summary ' + m);
  if (/LOCKED/.test(sum.getRange(1, 1).getDisplayValues()[0][0])) return ui.alert(m + ' is already locked.');
  if (ui.alert('Lock ' + m + '?', 'Its pay tabs become fixed numbers. Days sent later for this period still go to Days and VRAD Days, but these tabs won\'t change. This can\'t be undone from the menu.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const tabs = KINDS.map(k => ss.getSheetByName(k + m)).filter(Boolean);
  const vals = tabs.map(sh => sh.getLastRow() && sh.getLastColumn() ? sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues() : null);
  tabs.forEach((sh, i) => { if (vals[i]) sh.getRange(1, 1, vals[i].length, vals[i][0].length).setValues(vals[i]); });
  sum.getRange(1, 1).setValue(sum.getRange(1, 1).getDisplayValues()[0][0] + ' · LOCKED (paid)');
  // Paid months stay out of the way: only their Pay Summary stays in view (View → Hidden sheets shows the rest).
  tabs.forEach(sh => { if (sh !== sum) sh.hideSheet(); });
  ui.alert(m + ' is locked.');
}

const daysSum = (c, r, name) => 'SUMIFS(Days!$' + c + ':$' + c + ',Days!$A:$A,TEXT($A' + r + ',"yyyy-mm-dd"),Days!$C:$C,' + name + ')';

// Points <Month>: points over target (already capped) per radiologist per day.
function pointsTab(ss, p, who) {
  const title = 'Points ' + p.name; let sh = ss.getSheetByName(title);
  if (!sh) {
    sh = ss.insertSheet(title, 0);
    sh.getRange(1, 1).setValue('Points over threshold per radiologist · ' + p.label).setFontWeight('bold');
    sh.getRange(2, 1, 1, 3).setValues([['Date', 'Daily Points', 'Daily Money']]);
    sh.getRange(3, 1, p.days.length, 1).setFormulas(p.days.map(d => [dateF(d)])).setNumberFormat('m/d');
    sh.getRange(3 + p.days.length, 1, 2, 1).setValues([['Total Points'], ['Total Pay']]);
    sh.setFrozenRows(2); sh.setFrozenColumns(1);
  }
  let { names, stopCol } = namesIn(sh, 2, 'Daily Points', 1);
  const add = who.filter(w => names.indexOf(w) < 0); if (!add.length) return;
  sh.insertColumnsBefore(stopCol, add.length);
  sh.getRange(2, stopCol, 1, add.length).setValues([add]);
  names = names.concat(add); stopCol += add.length;
  const rows = dateRows(sh), last = rows[rows.length - 1].r, tp = rowOf(sh, 'Total Points'), pay = rowOf(sh, 'Total Pay');
  for (let i = 0; i < add.length; i++) {
    const c = stopCol - add.length + i, L = col(c);
    sh.getRange(3, c, last - 2, 1).setFormulas(rows.map(x => ['=' + daysSum('I', x.r, L + '$2')]));
  }
  const first = col(2), lastN = col(stopCol - 1), DP = col(stopCol), DM = col(stopCol + 1);
  sh.getRange(3, stopCol, last - 2, 2).setFormulas(rows.map(x => ['=SUM(' + first + x.r + ':' + lastN + x.r + ')', '=' + DP + x.r + '*' + rateRef(p, 0)]));
  const tot = [], money = [];
  for (let c = 2; c <= stopCol + 1; c++) { const L = col(c); tot.push('=SUM(' + L + '3:' + L + last + ')'); money.push(c === stopCol + 1 ? '' : '=' + L + tp + '*' + rateRef(p, 0)); }
  sh.getRange(tp, 2, 1, tot.length).setFormulas([tot]); sh.getRange(pay, 2, 1, money.length).setFormulas([money]);
  sh.getRange(3, 2, last - 2, stopCol - 1).setNumberFormat(HIDE_ZERO);
  sh.getRange(3, stopCol + 1, last - 2, 1).setNumberFormat(MONEY);
  sh.getRange(tp, 2, 1, stopCol).setNumberFormat('0').setFontWeight('bold');
  sh.getRange(pay, 2, 1, stopCol).setNumberFormat(MONEY).setFontWeight('bold');
  sh.getRange(2, 1, 1, stopCol + 1).setFontWeight('bold');
}

// VRAD <Month>: six pay columns per radiologist, in dollars.
const VRAD_SUB = ['DIG', 'DIG XR', 'IP/ER', 'Backup', 'MG', 'Free'];
function vradCell(sub, r, N) {
  const v = (opt) => 'SUMIFS(\'VRAD Days\'!$J:$J,\'VRAD Days\'!$A:$A,TEXT($A' + r + ',"yyyy-mm-dd"),\'VRAD Days\'!$C:$C,' + N + ',\'VRAD Days\'!$D:$D,"' + opt + '")';
  // Older days, sent before VRAD: office pay and off-day/SOS points from the Days tab.
  if (sub === 'DIG') return '=' + v('Office US') + '+' + v('Office CT/MR') + '+5*' + daysSum('T', r, N);
  if (sub === 'DIG XR') return '=' + v('Office PF') + '+7*' + daysSum('S', r, N);
  if (sub === 'IP/ER') return '=' + v('ER/INPT') + '+10*' + daysSum('J', r, N) + '+10*SUMIFS(Days!$K:$K,Days!$A:$A,TEXT($A' + r + ',"yyyy-mm-dd"),Days!$C:$C,' + N + ',Days!$E:$E,"<>off")';
  if (sub === 'Backup') return '=' + v('Back Up');
  if (sub === 'MG') return '=' + v('Mammo');
  return '=' + v('Free Rad');
}
function vradTab(ss, p, who) {
  const title = 'VRAD ' + p.name; let sh = ss.getSheetByName(title);
  if (!sh) {
    sh = ss.insertSheet(title, 0);
    sh.getRange(1, 1).setValue(p.label);
    sh.getRange(2, 1, 1, 2).setValues([['Date', 'Total Money']]);
    sh.getRange(3, 1, p.days.length, 1).setFormulas(p.days.map(d => [dateF(d)])).setNumberFormat('m/d');
    sh.getRange(3 + p.days.length, 1, 2, 1).setValues([['Total Pay'], ['Grand Total']]);
    sh.setFrozenRows(2); sh.setFrozenColumns(1);
  }
  let stopCol = sh.getRange(2, 1, 1, sh.getLastColumn()).getDisplayValues()[0].indexOf('Total Money') + 1;
  const top = sh.getRange(1, 1, 1, stopCol).getDisplayValues()[0], names = [];
  for (let c = 2; c < stopCol; c += 6) if (top[c - 1]) names.push(top[c - 1]);
  const add = who.filter(w => names.indexOf(w) < 0); if (!add.length) return;
  sh.insertColumnsBefore(stopCol, add.length * 6);
  sh.getRange(1, stopCol, 2, add.length * 6).breakApart();
  const rows = dateRows(sh), last = rows[rows.length - 1].r, tp = rowOf(sh, 'Total Pay'), gt = rowOf(sh, 'Grand Total');
  add.forEach((w, i) => {
    const c0 = stopCol + i * 6, N = '$' + col(c0) + '$1';
    sh.getRange(1, c0, 1, 6).merge().setValue(w).setHorizontalAlignment('center').setFontWeight('bold');
    sh.getRange(2, c0, 1, 6).setValues([VRAD_SUB]).setFontWeight('bold');
    sh.getRange(3, c0, last - 2, 6).setFormulas(rows.map(x => VRAD_SUB.map(sub => vradCell(sub, x.r, N))));
    sh.getRange(tp, c0, 1, 6).setFormulas([VRAD_SUB.map((_, k) => '=SUM(' + col(c0 + k) + '3:' + col(c0 + k) + last + ')')]);
    sh.getRange(gt, c0, 1, 6).merge().setFormula('=SUM(' + col(c0) + tp + ':' + col(c0 + 5) + tp + ')').setHorizontalAlignment('center');
  });
  stopCol += add.length * 6;
  const TM = col(stopCol), lastN = col(stopCol - 1);
  sh.getRange(3, stopCol, last - 2, 1).setFormulas(rows.map(x => ['=SUM(B' + x.r + ':' + lastN + x.r + ')']));
  sh.getRange(tp, stopCol).setFormula('=SUM(' + TM + '3:' + TM + last + ')');
  sh.getRange(gt, stopCol).setFormula('=' + TM + tp);
  sh.getRange(3, 2, gt - 2, stopCol - 1).setNumberFormat(MONEY);
  sh.getRange(tp, 2, 2, stopCol - 1).setFontWeight('bold');
  sh.getRange(2, stopCol).setFontWeight('bold');
}

// Helper Shift <Month>: weekend days (and any other day helper points were sent for).
function helperTab(ss, p, who, day) {
  const title = 'Helper Shift ' + p.name; let sh = ss.getSheetByName(title);
  const LABELS = [['Total Points'], ['Point Pay'], [''], ['Shifts Worked'], ['Base Pay'], ['Total Pay']];
  if (!sh) {
    sh = ss.insertSheet(title, 0);
    sh.getRange(1, 1).setValue('Weekend Helper Shift · ' + p.label).setFontWeight('bold');
    sh.getRange(2, 1).setValue('Date');
    const wk = p.days.filter(t => t.getDay() === 0 || t.getDay() === 6);
    sh.getRange(3, 1, wk.length, 1).setFormulas(wk.map(d => [dateF(d)])).setNumberFormat('m/d (ddd)');
    sh.getRange(3 + wk.length, 1, LABELS.length, 1).setValues(LABELS);
    sh.setFrozenRows(2); sh.setFrozenColumns(1);
  }
  let rows = dateRows(sh), changed = false;
  // A helper day that isn't a weekend (a holiday): add its row in date order.
  if (day && rows.every(x => x.day !== day) && helperPtsOn(ss, day)) {
    const after = rows.filter(x => x.day < day).pop(), r = after ? after.r + 1 : 3;
    sh.insertRowBefore(r); const [y, m, d] = day.split('-').map(Number);
    sh.getRange(r, 1).setFormula('=DATE(' + y + ',' + m + ',' + d + ')').setNumberFormat('m/d (ddd)');
    rows = dateRows(sh); changed = true;
  }
  let { names } = namesIn(sh, 2, '', 1);
  const add = who.filter((w, i) => names.indexOf(w) < 0 && who.indexOf(w) === i);
  if (add.length) { sh.getRange(2, names.length + 2, 1, add.length).setValues([add]).setFontWeight('bold'); names = names.concat(add); changed = true; }
  if (!names.length) return;
  const last = rows[rows.length - 1].r, t0 = rowOf(sh, 'Total Points');
  // Shifts worked (and the base pay) count only evenings this person is signed up for on
  // SignUpGenius (the Helpers tab), up to today. Points between 6 and 9 pm pay whoever read them.
  const from = iso(p.days[0]), to = iso(p.days[p.days.length - 1]);
  const shifts = (L) => '=SUMPRODUCT((Helpers!$B$3:$B=' + L + '$2)*(Helpers!$A$3:$A>="' + from + '")*(Helpers!$A$3:$A<="' + to + '")*(Helpers!$A$3:$A<=TEXT(TODAY(),"yyyy-mm-dd")))';
  names.forEach((w, i) => {
    const c = 2 + i, L = col(c);
    // The day cells are rewritten only when a row or a name is added, so notes typed in stay.
    if (changed) sh.getRange(3, c, last - 2, 1).setFormulas(rows.map(x => ['=' + daysSum('R', x.r, L + '$2')]));
    sh.getRange(t0, c, 6, 1).setFormulas([['=SUM(' + L + '3:' + L + last + ')'], ['=' + L + t0 + '*' + rateRef(p, 1)], [''],
      [shifts(L)], ['=' + L + (t0 + 3) + '*' + rateRef(p, 2)], ['=' + L + (t0 + 1) + '+' + L + (t0 + 4)]]);
  });
  sh.getRange(3, 2, last - 2, names.length).setNumberFormat(HIDE_ZERO);
  [1, 4, 5].forEach(k => sh.getRange(t0 + k, 2, 1, names.length).setNumberFormat(MONEY));
  sh.getRange(t0, 1, 6, names.length + 1).setFontWeight('bold');
}
function helperPtsOn(ss, day) {
  const sh = ss.getSheetByName('Days'); if (!sh || sh.getLastRow() < 2) return false;
  return sh.getRange(2, 1, sh.getLastRow() - 1, 18).getDisplayValues().some(r => r[0] === day && Number(r[17]) > 0);
}

// For days sent before the pay tabs existed: makes the tabs for every pay period with work.
// On-site, drive and shift diff for days sent before the app sent them: worked out from the
// shift saved on the Days row, by the app's rules (schedule.js shiftExtras). Only blank cells
// are filled; a day the app sent keeps the app's numbers.
// Radiologists not paid on-site, drive or shift diff (as in the app's schedule.js).
const NO_EXTRAS = ['calimano', 'wolkstein'];
function extrasFor(shift, day, who) {
  if (NO_EXTRAS.indexOf(String(who).trim().toLowerCase()) >= 0) return [0, 0, 0];
  const list = String(shift || '').split(/\s*,\s*/).map(a => a.replace(/\s+/g, ' ').trim().toUpperCase());
  const [y, m, d] = day.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), weekday = dow >= 1 && dow <= 5;
  const has = (re) => list.some(a => re.test(a));
  const onsite = has(/^(DIC MAMMO|LC HOSP|LC MAMMO|NFR ?- ?IR\b(?!.*\(OFF\))|NFR MAMMO|NFR HOSP|VIP|INV\b)/) ? 200 : 0;
  let drive = has(/^LC (HOSP|MAMMO)\b/) ? 75 : 0;
  if (String(who).trim().toLowerCase() === 'ruoss' && has(/^NFR MAMMO\b/)) drive = Math.max(drive, 200);
  let diff = 0;
  if (weekday && has(/^SHIFT 3-11\b/)) diff = 400;
  if (weekday && has(/^SHIFT 5-1\b/)) diff = 600;
  if (has(/^(WE|HOL) 4-1\b/)) diff = 600;
  return [onsite, drive, diff];
}
// ---------- schedule ----------
// The group schedule the app uses (schedule.csv, published with it). On-site, drive and shift
// diff are paid from it for everyone scheduled, whether or not they've sent anything: the
// Schedule tab holds one row per radiologist per day, refreshed from the file at most every
// few hours (and always by DIG Ledger → Build pay tabs).
const SCHEDULE_URL = 'https://raw.githubusercontent.com/janiml/DIGledger/main/schedule.csv';
const SCHEDULE_HEAD = ['Date', 'Radiologist', 'Assignments', 'On-site $', 'Drive $', 'Shift diff $'];
// People on the export who don't use the ledger (as in the app's schedule.js).
const HIDDEN_NAMES = ['b patel', 'bossier', 'coughlin', 'johnson', 'kardos', 'landauer', 'locum 1', 'vistelle', 'hardin', 'executive'];
function loadSchedule(ss, force) {
  const props = PropertiesService.getScriptProperties(), at = Number(props.getProperty('SCHEDULE_AT') || 0);
  if (!force && ss.getSheetByName('Schedule') && Date.now() - at < 6 * 3600 * 1000) return;
  let text;
  try { const res = UrlFetchApp.fetch(SCHEDULE_URL, { muteHttpExceptions: true }); if (res.getResponseCode() !== 200) return; text = res.getContentText(); }
  catch (e) { return; }
  const rows = Utilities.parseCsv(text), clean = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  const hi = rows.findIndex(r => r.some(c => /^\d{4}-\d{2}-\d{2}$/.test(clean(c)))); if (hi < 0) return;
  const cols = []; rows[hi].forEach((c, i) => { if (/^\d{4}-\d{2}-\d{2}$/.test(clean(c))) cols.push([i, clean(c)]); });
  const by = {};
  rows.slice(hi + 1).forEach(r => { const a = clean(r[0]); if (!a || /^[-\s]+$/.test(a)) return;
    cols.forEach(([i, d]) => { const w = clean(r[i]); if (!w || /^-+$/.test(w) || HIDDEN_NAMES.indexOf(w.toLowerCase()) >= 0) return;
      const k = d + '\t' + w; (by[k] = by[k] || []).push(a); }); });
  applySwaps(ss, by);
  const out = Object.keys(by).sort().map(k => { const [d, w] = k.split('\t'), list = by[k].join(', ');
    return [d, w, list].concat(extrasFor(list, d, w)); });
  const sh = tab(ss, 'Schedule', SCHEDULE_HEAD);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, SCHEDULE_HEAD.length).clearContent();
  sh.getRange('A:A').setNumberFormat('@');
  if (out.length) sh.getRange(2, 1, out.length, SCHEDULE_HEAD.length).setValues(out);
  props.setProperty('SCHEDULE_AT', String(Date.now()));
}
// ---------- shift trades ----------
// A trade entered in the app swaps two people's whole day. The Swaps tab keeps every trade. A trade
// holds for SWAP_DAYS days after the shift, and only while the group schedule (schedule.csv, from
// Lightning Bolt) still shows both days as they were when traded: once it has the trade, or shows
// something else, the schedule decides. Mirrors swapLive in the app's schedule.js.
const SWAP_DAYS = 5;
const SWAPS_HEAD = ['Date', 'Radiologist', 'Was', 'Traded with', 'Their shift', 'Entered', 'Status'];
const cleanName = (x) => String(x || '').replace(/[^A-Za-z .'-]/g, '').trim().slice(0, 40);
const cleanList = (l) => (Array.isArray(l) ? l : []).map(x => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 60)).filter(x => x);
const sameDay = (x, y) => cleanList(x).sort().join('|') === cleanList(y).sort().join('|');
function swapRows(ss) {
  const sh = ss.getSheetByName('Swaps'); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, SWAPS_HEAD.length).getDisplayValues().map((r, i) => ({ row: i + 2,
    d: r[0], a: r[1], aWas: r[2] ? r[2].split(' + ') : [], b: r[3], bWas: r[4] ? r[4].split(' + ') : [], status: r[6] }))
    .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.a && x.b && x.status !== 'Undone');
}
// Recent trades, for the app (it decides which still hold, against the schedule it has).
function swaps(ss) {
  const since = iso(new Date(Date.now() - (SWAP_DAYS + 3) * 86400000));
  return swapRows(ss).filter(x => x.d >= since).map(x => ({ d: x.d, a: x.a, b: x.b, aWas: x.aWas, bWas: x.bWas }));
}
function addSwap(ss, data) {
  const d = String(data.d || ''), a = cleanName(data.a), b = cleanName(data.b), aWas = cleanList(data.aWas), bWas = cleanList(data.bWas);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !a || !b || a === b) return { ok: false, error: 'bad' };
  if (swapRows(ss).some(x => x.d === d && [x.a, x.b].some(n => n === a || n === b))) return { ok: false, error: 'taken' };
  const sh = tab(ss, 'Swaps', SWAPS_HEAD);
  sh.getRange('A:A').setNumberFormat('@');
  sh.appendRow([d, a, aWas.join(' + '), b, bWas.join(' + '), new Date(), 'Entered in the app']);
  loadSchedule(ss, true);
  try { payTabs(ss, d, [a, b]); } catch (e) {}
  return { ok: true, swaps: swaps(ss) };
}
function undoSwap(ss, data) {
  const d = String(data.d || ''), who = cleanName(data.who), sh = ss.getSheetByName('Swaps');
  const hit = swapRows(ss).filter(x => x.d === d && (x.a === who || x.b === who));
  if (!sh || !hit.length) return { ok: true, swaps: swaps(ss) };
  hit.forEach(x => sh.getRange(x.row, 7).setValue('Undone'));
  loadSchedule(ss, true);
  return { ok: true, swaps: swaps(ss) };
}
// Put live trades into the schedule read from schedule.csv. by: { 'date\tname': [assignments] }.
function applySwaps(ss, by) {
  const now = iso(new Date());
  swapRows(ss).forEach(x => {
    const lim = new Date(x.d + 'T12:00:00'); lim.setDate(lim.getDate() + SWAP_DAYS);
    if (now > iso(lim)) return;
    const ka = x.d + '\t' + x.a, kb = x.d + '\t' + x.b;
    if (!sameDay(by[ka], x.aWas) || !sameDay(by[kb], x.bWas)) return;
    const va = by[ka], vb = by[kb];
    if (vb && vb.length) by[ka] = vb.slice(); else delete by[ka];
    if (va && va.length) by[kb] = va.slice(); else delete by[kb];
  });
}

// ---------- pace review (flag only) ----------
// Flags a shift whose last hour was much slower than the radiologist's own pace that day, followed
// right after the shift by fast VRAD reading (ER/INPT, Back Up, Free Rad): work held back to read later
// at the VRAD rate. Nothing here changes pay: the Pace review tab is a list to look at.
const PACE = {
  minPace: 10,       // pts/hr: below this usual pace, don't judge
  lastHourBelow: 0.5, // flag when the last hour is under this share of the usual pace
  vradWithin: 1.5,   // hours after the shift end to look for VRAD
  minVrad: 20,       // VRAD points in that window
  vradFaster: 1.25,  // and VRAD at least this much faster than the usual pace
  gapMin: 45,        // a gap longer than this (minutes) is a break, left out of the usual pace
};
const PACE_HEAD = ['Date', 'Radiologist', 'Shift', 'Usual pace (pts/hr)', 'Last hour (pts)', 'Short by (pts)', 'VRAD after shift (pts)', 'VRAD pace (pts/hr)', 'Flagged', 'Note'];
const PACE_OFF = /^(FREE|OFF|REMOTE|IN OFFICE)$|\(OFF\)|^WEG\b|^PA\b|^(BACKUP CALL|2ND BACKUP|CANCER CONF|MEETING)/;
// Hours of a shift name, like the app's shiftHours: "SHIFT 1-9" 13-21, "WE 4-1" 16-25, "INV 7:30-4:30" 7.5-16.5.
function paceHours(a) {
  const u = String(a || '').toUpperCase(), m = u.match(/(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?/);
  if (!m) return { start: 8, end: 17 };
  let st = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0); const e0 = Number(m[3]) + (m[4] ? Number(m[4]) / 60 : 0);
  if (/MIDNIGHT|NIGHT|NOC/.test(u)) { if (st < 12) st += 12; } else if (st >= 1 && st < 6) st += 12;
  let e = e0; while (e <= st) e += 12;
  return { start: st, end: e };
}
// "6:05 pm" -> hours after the day's midnight; before 6 am counts as the night after (the app does the same).
function paceTime(t) {
  const m = /^(\d{1,2}):(\d{2})\s*([ap])m$/i.exec(String(t || '').trim()); if (!m) return null;
  let h = Number(m[1]) % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0) + Number(m[2]) / 60;
  return h < 6 ? h + 24 : h;
}
// only: { who, day } to check one radiologist's day (and the day before); otherwise the last 45 days.
function paceReview(ss, only) {
  const since = iso(new Date(Date.now() - 45 * 86400000));
  const want = (d, w) => only ? w === only.who && (d === only.day || d === iso(new Date(new Date(only.day + 'T12:00:00').getTime() - 86400000))) : d >= since;
  const read = (name, cols) => { const sh = ss.getSheetByName(name); return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, cols).getDisplayValues() : []; };
  const shifts = {}; read('Schedule', 3).forEach(r => { if (want(r[0], r[1])) shifts[r[0] + '\t' + r[1]] = r[2]; });
  const ex = {}; read('Exams', 5).forEach(r => { if (!want(r[0], r[1])) return; const t = paceTime(r[2]); if (t == null) return;
    (ex[r[0] + '\t' + r[1]] = ex[r[0] + '\t' + r[1]] || []).push([t, Number(r[4]) || 0]); });
  // VRAD Exams: Date, Radiologist, Time signed, Option, Category, Points.
  const vr = {}; read('VRAD Exams', 6).forEach(r => { if (!want(r[0], r[1]) || !/ER|INPT|BACK|FREE/i.test(r[3])) return; const t = paceTime(r[2]); if (t == null) return;
    (vr[r[0] + '\t' + r[1]] = vr[r[0] + '\t' + r[1]] || []).push([t, Number(r[5]) || 0]); });
  const found = {};
  Object.keys(ex).forEach(k => {
    const list = (shifts[k] || '').split(', ').filter(a => a && !PACE_OFF.test(a.toUpperCase()));
    if (!list.length) return;
    const h = list.map(paceHours).reduce((b, x) => !b || x.end > b.end ? x : b, null);
    if (h.end - h.start < 4) return;
    const rows = ex[k].sort((a, b) => a[0] - b[0]);
    // Usual pace: the shift minus its first and last hour, leaving out breaks.
    const lo = h.start + 1, hi = h.end - 1, mid = rows.filter(x => x[0] >= lo && x[0] < hi);
    let hrs = hi - lo; for (let i = 1; i < mid.length; i++) { const g = (mid[i][0] - mid[i - 1][0]) * 60; if (g > PACE.gapMin) hrs -= (g - 30) / 60; }
    if (hrs < 2) return;
    const pace = mid.reduce((t, x) => t + x[1], 0) / hrs;
    if (pace < PACE.minPace) return;
    const last = rows.filter(x => x[0] >= h.end - 1 && x[0] <= h.end).reduce((t, x) => t + x[1], 0);
    const after = (vr[k] || []).filter(x => x[0] >= h.end - 0.25 && x[0] <= h.end + PACE.vradWithin).sort((a, b) => a[0] - b[0]);
    const vPts = after.reduce((t, x) => t + x[1], 0);
    const vHrs = after.length ? Math.max(0.5, after[after.length - 1][0] - after[0][0]) : 0;
    const vPace = vHrs ? vPts / vHrs : 0;
    if (last < pace * PACE.lastHourBelow && vPts >= PACE.minVrad && vPace >= pace * PACE.vradFaster)
      found[k] = [k.split('\t')[0], k.split('\t')[1], list.join(', '), Math.round(pace), last, Math.round(pace - last), vPts, Math.round(vPace)];
  });
  // Keep notes typed on the tab; a row no longer flagged goes, unless it has a note.
  const sh = tab(ss, 'Pace review', PACE_HEAD); sh.getRange('A:A').setNumberFormat('@');
  const old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, PACE_HEAD.length).getDisplayValues() : [];
  const out = [], now = new Date();
  old.forEach(r => { const k = r[0] + '\t' + r[1];
    if (!want(r[0], r[1])) { out.push(r); return; }
    if (found[k]) { out.push(found[k].concat([r[8] || now, r[9]])); delete found[k]; }
    else if (r[9]) out.push(r.slice(0, 8).concat(['No longer flagged', r[9]])); });
  Object.keys(found).forEach(k => out.push(found[k].concat([now, ''])));
  out.sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : String(a[1]).localeCompare(String(b[1])));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, PACE_HEAD.length).clearContent();
  if (out.length) sh.getRange(2, 1, out.length, PACE_HEAD.length).setValues(out);
  sh.getRange('I:I').setNumberFormat('m/d h:mm am/pm'); sh.setFrozenRows(1);
}

// ---------- reading order (weekends and holidays, flag only) ----------
// On Saturdays, Sundays and holidays everyone reads the ER and inpatient list. Stats should be read
// oldest first. For each stat a radiologist signed, count the older stats that were still waiting at
// that moment (signed later by anyone): reading oldest first leaves almost none behind, picking the
// newer, easier ones leaves many. Inpatient routine ("Normal") reads are counted too, since they
// tend to wait. Nothing here changes pay.
const ORDER = { minStats: 10, passedOk: 1, flagPassed: 2, flagBelow: 20, maxWaitHrs: 12 };
const ORDER_HEAD = ['Date', 'Radiologist', 'Shift', 'Stat reads', 'In order %', 'Older stats left waiting (avg)', 'Newer than oldest waiting (avg min)', 'Stat wait (median min)', 'Routine inpatient reads', 'Routine wait (median min)', 'Flag', 'Note'];
function weekendOrHoliday(ss, d, sched) {
  const wd = new Date(d + 'T12:00:00').getDay();
  if (wd === 0 || wd === 6) return true;
  return (sched || []).some(r => r[0] === d && /(^|, )HOL\b/.test(r[2]));
}
// "2026-12-19 12:30 pm" -> minutes after midnight of `day`.
function orderDone(v, day) {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})\s*([ap])m$/i.exec(String(v || '').trim()); if (!m) return null;
  const dd = Math.round((new Date(m[1] + 'T12:00:00') - new Date(day + 'T12:00:00')) / 86400000);
  return dd * 1440 + (Number(m[2]) % 12 + (m[4].toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m[3]);
}
const median = (a) => { if (!a.length) return ''; const b = a.slice().sort((x, y) => x - y), k = Math.floor(b.length / 2); return Math.round(b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2); };
// only: a day to check; otherwise every weekend and holiday of the last 45 days.
function readingOrder(ss, only) {
  const read = (name, cols) => { const sh = ss.getSheetByName(name); return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, cols).getDisplayValues() : []; };
  const sched = read('Schedule', 3), since = iso(new Date(Date.now() - 45 * 86400000));
  if (only && !weekendOrHoliday(ss, only, sched)) return;
  const want = (d) => only ? d === only : d >= since && weekendOrHoliday(ss, d, sched);
  const byDay = {};
  read('Exams', ALL_EXAM_HEAD.length).forEach(r => { if (!/^\d{4}-\d{2}-\d{2}$/.test(r[0]) || !want(r[0])) return;
    const s = paceTime(r[2]), e = orderDone(r[11], r[0]); if (s == null || e == null) return;
    const sm = s * 60; if (sm < e || sm - e > ORDER.maxWaitHrs * 60) return;
    (byDay[r[0]] = byDay[r[0]] || []).push({ who: r[1], s: sm, e: e, stat: /^stat$/i.test(r[12]), routine: /^(normal|routine)$/i.test(r[12]) }); });
  const shiftOf = {}; sched.forEach(r => { shiftOf[r[0] + '\t' + r[1]] = r[2]; });
  const fresh = {};
  Object.keys(byDay).forEach(d => {
    const stats = byDay[d].filter(x => x.stat), per = {};
    byDay[d].forEach(x => { const p = per[x.who] = per[x.who] || { n: 0, ok: 0, passed: 0, newer: 0, waits: [], rn: 0, rwaits: [] };
      if (x.routine) { p.rn++; p.rwaits.push(x.s - x.e); } });
    stats.forEach(x => { const p = per[x.who];
      const left = stats.filter(y => y !== x && y.e < x.e && y.s > x.s);
      p.n++; p.passed += left.length; if (left.length <= ORDER.passedOk) p.ok++;
      if (left.length) p.newer += x.e - Math.min.apply(null, left.map(y => y.e));
      p.waits.push(x.s - x.e); });
    const names = Object.keys(per).filter(w => per[w].n || per[w].rn);
    names.forEach(w => { const p = per[w], others = names.filter(o => o !== w && per[o].n);
      const pct = p.n ? Math.round(100 * p.ok / p.n) : '';
      const on = others.reduce((t, o) => t + per[o].n, 0), oPct = on ? 100 * others.reduce((t, o) => t + per[o].ok, 0) / on : null;
      const avgPassed = p.n ? Math.round(10 * p.passed / p.n) / 10 : '';
      const flag = p.n >= ORDER.minStats && avgPassed >= ORDER.flagPassed && oPct != null && pct <= oPct - ORDER.flagBelow ? 'Reads newer stats first' : '';
      fresh[d + '\t' + w] = [d, w, shiftOf[d + '\t' + w] || '', p.n, pct, avgPassed, p.n ? Math.round(p.newer / p.n) : '', median(p.waits), p.rn, median(p.rwaits), flag]; });
  });
  // Rewrite the days checked; keep notes, and keep other days as they are.
  const sh = tab(ss, 'Reading order', ORDER_HEAD); sh.getRange('A:A').setNumberFormat('@');
  const old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ORDER_HEAD.length).getDisplayValues() : [];
  const notes = {}, out = [];
  old.forEach(r => { if (want(r[0]) || fresh[r[0] + '\t' + r[1]]) { if (r[11]) notes[r[0] + '\t' + r[1]] = r[11]; } else out.push(r); });
  Object.keys(fresh).forEach(k => out.push(fresh[k].concat([notes[k] || ''])));
  out.sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : String(a[1]).localeCompare(String(b[1])));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, ORDER_HEAD.length).clearContent();
  if (out.length) sh.getRange(2, 1, out.length, ORDER_HEAD.length).setValues(out);
  sh.setFrozenRows(1);
}

// Radiologists with on-site, drive or shift diff pay in a pay period, up to today.
function scheduledNames(ss, p) {
  const sh = ss.getSheetByName('Schedule'); if (!sh || sh.getLastRow() < 2) return [];
  const from = iso(p.days[0]), to = iso(p.days[p.days.length - 1]), now = iso(new Date()), names = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, SCHEDULE_HEAD.length).getValues().forEach(r => {
    const d = String(r[0]); if (d < from || d > to || d > now) return;
    if ((Number(r[3]) || 0) + (Number(r[4]) || 0) + (Number(r[5]) || 0) > 0 && names.indexOf(r[1]) < 0) names.push(String(r[1])); });
  return names.sort();
}

function backfillExtras(ss) {
  const sh = ss.getSheetByName('Days'); if (!sh || sh.getLastRow() < 2) return;
  tab(ss, 'Days', DAYS_HEAD);
  const n = sh.getLastRow() - 1, v = sh.getRange(2, 1, n, DAYS_HEAD.length).getDisplayValues();
  const out = v.map(r => r[20] === '' && r[21] === '' && r[22] === '' && /^\d{4}-\d{2}-\d{2}$/.test(r[0]) ? extrasFor(r[3], r[0], r[2]) : [r[20], r[21], r[22]]);
  sh.getRange(2, 21, n, 3).setValues(out);
}

function buildPayTabs() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), seen = {};
  combineExamTabs(ss); backfillExtras(ss); loadSchedule(ss, true); loadHelpers(ss, true);
  try { paceReview(ss); } catch (e) {}
  try { readingOrder(ss); } catch (e) {}
  ['Days', 'VRAD Days'].forEach(t => {
    const sh = ss.getSheetByName(t); if (!sh || sh.getLastRow() < 2) return;
    sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues().forEach(r => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r[0]) || !r[2]) return;
      const k = period(r[0]).name; (seen[k] = seen[k] || { day: r[0], who: {} }).who[r[2]] = 1;
      if (helperPtsOn(ss, r[0]) && !(seen[r[0]])) seen[r[0]] = { day: r[0], who: { [r[2]]: 1 } };
    });
  });
  // The current pay period, for the scheduled on-site, drive and shift diff, even before anyone sends.
  const cur = period(iso(new Date())).name; if (!seen[cur]) seen[cur] = { day: iso(new Date()), who: {} };
  Object.keys(seen).forEach(k => payTabs(ss, seen[k].day, Object.keys(seen[k].who)));
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('DIG Ledger').addItem('Build pay tabs', 'buildPayTabs').addItem('Lock this month (paid)', 'lockMonth').addItem('Tidy tab order', 'tidyTabs_').addToUi();
}
function tidyTabs_() { tidyTabs(SpreadsheetApp.getActiveSpreadsheet());
}
