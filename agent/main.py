"""The UnderCover Agent."""

import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.language_models import BaseChatModel
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

from agent.client import call
from agent.steps import StepLogger
from agent.tools import TOOLS

load_dotenv(override=True)

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openai/gpt-6-luna"
# New OpenRouter accounts allow about 20 requests a minute. On a 429 the client
# waits and tries again; this many tries covers a few minutes of waiting.
MAX_RETRIES = 8


def model() -> ChatOpenAI:
    """Return the model named in MODEL_NAME, or GPT-6 Luna by default."""
    name = os.getenv("MODEL_NAME")
    return ChatOpenAI(
        model=name or DEFAULT_MODEL,
        base_url=OPENROUTER_BASE_URL,
        api_key=SecretStr(os.environ["OPENROUTER_API_KEY"]),
        reasoning_effort=None if name else "low",
        extra_body={"usage": {"include": True}},
        max_retries=MAX_RETRIES,
    )


def system_prompt() -> str:
    """Build the prompt from the backend's instructions and the policy wording."""
    instructions = call("GET", "/api/instructions")["text"]
    wording = call("GET", "/api/policy-wording")["text"]
    return f"{instructions}\n\n# Policy wording\n\n{wording}"


def run(claim_id: str, thread_id: str, llm: BaseChatModel | None = None) -> str:
    """Work one claim and return the agent's final reply."""
    call("POST", f"/api/claims/{claim_id}/start")
    logger = StepLogger(claim_id, thread_id)
    agent = create_agent(llm or model(), tools=TOOLS, system_prompt=system_prompt())
    result = agent.invoke(
        {"messages": [{"role": "user", "content": f"Claim {claim_id}"}]},
        config={"configurable": {"thread_id": thread_id}, "callbacks": [logger]},
    )
    reply = result["messages"][-1].text
    logger.log("message", reply)
    return reply
