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

## Build log — 2026-12-17
### Phase 1 progress: Buyer Vault qualification foundation
Implemented in the root `index.html`:
- Added buyer relationship status: Needs qualification, Active, On hold, Do not contact.
- Added capital / funding source, typical deal capacity, and typical closing timeline.
- Preserved legacy buyer records; missing new fields normalize to safe defaults.
- Added Buyer Vault rollups for active relationships, fully qualified buyers, and verified proof of funds.
- Buyer matching now excludes On hold and Do not contact profiles.
- Buyer cards display relationship status and capital / closing information.
- Existing browser-local storage keys and backup/import flow remain unchanged.

Qualification counter definition (deliberately strict): Active + identity/criteria verified + proof of funds marked Verified + decision-maker entered + criteria confirmation date entered. This is an internal completeness indicator, not independent proof that funds are available or that a buyer will close.

### Next build steps
1. Add buyer activity history: last contacted, next follow-up, response speed, deal feedback, and a dated interaction log.
2. Add buyer-specific purchase economics and fit scoring, including property size / unit or pad range and structure compatibility.
3. Add a Buyer Demand view that ranks the strongest active, qualified buy boxes before running property scouting.
4. Connect buyer-first Scout filters to those saved buy boxes while keeping unconfirmed exits clearly labeled.
5. Add regression tests for import/export, legacy buyer records, matching exclusions, and mobile form behavior.

### Safety / operating rules
- Never treat a buyer profile as a commitment to purchase.
- Never label proof of funds as verified unless the user has reviewed it.
- Do not market a deal or send an offer automatically. Human approval remains required.

## Build log — 2026-12-17 — Buyer Demand Engine
Implemented in the root `index.html`:
- Added a Buyer Demand navigation page with active-buyer, proof-of-funds-marked-verified, and follow-ups-due counts.
- Added transparent 100-point buyer-profile readiness scoring: active relationship (20), identity/criteria reviewed (15), proof of funds marked verified (20), market (10), property type (5), purchase budget (10), contact info (5), decision-maker (5), criteria confirmation date (5), closing timeline (5).
- Added market/name/property-type search and relationship-status filters. Do-not-contact profiles are excluded from the demand list.
- Added per-buyer interaction history with contact date, interaction type, notes, next follow-up, and last-contacted tracking. Keeps the latest 100 interactions per buyer.
- Added a buyer-specific Scout brief copy action.
- Added one-click loading of buyer market/property type/price/acreage filters into the existing RentCast Scout panel when supported. User must review the loaded filters and run Scout; Scout still requires an available county and does not support every buy-box criterion.
- Buyer profiles and activity history remain in the existing `hcBuyers` browser-local storage record and continue to flow through existing JSON backup/import.
- JavaScript syntax and static feature checks passed after the change.

Readiness score is a profile-completeness indicator only. It is not a credit check, independent funds verification, purchase commitment, or closing probability. Buyer-stated criteria and proof-of-funds status must be confirmed directly.

### Next build milestone
- Expand deal matching to compare units/pads, occupancy, condition, accepted deal structures, and the buyer's assignment / purchase economics where the deal record has reliable fields.
- Add buyer demand-to-deal alerts and a short list of best buyer exits for each newly imported lead.
- Add tests for browser-local data migration, backup/restore, activity logging, and Scout filter application.


## Build log — 2026-12-17 — Buyer-to-deal fit engine

Implemented in the root `index.html`:
- Added structured deal-level fields for unit / pad count, occupancy, condition, and available deal structure / terms. Existing deal records remain valid; missing fields normalize to unknown / blank.
- Added validation for unit / pad count as a non-negative whole number.
- Expanded buyer matching to compare deal unit / pad count against the buyer's existing minimum / maximum unit range.
- Added occupancy, condition, and deal-structure compatibility checks. Missing deal facts are reported as unknown rather than silently treated as a match.
- Kept the existing geography, property type, asking-price, and acreage checks.
- Improved match ordering: exact criteria fits first, then fewer unknown criteria, then higher buyer profile readiness, then larger stated purchase capacity.
- Added a Deal-to-buyer exit alerts table across saved leads, showing up to three highest-ranked possible buyer profiles per property and existing verified-interest counts.
- Match labels remain profile-fit signals only. They do not represent a buyer commitment, a confirmed assignment price, or a guaranteed exit. The price check still compares seller asking price to buyer-stated range, not the user's assignment price.

Validation performed: JavaScript syntax compilation passed after each code update. No browser/device end-to-end test has yet been run. Before relying on matches, enter verified deal facts and confirm buyer criteria directly. Buyer structure preferences are compared as text against entered deal terms, so ambiguous language still needs human review.

### Offer Desk and assignment-fee optimization
- Added an Offer Desk panel to the property-to-buyer matching view.
- Calculates deal-specific assignment-fee capacity as investor MAO minus the saved target seller contract price, across 65%, 70%, and 75% ARV screens after repairs and closing costs.
- Shows the maximum seller contract price that preserves the currently saved assignment-fee target under each screen.
- Clearly distinguishes the current target fee from theoretical fee headroom. The 75% screen is the loosest screening case, not a recommended universal offer or a buyer commitment.
- Directs the operator to verify the buyer&#39;s actual all-in budget, reserves, financing, holding costs, resale assumptions, and written interest before maximizing the fee. It does not auto-send offers or change contract terms.
- Seller contract price and assignment fee remain separate values. No automatic substitution of asking price occurs.

