# RippleGuard – Role-Based Access Control (RBAC) Matrix

All protected API endpoints enforce authentication (`401 Unauthorized`) and role authorization (`403 Forbidden`) on the **backend** using signed HMAC-SHA256 bearer tokens backed by a persistent SQLite `sessions` table (with server-side revocation on logout). Passwords are stored exclusively as salted `scrypt` hashes.

## Role-Permission Matrix

| Capability / API Area | Admin | Operator | Dispatcher | Driver | Passenger |
|---|:---:|:---:|:---:|:---:|:---:|
| User management (`/api/admin/users`) | Yes | No | No | No | No |
| Route & bus config (`/api/admin/routes`, `/api/admin/buses`) | Yes | No | No | No | No |
| System settings & health (`/api/admin/settings`, `/api/admin/health`) | Yes | No | No | No | No |
| ML predictions & telemetry (`/api/ml/*`) | Yes | Yes | No | No | No |
| Approve / reject AI actions (`POST /api/interventions`) | Yes | Yes | No | No | No |
| View incidents & interventions (`GET /api/incidents`, `/api/interventions`) | Yes | Yes | Yes | No | No |
| Report incident (`POST /api/incidents`) | Yes | Yes | Yes | Yes | No |
| Dispatch queue & assign bus/driver (`/api/dispatch`) | Yes | Yes | Yes | No | No |
| Driver dashboard, trip status, acknowledge (`GET/POST/PATCH /api/driver/*`) | Yes | No | No | Yes | No |
| Communications log (`/api/communications`) | Yes | Yes | Yes | Own/Driver | No |
| Passenger updates, routes, live tracking (`/api/passenger/updates`, `/api/live-buses`, `/api/routes`) | Yes | Yes | Yes | Yes | Yes |

## Demonstration Accounts (Seeded Automatically)

> These are **local demo credentials only**. Change them before any production deployment.

| Role | Email | Password | Default Bus |
|---|---|---|---|
| System Admin | `admin@rippleguard.local` | `Admin@123` | — |
| Transport Operator | `operator@rippleguard.local` | `Operator@123` | — |
| Dispatcher | `dispatcher@rippleguard.local` | `Dispatch@123` | — |
| Bus Driver | `driver@rippleguard.local` | `Driver@123` | `B101` |
| Passenger | `passenger@rippleguard.local` | `Passenger@123` | — |

New users registering via `/api/auth/register` are strictly assigned the `passenger` role.
