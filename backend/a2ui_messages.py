"""Static A2UI v0.9 message bundles for the demo (basic catalog)."""

from __future__ import annotations

# Must match @a2ui/react basicCatalog.id
CATALOG_ID = "https://a2ui.org/specification/v0_9/basic_catalog.json"
SURFACE_ID = "agui-demo"


def build_demo_surface_messages() -> list[dict]:
    """Card + text + button; data model binds /blurb; button dispatches a named client event."""
    return [
        {"version": "v0.9", "deleteSurface": {"surfaceId": SURFACE_ID}},
        {
            "version": "v0.9",
            "createSurface": {
                "surfaceId": SURFACE_ID,
                "catalogId": CATALOG_ID,
                "sendDataModel": True,
            },
        },
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": SURFACE_ID,
                "components": [
                    {
                        "id": "root",
                        "component": "Column",
                        "children": ["card1"],
                    },
                    {
                        "id": "card1",
                        "component": "Card",
                        "child": "inner",
                    },
                    {
                        "id": "inner",
                        "component": "Column",
                        "children": ["title", "blurb", "btn"],
                    },
                    {
                        "id": "title",
                        "component": "Text",
                        "text": "A2UI in action",
                        "variant": "h2",
                    },
                    {
                        "id": "blurb",
                        "component": "Text",
                        "text": {"path": "/blurb"},
                    },
                    {
                        "id": "btn",
                        "component": "Button",
                        "child": "btn_label",
                        "variant": "primary",
                        "action": {
                            "event": {
                                "name": "agui.a2ui_ping",
                                "context": {"source": "demo_button"},
                            }
                        },
                    },
                    {
                        "id": "btn_label",
                        "component": "Text",
                        "text": "Send ping to agent",
                    },
                ],
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": SURFACE_ID,
                "path": "/",
                "value": {
                    "blurb": (
                        "This surface is declarative JSON (v0.9). The renderer is "
                        "@a2ui/react + MessageProcessor — not hand-written JSX for this layout. "
                        "Click the button to raise an action the host app forwards to the agent."
                    )
                },
            },
        },
    ]


def build_calculator_surface_messages() -> list[dict]:
    """A simple interactive calculator surface with button actions."""
    return [
        {"version": "v0.9", "deleteSurface": {"surfaceId": SURFACE_ID}},
        {
            "version": "v0.9",
            "createSurface": {
                "surfaceId": SURFACE_ID,
                "catalogId": CATALOG_ID,
                "sendDataModel": True,
            },
        },
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": SURFACE_ID,
                "components": [
                    {"id": "root", "component": "Column", "children": ["calc_card"]},
                    {"id": "calc_card", "component": "Card", "child": "calc_inner"},
                    {
                        "id": "calc_inner",
                        "component": "Column",
                        "children": [
                            "calc_title",
                            "calc_display",
                            "r1",
                            "r2",
                            "r3",
                            "r4",
                            "r5",
                        ],
                    },
                    {
                        "id": "calc_title",
                        "component": "Text",
                        "text": "A2UI Calculator",
                        "variant": "h2",
                    },
                    {
                        "id": "calc_display",
                        "component": "Text",
                        "text": {"path": "/display"},
                    },
                    {"id": "r1", "component": "Row", "children": ["k7", "k8", "k9", "kdiv"]},
                    {"id": "r2", "component": "Row", "children": ["k4", "k5", "k6", "kmul"]},
                    {"id": "r3", "component": "Row", "children": ["k1", "k2", "k3", "kminus"]},
                    {"id": "r4", "component": "Row", "children": ["k0", "kdot", "keq", "kplus"]},
                    {"id": "r5", "component": "Row", "children": ["kclear", "kback"]},
                    *_calc_button("k7", "7"),
                    *_calc_button("k8", "8"),
                    *_calc_button("k9", "9"),
                    *_calc_button("kdiv", "/"),
                    *_calc_button("k4", "4"),
                    *_calc_button("k5", "5"),
                    *_calc_button("k6", "6"),
                    *_calc_button("kmul", "*"),
                    *_calc_button("k1", "1"),
                    *_calc_button("k2", "2"),
                    *_calc_button("k3", "3"),
                    *_calc_button("kminus", "-"),
                    *_calc_button("k0", "0"),
                    *_calc_button("kdot", "."),
                    *_calc_button("keq", "="),
                    *_calc_button("kplus", "+"),
                    *_calc_button("kclear", "C"),
                    *_calc_button("kback", "⌫"),
                ],
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": SURFACE_ID,
                "path": "/",
                "value": {"display": "0"},
            },
        },
    ]


def build_3d_builder_surface_messages() -> list[dict]:
    """A2UI control surface for a LEGO-like 3D scene builder."""
    return [
        {"version": "v0.9", "deleteSurface": {"surfaceId": SURFACE_ID}},
        {
            "version": "v0.9",
            "createSurface": {
                "surfaceId": SURFACE_ID,
                "catalogId": CATALOG_ID,
                "sendDataModel": True,
            },
        },
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": SURFACE_ID,
                "components": [
                    {"id": "root", "component": "Column", "children": ["builder_card"]},
                    {"id": "builder_card", "component": "Card", "child": "builder_inner"},
                    {
                        "id": "builder_inner",
                        "component": "Column",
                        "children": [
                            "builder_title",
                            "builder_blurb",
                            "builder_r1",
                            "builder_r2",
                            "builder_tip",
                        ],
                    },
                    {
                        "id": "builder_title",
                        "component": "Text",
                        "text": "A2UI 3D Builder",
                        "variant": "h2",
                    },
                    {
                        "id": "builder_blurb",
                        "component": "Text",
                        "text": (
                            "Buttons below emit declarative actions. The agent updates scene_3d "
                            "state via tools; AG-UI streams it to the Three.js renderer."
                        ),
                    },
                    {
                        "id": "builder_r1",
                        "component": "Row",
                        "children": ["btn_cube", "btn_sphere", "btn_cylinder"],
                    },
                    {
                        "id": "builder_r2",
                        "component": "Row",
                        "children": ["btn_tower", "btn_shuffle", "btn_clear"],
                    },
                    {
                        "id": "builder_tip",
                        "component": "Text",
                        "text": {"path": "/status"},
                    },
                    *_event_button("btn_cube", "Add Cube", "agui.scene_add_cube"),
                    *_event_button("btn_sphere", "Add Sphere", "agui.scene_add_sphere"),
                    *_event_button("btn_cylinder", "Add Cylinder", "agui.scene_add_cylinder"),
                    *_event_button("btn_tower", "Build Tower", "agui.scene_build_tower"),
                    *_event_button("btn_shuffle", "Randomize Colors", "agui.scene_shuffle_colors"),
                    *_event_button("btn_clear", "Clear Scene", "agui.scene_clear"),
                ],
            },
        },
        {
            "version": "v0.9",
            "updateDataModel": {
                "surfaceId": SURFACE_ID,
                "path": "/",
                "value": {"status": "Tip: use these controls or ask the agent for scene edits."},
            },
        },
    ]


def _calc_button(component_id: str, key: str) -> list[dict]:
    return _event_button(component_id, key, "agui.calc_press", {"key": key})


def _event_button(
    component_id: str, label: str, event_name: str, context: dict | None = None
) -> list[dict]:
    return [
        {
            "id": component_id,
            "component": "Button",
            "child": f"{component_id}_label",
            "variant": "secondary",
            "action": {"event": {"name": event_name, "context": context or {}}},
        },
        {
            "id": f"{component_id}_label",
            "component": "Text",
            "text": label,
        },
    ]
