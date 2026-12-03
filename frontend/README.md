# Farmova AI frontend

React and TypeScript web app for Team Night Coders. Vite serves the public site and the authenticated farmer workspace.

## Run locally

Use Node.js 22 or newer. From the project root in PowerShell:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Start the sibling [FastAPI backend](../backend/README.md) on port 8000. The frontend uses `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1` by default. Set the backend's `CORS_ORIGINS` to include the Vite origin:

```dotenv
CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
```

Restart the respective development servers after editing environment variables. Visitors can open the landing page, guest workspace, local scanner preview, and 3D demo without an account. Real scan submissions and private workspace data still require an authenticated session and PostgreSQL. Production hosting needs an SPA fallback to `index.html` for direct navigation to client-side routes.

```powershell
npm run typecheck
npm run build
npm run preview
```

## Workspace and API coverage

### GitHub Pages

In the GitHub repository, open **Settings → Pages** and select **GitHub Actions** as the publishing source. Run **Deploy Farmova frontend to GitHub Pages** from the Actions tab if it has not run automatically. The workflow publishes the built Vite output under the repository path and includes a fallback for direct links to app pages.

The Pages deployment serves the frontend. To enable sign-in and the farmer workspace on Pages, deploy FastAPI separately over HTTPS, set the repository Actions variable `VITE_API_BASE_URL` to its full `/api/v1` URL, add the Pages origin to the backend's `CORS_ORIGINS`, and rerun the workflow.

Market Intelligence keeps the official historical MSP reference data available on Pages without an API connection. Live mandi prices and comparisons require both the hosted API URL above and a server-side `DATA_GOV_IN_API_KEY`; without them the page shows MSP history and an explanatory notice rather than duplicate configuration errors.

The Affordable Treatment Advisor also bundles its reviewed treatment reference data for guest and Pages use. Its current verified coverage is tomato early blight; unsupported crop and disease combinations do not receive generated recommendations.

| Screen | Backend |
| --- | --- |
| Registration, login, sign out | `/auth/register`, `/auth/login`, `/auth/logout` |
| Profile and settings | `/farmers/me`, `/farmers/me/account`, `/farmers/me/phone`, `/farmers/me/language`, `/farmers/me/password` |
| Overview and scan records | `/detection/history`, `/detection/history/{scan_id}` |
| Leaf scanner | `/detection/predict` |
| Farms and crops | `/farms`, `/farms/{id}`, `/crops`, `/crops/{id}` |
| 3D field | `/farms`, `/field/zones`, `/field/alerts`, `/field/alerts/{id}/acknowledgement` |
| Weather | Public Open-Meteo forecast and city search, with saved farm coordinates available to signed-in users |
| Treatment center | `/diseases`, `/treatments?disease_id=…` |
| Farming assistant | `/chatbot/messages`, `/chatbot/messages/{id}` |

The 3D page offers a clearly labeled demo scene and an illustrative layout for real account zones. The scanner displays only server responses and explains model unavailability or abstention. A classifier artifact is needed for real predictions. Scan thumbnails require an authenticated image-delivery endpoint. Password recovery, calculated agricultural risk, free-form and translated assistant replies, and structured treatment guidance fields require further backend support. Weather is available without an account. Allow browser location access or search for a city to see current conditions, precipitation probability, and a three-day forecast.

To exercise the integration, register and sign in, create a farm with coordinates, add a crop, and open its weather page. Upload a JPEG or PNG to the scanner and verify the API result or explicit model-unavailable state. Test scan details, deletion, and account separation with two users. Open the 3D demo and verify zone selection and reset with pointer, touch, and keyboard controls. Check the browser console at desktop and mobile widths.
