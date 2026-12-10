# Seva Sangam — User & Operator Guide

## 1. Citizens & Disaster-Affected People
- **Register / Sign In**: Visit `/register` or `/login` and verify your phone number with a 6-digit OTP.
- **Request Emergency Help (`/request-help`)**:
  - Authenticated users can submit tracked requests linked to `/user/dashboard`.
  - Anyone can submit an **anonymous request** and receive a unique Reference Code plus a one-time **Secure Tracking Token**. Save the token immediately.
  - If offline, the app saves an `OFFLINE_DRAFT_PENDING_SYNC` draft locally and automatically submits it once connectivity returns.
- **Track & Message (`/track`)**: Enter your Reference Code (and Tracking Token for anonymous requests) to view the chronological timeline, assigned NGO details, and message responders.

## 2. NGOs & Relief Organisations
- **Apply (`/ngo/register`)**: Submit organisation details, regions, categories, and registration documents.
- **Operational Dashboard (`/ngo/dashboard`)**: Once verified by an administrator, monitor live demand, shortages, and volunteers.
- **Request Coordination (`/ngo/requests`)**: Filter incoming requests, run AI Triage & Duplicate checks, atomically accept requests, assign volunteers, update field progress, and message citizens.
- **Warehouses & Inventory (`/ngo/inventory`)**: Manage multiple warehouses and execute atomic stock reservations, dispatches, and delivery confirmations.

## 3. Volunteers
- **Apply (`/volunteer/register`)**: Submit skills, languages, service area, and emergency contact.
- **Volunteer Dashboard (`/volunteer/dashboard`)**: Toggle live availability, accept assigned field tasks, update progress, and submit completion reports.

## 4. Platform & Master Administrators
- **Platform Admin (`/admin/dashboard`)**: Monitor live PostgreSQL analytics, declare disaster events, verify NGOs (`/admin/ngos`), publish official relief centres (`/admin/relief-centres`), publish emergency broadcasts, and review AI resource plans.
- **Master Admin (`/master-admin/dashboard`)**: Exclusive authority to promote verified users to `ADMIN`, configure granular permissions, revoke `ADMIN` privileges, and inspect immutable `audit_logs`.
