# Farmova AI backend

Team Night Coders. FastAPI backend for managing farms, recording leaf classifier results, and retrieving weather and curated crop disease information.

## Local setup

Use Python 3.11 or 3.12 for the commands below. Create a PostgreSQL database first. Run these commands from a PostgreSQL administrator's `psql` session.

```sql
CREATE ROLE farmova LOGIN;
\password farmova
CREATE DATABASE farmova OWNER farmova;
CREATE DATABASE farmova_test OWNER farmova;
```

From the project root in PowerShell, install dependencies and prepare local configuration.

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip check
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set `JWT_SECRET` in `.env` to the generated value. Update `DATABASE_URL` with your PostgreSQL credentials and database name. Use the `postgresql+psycopg` driver, and percent-encode any reserved characters in the password. Shell environment variables take precedence over `.env`. Alembic uses the same database URL validation and can run without a JWT secret. Configure `CORS_ORIGINS` as a comma-separated list of trusted origins.

For real AI farming conversations and transcription, set `AI_API_KEY` in `backend/.env` to a server-side provider key. Keep it out of frontend variables and source control. `AI_BASE_URL` defaults to OpenAI; for Groq, set it to `https://api.groq.com/openai/v1`, use a supported chat model such as `openai/gpt-oss-120b`, and set `AI_TRANSCRIPTION_MODEL=whisper-large-v3-turbo`. Groq's Orpheus speech models support English and Arabic; other languages use browser speech synthesis when available. `AI_MODEL`, `AI_TRANSCRIPTION_MODEL`, and `AI_SPEECH_MODEL` can override the defaults. Without the key, provider endpoints return a clear configuration error rather than fabricating a response.

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000
```

Swagger UI is at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs). Use `GET /health` for liveness and `GET /health/ready` for a PostgreSQL connectivity check. Readiness checks connectivity. Apply the migrations before serving API traffic.

Run `python -m alembic revision --autogenerate -m "describe change"` after modifying the models. Review the generated migration before applying it. Run `python -m alembic downgrade -1` to reverse the last revision. Reversing the initial revision drops the Farmova tables and their data.

## API

All paths in the table start with `/api/v1`. Send `Authorization: Bearer <token>` on private routes. Set `JWT_ACCESS_MINUTES` to change the 30-minute default token lifetime. Logging out or changing the password invalidates prior tokens for the account. Registration and login accept JSON.

New registration clients send `full_name`, `email`, `phone_number`, `password`, `confirm_password`, `preferred_language`, and optionally `region`. Passwords require at least 12 characters and must fit within 72 UTF-8 bytes. Enter phone numbers in international format, such as `+919876543210`. Language tags such as `hi` and `en-IN` are stored in lowercase. Existing clients can continue to submit the original `display_name` registration payload. Existing users can add their phone and language separately.

Authentication requests are limited per client IP and application process. The limits are five registrations, ten logins, and five password-change requests per minute. Rate-limited requests return HTTP 429 with `Retry-After`. For multiple workers or instances, enforce a shared limit at the ingress and configure trusted proxy handling there.

| Path | Methods | Access and behavior |
| --- | --- | --- |
| `/auth/register` | POST | Public. Creates an account and returns its farmer profile. Duplicate email returns 409. |
| `/auth/login` | POST | Public. Accepts email and password and returns a bearer token. |
| `/auth/logout` | POST | Private. Revokes prior access tokens. |
| `/farmers/me` | GET, PUT | Private. View the profile or replace its name and region. |
| `/farmers/me/phone` | PATCH | Private. Update phone_number. |
| `/farmers/me/language` | PATCH | Private. Update preferred_language. |
| `/farmers/me/account` | GET | Private. View email, account timestamps and profile. |
| `/farmers/me/password` | PUT | Private. Supply current_password, new_password and confirm_password. Returns 204 and revokes existing tokens. |
| `/farms`, `/farms/{id}` | GET, POST on collection. GET, PUT, DELETE on item. | Private. Accepts name, latitude, longitude, location, total_land_area, land_area_unit, soil_type and description. Deleting a farm also deletes its crops, zones, weather observations and zone alerts. Existing scans retain their results. |
| `/crops`, `/crops/{id}` | GET, POST on collection. GET, PUT, DELETE on item. | Private. Accepts farm_id, name, variety, planting_date, expected_harvest_date, cultivated_area and status. Cultivated area is expressed in hectares. |
| `/field/zones`, `/field/zones/{id}` | GET, POST on collection. GET, PUT, DELETE on item. | Private. Accepts farm_id, name and area_hectares. |
| `/field/alerts`, `/field/alerts/{id}/acknowledgement` | GET on collection. PUT on acknowledgement. | Private. Lists and acknowledges stored alerts. Automatic risk evaluation requires a separate producer. |
| `/detection` | POST | Private. Multipart field image and crop context from expected_crop or an owned crop_id. Stores accepted classifications. |
| `/detection/predict` | POST | Private. Accepts multipart image and optional crop_name and farm_id query parameters. Returns 201 for an accepted scan or 200 when the classifier abstains. |
| `/detection/public-predict` | POST | Public. Accepts a multipart image and optional crop_name. Limited to five requests per client IP per minute. Returns a screening result without saving the image or result. |
| `/detection/history`, `/detection/history/{scan_id}` | GET on collection. GET, DELETE on item. | Private. Returns the current farmer's scans, including the image reference where available. DELETE returns 204. |
| `/history`, `/history/{id}` | GET on collection. GET, DELETE on item. | Private. Lists, retrieves and deletes the user's scans. |
| `/diseases`, `/diseases/{id}` | GET | Public. Reads the curated disease catalog. |
| `/treatments` | GET | Public. Reads legacy curated treatment entries; list supports disease_id filtering. |
| `/treatments/sources`, `/treatments/by-code/{code}`, `/treatments/{disease_id}`, `/treatments/{disease_id}/compare` | GET | Public. Serves reviewed source-backed treatment guidance, price availability and comparisons from `app/data/treatment_advisor.json`. Disease-ID routes resolve through the disease catalog. `/treatments/entry/{id}` retains access to a legacy treatment row. |
| `/weather` | GET | Public. Accepts latitude, longitude and optional days (1 to 7). Fetches live current weather and hourly forecasts in UTC. Returns 502 on upstream failure. |
| `/chatbot/messages`, `/chatbot/messages/{id}` | GET, POST on collection. DELETE on item. | Private. Accepts question. Currently matches a lowercase disease code to curated data. Unmatched questions are stored with a null answer. |
| `/voice-assistant/chat` | POST | Public without a bearer token (10 requests per client IP per minute): uses the configured AI provider and bounded client-supplied conversation context without storing it. With a valid token, adds saved farm/crop/scan/weather context and persists the reply. |
| `/voice-assistant/speech-to-text` | POST | Public and limited to five requests per client IP per minute. Accepts WebM, MP4, MP3, WAV, OGG, or FLAC audio up to 10 MiB; detects language through the configured transcription model. |
| `/voice-assistant/text-to-speech` | POST | Public and limited to 20 requests per client IP per minute. Generates MP3 speech through the configured AI provider. The frontend falls back to device speech synthesis if provider speech is unavailable. |
| `/voice-assistant/history` | GET, DELETE | Private. Lists the current farmer's saved assistant conversation or clears it. |

The migration starts with an empty catalog. Import vetted disease and treatment data through a database maintenance workflow before using catalog or chatbot lookup. The treatment advisor has a separate reviewed reference catalog; current verified coverage includes tomato early blight only. Uncovered disease codes return no recommendation. Treatment prices currently display unavailable because no dependable current retail price source was verified. The weather endpoint provides a live response. The weather-record table supports a future observation ingestion workflow.

Farm areas use `hectare`, `acre`, or `square_meter`. Set or clear the value and unit together. Crop statuses are `planned`, `planted`, `growing`, `harvested`, and `failed`. The second migration adds nullable fields to existing profile, farm and crop tables. Existing clients can continue writing the original farm and crop payloads. Omitted new fields are retained on update.

## Leaf classifier

Follow the [training and evaluation guide](ml_model/README.md) to produce the native Keras model, ordered class mapping, and matching inference guard. Set `MODEL_PATH` and `MODEL_LABELS_PATH` to the exported files. A label matching a disease code links the scan to the catalog.

Uploads allow one PNG or JPEG up to 5 MiB and 12 megapixels, with a minimum of 16 pixels per side. The declared media type must match the decoded format. Empty, damaged, or incorrectly sized images return 422. Unsupported formats return 415, and uploads over the limit return 413. A missing, invalid, or failed model returns 503 with code `model_not_ready`.

### Prediction API setup and example

From `backend`, install `requirements.txt` and configure `DATABASE_URL` and `JWT_SECRET` using the local setup above. Add these model settings to `.env` after training and exporting the model.

```dotenv
MODEL_PATH=ml_runs/run-01/farmova_mobilenetv2.keras
MODEL_LABELS_PATH=ml_runs/run-01/class_names.json
DETECTION_CONFIDENCE_FLOOR=0.80
```

Keep `inference_guard.json` beside `class_names.json`. The API uses the higher of the environment threshold and the threshold saved with the model. The crop and reference-distribution checks also apply. Without crop context, the current classifier abstains. Use the crop prefix from the class mapping, such as `Tomato`.

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:create_app --factory
```

