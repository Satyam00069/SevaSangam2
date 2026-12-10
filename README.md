# Seva Sangam

**Connecting People in Need with People Who Can Help.**

Seva Sangam is a full-stack, AI-powered disaster relief coordination platform connecting disaster-affected citizens with verified NGOs, volunteers, and platform administrators.

## Key Capabilities

- **Unified Email OTP Auth & 5-Tier RBAC**: One common `/login` & `/register` flow via free Email OTP (`crypto.randomInt` + Nodemailer free SMTP / Ethereal dev inbox, or Supabase Auth Email OTP), strict server-side role resolution (`MASTER_ADMIN`, `ADMIN`, `NGO_ADMIN`, `VOLUNTEER`, `COMMON_USER`), singleton Master Admin bootstrap, and immutable `audit_logs`.
- **Emergency Requests & Anonymous Tracking**: Authenticated & anonymous `/request-help` with GPS detection, image attachments, chronological `request_status_history`, and cryptographic tracking tokens never exposed in URLs.
- **NGO Onboarding & Atomic Coordination**: Verification workflow (`PENDING` → `VERIFIED`), atomic request claiming (`claim_assistance_request`), volunteer assignment, and in-app citizen-NGO messaging.
- **Google Gemini AI Triage & Multilingual Assistant**: Server-side structured JSON classification, priority reasoning with mandatory human review, duplicate candidate detection, NGO & volunteer matching, resource demand forecasting, image analysis with unverified-info disclaimer, and safe manual fallback.
- **Live Leaflet/OpenStreetMap & Supabase Realtime**: Privacy-coarsened public map vs. exact operational map, marker clustering, disaster boundaries, demand heatmap, estimated routes with hazard reporting, and Realtime subscriptions.
- **Volunteers, Multi-Warehouse Atomic Inventory & Relief Centres**: Availability & task completion reports, atomic stock reservation/dispatch (`mutate_resource_stock`), and admin-published relief centres.
- **PWA & Offline Draft Sync**: Installable PWA shell, local offline draft storage clearly labeled `OFFLINE_DRAFT_PENDING_SYNC`, and automatic idempotent synchronization (`clientDraftId`).

## Installation & Local Development

1. Copy `.env.example` to `backend/.env` and `frontend/.env`.
2. Install dependencies:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```
3. Bootstrap the Master Admin:
   ```bash
   npm run bootstrap:master-admin
   ```
4. Start backend and frontend:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

## Testing & Verification

```bash
npm test
npm run typecheck
npm run build
```

## Documentation

- [System Architecture](docs/architecture.md)
- [Database Schema & PostGIS](docs/database.md)
- [REST API Reference](docs/api.md)
- [Authentication & RBAC](docs/authentication.md)
- [Master Admin Setup](docs/master-admin-setup.md)
- [Security Controls](docs/security.md)
- [Deployment Guide](docs/deployment.md)
- [User & Operator Guide](docs/user-guide.md)
