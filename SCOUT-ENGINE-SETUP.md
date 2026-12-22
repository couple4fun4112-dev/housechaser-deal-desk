# HouseChaser Scout Engine

The Scout Engine is a separate Cloudflare Worker. It does not replace or modify the existing RentCast valuation Worker.

## What is implemented
- Reads only public HTTPS RSS/Atom feeds explicitly listed in `SCOUT_FEEDS`.
- Runs every six hours when deployed with the included cron trigger.
- Supports a manual scan from the HouseChaser dashboard.
- Deduplicates feed entries in Cloudflare KV.
- Returns candidate records in the JSON format accepted by HouseChaser's existing lead importer.
- Marks every record UNVERIFIED. Feed text is a research lead, not proof of current foreclosure status, ownership, title, condition, occupancy, value, or profitability.

## Historical first-time Scout setup (not the current production release procedure)

**Existing installations:** Do not deploy from these historical instructions or run the default `wrangler.toml` unverified. The December 21 operational handoff identified `housechaser-deal-desk` as the active Autopilot and `housechaser-scout` as an inactive stub. Verify the current dashboard configuration and follow [Operations release checks](OPS-MANAGER-API.md). Do not recreate storage or restore schedules on a dormant Worker.

## First-time Cloudflare setup
1. In Cloudflare, create a new Worker named `housechaser-scout`. Do not edit the existing RentCast Worker.
2. Create a KV namespace named `HOUSECHASER_SCOUT`.
3. In the new Worker settings, add a KV namespace binding:
   - Variable name: `SCOUT_KV`
   - KV namespace: `HOUSECHASER_SCOUT`
4. Add a Worker secret named `SCOUT_API_TOKEN`. Generate a long random value. Do not put the token in GitHub or share it publicly.
5. Add a Worker variable named `SCOUT_FEEDS`. Its value must be a JSON array, for example:
   `[{"name":"Example public feed","url":"https://example.org/feed.xml","location":"Tennessee"}]`
   Replace the example with actual public RSS/Atom feeds whose terms permit automated access. A normal webpage URL is not necessarily a feed. Do not add login-protected, paywalled, or restricted sources.
6. Paste the contents of `scout-worker.js` into the Worker editor and deploy.
7. Add a Cron Trigger: `0 */6 * * *` (every six hours).
8. Open the Worker URL plus `/health`. It should return JSON with `ok: true`.
9. In HouseChaser Scout Hub, enter the Worker base URL and the same token. Click **Check Connection**, then **Run Scout & Import**.

## API
- `GET /health`: public service health check.
- `POST /api/scout/run`: authenticated manual feed scan.
- `GET /api/scout/leads`: authenticated retrieval of stored candidates.

Send the token in the `X-Scout-Token` request header. The dashboard stores the URL and token in that browser's local storage. Anyone with access to that browser profile may be able to use the token, so use a dedicated token and rotate it if exposed.

## Current source limitation
The engine currently supports RSS/Atom feeds only. No Tennessee foreclosure or auction feed has been preconfigured or validated in this repository. Configure and test permitted feeds before expecting scheduled lead discovery. It does not scrape arbitrary property websites or bypass access controls. A source-specific adapter can be added later for a documented public API or data provider with permitted access.
