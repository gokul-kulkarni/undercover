"""The UnderCover backend."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from backend.db import init_db
from backend.insights import router as insights
from backend.reads import router as reads
from backend.writes import router as writes


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Create and seed the database on startup."""
    init_db()
    yield


app = FastAPI(title="UnderCover", lifespan=lifespan)
app.include_router(reads)
app.include_router(writes)
app.include_router(insights)


@app.get("/api/health", operation_id="health")
def health() -> dict[str, str]:
    """Check that the backend is running."""
    return {"status": "ok"}
