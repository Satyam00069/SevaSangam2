# Seva Sangam — System Architecture

> **Connecting People in Need with People Who Can Help.**

## 1. High-Level Overview

Seva Sangam is a modular, multi-tier humanitarian disaster relief coordination platform:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React + Vite + TypeScript (PWA)                      │
│   Unified /login & /register • Role Dashboards • Leaflet/OSM • Query    │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS + Bearer JWT
┌───────────────────────────────▼─────────────────────────────────────────┐
│                   Node.js + Express + TypeScript API                    │
│  Helmet • Rate Limit • Zod Validation • RBAC Middleware • Audit Logger  │
│  OTP Auth Service • Master Admin Service • AI Orchestrator (@google/genai)
└───────────┬───────────────────────────────┬─────────────────────────────┘
            │ Service Role / RLS            │ Server-side API Key
┌───────────▼───────────────┐     ┌─────────▼──────────┐
│   Supabase Platform       │     │  Google Gemini API │
│ • PostgreSQL 15 + PostGIS │     │  (Backend Only)    │
│ • Supabase Auth (Phone OTP)│    └────────────────────┘
│ • Supabase Storage        │
│ • Supabase Realtime       │
└───────────────────────────┘
```

## 2. Security & Trust Boundaries

1. **Zero Frontend Trust for Authorization**:
   - The React client never decides permissions. Every protected API call resolves the caller's role from the database (`profiles` and `master_admin_registry`) via server-side JWT verification.
2. **Unified Authentication Entry**:
   - `/login` and `/register` serve every role through a single phone + OTP flow. No role selector is exposed on login, and `/register` unconditionally assigns `COMMON_USER`.
3. **Singleton Master Admin**:
   - Enforced at three layers: protected bootstrap script (`scripts/bootstrap-master-admin`), backend service validation, and PostgreSQL unique constraint (`master_admin_registry.singleton_guard`) + trigger (`protect_master_admin_profile`).
4. **AI Isolation**:
   - `GEMINI_API_KEY` exists only in the Node.js backend environment. All AI outputs pass Zod validation, log model/latency metadata to `ai_model_logs`, and never auto-reject requests or override life-safety decisions without human review.

## 3. Repository Layout

- `frontend/` — React + Vite + TypeScript + Tailwind CSS UI
- `backend/` — Node.js + Express + TypeScript REST API
- `database/` — Dependency-ordered SQL migrations, PostGIS indexes, RLS policies, and seeds
- `scripts/bootstrap-master-admin/` — Protected server-side Master Admin initialization script
- `docs/` — Architecture, database, authentication, Master Admin setup, API, security, deployment guides
- `tests/` — Cross-layer acceptance test documentation and shared test helpers
