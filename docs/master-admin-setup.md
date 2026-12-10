# Seva Sangam — Master Admin Setup Guide

## Overview

The `MASTER_ADMIN` account is the root governance identity of Seva Sangam. It **cannot** be registered through the public `/register` UI or promoted via public API routes.

## Protected Bootstrap Procedure

1. Configure server-side environment variables in `backend/.env` (never in `frontend/.env`):
   ```env
   MASTER_ADMIN_NAME=Your Full Name
   MASTER_ADMIN_EMAIL=master-admin@your-domain.org
   MASTER_ADMIN_BOOTSTRAP_SECRET=strong-one-time-secret-min-24-chars
   ```
2. Ensure database migrations `001` through `009` and RLS policies have been applied to PostgreSQL/Supabase.
3. Run the protected bootstrap script from the backend environment:
   ```bash
   npm run bootstrap:master-admin -- --secret="strong-one-time-secret-min-24-chars"
   ```
4. What the script does:
   - Verifies the `MASTER_ADMIN_BOOTSTRAP_SECRET` matches the server environment.
   - Checks `master_admin_registry` to guarantee no `MASTER_ADMIN` already exists.
   - Creates/links an email-verified Supabase Auth user (or local/SMTP identity).
   - Inserts/updates the `profiles` row with `role = 'MASTER_ADMIN'` and `is_email_verified = true`.
   - Inserts the singleton lock row into `master_admin_registry`.
   - Writes `BOOTSTRAP` entries to `admin_role_history` and `audit_logs`.

## Logging In as Master Admin

1. Navigate to `/login` (the same unified login page used by all users).
2. Enter the configured `MASTER_ADMIN_EMAIL`.
3. Complete the 6-digit Email OTP verification.
4. The backend resolves `role = 'MASTER_ADMIN'` and redirects to `/master-admin/dashboard`.
