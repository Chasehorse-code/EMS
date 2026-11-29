# Chasehorse Platform — System Design (EMS + TMS)

**Status:** Baseline v1 · 2026-11-29 · branch `ems+tms`
**Scope:** Website, Android app, Spring Boot API, Supabase Postgres, GPS tracking, driver handover, security, scale to 10,000+ concurrent users.

This document adapts the "ChaseHorse Complete System Design" brief to **the code that actually exists in this repository**. Where the brief and the code disagree, this document says which one wins and why. Every requirement is mapped to *Exists / Partial / Missing* so the team builds on working code instead of replacing it.

---

## 0. Read this first — security issues found in the live database

The Supabase security advisor for project `phxybimufcrsnxfepiuz` (checked 2026-11-29) reports problems that must be fixed **before any new feature work**. They are not theoretical.

| # | Severity | Finding | Why it matters |
|---|----------|---------|----------------|
| S1 | **Critical** | `decide_account`, `assign_task_to_worker`, `can_manage_employee`, `can_manage_task`, `can_manage_ticket`, `manager_covers_state` are `SECURITY DEFINER`, take the caller's identity as a **parameter** (`p_actor_id`) and are executable by `anon` via `/rest/v1/rpc/...`. | Anyone holding the public anon key (it ships inside the website bundle) can call `decide_account(p_actor_id => <an admin's UUID>, ...)` and approve, suspend or reject any account, or reassign tasks. The function trusts whatever actor id it is given. |
| S2 | High | `handle_new_auth_user`, `handle_auth_email_confirmed`, `rls_auto_enable` (trigger/maintenance functions) are callable over RPC by `anon` and `authenticated`. | Trigger functions should never be reachable as API endpoints. |
| S3 | Low (reviewed) | 7 `tms_v_*` views are `SECURITY DEFINER` views. | Reviewed: each view filters rows itself (`tms_is_staff()`, `tms_org()`, `auth.uid()`, `tms_trip_visible()`), and owner rights are needed so clients can see quotes on their loads. Kept as is; `anon` access revoked. The advisor will keep flagging them; that is accepted. Switching them to `security_invoker` would **break** client quotes, profiles and notifications. |
| S4 | Medium | `tms_notify`, `tms_notify_org`, `tms_notify_staff`, `tms_event` are callable by any signed-in user. | Any customer or driver can send arbitrary notifications to any user or org (phishing inside the app) or write fake trip events. These are internal helpers. |
| S5 | Medium | 9 functions have a mutable `search_path`. | Classic privilege-escalation vector for `SECURITY DEFINER` code. |
| S6 | Low | Leaked-password protection is off in Supabase Auth. | Users can register with passwords already in breach lists. |
| S7 | Design | EMS "one active task per worker" is enforced only in Java, not by a database constraint. | Two concurrent accepts from two devices can both succeed. |

### Fix for S1–S7 — **applied 2026-11-29** as `V17__security_hardening.sql`

Applied to the live project (Supabase migrations `v17_security_hardening`, `v17b_auth_trigger_grants`); the file in `db/migration` is the source of truth. It differs from the sketch below in two ways: views were **not** switched to `security_invoker` (see S3), and `supabase_auth_admin` keeps EXECUTE on the auth trigger functions. Verified after applying: `anon`/`authenticated` can no longer call the S1/S2/S4 functions; admin/ops/client/field still see the same TMS data; a client can still create a transport request (which notifies staff internally). S6 (leaked-password protection) and admin MFA are dashboard settings and remain to do.

Original sketch:

```sql
-- S1/S2: actor-as-parameter and trigger functions are backend-only.
REVOKE EXECUTE ON FUNCTION
  decide_account(uuid, uuid, varchar, text),
  assign_task_to_worker(uuid, uuid, uuid),
  can_manage_employee(uuid, uuid),
  can_manage_task(uuid, uuid),
  can_manage_ticket(uuid, uuid),
  manager_covers_state(uuid, varchar),
  handle_new_auth_user(),
  handle_auth_email_confirmed(),
  rls_auto_enable()
FROM PUBLIC, anon, authenticated;
-- The Spring API connects as a dedicated role; it keeps EXECUTE.

-- S4: internal helpers are not API endpoints.
REVOKE EXECUTE ON FUNCTION tms_notify(uuid, text, text), tms_notify_org(uuid, text, text),
  tms_notify_staff(text, text), tms_event(bigint, text) FROM PUBLIC, anon, authenticated;

-- S3: views obey the caller's RLS.
ALTER VIEW tms_v_profiles      SET (security_invoker = true);
ALTER VIEW tms_v_me            SET (security_invoker = true);
ALTER VIEW tms_v_trips_live    SET (security_invoker = true);
ALTER VIEW tms_v_quotes        SET (security_invoker = true);
ALTER VIEW tms_v_ewaybills     SET (security_invoker = true);
ALTER VIEW tms_v_contracts     SET (security_invoker = true);
ALTER VIEW tms_v_notifications SET (security_invoker = true);

