# RippleGuard – Phase 1 System Audit Report

**Date:** 2026-12-21  
**Project Root:** `c:\Users\kavin\OneDrive\Desktop\RippleGuard`  
**Stack:** FastAPI (Python 3.14) + React 19 / Vite 8 / Tailwind CSS 3  

---

## 1. Existing Project Structure

- **Backend (`backend/`)**: FastAPI application with 6 API routers (`buses`, `routes`, `traffic`, `risk`, `recommendations`, `ml_risk`), 7 services (`gps_service`, `gtfs_service`, `passenger_service`, `risk_service`, `recommendation_service`, `google_routes_service`, `weather_service`), `data_loader.py`, `cache.py`, and `ml/` (`train.py`, `predict.py`).
- **ML Artifacts (`backend/models/`)**: `risk_model.joblib` (2.0 MB) and `feature_meta.joblib` (2 KB).
- **Datasets**:
  - `Datasets/passenger_tickets.csv` (230 KB — 14 buses `B101–B503`, routes `R01–R05`, dates `2026-09-01` to `2026-09-14`).
  - `Datasets/route_stops.csv` (30 stops across 5 routes `R01–R05`).
  - `mtc_synthetic_gps_speed_CORRECTED.csv` (1 synthetic GPS bus `SYN_MTC_001`).
  - `open-meteo-11.00N76.99E431m.csv` (hourly weather proxy, Coimbatore station 2025).
  - `chennai-unified-gtfs/` (GTFS reference files; `stop_times.txt` is 44.9 MB).
- **Frontend (`frontend/`)**: React + React Router v7 + Axios + Lucide Icons + Tailwind CSS.
  - Only **2 pages** have real components: `OperatorOverview.jsx` and `WhatShouldWeDo.jsx`.
  - **9 routes** are empty `<Placeholder title="..." />` stubs.

---

## 2. Existing Working Features

| Component | Status | Notes |
|---|---|---|
| FastAPI server & CORS | Working | `backend/app/main.py` mounts all 6 routers under `/api` + `/api/health`. |
| GTFS / Route-Stop loader | Working | Loads `routes`, `stops`, `route_stops`, `passenger_tickets`, `gps`, `weather` at startup. |
| Bus & Live Bus APIs | Working | `/api/buses`, `/api/live-buses`, `/api/buses/{bus_id}` return 15 synthetic ticket buses + `SYN_MTC_001` (16 total). |
| Route & Stop APIs | Working | `/api/routes`, `/api/routes/{route_id}/stops`, `/api/stops`. |
| Heuristic Risk API | Working | `/api/risk`, `/api/risk/{bus_id}` compute weighted score (speed + traffic + passengers + weather). |
| Existing ML Model | Working (warning) | `risk_model.joblib` (`RandomForestClassifier`) loads and predicts via `/api/ml/risk`, `/api/ml/risk/{bus_id}`, `/api/ml/predict`. Emits scikit-learn version mismatch warning (1.9.1 vs 1.9.0). |
| Google Routes integration | Working (fallback) | Falls back cleanly to Haversine 25 km/h estimate when `GOOGLE_MAPS_API_KEY` is unset. |
| `WhatShouldWeDo.jsx` | Partially working | Actually calls `/api/alerts`, `/api/recommendation/{id}`, `/api/alternate-buses/{id}`. |
| Vite dev proxy | Working | Proxies `/api` to `http://localhost:8000`. |

---

## 3. Broken, Hardcoded & Placeholder Features

1. **Operator Overview (`OperatorOverview.jsx`) is 100% hardcoded**:
   - All 6 KPI cards (`87%`, `16`, `4`, `1,240`, `2`, `8 min`) are static `KPI_PLACEHOLDER` constants.
   - Predicted Service Risk rows, "What Should We Do?" highlight card (`Deploy Bus B302`), Passengers Affected bars, Live Bus Network table (6 hardcoded rows), and Dispatch & Comms feed are all hardcoded JSX.
   - "Run AI Analysis", "Deploy Now", "View Options", "View all", "View map", "Show all 16 buses" buttons have **no click handlers**.
2. **9 Frontend Modules are empty `<Placeholder />` stubs**:
   - Live Bus Network, Predicted Risks, AI Recommendations, Passengers Affected, Dispatch & Communications, Routes, Traffic & Delays, Analytics, Settings.
