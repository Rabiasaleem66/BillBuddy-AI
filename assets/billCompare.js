/*!
 * BillBuddy AI - Member 3: Bill Analysis & Comparison module
 * Zero dependencies. Works in browser (<script>), Node (require) and bundlers.
 *
 * Browser:  <script src="billCompare.js"></script>  ->  window.BillCompare
 * Node/ESM: const BillCompare = require('./billCompare.js');
 *
 * Main API
 *   BillCompare.compareBills(currentBill, previousBill)  -> result object (never throws)
 *   BillCompare.renderComparison(element, result, { lang:'en'|'ur', currency:'Rs.' })
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BillCompare = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. Parsing helpers (tolerant of whatever Member 2's extractor returns)
   * ------------------------------------------------------------------ */
  var AR = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'; // Arabic-Indic digits
  var FA = '\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9'; // Urdu/Persian digits

  /** "Rs. 12,450.50/-" -> 12450.5 ; null / "" / garbage -> null */
  function parseNumber(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).trim();
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return AR.indexOf(d); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return FA.indexOf(d); });
    s = s.replace(/,/g, '');
    var m = s.match(/-?\d+(?:\.\d+)?/); // first real number, ignores "Rs." "/-" "kWh"
    if (!m) return null;
    var n = parseFloat(m[0]);
    return isFinite(n) ? n : null;
  }

  /** Accepts Date, ISO, DD/MM/YYYY, DD-MM-YYYY, "15 Jan 2026". Returns Date or null. */
  function parseDate(v) {
    if (!v) return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    var s = String(v).trim();
    var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/); // day-first (Pakistan format)
    if (m) {
      var y = +m[3]; if (y < 100) y += 2000;
      var d = new Date(Date.UTC(y, +m[2] - 1, +m[1]));
      return (d.getUTCMonth() === +m[2] - 1) ? d : null;
    }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    var t = new Date(s + ' UTC');
    if (isNaN(t)) t = new Date(s);
    return isNaN(t) ? null : t;
  }

  function pick(obj, keys) {
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return null;
  }

  function round(n, d) { var p = Math.pow(10, d); return Math.round(n * p) / p; }

  /**
   * Converts any bill object into one clean shape.
   * Accepts many key spellings so it works with whatever Member 2 outputs.
   */
  function normalizeBill(raw) {
    var warnings = [];
    raw = (raw && typeof raw === 'object') ? raw : {};
    var amount = parseNumber(pick(raw, ['amount', 'billAmount', 'bill_amount', 'totalAmount', 'total_amount', 'total', 'amountDue', 'amount_due', 'payable']));
    var units = parseNumber(pick(raw, ['units', 'unitsConsumed', 'units_consumed', 'consumption', 'unit', 'kwh', 'kWh']));
    var curR = parseNumber(pick(raw, ['currentReading', 'current_reading', 'presentReading', 'present_reading']));
    var prevR = parseNumber(pick(raw, ['previousReading', 'previous_reading', 'prevReading', 'prev_reading']));

    if (units === null && curR !== null && prevR !== null && curR >= prevR) {
      units = round(curR - prevR, 2);
      warnings.push('unitsFromReadings');
    }
    if (amount !== null && amount < 0) { warnings.push('negativeAmount'); }
    if (units !== null && units < 0) { warnings.push('negativeUnits'); units = null; }

    var days = parseNumber(pick(raw, ['days', 'billingDays', 'billing_days', 'periodDays']));
    var start = parseDate(pick(raw, ['periodStart', 'period_start', 'billingStart', 'startDate', 'fromDate', 'from']));
    var end = parseDate(pick(raw, ['periodEnd', 'period_end', 'billingEnd', 'endDate', 'toDate', 'to']));
    if (days === null && start && end) days = Math.round((end - start) / 86400000);
    if (days !== null && (days <= 0 || days > 130)) { warnings.push('badPeriod'); days = null; }

    var type = String(pick(raw, ['type', 'billType', 'bill_type', 'utility']) || '').toLowerCase();
    type = /gas|sui/.test(type) ? 'gas' : (/elec|power|wapda|k-?electric|lesco|iesco|fesco|hesco|sepco|mepco|pesco|qesco|tesco/.test(type) ? 'electricity' : (type || null));

    return {
      type: type,
      amount: amount,
      units: units,
      days: days,
      label: pick(raw, ['label', 'month', 'billingMonth', 'billing_month']),
      warnings: warnings
    };
  }

  /* ------------------------------------------------------------------ *
   * 2. Core math
   * ------------------------------------------------------------------ */
  var SAME_THRESHOLD_PCT = 0.5; // changes smaller than 0.5% are reported as "about the same"

  function metric(cur, prev) {
    if (cur === null || prev === null || cur === undefined || prev === undefined)
      return { current: cur === undefined ? null : cur, previous: prev === undefined ? null : prev, diff: null, pct: null, trend: 'unknown' };
    var raw = cur - prev;
    var pct = null, trend;
    if (prev === 0) { pct = (cur === 0) ? 0 : null; }
    else pct = raw / Math.abs(prev) * 100;
    if (raw === 0) trend = 'same';
    else if (pct === null) trend = raw > 0 ? 'up' : 'down';
    else if (Math.abs(pct) < SAME_THRESHOLD_PCT) trend = 'same';
    else trend = raw > 0 ? 'up' : 'down';
    return {
      current: round(cur, 2), previous: round(prev, 2),
      diff: round(raw, 2), pct: pct === null ? null : round(pct, 1), trend: trend
    };
  }

  /**
   * Main entry. Never throws. Returns:
   * { ok, amount, units, perDay, ratePerUnit, insights[], warnings[], current, previous }
   * Each metric: { current, previous, diff, pct, trend: 'up'|'down'|'same'|'unknown' }
   * insights/warnings are arrays of { code, params } (translated by the renderer),
   * plus summaries in { en, ur } via result.summary.
   */
  function compareBills(currentRaw, previousRaw) {
    var cur, prev;
    try { cur = normalizeBill(currentRaw); prev = normalizeBill(previousRaw); }
    catch (e) { cur = normalizeBill(null); prev = normalizeBill(null); }

    var warnings = [];
    cur.warnings.forEach(function (w) { warnings.push({ code: w, params: { which: 'current' } }); });
    prev.warnings.forEach(function (w) { warnings.push({ code: w, params: { which: 'previous' } }); });

    var amount = metric(cur.amount, prev.amount);
    var units = metric(cur.units, prev.units);

    // Per-day usage: fair comparison when billing periods differ (e.g. 28 vs 31 days)
    var upd = (cur.units !== null && cur.days && prev.units !== null && prev.days)
      ? metric(cur.units / cur.days, prev.units / prev.days) : metric(null, null);
    var apd = (cur.amount !== null && cur.days && prev.amount !== null && prev.days)
      ? metric(cur.amount / cur.days, prev.amount / prev.days) : metric(null, null);

    // Effective price per unit (reveals tariff / slab / tax effects)
    var rate = (cur.units > 0 && prev.units > 0 && cur.amount !== null && prev.amount !== null)
      ? metric(cur.amount / cur.units, prev.amount / prev.units) : metric(null, null);

    if (cur.type && prev.type && cur.type !== prev.type) warnings.push({ code: 'typeMismatch', params: {} });
    if (cur.amount !== null && prev.amount !== null && cur.amount === prev.amount &&
        cur.units !== null && prev.units !== null && cur.units === prev.units)
      warnings.push({ code: 'identical', params: {} });
    if (cur.amount === null) warnings.push({ code: 'missingAmount', params: { which: 'current' } });
    if (prev.amount === null) warnings.push({ code: 'missingAmount', params: { which: 'previous' } });
    if (cur.units === null) warnings.push({ code: 'missingUnits', params: { which: 'current' } });
    if (prev.units === null) warnings.push({ code: 'missingUnits', params: { which: 'previous' } });
    if (cur.days && prev.days && Math.abs(cur.days - prev.days) >= 3)
      warnings.push({ code: 'periodDiffers', params: { a: cur.days, b: prev.days } });

    // Insights
    var insights = [];
    if (units.pct !== null && amount.pct !== null && amount.trend === 'up' && amount.pct - units.pct > 5)
      insights.push({ code: 'billGrewFaster', params: {} });
    if (units.trend === 'down' && amount.trend === 'up')
      insights.push({ code: 'lessUsedMorePaid', params: {} });
    if (units.trend === 'up' && amount.trend === 'down')
      insights.push({ code: 'moreUsedLessPaid', params: {} });
    if (rate.trend === 'up' && rate.pct !== null && rate.pct >= 5)
      insights.push({ code: 'rateUp', params: { pct: rate.pct } });
    if (upd.trend !== 'unknown' && units.trend !== 'unknown' && upd.trend !== units.trend)
      insights.push({ code: 'perDayDiffers', params: { trend: upd.trend, pct: upd.pct } });
    if (units.trend === 'up' && units.pct !== null && units.pct >= 20)
      insights.push({ code: 'bigUsageJump', params: { pct: units.pct } });

    var hasAmount = amount.trend !== 'unknown';
    var hasUnits = units.trend !== 'unknown';

    var result = {
      ok: hasAmount || hasUnits,
      current: cur, previous: prev,
      amount: amount, units: units,
      perDay: upd, amountPerDay: apd, ratePerUnit: rate,
      insights: insights, warnings: warnings
    };
    result.summary = { en: summarize(result, 'en'), ur: summarize(result, 'ur') };
    return result;
  }

  /* ------------------------------------------------------------------ *
   * 3. Text (English + Urdu)
   * ------------------------------------------------------------------ */
  function num(n, lang) {
    var s = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return s; // Western digits are the norm in Pakistani bills, keep them for clarity
  }

  var T = {
    en: {
      dir: 'ltr',
      title: 'Bill comparison', previous: 'Previous', current: 'Current',
      amount: 'Bill amount', units: 'Units consumed', perDay: 'Units per day', rate: 'Cost per unit',
      change: 'Change', noData: 'Not enough data to draw this chart.',
      up: 'higher', down: 'lower', same: 'about the same', unknown: 'unknown',
      insights: 'What this means', warnings: 'Please check',
      failed: 'We could not compare these bills. Please make sure both bills have an amount or units.',
      chartA: 'Bill amount', chartU: 'Units consumed', vsPrev: 'vs previous bill',
      lang: 'Language'
    },
    ur: {
      dir: 'rtl',
      title: 'بلوں کا موازنہ', previous: 'پچھلا', current: 'موجودہ',
      amount: 'بل کی رقم', units: 'استعمال شدہ یونٹس', perDay: 'یومیہ یونٹس', rate: 'فی یونٹ لاگت',
      change: 'تبدیلی', noData: 'یہ گراف بنانے کے لیے معلومات کافی نہیں ہیں۔',
      up: 'زیادہ', down: 'کم', same: 'تقریباً برابر', unknown: 'نامعلوم',
      insights: 'اس کا مطلب', warnings: 'براہ کرم جانچ لیں',
      failed: 'ہم ان بلوں کا موازنہ نہیں کر سکے۔ براہ کرم یقینی بنائیں کہ دونوں بلوں میں رقم یا یونٹس موجود ہیں۔',
      chartA: 'بل کی رقم', chartU: 'استعمال شدہ یونٹس', vsPrev: 'پچھلے بل کے مقابلے میں',
      lang: 'زبان'
    }
  };

  function summarize(r, lang) {
    var t = T[lang], parts = [];
    if (!r.ok) return t.failed;
    var a = r.amount, u = r.units;
    if (lang === 'en') {
      if (a.trend === 'same') parts.push('Your current bill is about the same as your previous bill.');
      else if (a.trend !== 'unknown') parts.push('Your current bill is Rs. ' + num(a.diff) + (a.pct !== null ? ' (' + num(a.pct) + '%)' : '') + ' ' + t[a.trend] + ' than your previous bill.');
      if (u.trend === 'same') parts.push('Your consumption is about the same.');
      else if (u.trend !== 'unknown') parts.push('You used ' + num(u.diff) + ' units ' + (u.trend === 'up' ? 'more' : 'less') + (u.pct !== null ? ' (' + num(u.pct) + '%)' : '') + ' than last time.');
    } else {
      if (a.trend === 'same') parts.push('آپ کا موجودہ بل پچھلے بل کے تقریباً برابر ہے۔');
      else if (a.trend !== 'unknown') parts.push('آپ کا موجودہ بل پچھلے بل سے ' + num(a.diff) + ' روپے' + (a.pct !== null ? ' (' + num(a.pct) + '٪)' : '') + ' ' + t[a.trend] + ' ہے۔');
      if (u.trend === 'same') parts.push('آپ کا استعمال تقریباً برابر ہے۔');
      else if (u.trend !== 'unknown') parts.push('آپ نے پچھلی بار کے مقابلے میں ' + num(u.diff) + ' یونٹس ' + t[u.trend] + ' استعمال کیے' + (u.pct !== null ? ' (' + num(u.pct) + '٪)' : '') + '۔');
    }
    return parts.join(' ');
  }

  var MSG = {
    en: {
      billGrewFaster: function () { return 'Your bill grew faster than your usage. The price per unit may have risen because of higher slabs, taxes or fuel adjustments.'; },
      lessUsedMorePaid: function () { return 'You used fewer units but paid more. Check taxes, arrears, fuel adjustment or fixed charges on the bill.'; },
      moreUsedLessPaid: function () { return 'You used more units but paid less. A lower tariff slab, subsidy or earlier arrears may explain this.'; },
      rateUp: function (p) { return 'Your cost per unit rose by ' + num(p.pct) + '%.'; },
      perDayDiffers: function (p) { return 'Per day, your usage is ' + (p.trend === 'up' ? 'higher' : 'lower') + (p.pct !== null ? ' (' + num(p.pct) + '%)' : '') + ' because the two bills cover different numbers of days.'; },
      bigUsageJump: function (p) { return 'Your consumption jumped by ' + num(p.pct) + '%. Check for new appliances, seasonal use (AC, heater, geyser) or a faulty device.'; },
      unitsFromReadings: function (p) { return 'Units were calculated from the meter readings on the ' + p.which + ' bill.'; },
      negativeAmount: function (p) { return 'The ' + p.which + ' bill amount is negative (credit or adjustment). Please verify it.'; },
      negativeUnits: function (p) { return 'The ' + p.which + ' bill has negative units, so it was ignored.'; },
      badPeriod: function (p) { return 'The billing period on the ' + p.which + ' bill looks wrong, so per-day figures were skipped.'; },
      typeMismatch: function () { return 'One bill looks like electricity and the other like gas. Comparing them may be misleading.'; },
      identical: function () { return 'Both bills have identical amount and units. Did you upload the same bill twice?'; },
      missingAmount: function (p) { return 'The ' + p.which + ' bill amount is missing.'; },
      missingUnits: function (p) { return 'The ' + p.which + ' bill units are missing.'; },
      periodDiffers: function (p) { return 'The bills cover different periods (' + p.a + ' vs ' + p.b + ' days).'; }
    },
    ur: {
      billGrewFaster: function () { return 'آپ کا بل استعمال کے مقابلے میں زیادہ بڑھا ہے۔ اونچے سلیب، ٹیکس یا فیول ایڈجسٹمنٹ کی وجہ سے فی یونٹ قیمت بڑھ سکتی ہے۔'; },
      lessUsedMorePaid: function () { return 'آپ نے کم یونٹس استعمال کیے مگر بل زیادہ ہے۔ بل پر ٹیکس، بقایا جات، فیول ایڈجسٹمنٹ یا مقررہ چارجز دیکھ لیں۔'; },
      moreUsedLessPaid: function () { return 'آپ نے زیادہ یونٹس استعمال کیے مگر بل کم ہے۔ کم ٹیرف سلیب، سبسڈی یا پچھلے بقایا جات اس کی وجہ ہو سکتے ہیں۔'; },
      rateUp: function (p) { return 'آپ کی فی یونٹ لاگت ' + num(p.pct) + '٪ بڑھ گئی ہے۔'; },
      perDayDiffers: function (p) { return 'روزانہ کے حساب سے آپ کا استعمال ' + (p.trend === 'up' ? 'زیادہ' : 'کم') + (p.pct !== null ? ' (' + num(p.pct) + '٪)' : '') + ' ہے کیونکہ دونوں بلوں کے دنوں کی تعداد مختلف ہے۔'; },
      bigUsageJump: function (p) { return 'آپ کا استعمال ' + num(p.pct) + '٪ بڑھ گیا ہے۔ نئے آلات، موسمی استعمال (اے سی، ہیٹر، گیزر) یا خراب آلے کو چیک کریں۔'; },
      unitsFromReadings: function (p) { return 'یونٹس میٹر ریڈنگ سے نکالے گئے ہیں (' + (p.which === 'current' ? 'موجودہ' : 'پچھلا') + ' بل)۔'; },
      negativeAmount: function (p) { return (p.which === 'current' ? 'موجودہ' : 'پچھلے') + ' بل کی رقم منفی ہے (کریڈٹ یا ایڈجسٹمنٹ)۔ براہ کرم تصدیق کریں۔'; },
      negativeUnits: function (p) { return (p.which === 'current' ? 'موجودہ' : 'پچھلے') + ' بل کے یونٹس منفی تھے، اس لیے نظر انداز کیے گئے۔'; },
      badPeriod: function (p) { return (p.which === 'current' ? 'موجودہ' : 'پچھلے') + ' بل کی مدت درست نہیں لگتی، اس لیے یومیہ اعداد شامل نہیں کیے گئے۔'; },
      typeMismatch: function () { return 'ایک بل بجلی کا اور دوسرا گیس کا لگتا ہے۔ ان کا موازنہ گمراہ کن ہو سکتا ہے۔'; },
      identical: function () { return 'دونوں بلوں کی رقم اور یونٹس بالکل ایک جیسے ہیں۔ کیا آپ نے ایک ہی بل دو بار اپ لوڈ کیا؟'; },
      missingAmount: function (p) { return (p.which === 'current' ? 'موجودہ' : 'پچھلے') + ' بل کی رقم نہیں ملی۔'; },
      missingUnits: function (p) { return (p.which === 'current' ? 'موجودہ' : 'پچھلے') + ' بل کے یونٹس نہیں ملے۔'; },
      periodDiffers: function (p) { return 'دونوں بلوں کی مدت مختلف ہے (' + p.a + ' بمقابلہ ' + p.b + ' دن)۔'; }
    }
  };

  function message(item, lang) {
    var f = MSG[lang] && MSG[lang][item.code];
    return f ? f(item.params || {}) : '';
  }

  /* ------------------------------------------------------------------ *
   * 4. Rendering (pure SVG + HTML, no libraries, XSS-safe)
   * ------------------------------------------------------------------ */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var CSS = [
    '.bb-root{--bb-ink:#1b2430;--bb-mute:#5d6877;--bb-surface:#fff;--bb-line:#d9dee5;--bb-prev:#9aa5b4;--bb-up:#b42318;--bb-down:#16784a;--bb-same:#3b6ea5;--bb-upbg:#fdecea;--bb-downbg:#e6f4ec;--bb-samebg:#e8f0f9;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Nastaliq Urdu",sans-serif;color:var(--bb-ink);line-height:1.5;box-sizing:border-box}',
    '@media (prefers-color-scheme:dark){.bb-root{--bb-ink:#e8ecf2;--bb-mute:#a2adbb;--bb-surface:#1a2029;--bb-line:#323c49;--bb-prev:#7c8797;--bb-up:#ff8a7d;--bb-down:#5fd39a;--bb-same:#7db3ee;--bb-upbg:#3a1f1c;--bb-downbg:#17301f;--bb-samebg:#1b2b3d}}',
    '.bb-root *{box-sizing:border-box}',
    '.bb-root[dir=rtl]{font-family:"Noto Nastaliq Urdu","Noto Naskh Arabic","Jameel Noori Nastaleeq",system-ui,sans-serif;line-height:2}',
    '.bb-banner{border-radius:10px;padding:14px 16px;margin:0 0 14px;font-size:1.05rem;font-weight:600;border-inline-start:6px solid var(--bb-same);background:var(--bb-samebg)}',
    '.bb-banner.bb-up{border-color:var(--bb-up);background:var(--bb-upbg)}.bb-banner.bb-down{border-color:var(--bb-down);background:var(--bb-downbg)}',
    '.bb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 14px}',
    '.bb-card{background:var(--bb-surface);border:1px solid var(--bb-line);border-radius:8px;padding:12px 14px}',
    '.bb-label{font-size:.85rem;color:var(--bb-mute)}',
    '.bb-big{font-size:1.5rem;font-weight:700;margin:2px 0}',
    '.bb-delta{font-size:.9rem;font-weight:600}',
    '.bb-delta.bb-up{color:var(--bb-up)}.bb-delta.bb-down{color:var(--bb-down)}.bb-delta.bb-same{color:var(--bb-same)}.bb-delta.bb-unknown{color:var(--bb-mute)}',
    '.bb-prevline{font-size:.8rem;color:var(--bb-mute)}',
    '.bb-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin:0 0 14px}',
    '.bb-chart h4{margin:0 0 4px;font-size:.95rem}',
    '.bb-chart svg{width:100%;height:auto;max-width:100%;display:block}',
    '.bb-chart text{fill:var(--bb-ink);font-size:12px;font-family:inherit}',
    '.bb-chart .bb-axis{stroke:var(--bb-line)}.bb-chart .bb-sub{fill:var(--bb-mute)}',
    '.bb-bar-prev{fill:var(--bb-prev)}.bb-bar-up{fill:var(--bb-up)}.bb-bar-down{fill:var(--bb-down)}.bb-bar-same{fill:var(--bb-same)}.bb-bar-unknown{fill:var(--bb-prev)}',
    '.bb-list{margin:0 0 14px;padding-inline-start:20px}.bb-list li{margin:4px 0}',
    '.bb-warn{background:#fff7e0;color:#5c4400;border:1px solid #f0d27a;border-radius:8px;padding:10px 14px;margin:0 0 14px}',
    '@media (prefers-color-scheme:dark){.bb-warn{background:#3a3115;color:#f4e2a8;border-color:#6b5a20}}',
    '.bb-warn ul{margin:4px 0 0;padding-inline-start:20px}.bb-h{margin:0 0 6px;font-size:1rem}.bb-muted{color:var(--bb-mute)}',
    '@media (max-width:420px){.bb-big{font-size:1.3rem}}'
  ].join('');

  function injectCss(doc) {
    if (!doc || doc.getElementById('bb-compare-css')) return;
    var s = doc.createElement('style'); s.id = 'bb-compare-css'; s.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(s);
  }

  function fmtMoney(n, cur) { return n === null ? '—' : cur + ' ' + n.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function fmtNum(n) { return n === null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }); }

  function deltaText(m, t, fmt) {
    if (m.trend === 'unknown') return t.unknown;
    if (m.trend === 'same') return t.same;
    var arrow = m.trend === 'up' ? '▲ ' : '▼ ';
    return arrow + fmt(Math.abs(m.diff)) + (m.pct !== null ? ' (' + Math.abs(m.pct) + '%)' : '') + ' ' + t[m.trend];
  }

  function statCard(label, m, t, fmt) {
    return '<div class="bb-card"><div class="bb-label">' + esc(label) + '</div>' +
      '<div class="bb-big">' + esc(fmt(m.current)) + '</div>' +
      '<div class="bb-delta bb-' + m.trend + '">' + esc(deltaText(m, t, fmt)) + '</div>' +
      '<div class="bb-prevline">' + esc(t.previous) + ': ' + esc(fmt(m.previous)) + '</div></div>';
  }

  function barChart(title, m, t, fmt) {
    var head = '<div class="bb-card bb-chart"><h4>' + esc(title) + '</h4>';
    if (m.current === null || m.previous === null) return head + '<p class="bb-muted">' + esc(t.noData) + '</p></div>';
    var W = 300, H = 190, top = 28, base = 150, avail = base - top;
    var max = Math.max(m.current, m.previous, 0) || 1;
    var hp = Math.max(2, Math.max(0, m.previous) / max * avail);
    var hc = Math.max(2, Math.max(0, m.current) / max * avail);
    var label = title + ': ' + t.previous + ' ' + fmt(m.previous) + ', ' + t.current + ' ' + fmt(m.current);
    return head +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">' +
      '<line class="bb-axis" x1="20" x2="280" y1="' + base + '" y2="' + base + '"/>' +
      '<rect class="bb-bar-prev" x="55" width="72" y="' + (base - hp) + '" height="' + hp + '" rx="4"/>' +
      '<rect class="bb-bar-' + m.trend + '" x="173" width="72" y="' + (base - hc) + '" height="' + hc + '" rx="4"/>' +
      '<text x="91" y="' + (base - hp - 6) + '" text-anchor="middle">' + esc(fmt(m.previous)) + '</text>' +
      '<text x="209" y="' + (base - hc - 6) + '" text-anchor="middle">' + esc(fmt(m.current)) + '</text>' +
      '<text class="bb-sub" x="91" y="' + (base + 20) + '" text-anchor="middle">' + esc(t.previous) + '</text>' +
      '<text class="bb-sub" x="209" y="' + (base + 20) + '" text-anchor="middle">' + esc(t.current) + '</text>' +
      '</svg></div>';
  }

  /** Builds the full report HTML string (useful for React: dangerouslySetInnerHTML). */
  function buildHtml(result, opts) {
    opts = opts || {};
    var lang = opts.lang === 'ur' ? 'ur' : 'en';
    var cur = opts.currency || 'Rs.';
    var t = T[lang];
    var money = function (n) { return fmtMoney(n, cur); };
    var h = '';
    if (!result || !result.ok) {
      h += '<div class="bb-banner">' + esc(t.failed) + '</div>';
    } else {
      var tone = result.amount.trend !== 'unknown' ? result.amount.trend : result.units.trend;
      h += '<div class="bb-banner bb-' + tone + '" role="status">' + esc(result.summary[lang]) + '</div>';
      h += '<div class="bb-grid">' +
        statCard(t.amount, result.amount, t, money) +
        statCard(t.units, result.units, t, fmtNum) +
        (result.perDay.trend !== 'unknown' ? statCard(t.perDay, result.perDay, t, fmtNum) : '') +
        (result.ratePerUnit.trend !== 'unknown' ? statCard(t.rate, result.ratePerUnit, t, money) : '') +
        '</div>';
      h += '<div class="bb-charts">' + barChart(t.chartA, result.amount, t, money) + barChart(t.chartU, result.units, t, fmtNum) + '</div>';
      var ins = result.insights.map(function (i) { return message(i, lang); }).filter(Boolean);
      if (ins.length) h += '<h3 class="bb-h">' + esc(t.insights) + '</h3><ul class="bb-list">' + ins.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
    var ws = (result ? result.warnings : []).map(function (w) { return message(w, lang); }).filter(Boolean);
    if (ws.length) h += '<div class="bb-warn" role="alert"><strong>' + esc(t.warnings) + '</strong><ul>' + ws.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    return '<div class="bb-root" dir="' + t.dir + '" lang="' + lang + '">' + h + '</div>';
  }

  /** Renders into a DOM element. */
  function renderComparison(el, result, opts) {
    if (!el) return;
    injectCss(el.ownerDocument);
    el.innerHTML = buildHtml(result, opts);
  }

  return {
    compareBills: compareBills,
    normalizeBill: normalizeBill,
    renderComparison: renderComparison,
    buildHtml: buildHtml,
    parseNumber: parseNumber,
    parseDate: parseDate,
    getCss: function () { return CSS; }
  };
});
