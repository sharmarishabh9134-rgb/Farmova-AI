from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request

from ..schemas import Latitude, Longitude
from ..services.weather import WeatherReport, WeatherUnavailable, fetch_weather

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("", response_model=WeatherReport)
async def weather(request: Request, latitude: Latitude, longitude: Longitude,
                  days: Annotated[int, Query(ge=1, le=7)] = 3):
    try:
        return await fetch_weather(request.app.state.weather_client, latitude, longitude, days)
    except WeatherUnavailable:
        raise HTTPException(502, "Open-Meteo weather data is temporarily unavailable") from None
