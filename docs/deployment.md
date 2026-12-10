# Seva Sangam — Deployment & Operations Guide

## 1. Supabase Setup
1. Create a Supabase project (PostgreSQL 15+ with PostGIS enabled).
2. Execute SQL migrations in order (`database/migrations/001` through `009`), followed by `database/policies/001_rls_policies.sql`.
3. Configure free Email OTP delivery using either:
   - **`OTP_PROVIDER_MODE=smtp`** with a free SMTP account (Gmail App Password or Brevo free 300/day tier) via `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, OR
   - **`OTP_PROVIDER_MODE=supabase`** using Supabase Auth's built-in Email provider.
4. Verify Storage buckets `request-attachments` and `ngo-documents` are created as private buckets.
5. Enable Supabase Realtime replication on `assistance_requests`, `request_assignments`, `notifications`, `resources`, and `volunteer_assignments`.

## 2. Master Admin Initialization
Run once from a secure server shell with production environment variables loaded:
```bash
npm --prefix backend run bootstrap:master-admin -- --secret="<MASTER_ADMIN_BOOTSTRAP_SECRET>"
```

## 3. Backend Deployment (Render / Node Host)
- Blueprint provided in `render.yaml`.
- Build command: `npm --prefix backend install && npm --prefix backend run build`
- Start command: `npm --prefix backend run start`
- Health check path: `/api/v1/health`
- Required production env vars:
  - `NODE_ENV=production`
  - `OTP_PROVIDER_MODE=supabase`
  - `FRONTEND_ORIGIN=https://your-frontend-domain.vercel.app`
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - `BACKEND_JWT_SECRET`, `ANONYMOUS_TRACKING_HMAC_SECRET`
  - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`
  - Optional Phase 7 channels: `SMS_PROVIDER`, `TWILIO_*`, `RESEND_API_KEY`, `EMAIL_FROM`, `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`

## 4. Frontend Deployment (Vercel)
- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Routing & headers configured in `frontend/vercel.json`.
- Public env vars (`VITE_*` only — never place service role keys or Gemini keys here):
  - `VITE_API_BASE_URL=https://your-backend.onrender.com/api/v1`
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

## 5. Logging, Monitoring & Backups
- Enable Supabase daily automated PostgreSQL backups and Point-in-Time Recovery (PITR) before production launch.
- Monitor `/api/v1/health`, `audit_logs`, and `ai_model_logs` for error spikes or latency anomalies.
