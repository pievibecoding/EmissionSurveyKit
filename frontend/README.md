# Boiler Emission Survey Kit – Live Monitor

A mobile-first, single-page React + Vite + Tailwind + Recharts web dashboard for field engineers monitoring live flue gas emissions from a portable boiler survey kit and exporting survey reports (CSV / PDF).

The frontend communicates **only** with a REST backend (`API_BASE_URL`) and never connects to a database directly. **Mock Mode** is enabled by default so you can preview live 4-second telemetry, alarms, sessions, and exports before deploying the backend.

## Features

- **Live View**: Kit selector, connection status badge (`Online` if `last_seen < 15s`, `Delayed` if `15–60s`, `Offline` otherwise), 6 large industrial gauge cards (`O₂`, `CO`, `CO₂`, `NOx`, `Flue Temp`, `Fuel Flow`), red alarm highlighting with explicit labels, separate **Calculated Values** (`Excess Air` and editable `Combustion Efficiency`), and a rolling 10-minute Recharts line chart with parameter toggles, null-gap handling, and Pause/Resume.
- **Sessions**: Start/stop survey session form (`name`, `site`, `boiler`, `notes`), live running timer, and past sessions list with duration and quick stats.
- **Session Detail / Report**: Full-session time-series chart (measured + calculated series), Min / Avg / Max / Valid Samples / Alarms table, and client-side **Export CSV** and **Export PDF** (summary stats, site metadata, date, and embedded high-DPI charts).
- **Settings**: `API_BASE_URL`, `X-API-Key` (**stored in memory only, never in `localStorage`**), Mock Mode toggle, fuel flow unit selector (`kg/h`, `t/h`, `Nm³/h`, `L/h`, `MMBtu/h`), alarm thresholds, and dark/light theme.
- **Server Wake-Up Handling**: Free-tier backends that sleep on idle trigger a calm `"Waking up server, please wait…"` banner with retries up to 60 seconds and no harsh error flash.

## Folder Structure

```text
src/
├── api/
│   ├── client.ts           # Single-file typed REST API client (X-API-Key + 60s wake retry)
│   └── mockGenerator.ts    # Single-file realistic flue-gas mock data generator
├── config/
│   └── appConfig.ts        # Editable DEFAULT_API_BASE_URL, units, parameter metadata, thresholds
├── types/
│   └── telemetry.ts        # TypeScript domain models
├── utils/
│   ├── calculations.ts     # Excess air & editable combustion efficiency formula + stats/alarms
│   ├── formatters.ts       # Safe null formatting, timestamps, durations, connection status
│   ├── exportCsv.ts        # Client-side raw data CSV download
│   └── exportPdf.ts        # Client-side jsPDF report with Canvas 2D charts
├── components/
│   ├── ConnectionBadge.tsx
│   ├── GaugeCard.tsx
│   ├── LiveChart.tsx
│   ├── ServerWakeBanner.tsx
│   └── StatsTable.tsx
├── screens/
│   ├── LiveView.tsx
│   ├── SessionsView.tsx
│   ├── SessionDetailView.tsx
│   └── SettingsView.tsx
├── App.tsx                 # App shell, navigation, polling, in-memory API key state
├── index.css               # Tailwind v4 + @custom-variant dark + IBM Plex font stack
└── main.tsx
```

## REST API Contract

Implemented in `src/api/client.ts`:

| Method | Endpoint | Notes |
| --- | --- | --- |
| `GET` | `/api/kits` | Returns `[{ kit_id, name, last_seen }]` |
| `GET` | `/api/readings/latest?kit_id=X` | Returns `{ kit_id, ts, o2, co, co2, nox, flue_temp, fuel_flow }` |
| `GET` | `/api/readings?kit_id=X&from=ISO&to=ISO&step=seconds` | Returns `[{ ts, o2, co, co2, nox, flue_temp, fuel_flow }]` |
| `GET` | `/api/sessions?kit_id=X` | Returns `[{ id, name, site, boiler, start_ts, end_ts\|null, notes }]` |
| `POST` | `/api/sessions` | Body `{ kit_id, name, site, boiler, notes }` |
| `POST` | `/api/sessions/:id/stop` | Stops an active session |

Authentication uses the `X-API-Key` HTTP header read from Settings (held strictly in memory). Canonical backend units are `%` (`O₂`, `CO₂`), `ppm` (`CO`, `NOx`), `°C` (`flue_temp`), and `kg/h` (`fuel_flow`). Null values are handled cleanly without breaking charts or calculations.

## How to Change `API_BASE_URL`

You can configure the backend URL in any of three ways:

1. **In the UI**: Open **Settings**, enter your backend URL under **API Base URL**, and turn **Mock Mode** off.
2. **Environment Variable** (recommended for production builds): Set `VITE_API_BASE_URL=https://your-backend.onrender.com` (no trailing slash).
3. **Config File Default**: Edit `DEFAULT_API_BASE_URL` in `src/config/appConfig.ts`.

## Editing the Combustion Efficiency Formula

Open `src/utils/calculations.ts` and locate `calculateCombustionEfficiency()`. By default it uses a dry flue-gas Siegert heat-loss approximation for natural gas (`ambientTempC = 25`, `siegertA1 = 0.37`, `siegertB = 0.009`). Update those constants or replace the formula for light oil, heavy oil, coal, or biomass boilers.

## Local Development

```bash
npm install
npm run dev
```

To verify TypeScript and build the production bundle:

```bash
npm run lint
npm run build
```

## Deploy as a Static Site on Render

1. Push this repository to GitHub or GitLab.
2. In the [Render Dashboard](https://dashboard.render.com), click **New +** → **Static Site**.
3. Connect your repository and configure:
   - **Branch**: `main`
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
4. Add an environment variable:
   - `VITE_API_BASE_URL`: `https://your-backend-service.onrender.com` *(no trailing slash)*
5. Under **Redirects/Rewrites**, add:
   - Source: `/*` → Destination: `/index.html` → Action: **Rewrite**
6. Ensure your backend allows CORS requests from your Render Static Site origin and permits the `X-API-Key` header in `Access-Control-Allow-Headers`.
7. Click **Create Static Site**.