-- S5: pin search_path.
ALTER FUNCTION update_updated_at_column() SET search_path = public;
-- ...repeat for the other 8 listed functions.

-- S7: database-enforced single active task.
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_task_per_worker
  ON tasks(assigned_to) WHERE status = 'IN_PROGRESS';
```

**Before applying:** (a) confirm no frontend code calls the revoked functions directly over RPC (`grep -r "rpc('decide_account" src apps`); (b) check `SELECT assigned_to, count(*) FROM tasks WHERE status='IN_PROGRESS' GROUP BY 1 HAVING count(*)>1` returns no rows; (c) after switching views to `security_invoker`, test every TMS screen as client, vendor, field and ops — a view that relied on definer rights will start returning fewer rows, which is the point, but the underlying table needs an RLS policy that allows the legitimate reads. S6 is a dashboard toggle (Auth → Password security).

**Standing rule from now on:** a database function that is callable from the browser or app must derive the caller from `auth.uid()`. It must never accept the caller's identity as an argument.

---

## 0.1 Implementation status (2026-11-29, branch `ems+tms`)

Migrations V17–V21 are applied to the live Supabase project. Backend: 119 tests pass (15 new for
these phases). Web: `tsc` and `vite build` pass. Mobile: `tsc` passes and the Android JS bundle
builds; the native APK has not been built or tried on a phone yet.

| Phase | Built | Where |
|---|---|---|
| 0 Security | Function lockdown, search_path, one in-progress task (DB), CORS preview pattern, web security headers, append-only audit | `V17`, `V20`, `SecurityConfig`, `vercel.json` |
| 1 Access | Per-user EMS/TMS switches with audited reason, checked on every request; `/me/access`; admin screen; sidebar hides switched-off modules | `platform/access`, `AdminModuleAccessPage` |
| 2 Devices | Ed25519 phone keys, signed requests (replay + clock guard), first phone auto-approved, later phones approved by admin / in-zone manager / driver's transporter, one approved phone per user | `platform/devices`, `DevicesPage`, `apps/mobile/src/platform/deviceKey.ts` |
| 3 EMS GPS | Work sessions ("Go available"), signed batch upload, dedupe, mock/accuracy/jump flags, partitioned history, `location_latest` + PostGIS, Live/Stale/Offline, interruption alerts, live view | `platform/location`, `LiveLocationsPage`, mobile `tracking.ts` |
| 4 TMS drivers | DRIVER sign-up, transporter-confirmed link, driver trips, app pings share trip logic with the web driver link | `tmsapp/DriverService`, mobile `screens/driver` |
| 5 Handover | Request / approve / OTP verify / cancel / resend, configurable approvers, one active driver + one open handover per trip, immutable history | `tmsapp/HandoverService`, `DriverHandoversPage` |
| 6 Ops | Retention policies + nightly partition maintenance and GPS purge (legal hold), env config, k6 scripts | `platform/retention`, `AdminRetentionPage`, `loadtest/` |

**Still needed before production** (cannot be finished from code alone):
1. SMS: choose the provider, register the DLT template, set `SMS_PROVIDER`, `MSG91_*`, `OTP_SECRET`. Until then handovers are refused with a clear message.
2. Build the APK (EAS dev/production build) and test background tracking on the target phones (Xiaomi/Realme/Samsung battery savers); add a native Kotlin service only if Expo's is killed.
3. Staging environment: separate Supabase project and API; run `loadtest/` there and record results against §10.3.
4. Supabase dashboard: leaked-password protection on, MFA for admins (then require `aal2` in the API for admin endpoints).
5. Switch the API to the Supabase pooler (port 6543) and size `DB_POOL_SIZE` per instance.
6. Monitoring and alerts (§12) and a PITR restore drill.
7. Not changed by design: EMS task discovery still works for web-only workers without a work session (going available in the app is optional, not required).

---

## 1. What exists today

| Layer | In the repo | Notes |
|-------|-------------|-------|
| Website | React 18 + Vite + TS, `chasehorse/src` | EMS portals + TMS screens under `src/pages/tms`, public marketing site under `src/website`. Hosted on Vercel. |
| Mobile | Expo 52 / React Native 0.76, `chasehorse/apps/mobile` | Admin, manager, employee, customer, verifier screens. Tokens in `expo-secure-store` (good). Uses `expo-location`, foreground only. No driver mode, no background tracking, no device registration. |
| API | Spring Boot 3.4.5, Java 21, `backend/erp-api` | Stateless JWT resource server (Supabase issuer, JWKS verified). Roles loaded from DB per request (`RoleAuthorization`), ACTIVE status required. Zone scoping in `AreaScopeService` returns 404 for foreign-zone data. Audit log, email outbox, rate-limited public enquiry forms. |
| Database | Supabase Postgres, Flyway `V1`–`V14` | EMS tables (`tasks`, `task_assignments`, `task_evidence`, `task_approvals`, `wallet_ledger`, `audit_events`, `manager_areas`, `states`…). TMS rebuilt as `tms_*` tables, read-only RLS, writes via `tms_*` functions. |
| Auth | Supabase Auth | One identity for EMS and TMS already. TMS role is *derived* from EMS role (`ADMIN→admin`, `OPERATIONS/MANAGER→ops`, `CUSTOMER+org→client`, `VENDOR+org→vendor`, `FIELD_WORKER→field`). |

Two different write paths exist and must stay clearly separated:

- **EMS writes go through Spring** (browser → API → Postgres).
- **TMS writes go through Postgres functions** called directly from the browser via PostgREST (`src/api/tmsSupabase.ts`).

Both are acceptable. What is *not* acceptable is a function in the second path that trusts arguments for identity (S1).

---

## 2. Target architecture

```mermaid
flowchart LR
  subgraph Clients
    W[Website<br/>React · Vercel]
    A[Android app<br/>Expo + native location module]
  end
  subgraph Edge
    CF[Cloudflare / Vercel edge<br/>TLS · WAF · rate limits]
  end
  subgraph App["Spring Boot API (N stateless instances)"]
    AUTH[JWT + device check]
    EMS[EMS module]
    TMS[TMS module]
    LOC[Location ingest]
    NOTIF[Notifications / outbox]
  end
  subgraph Data
    PG[(Supabase Postgres<br/>+ PostGIS)]
    ST[(Supabase Storage<br/>private buckets)]
    SB[Supabase Auth]
  end
  W --> CF --> AUTH
  A --> CF
  AUTH --> EMS & TMS & LOC
  EMS & TMS & LOC --> PG
  W -. "TMS reads / RPC (RLS)" .-> PG
  W & A -. login .-> SB
  W & A -. signed URLs .-> ST
  NOTIF --> FCM[FCM push] & SMTP[Zoho SMTP] & SMS[SMS OTP provider]
