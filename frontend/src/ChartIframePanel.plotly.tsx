type Props = {
  title: string;
  /** Full HTML document from Plotly `fig.to_html(include_plotlyjs="cdn")` — rendered inside a sandboxed iframe. */
  html: string | null;
};

export function ChartIframePanelPlotly({ title, html }: Props) {
  if (!html?.trim()) {
    return (
      <section className="chart-iframe-panel" aria-label="Interactive chart">
        <h2>Interactive chart</h2>
        <p className="chart-iframe-empty">
          Ask for a plot or graph — the agent runs Plotly on the server and loads the chart here inside an
          iframe (Plotly.js from CDN, not in the main app bundle).
        </p>
      </section>
    );
  }

  return (
    <section className="chart-iframe-panel" aria-label="Interactive chart">
      <h2>{title}</h2>
      <p className="chart-iframe-hint">
        Sandboxed iframe — zoom and pan use Plotly&apos;s toolbar inside the chart.
      </p>
      <div className="chart-iframe-wrap">
        <iframe
          title={title}
          srcDoc={html}
          sandbox="allow-scripts allow-same-origin"
          className="chart-iframe"
        />
      </div>
    </section>
  );
}
