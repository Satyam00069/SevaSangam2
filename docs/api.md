# Seva Sangam — REST API Reference (`/api/v1`)

All endpoints return JSON `{ success: boolean, data?: ..., error?: { code, message, details? } }`.
Protected endpoints require `Authorization: Bearer <access_token>`.

## 1. Health & System
- `GET /api/v1/health` — Service status, environment, OTP mode, Supabase status.

## 2. Authentication & Profile (`/api/v1/auth`)
- `POST /api/v1/auth/send-otp` — Send 6-digit SMS OTP (`purpose: 'login' | 'register'`), enforces resend cooldown & rate limit.
- `POST /api/v1/auth/verify-otp` — Verify OTP and establish session; returns backend-authorized `redirectPath`.
- `POST /api/v1/auth/verify-registration-otp` — Verify phone before completing registration; returns short-lived `registrationToken`.
- `POST /api/v1/auth/register` — Create `COMMON_USER` account unconditionally (rejects role injection).
- `GET /api/v1/auth/me` — Resolve authenticated user profile, permissions, and `redirectPath`.
- `PATCH /api/v1/auth/me` — Update own name, email, preferred language, or location (never role).
- `POST /api/v1/auth/logout` — Close session.

## 3. Master Admin Governance (`/api/v1/master-admin`, requires `MASTER_ADMIN`)
- `GET /api/v1/master-admin/overview` — Live database metrics and system health.
- `GET /api/v1/master-admin/users` — Search/filter user accounts.
- `GET /api/v1/master-admin/administrators` — List `MASTER_ADMIN` & `ADMIN` accounts, permissions, and `admin_role_history`.
- `POST /api/v1/master-admin/administrators/promote` — Promote verified user to `ADMIN` with reason & permissions.
- `POST /api/v1/master-admin/administrators/revoke` — Revoke `ADMIN` role with reason (protects `MASTER_ADMIN`).
- `PATCH /api/v1/master-admin/administrators/:userId/permissions` — Update granular `ADMIN` permissions.
- `GET /api/v1/master-admin/audit-logs` — View immutable platform `audit_logs`.

## 4. Assistance Requests & Tracking (`/api/v1/requests`)
- `POST /api/v1/requests` — Submit identified or anonymous request (supports `clientDraftId` offline sync idempotency & image attachments).
- `GET /api/v1/requests/mine` — List authenticated user's requests.
- `POST /api/v1/requests/track/:id` / `GET /api/v1/requests/track/:id` — Track by owner JWT or `trackingToken` (body or `X-Tracking-Token` header; rejected if in URL query params).
- `POST /api/v1/requests/:id/cancel` — Cancel own pending request.
- `POST /api/v1/requests/:id/messages` — Exchange in-app messages between requester and assigned NGO.

## 5. NGOs & Coordination (`/api/v1/ngos`)
- `POST /api/v1/ngos/register` — Submit NGO onboarding (`PENDING` status).
- `GET /api/v1/ngos/mine` — Get own NGO status.
- `GET /api/v1/ngos/verifications` — Admin/Master Admin list of NGOs.
- `PATCH /api/v1/ngos/:ngoId/verify` — Admin/Master Admin approval (`VERIFIED` grants `NGO_ADMIN`).
- `GET /api/v1/ngos/dashboard` — Live NGO metrics (`NGO_ADMIN`).
- `GET /api/v1/ngos/requests` — Filterable request queue with `claimedByOtherNgo` indicator.
- `POST /api/v1/ngos/requests/:requestId/accept` — Atomic NGO claim (`409 REQUEST_ALREADY_CLAIMED` on conflict).
- `POST /api/v1/ngos/requests/:requestId/reject` — Reject with mandatory reason.
- `PATCH /api/v1/ngos/requests/:requestId/progress` — Update to `IN_PROGRESS`, `RESOLVED`, or `COMPLETED`.
- `GET /api/v1/ngos/volunteers` & `POST /api/v1/ngos/requests/:requestId/assign-volunteer`.

## 6. Gemini AI (`/api/v1/ai`)
- `POST /api/v1/ai/assist` — Multilingual translation, summarisation, form assistance, guidance.
- `POST /api/v1/ai/classify` — Structured classification, priority recommendation, duplicate check (`NGO_ADMIN`/`ADMIN`/`MASTER_ADMIN`).
- `GET /api/v1/ai/requests/:requestId` — Retrieve stored AI analysis + duplicate candidates.
- `POST /api/v1/ai/requests/:requestId/review` — Human review & priority approval.
- `GET /api/v1/ai/requests/:requestId/recommend-ngos` — Ranked NGO suggestions (`ADMIN`/`MASTER_ADMIN`).
- `GET /api/v1/ai/requests/:requestId/match-volunteers` — Skill/region/language volunteer matching.
- `POST /api/v1/ai/resource-plan` & `POST /api/v1/ai/demand-forecast` — Advisory allocation & 72-hour demand forecasts.
- `POST /api/v1/ai/analyse-image` — Disaster photo analysis with unverified-info disclaimer.
- `GET /api/v1/ai/logs` — AI model telemetry (`ADMIN`/`MASTER_ADMIN`).

## 7. Volunteers, Inventory & Relief Centres
- `POST /api/v1/volunteers/register`, `GET /api/v1/volunteers`, `PATCH /api/v1/volunteers/:volunteerId/verify`
- `GET /api/v1/volunteers/dashboard`, `PATCH /api/v1/volunteers/availability`, `PATCH /api/v1/volunteers/tasks/:assignmentId`
- `GET /api/v1/inventory`, `POST /api/v1/inventory/warehouses`, `POST /api/v1/inventory/resources`, `POST /api/v1/inventory/resources/:resourceId/transactions`
- `GET /api/v1/relief-centres`, `POST /api/v1/relief-centres`, `PATCH /api/v1/relief-centres/:centreId/publish`

## 8. Map, Notifications & Admin Analytics
- `GET /api/v1/map/public` — Privacy-coarsened public map data.
- `GET /api/v1/map/operational` — Exact operational map (`NGO_ADMIN`/`ADMIN`/`MASTER_ADMIN`).
- `POST /api/v1/map/estimate-route` — Estimated route & travel time with disclaimer.
- `GET /api/v1/map/route-hazards` & `POST /api/v1/map/route-hazards` — Unsafe/blocked road reporting.
- `GET /api/v1/map/announcements` & `POST /api/v1/admin/announcements` — Regional emergency broadcasts.
- `GET /api/v1/admin/analytics`, `GET /api/v1/admin/advanced-analytics`, `GET/POST /api/v1/admin/disasters`
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `GET/PATCH /api/v1/notifications/preferences`
