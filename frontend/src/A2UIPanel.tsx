import { useEffect, useRef, useState } from "react";
import { MessageProcessor, type SurfaceModel } from "@a2ui/web_core/v0_9";
import { injectStyles } from "@a2ui/react/styles";
import { A2uiSurface, basicCatalog } from "@a2ui/react/v0_9";
import type { ReactComponentImplementation } from "@a2ui/react/v0_9";

/** Must match backend `a2ui_messages.py` SURFACE_ID */
export const A2UI_SURFACE_ID = "agui-demo";

type Props = {
  /** Latest v0.9 server→client messages from shared AG-UI state */
  messages: Record<string, unknown>[] | null | undefined;
  /** Fired when the user activates the demo button inside the A2UI surface */
  onA2UIAction: (detail: string) => void;
};

function evaluateExpression(expression: string): string {
  const normalized = expression.trim();
  if (!normalized) return "0";
  if (!/^[\d+\-*/.() ]+$/.test(normalized)) return "Error";
  if (/[+\-*/.]$/.test(normalized)) return "Error";
  try {
    const value = Function(`"use strict"; return (${normalized});`)() as unknown;
    if (typeof value !== "number" || !Number.isFinite(value)) return "Error";
    return String(value);
  } catch {
    return "Error";
  }
}

function applyCalcKey(current: string, key: string): string {
  if (key === "C") return "0";
  if (key === "⌫") return current.length <= 1 ? "0" : current.slice(0, -1);
  if (key === "=") return evaluateExpression(current);
  if (current === "0" && /[0-9.]/.test(key)) return key === "." ? "0." : key;
  return `${current}${key}`;
}

export function A2UIPanel({ messages, onA2UIAction }: Props) {
  const onA2UIActionRef = useRef(onA2UIAction);
  const processorRef = useRef<MessageProcessor<ReactComponentImplementation> | null>(null);
  const calcDisplayRef = useRef("0");

  useEffect(() => {
    onA2UIActionRef.current = onA2UIAction;
  }, [onA2UIAction]);

  useEffect(() => {
    injectStyles();
  }, []);

  // MessageProcessor is created once; the action callback runs only from A2UI (not during render).
  /* eslint-disable react-hooks/refs -- closure captures ref for async user actions only */
  const [processor] = useState(
    () =>
      new MessageProcessor<ReactComponentImplementation>(
        [basicCatalog],
        (action) => {
          if (action.name === "agui.calc_press") {
            const key = String((action.context as { key?: unknown } | undefined)?.key ?? "");
            if (!key) return;
            const nextDisplay = applyCalcKey(calcDisplayRef.current, key);
            calcDisplayRef.current = nextDisplay;
            processorRef.current?.processMessages(
              [
                {
                  version: "v0.9",
                  updateDataModel: {
                    surfaceId: A2UI_SURFACE_ID,
                    path: "/display",
                    value: nextDisplay,
                  },
                },
              ] as unknown as Parameters<
                MessageProcessor<ReactComponentImplementation>["processMessages"]
              >[0],
            );
            return;
          }
          if (action.name.startsWith("agui.scene_")) {
            const key = String((action.context as { key?: unknown } | undefined)?.key ?? "");
            const detail = key
              ? `A2UI action: ${action.name} key=${key}`
              : `A2UI action: ${action.name}`;
            onA2UIActionRef.current(detail);
            return;
          }
          if (action.name === "agui.a2ui_ping") {
            onA2UIActionRef.current(
              `A2UI user action: ${action.name} from component ${action.sourceComponentId} (${JSON.stringify(action.context)})`,
            );
          }
        },
      ),
  );
  /* eslint-enable react-hooks/refs */

  useEffect(() => {
    processorRef.current = processor;
  }, [processor]);

  const [surface, setSurface] = useState<SurfaceModel<ReactComponentImplementation> | null>(
    null,
  );

  useEffect(() => {
    const sub = processor.onSurfaceCreated((s) => {
      if (s.id === A2UI_SURFACE_ID) setSurface(s);
    });
    return () => sub.unsubscribe();
  }, [processor]);

  useEffect(() => {
    if (!messages?.length) return;
    const includesCalculatorDisplay = messages.some((m) => {
      if (!m || typeof m !== "object") return false;
      const update = (m as { updateDataModel?: unknown }).updateDataModel;
      if (!update || typeof update !== "object") return false;
      return (update as { path?: unknown }).path === "/display";
    });
    if (includesCalculatorDisplay) calcDisplayRef.current = "0";
    processor.processMessages(
      messages as unknown as Parameters<
        MessageProcessor<ReactComponentImplementation>["processMessages"]
      >[0],
    );
  }, [messages, processor]);

  return (
    <section className="a2ui-panel" aria-label="A2UI surface">
      <h2>A2UI surface (v0.9)</h2>
      <p className="a2ui-hint">
        JSON messages from shared state → <code>MessageProcessor</code> →{" "}
        <code>A2uiSurface</code> (<code>basicCatalog</code>). This is declarative UI, not
        hand-authored JSX for this layout. Try asking for an A2UI calculator and use its buttons.
      </p>
      <div className="a2ui-surface-wrap a2ui-surface">
        {surface ? (
          <A2uiSurface surface={surface} />
        ) : (
          <p className="a2ui-placeholder">
            Ask the assistant to “show the A2UI demo” to stream messages into the renderer.
          </p>
        )}
      </div>
    </section>
  );
}
