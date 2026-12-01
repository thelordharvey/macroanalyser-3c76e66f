/**
 * Estimations statistiques du prochain chiffre, à partir des seules données passées.
 * Ce sont des suppositions : elles ne sont jamais mélangées aux chiffres publiés ni aux scores.
 */
import { isStale, type SeriesId } from "./catalog";
import { addDays, addMonths, exact, last, mean, type Series } from "./series";
import type { Data } from "./risk";
import type { Release } from "./load.server";

type Model = { name: string; predict: (history: number[]) => number | null };
const avg = (n: number) => (h: number[]) => (h.length >= n ? mean(h.slice(-n)) : null);

/** Régression y(t) = a + b·y(t-1) sur les 36 dernières valeurs (retour vers la moyenne). */
function ar1(h: number[]): number | null {
  const w = h.slice(-37);
  if (w.length < 13) return null;
  const x = w.slice(0, -1);
  const y = w.slice(1);
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let den = 0;
  for (let i = 0; i < x.length; i++) {
    num += (x[i] - mx) * (y[i] - my);
    den += (x[i] - mx) ** 2;
  }
  if (!den) return my;
  const b = Math.max(-1, Math.min(1, num / den));
  return my + b * (w[w.length - 1] - mx);
}

export const MODELS: Model[] = [
  { name: "reprise du dernier chiffre", predict: (h) => (h.length ? h[h.length - 1] : null) },
  { name: "moyenne des 3 derniers", predict: avg(3) },
  { name: "moyenne des 6 derniers", predict: avg(6) },
  { name: "moyenne des 12 derniers", predict: avg(12) },
  { name: "retour vers la moyenne (régression)", predict: ar1 },
];

export type Estimate = {
  value: number;
  /** Écart qui a couvert 8 erreurs passées sur 10. */
  range: number;
  mae: number;
  naiveMae: number;
  tests: number;
  method: string;
  direction: "au-dessus" | "en dessous" | "proche";
  reliability: "faible" | "moyenne";
  recent: { date: string; estimate: number; actual: number }[];
};

/**
 * Chaque méthode est rejouée sur le passé (elle ne voit que les valeurs antérieures),
 * puis celle qui s'est le moins trompée sert à estimer la valeur suivante.
 */
export function estimate(points: Series, minHistory = 12, maxTests = 24): Estimate | null {
  const values = points.map((p) => p[1]);
  const start = Math.max(minHistory, values.length - maxTests);
  const tests = values.length - start;
  if (tests < 3) return null;
  const scored = MODELS.map((m) => {
    const rows: { date: string; estimate: number; actual: number }[] = [];
    for (let i = start; i < values.length; i++) {
      const e = m.predict(values.slice(0, i));
      if (e === null) return null;
      rows.push({ date: points[i][0], estimate: e, actual: values[i] });
    }
    return { m, rows, mae: mean(rows.map((r) => Math.abs(r.estimate - r.actual))) };
  }).filter((x): x is NonNullable<typeof x> => x !== null);
  if (!scored.length) return null;
  const best = scored.reduce((a, b) => (b.mae < a.mae ? b : a));
  const naiveMae = scored[0].mae;
  const value = best.m.predict(values);
  if (value === null) return null;
  const errors = best.rows.map((r) => Math.abs(r.estimate - r.actual)).sort((a, b) => a - b);
  const range = errors[Math.min(errors.length - 1, Math.ceil(errors.length * 0.8) - 1)];
  const gap = value - values[values.length - 1];
  const spread = Math.sqrt(
    mean(best.rows.map((r) => (r.actual - mean(best.rows.map((x) => x.actual))) ** 2)),
  );
  return {
    value,
    range,
    mae: best.mae,
    naiveMae,
    tests,
    method: best.m.name,
    direction: Math.abs(gap) <= best.mae * 0.25 ? "proche" : gap > 0 ? "au-dessus" : "en dessous",
    // « moyenne » seulement avec assez d'essais et une erreur nettement sous la dispersion des chiffres.
    reliability: tests >= 18 && best.mae < spread * 0.7 ? "moyenne" : "faible",
    recent: best.rows.slice(-6).reverse(),
  };
}

type Kind = "mom" | "diff" | "level";
export type Target = {
  key: string;
  label: string;
  series: SeriesId;
  kind: Kind;
  unit: string;
  digits: number;
  release: string;
  yoy?: boolean;
  weekly?: boolean;
};

