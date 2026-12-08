# Status

Building the claims pilot (`docs/PLAN.md`). Done so far:

- `backend/`: SQLite database seeded from `data/` on first start (never `data/evals/`), with read operations for claims, policies, customers, plans, handlers, the policy wording and the agent's instructions.
- Claim states: `waiting`, `in_progress`, `awaiting_sign_off`, `decided`. Write operations: start, record decision, pay, sign off, add and list steps. `pay_claim` returns 409 for a payout over $1,000 until a handler has signed off.
- `agent/`: `run(claim_id, thread_id)` works one claim with tools for the claim, policy, customer, decision and payment, all through the backend API. It gets its instructions and the policy wording from the backend and posts every tool call and result as a step.
- `dashboard/`: the claims queue (refreshes every 3 seconds) and a page for each claim with the story, items, documents, policy, customer history and the agent's decision. The claim page polls every 2 seconds while the claim is waiting or in progress and shows the agent's steps live. A claim waiting for sign-off has a handler picker and a sign-off button. `#/instructions` shows the agent's instructions read only. Routes are hash based: `#/`, `#/claims/CLM-1001` and `#/instructions`. Brand fonts and colors, light and dark.
- `e2e/`: the skeleton health test.

## Commands

- `npm run dev`: backend on :8000 and dashboard on :5173
- `uv run -m backend.seed`: rebuild the database
- `uv run -m agent`: work every waiting claim in queue order. `uv run -m agent CLM-1001`: work one claim. Needs `OPENROUTER_API_KEY` in `.env` and the backend running.
- `npm run check`: every check
