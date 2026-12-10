# Seva Sangam — Authentication & Role Architecture (Email OTP)

## 1. Unified Email OTP Authentication

Every user group (`COMMON_USER`, `VOLUNTEER`, `NGO_ADMIN`, `ADMIN`, `MASTER_ADMIN`) signs in through a single unified route: `/login`.

- **No role selector on login**: The frontend submits `{ email }` and the 6-digit OTP sent to that email.
- **Backend role resolution**: After OTP verification, `GET /api/v1/auth/me` reads the user's authoritative role from `profiles` (and verifies `master_admin_registry` for `MASTER_ADMIN`) and returns the user profile + authorized route target.
- **Public Registration (`/register`)**: Strictly creates `COMMON_USER` accounts after email OTP verification, profile completion (phone number optional), and terms acceptance. Any `role` field sent in registration payloads is rejected.

## 2. Free Email OTP Modes

### Free SMTP + Cryptographic OTP Mode (`OTP_PROVIDER_MODE=smtp` — Recommended Free Setup)
- Generates cryptographically random 6-digit OTPs via Node.js `crypto.randomInt(100000, 1000000)` and stores only an HMAC-SHA256 hash (`BACKEND_JWT_SECRET`) with expiry, 60s resend cooldown, and 5-attempt lockout.
- Dispatches emails via **`nodemailer`** (free, open-source) using any free SMTP provider:
  - **Gmail SMTP** (free with Google App Password)
  - **Brevo** (free 300 emails/day tier)
  - **Ethereal Email** (zero-signup disposable test inbox used automatically in local dev if `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` are omitted, returning a live `previewUrl`)

### Supabase Built-in Email OTP Mode (`OTP_PROVIDER_MODE=supabase`)
- Uses `supabase.auth.signInWithOtp({ email })` and `supabase.auth.verifyOtp({ email, token, type: 'email' })`.

### Development / Automated Testing Mode (`OTP_PROVIDER_MODE=development`)
- **Blocked at startup if `NODE_ENV=production`**.
- Used for offline local development and automated test suites.

## 3. Role Hierarchy & Escalation Protections

| Role | Can Promote `ADMIN`? | Can Revoke `ADMIN`? | Can Self-Promote? |
|---|---|---|---|
| `MASTER_ADMIN` | Yes (verified users only) | Yes | N/A |
| `ADMIN` | **No** | **No** | **No** |
| `NGO_ADMIN` | **No** | **No** | **No** |
| `VOLUNTEER` | **No** | **No** | **No** |
| `COMMON_USER` | **No** | **No** | **No** |

Every promotion, revocation, and permission update records immutable entries in `admin_role_history` and `audit_logs`.
