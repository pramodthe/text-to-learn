import { useEffect, useMemo, useRef, useState } from "react";
import { HttpAgent } from "@ag-ui/client";
import { A2UIPanel } from "./A2UIPanel";
import { ChartIframePanel } from "./ChartIframePanel";
import { QuizPanel, type QuizState } from "./QuizPanel";
import { Scene3DPanel } from "./Scene3DPanel";
import { getAgentHttpUrl } from "./agentEndpoint";
import type { Scene3DState } from "./scene3dTypes";
import { getOrCreateThreadId, resetThreadId } from "./threadId";
import "./App.css";

type ChatLine =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string };

type IframeTab = {
  id: string;
  title: string;
  html: string;
  kind?: string;
  updated?: number;
};

const QUICK_ACTIONS = [
  { label: "Quiz", key: "quiz" },
  { label: "Calculator", key: "calculator" },
  { label: "3D Builder", key: "scene" },
  { label: "Plot sin(x)", key: "sin" },
  { label: "3D Scatter", key: "scatter3d" },
  { label: "Regression", key: "regression" },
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

export function DemoApp() {
  const [agent, setAgent] = useState(() =>
    new HttpAgent({
      url: getAgentHttpUrl(),
      threadId: getOrCreateThreadId("demo-workspace"),
      description: "Quiz + A2UI + chart preview",
      initialState: {},
    }),
  );

  const [lines, setLines] = useState<ChatLine[]>([]);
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
  const iframeTabCountRef = useRef(0);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const quizDemoPrompt =
    "Create a short 3-question multiple-choice quiz about JavaScript basics and show the A2UI demo card.";
  const calculatorDemoPrompt = "Create an A2UI calculator and show it now.";
  const builder3dDemoPrompt =
    "Show the A2UI 3D builder and add one cube, one sphere, and one cylinder to scene_3d using set_scene_3d.";
  const chartSinPrompt =
    "Explain briefly what a sine wave represents, then call show_interactive_chart with chart_title 'sin(x)' and python_code that sets x = np.linspace(-6.28, 6.28, 400), y = np.sin(x), fig = go.Figure(go.Scatter(x=x, y=y, mode='lines', name='sin')), and fig.update_layout(title='sin(x)', xaxis_title='x', yaxis_title='y').";
  const chart3dPrompt =
    "Call show_interactive_chart with chart_title '3D scatter demo' and python_code that creates ~120 random points in 3D with go.Scatter3d (mode='markers'), assigns to fig, and uses fig.update_layout with scene_axis titles x/y/z. Add one sentence about rotating the plot with the mouse.";
  const chartRegressionPrompt =
    "In one short paragraph explain linear regression, then call show_interactive_chart with chart_title 'Noisy linear fit'. python_code: np.random.seed(7); n=80; x=np.linspace(0,5,n); true_y=1.2*x-0.5; y=true_y+np.random.normal(0,0.35,n); fig=go.Figure(); fig.add_trace(go.Scatter(x=x,y=y,mode='markers',name='data')); fig.add_trace(go.Scatter(x=x,y=true_y,mode='lines',name='true line')); fig.update_layout(xaxis_title='x',yaxis_title='y',legend_title_text='');";

  function createAgentForCurrentThread() {
    return new HttpAgent({
      url: getAgentHttpUrl(),
      threadId: getOrCreateThreadId("demo-workspace"),
      description: "Quiz + A2UI + chart preview",
      initialState: {},
    });
  }

  function recoverCorruptedThread(reason: string) {
    resetThreadId("demo-workspace");
    const next = createAgentForCurrentThread();
    setAgent(next);
    setError(
      `Recovered session after a stale tool-call state issue (${reason}). Please retry your last request.`,
    );
    return next;
  }

  function isRecoverableThreadError(message: string): boolean {
    const msg = message.toLowerCase();
    return (
      msg.includes("tool_calls") ||
      msg.includes("tool_call_id") ||
      msg.includes("invalid_request_error") ||
      msg.includes("network error") ||
      msg.includes("failed to fetch")
    );
  }

  function applySnapshot(snapshot: unknown) {
    const q = readQuiz(snapshot);
    if (q) setQuiz(q);
    const a2 = readA2uiMessages(snapshot);
    if (a2) setA2uiMessages(a2);
    const scene = readScene3d(snapshot);
    if (scene) setScene3d(scene);
    const ci = readChartIframe(snapshot);
    if (ci) setChartIframe(ci);
    const tabs = readIframeTabs(snapshot);
    if (tabs) setIframeTabs(tabs);
    const active = readActiveIframeTabId(snapshot);
    if (active) setActiveTabId(active);
  }

  const activeTab = useMemo(() => {
    const found = iframeTabs.find((t) => t.id === activeTabId);
    if (found) return found;
    if (iframeTabs.length > 0) return iframeTabs[iframeTabs.length - 1];
    if (chartIframe) return { id: "legacy", title: chartIframe.title, html: chartIframe.html };
    return null;
  }, [activeTabId, chartIframe, iframeTabs]);

  useEffect(() => {
    iframeTabCountRef.current = iframeTabs.length;
  }, [iframeTabs.length]);

  useEffect(() => {
    const node = composerRef.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${Math.min(node.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const behavior = streaming ? "auto" : "smooth";
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, [lines, streaming, quiz, a2uiMessages, scene3d]);

  function selectTab(tabId: string) {
    setActiveTabId(tabId);
    agent.setState({
      ...agent.state,
      active_iframe_tab_id: tabId,
    });
  }

  async function executeTurn(
    text: string,
    activeAgent: HttpAgent,
    setUserVisibleErrorOnRunError: boolean,
  ) {
    const previousAssistantIds = new Set(
      activeAgent.messages.filter((m) => m.role === "assistant").map((m) => m.id),
    );

    activeAgent.setState({
      ...activeAgent.state,
      ...((activeAgent.state as Record<string, unknown>) ?? {}),
    });

    activeAgent.addMessage({
      role: "user",
      id: crypto.randomUUID(),
      content: text,
    });

    let streamedBuffer = "";

    await activeAgent.runAgent(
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
          if (setUserVisibleErrorOnRunError) {
            setError(event.message ?? "Agent run failed");
          }
        },
      },
    );

    const assistant = activeAgent.messages
      .slice()
      .reverse()
      .find((m) => m.role === "assistant" && !previousAssistantIds.has(m.id));
    const finalText = typeof assistant?.content === "string" ? assistant.content : streamedBuffer;

    if (finalText.trim()) {
      setLines((prev) => [
        ...prev,
        { kind: "assistant", id: crypto.randomUUID(), text: finalText },
      ]);
    }
  }

  async function runUserTurn(text: string) {
    if (!text.trim() || busy) return;
    const tabsBefore = iframeTabCountRef.current;
    const userId = crypto.randomUUID();
    setLines((prev) => [...prev, { kind: "user", id: userId, text }]);
    setError(null);
    setBusy(true);
    setStreaming("");

    try {
      await executeTurn(text, agent, true);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (isRecoverableThreadError(message)) {
        if (iframeTabCountRef.current > tabsBefore) {
          setError(
            "Connection interrupted after creating a workspace tab. Kept the created tab and skipped auto-retry to avoid duplicates.",
          );
          return;
        }
        const nextAgent = recoverCorruptedThread("network/tool-call mismatch");
        try {
          await executeTurn(text, nextAgent, false);
          setError(null);
        } catch (retryErr) {
          const retryMessage = retryErr instanceof Error ? retryErr.message : String(retryErr);
          setError(retryMessage);
        }
      } else {
        setError(message);
      }
    } finally {
      setStreaming("");
      setBusy(false);
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    await runUserTurn(text);
  }

  function handleA2UIAction(detail: string) {
    void runUserTurn(detail);
  }

  function resetWorkspace() {
    resetThreadId("demo-workspace");
    setAgent(createAgentForCurrentThread());
    setLines([]);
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

  function runQuizDemo() {
    void runUserTurn(quizDemoPrompt);
  }

  function runCalculatorDemo() {
    void runUserTurn(calculatorDemoPrompt);
  }

  function run3dBuilderDemo() {
    void runUserTurn(builder3dDemoPrompt);
  }

  function runChartSinDemo() {
    void runUserTurn(chartSinPrompt);
  }

  function runChart3dDemo() {
    void runUserTurn(chart3dPrompt);
  }

  function runChartRegressionDemo() {
    void runUserTurn(chartRegressionPrompt);
  }

  function runQuickAction(action: (typeof QUICK_ACTIONS)[number]["key"]) {
    if (action === "quiz") return runQuizDemo();
    if (action === "calculator") return runCalculatorDemo();
    if (action === "scene") return run3dBuilderDemo();
    if (action === "sin") return runChartSinDemo();
    if (action === "scatter3d") return runChart3dDemo();
    return runChartRegressionDemo();
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <div className="chat-root demo-shared v0-shell">
      <section className="v0-chat-pane">
        <div className="v0-chat-topbar">
          <div>
            <p className="v0-chat-topbar-label">AI Workspace</p>
            <h2>Chat</h2>
          </div>
          <button type="button" className="v0-reset-btn" onClick={resetWorkspace}>
            New chat
          </button>
        </div>

        <div ref={chatScrollRef} className="v0-chat-scroll" role="log" aria-live="polite">
          {lines.length === 0 && !streaming ? (
            <div className="v0-chat-empty-state">
              <p className="v0-chat-eyebrow">Learning workspace</p>
              <h1>What can we build together?</h1>
              <p className="chat-empty">
                Ask for a quiz, calculator, 3D builder, or a generated chart. The live preview stays on the right,
                like the v0 reference, while shared state components continue in chat.
              </p>
            </div>
          ) : (
            <>
              {lines.map((line) => (
                <div
                  key={line.id}
                  className={
                    line.kind === "user"
                      ? "bubble-row user"
                      : "bubble-row assistant"
                  }
                >
                  <div
                    className={
                      line.kind === "user"
                        ? "bubble user"
                        : "bubble assistant"
                    }
                  >
                    {line.text}
                  </div>
                </div>
              ))}
              {streaming ? (
                <div className="bubble-row assistant">
                  <div className="bubble assistant streaming">{streaming}</div>
                </div>
              ) : null}
              {quiz ? (
                <div className="chat-inline-card">
                  <QuizPanel key={quiz.title} quiz={quiz} />
                </div>
              ) : null}
              {a2uiMessages ? (
                <div className="chat-inline-card">
                  <A2UIPanel messages={a2uiMessages} onA2UIAction={handleA2UIAction} />
                </div>
              ) : null}
              {scene3d ? (
                <div className="chat-inline-card">
                  <Scene3DPanel scene={scene3d} />
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="v0-chat-footer">
          <div className="v0-suggestions" aria-label="Quick actions">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.key}
                type="button"
                className="v0-suggestion"
                disabled={busy}
                onClick={() => runQuickAction(action.key)}
              >
                {action.label}
              </button>
            ))}
          </div>

          {error ? <div className="chat-error">{error}</div> : null}

          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <div className="chat-compose">
              <textarea
                ref={composerRef}
                value={input}
                placeholder="Message the agent…"
                disabled={busy}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
              />
              <div className="chat-compose-meta">
                <span>{busy ? "Creating your app..." : "Enter to send. Shift+Enter for a new line."}</span>
                <button type="submit" disabled={busy || !input.trim()}>
                  {busy ? "Running..." : "Send"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      <section className="v0-preview-pane" aria-label="Preview">
        <div className="v0-preview-frame">
          <div className="v0-preview-nav">
            <div className="artifact-browser-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="artifact-browser-address">
              {activeTab ? `preview://${activeTab.id}` : "Your preview appears here..."}
            </div>
            <div className="v0-preview-status">{busy ? "Streaming" : "Preview"}</div>
          </div>

          <div className="workspace-tab-strip" role="tablist" aria-label="Interactive UI tabs">
            {iframeTabs.length === 0 ? (
              <span className="workspace-tab-empty">No preview yet. Ask for a chart or generated UI.</span>
            ) : (
              iframeTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={(activeTab?.id ?? "") === tab.id}
                  className={`workspace-tab ${activeTab?.id === tab.id ? "is-active" : ""}`}
                  onClick={() => selectTab(tab.id)}
                  title={tab.id}
                >
                  <span className="workspace-tab-title">{tab.title}</span>
                </button>
              ))
            )}
          </div>

          <div className="artifact-stage">
            <ChartIframePanel
              title={activeTab?.title ?? "Interactive chart"}
              html={activeTab?.html ?? null}
            />
          </div>

          {!activeTab ? (
            <div className="v0-preview-hints">
              <div className="v0-preview-hint-card">
                <p className="v0-preview-hint-label">Prompt</p>
                <p>Plot a sine wave and explain it briefly.</p>
              </div>
              <div className="v0-preview-hint-card">
                <p className="v0-preview-hint-label">Prompt</p>
                <p>Build a 3D scene with a cube, sphere, and cylinder.</p>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
