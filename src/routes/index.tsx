import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchMacro } from "@/lib/macro.functions";

export const Route = createFileRoute("/")({
  component: Dashboard,
});

type Inputs = {
  pmi: number;
  pmiPrev: number;
  cesi: number;
  cpiYoY: number;
  cpiMoM: number;
  cpiTarget: number;
  fedRate: number;
  us2y: number;
  us10y: number;
  unemployment: number;
  nfp: number;
  gdp: number;
  ismManufacturing: number;
  ismServices: number;
  retailLongPct: number;
  cotLargeSpecGold: "long" | "short" | "neutral";
};

const DEFAULTS: Inputs = {
  pmi: 51.7,
  pmiPrev: 50.3,
  cesi: 12,
  cpiYoY: 3.5,
  cpiMoM: -0.4,
  cpiTarget: 2.0,
  fedRate: 4.25,
  us2y: 3.85,
  us10y: 4.25,
  unemployment: 4.2,
  nfp: 57,
  gdp: 2.1,
  ismManufacturing: 53.3,
  ismServices: 54.0,
  retailLongPct: 62,
  cotLargeSpecGold: "long",
};

const DATA_AS_OF = "Live data auto-refreshed every 15 minutes from FRED (Federal Reserve St. Louis). ISM PMI, CESI and COT are not on FRED — edit manually below.";

function pmiZone(pmi: number) {
  if (pmi >= 55) return { label: "Strong Expansion", tone: "good", note: "Economy growing rapidly" };
  if (pmi >= 50) return { label: "Expansion", tone: "good", note: "Economy growing steadily" };
  if (pmi >= 42.3) return { label: "Mild Contraction", tone: "warn", note: "Industry softens, economy can still grow" };
  return { label: "Contraction", tone: "bad", note: "Historical recession-risk zone" };
}

function cesiZone(cesi: number) {
  if (cesi >= 50) return { label: "Strongly Positive", tone: "good", note: "Data significantly beating consensus" };
  if (cesi > 0) return { label: "Positive", tone: "good", note: "Economy beating consensus forecasts" };
  if (cesi === 0) return { label: "Neutral", tone: "warn", note: "Data exactly meets forecasts" };
  if (cesi > -50) return { label: "Negative", tone: "warn", note: "Data missing consensus" };
  return { label: "Strongly Negative", tone: "bad", note: "Data significantly underperforming" };
}

function curveSignal(us2y: number, us10y: number) {
  const spread = us10y - us2y;
  if (spread < 0)
    return { label: "Inverted (2Y > 10Y)", tone: "bad", note: "Historically reliable recession signal 12-18 months out" };
  if (spread < 0.25)
    return { label: "Flat", tone: "warn", note: "Late-cycle — little term premium" };
  return { label: "Normal (10Y > 2Y)", tone: "good", note: "Healthy economy, growth expected" };
}

function fedStance(cpiYoY: number, cpiTarget: number, unemp: number) {
  const gap = cpiYoY - cpiTarget;
  if (gap > 1 && unemp < 5) return { label: "Hawkish", tone: "warn", desc: "Inflation above target, labour tight" };
  if (gap < -0.3 || unemp > 5.5) return { label: "Dovish", tone: "good", desc: "Slack building, bias to cut" };
  return { label: "Neutral", tone: "warn", desc: "Balanced risks around 2% target" };
}

function cyclePhase(i: Inputs) {
  const { pmi, cpiYoY, unemployment, gdp } = i;
  if (pmi >= 50 && gdp > 2 && cpiYoY < 3.5 && unemployment < 5)
    return { label: "Expansion", note: "GDP rising, employment strong, inflation contained" };
  if (cpiYoY > 3.5 && pmi >= 50)
    return { label: "Peak / Overheat", note: "Inflation accelerating, central bank tightening" };
  if (pmi < 50 && (gdp < 0 || unemployment > 5))
    return { label: "Contraction / Recession", note: "GDP falling, unemployment rising" };
  if (pmi < 50 && gdp > 0)
    return { label: "Recovery", note: "Central bank easing, confidence returning" };
  return { label: "Late Expansion", note: "Growth positive but momentum cooling" };
}

