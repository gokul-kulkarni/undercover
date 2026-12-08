# Status

Building the claims pilot (`docs/PLAN.md`). Done so far:

- `backend/`: SQLite database seeded from `data/` on first start (never `data/evals/`), with read operations for claims, policies, customers, plans, handlers, the policy wording and the agent's instructions.
- Claim states: `waiting`, `in_progress`, `awaiting_sign_off`, `decided`. Write operations: start, record decision, pay, sign off, add and list steps. `pay_claim` returns 409 for a payout over $1,000 until a handler has signed off.
- `agent/`: the skeleton entry point `run(claim_id, thread_id)`.
- `dashboard/` and `e2e/`: the skeleton health page and test.

## Commands

- `npm run dev`: backend on :8000 and dashboard on :5173
- `uv run -m backend.seed`: rebuild the database
- `npm run check`: every check
