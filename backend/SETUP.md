# HouseChaser shared data API (staged, not deployed)

This is a separate Cloudflare Worker and D1 database. It does not modify the existing RentCast Scout Worker, GitHub Pages app, or live data.

## Architecture

- Cloudflare Access protects the API and supplies a signed identity JWT.
- The Worker verifies the JWT signature, issuer, audience, expiry, and email.
- D1 maps the authenticated email to an invited user and tenant membership.
- Every record query and write is scoped by the authenticated tenant ID.
- Roles: owner/admin/member/viewer. Viewers are read-only; only owner/admin can delete.
- Every create/update/delete writes an audit event.
- The browser may request a workspace using `X-HouseChaser-Tenant`, but the Worker independently verifies that the authenticated email has an active membership in that tenant. An arbitrary tenant ID is rejected.
- Credentialed CORS is restricted to the exact configured `APP_ORIGIN`; the browser must use credentialed requests through the Cloudflare Access-protected hostname.
- Record payloads are JSON so the existing browser data can be migrated without losing its current shape.

## Before deployment

1. Create a Cloudflare D1 database named `housechaser-data`.
2. Copy its actual database ID into `backend/wrangler.toml`.
3. Create a Cloudflare Access self-hosted application for the Worker hostname. Require login and restrict access to invited email addresses.
4. Set `ACCESS_TEAM_DOMAIN` to the exact team domain (without https://), and `ACCESS_AUD` to the application audience tag.
5. Set `APP_ORIGIN` to the exact GitHub Pages origin. No wildcard origins.
6. Apply the schema:
   ```sh
   cd backend
   npx wrangler d1 execute housechaser-data --remote --file=schema.sql
   ```
7. Create the initial tenant, user, and owner membership using the SQL below, replacing every example value:
   ```sql
   INSERT INTO tenants(id,name) VALUES ('tenant_housechaser_owner','HouseChaser');
   INSERT INTO users(id,email,display_name) VALUES ('user_owner','owner@example.com','Owner');
   INSERT INTO memberships(tenant_id,user_id,role) VALUES ('tenant_housechaser_owner','user_owner','owner');
   ```
8. Deploy only after reviewing Access policy, D1 binding, origin, and initial owner email:
   ```sh
   npx wrangler deploy
   ```

Do not put Access secrets, API keys, or user credentials in Git. The Access JWT is supplied by the Cloudflare Access proxy, not by app JavaScript.

## API

All routes except `/health` require a valid Cloudflare Access JWT.

- `GET /api/me`: current authenticated user and tenant. Send `X-HouseChaser-Tenant: <tenant-id>` to select another workspace the user belongs to; the server verifies membership before returning data.
- `GET /api/records/deal`, `/buyer`, `/interest`, `/offer`, `/transaction`: list up to 500 tenant-scoped records.
- `GET /api/records/{type}/{id}`: retrieve one record.
- `POST /api/records/{type}`: body `{"id":"optional-existing-id","payload":{...}}`.
- `PATCH /api/records/{type}/{id}`: body `{"version":1,"payload":{...fields-to-merge...}}`. Version conflicts return HTTP 409.
- `DELETE /api/records/{type}/{id}`: owner/admin only.

Allowed types are deal, buyer, interest, offer, and transaction. Payloads are JSON objects. The API enforces a 1 MB request limit.

## Browser client adapter

`backend/client.mjs` exports `HouseChaserAPI`. It accepts an API base URL, optional tenant ID, and optional fetch implementation. It provides identity, list, get, create, update, and delete methods. Requests use `credentials: 'include'`, no-store caching, and the membership-checked workspace header. The adapter is not imported by the current Pages app yet; it is a staged integration component and has no configured API hostname.

## Important release gates

- This is an initial shared-record API, not a complete production SaaS security review.
- Validate Cloudflare Access browser-cookie behavior and preflight requests on the actual configured hostname before connecting the app. Use `credentials: 'include'` in browser fetch requests and the `X-HouseChaser-Tenant` header when selecting a workspace.
- Add rate limiting, backup/restore drills, monitoring, subscription/billing, and formal security review before commercial launch.
- The browser app is not connected to this API yet. Do not switch app storage or migrate local records until a tested import/export and conflict-resolution flow is built.
- Never expose a database binding, Access audience secret, or provider API key in frontend code.
- The existing RentCast Worker remains separate and unchanged.
