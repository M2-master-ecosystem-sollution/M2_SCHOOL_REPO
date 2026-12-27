# M2 Universal Child Tracking Module — API Contract (`v1.0.0`)

## 1. Existing Authoritative M2 Tracking Endpoints (Verified in `server.ts`)

These endpoints already operate in M2 Schools and integrate directly with `AppTrackingEngine` and M2 Master monitoring:

- `GET /api/tracking/overview` — Super Admin tracking overview & child app list.
- `GET /api/tracking/father-config` & `POST /api/tracking/father-config` — Read/update approved Father API Tracking Address (`Super Admin`).
- `POST /api/tracking/register-child-app` — Register a child app (`appName`, `category`, `fatherTrackingApiAddress`).
- `PATCH /api/tracking/child-app/:appId` & `DELETE /api/tracking/child-app/:appId` — Update or remove child app registration.
- `POST /api/tracking/consent` & `GET /api/tracking/consent/status` — Record explicit Super Admin consent & coordinates.
- `POST /api/tracking/telemetry` & `POST /api/tracking/heartbeat` — Authenticated child telemetry and heartbeats.
- `POST /api/tracking/connection-action` — Connect / Disconnect / Ping child apps (`Super Admin`).
- `GET /api/m2-master/father/monitor` — Authoritative Father monitor payload.

## 2. UCTM Extended Protocol Endpoints (`/api/uctm/*`)

Implemented in `src/server/uctm-service.ts` and mounted on `server.ts`:

| Method | Path | Auth Required | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/uctm/health` | Authenticated or Device Header | Health check returning service version, protocol capabilities, latency probe |
| `GET` | `/api/uctm/overview` | `Super Admin` | Full UCTM state: registered apps, paired devices, guardian pairings, retention status |
| `POST` | `/api/uctm/apps/register` | `Super Admin` or Authorized Child App | Register child app with unique `appRegistrationId` and scoped `appClientKey` |
| `POST` | `/api/uctm/devices/pair` | `Super Admin` or Registered Child App | Pair device, issue short-lived HMAC `accessToken` + rotating `refreshToken` |
| `POST` | `/api/uctm/tokens/refresh` | Valid Rotating `refreshToken` | Single-use refresh token rotation; replays revoke token family |
| `POST` | `/api/uctm/tokens/revoke` | `Super Admin` or Valid Token | Revoke device token, app registration, or guardian pairing immediately |
| `POST` | `/api/uctm/guardians/pairing/initiate` | `Super Admin` or `Bearer accessToken` | Steps 1-4: validate child & guardian inside tenant/family, issue one-time token |
| `POST` | `/api/uctm/guardians/pairing/approve` | `Super Admin` or `Bearer accessToken` | Steps 5-7: consume one-time token and activate scoped guardian-child link |
| `POST` | `/api/uctm/locations/sync` | Valid `Bearer accessToken` + Active Consent | Record authorized GPS coordinates (`lat`, `lng`, `accuracyMeters`, `capturedAt`) |
| `GET` | `/api/uctm/children/:childId/locations` | Active Pairing Ownership (`tenantId` + `familyId` + `guardianId`) | Returns authorized location history; returns `403` on cross-family/cross-tenant probes |
| `POST` | `/api/uctm/retention/purge` | `Super Admin` | Enforces retention policy cutoff and deletes expired location records |
| `GET` | `/api/uctm/package/export.zip` | `Super Admin` | Exports verifiable portable ZIP package (`m2-universal-child-tracking-v1.0.0.zip`) |
| `POST` | `/api/uctm/package/import` | `Super Admin` | Validates uploaded JSON manifest / ZIP structure and integrity checksum |
| `POST` | `/api/uctm/app-generator/provision` | `Super Admin` | Future App Generator provisioning & 7-point compatibility verification |
