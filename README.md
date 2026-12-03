# Chasehorse EMS + TMS

One platform for Chasehorse Logistics: field-workforce management (EMS), transport management (TMS),
the public website, and the Chasehorse Loc driver app.

## Architecture

| Part | Technology | Hosted on |
|------|------------|-----------|
| Website + portals | React 18, TypeScript, Vite | Vercel (deploys from `main`) |
| Backend API | Spring Boot 3.4, Java 21 | Render |
| Database, auth, files | PostgreSQL with RLS, Supabase Auth, Supabase Storage | Supabase (`Chasehorse_db`, Mumbai) |
| Driver app (Chasehorse Loc) | React Native, Expo 52 (Android APK) | Built with EAS |
| Field app | React Native, Expo 52 | Built with EAS |

## Project structure

```
chasehorse/
├── src/                     # Website, portals and TMS screens (React)
│   ├── pages/tms/           # TMS pages (requests, procurement, shipments, PODs, …)
│   ├── context/TmsContext.tsx
│   ├── config/access.ts     # Roles, menus and which portal each account opens
│   └── website/             # Public marketing website
├── backend/erp-api/         # Spring Boot REST API (/api/v1/*)
│   └── src/main/resources/db/migration/   # Versioned SQL migrations (V1 … V38+)
├── apps/loc/                # Chasehorse Loc driver app
├── apps/mobile/             # Field-worker mobile app
├── packages/                # Shared API client, design tokens, domain types
└── docs/                    # API contract, system design, setup notes
```

## Accounts and portals

Each account opens only its own portal:

| Account type | Opens |
|--------------|-------|
| Admin, Manager, Operations | `/overview` (full TMS + EMS) |
| Enquiry manager | `/enquiries` |
| Customer | `/customer/dashboard` |
| Partner / transporter | `/partner/dashboard` |
| Field worker, Employee | `/employee/dashboard` |
| Driver | `/driver/dashboard` |

## TMS workflow

1. **Requirement**: a customer (or admin) posts a freight or raw-material requirement.
2. **Approval**: admin / operations approve it and choose a bidding window (2–48 h). It becomes a load
   and every matching transporter is notified.
3. **Quotes**: transporters quote their all-inclusive price. Admin sees the vendor price and the
   client price (with the service fee); the customer sees only the client price.
4. **Selection**: the customer selects a transporter (or admin awards it). The load is confirmed, a
   trip is created, the transporter is told "You won", and admin is notified.
5. **Truck & driver**: the transporter enters the vehicle number, driver name and mobile. This creates
   the driver's tracking link (copy or WhatsApp).
6. **Tracking**: the driver opens the link in Chasehorse Loc, verifies with the last 4 digits of their
   mobile number and starts the trip. Admin and the customer see live location and progress.
7. **Delivery & POD**: the Finish button unlocks only near the delivery location (`pod_radius_km`,
   default 30 km). The driver uploads the POD photo and submits.
8. **Close & billing**: admin verifies the POD; the trip closes, the customer invoice and the
   transporter payable are raised.

Changing the driver mid-trip cancels the old driver's link; the new driver must verify again.

## Local development

Prerequisites: Node.js 20+, Java 21, Maven 3.9+ (there is no Maven wrapper; use `mvn`).

### Website and portals
```bash
cd chasehorse
cp .env.example .env.local      # add the Supabase URL and anon key
npm install
npm run dev                     # http://localhost:5173
npx tsc --noEmit -p .           # type-check
```

### Backend API
```bash
cd chasehorse/backend/erp-api
cp .env.example .env            # database, mail and other settings
mvn spring-boot:run             # http://localhost:8080
mvn -B -q test                  # tests run on H2 (src/main/resources/schema.sql)
```
The API allows `http://localhost:5173` by default, so run the website on that port.

### Chasehorse Loc (driver app)
```bash
cd chasehorse/apps/loc
npm install
npm run typecheck
npm test
npx eas-cli build --platform android --profile production   # builds the APK
```
After a new build, record it in the `app_releases` table (version, version code, minimum version code,
APK link). The app's update check and the website's download button both read it.

## Database migrations

Migrations live in `chasehorse/backend/erp-api/src/main/resources/db/migration`. Flyway is disabled
on Render; migrations are applied to Supabase directly. Before adding one, fetch and check the
highest `V` number on `main` and `ems+tms`, because two people add migrations.

## Deployment

- **Website**: push to `main`; Vercel builds `chasehorse` (`npm run build`, output `dist`).
- **API**: Render, using `chasehorse/backend/erp-api/render.yaml`. Use a plan with at least 2 GB RAM
  (the free plan sleeps and is too small for Spring Boot) and set `DB_POOL_SIZE` (e.g. 10).
- **Database**: Supabase. Use the Pro plan in production (no pausing, daily backups).

Environment variable templates:
- Website: [`chasehorse/.env.production.example`](chasehorse/.env.production.example)
- API: [`chasehorse/backend/erp-api/.env.production.example`](chasehorse/backend/erp-api/.env.production.example)

> **Security**: never commit real secrets (`.env` files, keys, keystores). Put API secrets only in
> Render's environment settings.

## Branches

- `main`: production; Vercel deploys it.
- `ems+tms`: working branch for EMS and TMS changes, merged into `main`.

## More documentation

- [System design](chasehorse/docs/SYSTEM_DESIGN.md)
- [API contract](chasehorse/docs/API_CONTRACT.md) and [OpenAPI spec](chasehorse/docs/openapi.yaml)
- [Mobile setup](chasehorse/docs/mobile-setup.md)
- [Registration OTP and email setup](chasehorse/docs/REGISTRATION_OTP_AND_EMAIL_SETUP.md)

## License

Proprietary, Chasehorse Logistics Pvt. Ltd.
