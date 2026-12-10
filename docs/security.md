# Seva Sangam — Security Architecture & Controls

## 1. Authentication & Role Governance
- **Unified Phone OTP Entry**: Every user role logs in via `/login`. No role selector exists on the login UI.
- **Server-Derived Roles**: All API authorization checks read `profiles.role` and `master_admin_registry` on the server after verifying the Bearer JWT. Client-submitted roles are rejected or ignored.
- **Master Admin Singleton**:
  - Provisioned only via protected server-side script (`scripts/bootstrap-master-admin/index.ts`) using `MASTER_ADMIN_BOOTSTRAP_SECRET`.
  - Locked in PostgreSQL via `master_admin_registry.singleton_guard` unique constraint and `protect_master_admin_profile()` trigger.
  - Only `MASTER_ADMIN` can promote verified users to `ADMIN` or revoke `ADMIN` access.
- **Immutable Audit Trails**: Database triggers (`prevent_audit_mutation()`) forbid `UPDATE` and `DELETE` on `audit_logs` and `admin_role_history`.

## 2. Production Startup Guardrails
- `loadConfig()` in `backend/src/config/env.ts` throws a fatal startup error if `NODE_ENV=production` is paired with `OTP_PROVIDER_MODE=development` or missing Supabase service credentials.

## 3. Data Privacy & Access Control
- **Anonymous Request Tracking**: Tracking tokens are 24+ random bytes hashed via HMAC-SHA256 (`ANONYMOUS_TRACKING_HMAC_SECRET`). Passing tracking tokens in URL query parameters is blocked with HTTP `400 TRACKING_TOKEN_IN_URL_FORBIDDEN`.
- **Victim Contact Masking**: Unassigned NGOs cannot view citizen contact numbers (`contactPhoneMasked` is stripped until claimed).
- **Map Privacy Scoping**: `/api/v1/map/public` rounds coordinates to 2 decimal places (~1.1 km) and strips descriptions, phone numbers, and reference codes.
- **Row Level Security (RLS)**: Enabled across all 27 PostgreSQL tables in `database/policies/001_rls_policies.sql`.

## 4. Concurrency, Rate Limiting & API Protection
- **Helmet & CORS**: Security headers enforced via `helmet`; CORS restricted to `FRONTEND_ORIGIN`.
- **Rate Limiting**: Strict IP rate limits on OTP send and verify endpoints, plus per-phone resend cooldown and 5-attempt lockout.
- **Atomic Database Transactions**: Concurrent NGO request claims use `uq_active_request_assignment` (`claim_assistance_request` RPC), and stock reservations/dispatches use `SELECT ... FOR UPDATE` (`mutate_resource_stock` RPC) with non-negative `CHECK` constraints.
- **AI Key Protection**: `GEMINI_API_KEY` is used exclusively on the backend.
