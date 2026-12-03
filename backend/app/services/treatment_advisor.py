import json
import re
from functools import lru_cache
from pathlib import Path


DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "treatment_advisor.json"


@lru_cache(maxsize=1)
def catalog() -> dict:
    """Load the reviewed, source-backed treatment reference catalog."""
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    source_ids = {source["id"] for source in data["sources"]}
    for disease in data["diseases"].values():
        for option in disease["options"]:
            if not set(option["source_ids"]).issubset(source_ids):
                raise ValueError("Treatment references must point to known sources")
            if option["approximate_cost_inr"] is None and option["cost_unit"] != "Price not available":
                raise ValueError("Missing treatment prices must be labeled unavailable")
    return data


def normalize_code(code: str) -> str:
    return re.sub(r"\s+", "_", code.strip()).lower()


def get_advisor(code: str) -> dict | None:
    data = catalog()
    item = data["diseases"].get(normalize_code(code))
    if item is None:
        return None
    return {
        "code": normalize_code(code),
        "crop": item["crop"],
        "disease": item["disease"],
        "diagnosis_note": item["diagnosis_note"],
        "options": item["options"],
        "sources": [source for source in data["sources"] if any(source["id"] in option["source_ids"] for option in item["options"])],
        "safety_note": data["global_safety"],
        "price_comparison": "Prices are unavailable for all listed options; no cost ranking is possible.",
    }


def get_comparison(code: str) -> dict | None:
    report = get_advisor(code)
    if report is None:
        return None
    return {
        "code": report["code"],
        "disease": report["disease"],
        "options": [
            {"id": item["id"], "name": item["name"], "category": item["category"], "approximate_cost_inr": item["approximate_cost_inr"], "cost_unit": item["cost_unit"], "cost_basis": item["cost_basis"]}
            for item in report["options"]
        ],
        "note": report["price_comparison"],
    }


def advisor_for_scan(code: str | None, confidence: float | None, uncertain: bool) -> dict:
    """Fail closed when the scan abstained or confidence is under the backend floor."""
    if uncertain or not code or confidence is None or confidence < 0.8:
        return {"available": False, "reason": "Diagnosis is uncertain. Retake a clear image or ask an agricultural expert to verify the disease before choosing a treatment.", "options": []}
    report = get_advisor(code)
    if report is None:
        return {"available": False, "reason": "No source-verified treatment set is available for this crop and disease.", "options": []}
    return {"available": True, **report}