3. **Header & Sidebar controls are decorative**:
   - Search bar, notification bell (hardcoded badge `3`), profile dropdown, and hardcoded weather (`32°C · Partly cloudy`) are not connected to backend APIs.
   - Branding in `OperatorSidebar.jsx` still says **TransitShield** instead of **RippleGuard**.
4. **No Interactive Map**: No map library or route/bus visualization exists in the frontend.
5. **No Database / Persistence**: There is no SQLite/Postgres DB. Approvals, rejections, dispatch instructions, driver acknowledgements, incidents, users, and passenger updates cannot be saved.
6. **Zero Authentication / Authorization (RBAC)**:
   - No login/logout page, no user table, no password hashing, no session/token validation.
   - Anyone can access `/operator/*` directly. No separate roles for Admin, Operator, Dispatcher, Driver, or Passenger.
7. **No Passenger Dashboard**: Completely missing from the frontend and backend.
8. **No Driver or Dispatcher Workflows**: Completely missing.
9. **No Analytics API**: No endpoint computes on-time performance, average delay, utilization, incident frequency, or intervention success.
10. **WhatShouldWeDo.jsx includes meaningless "Do Nothing" option** and lacks a true Approve/Reject action flow, downstream route ripple breakdown, and delay reduction comparison.
11. **ML Model Gap**:
    - Only 1 `RandomForestClassifier` trained to replicate the heuristic risk score exists.
    - Missing required XGBoost models (`xgboost` IS installed in the environment!): Delay Regressor, Crowding Regressor, Disruption Classifier, and Isolation Forest Anomaly Detector — with honest evaluation metrics.
12. **Minor Bugs / Inconsistencies**:
    - `backend/.env.example` is only 22 bytes (missing `GOOGLE_MAPS_API_KEY`, `SECRET_KEY`, `DATABASE_URL`).
    - `backend/requirements.txt` lists `httpx` twice and omits `xgboost`.
    - `data_loader.py` reads the 44.9 MB `stop_times.txt` into memory at startup even though `gtfs_service.py` never uses `stop_times_df` or `trips_df` (unnecessary slow startup!).
    - `recommendation_service.py` defines `secondary_pax` using `get_affected_passengers(cand["bus_id"], cand["route_id"], 1)` which under/over-counts depending on boarding stop sequence, and does not compute expected delay before/after intervention or per-route ripple effects.
    - `OperatorSidebar.jsx` uses an invalid inline style key `':hover'` (React ignores CSS pseudo-selectors in inline styles).

---

## 4. Recommended Corrections (Execution Plan)

1. **Phase 2 – RBAC & Database Persistence**: Add SQLite database (`rippleguard.db`), secure password hashing (`scrypt`), signed HMAC tokens with server-side session revocation, 5 roles (`admin`, `operator`, `dispatcher`, `driver`, `passenger`), protected FastAPI dependencies, user/route/bus/incident/approval/dispatch/notification tables, demo accounts, and auth APIs.
2. **Phase 3 & 6 – ML Suite & Ripple Impact Engine**: Train and persist 4 models (`XGBoost` Delay Regressor, Crowding Regressor, Disruption Classifier, `IsolationForest` Anomaly Detector) on the existing datasets using honest metrics, upgrade `recommendation_service.py` into a deterministic Ripple Impact Engine with before/after delay & passenger impact and per-route ripple effects, and wire approval -> dispatch -> driver -> passenger notification flows.
3. **Phase 4 – Operator & Role Dashboards Redesign**: Clean light-surface SaaS UI with left sidebar, simple top bar, RBAC-protected routes, and real API-backed modules:
   - Overview, Live Bus Network (interactive SVG/map + filters), Problems Predicted, Compare Possible Solutions, AI Recommendations (Approve/Reject), Passengers Impacted, Bus Dispatch, Routes, Traffic & Delays, Analytics, Settings (Admin).
   - Dedicated Dispatcher console and mobile-friendly Bus Driver console.
4. **Phase 5 – Separate Passenger Dashboard**: Simple 5-question homepage (Where is my bus? ETA? Delayed? Route affected? Better alternative?) with zero internal ML/operator data exposed.
5. **Phase 7 – End-to-End Testing & Verification**: Verify all 5 roles, API authorization (401/403), full workflow from predicted disruption → Ripple Engine → Operator approval → Dispatcher assignment → Driver acknowledgement → Passenger update → Analytics persistence.
