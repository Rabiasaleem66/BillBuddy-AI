import json
import os
import re
from decimal import Decimal, InvalidOperation

import streamlit as st
from google import genai
from google.genai import types

APP_TITLE = "BillBuddy AI — Bill Reading Agent"
DEFAULT_MODEL = "gemini-2.5-flash"
MAX_FILE_SIZE = 15 * 1024 * 1024
ALLOWED_TYPES = ["pdf", "png", "jpg", "jpeg", "webp"]

PROMPT = """
Read ONLY the uploaded utility bill. Do not use previous examples or outside knowledge.
Extract the values exactly as printed. Never guess. If a field is missing or unclear,
write "Not Found". Preserve the original readings and units. Use PKR for Pakistani
currency when the bill shows PKR.

Return valid JSON only, with exactly these keys:
{
  "utility_provider": "",
  "consumer_name": "",
  "billing_month": "",
  "issue_date": "",
  "due_date": "",
  "previous_reading": "",
  "current_reading": "",
  "units_consumed": "",
  "utility_charges": "",
  "taxes_and_other_charges": "",
  "current_bill": "",
  "payable_amount": "",
  "late_payment_amount": "",
  "import_units": {"peak": "", "off_peak": ""},
  "export_units": "",
  "net_units": {"peak": "", "off_peak": ""},
  "credit_balance": "",
  "missing_information": [],
  "validation_notes": []
}

Rules:
1. current_bill is the current-period bill amount, not automatically the due-date payable.
2. payable_amount is the amount payable within the due date.
3. late_payment_amount is the amount payable after the due date.
4. Keep IESCO/net-metering import, export, net units and credit balance separate.
5. Do not combine peak and off-peak units or different meter readings.
6. If multiple meters are shown, mention this in validation_notes; do not pretend
   a single reading pair represents all meters.
7. Do not silently correct any mismatch. Preserve printed values and explain mismatch.
8. If a value is absent or unreadable, use "Not Found".
"""

st.set_page_config(page_title=APP_TITLE, page_icon="⚡", layout="centered")
st.title("⚡ BillBuddy AI")
st.subheader("AI Bill Reading Agent")
st.write("Upload an electricity or gas bill to extract its details into structured JSON.")

with st.sidebar:
    st.header("Settings")
    model_name = st.text_input("Gemini model", value=os.getenv("GEMINI_MODEL", DEFAULT_MODEL))
    st.caption("The Gemini API key must be configured in Streamlit Secrets or the server environment.")

def get_api_key():
    try:
        key = st.secrets.get("GOOGLE_API_KEY", "")
    except Exception:
        key = ""
    return key or os.getenv("GOOGLE_API_KEY", "")

def clean_json(raw_text):
    text = raw_text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()

def to_decimal(value):
    if value is None or str(value).strip().lower() in {"", "not found", "n/a", "none"}:
        return None
    try:
        return Decimal(str(value).replace(",", "").strip())
    except (InvalidOperation, ValueError):
        return None

def validate_readings(data):
    notes = data.get("validation_notes")
    if not isinstance(notes, list):
        notes = [str(notes)] if notes else []
    prev = to_decimal(data.get("previous_reading"))
    curr = to_decimal(data.get("current_reading"))
    units = to_decimal(data.get("units_consumed"))
    if prev is None or curr is None or units is None:
        notes.append(
            "Reading calculation not checked: values are missing/non-numeric or the bill "
            "may contain multiple meters."
        )
    else:
        calculated = curr - prev
        if calculated == units:
            notes.append(f"Reading check passed: {curr} - {prev} = {units}.")
        else:
            notes.append(
                f"Reading mismatch: current minus previous = {calculated}; "
                f"printed units consumed = {units}. Original values are unchanged."
            )
    data["validation_notes"] = notes
    return data

def extract_bill(uploaded_file, api_key, model):
    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=model,
        contents=[
            types.Part.from_bytes(
                data=uploaded_file.getvalue(),
                mime_type=uploaded_file.type
            ),
            PROMPT
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1
        )
    )
    if not response.text:
        raise ValueError("Gemini returned an empty response.")
    data = json.loads(clean_json(response.text))
    if not isinstance(data, dict):
        raise ValueError("The AI response was not a JSON object.")

    expected = [
        "utility_provider", "consumer_name", "billing_month", "issue_date",
        "due_date", "previous_reading", "current_reading", "units_consumed",
        "utility_charges", "taxes_and_other_charges", "current_bill",
        "payable_amount", "late_payment_amount", "import_units", "export_units",
        "net_units", "credit_balance", "missing_information", "validation_notes"
    ]
    for key in expected:
        if key not in data:
            data[key] = [] if key in ["missing_information", "validation_notes"] else "Not Found"
    if not isinstance(data["missing_information"], list):
        data["missing_information"] = [str(data["missing_information"])]
    return validate_readings(data)

uploaded = st.file_uploader(
    "Choose a utility bill",
    type=ALLOWED_TYPES,
    help="Accepted formats: PDF, JPG, JPEG, PNG and WEBP. Maximum size: 15 MB."
)

if uploaded:
    if uploaded.size > MAX_FILE_SIZE:
        st.error("File is larger than 15 MB. Please upload a smaller bill.")
    else:
        st.success(f"Uploaded: {uploaded.name}")
        if uploaded.type.startswith("image/"):
            st.image(uploaded, caption="Uploaded bill", use_container_width=True)
        else:
            st.info("PDF uploaded. The PDF will be sent to Gemini for reading.")

        if st.button("Read Bill", type="primary", use_container_width=True):
            api_key = get_api_key()
            if not api_key:
                st.error(
                    "Google Gemini API key is not configured. Add GOOGLE_API_KEY "
                    "to Streamlit Secrets or the server environment."
                )
            else:
                try:
                    with st.spinner("Reading bill with Gemini..."):
                        result = extract_bill(uploaded, api_key, model_name.strip())
                    st.success("Bill extraction completed. Please review the values.")
                    st.subheader("Extracted Bill Information")
                    st.json(result)
                    st.download_button(
                        "Download extracted JSON",
                        data=json.dumps(result, indent=2, ensure_ascii=False),
                        file_name="billbuddy_extracted_bill.json",
                        mime="application/json",
                        use_container_width=True
                    )
                except json.JSONDecodeError:
                    st.error("The AI response was not valid JSON. Please try again.")
                except Exception as exc:
                    st.error(f"Bill extraction failed: {type(exc).__name__}. Check the API key and try again.")

st.divider()
st.caption(
    "Important: AI extraction can make mistakes. Always compare the extracted values "
    "with the original bill before using them for payment or decisions."
)