```

### Decisions that differ from the brief

| Brief says | This design says | Reason |
|------------|------------------|--------|
| Redis + SQS/Kafka from the start | **Not in phase 1.** Postgres + a `location_latest` table + the existing outbox pattern. Add Redis only when measured load needs it. | 10,000 tracked devices at one ping per 5 min is **~33 writes/s** — a small Postgres load. A queue adds cost, ops work and new failure modes with no benefit at this volume. The outbox already gives reliable async email. |
| AWS ECS/Fargate for the API | Keep current Railway/Render Docker deploy for now; the API is already stateless and horizontally scalable. Move to AWS when the team needs VPC/private networking. | Avoids a migration that delivers no user-visible value. |
| React Native + Kotlin modules | **Expo (dev build) + one small Kotlin foreground-service module** for background location. | The app is already Expo; `expo-location` background mode with a foreground service covers most of it. Write native code only for the parts Expo cannot do. |
| New tables `users`, `roles`, `permissions`, `organizations` | **Extend the existing tables** (`app_profiles`, `app_role_assignments`, `manager_areas`, `tms_organizations`). | Replacing the identity tables would break every working screen. The brief itself says "do not introduce duplicate users". |
| UUID primary keys everywhere | EMS keeps UUIDs; TMS keeps `bigint` identity keys with `TRP-` refs. New tables use UUIDs. | Changing TMS keys is a rewrite for no security gain; IDs are never trusted for authorization anyway. |

---

## 3. Identity, access and modules

### 3.1 One login, per-module access

Add one table; keep `app_role_assignments` as the role source.

```sql
CREATE TABLE user_module_access (
  user_id    uuid NOT NULL REFERENCES app_profiles(id),
  module     text NOT NULL CHECK (module IN ('EMS','TMS')),
  role       text NOT NULL,          -- EMS: ADMIN, MANAGER, OPERATIONS, FIELD_WORKER, CUSTOMER, VENDOR
                                     -- TMS: admin, ops, vendor, client, driver, field
  enabled    boolean NOT NULL DEFAULT true,
  org_id     uuid REFERENCES tms_organizations(id),
  granted_by uuid NOT NULL REFERENCES app_profiles(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, module)
);
```

- Backfill it from today's derivation rules so nothing changes for existing users.
- `tms_role()` then reads this table instead of deriving; `RoleAuthorization.hasAny` checks `enabled` for the module of the endpoint.
- Every change writes `audit_events` with old value, new value, actor and a **mandatory reason**.
- Revocation takes effect on the **next request** (roles are read from the DB per request — keep it that way; never put roles in the JWT).

### 3.2 Authorization order (every protected request)

```
JWT valid (signature, issuer, expiry)
 → account ACTIVE
 → device approved (mobile-only endpoints)
 → module enabled for user
 → role allows action
 → zone / org / assignment covers the record   (else 404, not 403)
 → business state allows transition
 → transaction + audit row in the same transaction
