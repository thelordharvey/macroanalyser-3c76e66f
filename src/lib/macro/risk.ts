import { CATALOG, STALE_DAYS, type SeriesId } from "./catalog";
import {
  addDays,
  ageDays,
  avgLast,
  clip,
  diffN,
  fmt,
  join,
  last,
  pctN,
  signed,
  upTo,
  type Series,
} from "./series";

export type Data = Partial<Record<SeriesId, Series>>;
export type Regime = "Risk-On" | "Neutre" | "Risk-Off" | "Indéterminé";
export type Component = {
  key: string;
  label: string;
  weight: number;
  series: SeriesId[];
  rule: string;
  raw: string;
  date: string | null;
  points: number | null;
  contribution: number | null;
};
type Out = { points: number; raw: string; date: string } | null;
type Def = {
  key: string;
  label: string;
  weight: number;
  series: SeriesId[];
  rule: string;
  calc: (s: Series[]) => Out;
};

export const RISK_DEFS: Def[] = [
  {
    key: "vix",
    label: "Niveau du VIX",
    weight: 22,
    series: ["VIXCLS"],
    rule: "< 20 : +1 · 20 à 30 : -0,5 · > 30 : -1 · > 40 : Risk-Off forcé",
    calc: ([v]) => {
      const p = last(v);
      if (!p) return null;
      return {
        points: p[1] < 20 ? 1 : p[1] <= 30 ? -0.5 : -1,
        raw: `${fmt(p[1], 1)}${p[1] < 12 ? " (complaisance)" : p[1] > 40 ? " (panique)" : ""}`,
        date: p[0],
      };
    },
  },
  {
    key: "term",
    label: "Structure VIX / VIX 3 mois",
    weight: 12,
    series: ["VIXCLS", "VXVCLS"],
    rule: "ratio < 1 : +1 · ratio >= 1 (backwardation) : -1",
    calc: ([a, b]) => {
      const j = join(a, b);
      const p = j[j.length - 1];
      if (!p) return null;
      const r = p[1] / p[2];
      return { points: r < 1 ? 1 : -1, raw: fmt(r, 2), date: p[0] };
    },
  },
  {
    key: "hy",
    label: "Crédit High Yield, 20 séances",
    weight: 24,
    series: ["BAMLH0A0HYM2"],
    rule: "linéaire : -25 pb et moins = +1 · +25 pb et plus = -1",
    calc: ([h]) => {
      const d = diffN(h, 20);
      const p = last(h);
      if (d === null || !p) return null;
      const bp = d * 100;
      return {
        points: clip(-bp / 25),
        raw: `${fmt(p[1], 2, " %")} (${signed(bp, 0, " pb")})`,
        date: p[0],
      };
    },
  },
  {
    key: "sp",
    label: "S&P 500 vs moyennes 50 et 200 jours",
    weight: 18,
    series: ["SP500"],
    rule: "au-dessus des deux : +1 · sous les deux : -1 · sinon 0",
    calc: ([s]) => {
      const p = last(s);
      const a = avgLast(s, 50);
      const b = avgLast(s, 200);
      if (!p || a === null || b === null) return null;
      const pts = p[1] > a && p[1] > b ? 1 : p[1] < a && p[1] < b ? -1 : 0;
      return {
        points: pts,
        raw: `${fmt(p[1], 0)} (MM50 ${fmt(a, 0)}, MM200 ${fmt(b, 0)})`,
        date: p[0],
      };
    },
  },
  {
    key: "nfci",
    label: "Conditions financières (NFCI)",
    weight: 12,
    series: ["NFCI"],
    rule: "< 0 et pas en hausse sur 4 semaines : +1 · > 0 : -1 · sinon 0",
    calc: ([n]) => {
      const p = last(n);
      const d = diffN(n, 4);
      if (!p || d === null) return null;
      return {
        points: p[1] > 0 ? -1 : p[1] < 0 && d <= 0 ? 1 : 0,
        raw: `${fmt(p[1], 2)} (${signed(d, 2)} sur 4 sem.)`,
        date: p[0],
      };
    },
  },
  {
    key: "usd",
    label: "Dollar large, 20 séances",
    weight: 12,
    series: ["DTWEXBGS"],
    rule: "> +1,5 % : -1 · < -1,5 % : +1 · sinon 0",
    calc: ([u]) => {
      const p = last(u);
      const c = pctN(u, 20);
      if (!p || c === null) return null;
      return { points: c > 1.5 ? -1 : c < -1.5 ? 1 : 0, raw: signed(c, 2, " %"), date: p[0] };
    },
  },
];

