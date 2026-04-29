"""FastAPI app: AG-UI SSE endpoint backed by a LangGraph (LangChain) agent."""

from __future__ import annotations

import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from ag_ui.core.types import RunAgentInput
from ag_ui_langgraph import add_langgraph_fastapi_endpoint

from agent_graph import build_langgraph_agent

load_dotenv()

app = FastAPI(title="AG-UI LangGraph demo")

_frontend = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
# Support both the old Vite frontend and the new Next.js frontend during migration.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        _frontend,
        "http://127.0.0.1:3000",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if os.getenv("OPENAI_API_KEY", "").strip():
    add_langgraph_fastapi_endpoint(app, build_langgraph_agent(), "/agent")
else:

    @app.get("/agent/health")
    def agent_health_without_llm():
        """Same path as add_langgraph_fastapi_endpoint when the full agent is mounted."""
        return {
            "status": "ok",
            "agent": {"name": "offline"},
            "detail": "Set OPENAI_API_KEY in backend/.env to enable the LangGraph agent.",
        }

    @app.post("/agent")
    async def agent_missing_configuration(_: RunAgentInput):
        raise HTTPException(
            status_code=503,
            detail="Set OPENAI_API_KEY in backend/.env (see backend/.env.example).",
        )


@app.get("/health")
def health():
    return {"status": "ok"}
