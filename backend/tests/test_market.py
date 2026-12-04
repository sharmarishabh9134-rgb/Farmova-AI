import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core import Settings
from app.main import create_app
from app.services import market


def test_crop_catalog_and_msp_keep_season_and_year_explicit():
    crops = {item.id: item for item in market.list_crops()}
    assert crops["paddy"].season == "Kharif"
    assert crops["wheat"].marketing_year == "2027-28"
    assert market.get_msp("wheat", "rabi", "2027-28").price_per_quintal == 2610
    assert market.get_msp("paddy", "kharif", "2026-27").price_per_quintal == 2441
    assert market.get_msp("paddy", "kharif", "2025-26", "Grade A").price_per_quintal == 2389
    assert market.get_msp("copra", "commercial", "2026-27", "Ball copra").price_per_quintal == 12500
    assert market.get_msp("paddy", "kharif", "2026-27").reference_date == "2026-09-30"
    with pytest.raises(KeyError):
        market.get_msp("wheat", "kharif", "2026-27")


def test_historical_dataset_covers_official_crop_groups_and_derived_units():
    data = market._msp_dataset()
    frontend_copy = market.MSP_DATA_PATH.parents[3] / "frontend" / "src" / "data" / "msp_historical.json"
    assert json.loads(frontend_copy.read_text(encoding="utf-8")) == data
    rows = [
        (group, year, price)
        for group in data["groups"]
        for year, price in zip(group["years"], group["msp"], strict=True)
    ]
    assert len(data["groups"]) == 26
    assert len(rows) == 130
    assert len({group["crop_id"] for group in data["groups"]}) == 22
    price = 2441
    assert round(price / 100, 2) == 24.41
    assert round(price / 2, 2) == 1220.50


@pytest.mark.parametrize(("price", "status", "difference"), [
    (2000, "below", -441),
    (2441, "at", 0),
    (2600, "above", 159),
])
def test_price_comparison_status_and_quintal_difference(price, status, difference):
    mandi = market.PriceRecord(
        state="Karnataka", district="Mysuru", market="Mysuru",
        commodity="Paddy", arrival_date="01/01/2026", modal_price=price, stale=True,
    )
    result = market.compare_prices("paddy", mandi, market.get_msp("paddy", "kharif", "2026-27"))
    assert (result.status, result.difference_per_quintal) == (status, difference)
    assert "does not guarantee" in result.disclaimer


def test_official_api_mapping_and_stale_flag():
    market._cache.clear()
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json={"records": [{
            "State": "Karnataka", "District": "Mysuru", "Market": "Mysuru APMC",
            "Commodity": "Paddy(Dhan)(Common)", "Variety": "Common", "Grade": "FAQ",
            "Arrival_Date": "01/01/2020", "Min_Price": "1900", "Max_Price": "2100",
            "Modal_Price": "2000",
        }]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await market.fetch_prices(client, "test-key", "paddy", "Karnataka", limit=5)

    report = asyncio.run(run())
    assert report.records[0].commodity == "Paddy(Dhan)(Common)"
    assert report.records[0].modal_price == 2000
    assert report.records[0].stale is True
    assert report.states == ["Karnataka"]
    assert calls[0].url.params["filters[Commodity]"] == "Paddy(Dhan)(Common)"
    assert report.source_url == market.MARKET_SOURCE_URL


def test_price_matching_respects_requested_crop_variety():
    market._cache.clear()
    rows = [
        {"State": "Karnataka", "District": "Mysuru", "Market": "Mysuru",
         "Commodity": "Paddy(Dhan)(Common)", "Variety": "Common", "Arrival_Date": "01/01/2026",
         "Modal_Price": "2000"},
        {"State": "Karnataka", "District": "Mysuru", "Market": "Mysuru",
         "Commodity": "Paddy(Dhan)(Grade A)", "Variety": "Grade A", "Arrival_Date": "02/01/2026",
         "Modal_Price": "2100"},
    ]
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200, json={"records": rows}))) as client:
            return await market.fetch_prices(client, "test-key", "paddy", variety="Grade A")
    report = asyncio.run(run())
    assert len(report.records) == 1
    assert report.records[0].variety == "Grade A"


def test_market_provider_errors_do_not_create_a_price():
    market._cache.clear()

    def handler(request):
        return httpx.Response(403, json={"message": "API key required"})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with pytest.raises(market.MarketUnavailable):
                await market.fetch_prices(client, "not-a-real-key", "paddy")

    asyncio.run(run())


def test_market_routes_are_registered_and_missing_key_is_unavailable():
    settings = Settings("postgresql+psycopg://localhost/farmova", "unit-test-secret-value-long-enough")
    app = create_app(settings)
    client = TestClient(app)
    assert client.get("/api/v1/market/crops").status_code == 200
    assert client.get("/api/v1/market/msp", params={
        "crop": "paddy", "season": "kharif", "marketing_year": "2026-27",
    }).json()["price_per_quintal"] == 2441
    assert client.get("/api/v1/market/msp", params={
        "crop": "paddy", "season": "kharif", "marketing_year": "2025-26", "variety": "Grade A",
    }).json()["price_per_quintal"] == 2389
    response = client.get("/api/v1/market/prices", params={"crop": "paddy"})
    assert response.status_code == 503
    assert "DATA_GOV_IN_API_KEY" in response.json()["detail"]


@pytest.mark.parametrize(("season", "crop", "year", "variety", "price"), [
    ("Kharif", "paddy", "2026-27", "Common", 2441),
    ("Rabi", "wheat", "2027-28", None, 2610),
    ("Commercial", "copra", "2026-27", "Milling copra", 12027),
])
def test_market_msp_endpoint_supports_each_season(season, crop, year, variety, price):
    client = TestClient(create_app(Settings(
        "postgresql+psycopg://localhost/farmova", "unit-test-secret-value-long-enough",
    )))
    params = {"crop": crop, "season": season.upper(), "marketing_year": year}
    if variety:
        params["variety"] = variety
    response = client.get("/api/v1/market/msp", params=params)
    assert response.status_code == 200
    assert response.json()["season"].casefold() == season.casefold()
    assert response.json()["marketing_year"] == year
    assert response.json()["price_per_quintal"] == price


@pytest.mark.parametrize(("season", "expected_crop"), [
    ("kHaRiF", "paddy"), ("rAbi", "wheat"), ("COMMERCIAL", "copra"),
])
def test_market_crop_catalog_filters_by_season(season, expected_crop):
    client = TestClient(create_app(Settings(
        "postgresql+psycopg://localhost/farmova", "unit-test-secret-value-long-enough",
    )))
    response = client.get("/api/v1/market/crops", params={"season": season})
    assert response.status_code == 200
    crops = response.json()
    assert crops
    assert all(item["season"].casefold() == season.casefold() for item in crops)
    assert any(item["id"] == expected_crop for item in crops)
    assert all(item["marketing_year"] for item in crops)


def test_market_msp_endpoint_explains_missing_official_data():
    client = TestClient(create_app(Settings(
        "postgresql+psycopg://localhost/farmova", "unit-test-secret-value-long-enough",
    )))
    response = client.get("/api/v1/market/msp", params={
        "crop": "wheat", "season": "Kharif", "marketing_year": "2026-27",
    })
    assert response.status_code == 404
    assert response.json()["detail"] == "No official MSP is available for that crop, season, and marketing year."