/** Délai de publication appliqué à l'historique reconstitué (jours). */
const LAG: Partial<Record<SeriesId, number>> = { NFCI: 5, BAMLH0A0HYM2: 1, DTWEXBGS: 7 };

export function evaluate(data: Data, at: string, backfill = false) {
  const components: Component[] = RISK_DEFS.map((d) => {
    const inputs = d.series.map((id) =>
      upTo(data[id] ?? [], backfill ? addDays(at, -(LAG[id] ?? 0)) : at),
    );
    let out = d.calc(inputs);
    const stale = out ? ageDays(out.date, at) > STALE_DAYS[CATALOG[d.series[0]].freq] : false;
    const base = { key: d.key, label: d.label, weight: d.weight, series: d.series, rule: d.rule };
    const raw = out ? `${out.raw}${stale ? " · périmé, exclu" : ""}` : "Indisponible";
    const date = out?.date ?? null;
    if (stale) out = null;
    return { ...base, raw, date, points: out?.points ?? null, contribution: null };
  });
  const available = components.reduce((a, c) => a + (c.points === null ? 0 : c.weight), 0);
  // Sous 60 % de données disponibles, aucun score n'est affiché.
  const score =
    available >= 60
      ? (components.reduce((a, c) => a + (c.points ?? 0) * c.weight, 0) / available) * 100
      : null;
  for (const c of components)
    c.contribution = c.points === null ? null : (c.points * c.weight * 100) / available;
  const vix = upTo(data.VIXCLS ?? [], at);
  const panic = components[0].points !== null && (last(vix)?.[1] ?? 0) > 40;
  return { date: at, score, available, panic, components };
}

export function nextRegime(
  prev: Regime,
  score: number | null,
  available: number,
  panic: boolean,
): Regime {
  if (score === null || available < 60) return "Indéterminé";
  if (panic) return "Risk-Off";
  if (score >= 30) return "Risk-On";
  if (score <= -30) return "Risk-Off";
  if (prev === "Risk-On" && score >= 15) return "Risk-On";
  if (prev === "Risk-Off" && score <= -15) return "Risk-Off";
  return "Neutre";
}

export type HistoryPoint = { date: string; score: number | null; regime: Regime; sp500: number };
export type Change = {
  date: string;
  from: Regime;
  to: Regime;
  score: number | null;
  drivers: string[];
};

export function computeRisk(data: Data, today: string) {
  const sp = data.SP500 ?? [];
  const days = sp.slice(-252).map((p) => p[0]);
  let regime: Regime = "Neutre";
  let prevEval: ReturnType<typeof evaluate> | null = null;
  const history: HistoryPoint[] = [];
  const changes: Change[] = [];
  const step = (ev: ReturnType<typeof evaluate>) => {
    const next = nextRegime(regime, ev.score, ev.available, ev.panic);
    if (prevEval && next !== regime) {
      const prior = prevEval;
      const drivers = ev.components
        .filter((c, i) => c.points !== prior.components[i].points)
        .map((c) => `${c.label} : ${c.raw}`);
      changes.push({ date: ev.date, from: regime, to: next, score: ev.score, drivers });
    }
    regime = next;
    prevEval = ev;
  };
  for (const d of days) {
    const ev = evaluate(data, d, true);
    step(ev);
    history.push({
      date: d,
      score: ev.score === null ? null : Math.round(ev.score),
      regime,
      sp500: sp.find((p) => p[0] === d)?.[1] ?? 0,
    });
  }
  // Point « maintenant » : toutes les données déjà publiées.
  const now = evaluate(data, today);
  step(now);
  const s = now.score ?? 0;
  const current = regime as Regime;
  let flip = "Données insuffisantes (moins de 60 % du poids disponible).";
  if (current === "Neutre")
    flip = `Risk-On à partir de +30 (il manque ${fmt(30 - s, 0)} pts) · Risk-Off à partir de -30 (marge ${fmt(s + 30, 0)} pts).`;
  if (current === "Risk-On") flip = `Retour à Neutre sous +15 (marge ${fmt(s - 15, 0)} pts).`;
  if (current === "Risk-Off")
    flip = now.panic
      ? "VIX au-dessus de 40 : Risk-Off forcé tant que la panique dure."
      : `Retour à Neutre au-dessus de -15 (il manque ${fmt(-15 - s, 0)} pts).`;
  return {
    ...now,
    regime: current,
    history,
    changes: changes.reverse(),
    flip,
    weekAgo: evaluate(data, addDays(today, -7)),
  };
}
