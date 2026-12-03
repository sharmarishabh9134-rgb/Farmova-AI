from datetime import datetime

import httpx
from pydantic import BaseModel, Field, ValidationError, model_validator

VARIABLES = "temperature_2m,relative_humidity_2m,rain,wind_speed_10m"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


class WeatherUnavailable(RuntimeError):
    pass


class CurrentWeather(BaseModel):
    time: datetime
    temperature_2m: float = Field(allow_inf_nan=False)
    relative_humidity_2m: float = Field(ge=0, le=100)
    rain: float = Field(ge=0, allow_inf_nan=False)
    wind_speed_10m: float = Field(ge=0, allow_inf_nan=False)


class Forecast(BaseModel):
    time: list[datetime]
    temperature_2m: list[float | None]
    relative_humidity_2m: list[float | None]
    rain: list[float | None]
    wind_speed_10m: list[float | None]

    @model_validator(mode="after")
    def aligned_series(self):
        if not self.time or any(
            len(series) != len(self.time)
            for series in (self.temperature_2m, self.relative_humidity_2m, self.rain, self.wind_speed_10m)
        ):
            raise ValueError("Forecast columns have inconsistent lengths")
        return self


class WeatherReport(BaseModel):
    latitude: float
    longitude: float
    current: CurrentWeather
    hourly: Forecast
    current_units: dict[str, str]
    hourly_units: dict[str, str]


async def fetch_weather(client: httpx.AsyncClient, latitude: float, longitude: float, days: int):
    try:
        response = await client.get(FORECAST_URL, params={
            "latitude": latitude, "longitude": longitude, "current": VARIABLES,
            "hourly": VARIABLES, "forecast_days": days, "timezone": "GMT",
        })
        response.raise_for_status()
        return WeatherReport.model_validate_json(response.content)
    except (httpx.HTTPError, ValidationError) as exc:
        raise WeatherUnavailable from exc
