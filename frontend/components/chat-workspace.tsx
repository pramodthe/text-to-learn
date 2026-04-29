"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HttpAgent } from "@ag-ui/client";
import { A2UIPanel } from "@/src/A2UIPanel";
import { ChartIframePanel } from "@/src/ChartIframePanel";
import { QuizPanel, type QuizState } from "@/src/QuizPanel";
import { Scene3DPanel } from "@/src/Scene3DPanel";
import { getAgentHttpUrl } from "@/lib/agent-endpoint";
import { getOrCreateThreadId, resetThreadId } from "@/lib/thread-id";
import type { Scene3DState } from "@/src/scene3dTypes";

type Turn = {
  id: string;
  user: string;
  assistant: string;
};

type IframeTab = {
  id: string;
  title: string;
  html: string;
  kind?: string;
  updated?: number;
};

const STARTER_PROMPTS = [
  "Create a 3-question JavaScript quiz.",
  "Show an A2UI calculator.",
  "Plot sin(x) and explain it briefly.",
  "Build a 3D scene with a cube, sphere, and cylinder.",
] as const;

function readQuiz(snapshot: unknown): QuizState | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const q = (snapshot as Record<string, unknown>).quiz;
  if (!q || typeof q !== "object") return null;
  const title = (q as { title?: string }).title;
  const questions = (q as { questions?: unknown }).questions;
  if (typeof title !== "string" || !Array.isArray(questions)) return null;
  return { title, questions: questions as QuizState["questions"], created: true };
}

function readA2uiMessages(snapshot: unknown): Record<string, unknown>[] | undefined {
  if (!snapshot || typeof snapshot !== "object") return undefined;
  const raw = (snapshot as Record<string, unknown>).a2ui_messages;
  if (!Array.isArray(raw)) return undefined;
  return raw as Record<string, unknown>[];
}

function readScene3d(snapshot: unknown): Scene3DState | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = (snapshot as Record<string, unknown>).scene_3d;
  if (!raw || typeof raw !== "object") return null;
  const title = (raw as { title?: unknown }).title;
  const objects = (raw as { objects?: unknown }).objects;
  if (!Array.isArray(objects)) return null;
  return {
    title: typeof title === "string" ? title : "3D Scene",
    objects: objects as Scene3DState["objects"],
    updated: (raw as { updated?: number }).updated,
  };
}

function readChartIframe(snapshot: unknown): { title: string; html: string } | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = (snapshot as Record<string, unknown>).chart_iframe;
  if (!raw || typeof raw !== "object") return null;
  const title = (raw as { title?: unknown }).title;
  const html = (raw as { html?: unknown }).html;
  if (typeof title !== "string" || typeof html !== "string") return null;
  return { title, html };
}

function readIframeTabs(snapshot: unknown): IframeTab[] | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = (snapshot as Record<string, unknown>).iframe_tabs;
  if (!Array.isArray(raw)) return null;
  const tabs = raw
    .filter((v) => v && typeof v === "object")
    .map((v) => {
      const row = v as Record<string, unknown>;
      return {
        id: typeof row.id === "string" ? row.id : "",
        title: typeof row.title === "string" ? row.title : "Interactive UI",
        html: typeof row.html === "string" ? row.html : "",
        kind: typeof row.kind === "string" ? row.kind : undefined,
        updated: typeof row.updated === "number" ? row.updated : undefined,
      };
    })
    .filter((v) => v.id && v.html);
  return tabs;
}

function readActiveIframeTabId(snapshot: unknown): string | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = (snapshot as Record<string, unknown>).active_iframe_tab_id;
  return typeof raw === "string" && raw.trim() ? raw : null;
}

