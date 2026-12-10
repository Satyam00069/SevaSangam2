# Seva Sangam — Database Architecture (PostgreSQL + PostGIS)

## 1. Migration Order

Run migrations strictly in order under `database/migrations/`, followed by `database/policies/`:

1. `001_extensions_and_enums.sql` — `pgcrypto`, `postgis`, custom enums, `update_updated_at_column()`, `prevent_audit_mutation()`
2. `002_auth_profiles_rbac.sql` — `profiles`, `master_admin_registry`, `administrator_permissions`, `admin_role_history`, `audit_logs`
3. `003_ngos_and_disasters.sql` — `ngos`, `ngo_verifications`, `disasters`, `disaster_regions`
4. `004_requests_and_ai.sql` — `assistance_requests`, `ai_model_logs`, `request_ai_analysis`, `request_assignments`, `request_status_history`, `image_attachments`
5. `005_volunteers_resources_centres.sql` — `volunteers`, `volunteer_skills`, `volunteer_availability`, `volunteer_assignments`, `warehouses`, `resources`, `resource_transactions`, `relief_centres`
6. `006_communications_notifications.sql` — `request_messages`, `notifications`, `notification_preferences`, `emergency_announcements`
7. `database/policies/001_rls_policies.sql` — Row Level Security across all 27 tables

## 2. Complete Table Inventory (27 Tables)

| # | Table | Purpose |
|---|---|---|
| 1 | `profiles` | Authenticated user profiles and authoritative `role` |
| 2 | `ngos` | Relief organizations and verification state |
| 3 | `ngo_verifications` | Historical verification reviews and document paths |
| 4 | `disasters` | Active and historical natural/human-made disaster events |
| 5 | `assistance_requests` | Citizen and anonymous emergency relief requests |
| 6 | `request_ai_analysis` | Structured Gemini classification, priority, duplicate candidates |
| 7 | `request_assignments` | Atomic NGO claim records (`UNIQUE(request_id) WHERE is_active`) |
| 8 | `volunteers` | Registered volunteer profiles and service areas |
| 9 | `volunteer_skills` | Normalized volunteer capabilities |
| 10 | `volunteer_availability` | Live availability status and schedule |
| 11 | `volunteer_assignments` | Task assignments linked to requests and NGOs |
| 12 | `resources` | Warehouse inventory with non-negative stock constraints |
| 13 | `resource_transactions` | Atomic stock ledger (`ADD`, `RESERVE`, `DISPATCH`, `DELIVER`) |
| 14 | `warehouses` | NGO storage locations with PostGIS coordinates |
| 15 | `relief_centres` | Shelters, medical/food/water centres, temporary camps |
| 16 | `request_messages` | Scoped communication between requester and assigned NGO |
| 17 | `notifications` | In-app alerts and operational updates |
| 18 | `notification_preferences` | Per-user channel preferences |
| 19 | `request_status_history` | Chronological request lifecycle log |
| 20 | `audit_logs` | Immutable security & privileged operation audit trail |
| 21 | `administrator_permissions` | Granular permissions for `ADMIN` accounts |
| 22 | `admin_role_history` | Immutable role promotion and revocation history |
| 23 | `master_admin_registry` | Singleton lock guaranteeing one `MASTER_ADMIN` |
| 24 | `disaster_regions` | PostGIS `MultiPolygon` disaster boundaries |
| 25 | `emergency_announcements` | Regional emergency broadcasts |
| 26 | `ai_model_logs` | Gemini API latency, version, and failure telemetry |
| 27 | `image_attachments` | Secure storage references & AI damage labels |

## 3. Critical Integrity Guarantees

- **Singleton Master Admin**: `master_admin_registry.singleton_guard` + `uq_master_admin_singleton` + `protect_master_admin_profile()` trigger prevent duplicate Master Admins or ordinary demotion/deletion.
- **Immutable Audits**: `prevent_audit_mutation()` blocks `UPDATE` and `DELETE` on `audit_logs` and `admin_role_history`.
- **Atomic Request Claiming**: Partial unique index `uq_active_request_assignment` prevents two NGOs from claiming the same active request concurrently.
- **Non-Negative Inventory**: `CHECK (available_quantity >= 0 AND reserved_quantity >= 0 AND dispatched_quantity >= 0)` on `resources`.