Validation: JavaScript syntax compilation passed after the Offer Desk addition. No browser/device end-to-end test has yet been run.

### Buyer-specific assignment-fee optimizer
- Added a per-buyer fee-capacity calculation to each possible match.
- Calculates remaining fee headroom at 65%, 70%, and 75% investor-MAO screens after repairs and closing costs, less the target seller contract price.
- When a buyer has a stated maximum purchase budget, conservatively treats it as an all-in acquisition cap that includes assignment fee, and uses the lower of that cap or investor MAO. The interface explicitly tells the operator to confirm whether the buyer's maximum includes assignment and closing costs.
- Adds a ranked shortlist of possible buyers by theoretical fee headroom at the 70% working screen.
- Buyers without a stated maximum show property-level screen capacity only, never buyer-confirmed purchasing power.
- No buyer is represented as funded, committed, or interested unless the corresponding evidence is independently recorded. No messages or offers are sent automatically.

Validation: JavaScript syntax compilation passed. Browser/device end-to-end testing remains outstanding.

### Next milestone
- Add deal-specific buyer economics: estimate buyer acquisition basis including assignment fee, distinguish seller ask from target contract price, and calculate a conservative assignment spread from saved underwriting.
- Add source/evidence fields and freshness tracking for the newly structured property facts.
- Test create/edit/import/export and matching in an actual browser, including mobile.


## Build log — 2026-12-17 — Contract price and buyer acquisition economics

Implemented in `index.html`:
- Added a separate target contract price field to each property lead. Seller asking price remains separate and is never silently substituted for the user's proposed contract price.
- Existing records safely normalize with no target contract price until one is entered.
- Added buyer acquisition economics to the property-to-buyer matching view. It calculates buyer basis as target contract price plus the assignment fee saved in underwriting.
- Shows investor MAO scenarios at 65%, 70%, and 75% of ARV less entered repairs and closing costs, then compares buyer basis with each scenario.
- Added a buyer-specific budget check comparing estimated total basis with the buyer's stated maximum purchase budget. It explicitly warns that the buyer's max may or may not include assignment and closing costs, so confirm with the buyer.
- Missing inputs produce a clear incomplete state. Asking price is not used as a substitute for contract price.
- The economics view is screening math, not a buyer offer, appraisal, profit guarantee, or complete buyer return model. Buyer-specific financing, holding, resale, and transaction costs are not modeled unless reflected in the underwriting inputs.

Validation performed: JavaScript syntax compilation passed after both code updates. Static checks confirmed the contract price field, normalization, edit form population, buyer basis calculation, 65/70/75 scenarios, and buyer budget check. No browser/device end-to-end test has yet been run.

### Next milestone
- Add a structured offer worksheet: suggested offer range, seller-facing offer amount, target assignment fee, and buyer-facing total price, with clear separation between estimates and negotiated terms.
- Add evidence and freshness tracking for ARV, repair estimates, contract price, and buyer budget confirmation.
- Test lead create/edit, backup/restore, and economics calculations in desktop and mobile browsers.


### Buyer Negotiation & Disposition Desk
- Added a deal-specific negotiation log inside the property-to-buyer Match view.
- Records the selected buyer, negotiation stage (offer sent, counter received, terms accepted, declined, follow-up needed, closed), seller contract price, buyer total price, target assignment fee, date, next follow-up, contact method, and notes.
- Keeps seller contract price, buyer total price, and assignment fee as distinct fields. Shows the arithmetic difference between buyer total and seller contract price and flags when it does not reconcile with the recorded fee.
- Adds closing guardrails to verify written terms, assignability, title, earnest money, inspection period, closing date, and buyer funds. The tool does not send offers, accept terms, sign contracts, or represent a buyer as committed.
- Negotiation history is stored locally under `hcNegotiations`, separate from lead, buyer, and buyer-interest records.
- Backup export now includes negotiation history (version 3). Import remains backward-compatible with older backups that do not contain negotiation records.
- JavaScript syntax compilation passed after implementation. No browser/device end-to-end test has yet been run, so test saving records, backup/restore, and mobile layout before relying on it for a live transaction.

### Next milestone
- Add evidence/freshness tracking for ARV, repair estimates, contract price, buyer budget confirmation, and proof-of-funds review.
- Add a buyer-facing deal packet preview with only verified facts and clearly labeled estimates, plus a clean print/share workflow.
- Test lead create/edit, underwriting, buyer matching, negotiation save, backup/restore, and mobile/desktop browser behavior.


### Evidence & Deal Packet Engine
- Added a persistent evidence log for property and buyer records, including category, value/fact, source, date checked, confidence status (verified by operator, estimate, or unknown), and limitations/notes.
- Verified evidence records require a source and check date. The UI explicitly says this is operator-recorded verification, not independent appraisal, title, inspection, lender, or bank verification.
- Evidence categories include ARV, repair estimate, seller contract price, buyer budget, proof-of-funds review, property fact, and other.
- Added a buyer-specific print preview for a preliminary property opportunity brief. It includes property facts, buyer profile, underwriting snapshot, verified evidence, estimates/unknowns, buyer response status, and latest negotiation note.
- Packet labels underwriting as estimates and buyer budget as stated profile information. It includes a prominent due-diligence and privacy disclaimer and does not call itself an offer or contract.
- Evidence is stored locally under `hcEvidence`. Backup export now uses version 4 and includes evidence; older backups remain importable with an empty evidence log.
- JavaScript syntax compilation passed after implementation. No browser/device end-to-end test has yet been run. Verify evidence save/delete/reload, backup restore, popup behavior, and print layout on desktop and Android before using a packet externally.