// L'inflation anticipée du Michigan n'est pas estimée : FRED la publie avec un mois de retard.
export const TARGETS: Target[] = [
  {
    key: "nfp",
    label: "Créations d'emplois (NFP)",
    series: "PAYEMS",
    kind: "diff",
    unit: " k",
    digits: 0,
    release: "Rapport emploi (NFP)",
  },
  {
    key: "unrate",
    label: "Taux de chômage",
    series: "UNRATE",
    kind: "level",
    unit: " %",
    digits: 1,
    release: "Rapport emploi (NFP)",
  },
  {
    key: "wages",
    label: "Salaire horaire, sur un mois",
    series: "CES0500000003",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Rapport emploi (NFP)",
    yoy: true,
  },
  {
    key: "cpi",
    label: "CPI, sur un mois",
    series: "CPIAUCSL",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Inflation CPI",
    yoy: true,
  },
  {
    key: "core",
    label: "CPI sous-jacent, sur un mois",
    series: "CPILFESL",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Inflation CPI",
    yoy: true,
  },
  {
    key: "ppi",
    label: "PPI, sur un mois",
    series: "PPIFIS",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Prix à la production (PPI)",
    yoy: true,
  },
  {
    key: "pce",
    label: "PCE sous-jacent, sur un mois",
    series: "PCEPILFE",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Revenus et inflation PCE",
    yoy: true,
  },
  {
    key: "retail",
    label: "Ventes au détail, sur un mois",
    series: "RSAFS",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Ventes au détail",
  },
  {
    key: "indpro",
    label: "Production industrielle, sur un mois",
    series: "INDPRO",
    kind: "mom",
    unit: " %",
    digits: 2,
    release: "Production industrielle",
  },
  {
    key: "claims",
    label: "Inscriptions au chômage (semaine)",
    series: "ICSA",
    kind: "level",
    unit: "",
    digits: 0,
    release: "Inscriptions au chômage",
    weekly: true,
  },
  {
    key: "starts",
    label: "Mises en chantier (milliers)",
    series: "HOUST",
    kind: "level",
    unit: " k",
    digits: 0,
    release: "Mises en chantier et permis",
  },
  {
    key: "permits",
    label: "Permis de construire (milliers)",
    series: "PERMIT",
    kind: "level",
    unit: " k",
    digits: 0,
    release: "Mises en chantier et permis",
  },
];

export function transform(s: Series, kind: Kind): Series {
  if (kind === "level") return s;
  const out: Series = [];
  for (const [d, v] of s) {
    const prev = exact(s, addMonths(d, -1)); // mois manquant : pas de variation inventée
    if (prev !== null) out.push([d, kind === "diff" ? v - prev : (v / prev - 1) * 100]);
  }
  return out;
}

export type Forecast = Target & {
  lastDate: string | null;
  lastValue: number | null;
  lastYoY: number | null;
  period: string | null;
  nextRelease: string | null;
  estimate: Estimate | null;
  yoyEstimate: number | null;
};

export function computeForecasts(data: Data, releases: Release[], today: string): Forecast[] {
  return TARGETS.map((t) => {
    const raw = data[t.series] ?? [];
    const y = transform(raw, t.kind);
    const p = last(y);
    const rawLast = last(raw);
    // Estimation seulement si la dernière publication est récente et que sa variation est calculable.
    const usable = p && rawLast && p[0] === rawLast[0] && !isStale(data, t.series, today);
    const est = usable ? estimate(y) : null;
    const period = p ? (t.weekly ? addDays(p[0], 7) : addMonths(p[0], 1)) : null;
    let yoyEstimate: number | null = null;
    let lastYoY: number | null = null;
    if (t.yoy && rawLast) {
      const lastBase = exact(raw, addMonths(rawLast[0], -12));
      if (lastBase !== null) lastYoY = (rawLast[1] / lastBase - 1) * 100;
      const base = period ? exact(raw, addMonths(period, -12)) : null;
      if (est && base !== null)
        yoyEstimate = ((rawLast[1] * (1 + est.value / 100)) / base - 1) * 100;
    }
    return {
      ...t,
      lastDate: p?.[0] ?? null,
      lastValue: p?.[1] ?? null,
      lastYoY,
      period,
      nextRelease: releases.find((r) => r.name === t.release && r.date >= today)?.date ?? null,
      estimate: est,
      yoyEstimate,
    };
  });
}
