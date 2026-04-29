/** AG-UI HTTP endpoint for {@link import("@ag-ui/client").HttpAgent}. */

export function getAgentHttpUrl(): string {
  const base = import.meta.env.VITE_AGENT_URL?.replace(/\/$/, "");
  if (base) return `${base}/agent`;

  // Dev default: Vite (5173/4173) and FastAPI backend (8001) run on separate origins.
  if (typeof window !== "undefined") {
    const port = window.location.port;
    if (port === "5173" || port === "4173") {
      return "http://127.0.0.1:8001/agent";
    }
  }
  return "/agent";
}
