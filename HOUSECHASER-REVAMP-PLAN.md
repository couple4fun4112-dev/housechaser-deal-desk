# HouseChaser Revamp Blueprint
## Product definition
HouseChaser is an acquisition and disposition operating system. It is not a property-search directory. Its job is to convert qualified buyer demand into underwritten opportunities, approved offers, buyer commitments, and tracked closings.

## Core operating loop
1. Buyer intelligence: maintain a structured buy box for each buyer, including geography, asset type, size, price/capital range, condition, occupancy, return criteria, deal structures accepted, proof-of-funds status, decision-maker, response history, and assignment/transaction preferences.
2. Buyer-first sourcing: prioritize properties matching active, qualified buy boxes. Also allow general scouting where no buyer match exists, but label that exit as unconfirmed.
3. Evidence and underwriting: collect property facts, source links, valuation estimates, verified closed-sale comps, rent/NOI/expense evidence when relevant, repair/capex assumptions, transaction costs, financing assumptions, ARV or stabilized value, MAO, and downside scenarios. Every field must carry a source and a confidence state: VERIFIED, ESTIMATE, or UNKNOWN.
4. Deal-to-buyer fit: calculate buyer-specific fit and economics, including likely purchase range, required return, diligence gaps, and possible assignment spread. A match is not buyer interest until the buyer confirms it.
5. Offer preparation: identify the correct owner, listing agent, lender, servicer, bank, trustee, or authorized representative. Prepare an offer package and track the source of contact authority. No offer or binding communication is sent until a human approves it.
6. Disposition readiness: prepare the deal package in parallel with acquisition review. Identify matched buyers, their required documents, pricing, proof-of-funds status, and exact next steps. Do not represent a buyer as committed without explicit confirmation.
7. Transaction desk: track contract status, contingencies, title/escrow, due diligence, disclosures, assignment/novation or other permitted transaction structure, closing dates, and follow-up ownership.
8. Learning loop: record offer outcomes, buyer feedback, actual repair/capex, sale/closing values, time-to-contract, fallout reasons, and realized margins. Use outcomes to improve future scoring without silently changing underwriting assumptions.

## Two disposition engines
- Pre-acquisition disposition intelligence runs during scouting and underwriting. It asks: who could buy this, at what price, under which terms, and what evidence is missing?
- Post-contract disposition execution manages approved marketing, buyer responses, negotiations, documents, and closing milestones.

## Existing assets to preserve
- Root `index.html` is the GitHub Pages entrypoint and currently contains the active Deal Desk interface, browser-local deal/buyer storage, MAO calculator, comparable-sale entry, RentCast valuation call, buyer matching, approval checklist, Scout interface, and Scout lead importer.
- `scout-worker.js` is a separate Cloudflare Worker for authenticated RSS/Atom feed collection into KV. It is distinct from the existing RentCast valuation/scouting Worker and is not the same API used by the current root app.
- `wrangler.toml`, `manifest.json`, `sw.js`, and app icons should be preserved and updated only when required.
- Duplicate `index (1).html`, `index (2).html`, and `index (3).html` are historical variants, not GitHub Pages entrypoints. Root `index.html` is the published entry file for a root-based Pages deployment.

## Verified limitations to resolve
- The current app stores its deal, buyer, and interest data in browser local storage. This is not yet a multi-user SaaS database or shared CRM.
- RentCast AVM output is an automated estimate. Its comparable listings are not proof of verified closed-sale comps or ARV.
- The active app's Scout call uses the existing RentCast Worker route `/scout`; the separate `scout-worker.js` exposes authenticated `/api/scout/run` and `/api/scout/leads` RSS/Atom routes. The two services must be deliberately integrated or clearly separated.
- The RSS Scout Worker currently has no feeds configured in `wrangler.toml` (`SCOUT_FEEDS = "[]"`). It cannot discover leads until permitted, real feeds are configured.
- A candidate, estimated value, possible buyer match, and verified buyer interest must remain distinct statuses.
- Offer sending, buyer marketing, and binding actions must have explicit user approval and an auditable record.

