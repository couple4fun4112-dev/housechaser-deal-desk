# HouseChaser Scout Engine

This is a separate Cloudflare Worker so the existing RentCast valuation Worker is not replaced.

## What it does
- Reads only HTTPS RSS/Atom feeds explicitly listed in `SCOUT_FEEDS`.
- Runs on a six-hour schedule and can also be run manually.
- Deduplicates feed entries in Cloudflare KV.
- Returns candidate records in the JSON shape accepted by HouseChaser's existing Scout importer.
- Labels all records as unverified candidates. It does not establish foreclosure status, ownership, title, condition, or deal value.

## Required Cloudflare setup
1. Create a Cloudflare KV namespace named `HOUSECHASER_SCOUT`.
2. In `wrangler.toml`, replace `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` with that namespace ID.
3. Set a strong secret named `SCOUT_API_TOKEN` (never commit the token).
4. Set `SCOUT_FEEDS` as a JSON array of feed objects. Example format:
   ```json
   [
     {"name":"Example public feed","url":"https://example.org/feed.xml","location":"Tennessee"}
   ]
   ```
   Only add feeds whose terms permit automated access. A normal webpage URL is not necessarily an RSS/Atom feed. Do not add login-protected, paywalled, or restricted sources.
5. Deploy this Worker as `housechaser-scout`. Keep the existing RentCast Worker untouched.
6. Test `/health`, then use the authenticated dashboard controls for a manual scan and retrieval.

## API
- `GET /health` public service health, no secret.
- `POST /api/scout/run` authenticated manual scan.
- `GET /api/scout/leads` authenticated candidate retrieval.

Send the token in `X-Scout-Token`. CORS is enabled for the dashboard; the token is still required for data and scan endpoints.

## Current limitation
The Worker does not scrape arbitrary property websites or bypass access controls. It currently supports public RSS/Atom feeds. Source feeds must be configured and tested before scheduled discovery can produce records. A later adapter can be added for a specific public API or data provider with permitted access.
