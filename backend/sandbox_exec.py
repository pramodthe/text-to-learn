"""Shared helpers for sandboxed exec() (no __import__)."""

from __future__ import annotations


def strip_import_lines(code: str) -> str:
    """Remove import/from blocks so exec() works without __import__ (names are pre-injected)."""
    lines = code.splitlines()
    out: list[str] = []
    i = 0
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("import "):
            i += 1
            continue
        if s.startswith("from ") and " import " in s:
            depth = s.count("(") - s.count(")")
            i += 1
            while i < len(lines) and depth > 0:
                depth += lines[i].count("(") - lines[i].count(")")
                i += 1
            continue
        out.append(lines[i])
        i += 1
    return "\n".join(out)
