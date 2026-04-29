"""LangChain agent: quiz + A2UI + Plotly iframe charts over AG-UI shared state."""

from __future__ import annotations

import os
import random
from typing import Annotated, Any

from langchain.agents import create_agent
from langchain.agents.middleware.types import AgentMiddleware, AgentState
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import InjectedToolCallId, tool
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import MemorySaver
from langgraph.runtime import Runtime
from langgraph.types import Command
from typing_extensions import NotRequired

from ag_ui_langgraph import LangGraphAgent

from a2ui_messages import (
    build_3d_builder_surface_messages,
    build_calculator_surface_messages,
    build_demo_surface_messages,
)
from plotly_iframe_html import execute_plotly_iframe_html


def _last_wins(left: Any, right: Any) -> Any:
    """LangGraph reducer: parallel tool calls may write the same key in one step — keep one value."""
    if right is not None:
        return right
    return left


def _extend_list(left: Any, right: Any) -> list[Any]:
    """LangGraph reducer: append right list onto left list."""
    base = list(left) if isinstance(left, list) else []
    if isinstance(right, list):
        return base + right
    return base


class SharedDemoState(AgentState[None]):
    """Checkpointed fields streamed to the client as AG-UI state snapshots."""

    quiz: NotRequired[dict[str, Any]]
    """{title, questions:[{prompt, choices, correct_index}], created: bool}"""

    a2ui_messages: NotRequired[Annotated[list[dict[str, Any]], _last_wins]]
    """Latest A2UI v0.9 server→client messages for the React MessageProcessor."""
    scene_3d: NotRequired[Annotated[dict[str, Any], _last_wins]]
    """{title, objects:[{id,shape,color,size,position}], updated} consumed by Scene3DPanel."""
    chart_iframe: NotRequired[Annotated[dict[str, Any], _last_wins]]
    """{title, html: standalone Plotly HTML, updated} — rendered in a sandboxed iframe (Plotly.js CDN)."""
    iframe_tabs: NotRequired[Annotated[list[dict[str, Any]], _extend_list]]
    """Append-only tab history: [{id,title,html,kind,created_at,updated}]"""
    active_iframe_tab_id: NotRequired[Annotated[str, _last_wins]]
    """The active tab id selected in the iframe workspace."""


class _ClearStaleA2UIMiddleware(AgentMiddleware[SharedDemoState, None, Any]):
    """Reset A2UI panel state for each new *chat* user turn.

    `a2ui_messages` is merged with _last_wins, so it otherwise stays in checkpointed
    state forever and the client would show the A2UI card on every later response.
    A2UI button follow-ups send HumanMessages that start with `A2UI ` — we keep
    existing messages for those runs so the calculator / builder surface stays mounted.
    """

    state_schema = SharedDemoState  # type: ignore[assignment]

    def __init__(self) -> None:
        super().__init__()
        self.tools = []

    def _clear_if_non_a2ui_followup(self, state: SharedDemoState) -> dict[str, Any] | None:
        messages = state.get("messages") or []
        for m in reversed(messages):
            if not isinstance(m, HumanMessage):
                continue
            content = m.content
            text = content.strip() if isinstance(content, str) else ""
            if text.startswith("A2UI "):
                return None
            return {"a2ui_messages": []}
        return {"a2ui_messages": []}

    def before_agent(
        self, state: SharedDemoState, runtime: Runtime[None]
    ) -> dict[str, Any] | None:
        return self._clear_if_non_a2ui_followup(state)

    async def abefore_agent(
        self, state: SharedDemoState, runtime: Runtime[None]
    ) -> dict[str, Any] | None:
        return self._clear_if_non_a2ui_followup(state)