## Revamp sequence
### Phase 0: protect and baseline
- Keep the existing root app and Worker files intact.
- Record the published entrypoint, current API contracts, storage keys, and current functionality.
- Test the existing app and Worker before changing behavior.

### Phase 1: buyer intelligence foundation
- Upgrade Buyer Vault into structured buyer profiles and qualification records.
- Add buyer-specific acquisition criteria and status/verification fields.
- Preserve/import existing buyer records; never overwrite local browser data.
- Add a buyer-demand dashboard and match explanations.

### Phase 2: buyer-first scouting
- Run scouting against saved buyer buy boxes.
- Return a buyer-fit reason, missing facts, source, freshness, and confidence for each candidate.
- Keep general-market scouting as a separate lane.
- Deduplicate across sources and retain provenance.

### Phase 3: underwriting engine
- Normalize residential, land, multifamily, and mobile-home-park underwriting inputs.
- Separate ARV, as-is value, stabilized value, and list/AVM estimates.
- Add closed-sale comp evidence, repair/capex, operating income/expenses, transaction costs, MAO, and sensitivity cases.
- Never promote an estimate to verified evidence automatically.

### Phase 4: offer desk
- Generate offer recommendations and documents from reviewed deal data.
- Route to the correct authorized recipient only after user approval.
- Log approved content, recipient, timestamp, delivery status, and responses.
- No autonomous negotiation or contract signature without explicit authorization.

### Phase 5: disposition desk
- Prepare buyer-specific deal packages.
- Track buyer interest, requested diligence, offers, negotiation, and proof of funds.
- Keep pre-contract exit intelligence and post-contract execution connected.

### Phase 6: shared SaaS foundation
- Move from browser-only storage to authenticated, multi-tenant server storage with backups, permissions, audit history, and data isolation.
- Add subscriptions, team roles, integrations, monitoring, and operational support only after the core workflow is validated.

## Release principle
Build and test one working vertical slice at a time: qualified buyer -> matching candidate -> evidence-backed underwriting -> human-approved offer package -> disposition-ready buyer package. Preserve existing functionality and local records throughout migration.

## Revamp implementation status (development branch)
The following upgrades have been committed to `revamp/housechaser-core`; they are not yet merged into the published branch.

### Implemented in the branch
- Buyer Vault now records active / paused / unconfirmed buying status, min/max price, acreage, multifamily unit count, park-pad count, year-built range, minimum occupancy, minimum cap rate, strategy, assignment acceptance, proof-of-funds status, criteria verification date, and contact / source notes.
- Existing buyer records are normalized with safe defaults so older browser records remain readable.
- Property records now support unit and pad counts, year built, and occupancy; these are used by buyer matching and can be entered manually or imported when a Scout source supplies them.
- Buyer matching excludes paused buyers and explicitly checks active buying status, assignment acceptance, location, type, price, acreage, units, pads, year built, occupancy, and (when commercial underwriting exists) cap rate. Missing evidence stays unconfirmed rather than being treated as a pass.
- Buyer-first Scout filters can be prefilled from a selected buyer's supported buy-box fields. Scout results retain the selected buyer ID for traceability. County selection remains required, and unsupported asset types / unit counts are called out for manual verification.
- Buyer price matching uses seller ask plus the saved target assignment fee as an indicative all-in buyer price. Until underwriting is saved, the price criterion remains unconfirmed.
- The calculator now supports a separate income approach for multifamily and parks: effective gross income, NOI, target cap rate, income-based value, repairs / capital expenditures, closing costs, assignment fee, and maximum acquisition price. Commercial results are not run through the residential 65% / 70% / 75% rule.
- Buyer profiles can set a minimum cap rate; the matching engine compares that requirement against NOI divided by the indicative buyer price when commercial underwriting is saved.
- The approval desk now creates a preliminary, non-binding offer discussion draft with recipient role, contact route, price, earnest money, closing target, proposed structure, terms, and recipient-authority confirmation.
- Offer approval is a separate human action and requires the overall deal to have been approved first. Reopening or holding/passing the deal revokes the offer approval. Copying the draft does not send it.
- Matched buyers now have a buyer-specific disposition package preview containing the property facts, underwriting inputs, match reasons, open diligence items, notes, and source. Copying the package does not contact the buyer.
- A GitHub Actions smoke-check workflow validates inline JavaScript syntax, unique HTML IDs, and required buyer / property / offer / disposition feature hooks.

