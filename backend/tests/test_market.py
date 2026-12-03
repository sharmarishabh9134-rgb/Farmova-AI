import asyncio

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
    with pytest.raises(KeyError):
        market.get_msp("wheat", "kharif", "2026-27")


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
    response = client.get("/api/v1/market/prices", params={"crop": "paddy"})
    assert response.status_code == 503
    assert "DATA_GOV_IN_API_KEY" in response.json()["detail"]