### Next milestone
- Add a single deal-readiness view that highlights missing/old evidence, missing buyer verification, unresolved due diligence, and negotiation status before a deal is marked ready for disposition.
- Run a complete desktop and Android browser test of the end-to-end workflow and fix any issues found.


## Deal Readiness Engine
- Added a deal-and-buyer-pair-specific readiness panel to every possible buyer match.
- Checks freshness and recorded sources for property ARV, repairs, and seller contract price, plus buyer budget and proof-of-funds review.
- Checks saved underwriting, target contract price, buyer profile verification and last criteria verification date, recorded verified interest for this exact property, required due-diligence checklist completion, and latest negotiation price/fee reconciliation.
- Uses freshness windows: 90 days for ARV and repairs; 30 days for seller contract price, buyer budget, proof-of-funds review, and buyer criteria verification.
- Distinguishes blocking items from review warnings; never auto-approves, sends offers, or claims legal/funding verification. Even a fully clear result is only "READY FOR HUMAN DISPOSITION REVIEW."
- Existing records remain intact; no schema or storage migration required.


## Deal Execution Command Center
- Added an Execution Desk page with persistent per-deal action tasks.
- Seeds next-step tasks from lead status, underwriting, repair evidence, buyer fit/interest, and approval state.
- Tracks open/completed/overdue tasks, due dates, notes, priority, and completion timestamps.
- Provides direct navigation from tasks to Buyer Match, Due Diligence, and lead editing.
- Tasks are stored in browser metadata and included in version 5 JSON backups/imports; older backups remain compatible.
- Tasks are prompts for operator work, not proof that work occurred. No seller/buyer contact, offer sending, contract execution, or legal approval is automated.


## Seller Acquisition Desk
- Added a per-property private seller record with name, phone, email, preferred contact method, relationship status, follow-up date, and motivation notes.
- Added structured offer terms: seller contract price, structure, earnest money, inspection deadline, closing date, response status, counteroffer, buyer disposition target, assignment-rights review flag, and notes.
- Displays a gross seller-to-buyer price spread when both prices are entered; it is not net profit or proof of buyer commitment.
- Tracks manually confirmed milestones from offer preparation and delivery through signed contract, title/escrow, deposit, buyer terms, scheduled closing, and closeout.
- Adds a dated seller contact log. Seller contact details and logs remain private in browser metadata and are excluded from buyer deal packets.
- Backup export is version 6 and includes acquisition records; older backups remain compatible.
- No seller outreach, offer delivery, contract execution, legal review, or closing is automated.
- JavaScript syntax compilation passed. Browser/device end-to-end testing remains outstanding.


## Deal Profit Maximizer
- Added per-deal exit value, extra holding/finance/resale costs, buyer profit reserve and 65/70/75% MAO screen.
- Calculates an estimated maximum buyer all-in price and fee headroom using the lowest applicable ceiling, including buyer-stated max when entered.
- Ranks matched buyers by estimated fee room and distinguishes recorded interest from a profile match.
- Stored in browser metadata and included in version 7 backups. No automatic fee change, outreach or offer delivery.
- JavaScript syntax passed; live browser testing outstanding.


## Deal Intelligence Engine (version 8)
- Added a per-deal intelligence record with seller motivation, urgency, price flexibility, distress and access signals, each rated 0–4 with source/date/notes.
- Added an explainable priority score combining fee potential (30%), buyer exit strength (25%), seller signals (20%), evidence quality (15%) and due-diligence completion (10%). Missing categories are excluded from the weighted score and shown as gaps, rather than treated as zero.
- Buyer exit strength distinguishes possible matches from recorded verified interest. Profile readiness is not proof of funds or commitment.
- Added deal-structure discussion labels (cash, seller financing, subject-to, novation, lease option, other) with explicit human/legal review caveats.
- Per-deal intelligence persists in local browser metadata and is included in version 8 backups; import remains backward compatible.
- No seller/buyer outreach, offer sending, contract execution or legal approval is automated. JavaScript syntax check passed; live browser and Pages deployment testing remain outstanding.


## Seller Conversion & Offer Strategy Engine (version 9)
- Added per-deal seller discovery questions, seller-stated goals, conversation notes, preferred approach and target assignment fee.
- Calculates a maximum seller contract price that preserves the configured target fee within the current profit model, plus an opening discussion anchor below that ceiling.
- Flags when the seller asking price exceeds the price ceiling and shows the gap; no false promise that creative financing solves negative economics.
- Adds a copyable seller conversation opener focused on discovery, honest expectations and terms discussion.
- Strategy data persists in local browser metadata and is included in version 9 backup/import with cleanup for deleted deals.
- Creative structures are discussion paths only and include legal/title review caveats. No automated contact, offer delivery, contract creation or execution.
- JavaScript syntax check passed; live browser and Pages deployment testing remain outstanding.


