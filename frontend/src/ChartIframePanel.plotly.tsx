type Props = {
  title: string;
  /** Full HTML document for the interactive chart, rendered inside a sandboxed iframe. */
  html: string | null;
};

export function ChartIframePanelPlotly({ title, html }: Props) {
  if (!html?.trim()) {
    return (
      <section className="chart-iframe-panel" aria-label="Interactive chart">
        <h2>Charts & visuals</h2>
        <p className="chart-iframe-empty">
          Ask for a chart or graph in the chat. When your tutor generates one, it will show here beside your
          conversation.
        </p>
      </section>
    );
  }

  return (
    <section className="chart-iframe-panel" aria-label="Interactive chart">
      <h2>{title}</h2>
      <p className="chart-iframe-hint">
        Use the chart&apos;s own controls to zoom, pan, and explore.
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
