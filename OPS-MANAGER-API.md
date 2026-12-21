# HouseChaser Operations Manager API

The Operations Center uses the existing `housechaser-scout` Cloudflare Worker and its `SCOUT_KV` binding. It does not require a second database.

## Deploy

1. Open the Cloudflare Worker named `housechaser-scout`.
2. Replace its code with the current `scout-worker.js` from this repository.
3. Confirm the Worker has the `SCOUT_KV` KV binding and the `SCOUT_API_TOKEN` secret.
4. Deploy the Worker.
5. Open the Operations Center and enter the Worker base URL and the same `SCOUT_API_TOKEN`.
6. Click **Connect & sync**. A successful connection displays **CLOUD CONNECTED**.

The existing `wrangler.toml` already declares the `SCOUT_KV` binding and scheduled Scout trigger. Do not create a new KV namespace if the existing binding is already working.

## API routes

All routes below require the `X-Scout-Token` header.

- `GET /api/ops/state`: read shared operations state.
- `PUT /api/ops/state`: replace shared state. Body must contain `tasks`, `stages`, and `audit` arrays.
- `POST /api/ops/report`: submit an agent report for an existing task.

Example agent report:

```json
{
  "taskId": "op_task_id",
  "status": "Blocked",
  "agent": "Underwriting Agent",
  "blocker": "Two recent comparable sales could not be verified.",
  "evidence": "Checked the county assessor and the available public listing source.",
  "nextAction": "Request a comp review from the Operations Manager."
}
```

Allowed statuses are `Queued`, `In progress`, `Blocked`, `Awaiting Curtis`, and `Completed`. A completion report must include evidence. Blocked reports are added to the shared escalation log. Reports marked `Awaiting Curtis` are promoted to critical priority.

## Current boundaries

- Shared task data is stored in Cloudflare KV and the dashboard polls for updates every 20 seconds.
- The Worker provides the agent-report endpoint, but autonomous AI agents are not yet connected to it.
- KV is eventually consistent and this first version uses last-write-wins updates. Avoid simultaneous edits to the same task from multiple devices until stronger concurrency controls are added.
- The API token is stored in the browser's local storage after connection. Use a dedicated token and rotate it if the browser profile is shared or compromised.
- This is an operations workflow tool, not a substitute for human approval of offers, contracts, signatures, legal decisions, or financial commitments.
