import { useState } from "react";
import { HttpAgent } from "@ag-ui/client";
import { getAgentHttpUrl } from "./agentEndpoint";
import { getOrCreateThreadId } from "./threadId";
import "./App.css";

type ChatLine =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string }
  | { kind: "tool"; id: string; name: string };

function readBoard(snapshot: unknown): string[] | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = (snapshot as Record<string, unknown>).board_items;
  if (!Array.isArray(raw)) return null;
  return raw.filter((x): x is string => typeof x === "string");
}

export function AgUiChat() {
  const [agent] = useState(
    () =>
      new HttpAgent({
        url: getAgentHttpUrl(),
        threadId: getOrCreateThreadId("agui-chat"),
        description: "LangGraph agent with shared board state (AG-UI)",
        initialState: { board_items: [] as string[] },
      }),
  );
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [boardItems, setBoardItems] = useState<string[]>([]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;

    const userId = crypto.randomUUID();
    setLines((prev) => [...prev, { kind: "user", id: userId, text }]);
    setInput("");
    setError(null);
    setBusy(true);
    setStreaming("");

    agent.setState({
      ...agent.state,
      board_items: boardItems,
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
            const items = readBoard(event.snapshot);
            if (items) setBoardItems(items);
          },
          onStateChanged: ({ state }) => {
            const items = readBoard(state);
            if (items) setBoardItems(items);
          },
          onToolCallStartEvent: ({ event }) => {
            setLines((prev) => [
              ...prev,
              {
                kind: "tool",
                id: event.toolCallId,
                name: event.toolCallName,
              },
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
        typeof assistant?.content === "string"
          ? assistant.content
          : streamedBuffer;

      if (finalText.trim()) {
        setLines((prev) => [
          ...prev,
          {
            kind: "assistant",
            id: crypto.randomUUID(),
            text: finalText,
          },
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStreaming("");
      setBusy(false);
    }
  }

  function pushLocalNote() {
    const label = window.prompt("Short note to pin on the shared board:");
    if (label == null || !label.trim()) return;
    const next = [...boardItems, `UI: ${label.trim()}`];
    setBoardItems(next);
    agent.setState({ ...agent.state, board_items: next });
  }

  return (
    <div className="chat-root demo-shared">
      <header className="chat-header">
        <h1>AG-UI shared state demo</h1>
        <p className="chat-sub">
          The <strong>shared board</strong> is LangGraph checkpoint state (
          <code>board_items</code>) streamed as{" "}
          <code>STATE_SNAPSHOT</code> events. The model updates it via the{" "}
          <code>update_shared_board</code> tool; you can also merge items from
          the browser before you send a message.
        </p>
      </header>

      <div className="demo-layout">
        <aside className="shared-panel" aria-label="Shared board state">
          <h2>Shared board</h2>
          <p className="shared-hint">
            Agent writes here with <code>update_shared_board</code>. Your edits
            below are merged into <code>RunAgentInput.state</code> on the next
            send.
          </p>
          {boardItems.length === 0 ? (
            <p className="shared-empty">No items yet — ask the assistant to
            add something to the board.</p>
          ) : (
            <ol className="board-list">
              {boardItems.map((item, i) => (
                <li key={`${i}-${item.slice(0, 24)}`}>{item}</li>
              ))}
            </ol>
          )}
          <button
            type="button"
            className="board-btn"
            disabled={busy}
            onClick={() => pushLocalNote()}
          >
            Pin note from browser
          </button>
        </aside>

        <div className="chat-column">
          <div className="chat-panel" role="log" aria-live="polite">
            {lines.length === 0 && !streaming && (
              <p className="chat-empty">
                Try: “Put ‘Buy milk’, ‘Book flights’, and ‘Call Alex’ on the
                board.”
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
                    <span className="tool-label">Tool</span>{" "}
                    <code>{line.name}</code>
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
    </div>
  );
}