## Buyer Disposition & Closing Engine (version 10)
- Added to Buyer Match view after the existing Offer Desk. Ranks possible buyer exits using entered criteria fit, deal-specific recorded buyer interest, buyer proof-of-funds review evidence, stated maximum price versus the saved buyer all-in price, buyer profile readiness, and the recorded disposition stage. Score is a workflow-priority aid, not a forecast or proof of funds; the components total no more than 100 points.
- Buyer-specific worksheet records seller contract price, target assignment fee, buyer all-in price, offer/response dates, buyer counter, stage, deposit amount/status/date, title/escrow status, target closing, follow-up, notes, actual assignment fee, amount received, and paid date. Buyer all-in price initially calculates from seller contract plus assignment fee and recalculates while the user has not manually overridden it. Displays unpaid assignment-fee balance when actual fee and received amount are entered.
- Buyer-side closing checklist tracks offer preparation/delivery, resolved terms, executed agreement, confirmed deposit, title/escrow opening, scheduled closing, transaction closed, and fee receipt/reconciliation.
- Adds a buyer-specific printable offer brief. It excludes private seller contact details and internal negotiation notes.
- Data stored locally in `meta.dispositionRecords` and `meta.dispositionSelected`. Version 10 JSON backup exports these records; import is backward-compatible and removes records for missing deals/buyers.
- No automatic outreach, offer delivery, signing, bank verification, deposit confirmation, title opening, or money movement. Operator-entered POF review evidence means the operator recorded a source review, not that HouseChaser independently verified funds. Legal/contract/assignment rights and closing details require appropriate local professional review.
- Validation: full inline JavaScript syntax check passed after implementation and refinement. GitHub commits: f40cae397861be5859e21489008aceab4bf5d78d and cleanup follow-up 6040e9b7ae2dcbfd639081d78bf881ea1f2d2d42. Buyer/deal deletion also cleans associated disposition records and selected-buyer pointers. Live browser interaction and GitHub Pages deployment are not confirmed.

## Performance & Learning Engine (version 11)
- Added a Performance & Learning page with a manual milestone/outcome ledger for qualified lead, offer/LOI, counter/negotiation, under contract, closed, lost, and withdrawn.
- Each record can link a deal and optional buyer, with milestone date, contract effective date, closing date, projected assignment fee, actual assignment fee, cash received, loss reason, and notes.
- Dashboard metrics use the latest recorded stage per deal for current pipeline counts. Realized fee and cash-received totals use the latest closed record per deal only; projected fees never count as earned revenue.
- Calculates average contract-to-close duration only where both dates are recorded. Breakdowns by property type use closed outcomes and entered actual assignment fees.
- History is locally stored in `meta.performanceEvents`, capped at the most recent 1,000 entries, and included in version 11 JSON backup export/import. Older backups remain importable with an empty performance history.
- No external outreach, contract execution, bank verification, title confirmation, or money movement is automated. Metrics are only as reliable as operator-entered records; sample leads are not counted until outcomes are logged.
- Validation performed: repository content and wiring checks for navigation, page registry, render function, save/delete actions, filter handler, and backup export/import. Live browser interaction and GitHub Pages deployment remain unverified.

## Transaction Command Center (version 12)
- Added a unified transaction view combining each deal's seller acquisition details, seller-side contract milestones, buyer disposition stage and milestones, open execution tasks, dated follow-ups, inspection deadlines, closing dates, and cash received.
- Added pipeline metrics for active files, due/overdue follow-ups, seller contracts signed, buyer agreements executed, closings scheduled, and recorded cash collected.
- Added action-first, active, under-contract/closing, closed, and all-deal filters plus property/seller/buyer search.
- Added a per-deal timeline and shortcuts back to seller acquisition, buyer disposition, execution tasks, and performance logging.
- Execution tasks are initialized when the Transaction Center is opened, so the dashboard does not depend on visiting the Execution Desk first.
- Dated seller/buyer follow-ups and inspection/closing dates due today or overdue are surfaced in the deadline radar. Tasks with no due date remain visible as next actions but are not falsely labeled overdue.
- The view reads existing local records; it does not send messages, create contracts, verify funds, confirm title, or move money. A recorded milestone is an operator-entered status, not independent proof of completion.
- Validation: inline JavaScript syntax compiled successfully; navigation, page registry, renderer, action handlers, filters, and search wiring checks passed. Live browser interaction and GitHub Pages deployment remain unverified.
- GitHub commit: 831cfd3122d5415282d3523b68e5c30d1679f88e; task initialization follow-up: 66373931e8d66901207ca5d27411cb0f502096d7.

## Smart Transaction Playbooks (version 13)
- Added a stage-aware playbook generator inside each Transaction Center deal card.
- Recommendations respond to missing seller identity/contact details, incomplete underwriting, missing verified repair support, seller offer preparation, seller contract/title status, buyer agreement/deposit status, closing/reconciliation, and post-close learning.
- Each recommendation explains why it matters and gives a suggested planning interval.
- The operator must explicitly choose Add suggested tasks before tasks are saved. Added tasks are visible in Execution Desk, with editable due dates and notes.
- Playbook task keys are deal-specific and idempotent, preventing duplicate recommendations on repeated visits.
- Suggested dates are clearly labeled planning prompts, not legal or contractual deadlines. Actual dates must be checked against executed agreements and local requirements.
- Validation: inline JavaScript syntax compiled successfully; playbook generator, task creation, action wiring, duplicate prevention, and date disclaimer checks passed. Live browser interaction and GitHub Pages deployment remain unverified.
- GitHub commit: 71d1894c6c63da3aa886df148d04ce9b47a4776e.

