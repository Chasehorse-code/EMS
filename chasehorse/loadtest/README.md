# Load tests (k6)

Scripts for the production acceptance tests in `docs/SYSTEM_DESIGN.md` §10.3 and §14.
**Run them against staging only** — never against production data.

| Script | What it proves | Pass when |
|---|---|---|
| `api-read-mix.js` | 10,000 signed-in users browsing (dashboard, tasks, notifications, access) | p95 < 300 ms, p99 < 1 s, errors < 0.1 % |
| `gps-ingest.js` | Phones uploading location batches every 5 min, plus a reconnect burst | batch p95 < 500 ms, no 5xx, every point accepted once |

## Setup

1. Install k6: <https://grafana.com/docs/k6/latest/set-up/install-k6/>
2. On **staging**, create test accounts and approved test phones with the seed helper the team
   uses for staging (each phone needs a device id and its Ed25519 private key). Put them in
   `loadtest/users.json`:

   ```json
   [{ "token": "<supabase access token>", "deviceId": "<uuid>", "privateKeyHex": "<64 hex>", "sessionId": "<open EMS session uuid>" }]
   ```

   `users.json` holds credentials: it is git-ignored — never commit it. Provide at least one
   phone per concurrent uploader: the server rejects a signed request whose timestamp is not newer
   than the phone's previous one (replay guard), just as a real phone sends one upload at a time.
   k6 cannot sign Ed25519 itself; run the small staging signer that holds the test keys and pass
   `-e SIGNER_URL=...` (without it the GPS script only checks unsigned uploads are refused).
3. Run:

   ```bash
   k6 run -e BASE_URL=https://staging-api.example.com/api/v1 loadtest/api-read-mix.js
   k6 run -e BASE_URL=https://staging-api.example.com/api/v1 loadtest/gps-ingest.js
   ```

Watch alongside: API CPU/memory, DB connections (must stay below the pooler limit), slow query
log, and the `location_points` row count (should equal points sent; duplicates are dropped).
