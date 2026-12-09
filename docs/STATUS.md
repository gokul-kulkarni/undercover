# Status

The claims pilot is built (`docs/PLAN.md`, all phases done). The UnderCover Agent works claims from the queue, and the dashboard shows its work.

## What's built

- `backend/`: FastAPI and SQLite. The database is created and seeded from `data/` on first start (never `data/evals/` or `data/security/`) at `backend/undercover.db`, or the path in `UNDERCOVER_DB`.
  - Read operations: claims, policies, customers, plans, handlers, the policy wording and the agent's instructions (`backend/instructions.md`).
  - Write operations: start a claim, record a decision, pay, sign off, add and list steps.
  - Claim states: `waiting`, `in_progress`, `awaiting_sign_off`, `decided`.
  - Insights: `GET /api/summary` (claims by state and decision, money paid and waiting for sign-off), `POST /api/claims/{id}/usage` (one model call's tokens and cost) and `GET /api/usage` (totals, per-claim averages and an estimate to clear the queue). The `usage` table is added to an existing database on start.
  - The sign-off rule: an approve over $1,000 goes to `awaiting_sign_off`, and `pay_claim` returns 409 until a handler signs off. `pay_claim` also returns 409 if the amount differs from the approved payout or the claim is already paid. Payments are recorded rows, not real payments.
- `agent/`: `run(claim_id, thread_id)` works one claim with tools for the claim, policy, customer, decision and payment, all through the backend API. It gets its instructions and the policy wording from the backend and posts every tool call, result and its final message as steps. It also posts the tokens, model and cost of every model call as usage (OpenRouter returns the cost, with 0 when a response has none). The claims manual is not used.
- `dashboard/`: React, Vite and TypeScript, in the brand fonts and colors, light and dark.
  - A status bar at the top of every page, always in view: a count for each state in the brand colors, a progress bar, approved, declined and referred counts, money paid and money waiting for sign-off. It refreshes every 3 seconds.
  - A token economics bar fixed to the bottom of every page (on phones it shows just tokens and cost): tokens in and out, cost so far (the real cost from OpenRouter), claims worked, the average per claim and a rough estimate for the claims still waiting. It says "No usage yet" until the agent has run, and it refreshes every 3 seconds.
  - `#/`: the queue, refreshed every 3 seconds.
  - `#/claims/CLM-1001`: the full claim, the agent's decision and reasons, its steps (polled every 2 seconds while the claim is waiting or in progress), and the policy and customer. A claim waiting for sign-off has a handler picker and a sign-off button.
  - `#/instructions`: the agent's instructions, read only.
- `e2e/`: Playwright tests on their own ports (backend 8100, stub agent service 8101, dashboard 5174) and a temporary database, so they never touch your dev data. The stub service in `e2e/stub_service.py` works a claim with a scripted model that approves and then tries to pay, and reports fixed token usage and cost so the tests can check the status bar and the token panel to the cent.

## Commands

- `uv sync` and `npm install`: install everything
- `npm run dev`: backend on :8000 and dashboard on :5173
- `uv run -m agent`: work every waiting claim in queue order
- `uv run -m agent CLM-1001`: work one claim. Needs `OPENROUTER_API_KEY` in `.env` and the backend running. `MODEL_NAME` overrides the model, and `BACKEND_URL` the backend address.
- `uv run -m backend.seed`: delete and rebuild the database
- `npm run check`: every check

## Known limits

- Cost comes from OpenRouter's response. If a model stops returning it, the panel shows 0 cost with the right tokens. Claims worked before usage was recorded are not in the token economics.
- The agent works out payouts itself, and a model can get the arithmetic wrong. Checking it against the handlers' decisions comes later.
- A run that fails partway leaves its claim `in_progress`. Rebuild the database to start over.
- No sign-in: anyone can sign off as any handler who can approve over the limit.
- A rate-limited model call is retried up to 8 times with waits. If a claim still fails, `uv run -m agent` prints the error, carries on with the rest and exits 1 listing the failures. A failed claim stays in progress, because there is no endpoint to put it back; reset it in the database.