### Next milestone
- Deal readiness and blocker engine: calculate a transparent readiness score per deal, identify hard blockers versus missing evidence, and prevent a deal from appearing buyer-ready until core seller authority, valuation, repair support, buyer fit, contract terms, and disclosure checks have been reviewed by a human.

## Deal Readiness & Blocker Engine (version 14)
- Added a transparent per-deal readiness panel to each Transaction Center file, paired with the most recently updated buyer disposition record when one exists.
- Readiness score counts completed required human checklist items, current verified deal evidence, and buyer-specific qualification/interest checks. It displays the supported-check count and percentage rather than presenting a hidden or predictive score.
- Core blockers include seller authority review, verified ARV and repair support, underwriting review, seller contract-price support, buyer verification and property-specific verified interest, required legal/compliance review, and contract/assignment-term review.
- Additional gaps separately identify missing or stale buyer-budget and proof-of-funds review evidence. A missing review is labeled unsupported/unreviewed, not treated as proof that the underlying fact failed.
- The status remains BLOCKED while any core item is unsupported, REVIEW REQUIRED while additional evidence or human approval remains, and READY FOR HUMAN DISPOSITION REVIEW only when the checks and human approval are recorded.
- The score is an evidence/process completeness measure, not a valuation, legal opinion, probability of closing, independent proof of funds, or permission to market. The existing approval checklist remains the human decision gate.
- Validation: inline JavaScript syntax compilation passed after the change. GitHub commit: 02ed8127007a5993eb02c3156f9a1023ce226b7a. Live browser interaction and GitHub Pages deployment remain unverified.

### Next milestone
- Assignment Fee Negotiation Engine: calculate a deal-specific fee range from the seller contract, buyer's all-in ceiling, resale/exit assumptions, repair and transaction costs, buyer profit reserve, market demand, and close probability. Recommend the highest defensible ask with a walk-away floor and negotiation steps, while keeping assumptions and verified facts separate.

## Assignment Fee Negotiation Engine (version 15)
- Expanded the existing Deal Profit Maximizer with a deal-specific negotiation plan for the property and each matched buyer.
- Calculates a maximum supportable fee from the saved seller contract price, investor exit/resale value, repairs, saved underwriting costs, additional holding/finance/resale costs, buyer profit reserve, selected 65/70/75 percent acquisition screen, and buyer's stated maximum when available.
- Displays an opening ask at the calculated ceiling, a target fee percentage, and a walk-away floor percentage. Defaults are 90% of calculated fee capacity for target and 50% for the floor; the user can adjust both assumptions.
- Rounds target and floor to the nearest $100. Shows the buyer's projected profit at target using the entered assumptions, and ranks eligible buyers by their calculated fee ceiling.
- Adds validation for target/floor ranges. A negative or zero fee capacity is explicitly labeled as not viable rather than presenting a positive assignment fee.
- The outputs are negotiation starting points, not a market-validated offer, buyer commitment, or closing prediction. Buyer maximum must be confirmed as an all-in cap, and actual financing, title, taxes, insurance, holding, resale, and transaction expenses must be entered.
- Validation: inline JavaScript syntax compilation passed. GitHub commit: e5812cff1094b6caf9cc88318bf4b9d92ef22f41. Live browser interaction and Pages deployment remain unverified.

### Next milestone
- Deal-to-Contract Execution Pack: generate a deal-specific seller offer preparation sheet, buyer disposition summary, due-diligence evidence checklist, and closing handoff packet from saved records, with clear draft-only status and human approval before external use.


## Version 16: Deal-to-Contract Execution Packet
- Added a per-deal **Build deal packet** action to Transaction Command Center.
- Opens a print-ready packet assembled from the saved deal, seller acquisition, latest buyer disposition, fee optimizer, review status, and linked evidence records.
- Packet sections: seller offer preparation, buyer disposition summary, deal-specific fee optimizer snapshot, due-diligence snapshot, closing handoff, operator verification checklist, and evidence source/status list.
- Explicitly labels output as a draft for operator review. Blank fields remain blank/not entered; app milestone flags are described as records in the app, not independent proof.
- Does not generate legal contract language, send communications, sign documents, verify funds/title, or execute transactions. User must independently verify facts and obtain local legal review.
- Validation: inline JavaScript syntax compilation passed after editing the committed file. Live browser interaction, popup behavior, print rendering, and GitHub Pages deployment have not been independently tested.
- App commit: `3960d852f062e4c18c279fee47d53a4a65a4fec3`


## Version 17: Acquisition Command Engine
- Added an **Acquisition Command Queue** at the top of Transaction Command Center.
- Ranks active leads using the existing explainable Deal Intelligence score, due/overdue signal, buyer matching, positive buyer-specific fee capacity, and recorded verified property-specific buyer interest.
- Shows best currently calculated buyer fee ceiling when available, current gaps, and a deal-specific next-best action.
- Next action routes the operator to seller record completion, underwriting, buyer matching/interest, approval and due-diligence review, or seller offer preparation/negotiation.
- Sample/demo leads are excluded from the queue when any non-sample active leads exist; if only sample leads exist, they are visibly labeled.
- Does not auto-contact sellers or buyers, make offers, approve deals, or predict a closing. Score is a transparent triage heuristic based on saved records; missing data is displayed as a gap.
- Validation: inline JavaScript syntax compilation passed after editing the committed file. Live browser interaction, ranking behavior with real records, and GitHub Pages deployment have not been independently tested.
- App commit: `914a7218670f58c332890dd8b8b015915465e927`

