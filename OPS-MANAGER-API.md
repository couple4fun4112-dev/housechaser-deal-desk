# HouseChaser Operations Manager & AI Autopilot

The Operations Center uses the existing `housechaser-scout` Cloudflare Worker and `SCOUT_KV` namespace. No second database is required.

## One-time Cloudflare setup

1. Open Cloudflare Dashboard → Workers & Pages → `housechaser-scout`.
2. Replace the Worker code with `scout-worker.js` from this branch and deploy.
3. Confirm the existing `SCOUT_KV` binding and `SCOUT_API_TOKEN` secret are present.
4. Add a Worker secret named `OPENAI_API_KEY` containing an OpenAI API key. ChatGPT subscriptions and API billing are separate; API usage may incur charges.
5. Optional: set a Worker variable named `OPENAI_MODEL`. The default is `gpt-6-luna`.
6. Confirm the Worker has the two cron triggers from `wrangler.toml`: every six hours for Scout feed intake and every minute for one AI queue task.
7. Open `ops-center.html`, enter the Worker URL and `SCOUT_API_TOKEN`, then click **Connect & sync**.
8. Click **START AUTOPILOT**. The browser sends the non-sample leads saved in its `hcDeals` list and a limited buyer-buybox summary to the Worker.

Do not create a new KV namespace if the existing binding is already working.

## Autopilot stages

For each lead, the scheduled runner works one queued task per minute:

1. Qualification: research and distinguish supported facts from unknowns.
2. Underwriting: research comps where available and estimate ARV, repairs, MAO and offer range. Unknown values must remain unknown.
3. Buyer matching: compare saved buyboxes without treating unverified prospects as committed buyers.
4. Pre-offer compliance checklist: identify jurisdiction-specific legal questions and source material. This is not legal advice or a legal approval.
5. Curtis approval: the deal packet waits for a GO / NO-GO decision.
6. After GO, the offer strategy agent prepares a draft and negotiation limits. It does not contact a seller or send an offer.
7. After Curtis records the seller-signed contract reference, assignment-compliance review is queued.
8. Curtis authorizes disposition preparation. The disposition agent drafts a buyer packet but does not distribute it.
9. Curtis separately authorizes buyer-packet release. After the buyer actually signs, Curtis records the executed assignment reference.
10. The closing tracker records title status, target closing date, assignment fee expected/actual, closing confirmation and fee receipt. The deal is marked closed only when both closing and fee receipt are confirmed.

## API routes

All `/api/ops/*` routes require `X-Scout-Token`.

- `GET /api/ops/state`: read shared state.
- `PUT /api/ops/state`: sync tasks, stages, audit, deal records and title files.
- `GET /api/ops/automation`: engine readiness and queue counts.
- `POST /api/ops/launch`: create unique queued jobs from supplied browser leads (or Worker Scout leads).
- `POST /api/ops/decision`: record Curtis GO / NO-GO decisions at approval gates.
- `POST /api/ops/contract-signed`: record Curtis confirmation and queue assignment compliance.
- `POST /api/ops/buyer-signed`: record an executed buyer assignment agreement and open the closing tracker.
- `POST /api/ops/closing-update`: update title, closing and assignment-fee milestones; close only when closing and fee receipt are confirmed.
- `POST /api/ops/pause`: pause or resume the scheduled agent runner.
- `POST /api/ops/report`: submit an external agent report for an existing task.

## Guardrails and limitations

- One AI task is processed per minute. The 190-lead batch can take many hours; the queue continues on its schedule even after the browser is closed.
- The dashboard's lead list is browser-local. Launch must be performed from the browser/device that contains the saved `hcDeals` records.
- Buyer records sent to the Worker are reduced to buybox and qualification fields; bank account details and proof-of-funds documents are not sent.
- AI research is preliminary. Comps, title, ownership, seller authority, property condition, repairs, buyer funds and legal requirements require independent verification.
- Compliance agents prepare checklists only. They cannot determine legality or replace Tennessee/local counsel or title-company review.
- No agent sends texts/emails, makes calls, submits offers, signs contracts, advertises a property, or distributes buyer packets. Those external actions require an approved communication/transaction integration and explicit authorization.
- The seller contract must be signed by the parties; the Worker only records Curtis's confirmation and queues the next review.
- The current KV state uses last-write-wins updates and is eventually consistent. Avoid editing the same deal from multiple devices at the same time.
- Rotate the dedicated `SCOUT_API_TOKEN` if a browser profile is shared or compromised.