```

The first five checks are one cached lookup per request (Caffeine, 30 s TTL, evicted on access change) so they do not cost five queries.

### 3.3 Zones (ABAC)

Already implemented as `manager_areas` + `AreaScopeService` (managers can narrow but never widen their scope; foreign-zone records return 404). Keep it. Extend the same rule to TMS: an ops user with zones sees trips whose origin **or** destination city is in those zones; admins see all.

### 3.4 Sessions

Already decided in `DECISIONS.md` §4 and kept: web idle timeout 30 min with warning at 29; mobile 24 h, tokens in Keystore via `expo-secure-store`. Add: Supabase access token TTL 15 min with refresh rotation and reuse detection; "sign out all devices" for admins on any user.

### 3.5 Admin MFA

Turn on Supabase TOTP MFA and **require AAL2** for ADMIN and OPERATIONS endpoints (check `aal` claim in the JWT in Spring). Admins can change anyone's access, so they are the highest-value account to steal.

---

## 4. Devices

Mobile users who share location or take evidence photos must use an approved device.

```sql
CREATE TABLE devices (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES app_profiles(id),
  public_key     text NOT NULL,                 -- generated in Android Keystore, never leaves the phone
  model          text, os_version text, app_version text,
  status         text NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING','APPROVED','REVOKED','REJECTED')),
  decided_by     uuid REFERENCES app_profiles(id),
  decided_reason text,
  last_seen_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_one_approved_device ON devices(user_id) WHERE status = 'APPROVED';
```

Flow:
1. First login on a phone → app creates a Keystore key pair → `POST /api/v1/devices` with the public key.
2. First device for a brand-new account is auto-approved together with account approval; any later device is `PENDING`.
3. Manager (in the user's zone) or admin approves with a reason. Approving a new device revokes the old one in the same transaction (the unique index guarantees one).
4. Location, evidence-upload and handover endpoints require header `X-Device-Id` plus a signature over `method|path|timestamp|body-sha256` with the device key. Requests older than 2 minutes are rejected (replay protection).

Why a signature and not just a device id: a device id is a string anyone can copy. A key in hardware-backed Keystore cannot be copied to another phone, so a stolen password alone cannot impersonate a field worker's location.

**Usability:** a pending-device screen that says who can approve it and shows the request status, plus a push notification to the approver. Approval should take one tap from the manager's mobile app.

---

## 5. EMS

### 5.1 Requirement map

| Requirement | Status | Where / what to do |
|-------------|--------|--------------------|
| 100 km task discovery | **Exists** | `TaskRadiusSettings` (`WORKER_TASK_RADIUS_KM=100`), Haversine in SQL (`GeoDistance`). Move to PostGIS when task count passes ~50k open tasks. |
| Atomic accept | **Exists** | Conditional `UPDATE ... WHERE status='OPEN'` in `TaskService.acceptTask`. |
| One active task per worker | **Partial** | Add `uq_one_active_task_per_worker` (S7). Map unique-violation to HTTP 409 "Finish or submit your current task first". |
| Available / offline state | **Missing** | Add `work_sessions` (§7) — "Available" = an open EMS work session with a fresh location. |
| Location freshness required to see tasks | **Missing** | Discovery uses the worker's `location_latest` only if `fresh`; otherwise falls back to zone and shows a banner. |
| Cancellation with reason | **Exists** (worker drop, manager reassign) | Ensure cancel also records previous status and "needs reassignment" in `task_assignments`. |
| Geofenced evidence | **Exists** | 200 m default, server-side Haversine, watermark (`DECISIONS.md` §5). |
| Two-stage review + wallet credit | **Exists** | Different reviewer per stage, ₹10,000 cap, credit in same transaction. Add idempotency key on `wallet_ledger(reference_type, reference_id)` unique. |

### 5.2 Task states (current, kept)

```
OPEN → ASSIGNED (offered) → IN_PROGRESS → SUBMITTED → IN_REVIEW → APPROVED
                                 │              │          └→ REJECTED
                                 └→ OPEN (dropped, with reason)   └→ IN_PROGRESS (rework)
any non-final → CANCELLED (with reason)
```

`SUBMITTED` frees the worker's active slot immediately (the unique index only covers `IN_PROGRESS`), which is the brief's "can discover another task after submission" rule.

### 5.3 Location interruption during an active task

If the worker's location goes `stale` or `offline` while a task is `IN_PROGRESS`: record an `task_events` row, notify the worker and their manager, keep all evidence, and block **only** GPS-verified actions (evidence capture, submit). Everything else (chat, checklist drafting, cancel with reason) keeps working. The worker is never stuck: they can restore location or request a manager exception, which is audited.

---

## 6. TMS

### 6.1 Requirement map

| Requirement | Status | Where / what to do |
|-------------|--------|--------------------|
| Requests, loads, bids, award, trips | **Exists** | `tms_requests`, `tms_loads`, `tms_bids`, `tms_trips`, functions in `V14`. |
| Vehicle + driver assignment | **Partial** | `tms_assign_vehicle` stores name/phone on the trip. Drivers are not app users yet. |
| Live tracking | **Partial** | `tms_driver_ping(p_token, ...)` — token link, 20 s rate limit, India bounds. No device binding, no offline batch. |
| POD | **Exists** | `tms_driver_add_pod`, `tms_verify_pod`, private bucket `tms-documents`. |
| Invoices / payables | **Exists** | `tms_invoices`, `tms_payables`. |
| Driver as app user (TMS mode in APK) | **Missing** | §6.2 |
| Driver handover with OTP | **Missing** | §6.3 |
| Configurable assignment authority | **Missing** | `tms_settings` keys `driver_assign_roles`, `handover_approve_roles` (array of `admin`/`ops`/`vendor`). |

### 6.2 Drivers become real users

- `tms_drivers.user_id uuid UNIQUE REFERENCES app_profiles(id)` (nullable during migration).
- A vendor adds a driver by mobile number; the driver signs in to the app with phone OTP (Supabase phone auth) and lands in TMS mode.
- The existing **token link** (`p_token`) stays as a fallback for drivers without the app, but: tokens expire when the trip ends, are single-trip, are stored hashed, and are rate-limited per token. Pings via token are marked `source='web'` and shown as lower-trust on the dashboard.

### 6.3 Driver assignments and handover

```sql
CREATE TABLE tms_trip_drivers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     bigint NOT NULL REFERENCES tms_trips(id),
  driver_id   uuid   NOT NULL REFERENCES tms_drivers(id),
  active      boolean NOT NULL DEFAULT true,
  started_at  timestamptz NOT NULL DEFAULT now(),
  ended_at    timestamptz,
  handover_id uuid
);
CREATE UNIQUE INDEX uq_one_active_driver_per_trip ON tms_trip_drivers(trip_id) WHERE active;