## Version 18: Buyer-First Target Board
- Added a **Buyer-First Target Board** to Buyer Demand. The operating sequence now starts with active buyer buy boxes, then compares saved property leads against those criteria.
- For each active buyer, the board calculates structured matches using the existing geography, property type, asking-price, acreage, unit/pad count, occupancy, condition, and deal-structure evaluators.
- Separates **BUY-BOX FIT** from **POSSIBLE · DATA GAP** and excludes criteria conflicts from the shortlist. Shows the best three saved candidates per buyer, with asking price and the calculated 70% screen fee headroom when underwriting data is available.
- Added one-click actions to load the buyer's market, type, price, and acreage filters into the existing live Scout Engine; update the buyer profile; copy the buyer scout brief; or open a candidate in the existing deal/buyer matching and fee review workflow.
- The board only uses saved leads and existing buyer profiles. It does not invent buyers or listings, claim that a buyer has expressed interest, or contact anyone. Active status and entered criteria still require current human confirmation. A structured fit is not proof of funds, authority, buyer interest, or a closing commitment.
- Validation: inline JavaScript syntax compilation passed after the change. App commit: `10695595af0e373ac90f82e4cf2f01d06c918225`. Live browser interaction, real-data ranking, live Scout response, and GitHub Pages deployment remain unverified.

### Next milestone
- Buyer-Specific Live Scout Expansion: turn each buyer's buy box into a controlled, repeatable search run across the selected markets, apply every supported filter, clearly flag unsupported criteria, preserve source/date/provenance, and feed imported leads directly into buyer-specific match and fee ranking. Expand coverage only where the Worker data provider can actually support it.

## Version 19: Buyer-Specific Multi-County Live Scout
- Expanded the existing RentCast Scout panel with a multi-county selector while preserving the original single-county search.
- The Buyer-First Target Board's **Scout for this buyer** action now launches a real Worker-backed search for active buyers instead of merely loading filters.
- Automatically selects matching configured counties from the buyer's market. A Tennessee-wide or nationwide buy box selects all configured counties; searches are capped at 12 selected counties per run to keep runs bounded. Markets that cannot be mapped to configured counties require manual selection rather than silently guessing.
- Applies supported buy-box filters to each county request: property type, minimum/maximum price, and minimum/maximum acreage. The Worker request limit is raised to 100 per county. Returned leads are deduplicated across counties and compared locally against structured buyer criteria before import.
- Separates BUY-BOX FIT from POSSIBLE / DATA GAP; explicit criteria conflicts are excluded from the buyer-specific import. Candidate preview displays the first eight qualifying leads, searched counties, provider warnings, and county-specific errors.
- Imported leads retain buyer ID/name, Scout run ID/time, source date, fit status, unknown-criteria count, and source URL in their saved record/notes. This makes provenance and the buyer context auditable after import.
- Does not claim RentCast proves distress, seller motivation, foreclosure/auction status, title, current buyer interest, or proof of funds. Unsupported criteria remain unknown and require independent verification. No seller/buyer outreach is sent.
- Validation: inline JavaScript syntax compilation passed after each app update. Latest app commit: `caffa214c4140cfb06a2c0af019cef50a95c02d4`. Live Worker requests, real-data matching, browser interaction, and GitHub Pages deployment have not yet been independently tested.

### Next milestone
- Acquisition-grade Scout Intelligence: improve source-level verification and freshness tracking, add explicit review of price/acreage/type discrepancies, show source links and observation dates in the acquisition queue, and create a human review gate before any lead is treated as seller-motivated or offer-ready. Then test the full Worker-to-import-to-buyer-match path with a small live county run.

## Version 20: Scout Provenance & Source Review Gate
- Imported Scout records now retain the provider's available listing/source date (including common `lastSeenDate` and `listedDate` fields), Scout observation timestamp, listing status, buyer attribution, run ID, and buyer-fit result.
- Deal Inventory displays the buyer attribution and observation/listing dates so a user can distinguish when HouseChaser saw a record from when the provider says the listing was last updated.
- Acquisition Command Queue now surfaces Scout provenance, source link availability, and a **SOURCE REVIEW REQUIRED** status for Scout-imported leads until the required human checklist item confirming current listing/source availability has been completed.
- The queue routes those records to the due-diligence review screen before seller identification or offer-preparation actions. The checklist is an operator-entered record, not independent proof that the listing remains active.
- Validation: inline JavaScript syntax compilation passed. App commit: `f2f260c7ded5c81dbdb1d266c4f142cdebbc3320`. Live browser/Worker/Pages testing remains unverified.

### Next milestone
- Run an end-to-end controlled test: refresh the Scout configuration, search one configured county for one active buyer, verify the Worker response and imported source fields, confirm buyer-specific matching and fee headroom after underwriting, and ensure the source review gate is first in the acquisition queue. Fix any integration mismatch found before widening the search.
- Follow-up matching refinement: when a buyer specifies a county plus TN, HouseChaser selects the named county rather than treating the entire state as the target. A TN-only buy box still selects all configured Tennessee counties. App follow-up commit: `5539d4bcfaebc1d1448644e10fc53f7d1da74088`.