Sign in using `POST /api/v1/auth/login` and set `$env:FARMOVA_TOKEN` to the returned access token in PowerShell. Omit `farm_id` if the scan is not associated with a farm. A supplied farm must belong to the authenticated farmer.

```powershell
curl.exe -H "Authorization: Bearer $env:FARMOVA_TOKEN" -F "image=@leaf.jpg;type=image/jpeg" "http://127.0.0.1:8000/api/v1/detection/predict?crop_name=Tomato"
curl.exe -H "Authorization: Bearer $env:FARMOVA_TOKEN" "http://127.0.0.1:8000/api/v1/detection/history"
```

Illustrative HTTP 200 response when crop context is omitted:

```json
{
  "success": false,
  "scan_id": null,
  "predicted_disease": null,
  "confidence_percentage": null,
  "crop_name": null,
  "uncertain": true,
  "explanation": "Provide a crop name or select a crop record. Seek expert verification.",
  "timestamp": "2026-12-03T12:00:00Z",
  "farm_id": null,
  "image_reference": null
}
```

An accepted result returns HTTP 201 with its scan ID, predicted class code, model score as a percentage, crop, and timestamp. A model score does not establish diagnostic certainty. Accepted scans save the original validated image privately in PostgreSQL. References such as `scan-image:42` identify stored images internally. History responses do not serve the image bytes. Deleting a scan also removes its image. Uncertain results are not stored. The legacy `POST /api/v1/detection` still returns 422 for an uncertain result.

