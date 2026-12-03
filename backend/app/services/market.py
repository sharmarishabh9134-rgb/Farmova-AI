from __future__ import annotations

import asyncio
import re
import time
from datetime import date, datetime
from zoneinfo import ZoneInfo

import httpx
from pydantic import BaseModel

MARKET_RESOURCE_ID = "35985678-0d79-46b4-9ed6-6f13308a1d24"
MARKET_API_URL = f"https://api.data.gov.in/resource/{MARKET_RESOURCE_ID}"
MARKET_SOURCE = "AGMARKNET, Directorate of Marketing & Inspection via data.gov.in"
MARKET_SOURCE_URL = "https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity"
MSP_SOURCE_URLS = {
    ("kharif", "2026-27"): "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2260618&lang=1&reg=48",
    ("rabi", "2027-28"): "https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=160617&lang=1&reg=3",
}
INDIA = ZoneInfo("Asia/Kolkata")
CACHE_TTL_SECONDS = 900
_cache: dict[tuple, tuple[float, object]] = {}
_cache_lock = asyncio.Lock()


class MarketUnavailable(RuntimeError):
    pass


class MarketNotConfigured(RuntimeError):
    pass


class CropOption(BaseModel):
    id: str
    name: str
    season: str
    marketing_year: str


class PriceRecord(BaseModel):
    state: str
    district: str
    market: str
    commodity: str
    variety: str | None = None
    grade: str | None = None
    arrival_date: str
    min_price: float | None = None
    max_price: float | None = None
    modal_price: float
    stale: bool


class PriceReport(BaseModel):
    crop: str
    records: list[PriceRecord]
    states: list[str]
    districts: list[str]
    markets: list[str]
    source: str = MARKET_SOURCE
    source_url: str = MARKET_SOURCE_URL
    retrieved_at: datetime
    stale: bool


class MspRecord(BaseModel):
    crop: str
    season: str
    marketing_year: str
    price_per_quintal: int
    source: str = "Government of India, Ministry of Agriculture & Farmers Welfare (PIB)"
    source_url: str


class Comparison(BaseModel):
    crop: str
    mandi: PriceRecord
    msp: MspRecord
    difference_per_quintal: float
    status: str
    message: str
    disclaimer: str = "MSP is an announced support price; it does not guarantee that every farmer can sell at this price."


_CROPS: dict[str, dict] = {
    "paddy": {"name": "Paddy (Common)", "season": "Kharif", "year": "2026-27", "terms": ["Paddy(Dhan)(Common)", "Paddy"]},
    "wheat": {"name": "Wheat", "season": "Rabi", "year": "2027-28", "terms": ["wheat"]},
    "maize": {"name": "Maize", "season": "Kharif", "year": "2026-27", "terms": ["maize"]},
    "soybean": {"name": "Soybean (Yellow)", "season": "Kharif", "year": "2026-27", "terms": ["Soyabean (Yellow)", "Soyabean", "Soybean"]},
    "cotton": {"name": "Cotton (Medium Staple)", "season": "Kharif", "year": "2026-27", "terms": ["cotton"]},
    "groundnut": {"name": "Groundnut-in-shell", "season": "Kharif", "year": "2026-27", "terms": ["groundnut"]},
    "tur": {"name": "Tur (Arhar)", "season": "Kharif", "year": "2026-27", "terms": ["Arhar (Tur/Red Gram)", "Tur", "Arhar"]},
    "moong": {"name": "Moong", "season": "Kharif", "year": "2026-27", "terms": ["moong"]},
    "urad": {"name": "Urad", "season": "Kharif", "year": "2026-27", "terms": ["Urad", "Urd"]},
    "gram": {"name": "Gram", "season": "Rabi", "year": "2027-28", "terms": ["Gram", "Chana"]},
    "lentil": {"name": "Lentil (Masur)", "season": "Rabi", "year": "2027-28", "terms": ["Masur", "Lentil"]},
}

_MSP = {
    ("paddy", "kharif", "2026-27"): 2441,
    ("wheat", "rabi", "2027-28"): 2610,
    ("maize", "kharif", "2026-27"): 2410,
    ("soybean", "kharif", "2026-27"): 5708,
    ("cotton", "kharif", "2026-27"): 8267,
    ("groundnut", "kharif", "2026-27"): 7517,
    ("tur", "kharif", "2026-27"): 8450,
    ("moong", "kharif", "2026-27"): 8780,
    ("urad", "kharif", "2026-27"): 8200,
    ("gram", "rabi", "2027-28"): 5958,
    ("lentil", "rabi", "2027-28"): 7390,
}


def list_crops() -> list[CropOption]:
    return [
        CropOption(id=key, name=value["name"], season=value["season"],
                   marketing_year=value["year"])
        for key, value in _CROPS.items()
    ]


