# Seva Sangam — Automated Test Suite

## Phase 1 Acceptance Tests

- **Backend Integration & Security Tests** (`backend/src/__tests__/phase1.auth-and-rbac.test.ts`):
  - Production guard prohibiting `OTP_PROVIDER_MODE=development` when `NODE_ENV=production`
  - Helmet security headers & `/api/v1/health`
  - Citizen registration (`COMMON_USER` default, strict rejection of role injection)
  - OTP expiry, invalid OTP, resend cooldown, and max-attempt lockout
  - Singleton Master Admin bootstrap & duplicate-prevention
  - Exclusive `MASTER_ADMIN` promotion/revocation, blocking `ADMIN -> ADMIN` promotion, self-role modification rejection, `MASTER_ADMIN` demotion protection, and immutable audit trail verification
- **Frontend UI & Role-Routing Tests** (`frontend/src/__tests__/phase1.auth-ui.test.tsx`):
  - Unified `/login` rendering without any role selector
  - Phone + OTP login transition and backend-directed Master Admin dashboard redirect
  - Unauthenticated protection on `/master-admin/dashboard`
  - Public `/register` rendering without role selector

## Running All Tests

```bash
npm test
```
