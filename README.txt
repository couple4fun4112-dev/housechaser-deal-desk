HOUSECHASER DEAL DESK - v2 (WORKING WORKFLOW)

FILES
- index.html: the whole app (interface, logic, local browser storage)
- manifest.json: installable web app metadata
- sw.js: offline cache (network-first, so GitHub updates show up quickly)
- icon-192.png, icon-512.png, icon-maskable-512.png: HouseChaser app icons (needed for Android install)
- README.txt: these instructions

WHAT THE APP DOES
- FIND (Deal Inventory): add, view, edit, delete, search, filter, sort and flag leads. Fields: address,
  city/state, county, asking price, price note, acreage, property type, status, source URL, notes.
- UNDERWRITE (Wholesale Calculator): ARV, repairs, closing/other costs and assignment fee produce the
  65%, 70% and 75% investor MAO and your max acquisition price. Pick a lead to load/save its numbers.
- MATCH (Buyer Match): compares a lead with Buyer Vault profiles (geography, property type, price range,
  acreage). Results are only POSSIBLE MATCHES. VERIFIED BUYER INTEREST exists only when you record a
  buyer's response yourself (with how and when you confirmed it).
- APPROVE (Approval): due-diligence checklist plus a final human approval stage. Approval is blocked until
  every required item is Done (or N/A with a note) and you confirm you reviewed it personally.
- Buyer Vault: your own buyer profiles (nothing is preloaded).
- Dashboard: counts, the four workflow buttons, and Backup (export/import JSON, restore sample records).

PUBLISH / UPDATE WITH GITHUB PAGES
1. Open your existing repository on github.com.
2. Click Add file > Upload files.
3. Drag in ALL files from inside this folder (index.html, manifest.json, sw.js, the three icon-*.png
   files and README.txt). They must sit in the repository root, not inside another folder.
   Same file names will be replaced. Keep the existing file names exactly.
4. Commit changes. Wait 1-2 minutes for Pages to redeploy.
5. Open your Pages URL and do a hard refresh (desktop: Ctrl+Shift+R). On Android Chrome, reload once or
   twice; the new service worker takes over on the next load. If the old version still shows, clear the
   site data for the page once (Chrome > Site settings) - your saved leads live in this browser storage,
   so Export a backup from the Dashboard first.
6. Repository Settings > Pages should already be set to Deploy from a branch: main, folder /(root).
7. Android: Chrome menu > Install app (or Add to Home screen).

IMPORTANT
This is a front-end prototype. It does not connect to property feeds, MLS, county records, title data,
comps, buyers, financing or CRM services, and it does not contact anyone. Sample properties are
unverified starter examples. All data you enter is stored only in this browser on this device and does
not sync between devices; use Export backup / Import backup to move or protect it. Screening
calculations are not an appraisal, legal advice, financing approval or proof of profit. Verify all facts
and get professional review (attorney, title company) before acting.
