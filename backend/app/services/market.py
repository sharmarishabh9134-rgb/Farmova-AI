from __future__ import annotations

import asyncio
import json
import re
import time
from datetime import date, datetime
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
from pydantic import BaseModel

MARKET_RESOURCE_ID = "35985678-0d79-46b4-9ed6-6f13308a1d24"
MARKET_API_URL = f"https://api.data.gov.in/resource/{MARKET_RESOURCE_ID}"
MARKET_SOURCE = "AGMARKNET, Directorate of Marketing & Inspection via data.gov.in"
MARKET_SOURCE_URL = "https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity"
MSP_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "msp_historical.json"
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
    variety: str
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
    variety: str
    season: str
    marketing_year: str
    price_per_quintal: int
    source: str
    source_url: str
    reference_date: str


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

_DEFAULT_VARIETY = {
    "paddy": "common", "jowar": "hybrid", "cotton": "medium staple",
    "copra": "milling copra",
}


@lru_cache(maxsize=1)
def _msp_dataset() -> dict:
    dataset = json.loads(MSP_DATA_PATH.read_text(encoding="utf-8"))
    for group in dataset["groups"]:
        if len(group["years"]) != len(group["msp"]) or not group["years"]:
            raise ValueError("MSP historical dataset has mismatched seasons and prices")
        if any(not isinstance(value, int) or value <= 0 for value in group["msp"]):
            raise ValueError("MSP historical prices must be positive integer rupees per quintal")
    return dataset


def list_crops(season: str | None = None) -> list[CropOption]:
    season_key = season.strip().casefold() if season else None
    options = []
    for group in _msp_dataset()["groups"]:
        if season_key and group["season"].strip().casefold() != season_key:
            continue
        options.append(CropOption(
            id=group["crop_id"], name=group["crop"], variety=group["variety"],
            season=group["season"], marketing_year=group["years"][-1],
        ))
    return options


def _normalized_variety(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.lower())


def get_msp(crop: str, season: str, marketing_year: str, variety: str | None = None) -> MspRecord:
    key = crop.strip().lower()
    season_key = season.strip().casefold()
    groups = [group for group in _msp_dataset()["groups"]
              if group["crop_id"] == key and group["season"].lower() == season_key]
    selected_variety = variety
    if selected_variety:
        wanted = _normalized_variety(selected_variety)
        groups = [group for group in groups if _normalized_variety(group["variety"]) == wanted]
    elif groups:
        preferred = _DEFAULT_VARIETY.get(key)
        if preferred:
            groups = [group for group in groups if _normalized_variety(group["variety"]) == _normalized_variety(preferred)] or groups
    group = groups[0] if groups else None
    if group is None or marketing_year not in group["years"]:
        raise KeyError("No official MSP is available for that crop, season, and marketing year.")
    index = group["years"].index(marketing_year)
    dataset = _msp_dataset()
    return MspRecord(
        crop=group["crop"], variety=group["variety"], season=group["season"],
        marketing_year=marketing_year, price_per_quintal=group["msp"][index],
        source=dataset["source"], source_url=dataset["source_url"],
        reference_date=dataset["reference_date"],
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
    limit: int = 500, variety: str | None = None,
) -> PriceReport:
    if crop not in _CROPS:
        raise KeyError("Unsupported crop.")
    if not api_key:
        raise MarketNotConfigured

    cache_key = (crop, state or "", district or "", market or "", limit,
                 variety or _DEFAULT_VARIETY.get(crop, ""))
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
    selected_variety = variety or _DEFAULT_VARIETY.get(crop)
    for raw in raw_records:
        if not isinstance(raw, dict):
            continue
        commodity = _value(raw, "Commodity")
        if not _commodity_matches(crop, commodity):
            continue
        if selected_variety and _normalized_variety(selected_variety) not in {
            "standardnotifiedgrade", "standardfaq",
        }:
            row_identity = _normalized_variety(" ".join((
                commodity, _value(raw, "Variety"), _value(raw, "Grade"),
            )))
            if _normalized_variety(selected_variety) not in row_identity:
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
