"""Execute sandboxed Python that builds a Plotly Figure; return standalone HTML for an iframe (Plotly.js via CDN).

Registered in `agent_graph.show_interactive_chart` — preferred for rich teaching charts (zoom, pan, tooltips, 3D).
"""

from __future__ import annotations

import math
import random
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeout
from typing import Any

import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from plotly.graph_objects import Figure

from sandbox_exec import strip_import_lines

_MAX_CODE_LEN = 20_000
_MAX_HTML_LEN = 900_000
_TIMEOUT_SEC = 20

_SAFE_BUILTINS: dict[str, Any] = {
    "abs": abs,
    "all": all,
    "any": any,
    "bool": bool,
    "dict": dict,
    "enumerate": enumerate,
    "filter": filter,
    "float": float,
    "format": format,
    "frozenset": frozenset,
    "int": int,
    "isinstance": isinstance,
    "len": len,
    "list": list,
    "map": map,
    "max": max,
    "min": min,
    "pow": pow,
    "range": range,
    "reversed": reversed,
    "round": round,
    "set": set,
    "slice": slice,
    "sorted": sorted,
    "str": str,
    "sum": sum,
    "tuple": tuple,
    "zip": zip,
    "True": True,
    "False": False,
    "None": None,
}


def _exec_to_html(code: str) -> str:
    ns: dict[str, Any] = {
        "__builtins__": _SAFE_BUILTINS,
        "np": np,
        "pd": pd,
        "go": go,
        "px": px,
        "math": math,
        "random": random,
    }
    cleaned = strip_import_lines(code.strip())
    if not cleaned.strip():
        raise ValueError(
            "After removing import lines, code is empty. Use np, go, px, math, random directly "
            "(they are injected; do not use import)."
        )
    try:
        exec(compile(cleaned, "<plotly>", "exec"), ns, ns)
    except ImportError as e:
        if "__import__" in str(e) or "import" in str(e).lower():
            raise ValueError(
                "Import statements are not allowed in the sandbox. Use the injected names: "
                "np, pd, go, px, math, random — e.g. `x = np.linspace(0, 1, 100)` without importing."
            ) from e
        raise
    fig = ns.get("fig")
    if fig is None:
        raise ValueError(
            "Code must assign a plotly.graph_objects.Figure to `fig` "
            "(e.g. `fig = go.Figure(...)` or `fig = px.line(...)`)."
        )
    if not isinstance(fig, Figure):
        raise ValueError("`fig` must be a plotly.graph_objects.Figure.")
    html = fig.to_html(
        include_plotlyjs="cdn",
        full_html=True,
        config={"responsive": True, "displayModeBar": True},
    )
    if len(html) > _MAX_HTML_LEN:
        raise ValueError(
            f"Generated HTML is too large ({len(html)} chars, max {_MAX_HTML_LEN}). "
            "Use fewer points or a simpler chart."
        )
    return html


def execute_plotly_iframe_html(code: str) -> str:
    """Return a full HTML document string suitable for iframe srcDoc."""
    if len(code) > _MAX_CODE_LEN:
        raise ValueError(f"Code exceeds maximum length ({_MAX_CODE_LEN} characters).")

    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(_exec_to_html, code)
        try:
            return future.result(timeout=_TIMEOUT_SEC)
        except FuturesTimeout:
            raise TimeoutError(
                f"Plotly code exceeded {_TIMEOUT_SEC}s; simplify the chart or reduce data size."
            ) from None
