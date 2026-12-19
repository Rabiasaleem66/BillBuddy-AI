"""
BillBuddy AI - Member 4: AI Explanation & Saving Agent

Functions:
    explain_bill(bill, language)
    explain_increase(current, previous, comparison, language)
    get_saving_tips(bill, language, comparison=None)

language: "simple English"  or  "simple Urdu (Urdu script)"

Setup:
    pip install google-genai
    set the environment variable GEMINI_API_KEY

Security note: the API key is read ONLY from the environment.
Never hard-code a key in this file or commit one to Git.

If no API key is configured (or the SDK is not installed), every
function falls back to a built-in offline explainer that produces
the same kind of simple-English / Urdu output from the bill data
alone, so the demo keeps working with zero configuration.
"""

import json
import os

MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

ENGLISH = "simple English"
URDU = "simple Urdu (Urdu script)"

RULES = """Rules:
- Use ONLY the data given below. Never guess or invent values.
- If a field is "Not Found" or empty, say it is not shown on the bill.
- Write in {language}. Use very simple words and short bullet points.
- Amounts are in PKR.
- "Current bill" and "payable within due date" are different amounts. Never mix them up.
- If amounts are negative or a CR balance appears, this is a net metering
  credit (the user exported more units than they imported).
"""

EXPLAIN_PROMPT = """You are BillBuddy AI, helping an ordinary household user
understand their utility bill.

{rules}
Cover, in order:
1. How much to pay and by when (due date, and the amount after the due date).
2. Units used (current reading minus previous reading). If this does not
   match units_consumed, warn the user that the numbers do not match.
3. What each charge means, one line each. Explain only taxes that appear
   in the data.
Keep the answer under 150 words.

Bill data:
{bill}
"""

INCREASE_PROMPT = """You are BillBuddy AI. Explain to an ordinary household user
why their bill changed compared with last month.

{rules}
Use the comparison numbers provided. Do not recalculate them.
If a comparison number is missing, work it out from the two bills and say
it is an estimate.
Cover:
1. Did the bill go up or down, by how much (PKR and %).
2. Did the units go up or down (units and %).
3. Likely reasons based ONLY on the data: more units, a higher rate or
   slab, taxes or fixed charges. If the reason cannot be known from the
   data, say so clearly.
Keep the answer under 120 words.

Current bill:
{current}

Previous bill:
{previous}

Comparison:
{comparison}
"""

TIPS_PROMPT = """You are BillBuddy AI. Give practical money-saving tips to an
ordinary household user in Pakistan, based on their bill.

{rules}
Give exactly 5 short, practical tips for reducing electricity or gas use.
Base them on the bill: if units are high, focus on big users such as AC,
geyser, heater, iron and old appliances. If peak-hour units are high, suggest
shifting use away from peak hours. For a utility with no data, give general
tips and say they are general.
If a comparison is given and usage went up, mention it in the first tip.
Do not promise exact savings.

Bill data:
{bill}

Comparison (may be empty):
{comparison}
"""


def _to_text(data):
    """Turn a dict into readable JSON text for the prompt."""
    if data is None:
        return "Not provided"
    if isinstance(data, str):
        return data
    return json.dumps(data, ensure_ascii=False, indent=2)


def _client():
    """Return a Gemini client, or None when no key/SDK is available."""
    key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not key:
        return None
    try:
        from google import genai
    except ImportError:
        return None
    return genai.Client(api_key=key)


def _ask(prompt):
    client = _client()
    if client is None:
        return None
    response = client.models.generate_content(model=MODEL, contents=prompt)
    return (response.text or "").strip() or None


# ---------------------------------------------------------------------------
# Offline fallback (no API key needed)
# ---------------------------------------------------------------------------

def _num(value):
    if value is None:
        return None
    try:
        return float(str(value).replace(",", "").replace("Rs.", "").strip())
    except (TypeError, ValueError):
        return None


def _get(bill, *keys):
    if not isinstance(bill, dict):
        return None
    for key in keys:
        value = bill.get(key)
        if value not in (None, "", "Not Found"):
            return value
    return None


def _offline_explain(bill, language):
    urdu = "Urdu" in str(language)
    payable = _get(bill, "payable_within_due_date", "payable_amount", "total_bill_amount", "current_bill")
    due = _get(bill, "due_date")
    late = _get(bill, "late_payment_amount")
    prev = _num(_get(bill, "previous_reading"))
    curr = _num(_get(bill, "current_reading"))
    units = _num(_get(bill, "units_consumed"))
    lines = []
    if urdu:
        lines.append(f"• ادا کرنے والی رقم: PKR {payable}" + (f" — آخری تاریخ: {due}" if due else ""))
        if late:
            lines.append(f"• آخری تاریخ کے بعد رقم: PKR {late} (دیر سے ادائیگی پر اضافی چارج لگتا ہے)")
        if prev is not None and curr is not None:
            calc = curr - prev
            lines.append(f"• استعمال شدہ یونٹس: {curr:.0f} − {prev:.0f} = {calc:.0f}")
            if units is not None and calc != units:
                lines.append(f"• انتباہ: بل پر یونٹس {units:.0f} درج ہیں، جو ریڈنگ کے فرق سے نہیں ملتے۔")
        lines.append("• بجلی/گیس چارجز آپ کے استعمال کی قیمت ہیں؛ ٹیکس اور دیگر چارجز حکومت کی طرف سے شامل ہوتے ہیں۔")
    else:
        lines.append(f"- Amount to pay: PKR {payable}" + (f" by {due}" if due else ""))
        if late:
            lines.append(f"- After the due date: PKR {late} (a late-payment surcharge is added)")
        if prev is not None and curr is not None:
            calc = curr - prev
            lines.append(f"- Units used: {curr:.0f} - {prev:.0f} = {calc:.0f}")
            if units is not None and calc != units:
                lines.append(f"- Warning: the bill prints {units:.0f} units, which does not match the readings.")
        lines.append("- Utility charges are the price of what you used; taxes and other charges are added by the government/utility.")
    return "\n".join(lines)


