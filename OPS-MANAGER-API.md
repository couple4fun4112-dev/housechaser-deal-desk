# HouseChaser Operations Manager & AI Autopilot

The Operations Center uses the account's verified Autopilot Worker and existing `SCOUT_KV` namespace. No second database is required. **Release hold:** the repository manifest still targets `housechaser-scout`, while the December 21 operational handoff identified `housechaser-deal-desk` as live and `housechaser-scout` as an inactive stub. The current dashboard configuration has not been independently reverified. Do not deploy this branch using the default manifest.

## Deployment and controlled activation

1. In Cloudflare, verify which Worker the current Operations Center actually calls. Confirm the active revision, deployment source (manual or Git build), Workers.dev routes, current bindings and schedules. Record names/status only, never values of secrets.
2. Confirm the live `SCOUT_KV` binding and secret names `SCOUT_API_TOKEN` and `OPENAI_API_KEY`, plus the configured `OPENAI_MODEL`. Do not create, rotate, overwrite or move those resources simply to match the repository. API usage is billed separately from ChatGPT subscriptions.
3. The checked-in `wrangler.toml` is **not approved for production deployment**: it targets `housechaser-scout`, includes two crons, and sets an empty `SCOUT_FEEDS`. Reconcile the target, storage binding, variables and triggers with the actual live account before any Wrangler deployment; don't apply the default config blindly or revive the dormant stub. Keep the separate RentCast Worker untouched.
4. Verify that the intended live Worker alone owns the one-minute operations cron and, if enabled, the six-hour Scout feed cron. Record the previous production version for rollback. Do not change schedules simply to match this doc.
5. Run the isolated fixture tests with a fake model and non-production storage. Prove one selected non-sample lead is queued exactly once, shared buyer criteria persist, and an incomplete deal cannot be treated as offer-ready. Keep test records separate from production.
6. Deploy the matching Worker and Operations Center frontend deliberately, backend first; verify `/health`, then authenticated `/api/ops/automation` and state read from the authorized browser. `/health` alone does not prove the model, queue or secret values are correct. Do not expose any token in the public frontend, source, logs, or chat.
7. After the live connection and model readiness are confirmed, queue one specifically selected real lead for review only and inspect its persisted status across refresh. Do not batch-launch until the single-real-lead run and hold/approval handoff have been validated.

Deployment reference: [Cloudflare Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/).

## Autopilot stages

For each lead, the scheduled runner works one queued task per minute:

1. Qualification: research and distinguish supported facts from unknowns.
2. Underwriting: research comps where available and estimate ARV, repairs, MAO and offer range. Unknown values must remain unknown.
3. Buyer matching: compare saved buyboxes without treating unverified prospects as committed buyers.
4. Pre-offer compliance checklist: identify jurisdiction-specific legal questions and source material. This is not legal advice or a legal approval.
5. Human review: incomplete evidence holds the deal. GO requires recorded numeric underwriting and offer within MAO, qualified buyer selection, closing costs, independently checked underwriting reference, and local counsel review reference; this evidence is human-attested, not independently validated by code.
6. After GO, the offer strategy agent prepares a draft and negotiation limits. It does not contact a seller or send an offer.
7. Before the signed-contract handoff, record the executed contract reference, written pre-signature seller disclosure reference, counsel-reviewed assignable form reference and timezone-qualified timestamps showing disclosure preceded signature. Missing evidence holds the workflow; it does not determine whether a contract is signed. A successful record only queues assignment-compliance review.
8. Curtis authorizes disposition preparation. The disposition agent drafts a buyer packet but does not distribute it.
9. Curtis separately authorizes buyer-packet release. After the buyer actually signs, Curtis records the executed assignment reference.
10. The closing tracker records title status, target closing date, assignment fee expected/actual, closing confirmation and fee receipt. The deal is marked closed only when both closing and fee receipt are confirmed.

## API routes

All `/api/ops/*` routes require `X-Scout-Token`.

- `GET /api/ops/state`: read shared state.
- `PUT /api/ops/state`: sync tasks, stages, audit, deal records and title files.
- `GET /api/ops/automation`: engine readiness and queue counts.
- `POST /api/ops/launch`: create unique queued jobs from supplied browser leads (or Worker Scout leads).
- `POST /api/ops/decision`: record Curtis GO / NO-GO decisions; a deal-approval GO requires `evidence` with buyer ID, underwriting and counsel references, closing costs, and explicit confirmation.
- `POST /api/ops/contract-signed`: record Curtis confirmation and queue assignment compliance only with `handoffEvidence` documenting disclosure and form references, ordered disclosure/signature timestamps, and explicit confirmation.
- `POST /api/ops/buyer-signed`: record an executed buyer assignment agreement and open the closing tracker.
- `POST /api/ops/closing-update`: update title, closing and assignment-fee milestones; close only when closing and fee receipt are confirmed.
- `POST /api/ops/pause`: pause or resume the scheduled agent runner.
- `POST /api/ops/report`: submit an external agent report for an existing task.

## Tennessee contract and assignment readiness (counsel checklist)

Research only; this is not legal clearance. Before a Tennessee seller purchase contract is executed, obtain a qualified Tennessee attorney's review of the transaction structure, licensing, assignability, approved contract form and required seller disclosure of the intended marketing of the equitable interest. Record the relevant review and disclosure evidence and timing. Before marketing or assignment, confirm the permissible scope, the assignee's required disclosure, and seller notice of the effective assignment date at least three business days in advance where the contract permits assignment. Counsel should confirm the required written-agreement formatting and how business days are calculated. Never treat AI output as approval or rely on the later assignment review for a pre-signature requirement.

Source: [Tennessee General Assembly, SB0909 / Public Chapter 72](https://wapp.capitol.tn.gov/apps/BillInfo/Default?BillNumber=SB0909&ga=114), effective March 25, 2025; [2026 codification](https://capitol.tn.gov/Archives/Joint/publications/TNCodeBills/2026/TNCodeBill_Volume2_2026.pdf#page=813), Tenn. Code §§ 66-4-401–403. Confirm current application with counsel. A seller signature, buyer assignment, actual closing and fee received are four separate milestones.

## Guardrails and limitations

- One AI task is processed per minute. The 190-lead batch can take many hours; the queue continues on its schedule even after the browser is closed.
- The dashboard's lead list is browser-local. Launch must be performed from the browser/device that contains the saved `hcDeals` records.
- Buyer records sent to the Worker are reduced to buybox and qualification fields; bank account details and proof-of-funds documents are not sent.
- AI research is preliminary. Comps, title, ownership, seller authority, property condition, repairs, buyer funds and legal requirements require independent verification.
- Compliance agents prepare checklists only. They cannot determine legality or replace Tennessee/local counsel or title-company review.
- No agent sends texts/emails, makes calls, submits offers, signs contracts, advertises a property, or distributes buyer packets. Those external actions require an approved communication/transaction integration and explicit authorization.
- The seller contract must be signed by the parties; the Worker only records Curtis's confirmation and queues the next review.
- **Release hold:** the current KV state uses last-write-wins updates and is eventually consistent. Shared buyer updates/revocation are not yet reliable across stale browser sessions, and the buyer-fit check is human-attested, not a deterministic property match. Do not release to production or assume concurrent-safe use until the buyer registry and fit checks are verified.
- Rotate the dedicated `SCOUT_API_TOKEN` if a browser profile is shared or compromised.