CREATE TABLE tms_handovers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          bigint NOT NULL REFERENCES tms_trips(id),
  from_driver_id   uuid REFERENCES tms_drivers(id),     -- null when a manager reassigns an unreachable driver
  to_driver_id     uuid NOT NULL REFERENCES tms_drivers(id),
  requested_by     uuid NOT NULL REFERENCES app_profiles(id),
  approved_by      uuid REFERENCES app_profiles(id),
  otp_hash         text,                                 -- HMAC-SHA256, never the code
  otp_expires_at   timestamptz,
  otp_attempts     int NOT NULL DEFAULT 0,
  lat double precision, lon double precision, device_id uuid REFERENCES devices(id),
  status           text NOT NULL DEFAULT 'REQUESTED'
                   CHECK (status IN ('REQUESTED','APPROVED','COMPLETED','REJECTED','EXPIRED')),
  reason           text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  completed_at     timestamptz
);
CREATE UNIQUE INDEX uq_one_open_handover ON tms_handovers(trip_id) WHERE status IN ('REQUESTED','APPROVED');
```

Flow (all in the Spring API, not browser RPC, because it sends SMS and touches devices):

```mermaid
sequenceDiagram
  participant D1 as Current driver (app)
  participant API
  participant AP as Approver (vendor/ops)
  participant D2 as Incoming driver (app)
  D1->>API: POST /tms/handovers {trip, incoming mobile}
  API->>API: incoming driver belongs to trip vendor, active, licence valid
  API->>AP: push "Approve handover TRP-1052?"
  AP->>API: approve (reason)
  API->>D2: SMS OTP (6 digits, 5 min, 5 attempts)
  D2->>API: POST /tms/handovers/{id}/verify {otp} (signed by D2's device)
  API->>API: one transaction: end D1 row, insert D2 row (active), handover COMPLETED, trip event
  API-->>D1: tracking stops on D1
  API-->>D2: tracking starts on D2 (same trip, same truck)
```

Rules: unlimited sequential handovers; the partial unique indexes make "two active drivers" and "two open handovers" impossible even under races; handover rows are never updated after `COMPLETED` (enforced by a trigger that rejects updates to completed rows). If the current driver is unreachable, an approver starts the handover with `from_driver_id` = current and a mandatory reason.

### 6.4 Trip states

Keep the current `awaiting_vehicle → scheduled → in_transit → arrived → delivered` (+ `cancelled`), and add `pod_submitted`, `pod_verified`, `settled`, `closed` as later statuses. Handover is **an event, not a trip status** — the trip stays `in_transit` while drivers change, so dashboards and ETAs don't flicker.

---

## 7. Location tracking

### 7.1 Who is tracked, when

| User | Tracked only while | Started by |
|------|--------------------|-----------|
| EMS field worker | EMS work session open ("I'm available") | Worker taps *Go available* |
| TMS driver | Assigned to an active trip or on a scheduled shift | Trip start / shift start |
| Manager | Explicit field-duty session | Manager |
| Customer, vendor, admin | Never | — |

Tracking is always visible: Android foreground-service notification "Chasehorse is sharing your location for TRP-1052" with a *Stop* action. Stopping ends the work session and the server is told. The app never tries to defeat force-stop, permission revocation or uninstall.

### 7.2 Data model

```sql
CREATE TABLE work_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_profiles(id),
  device_id uuid NOT NULL REFERENCES devices(id),
  module text NOT NULL CHECK (module IN ('EMS','TMS')),
  trip_id bigint REFERENCES tms_trips(id),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz, end_reason text
);
CREATE UNIQUE INDEX uq_one_open_session ON work_sessions(user_id) WHERE ended_at IS NULL;