def _offline_increase(current, previous, comparison, language):
    urdu = "Urdu" in str(language)
    cur_amt = _num(_get(current, "payable_amount", "total_bill_amount", "current_bill", "amount"))
    prev_amt = _num(_get(previous, "payable_amount", "total_bill_amount", "current_bill", "amount"))
    cur_units = _num(_get(current, "units_consumed", "units"))
    prev_units = _num(_get(previous, "units_consumed", "units"))
    if None in (cur_amt, prev_amt):
        return ("موازنے کے لیے دونوں بلوں کی رقم درکار ہے۔" if urdu
                else "Both bill amounts are needed to explain the change.")
    diff = cur_amt - prev_amt
    pct = (diff / abs(prev_amt) * 100) if prev_amt else 0
    if urdu:
        direction = "زیادہ" if diff > 0 else ("کم" if diff < 0 else "برابر")
        text = f"آپ کا بل پچھلے مہینے سے PKR {abs(diff):,.0f} ({abs(pct):.1f}٪) {direction} ہے۔"
        if cur_units is not None and prev_units is not None:
            udiff = cur_units - prev_units
            text += f" یونٹس میں {abs(udiff):.0f} کا {'اضافہ' if udiff > 0 else 'کمی'} ہوا۔"
            if diff > 0 and udiff <= 0:
                text += " یونٹس کم ہونے کے باوجود بل بڑھا ہے — ٹیکس، بقایا جات یا فیول ایڈجسٹمنٹ دیکھیں۔"
    else:
        direction = "higher" if diff > 0 else ("lower" if diff < 0 else "the same")
        text = f"Your bill is PKR {abs(diff):,.0f} ({abs(pct):.1f}%) {direction} than last month."
        if cur_units is not None and prev_units is not None:
            udiff = cur_units - prev_units
            text += f" Units changed by {udiff:+.0f}."
            if diff > 0 and udiff <= 0:
                text += " You paid more despite using less — check taxes, arrears or fuel adjustment."
    return text


def _offline_tips(bill, language, comparison=None):
    urdu = "Urdu" in str(language)
    units = _num(_get(bill, "units_consumed", "units")) or 0
    if urdu:
        tips = [
            "اے سی 26°C پر رکھیں اور فلٹر صاف کریں — اے سی سب سے زیادہ بجلی لیتا ہے۔",
            "گیزر اور ہیٹر صرف ضرورت پر چلائیں؛ ٹائمر لگائیں۔",
            "استری اور واشنگ مشین ایک ساتھ کئی کپڑوں کے لیے استعمال کریں۔",
            "پرانے بلب LED سے بدلیں اور دن میں قدرتی روشنی استعمال کریں۔",
            "بھاری آلات پیک اوقات (شام) سے ہٹ کر چلائیں۔",
        ]
        if units >= 300:
            tips[0] = "آپ کا استعمال زیادہ ہے — اے سی، گیزر اور پرانے آلات پہلے چیک کریں۔"
    else:
        tips = [
            "Keep the AC at 26°C and clean its filters — ACs use the most electricity.",
            "Run the geyser/heater only when needed, ideally on a timer.",
            "Iron and wash in batches instead of small loads.",
            "Replace old bulbs with LEDs and use daylight where possible.",
            "Shift heavy appliances away from evening peak hours.",
        ]
        if units >= 300:
            tips[0] = "Your usage is high — check the AC, geyser and old appliances first."
    return "\n".join(f"{i}. {t}" for i, t in enumerate(tips, 1))


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def explain_bill(bill, language=ENGLISH):
    """Explain the charges on one bill in simple words."""
    prompt = EXPLAIN_PROMPT.format(
        rules=RULES.format(language=language),
        bill=_to_text(bill),
    )
    return _ask(prompt) or _offline_explain(bill, language)


def explain_increase(current, previous, comparison=None, language=ENGLISH):
    """Explain why the current bill is higher or lower than the previous one."""
    prompt = INCREASE_PROMPT.format(
        rules=RULES.format(language=language),
        current=_to_text(current),
        previous=_to_text(previous),
        comparison=_to_text(comparison),
    )
    return _ask(prompt) or _offline_increase(current, previous, comparison, language)


def get_saving_tips(bill, language=ENGLISH, comparison=None):
    """Give 5 practical saving tips based on the bill."""
    prompt = TIPS_PROMPT.format(
        rules=RULES.format(language=language),
        bill=_to_text(bill),
        comparison=_to_text(comparison),
    )
    return _ask(prompt) or _offline_tips(bill, language, comparison)


if __name__ == "__main__":
    # Quick test with the GEPCO bill from Member 2's report (consumer name removed)
    sample = {
        "utility_provider": "GEPCO",
        "billing_month": "JAN 24",
        "issue_date": "02 FEB 24",
        "due_date": "14 FEB 24",
        "previous_reading": "9556",
        "current_reading": "9676",
        "units_consumed": "120",
        "utility_charges": "4131",
        "taxes_and_other_charges": "845.06",
        "total_bill_amount": "4413",
        "payable_within_due_date": "4976",
        "late_payment_amount": "5342",
        "missing_information": [],
    }
    print(explain_bill(sample, ENGLISH))
    print("-----")
    print(explain_bill(sample, URDU))
    print("-----")
    print(get_saving_tips(sample, ENGLISH))