def get_msp(crop: str, season: str, marketing_year: str) -> MspRecord:
    key = crop.lower()
    season_key = season.lower()
    amount = _MSP.get((key, season_key, marketing_year))
    source_url = MSP_SOURCE_URLS.get((season_key, marketing_year))
    if amount is None or source_url is None or key not in _CROPS:
        raise KeyError("No official MSP is available for that crop, season, and marketing year.")
    return MspRecord(
        crop=_CROPS[key]["name"], season=season_key.title(),
        marketing_year=marketing_year, price_per_quintal=amount, source_url=source_url,
    )


def compare_prices(crop: str, mandi: PriceRecord, msp: MspRecord) -> Comparison:
    difference = round(mandi.modal_price - msp.price_per_quintal, 2)
    if difference < 0:
        status, message = "below", "Market price is below MSP."
    elif difference > 0:
        status, message = "above", "Market price is above MSP."
    else:
        status, message = "at", "Market price is at MSP."
    return Comparison(crop=crop, mandi=mandi, msp=msp, difference_per_quintal=difference,
                     status=status, message=message)


def _value(record: dict, *names: str) -> str:
    lower = {str(key).lower(): value for key, value in record.items()}
    for name in names:
        item = lower.get(name.lower())
        if item is not None:
            return str(item).strip()
    return ""


def _number(record: dict, *names: str) -> float | None:
    raw = _value(record, *names).replace(",", "")
    try:
        parsed = float(raw)
        return parsed if parsed >= 0 else None
    except (ValueError, TypeError):
        return None


def _commodity_matches(crop: str, commodity: str) -> bool:
    normalized = re.sub(r"[^a-z]", "", commodity.lower())
    if crop == "paddy" and "gradea" in normalized:
        return False
    if crop == "cotton" and "longstaple" in normalized:
        return False
    return any(re.sub(r"[^a-z]", "", term) in normalized for term in _CROPS[crop]["terms"])


def _arrival_date(value: str) -> date | None:
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            continue
    return None


async def fetch_prices(
    client: httpx.AsyncClient, api_key: str | None, crop: str,
    state: str | None = None, district: str | None = None, market: str | None = None,
    limit: int = 500,
) -> PriceReport:
    if crop not in _CROPS:
        raise KeyError("Unsupported crop.")
    if not api_key:
        raise MarketNotConfigured

    cache_key = (crop, state or "", district or "", market or "", limit)
    now = time.monotonic()
    async with _cache_lock:
        cached = _cache.get(cache_key)
        if cached and now - cached[0] < CACHE_TTL_SECONDS:
            return cached[1]  # type: ignore[return-value]

    try:
        raw_records = []
        for term in _CROPS[crop]["terms"]:
            params: dict[str, str | int] = {
                "api-key": api_key, "format": "json", "limit": limit, "offset": 0,
                "filters[Commodity]": term, "sort[Arrival_Date]": "desc",
            }
            if state:
                params["filters[State]"] = state
            if district:
                params["filters[District]"] = district
            if market:
                params["filters[Market]"] = market
            response = await client.get(MARKET_API_URL, params=params)
            response.raise_for_status()
            payload = response.json()
            result = payload.get("records")
            if not isinstance(result, list):
                raise ValueError("Missing records")
            raw_records.extend(result)
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        raise MarketUnavailable from exc

    today = datetime.now(INDIA).date()
    records = []
    for raw in raw_records:
        if not isinstance(raw, dict):
            continue
        commodity = _value(raw, "Commodity")
        if not _commodity_matches(crop, commodity):
            continue
        arrival_text = _value(raw, "Arrival_Date", "Arrival Date", "arrival_date")
        arrived = _arrival_date(arrival_text)
        modal = _number(raw, "Modal_Price", "Modal Price", "modal_price")
        if not arrived or modal is None:
            continue
        records.append(PriceRecord(
            state=_value(raw, "State"), district=_value(raw, "District"),
            market=_value(raw, "Market"), commodity=commodity,
            variety=_value(raw, "Variety") or None, grade=_value(raw, "Grade") or None,
            arrival_date=arrival_text, min_price=_number(raw, "Min_Price", "Min Price"),
            max_price=_number(raw, "Max_Price", "Max Price"), modal_price=modal,
            stale=arrived < today,
        ))
    unique_records = {
        (row.state, row.district, row.market, row.commodity, row.variety, row.grade, row.arrival_date): row
        for row in records
    }
    records = list(unique_records.values())
    records.sort(key=lambda row: (_arrival_date(row.arrival_date) or date.min, row.market), reverse=True)
    retrieved_at = datetime.now(INDIA)
    report = PriceReport(
        crop=crop, records=records, states=sorted({row.state for row in records if row.state}),
        districts=sorted({row.district for row in records if row.district}),
        markets=sorted({row.market for row in records if row.market}),
        retrieved_at=retrieved_at, stale=bool(records) and all(row.stale for row in records),
    )
    async with _cache_lock:
        _cache[cache_key] = (time.monotonic(), report)
    return report