## Market Intelligence

Set DATA_GOV_IN_API_KEY in the backend .env to enable mandi prices. Keep this key on the server; do not add it to frontend environment variables. Obtain a key from an Open Government Data Platform India API account. If it is missing or rejected, the prices and comparison endpoints return an unavailable response and do not supply sample prices.

The market endpoints are:

- GET /api/v1/market/crops
- GET /api/v1/market/prices?crop=paddy&state=Karnataka&district=Mysuru&market=Mysuru
- GET /api/v1/market/msp?crop=paddy&season=kharif&marketing_year=2026-27&variety=Common
- GET /api/v1/market/comparison?crop=paddy&season=kharif&marketing_year=2026-27&variety=Common&state=Karnataka

Mandi prices come from AGMARKNET's variety-wise daily market-price dataset on data.gov.in. Historical MSP values are stored in app/data/msp_historical.json, transcribed from the Department of Agriculture & Farmers Welfare MSP statement dated 30 September 2026. The dataset contains 130 crop-variety-season-year records; the API accepts an optional variety and includes Kharif, Rabi, and commercial seasons. The frontend bundles the same reference data so the MSP selector and history still work when a hosted backend is not configured. That local dataset does not contain mandi prices: live mandi comparisons require both VITE_API_BASE_URL on the Pages deployment and DATA_GOV_IN_API_KEY on the backend. Mandi responses are cached in process for 15 minutes. The displayed arrival date is the market's report date; it can be older than the retrieval time. MSP is an announced support price, not a guaranteed sale price.

## Tests

Use a dedicated PostgreSQL test database. The integration tests apply and reverse the migration in isolated temporary schemas.

```powershell
$env:TEST_DATABASE_URL = 'postgresql+psycopg://farmova:replace-me@localhost:5432/farmova_test'
.\.venv\Scripts\python.exe -m pytest -ra
```
