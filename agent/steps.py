"""Reports what the agent does and what it costs to the backend."""

from typing import Any

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, LLMResult

from agent.client import call


class StepLogger(BaseCallbackHandler):
    """Posts each tool call and result as a step, and each model call's usage."""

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

    def on_llm_end(self, response: LLMResult, **kwargs: Any) -> None:
        """Log the tokens and cost of a model call."""
        generation = response.generations[0][0]
        if not isinstance(generation, ChatGeneration):
            return
        message = generation.message
        if not isinstance(message, AIMessage):
            return
        tokens = message.usage_metadata
        token_usage = message.response_metadata.get("token_usage", {})
        call(
            "POST",
            f"/api/claims/{self.claim_id}/usage",
            {
                "thread_id": self.thread_id,
                "model": message.response_metadata.get("model_name", "unknown"),
                "input_tokens": tokens["input_tokens"] if tokens else 0,
                "output_tokens": tokens["output_tokens"] if tokens else 0,
                "cost": token_usage.get("cost") or 0,
            },
        )
