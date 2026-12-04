from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request

from ..services.market import (
    MarketNotConfigured, MarketUnavailable, compare_prices, fetch_prices,
    get_msp, list_crops,
)

router = APIRouter(prefix="/market", tags=["market"])


def configured_client(request: Request):
    settings = request.app.state.settings
    if not settings.data_gov_in_api_key:
        raise HTTPException(503, "Market data needs a DATA_GOV_IN_API_KEY configured on the backend.")
    client = getattr(request.app.state, "market_client", None)
    if client is None:
        raise HTTPException(503, "Official market data service is not ready.")
    return settings, client


@router.get("/crops")
def crops(season: Annotated[str | None, Query(pattern="^(?i:kharif|rabi|commercial)$")] = None):
    return list_crops(season)


@router.get("/prices")
async def prices(
    request: Request,
    crop: Annotated[str, Query(min_length=2, max_length=30)],
    state: Annotated[str | None, Query(max_length=100)] = None,
    district: Annotated[str | None, Query(max_length=100)] = None,
    market: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=1000)] = 500,
):
    try:
        settings, client = configured_client(request)
        return await fetch_prices(
            client, settings.data_gov_in_api_key,
            crop.lower(), state, district, market, limit,
        )
    except MarketNotConfigured:
        raise HTTPException(503, "Market data needs a DATA_GOV_IN_API_KEY configured on the backend.") from None
    except KeyError as exc:
        raise HTTPException(404, str(exc).strip("'")) from None
    except MarketUnavailable:
        raise HTTPException(502, "Official AGMARKNET market data is temporarily unavailable.") from None


@router.get("/msp")
def msp(
    crop: Annotated[str, Query(min_length=2, max_length=30)],
    season: Annotated[str, Query(pattern="^(?i:kharif|rabi|commercial)$")],
    marketing_year: Annotated[str, Query(pattern="^20[0-9]{2}-[0-9]{2}$")],
    variety: Annotated[str | None, Query(max_length=100)] = None,
):
    try:
        return get_msp(crop.lower(), season, marketing_year, variety)
    except KeyError as exc:
        raise HTTPException(404, str(exc).strip("'")) from None


@router.get("/comparison")
async def comparison(
    request: Request,
    crop: Annotated[str, Query(min_length=2, max_length=30)],
    season: Annotated[str, Query(pattern="^(?i:kharif|rabi|commercial)$")],
    marketing_year: Annotated[str, Query(pattern="^20[0-9]{2}-[0-9]{2}$")],
    variety: Annotated[str | None, Query(max_length=100)] = None,
    state: Annotated[str | None, Query(max_length=100)] = None,
    district: Annotated[str | None, Query(max_length=100)] = None,
    market: Annotated[str | None, Query(max_length=100)] = None,
):
    try:
        selected_msp = get_msp(crop.lower(), season, marketing_year, variety)
    except KeyError as exc:
        raise HTTPException(404, str(exc).strip("'")) from None
    try:
        settings, client = configured_client(request)
        report = await fetch_prices(
            client, settings.data_gov_in_api_key,
            crop.lower(), state, district, market, variety=variety,
        )
    except MarketNotConfigured:
        raise HTTPException(503, "Market data needs a DATA_GOV_IN_API_KEY configured on the backend.") from None
    except KeyError as exc:
        raise HTTPException(404, str(exc).strip("'")) from None
    except MarketUnavailable:
        raise HTTPException(502, "Official AGMARKNET market data is temporarily unavailable.") from None
    if not report.records:
        raise HTTPException(404, "No matching official mandi price is available for these filters.")
    return {
        "comparison": compare_prices(crop.lower(), report.records[0], selected_msp),
        "price_report": report,
        "price_source": report.source, "price_source_url": report.source_url,
        "prices_retrieved_at": report.retrieved_at, "price_data_stale": report.stale,
    }
