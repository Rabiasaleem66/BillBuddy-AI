# ⚡ BillBuddy AI — Intelligent Utility Bill Assistant

BillBuddy AI helps ordinary household users **understand, manage and track their electricity, gas, water and internet bills**. Upload a bill or enter its details and BillBuddy explains every charge in simple English or Urdu, compares it with last month, reminds you about the due date, and gives practical saving tips.

**▶ Live demo:** https://sohaibkhaliq.github.io/BillBuddy-AI/
**Team frontend (Member 1, Cloud Run):** https://billbuddy-ai-78278035852.asia-east1.run.app

![BillBuddy AI demo home](docs/01-demo-home.png)

## The problem

Many people find utility bills confusing. They struggle to understand different charges, remember payment deadlines, and identify why this month's bill changed.

## The solution

BillBuddy AI is built from four cooperating agents (team modules):

| Agent | Member | What it does | Code |
|---|---|---|---|
| Bill Reading Agent | Member 2 | Extracts provider, readings, units, charges and due date from a bill image/PDF into structured JSON with Google Gemini, then verifies reading arithmetic | [`member2-extractor/app.py`](member2-extractor/app.py) |
| Analysis Agent | Member 3 | Compares current vs previous bill: amount, units, cost per unit, per-day usage, tariff-slab insights and data-quality warnings. Zero dependencies, 17 automated tests | [`assets/billCompare.js`](assets/billCompare.js) |
| Explanation & Saving Agent | Member 4 | Explains charges and bill changes in simple English/Urdu and gives 5 saving tips (Gemini, with an offline fallback) | [`member4-explainer/ai_explainer.py`](member4-explainer/ai_explainer.py) |
| Frontend | Member 1 | Web interface: local sign-in, bill upload, dashboard, comparison, explanation and tips in English/Urdu (RTL) | [`frontend-member1/index.html`](frontend-member1/index.html) |

The root [`index.html`](index.html) is an integrated demo that wires the Member 2 output shape, the Member 3 comparison engine and the Member 4 explanation logic into one flow that runs anywhere (no API key needed).

## Features

- **Bill explanation** — every charge in simple words, English + Urdu (RTL)
- **Bill comparison** — amount, units, cost-per-unit and per-day changes with charts and insights ("your bill grew faster than your usage…")
- **Due-date reminder** — days left / overdue warning before the late-payment surcharge
- **Usage analysis** — month-over-month trends, slab and fuel-adjustment detection
- **Saving suggestions** — 5 practical tips based on the actual bill
- **Robust parsing** — `Rs. 12,450`, Urdu digits (۱۲۳۴), many extractor key spellings, meter-reading pairs, partial bills; never throws, XSS-safe output
- **Four input routes** in the demo: sample bills, manual entry, extractor JSON, pasted bill text, and bill-image upload preview

## Screenshots

| Comparison results | Urdu (RTL) mode |
|---|---|
| ![Comparison](docs/02-demo-elec-results.png) | ![Urdu](docs/03-demo-urdu.png) |

| Team frontend (Member 1) | Bill analysis |
|---|---|
| ![Frontend](docs/11-email-home.png) | ![Analysis](docs/14-email-analyzed.png) |

| Month-over-month comparison | Explanation & saving tips |
|---|---|
| ![Comparison results](docs/21-email-compare-results.png) | ![Explanation and tips](docs/22-email-explain.png) |

## Run it

### Integrated demo (no setup)

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

### Tests (Member 3 engine)

```bash
node tests/test.js
# 17 tests passed
```

### Member 2 extractor (Streamlit + Gemini)

```bash
cd member2-extractor
pip install -r requirements.txt
export GOOGLE_API_KEY="your-gemini-key"   # never commit keys
streamlit run app.py
```

### Member 4 explainer

```bash
export GEMINI_API_KEY="your-gemini-key"   # optional — offline fallback works without it
python3 member4-explainer/ai_explainer.py
```

## How the pieces connect

```text
Bill image / PDF
      │  Member 2 (Gemini) → structured JSON
      ▼
{ utility_provider, previous_reading, current_reading, units_consumed,
  payable_amount, due_date, … }
      │  Member 3 compareBills(current, previous)
      ▼
{ amount: {diff, pct, trend}, units: {…}, ratePerUnit: {…},
  perDay: {…}, insights: […], warnings: […] }
      │  Member 4 explain + tips (EN / UR)
      ▼
Simple explanation · due-date reminder · 5 saving tips
```

Sample data lives in [`samples/`](samples/): a verified GEPCO extraction, an IESCO net-metering bill (negative/CR amounts handled), and a generated sample bill image used by the demo upload flow.

## Testing notes (Member 2)

- **GEPCO (Jan 2024):** readings 9556 → 9676 = 120 units verified; main fields matched. "Current bill" (PKR 4,413) vs "payable within due date" (PKR 4,976) must stay separate fields.
- **IESCO net metering (Dec 2025):** import 1084 + peak 228, export 756, net off-peak 328 — all reading calculations verified; a wrong-bill AI response was caught by the verification step and rejected.
- Lesson baked into the code: never guess, mark missing fields `Not Found`, never silently correct a mismatch.

## Project structure

```text
├── index.html                  Integrated demo (GitHub Pages entry)
├── assets/
│   ├── billCompare.js          Member 3 comparison engine
│   ├── app.js                  Demo wiring (i18n, samples, JSON/text/upload)
│   └── style.css
├── demo-member3.html           Original Member 3 standalone demo
├── frontend-member1/           Member 1 frontend (as deployed on Cloud Run)
├── member2-extractor/          Streamlit + Gemini bill reader
├── member4-explainer/          Gemini explainer + offline fallback
├── tests/test.js               17 engine tests
├── samples/                    Sample bills & extractor JSON
└── docs/                       Screenshots
```

## Limitations

- AI extraction can make mistakes — always compare extracted values with the original bill before paying.
- The static demo's image upload previews locally and loads a verified sample extraction; real image reading runs in the Member 2 Streamlit app with a Gemini key.
- The Member 1 frontend shows deterministic demo figures for uploaded files (its footer says so); genuine OCR comes from the Member 2 agent.

## License

MIT — see [LICENSE](LICENSE).
