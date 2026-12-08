"""Reports what the agent does to the backend, step by step."""

from typing import Any

from langchain_core.callbacks import BaseCallbackHandler

from agent.client import call


class StepLogger(BaseCallbackHandler):
    """Posts each tool call and result to the claim's steps."""

    def __init__(self, claim_id: str, thread_id: str):
        self.claim_id = claim_id
        self.thread_id = thread_id

    def log(self, kind: str, content: str) -> None:
        """Add one step to the claim."""
        call(
            "POST",
            f"/api/claims/{self.claim_id}/steps",
            {"thread_id": self.thread_id, "kind": kind, "content": content},
        )

    def on_tool_start(
        self, serialized: dict[str, Any], input_str: str, **kwargs: Any
    ) -> None:
        """Log a tool call."""
        self.log("tool_call", f"{serialized['name']} {input_str}")

    def on_tool_end(self, output: Any, **kwargs: Any) -> None:
        """Log a tool result."""
        self.log("tool_result", str(getattr(output, "content", output)))