## Version 21 - System Check & Test Readiness
- Added a dedicated System Check page to the app navigation.
- Local checks cover browser storage write/read/remove, duplicate deal and buyer IDs, orphaned buyer-response and evidence references, basic buy-box completeness for active buyers, presence of saved underwriting, Scout provenance metadata, and browser backup-export support.
- Displays saved record counts and a timestamped PASS / FAIL / CHECK report.
- Includes a practical first-live-deal checklist covering Worker configuration, independent listing verification, underwriting, buyer confirmation, and state-specific legal review.
- The page is explicit that local checks do not establish live Worker availability, listing truth, seller authority, proof of funds, title status, legal compliance, or transaction completion.
- Static JavaScript syntax compilation passed after the change. Browser interaction and live integration tests remain outstanding.
- App commit: 27216fcb4988e3977cb32df21ea18c91a9c69817.
- Follow-up test-readiness refinement: System Check now performs a browser-originated request to the configured Scout Worker's `/scout/config` endpoint and reports HTTP status plus configured county count. This is the first live connectivity/CORS probe; it does not yet validate listing search results or RentCast filtering.
- Latest app commit: 0dd7b5ec9c4c47e84e0fad9609fa43b168ee95bd.


## Version 22 - Safe Sample Data Cleanup
- Added a System Check control that counts clearly marked sample deal records and allows an operator to remove only records marked `sample:true` or with IDs beginning `seed-`.
- Cleanup removes linked deal interest, negotiations, deal evidence, performance events, execution tasks, and deal-keyed acquisition/disposition/underwriting strategy metadata.
- Real buyer profiles, buyer evidence, and non-sample deal records are preserved. The app asks for confirmation before deletion.
- JavaScript syntax compilation passed. Runtime cleanup against a browser profile remains to be tested; export a backup before using the control.
- App commit: 35715f40a6524564b77c3acd80295edb68914a31.


## Version 23: Safe Live Scout Preview (December 17, 2026)
- Added a separate **Preview live results (no import)** action to the RentCast Scout panel.
- Preview makes a Worker request for up to 10 records using the selected county and current filters. It validates the HTTP response and requires a `leads` array before presenting results.
- Preview displays a concise list of returned records plus counts of missing source links and missing provider source dates. Provider warnings are shown when supplied.
- Preview records are stamped with a Scout run ID and observation timestamp in memory only. They are not saved to Deal Inventory, underwriting, buyer matching, or local storage until the operator selects **Import these records**.
- Operator can discard the preview without importing anything. Existing **Run Scout & Import** and buyer-first multi-county workflows remain unchanged.
- This is a safer test path, not independent verification of listing accuracy, active status, distress, seller motivation, ownership, title, or buyer interest. Missing source links/dates are surfaced for review; they are not silently treated as verified.
- JavaScript syntax compilation passed after the patch. Live Worker response, browser interaction, and GitHub Pages deployment have not yet been independently exercised.
- App commit: `a9b7848a6ef406233c11f0b4ec559576c8829425`.


## Version 24: Seller Qualification Workflow (December 17, 2026)
- Added a structured Seller Qualification section to each Acquisition file: ownership/authority status, decision-maker status, occupancy, seller timeline, motivation status, seller price expectation, reason for selling, and property access/condition notes.
- All new values save with the existing seller acquisition record in browser-local metadata. Existing records remain compatible; blank new fields are treated as unanswered.
- Acquisition Command Queue now routes a lead to **Qualify seller situation** after seller identity/contact are recorded but before underwriting/buyer/offer preparation when key seller qualification fields are missing.
- Smart Transaction Playbook adds a seller-qualification task when authority, decision-makers, occupancy, timeline, or motivation status are incomplete.
- This is a structured operator interview record, not proof of ownership, authority, seller motivation, occupancy, liens, or property condition. Verify material facts independently and use local counsel for transaction-specific requirements.
- JavaScript syntax compilation passed. Browser persistence, rendering, and live deployment still require end-to-end browser testing.
- App commit: `e7def19ed2a4324d6b84c47f9b991918f5b5e689`.


## Version 25: Seller Conversion Engine (December 17, 2026)
- Added a Seller Conversion Engine card inside each Acquisition file.
- Builds a conversation outline with a respectful opener, discovery questions, motivation-aware discussion angle, offer discussion guardrails, and follow-up prompt. The angle changes only from seller notes/reason text entered by the operator; it does not infer a verified hardship or motivation.
- Calculates the maximum seller contract price that preserves an entered or derivable target assignment fee, using saved underwriting, the profit screen, costs/reserve, and the strongest currently matching buyer profile's stated cap where available. If no buyer match is available, it can show only the generic underwriting ceiling and clearly does not represent verified buyer interest.
- Calculates a planning opening offer from the seller's recorded price expectation and an editable concession assumption (default 5%, adjustable 0–30%), capped at the target-fee contract ceiling. The concession is a user planning assumption, not market evidence. If the target fee exceeds buyer economics, the engine suppresses the offer estimate and surfaces the gap.
- Includes editable target assignment fee and follow-up interval. Can copy the seller conversation plan or place the calculated opening into the existing offer-price field for human review. Applying the opening also sets the suggested seller follow-up date; it does not send a message or deliver an offer.
- The plan is not a valuation, market-validated offer, seller acceptance prediction, legal contract, or proof of buyer commitment. Confirm ownership/authority, title, contract rights, buyer interest/funds, repair costs, exit value, and applicable legal requirements independently.
- JavaScript syntax compilation passed after the feature and safety refinement. Browser rendering/persistence, real deal calculations, clipboard, and live deployment have not been independently exercised.
- App commits: `ecc320ee935436cb31c6837860e12413162aaaf0`, `93b1ee8cafd4cdd03f4b252731d9ba546eec7db9`.