def _normalize_questions(raw: list[dict]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for i, q in enumerate(raw):
        prompt = str(q.get("prompt", "")).strip()
        choices = q.get("choices") or []
        if not isinstance(choices, list) or len(choices) < 2:
            raise ValueError(f"Question {i} needs at least two string choices")
        choices = [str(c) for c in choices]
        ci = q.get("correct_index")
        if not isinstance(ci, int) or ci < 0 or ci >= len(choices):
            raise ValueError(f"Question {i} needs a valid correct_index")
        out.append({"prompt": prompt, "choices": choices, "correct_index": ci})
    if not out:
        raise ValueError("Need at least one question")
    return out


def _normalize_shape_name(raw: str) -> str | None:
    """Map LLM output to cube | sphere | cylinder (handles 'Box', '3D sphere', etc.)."""
    s = raw.strip().lower()
    if not s:
        return None
    # Longer tokens first so "cylinder" beats "cube" substrings if any overlap (none here)
    for name in ("cylinder", "sphere", "cube"):
        if name in s:
            return name
    aliases = {
        "box": "cube",
        "block": "cube",
        "rect": "cube",
        "ball": "sphere",
        "orb": "sphere",
        "tube": "cylinder",
        "pipe": "cylinder",
        "can": "cylinder",
    }
    first = s.split()[0] if s.split() else s
    return aliases.get(first)


def _make_shape(
    shape: str,
    color: str,
    x: float,
    y: float,
    z: float,
    size: float,
    shape_id: str | None = None,
) -> dict[str, Any]:
    return {
        "id": shape_id or f"{shape}-{random.randint(1000, 9999)}",
        "shape": shape,
        "color": color,
        "size": max(0.2, float(size)),
        "position": [float(x), float(y), float(z)],
    }


def _random_color() -> str:
    palette = [
        "#4f46e5",
        "#10b981",
        "#f97316",
        "#ef4444",
        "#0ea5e9",
        "#a855f7",
    ]
    return random.choice(palette)


@tool
def create_quiz(quiz_title: str, questions: list[dict], tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
    """Create a multiple-choice quiz shown in the app. Each question must include: prompt (str), choices (list of str), correct_index (int index into choices)."""
    normalized = _normalize_questions(questions)
    payload = {
        "title": quiz_title.strip() or "Quiz",
        "questions": normalized,
        "created": True,
    }
    return Command(
        update={
            "quiz": payload,
            "messages": [
                ToolMessage(
                    content=f"Quiz “{payload['title']}” created with {len(normalized)} question(s).",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def show_a2ui_demo_card(tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
    """Show the A2UI demo surface (declarative JSON + basic catalog) in the A2UI panel. Call when the user wants to see A2UI or generative UI."""
    return Command(
        update={
            "a2ui_messages": build_demo_surface_messages(),
            "messages": [
                ToolMessage(
                    content="A2UI demo surface queued for the client renderer.",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def show_a2ui_calculator(tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
    """Show an interactive calculator in the A2UI panel."""
    return Command(
        update={
            "a2ui_messages": build_calculator_surface_messages(),
            "messages": [
                ToolMessage(
                    content="A2UI calculator surface queued for the client renderer.",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def show_a2ui_3d_builder(tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
    """Show A2UI controls and an empty 3D scene; user/agent adds shapes via tools or A2UI actions."""
    return Command(
        update={
            "a2ui_messages": build_3d_builder_surface_messages(),
            "scene_3d": {
                "title": "A2UI 3D Builder",
                "objects": [],
                "updated": random.randint(1000, 9999),
            },
            "messages": [
                ToolMessage(
                    content=(
                        "A2UI 3D builder is ready (empty scene). "
                        "Populate scene_3d with set_scene_3d, handle_scene_action, or add_scene_shape."
                    ),
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def add_scene_shape(
    shape: str,
    color: str,
    x: float,
    y: float,
    z: float,
    size: float,
    tool_call_id: Annotated[str, InjectedToolCallId],
) -> Command:
    """Set scene_3d to a single shape (quick placement). shape must be cube, sphere, or cylinder."""
    shape_name = _normalize_shape_name(shape) or shape.strip().lower()
    if shape_name not in {"cube", "sphere", "cylinder"}:
        raise ValueError("shape must be one of: cube, sphere, cylinder (or common alias like box, ball, tube)")
    payload = _make_shape(shape_name, color.strip() or "#64748b", x, y, z, size)
    return Command(
        update={
            "scene_3d": {
                "title": "A2UI 3D Builder",
                "objects": [payload],
                "updated": random.randint(1000, 9999),
            },
            "messages": [
                ToolMessage(
                    content=f"Placed {shape_name} at ({x}, {y}, {z}).",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def set_scene_3d(
    scene_title: str,
    objects: list[dict],
    tool_call_id: Annotated[str, InjectedToolCallId],
) -> Command:
    """Replace scene_3d with the supplied objects list."""
    normalized: list[dict[str, Any]] = []
    for i, obj in enumerate(objects):
        raw_shape = str(obj.get("shape", ""))
        shape = _normalize_shape_name(raw_shape) or raw_shape.strip().lower()
        if shape not in {"cube", "sphere", "cylinder"}:
            raise ValueError(
                f"Object {i} has invalid shape {raw_shape!r}; use cube, sphere, or cylinder "
                "(aliases: box→cube, ball→sphere, tube/pipe→cylinder)."
            )
        position = obj.get("position") or [0, 0.5, 0]
        if not isinstance(position, list) or len(position) != 3:
            raise ValueError(f"Object {i} needs a position [x,y,z]")
        normalized.append(
            _make_shape(
                shape=shape,
                color=str(obj.get("color", "#64748b")),
                x=float(position[0]),
                y=float(position[1]),
                z=float(position[2]),
                size=float(obj.get("size", 1)),
                shape_id=str(obj.get("id")) if obj.get("id") else None,
            )
        )
    return Command(
        update={
            "scene_3d": {
                "title": scene_title.strip() or "A2UI 3D Scene",
                "objects": normalized,
                "updated": random.randint(1000, 9999),
            },
            "messages": [
                ToolMessage(
                    content=f"3D scene replaced with {len(normalized)} object(s).",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def clear_scene_3d(tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
    """Clear all objects in scene_3d."""
    return Command(
        update={
            "scene_3d": {
                "title": "A2UI 3D Builder",
                "objects": [],
                "updated": random.randint(1000, 9999),
            },
            "messages": [
                ToolMessage(
                    content="Cleared the 3D scene.",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def show_interactive_chart(
    python_code: str,
    chart_title: str,
    tool_call_id: Annotated[str, InjectedToolCallId],
) -> Command:
    """Build an interactive Plotly figure on the server; HTML is streamed to the client iframe (Plotly.js via CDN).

    Assign `fig` to a plotly.graph_objects.Figure or plotly.express result. Pre-bound: go, px, np, pd, math, random.
    No import statements (they are stripped). Prefer clear axis titles and modest point counts for 3D.
    """
    html = execute_plotly_iframe_html(python_code)
    title = chart_title.strip() or "Chart"
    tab_id = f"iframe-{random.randint(100000, 999999)}"
    stamp = random.randint(1000, 9999)
    tab_entry = {
        "id": tab_id,
        "title": title,
        "html": html,
        "kind": "plotly_chart",
        "created_at": stamp,
        "updated": stamp,
    }
    return Command(
        update={
            "chart_iframe": {
                "title": title,
                "html": html,
                "updated": random.randint(1000, 9999),
            },
            "iframe_tabs": [tab_entry],
            "active_iframe_tab_id": tab_id,
            "messages": [
                ToolMessage(
                    content=(
                        f"Interactive chart “{title}” is ready as a new iframe tab "
                        f"({tab_id}) with zoom/pan in the Plotly toolbar."
                    ),
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def set_active_iframe_tab(
    tab_id: str,
    tool_call_id: Annotated[str, InjectedToolCallId],
) -> Command:
    """Set active iframe tab id in shared state. Pass the tab id from iframe_tabs[].id."""
    needle = tab_id.strip()
    if not needle:
        raise ValueError("tab_id cannot be empty.")
    return Command(
        update={
            "active_iframe_tab_id": needle,
            "messages": [
                ToolMessage(
                    content=f"Set active iframe tab to {needle!r}.",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


@tool
def handle_scene_action(action: str, tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
    """Handle A2UI scene action names like agui.scene_add_cube and output a demo scene."""
    a = action.strip().lower()
    if "agui.scene_add_cube" in a:
        objects = [_make_shape("cube", _random_color(), 0, 0.5, 0, 1.0)]
    elif "agui.scene_add_sphere" in a:
        objects = [_make_shape("sphere", _random_color(), 0, 0.6, 0, 1.0)]
    elif "agui.scene_add_cylinder" in a:
        objects = [_make_shape("cylinder", _random_color(), 0, 0.6, 0, 1.0)]
    elif "agui.scene_build_tower" in a:
        objects = [
            _make_shape("cube", "#4f46e5", 0, 0.5, 0, 1.0, "tower-1"),
            _make_shape("cube", "#10b981", 0, 1.6, 0, 1.0, "tower-2"),
            _make_shape("cube", "#f97316", 0, 2.7, 0, 1.0, "tower-3"),
            _make_shape("sphere", "#ef4444", 0, 3.6, 0, 0.9, "tower-top"),
        ]
    elif "agui.scene_shuffle_colors" in a:
        objects = [
            _make_shape("cube", _random_color(), -1.4, 0.5, 0.3, 1.0, "mix-1"),
            _make_shape("sphere", _random_color(), 0.0, 0.65, 0.0, 1.0, "mix-2"),
            _make_shape("cylinder", _random_color(), 1.4, 0.6, -0.2, 1.0, "mix-3"),
        ]
    elif "agui.scene_clear" in a:
        objects = []
    else:
        raise ValueError("Unsupported scene action")

    return Command(
        update={
            "scene_3d": {
                "title": "A2UI 3D Builder",
                "objects": objects,
                "updated": random.randint(1000, 9999),
            },
            "messages": [
                ToolMessage(
                    content=f"Handled scene action: {action}",
                    tool_call_id=tool_call_id,
                )
            ],
        }
    )


def build_langgraph_agent() -> LangGraphAgent:
    if not os.getenv("OPENAI_API_KEY", "").strip():
        raise RuntimeError(
            "OPENAI_API_KEY is not set. Copy backend/.env.example to backend/.env."
        )
    model_name = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    base_url = os.getenv("OPENAI_BASE_URL", "").strip() or None
    llm = ChatOpenAI(model=model_name, temperature=0.3, base_url=base_url)
    graph = create_agent(
        llm,
        [
            create_quiz,
            show_a2ui_demo_card,
            show_a2ui_calculator,
            show_a2ui_3d_builder,
            show_interactive_chart,
            set_active_iframe_tab,
            handle_scene_action,
            add_scene_shape,
            set_scene_3d,
            clear_scene_3d,
        ],
        middleware=[_ClearStaleA2UIMiddleware()],
        system_prompt=(
            "You help the user run demos over AG-UI shared state.\n"
            "1) Quiz: When asked for a quiz, call create_quiz with a short title and a list of "
            "questions. Each question needs prompt, choices (2–5 strings), and correct_index.\n"
            "2) A2UI Demo Card: When the user wants to see A2UI / generative UI / the declarative demo, "
            "call show_a2ui_demo_card.\n"
            "3) Calculator: When the user asks for a calculator (including typos), call show_a2ui_calculator.\n"
            "4) 3D Builder: If asked for 3D / lego / blocks / scene editor, call show_a2ui_3d_builder.\n"
            "5) Interactive charts: When the user asks to plot, graph, visualize data, or explain a concept with a chart, "
            "call show_interactive_chart. If you tell the user you will show an interactive chart or visualization, "
            "you must call show_interactive_chart in that same turn — prose alone does not render anything in the UI.\n"
            "   python_code must assign `fig` using go, px, np, pd "
            "(e.g. fig = go.Figure(...); fig.update_layout(...)). No imports — they are stripped.\n"
            "   Each show_interactive_chart call creates a new tab in iframe_tabs and makes it active.\n"
            "   If the user asks to open/switch to a previous interactive UI, use set_active_iframe_tab.\n"
            "6) Scene editing: Use set_scene_3d, add_scene_shape, and clear_scene_3d to modify scene_3d.\n"
            "   In set_scene_3d.objects[].shape use only cube, sphere, or cylinder (not 'rect' or 'mesh').\n"
            "7) For A2UI action text like agui.scene_add_cube, agui.scene_add_sphere, agui.scene_add_cylinder, "
            "agui.scene_build_tower, agui.scene_shuffle_colors, agui.scene_clear, call handle_scene_action.\n"
            "   Prefer ONE scene-related tool per turn (avoid calling show_a2ui_3d_builder and handle_scene_action together).\n"
            "Keep tool arguments valid JSON-serializable structures."
        ),
        state_schema=SharedDemoState,
        checkpointer=MemorySaver(),
    )
    return LangGraphAgent(
        name="quiz_a2ui_demo",
        description="Quiz + A2UI + Plotly iframe demos.",
        graph=graph,
    )
