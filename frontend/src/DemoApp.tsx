import { useState } from "react";
import { HttpAgent } from "@ag-ui/client";
import { A2UIPanel } from "./A2UIPanel";
import { QuizPanel, type QuizState } from "./QuizPanel";
import { Scene3DPanel } from "./Scene3DPanel";
import type { Scene3DState } from "./scene3dTypes";
import { ChartIframePanel } from "./ChartIframePanel";
import { getAgentHttpUrl } from "./agentEndpoint";
import "./App.css";

type ChatLine =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string }
  | { kind: "tool"; id: string; name: string };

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

export function DemoApp() {
  const [agent] = useState(
    () =>
      new HttpAgent({
        url: getAgentHttpUrl(),
        threadId: crypto.randomUUID(),
        description: "Quiz + A2UI + Plotly iframe",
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
  const quizDemoPrompt =
    "Create a short 3-question multiple-choice quiz about JavaScript basics and show the A2UI demo card.";
  const calculatorDemoPrompt = "Create an A2UI calculator and show it now.";
  const builder3dDemoPrompt =
    "Show the A2UI 3D builder and add one cube, one sphere, and one cylinder to scene_3d using set_scene_3d.";
  const plotlySinPrompt =
    "Explain briefly what a sine wave represents, then call show_interactive_chart with chart_title 'sin(x)' and python_code that sets x = np.linspace(-6.28, 6.28, 400), y = np.sin(x), fig = go.Figure(go.Scatter(x=x, y=y, mode='lines', name='sin')), and fig.update_layout(title='sin(x)', xaxis_title='x', yaxis_title='y').";
  const plotly3dPrompt =
    "Call show_interactive_chart with chart_title '3D scatter demo' and python_code that creates ~120 random points in 3D with go.Scatter3d (mode='markers'), assigns to fig, and uses fig.update_layout with scene_axis titles x/y/z. Add one sentence about rotating the plot with the mouse.";
  const plotlyRegressionPrompt =
    "In one short paragraph explain linear regression, then call show_interactive_chart with chart_title 'Noisy linear fit'. python_code: np.random.seed(7); n=80; x=np.linspace(0,5,n); true_y=1.2*x-0.5; y=true_y+np.random.normal(0,0.35,n); fig=go.Figure(); fig.add_trace(go.Scatter(x=x,y=y,mode='markers',name='data')); fig.add_trace(go.Scatter(x=x,y=true_y,mode='lines',name='true line')); fig.update_layout(xaxis_title='x',yaxis_title='y',legend_title_text='');";

  function applySnapshot(snapshot: unknown) {
    const q = readQuiz(snapshot);
    if (q) setQuiz(q);
    const a2 = readA2uiMessages(snapshot);
    if (a2) setA2uiMessages(a2);
    const scene = readScene3d(snapshot);
    if (scene) setScene3d(scene);
    const ci = readChartIframe(snapshot);
    if (ci) setChartIframe(ci);
  }

  async function runUserTurn(text: string) {
    if (!text.trim() || busy) return;
    const userId = crypto.randomUUID();
    setLines((prev) => [...prev, { kind: "user", id: userId, text }]);
    setError(null);
    setBusy(true);
    setStreaming("");

    agent.setState({
      ...agent.state,
      ...((agent.state as Record<string, unknown>) ?? {}),
    });

    agent.addMessage({
      role: "user",
      id: userId,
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
          onToolCallStartEvent: ({ event }) => {
            setLines((prev) => [
              ...prev,
              { kind: "tool", id: event.toolCallId, name: event.toolCallName },
            ]);
          },
          onRunErrorEvent: ({ event }) => {
            setError(event.message ?? "Agent run failed");
          },
        },
      );

      const assistant = agent.messages
        .slice()
        .reverse()
        .find((m) => m.role === "assistant");
      const finalText =
        typeof assistant?.content === "string" ? assistant.content : streamedBuffer;

      if (finalText.trim()) {
        setLines((prev) => [
          ...prev,
          { kind: "assistant", id: crypto.randomUUID(), text: finalText },
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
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

  /** A2UI button → new user turn so the LLM can react to the declarative UI action */
  function handleA2UIAction(detail: string) {
    void runUserTurn(detail);
  }

  function runQuizDemo() {
    const stamp = new Date().toLocaleTimeString();
    setQuiz({
      title: `JavaScript Basics Demo (${stamp})`,
      created: true,
      questions: [
        {
          prompt: "Which keyword declares a block-scoped variable in JavaScript?",
          choices: ["var", "const", "define", "scope"],
          correct_index: 1,
        },
        {
          prompt: "What is the result type of `typeof null` in JavaScript?",
          choices: ["null", "object", "undefined", "number"],
          correct_index: 1,
        },
        {
          prompt: "Which array method creates a new array with transformed items?",
          choices: ["forEach()", "map()", "push()", "splice()"],
          correct_index: 1,
        },
      ],
    });
    void runUserTurn(quizDemoPrompt);
  }

  function runCalculatorDemo() {
    void runUserTurn(calculatorDemoPrompt);
  }

  function run3dBuilderDemo() {
    void runUserTurn(builder3dDemoPrompt);
  }

  function runPlotlySinDemo() {
    void runUserTurn(plotlySinPrompt);
  }

  function runPlotly3dDemo() {
    void runUserTurn(plotly3dPrompt);
  }

  function runPlotlyRegressionDemo() {
    void runUserTurn(plotlyRegressionPrompt);
  }

  return (
    <div className="chat-root demo-shared">
      <header className="chat-header">
        <h1>Quiz + A2UI + Plotly (AG-UI)</h1>
        <p className="chat-sub">
          <strong>Quiz</strong> uses shared LangGraph state (<code>quiz</code>) streamed as{" "}
          <code>STATE_SNAPSHOT</code>. <strong>A2UI</strong> uses the same snapshot (
          <code>a2ui_messages</code>) with Google&apos;s <code>@a2ui/react</code> renderer.{" "}
          <strong>Plotly</strong> runs on the server; the client shows <code>chart_iframe</code> HTML in a
          sandboxed iframe (Plotly.js from CDN — zoom, pan, tooltips, 3D rotation).
        </p>
      </header>

      <div className="demo-grid demo-grid-3">
        <QuizPanel key={quiz?.title ?? "no-quiz"} quiz={quiz} />
        <A2UIPanel messages={a2uiMessages} onA2UIAction={handleA2UIAction} />
        <Scene3DPanel scene={scene3d} />
      </div>

      <div className="demo-chart-plotly-row">
        <ChartIframePanel title={chartIframe?.title ?? "Interactive chart"} html={chartIframe?.html ?? null} />
      </div>

      <div className="chat-column chat-column-wide">
        <div className="chat-panel" role="log" aria-live="polite">
          {lines.length === 0 && !streaming && (
            <p className="chat-empty">
              Try: &quot;Make me a 3-question quiz about JavaScript&quot; then &quot;Show the A2UI demo&quot;,
              &quot;Create an A2UI calculator&quot;, &quot;Show a 3D builder&quot;, or ask for a Plotly chart
              (e.g. regression, surfaces) — the model writes Python that becomes an interactive figure here.
            </p>
          )}
          {lines.map((line) => (
            <div
              key={line.id}
              className={
                line.kind === "user"
                  ? "bubble user"
                  : line.kind === "assistant"
                    ? "bubble assistant"
                    : "bubble tool"
              }
            >
              {line.kind === "tool" ? (
                <>
                  <span className="tool-label">Tool</span> <code>{line.name}</code>
                </>
              ) : (
                line.text
              )}
            </div>
          ))}
          {streaming ? (
            <div className="bubble assistant streaming">{streaming}</div>
          ) : null}
        </div>

        {error ? <div className="chat-error">{error}</div> : null}

        <div className="chat-quick-actions">
          <button type="button" className="chat-demo-btn" disabled={busy} onClick={runQuizDemo}>
            {busy ? "Running demo..." : "Run Quiz Demo"}
          </button>
          <button
            type="button"
            className="chat-demo-btn"
            disabled={busy}
            onClick={runCalculatorDemo}
          >
            {busy ? "Running demo..." : "Run Calculator"}
          </button>
          <button type="button" className="chat-demo-btn" disabled={busy} onClick={run3dBuilderDemo}>
            {busy ? "Running demo..." : "Run 3D Builder"}
          </button>
          <button type="button" className="chat-demo-btn" disabled={busy} onClick={runPlotlySinDemo}>
            {busy ? "Running demo..." : "Plotly sin(x)"}
          </button>
          <button type="button" className="chat-demo-btn" disabled={busy} onClick={runPlotly3dDemo}>
            {busy ? "Running demo..." : "Plotly 3D scatter"}
          </button>
          <button type="button" className="chat-demo-btn" disabled={busy} onClick={runPlotlyRegressionDemo}>
            {busy ? "Running demo..." : "Plotly regression"}
          </button>
        </div>

        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input
            type="text"
            value={input}
            placeholder="Message the agent…"
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
            autoComplete="off"
          />
          <button type="submit" disabled={busy || !input.trim()}>
            {busy ? "Running…" : "Send"}
          </button>
        </form>
      </div>
    </div>
  );
}