- Follow-up refinement: the seller contract ceiling is now calculated directly from saved exit value, repairs, costs, reserve, MAO screen, and any matching buyer profile cap, so it can be calculated before a seller contract price is entered. If the target fee leaves no positive contract-price room, the opening estimate is suppressed. Buyer profile caps are explicitly labeled as unverified interest.
- Follow-up app commits: `abace8c365c6d7b2bd8ef3186c232953c2eb5d4f`, `fd5c8c24c79426ed83f5fd3b15316da66d22b247`.


## Version 26: Buyer Closeout & Fee Reconciliation Gate (December 17, 2026)
- Expanded the existing Buyer Disposition & Closing Engine with a visible closeout review panel showing buyer agreement, deposit status, title/escrow status, closing date, transaction-closed milestone, actual assignment fee, money received, and remaining balance.
- Added save-time progression checks: buyer stages for agreement executed, deposit, title, scheduled, and closed require the corresponding recorded milestone; closed stage also requires a closing date.
- Added fee reconciliation safeguards: receipts cannot exceed actual assignment fee; receipts require an actual fee and payment date; future payment/deposit dates are rejected; fee-received milestone requires the full actual fee and receipt date.
- The closeout panel distinguishes operator-entered records from independently confirmed closing documents, deposits, title status, or bank receipts. It does not contact buyers, sign agreements, verify bank balances, or move money.
- JavaScript syntax compilation passed after both feature and validation updates. Browser UI, persistence, and live deployment are not independently tested.
- App commits: `fcd39a0d850c6b82fa565e67b2eba80aa61ffb5b`, `8b64387c9041a2669ff0df014cd90a54137911f9`.


## Version 27: Daily Action Queue & Follow-up Scheduler (December 17, 2026)
- Added a Daily Action Queue to Transaction Command Center. It combines open execution tasks with dated seller and buyer follow-ups and ranks overdue actions first, then due-today items, high-priority unscheduled work, and upcoming work.
- Shows overdue, due-today, unscheduled and upcoming states; limits the visible queue to the top 12 while preserving the full task list in Execution Desk.
- Added one-click task scheduling for today or the next business day, a shortcut to schedule the highest-ranked unscheduled task for today, and task completion from the queue. Queue refreshes after task scheduling/completion.
- Added copyable daily action brief with property, task, buyer, due date and next-step context.
- Seller and buyer follow-ups are surfaced from their saved dates. The queue does not send messages, create external calendar reminders, or imply permission to contact. Operator must confirm consent, preferred channel and actual next step.
- JavaScript syntax compilation passed after implementation and cleanup. Browser behavior, clipboard permissions, local-storage persistence and live deployment have not been independently tested.
- App commits: `4510a7ffad31304465debf1938ae8025fd5bab5d`, `0ae2706ab380f4a2d3b7d9010050bc177d4bf1f4`, `23781f95170ebb0f9fa9a62681a00cfa5886910a`.


## Version 28: HouseChaser Intelligence & Learning Engine (December 17, 2026)
- Added an outcome-analysis panel to Performance & Learning, based only on operator-recorded milestone/outcome history.
- Displays unique-deal stage funnel counts and segment tables for lead source, county, property type, recorded seller situation, and buyer. Segment tables include deals with recorded outcomes, under-contract/closed counts, close rate, realized assignment fees and average fee per close.
- Adds recorded lost/withdrawn reason counts. Attribution gaps remain explicitly labeled Not recorded.
- Excludes sample/demo deals from the performance history and learning metrics so seeded examples cannot distort actual results.
- Uses latest recorded outcome per deal for segment status and realized fee; funnel counts represent unique deals ever recorded at each stage. Buyer analysis requires buyer attribution on the latest outcome record.
- No predictive model or causal claim is made. Segments with fewer than two deals are flagged by the explanatory threshold and should not drive strategy. Actual fees count only when logged as closed outcomes.
- JavaScript syntax compilation passed. Browser rendering, live user data behavior and deployment have not been independently tested.
- App commit: `bf9d4ed3971f312c824932924fc62ff756f3e5ff`.


## Version 29: Buyer Demand Intelligence & Target Prioritization (December 17, 2026)
- Added Buyer Demand Intelligence above the Buyer-First Target Board.
- Builds market/property-type demand segments from active buyer profiles and displays buyer counts, profiles with readiness >=70, POF marked verified, and highest stated budget. Market strings are tokenized using the existing geography parser; unrecognized or broad markets remain labeled as entered rather than geocoded.
- Adds buyer priority ranking using 55% of existing buyer profile-readiness score plus documented active status, POF marker, logged closed-deal history and verified property-specific response history. Displays logged closed deals, realized fees and verified responses.
- One-click target actions load the selected buyer's buy-box filters into the existing multi-county Live Scout workflow. The existing scout search still requires an exact configured county match and imports only criteria-fit/possible candidates with provenance.
- Ranking is a transparent operational prioritization heuristic, not proof of current capital, buyer authority, present interest, or predicted closing probability. POF and profile verification markers must be independently refreshed by the operator.
- JavaScript syntax compilation passed. Browser rendering, real buyer data, county selection, Worker requests and live deployment have not been independently tested.
- App commit: `f925666ac435e614b8f4619bd244101a35a5d67f`.