function crossAssetBias(i: Inputs) {
  const cycle = cyclePhase(i);
  const map: Record<string, { favour: string[]; avoid: string[] }> = {
    Expansion: { favour: ["Equities", "Commodities", "Real estate"], avoid: ["Bonds", "Gold"] },
    "Peak / Overheat": { favour: ["Commodities", "Strong currencies (USD)"], avoid: ["Growth equities", "Long-dated bonds"] },
    "Contraction / Recession": { favour: ["Gold", "Bonds", "USD", "CHF"], avoid: ["Equities", "Oil", "EM FX"] },
    Recovery: { favour: ["Equities", "Real estate", "Crypto"], avoid: ["USD", "Short-dated bonds"] },
    "Late Expansion": { favour: ["Quality equities", "Commodities"], avoid: ["High-yield credit", "EM FX"] },
  };
  return { cycle: cycle.label, ...map[cycle.label] };
}

function Dashboard() {
  const [i, setI] = useState<Inputs>(DEFAULTS);
  const fetchFn = useServerFn(fetchMacro);
  const { data: live, dataUpdatedAt, isFetching, error } = useQuery({
    queryKey: ["macro"],
    queryFn: () => fetchFn(),
    refetchInterval: 15 * 60 * 1000,
    staleTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    if (!live) return;
    setI((prev) => ({
      ...prev,
      cpiYoY: live.cpiYoY ?? prev.cpiYoY,
      cpiMoM: live.cpiMoM ?? prev.cpiMoM,
      unemployment: live.unemployment?.value ?? prev.unemployment,
      nfp: live.nfp ?? prev.nfp,
      fedRate: live.fedRate?.value ?? prev.fedRate,
      us2y: live.us2y?.value ?? prev.us2y,
      us10y: live.us10y?.value ?? prev.us10y,
      gdp: live.gdp?.value ?? prev.gdp,
    }));
  }, [live]);

  const pmi = pmiZone(i.pmi);
  const cesi = cesiZone(i.cesi);
  const curve = curveSignal(i.us2y, i.us10y);
  const stance = fedStance(i.cpiYoY, i.cpiTarget, i.unemployment);
  const phase = cyclePhase(i);
  const bias = crossAssetBias(i);
  const pmiDelta = useMemo(() => (i.pmi - i.pmiPrev).toFixed(1), [i.pmi, i.pmiPrev]);

  const overall = useMemo(() => {
    const goods = [pmi.tone, cesi.tone, curve.tone].filter((t) => t === "good").length;
    const bads = [pmi.tone, cesi.tone, curve.tone].filter((t) => t === "bad").length;
    if (bads >= 2) return { label: "Risk-Off", tone: "bad" };
    if (goods >= 2) return { label: "Risk-On", tone: "good" };
    return { label: "Mixed / Range-bound", tone: "warn" };
  }, [pmi, cesi, curve]);

  return (
    <main
      className="min-h-screen bg-background text-foreground"
      style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
    >
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Header overall={overall.label} tone={overall.tone} phase={phase.label} />
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{DATA_AS_OF}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 ${error ? "border-rose-400/40 text-rose-300" : "border-emerald-400/40 text-emerald-300"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${error ? "bg-rose-400" : "bg-emerald-400"} ${isFetching ? "animate-pulse" : ""}`} />
            {error ? "FRED offline · showing cached" : isFetching ? "Refreshing FRED…" : "Live · FRED"}
          </span>
          {dataUpdatedAt ? <span>Updated {new Date(dataUpdatedAt).toLocaleTimeString()}</span> : null}
        </div>

        <section className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Kpi title="US Composite PMI" value={i.pmi.toFixed(1)} sub={`${pmi.label} · Δ ${pmiDelta}`} tone={pmi.tone} hint="Above 50 = expansion, below 42.3 = recession risk" />
          <Kpi title="CESI" value={i.cesi > 0 ? `+${i.cesi}` : `${i.cesi}`} sub={cesi.label} tone={cesi.tone} hint="Above 0 = data beating forecasts" />
          <Kpi title="Yield Curve (10Y − 2Y)" value={`${(i.us10y - i.us2y).toFixed(2)}%`} sub={curve.label} tone={curve.tone} hint="Inversion warns of recession 12-18m out" />
          <Kpi title="Fed Stance" value={stance.label} sub={`Rate ${i.fedRate.toFixed(2)}%`} tone={stance.tone} hint="Derived from CPI vs 2% target & U-3" />
        </section>

        <section className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <MiniStat label="CPI Y/Y" value={`${i.cpiYoY}%`} source={live?.cpiDate ? `FRED ${live.cpiDate}` : "manual"} />
          <MiniStat label="CPI M/M" value={`${i.cpiMoM}%`} source={live?.cpiDate ? `FRED ${live.cpiDate}` : "manual"} />
          <MiniStat label="ISM Manufacturing" value={i.ismManufacturing.toFixed(1)} source="manual" />
          <MiniStat label="ISM Services" value={i.ismServices.toFixed(1)} source="manual" />
          <MiniStat label="GDP QoQ (ann.)" value={`${i.gdp}%`} source={live?.gdp ? `FRED ${live.gdp.date}` : "manual"} />
          <MiniStat label="Unemployment" value={`${i.unemployment}%`} source={live?.unemployment ? `FRED ${live.unemployment.date}` : "manual"} />
          <MiniStat label="NFP (k)" value={`${i.nfp}`} source={live?.nfpDate ? `FRED ${live.nfpDate}` : "manual"} />
          <MiniStat label="US 2Y" value={`${i.us2y}%`} source={live?.us2y ? `FRED ${live.us2y.date}` : "manual"} />
          <MiniStat label="US 10Y" value={`${i.us10y}%`} source={live?.us10y ? `FRED ${live.us10y.date}` : "manual"} />
        </section>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card title="Business Cycle Phase" tone="good">
            <div className="text-2xl font-bold uppercase tracking-wider">{phase.label}</div>
            <p className="mt-2 text-sm text-muted-foreground">{phase.note}</p>
            <PhaseTrack current={phase.label} />
          </Card>

          <Card title="T-S-C Framework" tone="warn">
            <TSC i={i} phase={phase.label} stance={stance.label} />
          </Card>

          <Card title="Cross-Asset Bias" tone="good">
            <Bias favour={bias.favour} avoid={bias.avoid} />
          </Card>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Monetary Policy Read" tone={stance.tone}>
            <p className="text-sm text-muted-foreground">{stance.desc}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <Row k="CPI vs target" v={`${i.cpiYoY}% vs ${i.cpiTarget}%`} />
              <Row k="Fed funds" v={`${i.fedRate}%`} />
              <Row k="Real rate (10Y-CPI)" v={`${(i.us10y - i.cpiYoY).toFixed(2)}%`} />
              <Row k="Slack (U-3)" v={`${i.unemployment}%`} />
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Hawkish → USD ↑ / Gold ↓ / Growth equities ↓ · Dovish → USD ↓ / Gold ↑ / Equities ↑
            </p>
          </Card>

          <Card title="Money Flows & Positioning" tone="warn">
            <div className="grid grid-cols-1 gap-3 text-xs">
              <Row k="COT Large Specs (Gold)" v={i.cotLargeSpecGold.toUpperCase()} />
              <Row k="Retail long USD" v={`${i.retailLongPct}%`} />
              <Row
                k="Retail contrarian signal"
                v={
                  i.retailLongPct >= 75
                    ? "Crowded long — look for USD SHORT setups"
                    : i.retailLongPct <= 25
                    ? "Crowded short — look for USD LONG setups"
                    : "Neutral — wait for confirmation"
                }
              />
              <Row
                k="Rate differential logic"
                v={i.fedRate > 3 ? "US yield premium supports USD" : "Compressed diffs — USD vulnerable"}
              />
            </div>
          </Card>
        </div>

        <Card title="Cross-Asset Interconnection Matrix" tone="good" className="mt-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="py-2 pr-4">If this happens…</th>
                  <th className="py-2">…then generally</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {INTERCONNECT.map((r) => (
                  <tr key={r.if}>
                    <td className="py-2 pr-4 font-medium">{r.if}</td>
                    <td className="py-2 text-muted-foreground">{r.then}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Update Inputs" tone="warn" className="mt-6">
          <p className="mb-4 text-xs text-muted-foreground">
            Edit these values (from ForexFactory, MacroMicro, FRED, CFTC COT) to recompute the scenario.
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {(Object.keys(DEFAULTS) as (keyof Inputs)[])
              .filter((k) => k !== "cotLargeSpecGold")
              .map((k) => (
                <label key={k} className="flex flex-col gap-1 text-xs">
                  <span className="uppercase tracking-widest text-muted-foreground">{k}</span>
                  <input
                    type="number"
                    step="0.1"
                    value={i[k] as number}
                    onChange={(e) => setI({ ...i, [k]: parseFloat(e.target.value) || 0 })}
                    className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </label>
              ))}
            <label className="flex flex-col gap-1 text-xs">
              <span className="uppercase tracking-widest text-muted-foreground">COT Large Specs Gold</span>
              <select
                value={i.cotLargeSpecGold}
                onChange={(e) => setI({ ...i, cotLargeSpecGold: e.target.value as Inputs["cotLargeSpecGold"] })}
                className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
              >
                <option value="long">Long</option>
                <option value="neutral">Neutral</option>
                <option value="short">Short</option>
              </select>
            </label>
          </div>
          <button
            onClick={() => setI(DEFAULTS)}
            className="mt-4 rounded-md border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-widest hover:border-primary"
          >
            Reset to defaults
          </button>
        </Card>

        <Card title="Data Sources & Weekly Ritual" tone="good" className="mt-6">
          <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
            <div>
              <div className="mb-2 uppercase tracking-widest text-muted-foreground">Weekly ritual</div>
              <ol className="list-inside list-decimal space-y-1">
                <li>Identify dominant macro THEME</li>
                <li>Analyse STRUCTURE — COT, rate diffs, CESI</li>
                <li>Prepare CATALYSTS — economic calendar</li>
                <li>Watch retail sentiment (contrarian)</li>
                <li>Execute only when T + S + C align</li>
              </ol>
            </div>
            <div>
              <div className="mb-2 uppercase tracking-widest text-muted-foreground">Primary sources</div>
              <ul className="space-y-1">
                {SOURCES.map((s) => (
                  <li key={s.name} className="flex justify-between gap-4">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      {s.name}
                    </a>
                    <span className="text-muted-foreground">{s.what}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        <footer className="mt-10 border-t border-white/10 pt-6 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
          Educational use only · Not financial advice
        </footer>
      </div>
    </main>
  );
}

const toneRing: Record<string, string> = {
  good: "border-emerald-400/40 shadow-[0_0_0_1px_rgba(52,211,153,0.15)]",
  warn: "border-amber-400/40 shadow-[0_0_0_1px_rgba(251,191,36,0.15)]",
  bad: "border-rose-400/40 shadow-[0_0_0_1px_rgba(251,113,133,0.15)]",
};
const toneDot: Record<string, string> = {
  good: "bg-emerald-400",
  warn: "bg-amber-400",
  bad: "bg-rose-400",
};

function Header({ overall, tone, phase }: { overall: string; tone: string; phase: string }) {
  return (
    <header className="flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
      <div>
        <div className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
          US Macroeconomic Scenario Analyser
        </div>
        <h1 className="mt-2 text-3xl font-bold uppercase tracking-tight md:text-4xl">
          Current Regime · <span className="text-primary">{phase}</span>
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Composite read from PMI, CESI, yield curve, Fed stance and money flows.
        </p>
      </div>
      <div className={`flex items-center gap-3 rounded-2xl border px-5 py-3 ${toneRing[tone]}`}>
        <span className={`inline-block h-2 w-2 rounded-full ${toneDot[tone]} animate-pulse`} />
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Market bias</div>
          <div className="text-lg font-bold">{overall}</div>
        </div>
      </div>
    </header>
  );
}

function Kpi({ title, value, sub, tone, hint }: { title: string; value: string; sub: string; tone: string; hint: string }) {
  return (
    <div className={`rounded-2xl border bg-white/5 p-5 backdrop-blur ${toneRing[tone]}`}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">{title}</span>
        <span className={`h-2 w-2 rounded-full ${toneDot[tone]}`} />
      </div>
      <div className="mt-3 text-3xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 text-xs font-medium uppercase tracking-wider">{sub}</div>
      <div className="mt-3 text-[10px] leading-relaxed text-muted-foreground">{hint}</div>
    </div>
  );
}

function MiniStat({ label, value, source }: { label: string; value: string; source?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-bold">{value}</div>
      {source ? <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{source}</div> : null}
    </div>
  );
}

function Card({ title, tone, children, className = "" }: { title: string; tone: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border bg-white/5 p-6 backdrop-blur ${toneRing[tone]} ${className}`}>
      <div className="mb-4 flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${toneDot[tone]}`} />
        <h2 className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-white/5 bg-black/20 px-3 py-2">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}

function PhaseTrack({ current }: { current: string }) {
  const phases = ["Recovery", "Expansion", "Late Expansion", "Peak / Overheat", "Contraction / Recession"];
  return (
    <div className="mt-4 flex flex-wrap gap-1">
      {phases.map((p) => {
        const active = p === current;
        return (
          <span
            key={p}
            className={`rounded-md px-2 py-1 text-[10px] uppercase tracking-widest ${
              active ? "bg-primary text-primary-foreground font-bold" : "border border-white/10 bg-white/5 text-muted-foreground"
            }`}
          >
            {p}
          </span>
        );
      })}
    </div>
  );
}

function TSC({ i, phase, stance }: { i: Inputs; phase: string; stance: string }) {
  const theme =
    phase.includes("Recession") || phase === "Recovery"
      ? "Fed easing cycle & recession risk pricing"
      : phase === "Peak / Overheat"
      ? "Sticky inflation forces higher-for-longer"
      : "Soft-landing: growth holds while inflation cools";

  const structure =
    (i.us10y < i.us2y ? "Curve inverted (recession signal). " : "Curve normal. ") +
    (i.cesi > 0 ? "CESI positive — data momentum. " : "CESI negative — data disappoints. ") +
    `COT gold specs ${i.cotLargeSpecGold}.`;

  const catalyst = "Next CPI, NFP, FOMC and PMI prints — see economic calendar.";
  return (
    <div className="space-y-3 text-sm">
      <div>
        <div className="text-[10px] uppercase tracking-[0.3em] text-primary">T · Theme</div>
        <div className="text-muted-foreground">{theme}</div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-[0.3em] text-primary">S · Structure</div>
        <div className="text-muted-foreground">{structure}</div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-[0.3em] text-primary">C · Catalyst</div>
        <div className="text-muted-foreground">{catalyst}</div>
      </div>
      <div className="mt-2 rounded-md border border-white/10 bg-black/20 px-3 py-2 text-xs">
        Fed posture read: <span className="font-bold">{stance}</span>
      </div>
    </div>
  );
}

function Bias({ favour, avoid }: { favour: string[]; avoid: string[] }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-[10px] uppercase tracking-[0.3em] text-emerald-400">Favour</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {favour.map((f) => (
            <span key={f} className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-xs">
              {f}
            </span>
          ))}
        </div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-[0.3em] text-rose-400">Avoid</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {avoid.map((a) => (
            <span key={a} className="rounded-md border border-rose-400/30 bg-rose-400/10 px-2 py-1 text-xs">
              {a}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const INTERCONNECT = [
  { if: "USD strengthens", then: "Gold ↓ · Oil ↓ · EM FX ↓" },
  { if: "Inflation rises", then: "Bonds ↓ · Gold ↑ · Growth equities ↓" },
  { if: "Rates rise", then: "Bonds ↓ · USD ↑ · Gold ↓" },
  { if: "Growth accelerates", then: "Equities ↑ · Oil ↑ · Gold ↓" },
  { if: "Geopolitical crisis erupts", then: "Gold ↑ · USD ↑ · Equities ↓" },
  { if: "Central banks add liquidity", then: "Gold ↑ · Equities ↑ · USD ↓" },
  { if: "Yields rise", then: "Gold ↓ · USD ↑ · Equities ↓" },
  { if: "Yields fall", then: "Gold ↑ · USD ↓ · Equities possibly ↑" },
];

const SOURCES = [
  { name: "ForexFactory Calendar", url: "https://www.forexfactory.com/calendar", what: "Economic calendar" },
  { name: "MacroMicro", url: "https://en.macromicro.me/", what: "Macro dashboards" },
  { name: "CFTC COT Report", url: "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm", what: "Institutional positioning" },
  { name: "FRED", url: "https://fred.stlouisfed.org/", what: "US macro time series" },
  { name: "S&P Global PMI", url: "https://www.spglobal.com/marketintelligence/en/mi/products/pmi.html", what: "Composite PMI" },
  { name: "Federal Reserve", url: "https://www.federalreserve.gov/", what: "FOMC statements" },
  { name: "Investing.com Calendar", url: "https://www.investing.com/economic-calendar/", what: "Alt calendar" },
  { name: "World Gold Council", url: "https://www.gold.org/", what: "Gold flows" },
];
