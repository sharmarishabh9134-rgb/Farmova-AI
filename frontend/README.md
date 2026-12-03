# Farmova AI frontend

React and TypeScript web app for Team Night Coders. The farming workspace is open without sign-in; farm notes and scan history stay in the current browser.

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

Restart the respective development servers after editing environment variables. The landing page and all workspace tools are open without an account. Leaf screening uses the public, rate-limited prediction endpoint and does not save scans to the server. Production hosting needs an SPA fallback to `index.html` for direct navigation to client-side routes.

```powershell
npm run typecheck
npm run build
npm run preview
```

## Workspace and API coverage

### GitHub Pages

In the GitHub repository, open **Settings → Pages** and select **GitHub Actions** as the publishing source. Run **Deploy Farmova frontend to GitHub Pages** from the Actions tab if it has not run automatically. The workflow publishes the built Vite output under the repository path and includes a fallback for direct links to app pages.

The Pages deployment serves the frontend. To enable live leaf screening, weather, or mandi prices, deploy FastAPI separately over HTTPS, set the repository Actions variable `VITE_API_BASE_URL` to its full `/api/v1` URL, add the Pages origin to the backend's `CORS_ORIGINS`, and rerun the workflow.

Market Intelligence keeps the official historical MSP reference data available on Pages without an API connection. Live mandi prices and comparisons require both the hosted API URL above and a server-side `DATA_GOV_IN_API_KEY`; without them the page shows MSP history and an explanatory notice rather than duplicate configuration errors.

The Affordable Treatment Advisor also bundles its reviewed treatment reference data for Pages use. Its current verified coverage is tomato early blight; unsupported crop and disease combinations do not receive generated recommendations.

| Screen | Backend |
| --- | --- |
| Leaf scanner | `/detection/public-predict` (rate limited; results are not stored) |
| Farms and scan history | Saved in this browser's local storage |
| 3D field | Public illustrative photogrammetry demo |
| Weather | Public Open-Meteo forecast and city search |
| Farming assistant | `/voice-assistant/chat`, `/voice-assistant/speech-to-text`, `/voice-assistant/text-to-speech` |
| Treatment center | `/diseases`, `/treatments?disease_id=…` |

The 3D page shows a clearly labeled illustrative demo. The scanner displays server responses and explains model unavailability or abstention; a classifier artifact is needed for real predictions. Farm notes and successful scan records are kept in browser storage and are not synced between devices. The voice assistant uses server-side AI for transcription and answers, with browser speech synthesis as a playback fallback. Set `AI_API_KEY` in the backend environment to enable provider calls. Allow browser microphone access for voice input; text chat remains available without a microphone.

To use the workspace, open any tool directly. Upload a JPEG or PNG to the scanner; the API returns a screening result without storing it. Create browser-local farm notes, review local scan history, and explore the illustrative 3D field. Check the browser console at desktop and mobile widths.
