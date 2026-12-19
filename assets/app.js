/* BillBuddy AI demo app — wires Member 2 (extraction shapes), Member 3
   (billCompare.js) and Member 4 (explanation + tips) into one flow. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var lang = 'en';
  var lastResult = null;
  var lastCurrent = null;
  var lastPrevious = null;

  var I18N = {
    en: {
      navDemo: 'Live Demo', navHow: 'How it works', navAgents: 'AI Agents',
      eyebrow: 'Intelligent Utility Bill Assistant',
      heroTitle: 'Understand your utility bill in seconds',
      heroSub: 'Upload or enter your electricity or gas bill. BillBuddy AI explains every charge in simple words, compares it with last month, reminds you about the due date and tells you how to save.',
      badgeTests: '17/17 comparison tests pass', badgeAgents: '4 AI agents', heroCta: 'Try the live demo ↓',
      step1: 'Add your bills', step2: 'Comparison & analysis', step3: 'Simple explanation, reminder & saving tips',
      tabManual: 'Samples & manual entry', tabJson: 'Extractor JSON', tabText: 'Paste bill text', tabUpload: 'Upload bill image',
      trySample: 'Try a sample:', sampleElec: '⚡ Electricity (bill went up)', sampleGepco: '🧾 GEPCO verified bill',
      sampleGas: '🔥 Gas (bill went down)', sampleSame: 'Same-bill check',
      currentBill: 'Current bill', previousBill: 'Previous bill', provider: 'Provider',
      amount: 'Amount payable (Rs.)', units: 'Units consumed', prevReading: 'Previous reading',
      currReading: 'Current reading', periodStart: 'Period start', periodEnd: 'Period end', dueDate: 'Due date',
      jsonHelp: 'Paste the JSON produced by the Member 2 Bill Reading Agent (Gemini extractor). BillBuddy maps its fields automatically — different key spellings, “Rs. 12,450” formats and Urdu digits all work.',
      jsonLoad: 'Load JSON & compare',
      textHelp: 'Paste the text of a bill (for example copied from a PDF or an SMS). BillBuddy extracts the amount, units, readings and due date, then fills the current-bill form.',
      textExtract: 'Extract from text',
      uploadHelp: 'Choose a photo of your bill. In the full system the Member 2 Gemini agent reads the image; in this static demo your image is previewed locally and a verified sample extraction (GEPCO) is loaded so you can see the complete flow. Nothing leaves your browser.',
      chooseImage: 'Choose bill image', uploadSample: 'Use sample bill image', uploadExtract: 'Read bill (sample extraction)',
      compare: 'Compare bills', download: 'Download comparison JSON',
      explainTitle: '💬 What changed, in simple words', reminderTitle: '⏰ Due-date reminder', tipsTitle: '💡 5 saving tips for this bill',
      howTitle: 'How it works',
      how1: 'Bill Reading Agent extracts provider, readings, units, charges and due date from a bill image/PDF into JSON (Gemini).',
      how2: 'Analysis Agent compares current vs previous bill: amount, units, cost per unit, per-day usage, slabs and warnings.',
      how3: 'Explanation Agent turns the numbers into simple English or Urdu and explains why the bill changed.',
      how4: 'Reminder & Suggestion Agents track the due date and give practical saving tips.',
      agentsTitle: 'The 4 AI agents (team modules)',
      agent1: 'Web interface: bill upload, results dashboard, English/Urdu RTL.',
      agent2: 'Gemini extractor (Streamlit) — tested on IESCO net-metering and GEPCO bills, with reading verification.',
      agent3: 'Zero-dependency comparison engine (billCompare.js) — 17 automated tests, Urdu digits, XSS-safe rendering.',
      agent4: 'Gemini explainer + saving tips, with an offline fallback so the demo works with no API key.',
      disclaimer: 'AI extraction can make mistakes. Always compare extracted values with your original bill before paying.',
      statAmount: 'Bill amount', statUnits: 'Units used', statRate: 'Cost per unit', statPerDay: 'Units per day',
      vsLast: 'vs last bill', noDue: 'Add a due date to the current bill to see the reminder.',
      dueIn: 'Your bill of Rs. {amt} is due on {date} — {days} day(s) left. Pay before the due date to avoid the late-payment surcharge.',
      dueToday: 'Your bill of Rs. {amt} is due TODAY ({date}). Pay now to avoid the late-payment surcharge.',
      dueOver: 'Your bill of Rs. {amt} was due on {date} — {days} day(s) overdue. A late-payment surcharge may already apply.',
      extracted: 'Extracted', notFound: 'Nothing could be extracted — check the text and try again.'
    },
    ur: {
      navDemo: 'لائیو ڈیمو', navHow: 'یہ کیسے کام کرتا ہے', navAgents: 'اے آئی ایجنٹس',
      eyebrow: 'ذہین یوٹیلیٹی بل اسسٹنٹ',
      heroTitle: 'اپنا یوٹیلیٹی بل سیکنڈوں میں سمجھیں',
      heroSub: 'اپنا بجلی یا گیس کا بل اپ لوڈ کریں یا درج کریں۔ بل بڈی اے آئی ہر چارج آسان الفاظ میں سمجھاتا ہے، پچھلے مہینے سے موازنہ کرتا ہے، آخری تاریخ یاد دلاتا ہے اور بچت کے طریقے بتاتا ہے۔',
      badgeTests: '17/17 موازنے کے ٹیسٹ پاس', badgeAgents: '4 اے آئی ایجنٹس', heroCta: 'لائیو ڈیمو آزمائیں ↓',
      step1: 'اپنے بل شامل کریں', step2: 'موازنہ اور تجزیہ', step3: 'آسان وضاحت، یاددہانی اور بچت کی تجاویز',
      tabManual: 'نمونے اور دستی اندراج', tabJson: 'ایکسٹریکٹر JSON', tabText: 'بل کا متن چسپاں کریں', tabUpload: 'بل کی تصویر اپ لوڈ کریں',
      trySample: 'نمونہ آزمائیں:', sampleElec: '⚡ بجلی (بل بڑھ گیا)', sampleGepco: '🧾 GEPCO تصدیق شدہ بل',
      sampleGas: '🔥 گیس (بل کم ہوا)', sampleSame: 'ایک ہی بل کی جانچ',
      currentBill: 'موجودہ بل', previousBill: 'پچھلا بل', provider: 'کمپنی',
      amount: 'قابلِ ادا رقم (روپے)', units: 'استعمال شدہ یونٹس', prevReading: 'پچھلی ریڈنگ',
      currReading: 'موجودہ ریڈنگ', periodStart: 'مدت آغاز', periodEnd: 'مدت اختتام', dueDate: 'آخری تاریخ',
      jsonHelp: 'ممبر 2 بل ریڈنگ ایجنٹ (Gemini ایکسٹریکٹر) کا JSON چسپاں کریں۔ بل بڈی اس کے فیلڈز خودکار طور پر سمجھ لیتا ہے — مختلف نام، ”Rs. 12,450“ فارمیٹ اور اردو ہندسے سب کام کرتے ہیں۔',
      jsonLoad: 'JSON لوڈ کریں اور موازنہ کریں',
      textHelp: 'بل کا متن چسپاں کریں (مثلاً PDF یا SMS سے کاپی کیا ہوا)۔ بل بڈی رقم، یونٹس، ریڈنگ اور آخری تاریخ نکال کر موجودہ بل کا فارم بھر دے گا۔',
      textExtract: 'متن سے نکالیں',
      uploadHelp: 'اپنے بل کی تصویر منتخب کریں۔ مکمل نظام میں ممبر 2 Gemini ایجنٹ تصویر پڑھتا ہے؛ اس ڈیمو میں تصویر آپ کے براؤزر میں دکھائی جاتی ہے اور تصدیق شدہ نمونہ (GEPCO) لوڈ ہوتا ہے۔ کوئی ڈیٹا براؤزر سے باہر نہیں جاتا۔',
      chooseImage: 'بل کی تصویر منتخب کریں', uploadSample: 'نمونہ بل تصویر استعمال کریں', uploadExtract: 'بل پڑھیں (نمونہ)',
      compare: 'بلوں کا موازنہ کریں', download: 'موازنہ JSON ڈاؤن لوڈ کریں',
      explainTitle: '💬 آسان الفاظ میں کیا بدلا', reminderTitle: '⏰ آخری تاریخ کی یاددہانی', tipsTitle: '💡 اس بل کے لیے 5 بچت تجاویز',
      howTitle: 'یہ کیسے کام کرتا ہے',
      how1: 'بل ریڈنگ ایجنٹ بل کی تصویر/PDF سے کمپنی، ریڈنگ، یونٹس، چارجز اور آخری تاریخ نکال کر JSON بناتا ہے (Gemini)۔',
      how2: 'تجزیہ ایجنٹ موجودہ اور پچھلے بل کا موازنہ کرتا ہے: رقم، یونٹس، فی یونٹ لاگت، یومیہ استعمال اور انتباہات۔',
      how3: 'وضاحت ایجنٹ اعداد کو آسان انگریزی یا اردو میں بدل کر بتاتا ہے کہ بل کیوں بدلا۔',
      how4: 'یاددہانی اور تجویز ایجنٹس آخری تاریخ کا خیال رکھتے ہیں اور بچت کی عملی تجاویز دیتے ہیں۔',
      agentsTitle: '4 اے آئی ایجنٹس (ٹیم ماڈیولز)',
      agent1: 'ویب انٹرفیس: بل اپ لوڈ، نتائج کا ڈیش بورڈ، انگریزی/اردو RTL۔',
      agent2: 'Gemini ایکسٹریکٹر (Streamlit) — IESCO نیٹ میٹرنگ اور GEPCO بلوں پر آزمایا گیا، ریڈنگ کی تصدیق کے ساتھ۔',
      agent3: 'بغیر کسی لائبریری کے موازنہ انجن (billCompare.js) — 17 خودکار ٹیسٹ، اردو ہندسے، محفوظ رینڈرنگ۔',
      agent4: 'Gemini وضاحت اور بچت تجاویز، آف لائن متبادل کے ساتھ تاکہ ڈیمو بغیر API key کے چلے۔',
      disclaimer: 'اے آئی نکالنے میں غلطی کر سکتی ہے۔ ادائیگی سے پہلے اقدار اصل بل سے ضرور ملائیں۔',
      statAmount: 'بل کی رقم', statUnits: 'استعمال شدہ یونٹس', statRate: 'فی یونٹ لاگت', statPerDay: 'یومیہ یونٹس',
      vsLast: 'پچھلے بل کے مقابلے میں', noDue: 'یاددہانی دیکھنے کے لیے موجودہ بل کی آخری تاریخ شامل کریں۔',
      dueIn: 'آپ کا بل Rs. {amt} مورخہ {date} کو واجب ہے — {days} دن باقی ہیں۔ سرچارج سے بچنے کے لیے وقت پر ادا کریں۔',
      dueToday: 'آپ کا بل Rs. {amt} آج ({date}) واجب ہے۔ سرچارج سے بچنے کے لیے ابھی ادا کریں۔',
      dueOver: 'آپ کا بل Rs. {amt} مورخہ {date} کو واجب تھا — {days} دن گزر چکے ہیں۔ تاخیر کا سرچارج لگ سکتا ہے۔',
      extracted: 'نکالا گیا', notFound: 'کچھ نہیں نکالا جا سکا — متن چیک کر کے دوبارہ کوشش کریں۔'
    }
  };

  function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }

  function applyLang() {
    document.documentElement.lang = lang === 'ur' ? 'ur' : 'en';
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (I18N[lang][key]) el.textContent = I18N[lang][key];
    });
    $('btn-en').classList.toggle('active', lang === 'en');
    $('btn-ur').classList.toggle('active', lang === 'ur');
    if (lastResult) renderAll(lastResult);
  }

  /* ---------------- samples ---------------- */
  var SAMPLES = {
    elec: {
      c: { provider: 'LESCO', amount: 18450, units: 520, prevreading: 12480, currreading: 13000, start: '05/11/2026', end: '05/12/2026', due: '2026-12-28' },
      p: { provider: 'LESCO', amount: 12300, units: 410, prevreading: 12070, currreading: 12480, start: '05/10/2026', end: '05/11/2026', due: '2026-11-27' }
    },
    gepco: {
      c: { provider: 'GEPCO', amount: 4976, units: 120, prevreading: 9556, currreading: 9676, start: '30/12/2023', end: '30/01/2024', due: '2026-12-24' },
      p: { provider: 'GEPCO', amount: 3890, units: 98, prevreading: 9458, currreading: 9556, start: '29/11/2023', end: '30/12/2023', due: '2026-11-24' }
    },
    gas: {
      c: { provider: 'SNGPL', amount: 1850, units: 38, prevreading: '', currreading: '', start: '01/12/2026', end: '31/12/2026', due: '2027-01-10' },
      p: { provider: 'SNGPL', amount: 2100, units: 44, prevreading: '', currreading: '', start: '01/11/2026', end: '30/11/2026', due: '2026-12-10' }
    },
    same: {
      c: { provider: 'IESCO', amount: 5000, units: 300, prevreading: '', currreading: '', start: '', end: '', due: '' },
      p: { provider: 'IESCO', amount: 5000, units: 300, prevreading: '', currreading: '', start: '', end: '', due: '' }
    }
  };

  var FIELDS = ['provider', 'amount', 'units', 'prevreading', 'currreading', 'start', 'end', 'due'];
  function fill(prefix, o) {
    FIELDS.forEach(function (k) { $(prefix + '-' + k).value = (o[k] === undefined || o[k] === null) ? '' : o[k]; });
  }
  function readForm(prefix) {
    return {
      type: $(prefix + '-provider').value,
      amount: $(prefix + '-amount').value,
      units: $(prefix + '-units').value,
      previousReading: $(prefix + '-prevreading').value,
      currentReading: $(prefix + '-currreading').value,
      periodStart: $(prefix + '-start').value,
      periodEnd: $(prefix + '-end').value,
      dueDate: $(prefix + '-due').value
    };
  }

  /* ---------------- offline explainer (Member 4 fallback, JS port) ---------------- */
  function fmt(n) { return n === null || n === undefined ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function pctText(m) { return m.pct === null ? '' : ' (' + (m.pct > 0 ? '+' : '') + fmt(m.pct) + '%)'; }

  function explain(r) {
    if (!r || !r.ok) {
      return lang === 'ur'
        ? 'موازنے کے لیے دونوں بلوں کی رقم درکار ہے۔ نمونہ منتخب کریں یا دونوں فارم بھریں۔'
        : 'Both bill amounts are needed for a comparison. Pick a sample or fill both forms.';
    }
    var a = r.amount, u = r.units;
    var parts = [];
    if (lang === 'ur') {
      if (a.trend === 'up') parts.push('آپ کا بل پچھلے مہینے سے Rs. ' + fmt(Math.abs(a.diff)) + pctText(a) + ' زیادہ ہے۔');
      else if (a.trend === 'down') parts.push('آپ کا بل پچھلے مہینے سے Rs. ' + fmt(Math.abs(a.diff)) + pctText(a) + ' کم ہے۔ مبارک ہو!');
      else parts.push('آپ کا بل پچھلے مہینے کے تقریباً برابر ہے۔');
      if (u.trend === 'up') parts.push('یونٹس میں ' + fmt(Math.abs(u.diff)) + ' کا اضافہ ہوا' + pctText(u) + ' — زیادہ استعمال بل بڑھنے کی بڑی وجہ ہے۔');
      else if (u.trend === 'down') parts.push('یونٹس میں ' + fmt(Math.abs(u.diff)) + ' کی کمی ہوئی' + pctText(u) + '۔');
      if (r.ratePerUnit && r.ratePerUnit.trend === 'up') parts.push('فی یونٹ لاگت بھی بڑھی ہے، جس کی وجہ اونچا سلیب، ٹیکس یا فیول ایڈجسٹمنٹ ہو سکتی ہے۔');
      if (a.trend === 'up' && u.trend === 'down') parts.push('یونٹس کم ہونے کے باوجود بل بڑھا ہے — بل پر ٹیکس، بقایا جات اور فکسڈ چارجز دیکھیں۔');
    } else {
      if (a.trend === 'up') parts.push('Your bill is Rs. ' + fmt(Math.abs(a.diff)) + pctText(a) + ' higher than last month.');
      else if (a.trend === 'down') parts.push('Your bill is Rs. ' + fmt(Math.abs(a.diff)) + pctText(a) + ' lower than last month. Well done!');
      else parts.push('Your bill is about the same as last month.');
      if (u.trend === 'up') parts.push('Units went up by ' + fmt(Math.abs(u.diff)) + pctText(u) + ' — higher usage is the main reason the bill grew.');
      else if (u.trend === 'down') parts.push('Units went down by ' + fmt(Math.abs(u.diff)) + pctText(u) + '.');
      if (r.ratePerUnit && r.ratePerUnit.trend === 'up') parts.push('The cost per unit also rose, which can come from a higher tariff slab, taxes or fuel adjustment.');
      if (a.trend === 'up' && u.trend === 'down') parts.push('You paid more despite using less — check taxes, arrears and fixed charges on the bill.');
    }
    return parts.join(' ');
  }

  function tips(r) {
    var units = r && r.units ? r.units.current : null;
    var up = r && r.units && r.units.trend === 'up';
    var en = [
      up ? 'Your usage went up this month — check the AC, geyser and heater first; they use the most.' : 'Keep the AC at 26°C and clean its filters — ACs use the most electricity.',
      'Run the geyser and heater only when needed, ideally on a timer.',
      'Iron and run the washing machine in full batches instead of small loads.',
      'Replace old bulbs with LEDs and use daylight where possible.',
      'Shift heavy appliances (iron, washing machine, water pump) away from evening peak hours.'
    ];
    var ur = [
      up ? 'اس مہینے آپ کا استعمال بڑھا ہے — اے سی، گیزر اور ہیٹر پہلے چیک کریں؛ یہ سب سے زیادہ بجلی لیتے ہیں۔' : 'اے سی 26°C پر رکھیں اور فلٹر صاف کریں — اے سی سب سے زیادہ بجلی لیتا ہے۔',
      'گیزر اور ہیٹر صرف ضرورت پر چلائیں، بہتر ہے ٹائمر لگائیں۔',
      'استری اور واشنگ مشین چھوٹے لوڈ کے بجائے ایک ساتھ بھر کر استعمال کریں۔',
      'پرانے بلب LED سے بدلیں اور دن میں قدرتی روشنی استعمال کریں۔',
      'بھاری آلات (استری، واشنگ مشین، واٹر پمپ) شام کے پیک اوقات سے ہٹ کر چلائیں۔'
    ];
    if (units !== null && units >= 300 && lang === 'en') en[0] = 'Your usage is high (' + fmt(units) + ' units) — the AC, geyser and old appliances are the first places to save.';
    if (units !== null && units >= 300 && lang === 'ur') ur[0] = 'آپ کا استعمال زیادہ ہے (' + fmt(units) + ' یونٹس) — اے سی، گیزر اور پرانے آلات بچت کی پہلی جگہ ہیں۔';
    return lang === 'ur' ? ur : en;
  }

  function reminderText(current) {
    var dueVal = current && current.dueDate;
    var amt = current ? BillCompare.parseNumber(current.amount) : null;
    if (!dueVal || amt === null) return t('noDue');
    var due = new Date(dueVal + 'T00:00:00');
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var days = Math.round((due - today) / 86400000);
    var dateStr = due.toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    var tpl = days > 0 ? t('dueIn') : (days === 0 ? t('dueToday') : t('dueOver'));
    return tpl.replace('{amt}', fmt(amt)).replace('{date}', dateStr).replace('{days}', Math.abs(days));
  }

  /* ---------------- rendering ---------------- */
  function statCard(labelKey, value, metric, formatter) {
    var cls = metric.trend === 'up' ? 'up' : (metric.trend === 'down' ? 'down' : 'same');
    var arrow = metric.trend === 'up' ? '▲' : (metric.trend === 'down' ? '▼' : '■');
    var delta = metric.diff === null ? '—' : arrow + ' ' + (metric.diff > 0 ? '+' : '') + formatter(metric.diff) + pctText(metric);
    return '<div class="stat"><div class="k">' + t(labelKey) + '</div><div class="v">' + value + '</div><div class="d ' + cls + '">' + delta + ' ' + t('vsLast') + '</div></div>';
  }

  function renderAll(result) {
    lastResult = result;
    BillCompare.renderComparison($('out'), result, { lang: lang, currency: 'Rs.' });
    var money = function (n) { return 'Rs. ' + fmt(n); };
    var cards = '';
    if (result && result.amount) {
      cards += statCard('statAmount', money(result.amount.current), result.amount, money);
      cards += statCard('statUnits', fmt(result.units.current), result.units, fmt);
      if (result.ratePerUnit && result.ratePerUnit.current !== null) cards += statCard('statRate', money(result.ratePerUnit.current), result.ratePerUnit, money);
      if (result.perDay) cards += statCard('statPerDay', fmt(result.perDay.current), result.perDay, fmt);
    }
    $('stat-cards').innerHTML = cards;
    $('explanation').textContent = explain(result);
    $('reminder').textContent = reminderText(lastCurrent);
    $('tips').innerHTML = tips(result).map(function (x) { return '<li>' + x + '</li>'; }).join('');
  }

  function compare() {
    lastCurrent = readForm('c');
    lastPrevious = readForm('p');
    var result = BillCompare.compareBills(lastCurrent, lastPrevious);
    renderAll(result);
    return result;
  }

  function toIsoDate(v) {
    if (!v) return '';
    var s = String(v).trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    var d = new Date(s);
    if (!isNaN(d)) return d.toISOString().slice(0, 10);
    return '';
  }

  /* ---------------- extractor JSON mapping (Member 2 shape) ---------------- */
  function mapExtractor(b) {
    if (!b || typeof b !== 'object') return {};
    function pick(keys) {
      for (var i = 0; i < keys.length; i++) {
        if (b[keys[i]] !== undefined && b[keys[i]] !== null && b[keys[i]] !== '' && b[keys[i]] !== 'Not Found') return b[keys[i]];
      }
      return '';
    }
    return {
      provider: pick(['utility_provider', 'provider', 'type']),
      amount: pick(['payable_amount', 'payable_within_due_date', 'total_bill_amount', 'current_bill', 'amount', 'total_amount']),
      units: pick(['units_consumed', 'units']),
      prevreading: pick(['previous_reading', 'previousReading']),
      currreading: pick(['current_reading', 'currentReading']),
      start: pick(['periodStart', 'period_start']),
      end: pick(['periodEnd', 'period_end']),
      due: toIsoDate(pick(['due_date', 'dueDate']))
    };
  }

  function loadJson() {
    var raw = $('json-input').value;
    var data;
    try { data = JSON.parse(raw); } catch (e) { data = null; }
    if (data) {
      var cur = data.current || data.currentBill || data;
      var prev = data.previous || data.previousBill || null;
      fill('c', mapExtractor(cur));
      if (prev) fill('p', mapExtractor(prev));
    }
    switchTab('manual');
    compare();
    document.getElementById('results-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------------- bill text extraction ---------------- */
  function extractText() {
    var text = $('text-input').value || '';
    var found = [];
    function grab(label, re, field) {
      var m = text.match(re);
      if (m) { $('c-' + field).value = m[1].replace(/,/g, ''); found.push(label + ': ' + m[1]); return m[1]; }
      return null;
    }
    grab('Provider', /(LESCO|IESCO|GEPCO|MEPCO|FESCO|PESCO|HESCO|SEPCO|QESCO|K-Electric|SNGPL|SSGC)/i, 'provider');
    grab('Amount', /(?:payable(?:\s+within\s+due\s+date)?|total\s+(?:bill\s+)?amount|amount\s+due|bill\s+amount)[^\d]{0,20}([\d,]+(?:\.\d+)?)/i, 'amount');
    grab('Units', /(?:units?\s*(?:consumed)?|consumption)[^\d]{0,15}([\d,]+(?:\.\d+)?)/i, 'units');
    grab('Previous reading', /(?:previous|prev\.?|last)\s*reading[^\d]{0,15}([\d,]+)/i, 'prevreading');
    grab('Current reading', /(?:current|present)\s*reading[^\d]{0,15}([\d,]+)/i, 'currreading');
    var due = text.match(/(?:due\s*date)[^\d]{0,15}(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/i);
    if (due) {
      $('c-due').value = due[3] + '-' + ('0' + due[2]).slice(-2) + '-' + ('0' + due[1]).slice(-2);
      found.push('Due date: ' + due[1] + '/' + due[2] + '/' + due[3]);
    }
    $('text-extracted').innerHTML = found.length
      ? found.map(function (f) { return '<span>' + f + '</span>'; }).join('')
      : '<span>' + t('notFound') + '</span>';
    if (found.length) { switchTab('manual'); compare(); }
  }

  /* ---------------- upload ---------------- */
  function showPreview(src) {
    var img = $('bill-preview');
    img.src = src; img.hidden = false;
  }

  /* ---------------- tabs & wiring ---------------- */
  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    document.querySelectorAll('.tabpane').forEach(function (p) { p.classList.toggle('active', p.id === 'pane-' + name); });
  }
  document.querySelectorAll('.tab').forEach(function (b) { b.onclick = function () { switchTab(b.dataset.tab); }; });

  document.querySelectorAll('[data-sample]').forEach(function (b) {
    b.onclick = function () {
      var s = SAMPLES[b.dataset.sample];
      fill('c', s.c); fill('p', s.p);
      compare();
      document.getElementById('results-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  $('compare').onclick = compare;
  $('json-load').onclick = loadJson;
  $('text-extract').onclick = extractText;
  $('btn-en').onclick = function () { lang = 'en'; applyLang(); };
  $('btn-ur').onclick = function () { lang = 'ur'; applyLang(); };

  $('bill-image').onchange = function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { showPreview(reader.result); };
    reader.readAsDataURL(file);
  };
  $('upload-sample').onclick = function () { showPreview('samples/sample-bill-gepco.png'); };
  $('upload-extract').onclick = function () {
    var s = SAMPLES.gepco;
    fill('c', s.c); fill('p', s.p);
    switchTab('manual');
    compare();
    document.getElementById('results-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  $('download').onclick = function () {
    var payload = { current: lastCurrent, previous: lastPrevious, comparison: lastResult, generatedBy: 'BillBuddy AI demo' };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'billbuddy-comparison.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /* ---------------- prefilled demo data ---------------- */
  $('json-input').value = JSON.stringify({
    current: {
      utility_provider: 'GEPCO', billing_month: 'JAN 24', issue_date: '02 FEB 24', due_date: '24/12/2026', periodStart: '30/12/2023', periodEnd: '30/01/2024',
      previous_reading: '9556', current_reading: '9676', units_consumed: '120',
      utility_charges: '4131', taxes_and_other_charges: '845.06',
      total_bill_amount: '4413', payable_within_due_date: '4976', late_payment_amount: '5342'
    },
    previous: {
      utility_provider: 'GEPCO', billing_month: 'DEC 23', periodStart: '29/11/2023', periodEnd: '30/12/2023',
      previous_reading: '9458', current_reading: '9556', units_consumed: '98',
      payable_within_due_date: '3890'
    }
  }, null, 2);

  $('text-input').value = [
    'GUJRANWALA ELECTRIC POWER COMPANY (GEPCO)',
    'Billing Month: JAN 24    Issue Date: 02/02/2024',
    'Due Date: 24/12/2026',
    'Previous Reading: 9556    Current Reading: 9676',
    'Units Consumed: 120',
    'Electricity Charges: 4,131    Taxes and Other Charges: 845.06',
    'Payable Within Due Date: 4,976    After Due Date: 5,342'
  ].join('\n');

  /* start with the electricity sample so the demo is alive on load */
  fill('c', SAMPLES.elec.c);
  fill('p', SAMPLES.elec.p);
  compare();

  /* expose a tiny API for automated demo recording / tests */
  window.BillBuddyDemo = { compare: compare, setLang: function (l) { lang = l; applyLang(); }, sample: function (name) { var s = SAMPLES[name]; fill('c', s.c); fill('p', s.p); return compare(); }, switchTab: switchTab, loadJson: loadJson, extractText: extractText };
})();
