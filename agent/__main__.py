"""Work claims from the command line.

uv run -m agent            every waiting claim, in queue order
uv run -m agent CLM-1001   one claim
"""

import sys
import uuid

from agent.client import call
from agent.main import run


def main(argv: list[str]) -> None:
    """Work the claim named in argv, or every waiting claim."""
    if argv:
        claim_ids = argv
    else:
        claims = call("GET", "/api/claims")
        claim_ids = [c["claim_id"] for c in claims if c["status"] == "waiting"]
    for claim_id in claim_ids:
        print(f"{claim_id}: {run(claim_id, f'{claim_id}-{uuid.uuid4().hex[:8]}')}\n")


if __name__ == "__main__":
    main(sys.argv[1:])