-- History: append-only, monthly partitions, PostGIS point.
CREATE TABLE location_points (
  session_id uuid NOT NULL,
  device_id  uuid NOT NULL,
  seq        bigint NOT NULL,            -- per-device counter from the app → dedupe key
  geom       geography(Point,4326) NOT NULL,
  accuracy_m real, speed_kmh real, battery_pct smallint,
  recorded_at timestamptz NOT NULL,      -- phone clock
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, seq, recorded_at)
) PARTITION BY RANGE (recorded_at);

-- Latest: one row per user, updated in place; what dashboards and discovery read.
CREATE TABLE location_latest (
  user_id uuid PRIMARY KEY REFERENCES app_profiles(id),
  session_id uuid, trip_id bigint,
  geom geography(Point,4326) NOT NULL, accuracy_m real,
  recorded_at timestamptz NOT NULL, received_at timestamptz NOT NULL
);
CREATE INDEX ix_location_latest_geom ON location_latest USING gist(geom);
```

TMS `tms_locations` / `tms_trips.last_*` stay as the trip-facing view and are filled from the same ingest so existing screens keep working.

### 7.3 Ingest API

`POST /api/v1/location/batch` (device-signed), body: up to 500 points `{seq, lat, lon, acc, speed, battery, recorded_at}`.

Server checks per point: session open and owned by this device; `seq` not seen (primary key → `ON CONFLICT DO NOTHING`, so resyncs are safe); `recorded_at` not in the future (+2 min skew) and not older than the session; accuracy ≤ 100 m for freshness purposes (worse points are stored but flagged); speed between consecutive points ≤ 200 km/h (else flagged as a probable mock/jump); Android `isFromMockProvider` flag sent by the app → flagged. One multi-row `INSERT` per batch, then one `UPDATE location_latest` with the newest point. Response returns the highest accepted `seq` so the app can delete its local queue up to there.

### 7.4 Freshness (shown everywhere a position is shown)

| State | Rule (TMS 5-min cadence; EMS configurable) | UI |
|-------|------|----|
| Fresh | last point ≤ 10 min old | solid marker, "2 min ago" |
| Stale | 10–30 min | hollow marker, amber "Last seen 18 min ago" |
| Offline | > 30 min, or session ended, or device heartbeat stopped | grey, "Offline since 14:05" |
| Unknown | no point ever in this session | no marker, "Waiting for first location" |

A stale coordinate is never drawn as a live position. Thresholds live in `tms_settings` / a platform settings table so admins can tune them.

### 7.5 Mobile side

- Expo dev build with `expo-location` + `expo-task-manager` background updates, `foregroundService` enabled; a small Kotlin module only if testing on target phones (Xiaomi/Realme/Samsung) shows Expo's service being killed.
- Interval: 5 min for TMS, `distanceInterval` 200 m so a moving truck still reports on turns.
- Offline queue: SQLite (`expo-sqlite`) encrypted with SQLCipher key from Keystore; capped at 7 days / 5,000 points (oldest dropped first, with a counter sent on next sync so the loss is visible, never silent).
- Permission UX: explain *before* the OS prompt, request foreground first, background ("Allow all the time") only when the user starts a session that needs it, and deep-link to settings with plain instructions if denied. Show a battery-optimisation guide per manufacturer.

### 7.6 Retention

`retention_policies(module, record_type, retention_days, legal_hold, updated_by, updated_at)` with separate rows for raw GPS, route summaries, evidence, handovers, financial records, audit logs. A nightly job drops whole monthly partitions of `location_points` past retention (cheap, no row-by-row deletes) after writing an audit row. Financial and audit records default to 8 years (Indian GST/Companies Act record-keeping); raw GPS default 180 days. Defaults are suggestions — confirm with legal.

---

## 8. Data protection

| Area | Control |
|------|---------|
| Transport | HTTPS only, HSTS on website and API; mobile rejects cleartext (`usesCleartextTraffic=false`). |
| Secrets | Only the Supabase **anon/publishable** key ships to clients. Service-role key, DB password, SMTP and SMS credentials live in the host's secret store. Rotate the DB password used by local dev (memory notes repeated local restarts). |
| DB roles | Spring connects as `chasehorse_api` (not `postgres`), with only the grants it needs. Migrations run as a separate `chasehorse_migrator` role in CI. |
| RLS | Every table has RLS on. EMS tables currently have **no policies** (so the browser can't read them — correct, since EMS reads go through Spring). Keep it that way and add a CI check that fails if a new table lacks RLS. TMS tables: read policies only; writes via functions. |
| Files | Private buckets; uploads via short-lived signed upload URLs issued by the API after checking task/trip ownership; downloads via 5-min signed URLs. Strip EXIF except the fields we stamp; virus-scan PDFs. Max 10 MB images / 20 MB PDFs. |
| OTPs | 6 digits, HMAC-hashed at rest, 5-min expiry, 5 attempts, 3 sends per number per 15 min, same response whether or not the number exists. Already done this way for enquiry OTPs — reuse `EmailVerificationService` patterns. |
| Rate limits | Per-IP at the edge for public endpoints; per-user token bucket in Spring for authenticated ones (e.g. 120 req/min, location batch 12/min/device). Return 429 with `Retry-After`. |
| Money | `wallet_ledger` and payables are append-only; unique `(reference_type, reference_id, entry_type)` makes double credit impossible; all money changes need two different people (already true for task rewards). |
| Audit | `audit_events` append-only: revoke `UPDATE`/`DELETE` from every role except the retention job; include actor, IP, device, before/after JSON. |
| Headers (web) | Add to `vercel.json`: `Content-Security-Policy` (self + Supabase + maps), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), geolocation=(self)`. |
| CORS | Current config allows any `https://*.vercel.app` origin with credentials — that is **every** Vercel site on the internet. Restrict to `https://chasehorse-*.vercel.app` (your project's preview prefix) and production domains. |
| Personal data | Phone/address visible only to admin + the worker's zone manager (`DECISIONS.md` decision d). Logs never contain tokens, OTPs or full phone numbers (mask to last 4). Users can export and request deletion (DPDP Act 2023), subject to financial retention. |
| Dependencies | Dependabot/Renovate for npm and Maven; `npm audit` and OWASP dependency-check in CI; signed release builds of the APK, Play App Signing. |

---

## 9. Usability principles

Security that people work around is not security. These rules apply to every screen:

1. **One login, one app, right home.** After login the user lands on the module and role they use most; a module switcher appears only if they have both EMS and TMS.
2. **Every block explains itself.** Never "403". Say what is wrong and what to do: *"Your new phone is waiting for approval from Ravi (AP manager). We've notified them."*
3. **Show state, not guesses.** Location freshness badges, task/trip timelines, who approved what and when.
4. **Offline is normal.** Field and driver screens work offline; queued actions show a "will send when online" chip; nothing is lost silently.
5. **Fewest taps for the field.** Accept task, go available, start trip, hand over: one primary button each, large touch targets, works with gloves and in sunlight (high-contrast theme already exists).
6. **Language.** English + Hindi + Telugu strings for mobile field/driver screens first (largest user base in AP/TG).
7. **Reasons are short and pre-filled.** Mandatory reasons (cancel, reject, reassign) offer common choices plus free text.
8. **Approvals come to the approver.** Push notification with Approve/Reject on the notification itself for device changes and handovers.
9. **Accessibility.** WCAG 2.1 AA on web (labels, focus order, contrast), TalkBack labels on mobile.

---

## 10. Scale to 10,000+ concurrent users

### 10.1 What the load actually is

| Source | Rate |
|--------|------|
| 10,000 tracked devices × 1 batch / 5 min | ~33 req/s, ~33 rows/s |
| Burst: 2,000 devices reconnect at once with 1 h backlog | 2,000 batches × 12 points = 24k rows in ~1 min |
| 10,000 web/mobile users, ~1 request / 10 s each | ~1,000 req/s mostly cached reads |

This fits a single well-sized Postgres (Supabase Large/XL) with a pooler and 2–4 API instances. It does **not** need Kafka.

### 10.2 What must change to get there

| Bottleneck today | Change |
|------------------|--------|
| Hikari pool `maximum-pool-size: 3` per instance | Connect through **Supavisor transaction mode (port 6543)**; pool 10–20 per instance; set `prepareThreshold=0` for the pooler. |
| Connections leaked on local restarts (known issue) | Graceful shutdown already on; ensure Hikari closes on `SIGTERM` and set `idle_session_timeout` for the API role. |
| Role + zone lookups on every request | Per-request cache of `(user → roles, modules, zones, device status)` with 30 s TTL. |
| Dashboard polling | Supabase Realtime (or SSE from Spring) on `location_latest` filtered by zone; send only changed markers; cluster markers on the map. |
| Distance in SQL by Haversine over all rows | PostGIS `ST_DWithin` on `location_latest` / tasks with GiST indexes. |
| Reports on the primary | Materialized views refreshed every 5–15 min; read replica when reports start to hurt p95. |

**Add Redis when**: location_latest updates exceed ~500/s, or p95 of the dashboard query exceeds 300 ms after indexing. **Add a queue when**: notification or ingest work makes API p99 exceed SLO. Measure first.

### 10.3 Targets and load test

- API p95 < 300 ms, p99 < 1 s at 1,000 req/s; error rate < 0.1 %.
- Location batch p95 < 500 ms; 24k-row reconnect burst absorbed in < 2 min with zero lost points (verified by `seq` gaps).
- k6 scripts in `chasehorse/loadtest/`, run against staging with production-sized data before each major release.

---

## 11. API surface (additions)

Existing `/api/v1/*` EMS endpoints stay. New:

| Method & path | Purpose | Auth |
|---------------|---------|------|
| `GET /api/v1/me/access` | modules, roles, zones, device status for the UI | JWT |
| `PUT /api/v1/admin/users/{id}/modules/{module}` | grant/revoke module + role (reason required) | ADMIN + AAL2 |
| `POST /api/v1/devices` · `GET /api/v1/devices/pending` · `POST /api/v1/devices/{id}/decision` | device registration & approval | JWT / MANAGER, ADMIN |
| `POST /api/v1/sessions` · `DELETE /api/v1/sessions/current` | go available / stop sharing | JWT + device |
| `POST /api/v1/location/batch` | GPS ingest | JWT + device signature |
| `GET /api/v1/location/live?zone=` | latest positions with freshness | MANAGER, OPERATIONS, ADMIN (zone-scoped) |
| `POST /api/v1/tms/handovers` · `/{id}/approve` · `/{id}/verify` | driver handover | driver + device / approver roles |
| `PUT /api/v1/admin/retention/{module}/{type}` | retention policy | ADMIN + AAL2 |

All mutating endpoints accept an `Idempotency-Key` header; the API stores `(user, key) → response` for 24 h.

---

## 12. Environments and delivery

- **dev** (local, H2/Supabase branch) → **staging** (separate Supabase project, `staging` API, Vercel preview) → **production**. Never point dev at the production database.
- CI on every PR: `tsc --noEmit`, `vite build`, `mvn verify` (unit + integration on Testcontainers Postgres), Flyway validate, Supabase advisor check (fail on new ERROR/WARN security lints), npm/Maven vulnerability scan.
- Migrations applied by CI only, forward-only, backward-compatible (expand → migrate → contract).
- APK: EAS build, Play internal → closed → production tracks; forced-update screen driven by `/api/v1/health` `minAppVersion`.
- Backups: Supabase PITR enabled; quarterly restore drill into staging with a written result.
- Monitoring: Spring Actuator + OpenTelemetry → Grafana Cloud or CloudWatch; alerts on 5xx rate, p95, DB connections > 80 %, ingest lag, outbox backlog, failed logins spike.

---

## 13. Phased plan

| Phase | Content | Exit criteria |
|-------|---------|---------------|
| **0 — Security hardening (now, ~1 week)** | §0 fixes S1–S7, CORS tightening, security headers, leaked-password protection, admin MFA. | Supabase advisor shows 0 ERROR and 0 WARN security lints; concurrency test proves one active task per worker. |
| **1 — Access foundation** | `user_module_access`, `/me/access`, admin module screen with reasons, request-level access cache, audit before/after. | Revoking a module blocks the next request on web and app. |
| **2 — Devices + work sessions** | Device keys, approval flow, signed requests, sessions, go-available. | Unapproved device cannot post location or evidence. |
| **3 — EMS GPS** | Background tracking, offline queue, `location_latest`, freshness UI, discovery from fresh location, interruption handling. | Airplane-mode 1 h test: no lost points, no duplicates. |
| **4 — TMS drivers in the app** | Driver accounts, TMS mode, trip start, ingest into `tms_locations`, token-link hardening. | Driver app replaces token link for ≥ 1 vendor pilot. |
| **5 — Handover** | Tables, OTP via SMS provider, approvals, history UI. | 100 parallel handover attempts → exactly one active driver. |
| **6 — Scale & ops** | Pooler, PostGIS, partitions, retention job, realtime dashboard, k6, monitoring, restore drill. | §10.3 targets met on staging. |

## 14. Production acceptance tests

| Test | Pass when |
|------|-----------|
| Anonymous RPC to every `public` function | Only the intended public functions respond; all others 401/404. |
| Cross-zone and cross-org reads (API and PostgREST) | 404 / empty for every resource type. |
| Module revoked mid-session | Next request denied on web and app. |
| 50 parallel accepts of one task; one worker accepting 2 tasks in parallel | Exactly one success each. |
| 100 parallel handovers on one trip | Exactly one active driver; others rejected. |
| Duplicate wallet credit / payment request | Single ledger entry. |
| Offline 1 h then resync, resync twice | All points stored once. |
| Mock-location app on a test phone | Points flagged; evidence submission blocked. |
| Force-stop / permission revoke / phone off | Dashboard shows Stale → Offline at the configured thresholds; manager notified. |
| Restore from PITR into staging | Succeeds; documented time. |
| 10k-user k6 run with reconnect burst | §10.3 targets met. |

---

## 15. Decisions still needed from the business

1. SMS provider for driver OTP (MSG91 / Twilio / Gupshup) and DLT template registration.
2. Default GPS retention period and legal sign-off on financial/audit retention.
3. Whether vendors may approve handovers without ops in the loop (default: vendor **or** ops, configurable).
4. Whether an EMS worker may keep one *offered* (`ASSIGNED`) task while another is `IN_PROGRESS` (current behaviour: yes).
5. Languages for the first mobile release.