### Not yet implemented
- The current browser-local storage model is still single-device and is not suitable for a shared multi-user SaaS release.
- Buyer buy-box matching still needs year-built, occupancy, condition, NOI / cap rate, and asset-specific return requirements.
- Buyer-first Scout currently pre-fills filters; it does not yet fan out across every buyer and every county automatically.
- RentCast results are still listing / AVM evidence, not a comprehensive off-market, foreclosure, tax-delinquency, or commercial acquisition feed.
- Commercial underwriting for multifamily and mobile-home parks still needs income, expenses, vacancy, cap rate, capital expenditure, and debt / financing assumptions.
- Offer drafts are prepared and approval-tracked locally, but there is no connected email / SMS delivery, delivery-status tracking, or response automation yet.
- The disposition pipeline now tracks buyer identified, package prepared, marketing authorized, sent to buyer, buyer responded, negotiating, buyer committed, contract / assignment, closing, closed, and fallout. Progression is gated by overall deal approval, recorded marketing authority, and recorded buyer responses. Stage changes are tracking records only and do not send messages or create contracts.
- Disposition packages are still previews only. Buyer outreach delivery, negotiation communications, contract documents, title / escrow integrations, and full transaction audit logs remain to be built.
- No branch changes have been merged or deployed to the live GitHub Pages application by this work.

## Next engineering priorities
1. Finish and verify smoke checks for the complete buyer-first, offer, and disposition workflow.
2. Add a transaction / disposition pipeline with explicit states: target buyer identified, package prepared, approved to market, sent, buyer response, negotiation, buyer commitment, contract, title / escrow, closed / fallout.
3. Add structured evidence and data confidence to each property field.
4. Add commercial underwriting for multifamily and mobile-home parks, distinct from residential MAO.
5. Design the Cloudflare D1 multi-tenant data model and authenticated API migration while retaining local backup / restore.
6. Integrate approved communications only after the recipient, authority, consent, and user approval gates are in place.


### Shared SaaS backend foundation (staged on revamp branch)
- Added an isolated `backend/` Cloudflare Worker project and D1 schema. The existing RentCast Worker and root Pages app are untouched.
- Added tenant, user, membership, tenant-scoped record, and audit-log tables.
- Added Cloudflare Access JWT signature / issuer / audience / expiry validation and email-to-membership lookup.
- Added tenant-scoped CRUD routes for deals, buyers, buyer interest, offers, and transactions, with role checks and optimistic version conflict detection.
- Added setup documentation with explicit D1, Access, origin, and initial-owner configuration steps.
- Extended GitHub Actions checks to parse the backend Worker and verify core tenant/auth/audit safeguards.
- This is a staged backend foundation only. It has not been deployed, the browser app is not connected, no D1 database has been created, and no existing localStorage data has been migrated.
- Before a production release: test Access JWT behavior against the actual Cloudflare Access app, add tenant switching for users in multiple workspaces, rate limiting, backup/restore drills, monitoring, formal security review, and a tested local-data import/export flow.

- Workspace selection is now membership-verified by the API using an optional `X-HouseChaser-Tenant` header; the server rejects tenant IDs for which the signed-in email has no active membership.
- Credentialed CORS is restricted to the configured exact app origin and supports the workspace header.
- Added a standalone browser API adapter for identity, tenant-scoped record list/read/create/update/delete calls. It uses Cloudflare Access browser credentials and optimistic version updates. It is not yet imported into the app.
- Upgraded the local JSON backup to version 3 so it also preserves app metadata, while retaining compatibility with older backups that do not contain metadata.
