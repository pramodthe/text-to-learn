export function getAgentHttpUrl(): string {
  const base = process.env.NEXT_PUBLIC_AGENT_URL?.replace(/\/$/, "");
  if (base) return `${base}/agent`;

  // Always default to loopback in local dev so it works even when the page
  // is opened via a LAN URL (e.g. http://10.x.x.x:3000).
  return "http://127.0.0.1:8001/agent";
}