export function ChatWorkspace() {
  const [agent, setAgent] = useState(
    () =>
      new HttpAgent({
        url: getAgentHttpUrl(),
        threadId: getOrCreateThreadId("fragments-rewrite"),
        description: "AG-UI workspace",
        initialState: {},
      }),
  );
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [a2uiMessages, setA2uiMessages] = useState<Record<string, unknown>[] | undefined>();
  const [scene3d, setScene3d] = useState<Scene3DState | null>(null);
  const [chartIframe, setChartIframe] = useState<{ title: string; html: string } | null>(null);
  const [iframeTabs, setIframeTabs] = useState<IframeTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  function createAgentForCurrentThread() {
    return new HttpAgent({
      url: getAgentHttpUrl(),
      threadId: getOrCreateThreadId("fragments-rewrite"),
      description: "AG-UI workspace",
      initialState: {},
    });
  }

  const activeTab = useMemo(() => {
    const found = iframeTabs.find((t) => t.id === activeTabId);
    if (found) return found;
    if (iframeTabs.length > 0) return iframeTabs[iframeTabs.length - 1];
    if (chartIframe) return { id: "legacy", title: chartIframe.title, html: chartIframe.html };
    return null;
  }, [activeTabId, chartIframe, iframeTabs]);

  useEffect(() => {
    const node = composerRef.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
  }, [input]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, streaming, quiz, a2uiMessages, scene3d]);

  function applySnapshot(snapshot: unknown) {
    const nextQuiz = readQuiz(snapshot);
    if (nextQuiz) setQuiz(nextQuiz);
    const nextA2ui = readA2uiMessages(snapshot);
    if (nextA2ui) setA2uiMessages(nextA2ui);
    const nextScene = readScene3d(snapshot);
    if (nextScene) setScene3d(nextScene);
    const nextChart = readChartIframe(snapshot);
    if (nextChart) setChartIframe(nextChart);
    const nextTabs = readIframeTabs(snapshot);
    if (nextTabs) setIframeTabs(nextTabs);
    const nextActive = readActiveIframeTabId(snapshot);
    if (nextActive) setActiveTabId(nextActive);
  }

  async function runTurn(text: string) {
    if (!text.trim() || busy) return;

    const userTurnId = crypto.randomUUID();
    const previousAssistantIds = new Set(
      agent.messages.filter((m) => m.role === "assistant").map((m) => m.id),
    );

    setTurns((prev) => [...prev, { id: userTurnId, user: text, assistant: "" }]);
    setInput("");
    setBusy(true);
    setError(null);
    setStreaming("");

    agent.addMessage({
      role: "user",
      id: userTurnId,
      content: text,
    });

    let streamedBuffer = "";

    try {
      await agent.runAgent(
        {},
        {
          onTextMessageContentEvent: ({ textMessageBuffer }) => {
            streamedBuffer = textMessageBuffer;
            setStreaming(textMessageBuffer);
          },
          onStateSnapshotEvent: ({ event }) => {
            applySnapshot(event.snapshot);
          },
          onStateChanged: ({ state }) => {
            applySnapshot(state);
          },
          onRunErrorEvent: ({ event }) => {
            setError(event.message ?? "Agent run failed");
          },
        },
      );

      const assistant = agent.messages
        .slice()
        .reverse()
        .find((m) => m.role === "assistant" && !previousAssistantIds.has(m.id));
      const finalText =
        typeof assistant?.content === "string" ? assistant.content : streamedBuffer;

      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === userTurnId ? { ...turn, assistant: finalText.trim() || "Done." } : turn,
        ),
      );
    } catch (e) {
      const rawMessage = e instanceof Error ? e.message : String(e);
      const message =
        rawMessage === "Failed to fetch"
          ? "Cannot reach the backend agent at http://127.0.0.1:8001. Start the FastAPI backend and make sure CORS allows http://localhost:3000."
          : rawMessage;
      setError(message);
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === userTurnId ? { ...turn, assistant: `Error: ${message}` } : turn,
        ),
      );
    } finally {
      setStreaming("");
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void runTurn(input.trim());
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void runTurn(input.trim());
    }
  }

  function selectTab(tabId: string) {
    setActiveTabId(tabId);
    agent.setState({
      ...agent.state,
      active_iframe_tab_id: tabId,
    });
  }

  function resetWorkspace() {
    resetThreadId("fragments-rewrite");
    setAgent(createAgentForCurrentThread());
    setTurns([]);
    setInput("");
    setStreaming("");
    setBusy(false);
    setError(null);
    setQuiz(null);
    setA2uiMessages(undefined);
    setScene3d(null);
    setChartIframe(null);
    setIframeTabs([]);
    setActiveTabId(null);
  }

  return (
    <main className="workspace-shell">
      <section className="chat-column">
        <header className="topbar">
          <div>
            <p className="eyebrow">Fragments-style Rewrite</p>
            <h1>Copilot Workspace</h1>
          </div>
          <button type="button" className="ghost-button" onClick={resetWorkspace}>
            New chat
          </button>
        </header>

        <div className="chat-scroll">
          {turns.length === 0 ? (
            <section className="hero">
              <p className="eyebrow">Start here</p>
              <h2>Build with chat, inspect in preview.</h2>
              <p className="hero-copy">
                This rewrite keeps your current AG-UI backend but moves the frontend to a cleaner
                chat and preview layout inspired by fragments.
              </p>
            </section>
          ) : null}

          {turns.map((turn) => (
            <div className="turn" key={turn.id}>
              <div className="message user-message">{turn.user}</div>
              <div className="message assistant-message">
                {turn.assistant || (busy && turns[turns.length - 1]?.id === turn.id ? streaming : "")}
              </div>
            </div>
          ))}

          {quiz ? (
            <div className="inline-panel">
              <QuizPanel key={quiz.title} quiz={quiz} />
            </div>
          ) : null}
          {a2uiMessages ? (
            <div className="inline-panel">
              <A2UIPanel messages={a2uiMessages} onA2UIAction={(detail) => void runTurn(detail)} />
            </div>
          ) : null}
          {scene3d ? (
            <div className="inline-panel">
              <Scene3DPanel scene={scene3d} />
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        <footer className="composer-shell">
          <div className="prompt-chips">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="chip"
                disabled={busy}
                onClick={() => void runTurn(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>

          {error ? <div className="error-banner">{error}</div> : null}

          <form className="composer" onSubmit={handleSubmit}>
            <textarea
              ref={composerRef}
              value={input}
              placeholder="Message Copilot..."
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              disabled={busy}
            />
            <div className="composer-footer">
              <span>{busy ? "Working..." : "Enter to send, Shift+Enter for newline."}</span>
              <button type="submit" className="send-button" disabled={busy || !input.trim()}>
                Send
              </button>
            </div>
          </form>
        </footer>
      </section>

      <aside className="preview-column">
        <div className="preview-shell">
          <div className="preview-bar">
            <div className="traffic-lights" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="preview-address">
              {activeTab ? `preview://${activeTab.id}` : "Preview is waiting for generated output"}
            </div>
          </div>

          <div className="preview-tabs" role="tablist" aria-label="Generated previews">
            {iframeTabs.length === 0 ? (
              <span className="empty-copy">No generated preview yet.</span>
            ) : (
              iframeTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={(activeTab?.id ?? "") === tab.id}
                  className={`tab-pill ${activeTab?.id === tab.id ? "active" : ""}`}
                  onClick={() => selectTab(tab.id)}
                >
                  {tab.title}
                </button>
              ))
            )}
          </div>

          <div className="preview-content">
            <ChartIframePanel
              title={activeTab?.title ?? "Interactive output"}
              html={activeTab?.html ?? null}
            />
          </div>
        </div>
      </aside>
    </main>
  );
}
