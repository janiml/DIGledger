// Copyright (c) 2026 Manish Jani, Doctors Imaging Group, Gainesville, FL. All rights reserved. Not licensed for use, copying or changes without written permission.
// DIG Ledger schedule support: reads a Lightning Bolt "schedule view" CSV export
// and works out each day's point target from where you sat.
(function (root) {
  'use strict';

  // Shift days: every point over the target earns BONUS_PER_POINT, up to the day's cap.
  // Off days: every point earns OFF_RATE.
  const BONUS_PER_POINT = 7;
  const OFF_RATE = 10;
  // SOS (the on-call is drowning): after 8 pm on weekdays, and all day on weekends and holidays.
  // On a worked day, SOS points pay OFF_RATE once the day is SOS_UNLOCK points over target, and
  // they're paid on top of the cap. On a day off every point already pays OFF_RATE.
  const SOS_UNLOCK = 100, SOS_EVENING = 20 * 60;
  // Helper shift: 6-9 pm on Saturday, Sunday and holidays, signed up for separately (with its own flat fee,
  // paid outside the app). Every point signed in those hours pays HELPER_RATE, kept apart from
  // the rest of the day: it doesn't count toward the target, the cap, the off-day rate or SOS.
  const HELPER_RATE = 7, HELPER_FROM = 18 * 60, HELPER_TO = 21 * 60;
  // Office PF / US, on a day off, for exams signed while it's switched on: each X-ray pays a flat
  // OFFICE_XRAY, ultrasound points pay OFFICE_US_RATE, neither gets the late point. Other exams in
  // that window pay the usual off-day rate.
  const OFFICE_XRAY = 7, OFFICE_US_RATE = 5;

  // Flat pay for where and when the shift is, paid once per shift day on top of the points:
  // On-site: $200 for a shift worked in person (DIC Mammo, LC Hosp, LC Mammo, NFR IR, NFR Mammo,
  //   NFR Hosp, VIP, INV 7:30-4:30).
  // Drive: $75 to Lake City (LC Hosp, LC Mammo); Ruoss drives from Orlando to NFR Mammo: $200.
  // Shift diff: late shifts. Mon-Fri 3-11 $400, Mon-Fri 5-1 $600, Sat/Sun/holiday 4-1 $600.
  const ONSITE_PAY = 200;
  const ONSITE = /^(DIC MAMMO|LC HOSP|LC MAMMO|NFR ?- ?IR\b(?!.*\(OFF\))|NFR MAMMO|NFR HOSP|VIP|INV\b)/;
  const DRIVES = [
    { re: /^LC (HOSP|MAMMO)\b/, pay: 75, label: 'Lake City drive' },
    { re: /^NFR MAMMO\b/, who: 'Ruoss', pay: 200, label: 'Orlando drive' },
  ];
  const DIFFS = [
    { re: /^SHIFT 3-11\b/, weekday: true, pay: 400 },
    { re: /^SHIFT 5-1\b/, weekday: true, pay: 600 },
    { re: /^(WE|HOL) 4-1\b/, pay: 600 },
  ];
  // Radiologists not paid on-site, drive or shift diff.
  const NO_EXTRAS = ['calimano', 'wolkstein'];
  const BACKUP_FROM = '2026-12-21';
  // The day's flat pay from its schedule: { onsite, drive, diff, total, items: [{ label, dollars }] }.
  function shiftExtras(assignments, day, who) {
    const list = (assignments || []).map(a => clean(a).toUpperCase());
    const [y, m, d] = String(day).split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const weekday = dow >= 1 && dow <= 5;
    const out = { onsite: 0, drive: 0, diff: 0, backup: 0, total: 0, items: [] };
    if (NO_EXTRAS.indexOf(clean(who).toLowerCase()) >= 0) return out;
    if (list.some(a => ONSITE.test(a))) { out.onsite = ONSITE_PAY; out.items.push({ label: 'On-site', dollars: ONSITE_PAY }); }
    for (const x of DRIVES) if ((!x.who || clean(who).toLowerCase() === x.who.toLowerCase()) && list.some(a => x.re.test(a)) && x.pay > out.drive) {
      out.drive = x.pay; out.items = out.items.filter(i => !/drive/.test(i.label)); out.items.push({ label: x.label, dollars: x.pay }); }
    for (const x of DIFFS) if ((!x.weekday || weekday) && list.some(a => x.re.test(a)) && x.pay > out.diff) {
      out.diff = x.pay; out.items = out.items.filter(i => i.label !== 'Shift diff'); out.items.push({ label: 'Shift diff', dollars: x.pay }); }
    // Backup call $200, 2nd backup $100 (from the Dec 21, 2026 pay period).
    out.backup = day < BACKUP_FROM ? 0 : list.some(a => /^BACKUP CALL\b/.test(a)) ? 200 : list.some(a => /^2ND BACKUP\b/.test(a)) ? 100 : 0;
    if (out.backup) out.items.push({ label: out.backup === 200 ? 'Backup call' : '2nd backup', dollars: out.backup });
    out.total = out.onsite + out.drive + out.diff + out.backup;
    return out;
  }

  // Minimal CSV reader that handles quoted fields.
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = String(text || '').replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const cleanName = (s) => clean(String(s || '').replace(/[$*]+/g, ' '));

  // People on the export who don't use the ledger (PAs, locums, office staff); left out of the name list.
  const HIDDEN_NAMES = ['B Patel', 'Bossier', 'Coughlin', 'Johnson', 'Kardos', 'Landauer', 'Locum 1', 'Vistelle', 'Hardin', 'EXECUTIVE'];
  const hiddenSet = new Set(HIDDEN_NAMES.map(n => n.toLowerCase()));
  const isListed = (name) => !hiddenSet.has(clean(name).toLowerCase());

  // Returns { dates, names, byName: { name: { 'YYYY-MM-DD': [assignment, ...] } } }
  function parseSchedule(text) {
    const rows = parseCsv(text);
    const hi = rows.findIndex(r => r.some(c => /^\d{4}-\d{2}-\d{2}$/.test(clean(c))));
    if (hi < 0) throw new Error('No dates found. Export the schedule view from Lightning Bolt as CSV.');
    const header = rows[hi];
    const cols = []; header.forEach((c, i) => { if (/^\d{4}-\d{2}-\d{2}$/.test(clean(c))) cols.push([i, clean(c)]); });
    const byName = {};
    for (const r of rows.slice(hi + 1)) {
      const assignment = clean(r[0]);
      if (!assignment || /^[-\s]+$/.test(assignment)) continue;
      for (const [i, d] of cols) {
        // Lightning Bolt sometimes marks a name with $ signs ("$$Williams$$"): the name is what's inside.
        const who = cleanName(r[i]);
        if (!who || /^-+$/.test(who)) continue;
        const days = byName[who] = byName[who] || {};
        (days[d] = days[d] || []).push(assignment);
      }
    }
    for (const n of Object.keys(byName)) if (!isListed(n)) delete byName[n];
    return { dates: cols.map(c => c[1]), names: Object.keys(byName).sort(), byName };
  }

  // Assignments that never carry a reading target on their own.
  const OFF = /^(FREE|OFF|REMOTE|IN OFFICE)$|\(OFF\)|^WEG\b|^PA\b/;
  // Extra duties that sit on top of a reading shift and don't change its target.
  const EXTRA = /^(BACKUP CALL|2ND BACKUP|CANCER CONF)/;

  // Department targets: most shifts 200; LC Mammo / LC Hosp 175; NFR Hosp 125;
  // weekend (WE) and holiday (HOL) 225; NFR IR 0.
  function defaultTarget(assignment) {
    const u = clean(assignment).toUpperCase();
    if (OFF.test(u) || EXTRA.test(u)) return null;
    if (/\bIR\b/.test(u)) return 0;
    // VIP / Gen DIC (Wiechmann, Tuesdays): no points threshold.
    if (/^VIP\b/.test(u)) return 0;
    if (/^LC (MAMMO|HOSP)\b/.test(u)) return 175;
    if (/^NFR HOSP\b/.test(u)) return 125;
    if (/^(WE|HOL)\b/.test(u)) return 225;
    return 200;
  }

  // The day's target: the highest target among that day's reading assignments.
  // overrides: { assignment: target } set by the user in Settings.
  function dayTarget(assignments, overrides) {
    let best = null, label = null;
    for (const a of assignments || []) {
      const t = overrides && clean(a) in overrides ? overrides[clean(a)] : defaultTarget(a);
      if (t == null || t === '') continue;
      if (best == null || Number(t) > best) { best = Number(t); label = clean(a); }
    }
    return best == null ? null : { target: best, assignment: label };
  }

  function bonus(points, target) {
    if (target == null) return { over: 0, dollars: 0 };
    const over = Math.max(0, (points || 0) - target);
    return { over, dollars: over * BONUS_PER_POINT };
  }

  // Shift hours from the assignment name, e.g. "SHIFT 5-1" -> {start:17, end:25} (end past 24 = next morning).
  // Starts of 6-11 are morning, 12 is noon, 1-5 afternoon; "MIDNIGHT" shifts start at night.
  function shiftHours(assignment) {
    const u = clean(assignment).toUpperCase();
    const m = u.match(/(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?/);
    if (!m) return null;
    let s = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
    const e0 = Number(m[3]) + (m[4] ? Number(m[4]) / 60 : 0);
    if (/MIDNIGHT|NIGHT|NOC/.test(u)) { if (s < 12) s += 12; }
    else if (s >= 1 && s < 6) s += 12;
    let e = e0; while (e <= s) e += 12;
    return { start: s, end: e };
  }

  function addDays(isoDay, n) { const [y, mo, d] = isoDay.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1, d + n)); return isNaN(t) ? isoDay : t.toISOString().slice(0, 10); }

  // The reading shift on a day that has hours (ignores off days and extra duties).
  function readingShift(assignments, overrides) {
    let best = null;
    for (const a of assignments || []) {
      const t = overrides && clean(a) in overrides ? overrides[clean(a)] : defaultTarget(a);
      if (t == null) continue;
      // Assignments without hours in the name (e.g. DIC MAMMO) are daytime work.
      const hrs = shiftHours(a) || { start: 8, end: 17 };
      if (!best || hrs.end > best.end) best = Object.assign({ assignment: clean(a) }, hrs);
    }
    return best;
  }

  // Which day an exam counts toward. Work signed after midnight on an overnight shift counts
  // toward the day the shift started. signedTime is minutes after midnight, or null if unknown.
  function creditDay(signedDate, signedTime, days, overrides) {
    if (!signedDate || !/^\d{4}-\d{2}-\d{2}$/.test(signedDate)) return null;
    const prev = addDays(signedDate, -1);
    // No shift starts reading before 6 am, so anything signed between midnight and 6 am
    // is overnight work and counts toward the night before.
    if (signedTime != null && signedTime < 6 * 60) return prev;
    if (!days) return signedDate;
    const night = readingShift(days[prev], overrides);
    if (!night || night.end <= 24) return signedDate;
    const endMin = (night.end - 24) * 60;
    const today = readingShift(days[signedDate], overrides);
    if (signedTime != null) {
      // Signed by the end of the overnight shift (with an hour of slack, but never into today's own shift).
      const cutoff = today ? Math.max(endMin, Math.min(endMin + 60, today.start * 60)) : endMin + 60;
      return signedTime <= cutoff ? prev : signedDate;
    }
    // No time on the row: if there's no shift of its own that day, it belongs to last night.
    return today ? signedDate : prev;
  }

  // Most bonus points a shift day can pay: 250 over target on weekdays, 300 on Saturdays,
  // Sundays and holidays (HOL shifts). Points past the cap earn nothing.
  const CAP_WEEKDAY = 250, CAP_WEEKEND = 300;
  function capFor(day, assignments) {
    const [y, m, d] = day.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const holiday = (assignments || []).some((a) => /^HOL\b/i.test(clean(a)));
    return dow === 0 || dow === 6 || holiday ? CAP_WEEKEND : CAP_WEEKDAY;
  }

  // The day's pay. items: [{ pts, signed: 'YYYY-MM-DD minutes' | null }]; day: the day they count
  // toward (overnight work after midnight belongs to the night before). target null = off day.
  // cap: most regular bonus points paid on a shift day.
  // Shift days: every point over target pays BONUS_PER_POINT, up to the cap. Items marked sos
  // (signed during an SOS, in SOS hours) pay OFF_RATE for the part read after the day passed
  // target + SOS_UNLOCK, counted in signing order, on top of the cap.
  // Off days: every point pays OFF_RATE (no cap in the app; the group checks the day's limit).
  function dayPay(items, target, shift, day, cap) {
    items = items || [];
    // Office PF / US (days off only): taken out first and paid on its own.
    if (target == null && items.some(it => it.office)) {
      const xr = items.filter(it => it.office === 'xray'), us = items.filter(it => it.office === 'us');
      const officeXray = xr.length, officeXrayPts = xr.reduce((s, it) => s + (it.pts || 0), 0), officeUs = us.reduce((s, it) => s + (it.pts || 0), 0);
      const rest = dayPay(items.filter(it => !it.office), target, shift, day, cap);
      return Object.assign(rest, { officeXray, officeXrayPts, officeUs, total: rest.total + officeXrayPts + officeUs,
        dollars: rest.dollars + officeXray * OFFICE_XRAY + officeUs * OFFICE_US_RATE });
    }
    const helper = items.reduce((s, it) => s + (it.helper ? it.pts || 0 : 0), 0);
    if (helper) {
      const rest = dayPay(items.filter(it => !it.helper), target, shift, day, cap);
      return Object.assign(rest, { helper, total: rest.total + helper, dollars: rest.dollars + helper * HELPER_RATE });
    }
    const total = items.reduce((s, it) => s + (it.pts || 0), 0);
    const sosAll = items.reduce((s, it) => s + (it.sos ? it.pts || 0 : 0), 0);
    if (target == null) return { off: true, total, over: 0, paid: total, past: 0, sos: sosAll, rate: OFF_RATE, dollars: total * OFF_RATE };
    const at = (it) => {
      if (!it.signed) return -1;
      const [d, m] = it.signed.split(' '); if (m == null || m === '') return -1;
      const [y1, m1, d1] = day.split('-').map(Number), [y2, m2, d2] = d.split('-').map(Number);
      return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) * 1440 + Number(m);
    };
    const unlock = target + SOS_UNLOCK;
    let cum = 0, sos = 0;
    items.map((it, i) => ({ it, t: at(it), i })).sort((a, b) => a.t - b.t || a.i - b.i).forEach(({ it }) => {
      const p = it.pts || 0;
      if (it.sos) sos += Math.max(0, cum + p - Math.max(cum, unlock));
      cum += p;
    });
    const over = Math.max(0, total - sos - target), paid = cap == null ? over : Math.min(over, cap);
    return { off: false, total, over, paid, past: over - paid, cap, sos, sosWaiting: sosAll - sos, toSos: Math.max(0, unlock - total), rate: BONUS_PER_POINT,
      dollars: paid * BONUS_PER_POINT + sos * OFF_RATE };
  }

  // Is this minute in a helper shift (6-9 pm on weekends and holidays)?
  function helperHours(day, minutes, holiday) {
    const [y, m, d] = day.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return (dow === 0 || dow === 6 || !!holiday) && minutes != null && minutes >= HELPER_FROM && minutes < HELPER_TO;
  }
  const isWeekend = (day) => { const [y, m, d] = day.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return dow === 0 || dow === 6; };

  // Is this minute (minutes after midnight of `day`, past 1440 for after midnight) in SOS hours?
  function sosHours(day, minutes, holiday) {
    const [y, m, d] = day.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (dow === 0 || dow === 6 || holiday) return true;
    return minutes != null && minutes >= SOS_EVENING;
  }

  // Shift trades entered in the app. A trade swaps two people's whole day on the schedule. It holds
  // while the shift is no more than SWAP_DAYS days past, and only while the group schedule still shows
  // both people's days as they were when they traded: once Lightning Bolt has the trade (or shows
  // something else), the schedule decides. swaps: [{ d, a, b, aWas: [...], bWas: [...] }].
  const SWAP_DAYS = 5;
  const sameDay = (x, y) => (x || []).map(clean).sort().join('|') === (y || []).map(clean).sort().join('|');
  function swapLive(s, all, today) {
    return !!s && today <= addDays(s.d, SWAP_DAYS) && sameDay((all[s.a] || {})[s.d], s.aWas) && sameDay((all[s.b] || {})[s.d], s.bWas);
  }
  // One person's days with their live trades in place.
  function swappedDays(all, name, swaps, today) {
    const days = Object.assign({}, all[name] || {});
    (swaps || []).forEach(s => {
      if (s.a !== name && s.b !== name) return;
      if (!swapLive(s, all, today)) return;
      const v = s.a === name ? s.bWas : s.aWas;
      if (v && v.length) days[s.d] = v.slice(); else delete days[s.d];
    });
    return days;
  }

  const api = { SWAP_DAYS, swapLive, swappedDays, shiftExtras, ONSITE_PAY, OFFICE_XRAY, OFFICE_US_RATE, dayPay, sosHours, SOS_UNLOCK, helperHours, isWeekend, HELPER_RATE, capFor, CAP_WEEKDAY, CAP_WEEKEND, OFF_RATE, HIDDEN_NAMES, isListed, shiftHours, readingShift, creditDay, addDays, parseCsv, parseSchedule, defaultTarget, dayTarget, bonus, BONUS_PER_POINT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DIGSchedule = api;
})(typeof window !== 'undefined' ? window : globalThis);
