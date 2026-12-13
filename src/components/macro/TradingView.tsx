import { useEffect, useRef } from "react";

/** Widget officiel TradingView : affichage seulement, les prix n'entrent dans aucun calcul du site. */
export function TradingView({
  symbol,
  title,
  height = 320,
}: {
  symbol: string;
  title: string;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML =
      '<div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div>';
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.text = JSON.stringify({
      symbol,
      interval: "D",
      theme: "dark",
      style: "1",
      locale: "fr",
      autosize: true,
      hide_side_toolbar: true,
      allow_symbol_change: false,
      range: "6M",
    });
    el.appendChild(script);
    return () => {
      el.innerHTML = "";
    };
  }, [symbol]);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-xs font-bold">{title}</figcaption>
      <div
        ref={ref}
        className="tradingview-widget-container overflow-hidden rounded-lg border border-white/10"
        style={{ height }}
      />
      <a
        href={`https://www.tradingview.com/symbols/${symbol.replace(":", "-")}/`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 block text-[11px] text-neutral-400 underline"
      >
        Graphique fourni par TradingView
      </a>
    </figure>
  );
}
