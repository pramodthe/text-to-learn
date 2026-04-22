/** AG-UI HTTP endpoint for {@link import("@ag-ui/client").HttpAgent}. */

export function getAgentHttpUrl(): string {
  const base = import.meta.env.VITE_AGENT_URL?.replace(/\/$/, "");
  if (base) return `${base}/agent`;
  return "/agent";
}
